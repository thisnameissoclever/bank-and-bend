import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {
  guardAccountWrite,
  type AccountDatabase,
  type AccountIdentity,
  type Database,
  type DatabaseResult,
  type Statement,
} from '../lib/database.ts';
import {createMemoryPhotoStorage} from '../lib/comment-photo-storage.ts';
import {createCommentRoutes} from '../lib/comment-routes.ts';
import type {CommentScreener} from '../lib/comment-screening.ts';
import {containsExifOrGpsMetadata} from '../lib/photo-sanitize.ts';
import {
  createCommentsCache,
  createMemoryCommentsCache,
  openDeviceCommentsCache,
  type CommentsDatabase,
  type CommentItem,
  type CommentViewerState,
  viewerKeyFor,
} from '../mobile/src/comments-cache.ts';
import {
  base64ToBytes,
  bytesToBase64,
  CommentsClientError,
  createMobileCommentsClient,
  ensureCameraPermission,
  GUEST_COMMENTER_STORAGE_KEY,
} from '../mobile/src/comments-client.ts';
import {createSpotSectionScroller} from '../mobile/src/spot-detail-scroll.ts';
import type {AccountSession} from '../mobile/src/account-favorites.ts';
import type {StorageAdapter} from '../mobile/src/account-settings-client.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const GUEST_SECRET = 'mobile-test-secret-for-guest-tokens-123456';
const ORIGIN = 'http://127.0.0.1:46948';

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function sampleJpegWithGps(): Uint8Array {
  const exif = new TextEncoder().encode('Exif\0\0GPSInfo45.7341,-122.7123');
  const app1 = concat(
    new Uint8Array([0xff, 0xe1, ((exif.byteLength + 2) >>> 8) & 0xff, (exif.byteLength + 2) & 0xff]),
    exif,
  );
  const sof0 = new Uint8Array([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x20, 0x01, 0x01, 0x11, 0x00]);
  const sos = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xff, 0x00, 0x55]);
  return concat(new Uint8Array([0xff, 0xd8]), app1, sof0, sos, new Uint8Array([0xff, 0xd9]));
}

function createMemoryStorage(): StorageAdapter & {values: Map<string, string>} {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
    async removeItem(key) { values.delete(key); },
  };
}

function createPgliteCommentsAdapter(pg: PGlite): CommentsDatabase {
  const toPgSql = (sql: string) => {
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
  };
  return {
    async execAsync(sql) { await pg.exec(sql.replace(/\bupdated_at INTEGER\b/g, 'updated_at BIGINT')); },
    async runAsync(sql, ...params) {
      const res = await pg.query(toPgSql(sql), params);
      return {changes: res.affectedRows ?? 0};
    },
    async getFirstAsync<T>(sql: string, ...params: (string | number | null)[]) {
      const res = await pg.query<T>(toPgSql(sql), params);
      return res.rows[0] ?? null;
    },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) {
      const res = await pg.query<T>(toPgSql(sql), params);
      return res.rows;
    },
  };
}

