import {randomBytes} from 'node:crypto';
import type {AccountDatabase, AccountIdentity, Database} from './database.ts';
import {canEditAvailability} from './availability.ts';
import {canEditComment, canReadComment, canReadCommentPhoto, canRemoveComment, normalizeCommentDraft, type CommentAccess, type CommentPrincipal} from './comment-policy.ts';
import type {CommentPhotoStorage} from './comment-photo-storage.ts';
import type {CommentScreener, ScreeningPhoto} from './comment-screening.ts';
import {sanitizeCommentPhoto, type CommentPhotoContentType} from './photo-sanitize.ts';
import {createAccountProfileStore} from './account-profile.ts';

export const PUBLIC_POSTING_TERMS_VERSION = '2026-12-25';
export const MAX_COMMENT_PHOTOS = 4;
export const MAX_COMMENT_BODY = 4000;
export const MAX_GUEST_NAME = 64;
export const MAX_REPORT_REASON = 1000;

export type CommentViewer =
  | {kind: 'account'; identity: AccountIdentity; username: string}
  | {kind: 'guest'; guestId: string | null};

export type PublicCommentPhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
};

export type PublicComment = {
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
  photos: PublicCommentPhoto[];
};

type CommentRow = {
  id: string;
  spot_id: string;
  author_kind: 'account' | 'guest';
  author_user_id: string | null;
  author_guest_id: string | null;
  author_name: string;
  profile_username: string | null;
  visibility: 'public' | 'private';
  body: string;
  moderation_status: 'approved' | 'held' | 'removed' | 'private';
  display_date: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

type PhotoRow = {
  id: string;
  comment_id: string | null;
  uploader_user_id: string;
  storage_key: string;
  content_type: CommentPhotoContentType;
  width: number;
  height: number;
  position: number;
};

export type StoreFailure =
  | {ok: false; status: number; code: string; error: string};

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

function isoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function principalKeyOf(viewer: CommentViewer): string | null {
  if (viewer.kind === 'account') return `account:${viewer.identity.storageId}`;
  return viewer.guestId ? `guest:${viewer.guestId}` : null;
}

function accessOf(row: Pick<CommentRow, 'visibility' | 'author_kind' | 'author_user_id' | 'author_guest_id'>): CommentAccess {
  return {
    visibility: row.visibility,
    author: row.author_kind === 'account'
      ? {kind: 'account', userId: row.author_user_id ?? ''}
      : {kind: 'guest', verifiedGuestId: row.author_guest_id ?? ''},
  };
}

function toPolicyPrincipal(viewer: CommentViewer, termsAccepted: boolean, validatedPhotoIds: readonly string[] = []): CommentPrincipal {
  if (viewer.kind === 'account') {
    return {
      kind: 'account',
      userId: viewer.identity.storageId,
      username: viewer.username,
      termsAccepted,
      validatedPhotoIds,
    };
  }
  return {
    kind: 'guest',
    verifiedGuestId: viewer.guestId,
    termsAccepted,
    validatedPhotoIds,
  };
}

function draftErrorToFailure(reason: 'invalid' | 'sign-in-required' | 'terms-required' | 'name-required' | 'content-required'): StoreFailure {
  if (reason === 'sign-in-required') return {ok: false, status: 401, code: reason, error: 'Sign in to add photos.'};
  if (reason === 'terms-required') return {ok: false, status: 403, code: reason, error: 'Accept the public posting terms before posting.'};
  if (reason === 'name-required') return {ok: false, status: 400, code: reason, error: 'Enter your name before posting.'};
  if (reason === 'content-required') return {ok: false, status: 400, code: reason, error: 'Write a comment or add a photo before posting.'};
  return {ok: false, status: 400, code: reason, error: 'Check your comment and try again.'};
}

function validatePhotoIdList(raw: unknown): string[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_COMMENT_PHOTOS) return null;
  const ids: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !/^[A-Za-z0-9_-]+$/.test(item)) return null;
    ids.push(item);
  }
  if (new Set(ids).size !== ids.length) return null;
  return ids;
}

function safeDisplayName(row: CommentRow): string {
  const candidate = row.author_kind === 'account' ? (row.profile_username ?? row.author_name) : row.author_name;
  return candidate.includes('@') ? 'Angler' : candidate;
}

