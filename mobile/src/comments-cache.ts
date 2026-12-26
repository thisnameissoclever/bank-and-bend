export type CommentPhotoItem = {
  id: string;
  url: string;
  width: number;
  height: number;
};

export type CommentItem = {
  id: string;
  spotId: string;
  authorKind: 'account' | 'guest';
  authorName: string;
  visibility: 'public' | 'private';
  body: string;
  moderationStatus: 'approved' | 'held' | 'private';
  displayDate: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canDelete: boolean;
  canReport: boolean;
  canBlock: boolean;
  photos: CommentPhotoItem[];
};

export type CommentViewerState = {
  kind: 'account' | 'guest';
  username: string | null;
  termsAccepted: boolean;
};

export type CachedSpotComments = {
  viewer: CommentViewerState;
  comments: CommentItem[];
  photosById: Record<string, string>;
};

export type CommentsDatabase = {
  execAsync(sql: string): Promise<unknown>;
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<{changes: number | bigint}>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
};

export type CommentsCacheOptions = {
  guardWrite?: (viewerKey: string) => boolean;
};

export type CommentsCache = {
  viewerKeyFor(userId: string | null): string;
  captureEpoch(): number;
  readSpot(viewerKey: string, spotId: string): Promise<CachedSpotComments | null>;
  writeSpot(
    viewerKey: string,
    spotId: string,
    data: {viewer: CommentViewerState; comments: CommentItem[]},
    expectedEpoch?: number,
  ): Promise<boolean>;
  readPhoto(viewerKey: string, photoId: string): Promise<string | null>;
  writePhoto(viewerKey: string, photoId: string, dataUri: string, expectedEpoch?: number): Promise<boolean>;
  clearAccountEntries(keepUserId?: string | null): Promise<void>;
};