async function setupServer() {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/002-comments.sql', import.meta.url), 'utf8'));
  await pg.query('INSERT INTO auth.users VALUES ($1), ($2)', [USER_A, USER_B]);
  await pg.query("INSERT INTO account_profiles VALUES ($1, 'Cedar River'), ($2, 'Moss Pine')", [USER_A, USER_B]);

  const bindRunner = (runner: {query: typeof pg.query}): Database => {
    class Query implements Statement {
      values: unknown[] = [];
      sql: string;
      constructor(sql: string) { this.sql = sql; }
      bind(...values: unknown[]) { this.values = values; return this; }
      async run(): Promise<DatabaseResult> {
        const result = await runner.query<Record<string, unknown>>(this.sql, this.values);
        return {results: result.rows, meta: {changes: result.affectedRows ?? 0}, success: true};
      }
      async all<T>() { return {results: (await this.run()).results as T[]}; }
      async first<T>() { return (await this.all<T>()).results[0] ?? null; }
    }
    return {
      prepare(sql) { return new Query(sql); },
      async batch(statements) {
        return pg.transaction(async tx => {
          const out: DatabaseResult[] = [];
          for (const statement of statements) {
            const q = statement as Query;
            const res = await tx.query<Record<string, unknown>>(q.sql, q.values);
            out.push({results: res.rows, meta: {changes: res.affectedRows ?? 0}, success: true});
          }
          return out;
        });
      },
    };
  };

  const baseDb = bindRunner(pg);
  const db: AccountDatabase = {
    ...baseDb,
    async withAccountWrite<T>(identity: AccountIdentity, work: (tx: Database) => Promise<T>) {
      return pg.transaction(async tx => guardAccountWrite(bindRunner(tx as unknown as typeof pg), identity, work));
    },
  };
  const storage = createMemoryPhotoStorage();
  const screener: CommentScreener = {
    async screen() { return {status: 'approved', reason: null}; },
  };
  const routes = createCommentRoutes({
    getDatabase: () => db,
    getAccountIdentity: async req => {
      const auth = req.headers.get('authorization');
      if (auth === 'Bearer token-a') return {authId: USER_A, storageId: USER_A};
      if (auth === 'Bearer token-b') return {authId: USER_B, storageId: USER_B};
      return null;
    },
    getPhotoStorage: () => storage,
    getScreener: () => screener,
    spotIds: new Set(['kress-lake']),
    guestSecret: GUEST_SECRET,
  });

  const capturedUploadBodies: Uint8Array[] = [];
  const serverFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(urlStr);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = init?.body;
    if (url.pathname === '/api/comments/photos' && method === 'POST' && body instanceof ArrayBuffer) {
      capturedUploadBodies.push(new Uint8Array(body.slice(0)));
    }
    const req = new Request(urlStr, init);
    if (url.pathname === '/api/comments' && method === 'GET') return routes.listComments(req);
    if (url.pathname === '/api/comments' && method === 'POST') return routes.postComment(req);
    if (url.pathname === '/api/comments/terms' && method === 'POST') return routes.acceptTerms(req);
    if (url.pathname === '/api/comments/photos' && method === 'POST') return routes.uploadPhoto(req);
    if (url.pathname === '/api/comments/blocks' && method === 'POST') return routes.blockAuthor(req);
    const photoMatch = url.pathname.match(/^\/api\/comments\/photos\/([^/]+)$/);
    if (photoMatch && method === 'GET') return routes.getPhoto(req, decodeURIComponent(photoMatch[1]));
    const reportMatch = url.pathname.match(/^\/api\/comments\/([^/]+)\/report$/);
    if (reportMatch && method === 'POST') return routes.submitReport(req, decodeURIComponent(reportMatch[1]));
    const commentMatch = url.pathname.match(/^\/api\/comments\/([^/]+)$/);
    if (commentMatch && method === 'PATCH') return routes.patchComment(req, decodeURIComponent(commentMatch[1]));
    if (commentMatch && method === 'DELETE') return routes.removeComment(req, decodeURIComponent(commentMatch[1]));
    return Response.json({error: 'Not found'}, {status: 404});
  };

  return {pg, storage, routes, serverFetch, capturedUploadBodies};
}

test('base64 helpers round-trip arbitrary binary payloads without Node Buffer', () => {
  const bytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42]);
  const encoded = bytesToBase64(bytes);
  assert.deepEqual(Array.from(base64ToBytes(encoded)), Array.from(bytes));
});

test('SQLite comments cache isolates viewers and clears private account entries on switch or sign-out', async () => {
  const pg = new PGlite();
  try {
    const cache = createCommentsCache(createPgliteCommentsAdapter(pg));
    const userAKey = viewerKeyFor(USER_A);
    const guestKey = viewerKeyFor(null);
    const viewerA: CommentViewerState = {kind: 'account', username: 'Cedar River', termsAccepted: true};
    const privateComment: CommentItem = {
      id: 'cmt-priv',
      spotId: 'kress-lake',
      authorKind: 'account',
      authorName: 'Cedar River',
      visibility: 'private',
      body: 'Secret log bend',
      moderationStatus: 'private',
      displayDate: '2026-12-25',
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
      canEdit: true,
      canDelete: true,
      canReport: false,
      canBlock: false,
      photos: [{id: 'p-priv', url: '/api/comments/photos/p-priv', width: 32, height: 16}],
    };
    const guestViewer: CommentViewerState = {kind: 'guest', username: null, termsAccepted: false};
    const publicComment: CommentItem = {
      ...privateComment,
      id: 'cmt-pub',
      authorKind: 'guest',
      authorName: 'Jordan',
      visibility: 'public',
      body: 'East bank open',
      moderationStatus: 'approved',
      photos: [],
    };
    const photoUri = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    await cache.writeSpot(userAKey, 'kress-lake', {viewer: viewerA, comments: [privateComment]});
    await cache.writePhoto(userAKey, 'p-priv', photoUri);
    await cache.writeSpot(guestKey, 'kress-lake', {viewer: guestViewer, comments: [publicComment]});

    const readA = await cache.readSpot(userAKey, 'kress-lake');
    assert.equal(readA?.comments.length, 1);
    assert.equal(readA?.photosById['p-priv'], photoUri);

    // Switching to user B removes user A private cache while preserving guest public cache.
    await cache.clearAccountEntries(USER_B);
    assert.equal(await cache.readSpot(userAKey, 'kress-lake'), null);
    assert.equal(await cache.readPhoto(userAKey, 'p-priv'), null);
    const readGuest = await cache.readSpot(guestKey, 'kress-lake');
    assert.equal(readGuest?.comments[0]?.body, 'East bank open');

    // Re-add user A entry, then clear all accounts on sign-out.
    await cache.writeSpot(userAKey, 'kress-lake', {viewer: viewerA, comments: [privateComment]});
    await cache.writePhoto(userAKey, 'p-priv', photoUri);
    await cache.clearAccountEntries(null);
    assert.equal(await cache.readSpot(userAKey, 'kress-lake'), null);
    assert.equal(await cache.readPhoto(userAKey, 'p-priv'), null);
  } finally {
    await pg.close();
  }
});