async function hasAcceptedTerms(db: Database, viewer: CommentViewer): Promise<boolean> {
  const key = principalKeyOf(viewer);
  if (!key) return false;
  const row = await db.prepare(
    'SELECT terms_version FROM comment_terms_acceptances WHERE principal_key = $1',
  ).bind(key).first<{terms_version: string}>();
  return row?.terms_version === PUBLIC_POSTING_TERMS_VERSION;
}

async function isAccountBlockedByAdmin(db: Database, userId: string): Promise<boolean> {
  const row = await db.prepare(
    'SELECT blocked FROM moderated_accounts WHERE user_id = $1',
  ).bind(userId).first<{blocked: boolean}>();
  return row?.blocked === true;
}

async function blockedAuthorIdsFor(db: Database, viewer: CommentViewer): Promise<Set<string>> {
  const key = principalKeyOf(viewer);
  if (!key) return new Set();
  const rows = await db.prepare(
    'SELECT blocked_user_id FROM comment_user_blocks WHERE blocker_key = $1',
  ).bind(key).all<{blocked_user_id: string}>();
  return new Set(rows.results.map(r => r.blocked_user_id));
}

async function loadCommentById(db: Database, commentId: string): Promise<CommentRow | null> {
  return db.prepare(`
    SELECT c.id, c.spot_id, c.author_kind, c.author_user_id, c.author_guest_id,
           c.author_name, ap.username AS profile_username, c.visibility, c.body,
           c.moderation_status, c.display_date, c.created_at, c.updated_at
    FROM spot_comments c
    LEFT JOIN account_profiles ap ON ap.user_id = c.author_user_id
    WHERE c.id = $1
  `).bind(commentId).first<CommentRow>();
}

async function loadFullPhotosForComments(db: Database, commentIds: readonly string[]): Promise<Map<string, PublicCommentPhoto[]>> {
  const map = new Map<string, PublicCommentPhoto[]>();
  if (commentIds.length === 0) return map;
  const rows = await db.prepare(`
    SELECT id, comment_id, width, height, position
    FROM comment_photos
    WHERE comment_id = ANY($1::text[])
    ORDER BY position ASC, created_at ASC, id ASC
  `).bind([...commentIds]).all<{id: string; comment_id: string; width: number; height: number; position: number}>();
  for (const row of rows.results) {
    const list = map.get(row.comment_id) ?? [];
    list.push({id: row.id, url: `/api/comments/photos/${row.id}`, width: row.width, height: row.height});
    map.set(row.comment_id, list);
  }
  return map;
}

function serializeComment(row: CommentRow, viewer: CommentViewer, photos: PublicCommentPhoto[]): PublicComment {
  const access = accessOf(row);
  const policyPrincipal = toPolicyPrincipal(viewer, false, []);
  const isAuthor = canEditComment(access, policyPrincipal);
  const canReport = row.visibility === 'public' && row.moderation_status === 'approved' && !isAuthor;
  const canBlock = row.visibility === 'public' && row.moderation_status === 'approved' && row.author_kind === 'account' && !isAuthor;
  return {
    id: row.id,
    spotId: row.spot_id,
    authorKind: row.author_kind,
    authorName: safeDisplayName(row),
    visibility: row.visibility,
    body: row.body,
    moderationStatus: row.moderation_status === 'removed' ? 'held' : row.moderation_status,
    displayDate: row.display_date,
    createdAt: isoString(row.created_at),
    updatedAt: isoString(row.updated_at),
    canEdit: isAuthor,
    canDelete: canRemoveComment(access, policyPrincipal),
    canReport,
    canBlock,
    photos,
  };
}

async function runWithViewerWrite<T>(
  db: AccountDatabase,
  viewer: CommentViewer,
  work: (tx: Database) => Promise<T>,
): Promise<T> {
  if (viewer.kind === 'account') {
    return db.withAccountWrite(viewer.identity, work);
  }
  return work(db);
}

async function loadScreeningPhotos(
  storage: CommentPhotoStorage,
  rows: readonly PhotoRow[],
): Promise<ScreeningPhoto[]> {
  const out: ScreeningPhoto[] = [];
  for (const row of rows) {
    const bytes = await storage.get(row.storage_key);
    if (!bytes) {
      throw new Error(`Missing stored photo bytes for ${row.id}.`);
    }
    out.push({bytes, contentType: row.content_type});
  }
  return out;
}