const MAX_CACHED_PHOTOS_PER_VIEWER = 64;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS comments_spot_cache (
  viewer_key TEXT NOT NULL,
  spot_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (viewer_key, spot_id)
);
CREATE TABLE IF NOT EXISTS comment_photos_cache (
  viewer_key TEXT NOT NULL,
  photo_id TEXT NOT NULL,
  data_uri TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (viewer_key, photo_id)
);
`;

export function viewerKeyFor(userId: string | null): string {
  return userId && userId.trim().length > 0 ? `account:${userId}` : 'guest';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isAllowedDataUri(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function parseCachedPayload(raw: string): {viewer: CommentViewerState; comments: CommentItem[]} | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed) || !isObject(parsed.viewer) || !Array.isArray(parsed.comments)) return null;
    const viewerKind = parsed.viewer.kind === 'account' ? 'account' : parsed.viewer.kind === 'guest' ? 'guest' : null;
    if (!viewerKind) return null;
    const viewer: CommentViewerState = {
      kind: viewerKind,
      username: typeof parsed.viewer.username === 'string' ? parsed.viewer.username : null,
      termsAccepted: parsed.viewer.termsAccepted === true,
    };
    const comments: CommentItem[] = [];
    for (const entry of parsed.comments) {
      if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.spotId !== 'string') continue;
      if (entry.authorKind !== 'account' && entry.authorKind !== 'guest') continue;
      if (entry.visibility !== 'public' && entry.visibility !== 'private') continue;
      if (entry.moderationStatus !== 'approved' && entry.moderationStatus !== 'held' && entry.moderationStatus !== 'private') continue;
      const photos: CommentPhotoItem[] = [];
      if (Array.isArray(entry.photos)) {
        for (const p of entry.photos) {
          if (
            isObject(p) &&
            typeof p.id === 'string' &&
            typeof p.url === 'string' &&
            typeof p.width === 'number' &&
            typeof p.height === 'number'
          ) {
            photos.push({id: p.id, url: p.url, width: p.width, height: p.height});
          }
        }
      }
      comments.push({
        id: entry.id,
        spotId: entry.spotId,
        authorKind: entry.authorKind,
        authorName: typeof entry.authorName === 'string' ? entry.authorName : 'Angler',
        visibility: entry.visibility,
        body: typeof entry.body === 'string' ? entry.body : '',
        moderationStatus: entry.moderationStatus,
        displayDate: typeof entry.displayDate === 'string' ? entry.displayDate : null,
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : '',
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
        canEdit: entry.canEdit === true,
        canDelete: entry.canDelete === true,
        canReport: entry.canReport === true,
        canBlock: entry.canBlock === true,
        photos,
      });
    }
    return {viewer, comments};
  } catch {
    return null;
  }
}

export function createCommentsCache(
  database: CommentsDatabase,
  now: () => number = () => Date.now(),
  options: CommentsCacheOptions = {},
): CommentsCache {
  let schemaPromise: Promise<void> | null = null;
  let queue = Promise.resolve();
  let lastClock = 0;
  let accountEpoch = 0;

  function nextTimestamp(): number {
    const current = now();
    lastClock = current > lastClock ? current : lastClock + 1;
    return lastClock;
  }

  function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = database.execAsync(SCHEMA_SQL).then(() => undefined).catch((error) => {
        schemaPromise = null;
        throw error;
      });
    }
    return schemaPromise;
  }

  function serialized<T>(work: () => Promise<T>): Promise<T> {
    const run = queue.then(work, work);
    queue = run.then(() => undefined, () => undefined);
    return run;
  }

  function writeAllowed(viewerKey: string, expectedEpoch?: number): boolean {
    if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
      return false;
    }
    if (options.guardWrite && !options.guardWrite(viewerKey)) return false;
    return true;
  }

  return {
    viewerKeyFor,
    captureEpoch: () => accountEpoch,

    async readSpot(viewerKey, spotId) {
      return serialized(async () => {
        await ensureSchema();
        const row = await database.getFirstAsync<{payload: string}>(
          'SELECT payload FROM comments_spot_cache WHERE viewer_key = ? AND spot_id = ?',
          viewerKey,
          spotId,
        );
        if (!row) return null;
        const parsed = parseCachedPayload(row.payload);
        if (!parsed) return null;

        const photoIds = new Set<string>();
        for (const comment of parsed.comments) {
          for (const photo of comment.photos) photoIds.add(photo.id);
        }
        const photosById: Record<string, string> = {};
        if (photoIds.size > 0) {
          const ids = Array.from(photoIds);
          const placeholders = ids.map(() => '?').join(', ');
          const photoRows = await database.getAllAsync<{photo_id: string; data_uri: string}>(
            `SELECT photo_id, data_uri FROM comment_photos_cache WHERE viewer_key = ? AND photo_id IN (${placeholders})`,
            viewerKey,
            ...ids,
          );
          for (const photoRow of photoRows) {
            if (isAllowedDataUri(photoRow.data_uri)) {
              photosById[photoRow.photo_id] = photoRow.data_uri;
            }
          }
        }
        return {...parsed, photosById};
      });
    },

    async writeSpot(viewerKey, spotId, data, expectedEpoch) {
      return serialized(async () => {
        if (!writeAllowed(viewerKey, expectedEpoch)) return false;
        await ensureSchema();
        if (!writeAllowed(viewerKey, expectedEpoch)) return false;
        const payload = JSON.stringify({viewer: data.viewer, comments: data.comments});
        await database.runAsync(
          `INSERT INTO comments_spot_cache (viewer_key, spot_id, payload, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (viewer_key, spot_id) DO UPDATE SET
             payload = excluded.payload,
             updated_at = excluded.updated_at`,
          viewerKey,
          spotId,
          payload,
          nextTimestamp(),
        );
        return true;
      });
    },

    async readPhoto(viewerKey, photoId) {
      return serialized(async () => {
        await ensureSchema();
        const row = await database.getFirstAsync<{data_uri: string}>(
          'SELECT data_uri FROM comment_photos_cache WHERE viewer_key = ? AND photo_id = ?',
          viewerKey,
          photoId,
        );
        return row && isAllowedDataUri(row.data_uri) ? row.data_uri : null;
      });
    },

    async writePhoto(viewerKey, photoId, dataUri, expectedEpoch) {
      if (!isAllowedDataUri(dataUri)) return false;
      return serialized(async () => {
        if (!writeAllowed(viewerKey, expectedEpoch)) return false;
        await ensureSchema();
        if (!writeAllowed(viewerKey, expectedEpoch)) return false;
        await database.runAsync(
          `INSERT INTO comment_photos_cache (viewer_key, photo_id, data_uri, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (viewer_key, photo_id) DO UPDATE SET
             data_uri = excluded.data_uri,
             updated_at = excluded.updated_at`,
          viewerKey,
          photoId,
          dataUri,
          nextTimestamp(),
        );
        await database.runAsync(
          `DELETE FROM comment_photos_cache
           WHERE viewer_key = ?
             AND photo_id NOT IN (
               SELECT photo_id FROM comment_photos_cache
               WHERE viewer_key = ?
               ORDER BY updated_at DESC, photo_id DESC
               LIMIT ?
             )`,
          viewerKey,
          viewerKey,
          MAX_CACHED_PHOTOS_PER_VIEWER,
        );
        return true;
      });
    },

    async clearAccountEntries(keepUserId = null) {
      // Bump epoch synchronously before awaiting the queue so stale writes fail even before DELETE runs.
      accountEpoch += 1;
      return serialized(async () => {
        await ensureSchema();
        if (keepUserId && keepUserId.trim().length > 0) {
          const keepKey = viewerKeyFor(keepUserId);
          await database.runAsync(
            "DELETE FROM comments_spot_cache WHERE viewer_key LIKE 'account:%' AND viewer_key <> ?",
            keepKey,
          );
          await database.runAsync(
            "DELETE FROM comment_photos_cache WHERE viewer_key LIKE 'account:%' AND viewer_key <> ?",
            keepKey,
          );
        } else {
          await database.runAsync("DELETE FROM comments_spot_cache WHERE viewer_key LIKE 'account:%'");
          await database.runAsync("DELETE FROM comment_photos_cache WHERE viewer_key LIKE 'account:%'");
        }
      });
    },
  };
}

export function createMemoryCommentsCache(options: CommentsCacheOptions = {}): CommentsCache {
  const spots = new Map<string, {viewer: CommentViewerState; comments: CommentItem[]}>();
  const photos = new Map<string, Array<{photoId: string; dataUri: string; updatedAt: number}>>();
  let tick = 0;
  let accountEpoch = 0;

  function writeAllowed(viewerKey: string, expectedEpoch?: number): boolean {
    if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
      return false;
    }
    if (options.guardWrite && !options.guardWrite(viewerKey)) return false;
    return true;
  }

  return {
    viewerKeyFor,
    captureEpoch: () => accountEpoch,
    async readSpot(viewerKey, spotId) {
      const entry = spots.get(`${viewerKey}\0${spotId}`);
      if (!entry) return null;
      const viewerPhotos = photos.get(viewerKey) ?? [];
      const photosById: Record<string, string> = {};
      for (const comment of entry.comments) {
        for (const photo of comment.photos) {
          const found = viewerPhotos.find(item => item.photoId === photo.id);
          if (found) photosById[photo.id] = found.dataUri;
        }
      }
      return {viewer: entry.viewer, comments: entry.comments, photosById};
    },
    async writeSpot(viewerKey, spotId, data, expectedEpoch) {
      if (!writeAllowed(viewerKey, expectedEpoch)) return false;
      spots.set(`${viewerKey}\0${spotId}`, {viewer: data.viewer, comments: data.comments});
      return true;
    },
    async readPhoto(viewerKey, photoId) {
      return (photos.get(viewerKey) ?? []).find(item => item.photoId === photoId)?.dataUri ?? null;
    },
    async writePhoto(viewerKey, photoId, dataUri, expectedEpoch) {
      if (!isAllowedDataUri(dataUri) || !writeAllowed(viewerKey, expectedEpoch)) return false;
      const list = (photos.get(viewerKey) ?? []).filter(item => item.photoId !== photoId);
      list.unshift({photoId, dataUri, updatedAt: ++tick});
      if (list.length > MAX_CACHED_PHOTOS_PER_VIEWER) list.length = MAX_CACHED_PHOTOS_PER_VIEWER;
      photos.set(viewerKey, list);
      return true;
    },
    async clearAccountEntries(keepUserId = null) {
      accountEpoch += 1;
      const keepKey = keepUserId && keepUserId.trim().length > 0 ? viewerKeyFor(keepUserId) : null;
      for (const key of Array.from(spots.keys())) {
        const viewerKey = key.split('\0')[0];
        if (viewerKey.startsWith('account:') && viewerKey !== keepKey) spots.delete(key);
      }
      for (const viewerKey of Array.from(photos.keys())) {
        if (viewerKey.startsWith('account:') && viewerKey !== keepKey) photos.delete(viewerKey);
      }
    },
  };
}

export function openDeviceCommentsCache(
  options: CommentsCacheOptions & {openDatabase?: () => Promise<CommentsDatabase>} = {},
): CommentsCache {
  let backendPromise: Promise<CommentsCache> | null = null;
  let accountEpoch = 0;
  const fallback = createMemoryCommentsCache(options);

  function backend(): Promise<CommentsCache> {
    if (!backendPromise) {
      const opener = options.openDatabase
        ? options.openDatabase()
        : import('expo-sqlite').then(SQLite => SQLite.openDatabaseAsync('comments.db'));
      backendPromise = opener
        .then(async db => {
          // Probe schema initialization right away so corrupt databases swap cleanly to memory fallback.
          await db.execAsync(SCHEMA_SQL);
          return createCommentsCache(db, () => Date.now(), options);
        })
        .catch(() => fallback);
    }
    return backendPromise;
  }

  return {
    viewerKeyFor,
    captureEpoch: () => accountEpoch,
    readSpot: async (viewerKey, spotId) => {
      try {
        return await (await backend()).readSpot(viewerKey, spotId);
      } catch {
        return null;
      }
    },
    writeSpot: async (viewerKey, spotId, data, expectedEpoch) => {
      if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
        return false;
      }
      try {
        const target = await backend();
        if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
          return false;
        }
        return await target.writeSpot(viewerKey, spotId, data);
      } catch {
        return false;
      }
    },
    readPhoto: async (viewerKey, photoId) => {
      try {
        return await (await backend()).readPhoto(viewerKey, photoId);
      } catch {
        return null;
      }
    },
    writePhoto: async (viewerKey, photoId, dataUri, expectedEpoch) => {
      if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
        return false;
      }
      try {
        const target = await backend();
        if (viewerKey.startsWith('account:') && expectedEpoch !== undefined && expectedEpoch !== accountEpoch) {
          return false;
        }
        return await target.writePhoto(viewerKey, photoId, dataUri);
      } catch {
        return false;
      }
    },
    clearAccountEntries: async (keepUserId = null) => {
      accountEpoch += 1;
      try {
        await (await backend()).clearAccountEntries(keepUserId);
      } catch {
        // Ensure memory fallback is cleared even if SQLite fails.
      }
      await fallback.clearAccountEntries(keepUserId);
    },
  };
}