test('mobile comments client strips EXIF and GPS on device before upload and enforces full lifecycle', async () => {
  const server = await setupServer();
  try {
    let session: AccountSession | null = null;
    const guestStore = createMemoryStorage();
    const client = createMobileCommentsClient({
      getSession: () => session,
      guestStore,
      fetch: server.serverFetch,
      origin: ORIGIN,
    });

    // Reject invalid files locally with zero network requests.
    session = {userId: USER_A, accessToken: 'token-a'};
    await assert.rejects(
      () => client.prepareAndUploadPhoto(new TextEncoder().encode('not-an-image')),
      (error: unknown) => error instanceof CommentsClientError && error.code === 'invalid-photo',
    );
    assert.equal(server.capturedUploadBodies.length, 0);

    // Guest flow: bootstrap X-Guest-Token, persist it, refuse photo upload, accept terms, post public comment.
    session = null;
    await assert.rejects(
      () => client.prepareAndUploadPhoto(sampleJpegWithGps()),
      (error: unknown) => error instanceof CommentsClientError && error.code === 'sign-in-required',
    );
    await client.acceptTerms('kress-lake');
    const savedToken = guestStore.values.get(GUEST_COMMENTER_STORAGE_KEY);
    assert.ok(savedToken && savedToken.startsWith('gst_'));
    const guestPost = await client.postComment({
      spotId: 'kress-lake',
      name: 'Taylor',
      text: 'Gravel parking looked dry.',
      visibility: 'public',
    });
    assert.equal(guestPost.authorKind, 'guest');

    // Signed-in User A: GPS-tagged JPEG is stripped BEFORE leaving the phone and stored clean.
    session = {userId: USER_A, accessToken: 'token-a'};
    const rawGpsJpeg = sampleJpegWithGps();
    assert.equal(containsExifOrGpsMetadata(rawGpsJpeg), true);
    const uploaded = await client.prepareAndUploadPhoto(rawGpsJpeg);
    assert.equal(server.capturedUploadBodies.length, 1);
    assert.equal(containsExifOrGpsMetadata(server.capturedUploadBodies[0]), false);
    assert.equal(new TextDecoder('latin1').decode(server.capturedUploadBodies[0]).includes('45.7341'), false);
    assert.ok(uploaded.dataUri.startsWith('data:image/jpeg;base64,'));

    // Photo-only private comment, text + photo public comment, edit, delete, report, and block.
    const privatePhotoOnly = await client.postComment({
      spotId: 'kress-lake',
      text: '',
      visibility: 'private',
      photoIds: [uploaded.photo.id],
    });
    assert.equal(privatePhotoOnly.visibility, 'private');
    assert.equal(privatePhotoOnly.photos.length, 1);

    const fetchedOwnPhoto = await client.fetchPhotoDataUri(uploaded.photo.id);
    assert.ok(fetchedOwnPhoto && fetchedOwnPhoto.startsWith('data:image/jpeg;base64,'));

    await client.acceptTerms('kress-lake');
    const uploadedPublic = await client.prepareAndUploadPhoto(sampleJpegWithGps());
    assert.equal(server.capturedUploadBodies.length, 2);
    assert.equal(containsExifOrGpsMetadata(server.capturedUploadBodies[1]), false);
    const publicBoth = await client.postComment({
      spotId: 'kress-lake',
      text: 'West reeds produced early.',
      visibility: 'public',
      photoIds: [uploadedPublic.photo.id],
    });
    assert.equal(publicBoth.visibility, 'public');

    const edited = await client.patchComment(publicBoth.id, {
      spotId: 'kress-lake',
      text: 'West reeds produced at dawn.',
      visibility: 'public',
      photoIds: [uploadedPublic.photo.id],
    });
    assert.equal(edited.body, 'West reeds produced at dawn.');

    // User B and guest cannot see User A's private comment or fetch its photo.
    session = {userId: USER_B, accessToken: 'token-b'};
    const bList = await client.listComments('kress-lake');
    assert.equal(bList.comments.some(c => c.id === privatePhotoOnly.id), false);
    assert.equal(await client.fetchPhotoDataUri(uploaded.photo.id), null);

    // User B reports and blocks User A.
    await client.reportComment(publicBoth.id, 'Duplicate report', 'kress-lake');
    await client.blockAuthor(publicBoth.id, 'kress-lake');
    const bAfterBlock = await client.listComments('kress-lake');
    assert.equal(bAfterBlock.comments.some(c => c.id === publicBoth.id), false);

    session = null;
    const guestList = await client.listComments('kress-lake');
    assert.equal(guestList.comments.some(c => c.id === privatePhotoOnly.id), false);
    assert.equal(guestList.comments.some(c => c.id === publicBoth.id), true);

    // User A deletes the public comment cleanly.
    session = {userId: USER_A, accessToken: 'token-a'};
    await client.deleteComment(publicBoth.id, 'kress-lake');
    const aAfterDelete = await client.listComments('kress-lake');
    assert.equal(aAfterDelete.comments.some(c => c.id === publicBoth.id), false);
  } finally {
    await server.pg.close();
  }
});