export async function resolveCommentViewer(
  db: AccountDatabase,
  identity: AccountIdentity | null,
  guestId: string | null,
): Promise<CommentViewer> {
  if (!identity) return {kind: 'guest', guestId};
  const profile = await db.withAccountWrite(identity, tx => createAccountProfileStore(tx).getOrCreate(identity.storageId));
  return {kind: 'account', identity, username: profile.username};
}

export async function listSpotComments(
  db: Database,
  spotId: string,
  viewer: CommentViewer,
): Promise<{viewer: {kind: 'account' | 'guest'; username: string | null; termsAccepted: boolean}; comments: PublicComment[]}> {
  const [termsAccepted, blockedAuthors, rows] = await Promise.all([
    hasAcceptedTerms(db, viewer),
    blockedAuthorIdsFor(db, viewer),
    db.prepare(`
      SELECT c.id, c.spot_id, c.author_kind, c.author_user_id, c.author_guest_id,
             c.author_name, ap.username AS profile_username, c.visibility, c.body,
             c.moderation_status, c.display_date, c.created_at, c.updated_at
      FROM spot_comments c
      LEFT JOIN account_profiles ap ON ap.user_id = c.author_user_id
      WHERE c.spot_id = $1
      ORDER BY c.created_at DESC, c.id DESC
    `).bind(spotId).all<CommentRow>(),
  ]);
  const principal = toPolicyPrincipal(viewer, termsAccepted, []);
  const visibleRows = rows.results.filter(row => {
    if (row.moderation_status === 'removed') return false;
    const access = accessOf(row);
    if (!canReadComment(access, principal)) return false;
    if (row.moderation_status === 'held' && !canEditComment(access, principal)) return false;
    if (row.author_kind === 'account' && row.author_user_id && blockedAuthors.has(row.author_user_id) && !canEditComment(access, principal)) {
      return false;
    }
    return true;
  });
  const photoMap = await loadFullPhotosForComments(db, visibleRows.map(r => r.id));
  return {
    viewer: {
      kind: viewer.kind,
      username: viewer.kind === 'account' ? viewer.username : null,
      termsAccepted,
    },
    comments: visibleRows.map(row => serializeComment(row, viewer, photoMap.get(row.id) ?? [])),
  };
}

export async function acceptPublicPostingTerms(
  db: AccountDatabase,
  viewer: CommentViewer,
): Promise<{ok: true; termsAccepted: true; termsVersion: string} | StoreFailure> {
  const key = principalKeyOf(viewer);
  if (!key) return {ok: false, status: 400, code: 'invalid-guest', error: 'Could not verify your session. Refresh and try again.'};
  await runWithViewerWrite(db, viewer, async tx => {
    await tx.prepare(`
      INSERT INTO comment_terms_acceptances (principal_key, principal_kind, user_id, guest_id, terms_version, accepted_at)
      VALUES ($1, $2, $3, $4, $5, now())
      ON CONFLICT (principal_key) DO UPDATE
      SET terms_version = excluded.terms_version, accepted_at = now()
    `).bind(
      key,
      viewer.kind,
      viewer.kind === 'account' ? viewer.identity.storageId : null,
      viewer.kind === 'guest' ? viewer.guestId : null,
      PUBLIC_POSTING_TERMS_VERSION,
    ).run();
  });
  return {ok: true, termsAccepted: true, termsVersion: PUBLIC_POSTING_TERMS_VERSION};
}