test('mobile comments client aborts with stale-session when account switches mid-flight', async () => {
  let session: AccountSession | null = {userId: USER_A, accessToken: 'token-a'};
  const guestStore = createMemoryStorage();
  const switchingFetch: typeof fetch = async () => {
    session = {userId: USER_B, accessToken: 'token-b'};
    return Response.json(
      {viewer: {kind: 'account', username: 'Cedar River', termsAccepted: true}, comments: []},
      {status: 200, headers: {'X-Confirmed-Account': USER_A}},
    );
  };
  const client = createMobileCommentsClient({
    getSession: () => session,
    guestStore,
    fetch: switchingFetch,
    origin: ORIGIN,
  });
  await assert.rejects(
    () => client.listComments('kress-lake'),
    (error: unknown) => error instanceof CommentsClientError && error.code === 'stale-session',
  );
});

test('mobile comments client refuses guest downgrade and missing account confirmation header', async () => {
  const session: AccountSession = {userId: USER_A, accessToken: 'token-a'};
  const guestStore = createMemoryStorage();
  const downgradeFetch: typeof fetch = async () => Response.json(
    {viewer: {kind: 'guest', username: null, termsAccepted: false}, comments: []},
    {status: 200},
  );
  const client = createMobileCommentsClient({
    getSession: () => session,
    guestStore,
    fetch: downgradeFetch,
    origin: ORIGIN,
  });
  await assert.rejects(
    () => client.listComments('kress-lake'),
    (error: unknown) => error instanceof CommentsClientError && error.code === 'stale-session',
  );
});

test('concurrent guest token bootstrap keeps the accepted token when an earlier response lands late', async () => {
  const guestStore = createMemoryStorage();
  let callCount = 0;
  let resolveFirst!: (res: Response) => void;
  const firstPromise = new Promise<Response>(resolve => { resolveFirst = resolve; });
  const raceFetch: typeof fetch = async (input) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (urlStr.includes('/api/comments/terms')) {
      return Response.json({termsAccepted: true}, {status: 200});
    }
    callCount++;
    if (callCount === 1) return firstPromise;
    return Response.json(
      {viewer: {kind: 'guest', username: null, termsAccepted: false}, comments: []},
      {status: 200, headers: {'X-Guest-Token': 'gst_222222222222222222222222.sig2'}},
    );
  };
  const client = createMobileCommentsClient({
    getSession: () => null,
    guestStore,
    fetch: raceFetch,
    origin: ORIGIN,
  });
  const listPromise = client.listComments('kress-lake');
  const termsPromise = client.acceptTerms('kress-lake');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(callCount, 1, 'Concurrent bootstrap must coalesce onto a single GET');
  resolveFirst(Response.json(
    {viewer: {kind: 'guest', username: null, termsAccepted: false}, comments: []},
    {status: 200, headers: {'X-Guest-Token': 'gst_111111111111111111111111.sig1'}},
  ));
  await Promise.all([listPromise, termsPromise]);
  assert.equal(guestStore.values.get(GUEST_COMMENTER_STORAGE_KEY), 'gst_111111111111111111111111.sig1');
});

test('comments cache enforces 64-photo cap, epoch rejection, corruption handling, and memory fallback', async () => {
  const pg = new PGlite();
  try {
    let liveUser: string | null = USER_A;
    let tick = 1000;
    const cache = createCommentsCache(createPgliteCommentsAdapter(pg), () => ++tick, {
      guardWrite: key => !key.startsWith('account:') || liveUser === key.slice('account:'.length),
    });
    const userAKey = viewerKeyFor(USER_A);
    const validUri = 'data:image/png;base64,iVBORw0KGgo=';
    for (let i = 0; i < 66; i++) {
      await cache.writePhoto(userAKey, `p-${i}`, validUri);
    }
    assert.equal(await cache.readPhoto(userAKey, 'p-0'), null);
    assert.equal(await cache.readPhoto(userAKey, 'p-1'), null);
    assert.equal(await cache.readPhoto(userAKey, 'p-65'), validUri);

    // Invalid data URI and stale epoch writes are rejected.
    assert.equal(await cache.writePhoto(userAKey, 'p-bad', 'javascript:alert(1)'), false);
    const staleEpoch = cache.captureEpoch();
    const clearPromise = cache.clearAccountEntries(null);
    assert.equal(await cache.writePhoto(userAKey, 'p-stale', validUri, staleEpoch), false);
    await clearPromise;
    assert.equal(await cache.readPhoto(userAKey, 'p-stale'), null);

    // Guard blocks write when session already switched.
    liveUser = USER_B;
    assert.equal(await cache.writePhoto(userAKey, 'p-wrong-user', validUri), false);

    // Corrupt JSON payload returns null cleanly.
    await pg.query(
      'INSERT INTO comments_spot_cache (viewer_key, spot_id, payload, updated_at) VALUES ($1, $2, $3, $4)',
      ['guest', 'corrupt-spot', '{not-json', 1],
    );
    assert.equal(await cache.readSpot('guest', 'corrupt-spot'), null);

    // Memory cache parity for eviction and account isolation.
    const mem = createMemoryCommentsCache();
    for (let i = 0; i < 66; i++) await mem.writePhoto(userAKey, `m-${i}`, validUri);
    assert.equal(await mem.readPhoto(userAKey, 'm-0'), null);
    assert.equal(await mem.readPhoto(userAKey, 'm-65'), validUri);
    await mem.clearAccountEntries(null);
    assert.equal(await mem.readPhoto(userAKey, 'm-65'), null);

    // Device cache swaps cleanly to memory fallback if schema initialization fails.
    const broken = openDeviceCommentsCache({
      openDatabase: async () => ({
        async execAsync() { throw new Error('SQLITE_CORRUPT'); },
        async runAsync() { throw new Error('SQLITE_CORRUPT'); },
        async getFirstAsync() { throw new Error('SQLITE_CORRUPT'); },
        async getAllAsync() { throw new Error('SQLITE_CORRUPT'); },
      }),
    });
    assert.equal(await broken.writePhoto('guest', 'fallback-p', validUri), true);
    assert.equal(await broken.readPhoto('guest', 'fallback-p'), validUri);
  } finally {
    await pg.close();
  }
});