export async function uploadCommentPhoto(
  db: AccountDatabase,
  photoStorage: CommentPhotoStorage,
  viewer: CommentViewer,
  rawBytes: Uint8Array,
): Promise<{ok: true; photo: PublicCommentPhoto} | StoreFailure> {
  if (viewer.kind !== 'account') {
    return {ok: false, status: 401, code: 'sign-in-required', error: 'Sign in to add photos.'};
  }
  if (await isAccountBlockedByAdmin(db, viewer.identity.storageId)) {
    return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot post comments or photos right now.'};
  }
  const sanitized = sanitizeCommentPhoto(rawBytes);
  if (!sanitized.ok) {
    return {ok: false, status: 400, code: 'invalid-photo', error: sanitized.reason};
  }
  const id = newId('pho');
  const extension = sanitized.contentType === 'image/png' ? 'png' : sanitized.contentType === 'image/webp' ? 'webp' : 'jpg';
  const storageKey = `${viewer.identity.storageId}/${id}.${extension}`;
  await photoStorage.put(storageKey, sanitized.bytes, sanitized.contentType);
  try {
    await db.withAccountWrite(viewer.identity, async tx => {
      if (await isAccountBlockedByAdmin(tx, viewer.identity.storageId)) {
        throw new Error('ACCOUNT_BLOCKED');
      }
      await tx.prepare(`
        INSERT INTO comment_photos (id, comment_id, uploader_user_id, storage_key, content_type, byte_length, width, height, position)
        VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, 0)
      `).bind(
        id,
        viewer.identity.storageId,
        storageKey,
        sanitized.contentType,
        sanitized.bytes.byteLength,
        sanitized.width,
        sanitized.height,
      ).run();
    });
  } catch (error) {
    await photoStorage.remove([storageKey]).catch(() => {});
    if (error instanceof Error && error.message === 'ACCOUNT_BLOCKED') {
      return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot post comments or photos right now.'};
    }
    throw error;
  }
  return {
    ok: true,
    photo: {
      id,
      url: `/api/comments/photos/${id}`,
      width: sanitized.width,
      height: sanitized.height,
    },
  };
}

export async function createComment(
  db: AccountDatabase,
  photoStorage: CommentPhotoStorage,
  screener: CommentScreener,
  viewer: CommentViewer,
  spotIds: ReadonlySet<string>,
  rawInput: unknown,
): Promise<{ok: true; comment: PublicComment} | StoreFailure> {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {ok: false, status: 400, code: 'invalid', error: 'Invalid comment request.'};
  }
  const input = rawInput as Record<string, unknown>;
  const spotId = typeof input.spotId === 'string' ? input.spotId.trim() : '';
  if (!spotIds.has(spotId)) {
    return {ok: false, status: 400, code: 'unknown-spot', error: 'Unknown fishing location.'};
  }
  const photoIds = validatePhotoIdList(input.photoIds);
  if (photoIds === null) {
    return {ok: false, status: 400, code: 'invalid-photos', error: `Attach up to ${MAX_COMMENT_PHOTOS} valid photos.`};
  }
  if (viewer.kind === 'guest' && (photoIds.length > 0 || input.photoRequested === true)) {
    return {ok: false, status: 401, code: 'sign-in-required', error: 'Sign in to add photos.'};
  }
  if (viewer.kind === 'account' && await isAccountBlockedByAdmin(db, viewer.identity.storageId)) {
    return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot post comments right now.'};
  }
  const visibilityRequested = input.visibility === 'private' ? 'private' : input.visibility === 'public' || input.visibility === undefined ? 'public' : 'invalid';
  if (visibilityRequested === 'invalid') {
    return {ok: false, status: 400, code: 'invalid', error: 'Choose Public or Private.'};
  }
  if (viewer.kind === 'guest' && visibilityRequested === 'private') {
    return {ok: false, status: 400, code: 'invalid', error: 'Sign in to save private comments.'};
  }
  const storedTerms = visibilityRequested === 'public' ? await hasAcceptedTerms(db, viewer) : true;
  const draftPayload: Record<string, unknown> = {
    ...(input.text !== undefined ? {text: input.text} : {}),
    ...(input.name !== undefined ? {name: input.name} : {}),
    visibility: visibilityRequested,
    ...(photoIds.length > 0 || input.photoRequested === true ? {photoRequested: true} : {}),
  };
  const normalized = normalizeCommentDraft(draftPayload, toPolicyPrincipal(viewer, storedTerms, photoIds));
  if (!normalized.ok) return draftErrorToFailure(normalized.reason);
  if (normalized.draft.text.length > MAX_COMMENT_BODY) {
    return {ok: false, status: 400, code: 'too-long', error: `Keep comments under ${MAX_COMMENT_BODY.toLocaleString('en-US')} characters.`};
  }
  if (viewer.kind === 'guest' && normalized.draft.authorName.length > MAX_GUEST_NAME) {
    return {ok: false, status: 400, code: 'too-long', error: `Keep names under ${MAX_GUEST_NAME} characters.`};
  }

  let stagedPhotos: PhotoRow[] = [];
  if (photoIds.length > 0) {
    if (viewer.kind !== 'account') {
      return {ok: false, status: 401, code: 'sign-in-required', error: 'Sign in to add photos.'};
    }
    const found = await db.prepare(`
      SELECT id, comment_id, uploader_user_id, storage_key, content_type, width, height, position
      FROM comment_photos
      WHERE id = ANY($1::text[]) AND uploader_user_id = $2 AND comment_id IS NULL
    `).bind(photoIds, viewer.identity.storageId).all<PhotoRow>();
    if (found.results.length !== photoIds.length) {
      return {ok: false, status: 400, code: 'invalid-photos', error: 'One or more attached photos could not be found. Please upload them again.'};
    }
    const byId = new Map(found.results.map(row => [row.id, row]));
    stagedPhotos = photoIds.map(id => byId.get(id)!);
  }

  let moderationStatus: 'approved' | 'held' | 'private' = 'private';
  let moderationReason: string | null = null;
  if (normalized.draft.visibility === 'public') {
    let screeningPhotos: ScreeningPhoto[] = [];
    try {
      screeningPhotos = await loadScreeningPhotos(photoStorage, stagedPhotos);
    } catch {
      return {ok: false, status: 503, code: 'photo-unavailable', error: 'One or more photos could not be read. Please try again.'};
    }
    const decision = await screener.screen({text: normalized.draft.text, photos: screeningPhotos});
    moderationStatus = decision.status;
    moderationReason = decision.reason;
  }

  const commentId = newId('cmt');
  try {
    await runWithViewerWrite(db, viewer, async tx => {
      if (viewer.kind === 'account' && await isAccountBlockedByAdmin(tx, viewer.identity.storageId)) {
        throw new Error('ACCOUNT_BLOCKED');
      }
      await tx.prepare(`
        INSERT INTO spot_comments (
          id, spot_id, author_kind, author_user_id, author_guest_id,
          author_name, visibility, body, moderation_status, moderation_reason
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `).bind(
        commentId,
        spotId,
        viewer.kind,
        viewer.kind === 'account' ? viewer.identity.storageId : null,
        viewer.kind === 'guest' ? viewer.guestId : null,
        normalized.draft.authorName,
        normalized.draft.visibility,
        normalized.draft.text,
        moderationStatus,
        moderationReason,
      ).run();
      for (let i = 0; i < stagedPhotos.length; i++) {
        const updated = await tx.prepare(`
          UPDATE comment_photos
          SET comment_id = $1, position = $2
          WHERE id = $3 AND uploader_user_id = $4 AND comment_id IS NULL
        `).bind(commentId, i, stagedPhotos[i].id, viewer.kind === 'account' ? viewer.identity.storageId : '').run();
        if (updated.meta.changes !== 1) {
          throw new Error('PHOTO_CONFLICT');
        }
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_BLOCKED') {
      return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot post comments right now.'};
    }
    if (error instanceof Error && error.message === 'PHOTO_CONFLICT') {
      return {ok: false, status: 409, code: 'photo-conflict', error: 'One of the attached photos was already used.'};
    }
    throw error;
  }

  const saved = await loadCommentById(db, commentId);
  if (!saved) {
    return {ok: false, status: 500, code: 'missing-after-insert', error: 'Could not load the saved comment.'};
  }
  const photos = stagedPhotos.map(row => ({
    id: row.id,
    url: `/api/comments/photos/${row.id}`,
    width: row.width,
    height: row.height,
  }));
  return {ok: true, comment: serializeComment(saved, viewer, photos)};
}

export async function updateComment(
  db: AccountDatabase,
  photoStorage: CommentPhotoStorage,
  screener: CommentScreener,
  viewer: CommentViewer,
  commentId: string,
  rawInput: unknown,
): Promise<{ok: true; comment: PublicComment} | StoreFailure> {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {ok: false, status: 400, code: 'invalid', error: 'Invalid edit request.'};
  }
  const existing = await loadCommentById(db, commentId);
  if (!existing || existing.moderation_status === 'removed') {
    return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
  }
  const principal = toPolicyPrincipal(viewer, true, []);
  if (!canEditComment(accessOf(existing), principal)) {
    return {ok: false, status: 403, code: 'forbidden', error: 'You can only edit your own comments.'};
  }
  if (viewer.kind === 'account' && await isAccountBlockedByAdmin(db, viewer.identity.storageId)) {
    return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot edit comments right now.'};
  }
  const input = rawInput as Record<string, unknown>;
  const nextVisibility = input.visibility === undefined
    ? existing.visibility
    : input.visibility === 'public' || input.visibility === 'private'
      ? input.visibility
      : null;
  if (nextVisibility === null || (viewer.kind === 'guest' && nextVisibility === 'private')) {
    return {ok: false, status: 400, code: 'invalid', error: 'Invalid visibility option.'};
  }
  const nextText = input.text === undefined ? existing.body : typeof input.text === 'string' ? input.text.trim() : null;
  if (nextText === null) {
    return {ok: false, status: 400, code: 'invalid', error: 'Invalid comment text.'};
  }
  if (nextText.length > MAX_COMMENT_BODY) {
    return {ok: false, status: 400, code: 'too-long', error: `Keep comments under ${MAX_COMMENT_BODY.toLocaleString('en-US')} characters.`};
  }

  const currentPhotos = await db.prepare(`
    SELECT id, comment_id, uploader_user_id, storage_key, content_type, width, height, position
    FROM comment_photos
    WHERE comment_id = $1
    ORDER BY position ASC, created_at ASC, id ASC
  `).bind(commentId).all<PhotoRow>();

  let nextPhotoIds: string[];
  if (input.photoIds === undefined) {
    nextPhotoIds = currentPhotos.results.map(r => r.id);
  } else {
    const parsed = validatePhotoIdList(input.photoIds);
    if (parsed === null) {
      return {ok: false, status: 400, code: 'invalid-photos', error: `Attach up to ${MAX_COMMENT_PHOTOS} valid photos.`};
    }
    if (viewer.kind === 'guest' && parsed.length > 0) {
      return {ok: false, status: 401, code: 'sign-in-required', error: 'Sign in to add photos.'};
    }
    nextPhotoIds = parsed;
  }

  if (nextText.length === 0 && nextPhotoIds.length === 0) {
    return {ok: false, status: 400, code: 'content-required', error: 'Write a comment or keep at least one photo.'};
  }
  if (nextVisibility === 'public' && !await hasAcceptedTerms(db, viewer)) {
    return {ok: false, status: 403, code: 'terms-required', error: 'Accept the public posting terms before posting.'};
  }

  let nextPhotos: PhotoRow[] = [];
  if (nextPhotoIds.length > 0) {
    if (viewer.kind !== 'account') {
      return {ok: false, status: 401, code: 'sign-in-required', error: 'Sign in to add photos.'};
    }
    const candidates = await db.prepare(`
      SELECT id, comment_id, uploader_user_id, storage_key, content_type, width, height, position
      FROM comment_photos
      WHERE id = ANY($1::text[]) AND uploader_user_id = $2 AND (comment_id IS NULL OR comment_id = $3)
    `).bind(nextPhotoIds, viewer.identity.storageId, commentId).all<PhotoRow>();
    if (candidates.results.length !== nextPhotoIds.length) {
      return {ok: false, status: 400, code: 'invalid-photos', error: 'One or more attached photos could not be found.'};
    }
    const byId = new Map(candidates.results.map(r => [r.id, r]));
    nextPhotos = nextPhotoIds.map(id => byId.get(id)!);
  }

  let moderationStatus: 'approved' | 'held' | 'private' = 'private';
  let moderationReason: string | null = null;
  if (nextVisibility === 'public') {
    let screeningPhotos: ScreeningPhoto[] = [];
    try {
      screeningPhotos = await loadScreeningPhotos(photoStorage, nextPhotos);
    } catch {
      return {ok: false, status: 503, code: 'photo-unavailable', error: 'One or more photos could not be read. Please try again.'};
    }
    const decision = await screener.screen({text: nextText, photos: screeningPhotos});
    moderationStatus = decision.status;
    moderationReason = decision.reason;
  }

  const nextIdSet = new Set(nextPhotoIds);
  const removedPhotos = currentPhotos.results.filter(p => !nextIdSet.has(p.id));
  try {
    await runWithViewerWrite(db, viewer, async tx => {
      if (viewer.kind === 'account' && await isAccountBlockedByAdmin(tx, viewer.identity.storageId)) {
        throw new Error('ACCOUNT_BLOCKED');
      }
      await tx.prepare(`
        UPDATE spot_comments
        SET body = $1, visibility = $2, moderation_status = $3, moderation_reason = $4, updated_at = now()
        WHERE id = $5
      `).bind(nextText, nextVisibility, moderationStatus, moderationReason, commentId).run();
      for (const removed of removedPhotos) {
        await tx.prepare('DELETE FROM comment_photos WHERE id = $1 AND comment_id = $2').bind(removed.id, commentId).run();
      }
      for (let i = 0; i < nextPhotos.length; i++) {
        const updated = await tx.prepare(`
          UPDATE comment_photos
          SET comment_id = $1, position = $2
          WHERE id = $3 AND uploader_user_id = $4 AND (comment_id IS NULL OR comment_id = $1)
        `).bind(commentId, i, nextPhotos[i].id, viewer.kind === 'account' ? viewer.identity.storageId : '').run();
        if (updated.meta.changes !== 1) throw new Error('PHOTO_CONFLICT');
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_BLOCKED') {
      return {ok: false, status: 403, code: 'account-blocked', error: 'Your account cannot edit comments right now.'};
    }
    if (error instanceof Error && error.message === 'PHOTO_CONFLICT') {
      return {ok: false, status: 409, code: 'photo-conflict', error: 'One of the attached photos was already used.'};
    }
    throw error;
  }
  if (removedPhotos.length > 0) {
    await photoStorage.remove(removedPhotos.map(p => p.storage_key)).catch(() => {});
  }

  const updated = await loadCommentById(db, commentId);
  if (!updated) return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
  const photos = nextPhotos.map(row => ({
    id: row.id,
    url: `/api/comments/photos/${row.id}`,
    width: row.width,
    height: row.height,
  }));
  return {ok: true, comment: serializeComment(updated, viewer, photos)};
}

export async function deleteComment(
  db: AccountDatabase,
  photoStorage: CommentPhotoStorage,
  viewer: CommentViewer,
  commentId: string,
): Promise<{ok: true; deleted: true} | StoreFailure> {
  const existing = await loadCommentById(db, commentId);
  if (!existing || existing.moderation_status === 'removed') {
    return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
  }
  if (!canRemoveComment(accessOf(existing), toPolicyPrincipal(viewer, false, []))) {
    return {ok: false, status: 403, code: 'forbidden', error: 'You can only delete your own comments.'};
  }
  const photoKeys = await runWithViewerWrite(db, viewer, async tx => {
    const photos = await tx.prepare(
      'DELETE FROM comment_photos WHERE comment_id = $1 RETURNING storage_key',
    ).bind(commentId).all<{storage_key: string}>();
    await tx.prepare('DELETE FROM spot_comments WHERE id = $1').bind(commentId).run();
    return photos.results.map(r => r.storage_key);
  });
  if (photoKeys.length > 0) {
    await photoStorage.remove(photoKeys).catch(() => {});
  }
  return {ok: true, deleted: true};
}

export async function reportComment(
  db: AccountDatabase,
  viewer: CommentViewer,
  commentId: string,
  rawReason: unknown,
): Promise<{ok: true; reported: true} | StoreFailure> {
  const reporterKey = principalKeyOf(viewer);
  if (!reporterKey) {
    return {ok: false, status: 400, code: 'invalid-guest', error: 'Could not verify your session. Refresh and try again.'};
  }
  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (reason.length > MAX_REPORT_REASON) {
    return {ok: false, status: 400, code: 'too-long', error: `Keep report notes under ${MAX_REPORT_REASON} characters.`};
  }
  const target = await loadCommentById(db, commentId);
  if (!target || target.visibility !== 'public' || target.moderation_status !== 'approved') {
    return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
  }
  await runWithViewerWrite(db, viewer, async tx => {
    await tx.prepare(`
      INSERT INTO comment_reports (comment_id, reporter_key, reporter_kind, reporter_user_id, reporter_guest_id, reason, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'open')
      ON CONFLICT (comment_id, reporter_key) DO UPDATE
      SET reason = CASE WHEN excluded.reason <> '' THEN excluded.reason ELSE comment_reports.reason END,
          status = 'open'
    `).bind(
      commentId,
      reporterKey,
      viewer.kind,
      viewer.kind === 'account' ? viewer.identity.storageId : null,
      viewer.kind === 'guest' ? viewer.guestId : null,
      reason,
    ).run();
  });
  return {ok: true, reported: true};
}

export async function blockCommentAuthor(
  db: AccountDatabase,
  viewer: CommentViewer,
  commentId: string,
): Promise<{ok: true; blocked: true} | StoreFailure> {
  const blockerKey = principalKeyOf(viewer);
  if (!blockerKey) {
    return {ok: false, status: 400, code: 'invalid-guest', error: 'Could not verify your session. Refresh and try again.'};
  }
  const target = await loadCommentById(db, commentId);
  if (!target || target.visibility !== 'public' || target.moderation_status !== 'approved') {
    return {ok: false, status: 404, code: 'not-found', error: 'Comment not found.'};
  }
  if (target.author_kind !== 'account' || !target.author_user_id) {
    return {ok: false, status: 400, code: 'cannot-block-guest', error: 'Only account authors can be blocked.'};
  }
  if (viewer.kind === 'account' && target.author_user_id === viewer.identity.storageId) {
    return {ok: false, status: 400, code: 'cannot-block-self', error: 'You cannot block your own account.'};
  }
  await runWithViewerWrite(db, viewer, async tx => {
    await tx.prepare(`
      INSERT INTO comment_user_blocks (blocker_key, blocker_user_id, blocked_user_id)
      VALUES ($1, $2, $3)
      ON CONFLICT (blocker_key, blocked_user_id) DO NOTHING
    `).bind(
      blockerKey,
      viewer.kind === 'account' ? viewer.identity.storageId : null,
      target.author_user_id,
    ).run();
  });
  return {ok: true, blocked: true};
}

export async function readAuthorizedCommentPhoto(
  db: Database,
  photoStorage: CommentPhotoStorage,
  viewer: CommentViewer,
  photoId: string,
  adminUserId?: string | null,
): Promise<{ok: true; bytes: Uint8Array; contentType: CommentPhotoContentType} | StoreFailure> {
  const row = await db.prepare(`
    SELECT p.id, p.comment_id, p.uploader_user_id, p.storage_key, p.content_type,
           c.visibility, c.author_kind, c.author_user_id, c.author_guest_id, c.moderation_status
    FROM comment_photos p
    LEFT JOIN spot_comments c ON c.id = p.comment_id
    WHERE p.id = $1
  `).bind(photoId).first<{
    id: string;
    comment_id: string | null;
    uploader_user_id: string;
    storage_key: string;
    content_type: CommentPhotoContentType;
    visibility: 'public' | 'private' | null;
    author_kind: 'account' | 'guest' | null;
    author_user_id: string | null;
    author_guest_id: string | null;
    moderation_status: 'approved' | 'held' | 'removed' | 'private' | null;
  }>();
  if (!row) {
    return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
  }
  const principal = toPolicyPrincipal(viewer, false, []);
  if (row.comment_id === null) {
    if (viewer.kind !== 'account' || viewer.identity.storageId !== row.uploader_user_id) {
      return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
    }
  } else {
    if (!row.visibility || !row.author_kind || !row.moderation_status || row.moderation_status === 'removed') {
      return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
    }
    const access = accessOf({
      visibility: row.visibility,
      author_kind: row.author_kind,
      author_user_id: row.author_user_id,
      author_guest_id: row.author_guest_id,
    });
    // Allow the site administrator to inspect photos on public comments during moderation, never private comments.
    const isAdminReadingPublic =
      row.visibility === 'public' &&
      viewer.kind === 'account' &&
      canEditAvailability(viewer.identity.storageId, adminUserId);
    if (!canReadCommentPhoto(access, principal)) {
      return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
    }
    if (row.moderation_status === 'held' && !canEditComment(access, principal) && !isAdminReadingPublic) {
      return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
    }
    if (row.author_kind === 'account' && row.author_user_id && !canEditComment(access, principal) && !isAdminReadingPublic) {
      const blocked = await blockedAuthorIdsFor(db, viewer);
      if (blocked.has(row.author_user_id)) {
        return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
      }
    }
  }
  const bytes = await photoStorage.get(row.storage_key);
  if (!bytes) {
    return {ok: false, status: 404, code: 'not-found', error: 'Photo not found.'};
  }
  return {ok: true, bytes, contentType: row.content_type};
}