test('mobile comments client rejects >5 MB files locally and strips PNG and WebP metadata before upload', async () => {
  const sent: Uint8Array[] = [];
  const fakeFetch: typeof fetch = async (_input, init) => {
    if (init?.body instanceof ArrayBuffer) sent.push(new Uint8Array(init.body.slice(0)));
    return Response.json({photo: {id: 'pho_ok', url: '/api/comments/photos/pho_ok', width: 1, height: 1}}, {status: 201});
  };
  const client = createMobileCommentsClient({
    getSession: () => ({userId: USER_A, accessToken: 'tok'}),
    guestStore: createMemoryStorage(),
    fetch: fakeFetch,
    origin: ORIGIN,
  });

  // Oversized upload rejected locally before fetch.
  await assert.rejects(
    () => client.prepareAndUploadPhoto(new Uint8Array(5 * 1024 * 1024 + 1)),
    (error: unknown) => error instanceof CommentsClientError && error.code === 'invalid-photo',
  );
  assert.equal(sent.length, 0);

  // PNG with tEXt metadata chunk is stripped cleanly.
  const crcTable = new Uint32Array(256).map((_, i) => {
    let c = i;
    for (let b = 0; b < 8; b++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const pngChunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.byteLength);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.byteLength, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    let c = 0xffffffff;
    for (let i = 4; i < 8 + data.byteLength; i++) c = crcTable[(c ^ out[i]) & 0xff] ^ (c >>> 8);
    dv.setUint32(8 + data.byteLength, (c ^ 0xffffffff) >>> 0, false);
    return out;
  };
  const ihdr = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const textMeta = new TextEncoder().encode('GPS\x0045.7341,-122.7123');
  const idat = new Uint8Array([0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]);
  const png = concat(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('tEXt', textMeta),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  );
  assert.equal(containsExifOrGpsMetadata(png), true);
  await client.prepareAndUploadPhoto(png);
  assert.equal(containsExifOrGpsMetadata(sent[0]), false);

  // WebP with VP8X EXIF flag and EXIF chunk is stripped cleanly.
  const webpChunk = (fourcc: string, data: Uint8Array) => {
    const padded = data.byteLength + (data.byteLength & 1);
    const out = new Uint8Array(8 + padded);
    for (let i = 0; i < 4; i++) out[i] = fourcc.charCodeAt(i);
    new DataView(out.buffer).setUint32(4, data.byteLength, true);
    out.set(data, 8);
    return out;
  };
  const vp8x = new Uint8Array([0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const vp8l = new Uint8Array([0x2f, 0, 0, 0, 0]);
  const exifData = new TextEncoder().encode('GPS45.7341');
  const body = concat(webpChunk('VP8X', vp8x), webpChunk('EXIF', exifData), webpChunk('VP8L', vp8l));
  const riff = new Uint8Array(12);
  riff.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(riff.buffer).setUint32(4, 4 + body.byteLength, true);
  riff.set([0x57, 0x45, 0x42, 0x50], 8);
  const webp = concat(riff, body);
  assert.equal(containsExifOrGpsMetadata(webp), true);
  await client.prepareAndUploadPhoto(webp);
  assert.equal(containsExifOrGpsMetadata(sent[1]), false);
});

test('camera permission checks current state and opens settings when permanently denied', async () => {
  let asked = 0;
  let prompted = 0;
  const alreadyGranted = await ensureCameraPermission({
    getPermission: async () => ({granted: true, canAskAgain: true}),
    requestPermission: async () => { asked++; return {granted: true, canAskAgain: true}; },
    promptOpenSettings: () => { prompted++; },
  });
  assert.equal(alreadyGranted, 'granted');
  assert.equal(asked, 0);
  assert.equal(prompted, 0);

  const deniedRetryable = await ensureCameraPermission({
    getPermission: async () => ({granted: false, canAskAgain: true}),
    requestPermission: async () => { asked++; return {granted: false, canAskAgain: true}; },
    promptOpenSettings: () => { prompted++; },
  });
  assert.equal(deniedRetryable, 'denied');
  assert.equal(asked, 1);
  assert.equal(prompted, 0);

  const becameBlocked = await ensureCameraPermission({
    getPermission: async () => ({granted: false, canAskAgain: true}),
    requestPermission: async () => { asked++; return {granted: false, canAskAgain: false}; },
    promptOpenSettings: () => { prompted++; },
  });
  assert.equal(becameBlocked, 'settings');
  assert.equal(asked, 2);
  assert.equal(prompted, 1);

  const blockedInitially = await ensureCameraPermission({
    getPermission: async () => ({granted: false, canAskAgain: false}),
    requestPermission: async () => { asked++; return {granted: true, canAskAgain: true}; },
    promptOpenSettings: () => { prompted++; },
  });
  assert.equal(blockedInitially, 'settings');
  assert.equal(asked, 2);
  assert.equal(prompted, 2);
});

test('createSpotSectionScroller waits for fresh offsets, cancels stale frames, and clears buckets across tabs', () => {
  const frames = new Map<number, () => void>();
  const canceled: number[] = [];
  const scrolled: number[] = [];
  let nextId = 1;
  const scroller = createSpotSectionScroller({
    initialPage: 'overview',
    initialTarget: 'stocking',
    scheduleFrame: (cb) => {
      const id = nextId++;
      frames.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      canceled.push(id);
      frames.delete(id);
    },
    scrollToY: (y) => scrolled.push(y),
  });
  const flushNextFrame = () => {
    const first = frames.entries().next();
    assert.equal(first.done, false, 'Expected a queued animation frame');
    const [id, cb] = first.value;
    frames.delete(id);
    cb();
  };

  // startAtStocking waits for bodyY, tabsHeight, and stocking offset before scrolling.
  scroller.syncContext('kress-lake', 'overview', 'kress-lake|day1|false|1');
  scroller.setTabsHeight(44);
  scroller.setSectionPosition('stocking', 'overview', 'kress-lake|day1|false|1', 620);
  assert.equal(frames.size, 0);
  scroller.setBodyY(300);
  assert.equal(frames.size, 1);
  flushNextFrame();
  assert.deepEqual(scrolled, [300 + 620 - 44 - 8]);

  // Fast tab switch cancels the old pending frame and delivers the new tab scroll without dropping it.
  assert.equal(scroller.requestSectionScroll('stocking'), 'overview');
  assert.equal(frames.size, 1);
  const staleFrameId = [...frames.keys()][0];
  scroller.requestBodyScroll('comments');
  assert.ok(canceled.includes(staleFrameId));
  assert.equal(frames.size, 0);
  scroller.syncContext('kress-lake', 'comments', 'kress-lake');
  assert.equal(frames.size, 1);
  flushNextFrame();
  assert.deepEqual(scrolled, [868, 300 - 44 - 8]);

  // Even when a stale frame runs anyway, it reschedules for the active target instead of stranding pending.
  const staleCallbacks: (() => void)[] = [];
  const stubbornScrolled: number[] = [];
  const stubbornScroller = createSpotSectionScroller({
    initialPage: 'overview',
    scheduleFrame: (cb) => {
      const id = nextId++;
      staleCallbacks.push(cb);
      return id;
    },
    cancelFrame: () => {},
    scrollToY: (y) => stubbornScrolled.push(y),
  });
  stubbornScroller.syncContext('kress-lake', 'overview', 'ov1');
  stubbornScroller.setTabsHeight(40);
  stubbornScroller.setBodyY(200);
  stubbornScroller.setSectionPosition('stocking', 'overview', 'ov1', 500);
  stubbornScroller.requestSectionScroll('stocking');
  const firstOverviewFrame = staleCallbacks.shift()!;
  stubbornScroller.requestBodyScroll('comments');
  stubbornScroller.syncContext('kress-lake', 'comments', 'kress-lake');
  assert.equal(stubbornScrolled.length, 0);
  firstOverviewFrame();
  assert.equal(stubbornScrolled.length, 0);
  const rescheduledCommentsFrame = staleCallbacks.pop()!;
  rescheduledCommentsFrame();
  assert.deepEqual(stubbornScrolled, [200 - 40 - 8]);

  // Stale offsets from previous tab visits and previous layout signatures are cleared and ignored.
  assert.equal(scroller.requestSectionScroll('scenery'), 'scores');
  scroller.syncContext('kress-lake', 'scores', 'scores-uncapped');
  scroller.setSectionPosition('scenery', 'scores', 'scores-uncapped', 900);
  flushNextFrame();
  assert.equal(scrolled[scrolled.length - 1], 300 + 900 - 44 - 8);

  // Switch back to overview, then return to scores with a capped layout signature.
  scroller.syncContext('kress-lake', 'overview', 'kress-lake|day1|false|1');
  assert.equal(scroller.requestSectionScroll('scenery'), 'scores');
  scroller.syncContext('kress-lake', 'scores', 'scores-capped');
  const countBeforeFresh = scrolled.length;
  // A late callback from the old signature must be ignored.
  scroller.setSectionPosition('scenery', 'scores', 'scores-uncapped', 900);
  assert.equal(frames.size, 0);
  // Fresh layout reports the shifted offset and scrolls accurately.
  scroller.setSectionPosition('scenery', 'scores', 'scores-capped', 1020);
  flushNextFrame();
  assert.equal(scrolled.length, countBeforeFresh + 1);
  assert.equal(scrolled[scrolled.length - 1], 300 + 1020 - 44 - 8);

  // StrictMode unmount/remount preserves initialTarget so startAtStocking still scrolls.
  const strictFrames = new Map<number, () => void>();
  const strictScrolled: number[] = [];
  const strictScroller = createSpotSectionScroller({
    initialPage: 'overview',
    initialTarget: 'stocking',
    scheduleFrame: (cb) => {
      const id = nextId++;
      strictFrames.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      strictFrames.delete(id);
    },
  });
  strictScroller.setScrollHandler((y) => strictScrolled.push(y));
  strictScroller.dispose();
  strictScroller.setScrollHandler((y) => strictScrolled.push(y));
  strictScroller.syncContext('kress-lake', 'overview', 'ov-strict');
  strictScroller.setTabsHeight(44);
  strictScroller.setBodyY(280);
  strictScroller.setSectionPosition('stocking', 'overview', 'ov-strict', 600);
  assert.equal(strictFrames.size, 1);
  const [strictId, strictCb] = strictFrames.entries().next().value!;
  strictFrames.delete(strictId);
  strictCb();
  assert.deepEqual(strictScrolled, [280 + 600 - 44 - 8]);

  // Pre-commit layout updates on overview cannot consume requestBodyScroll('comments').
  const preCommitFrames = new Map<number, () => void>();
  const preCommitScrolled: number[] = [];
  const preCommitScroller = createSpotSectionScroller({
    initialPage: 'overview',
    scheduleFrame: (cb) => {
      const id = nextId++;
      preCommitFrames.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      preCommitFrames.delete(id);
    },
    scrollToY: (y) => preCommitScrolled.push(y),
  });
  preCommitScroller.syncContext('kress-lake', 'overview', 'ov-pre');
  preCommitScroller.setTabsHeight(44);
  preCommitScroller.setBodyY(300);
  preCommitScroller.requestBodyScroll('comments');
  preCommitScroller.setBodyY(310);
  preCommitScroller.setSectionPosition('stocking', 'overview', 'ov-pre', 550);
  assert.equal(preCommitFrames.size, 0);
  preCommitScroller.syncContext('kress-lake', 'comments', 'kress-lake');
  assert.equal(preCommitFrames.size, 1);
  const [pcId, pcCb] = preCommitFrames.entries().next().value!;
  preCommitFrames.delete(pcId);
  pcCb();
  assert.deepEqual(preCommitScrolled, [310 - 44 - 8]);
});

function findKeyedSpotCommentsPath(tsxSource: string): {
  foundComments: number;
  insideScrollView: boolean;
  keyedTags: string[];
} {
  const sf = ts.createSourceFile('SpotDetails.tsx', tsxSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const jsxStack: Array<{tag: string; hasKey: boolean}> = [];
  let foundComments = 0;
  let insideScrollView = false;
  const keyedTags: string[] = [];

  const inspectOpening = (opening: ts.JsxOpeningLikeElement) => {
    const tag = opening.tagName.getText(sf);
    const hasKey = opening.attributes.properties.some(
      (prop) => ts.isJsxAttribute(prop) && prop.name.getText(sf) === 'key',
    );
    return {tag, hasKey};
  };

  const recordIfComments = () => {
    foundComments += 1;
    const scrollIdx = jsxStack.map((entry) => entry.tag).lastIndexOf('ScrollView');
    if (scrollIdx >= 0) {
      insideScrollView = true;
      for (const entry of jsxStack.slice(scrollIdx)) {
        if (entry.hasKey) keyedTags.push(entry.tag);
      }
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node)) {
      const entry = inspectOpening(node.openingElement);
      jsxStack.push(entry);
      if (entry.tag === 'SpotComments') recordIfComments();
      ts.forEachChild(node, visit);
      jsxStack.pop();
      return;
    }
    if (ts.isJsxSelfClosingElement(node)) {
      const entry = inspectOpening(node);
      jsxStack.push(entry);
      if (entry.tag === 'SpotComments') recordIfComments();
      ts.forEachChild(node, visit);
      jsxStack.pop();
      return;
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return {foundComments, insideScrollView, keyedTags};
}

test('SpotDetails keeps SpotComments and every ancestor inside ScrollView unkeyed', () => {
  const source = readFileSync('mobile/src/SpotDetails.tsx', 'utf8');
  const real = findKeyedSpotCommentsPath(source);
  assert.equal(real.foundComments, 1);
  assert.equal(real.insideScrollView, true);
  assert.deepEqual(real.keyedTags, []);

  // Comments and string literals must not trigger false failures.
  const benign = findKeyedSpotCommentsPath(
    '<ScrollView>{/* <View key="commented"> */}<View testID="key=1"><SpotComments /></View></ScrollView>',
  );
  assert.deepEqual(benign.keyedTags, []);

  // Keyed ancestors and key attributes after JSX props must both be caught.
  const keyedAncestor = findKeyedSpotCommentsPath(
    '<ScrollView><View key={epoch}><SpotComments /></View></ScrollView>',
  );
  assert.deepEqual(keyedAncestor.keyedTags, ['View']);

  const keyedAfterJsxProp = findKeyedSpotCommentsPath(
    '<ScrollView><View><SpotComments header={<Text />} key={epoch} /></View></ScrollView>',
  );
  assert.deepEqual(keyedAfterJsxProp.keyedTags, ['SpotComments']);
});
