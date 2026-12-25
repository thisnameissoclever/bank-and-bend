import {
  containsExifOrGpsMetadata,
  MAX_COMMENT_PHOTO_BYTES,
  sanitizeCommentPhoto,
} from '@bank-and-bend/core/photo-sanitize';
import type {AccountSession} from './account-favorites.ts';
import type {StorageAdapter} from './account-settings-client.ts';
import {resolveMobileApiOrigin} from './api-origin.ts';
import type {CommentItem, CommentPhotoItem, CommentViewerState} from './comments-cache.ts';

export const GUEST_COMMENTER_STORAGE_KEY = 'guest-commenter-token-v1';
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type CommentsClientErrorCode =
  | 'auth'
  | 'stale-session'
  | 'sign-in-required'
  | 'terms-required'
  | 'invalid-photo'
  | 'request-failed'
  | 'timeout'
  | 'cancelled'
  | 'invalid-response';

export class CommentsClientError extends Error {
  readonly code: CommentsClientErrorCode;
  readonly status?: number;
  constructor(code: CommentsClientErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'CommentsClientError';
    this.code = code;
    this.status = status;
  }
}

export type MobileCommentsClientOptions = {
  getSession(): AccountSession | null;
  guestStore: StorageAdapter;
  fetch?: typeof fetch;
  origin?: string;
  timeoutMs?: number;
};

export type ListCommentsResult = {
  viewer: CommentViewerState;
  comments: CommentItem[];
  confirmedAccountId: string | null;
};

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.byteLength;
    const hasC = i + 2 < bytes.byteLength;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += BASE64_ALPHABET[(triplet >>> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >>> 12) & 0x3f];
    out += hasB ? BASE64_ALPHABET[(triplet >>> 6) & 0x3f] : '=';
    out += hasC ? BASE64_ALPHABET[triplet & 0x3f] : '=';
  }
  return out;
}

export function base64ToBytes(encoded: string): Uint8Array {
  const clean = encoded.replace(/[\r\n\s]/g, '');
  if (clean.length === 0) return new Uint8Array(0);
  if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new Error('Invalid base64 payload.');
  }
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const output = new Uint8Array((clean.length / 4) * 3 - padding);
  let outPos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(clean[i]);
    const c1 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_ALPHABET.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_ALPHABET.indexOf(clean[i + 3]);
    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    output[outPos++] = (triplet >>> 16) & 0xff;
    if (clean[i + 2] !== '=') output[outPos++] = (triplet >>> 8) & 0xff;
    if (clean[i + 3] !== '=') output[outPos++] = triplet & 0xff;
  }
  return output;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sameSession(a: AccountSession | null, b: AccountSession | null): boolean {
  if (a === null && b === null) return true;
  if (!a || !b) return false;
  return a.userId === b.userId && a.accessToken === b.accessToken;
}

function isRedirected(response: Response, expectedUrl: string): boolean {
  return response.redirected === true ||
    (typeof response.url === 'string' && response.url.length > 0 && response.url !== expectedUrl);
}

function parseErrorPayload(data: unknown, fallback: string): {error: string; code?: string} {
  if (isObject(data)) {
    const message = typeof data.error === 'string' && data.error.trim().length > 0 ? data.error.trim() : fallback;
    const code = typeof data.code === 'string' ? data.code : undefined;
    return {error: message, code};
  }
  return {error: fallback};
}

function parseCommentPhoto(value: unknown): CommentPhotoItem | null {
  if (
    !isObject(value) ||
    typeof value.id !== 'string' ||
    typeof value.url !== 'string' ||
    typeof value.width !== 'number' ||
    typeof value.height !== 'number'
  ) {
    return null;
  }
  return {id: value.id, url: value.url, width: value.width, height: value.height};
}

function parseCommentItem(value: unknown): CommentItem | null {
  if (
    !isObject(value) ||
    typeof value.id !== 'string' ||
    typeof value.spotId !== 'string' ||
    (value.authorKind !== 'account' && value.authorKind !== 'guest') ||
    (value.visibility !== 'public' && value.visibility !== 'private') ||
    (value.moderationStatus !== 'approved' && value.moderationStatus !== 'held' && value.moderationStatus !== 'private')
  ) {
    return null;
  }
  const photos: CommentPhotoItem[] = [];
  if (Array.isArray(value.photos)) {
    for (const raw of value.photos) {
      const parsed = parseCommentPhoto(raw);
      if (parsed) photos.push(parsed);
    }
  }
  return {
    id: value.id,
    spotId: value.spotId,
    authorKind: value.authorKind,
    authorName: typeof value.authorName === 'string' ? value.authorName : 'Angler',
    visibility: value.visibility,
    body: typeof value.body === 'string' ? value.body : '',
    moderationStatus: value.moderationStatus,
    displayDate: typeof value.displayDate === 'string' ? value.displayDate : null,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
    canEdit: value.canEdit === true,
    canDelete: value.canDelete === true,
    canReport: value.canReport === true,
    canBlock: value.canBlock === true,
    photos,
  };
}

function parseViewer(value: unknown): CommentViewerState | null {
  if (!isObject(value) || (value.kind !== 'account' && value.kind !== 'guest')) return null;
  return {
    kind: value.kind,
    username: typeof value.username === 'string' ? value.username : null,
    termsAccepted: value.termsAccepted === true,
  };
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  if (signal?.aborted) throw new CommentsClientError('cancelled', 'Request canceled.');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const stopped = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new CommentsClientError('timeout', 'The request timed out. Please try again.'));
    }, timeoutMs);
    onAbort = () => {
      controller.abort();
      reject(new CommentsClientError('cancelled', 'Request canceled.'));
    };
    signal?.addEventListener('abort', onAbort, {once: true});
  });
  try {
    return await Promise.race([
      stopped,
      fetcher(url, {...init, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal}),
    ]);
  } catch (error) {
    if (error instanceof CommentsClientError) throw error;
    throw new CommentsClientError('request-failed', 'Could not reach Bank & Bend right now.');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

export function createMobileCommentsClient(options: MobileCommentsClientOptions) {
  const fetcher = options.fetch ?? globalThis.fetch;
  const origin = options.origin ?? resolveMobileApiOrigin();
  const timeoutMs = options.timeoutMs ?? 12000;
  let guestTokenLoaded = false;
  let guestToken: string | null = null;
  let pendingGuestBootstrap: Promise<void> | null = null;

  async function readGuestToken(): Promise<string | null> {
    if (guestTokenLoaded) return guestToken;
    try {
      const saved = await options.guestStore.getItem(GUEST_COMMENTER_STORAGE_KEY);
      guestToken = saved && saved.startsWith('gst_') ? saved : null;
    } catch {
      guestToken = null;
    }
    guestTokenLoaded = true;
    return guestToken;
  }

  async function saveGuestTokenFromResponse(response: Response, sentGuestToken: string | null): Promise<void> {
    if (snapshotSession()) return;
    const incoming = response.headers.get('X-Guest-Token')?.trim();
    if (!incoming || !incoming.startsWith('gst_') || incoming === guestToken) return;
    // Do not clobber a newer guest token saved by another request while this one was in flight.
    if (guestToken !== sentGuestToken) return;
    guestToken = incoming;
    guestTokenLoaded = true;
    try {
      await options.guestStore.setItem(GUEST_COMMENTER_STORAGE_KEY, incoming);
    } catch {
      // In-memory guest token remains active for the session if storage fails.
    }
  }

  function snapshotSession(): AccountSession | null {
    const current = options.getSession();
    if (!current || !current.userId || !current.accessToken) return null;
    return {userId: current.userId, accessToken: current.accessToken};
  }

  function assertUnchanged(expected: AccountSession | null): void {
    if (!sameSession(expected, snapshotSession())) {
      throw new CommentsClientError('stale-session', 'Account changed. Please try again.', 412);
    }
  }

  async function buildAuthHeaders(expected: AccountSession | null, extra: Record<string, string> = {}): Promise<{
    headers: Record<string, string>;
    sentGuestToken: string | null;
  }> {
    if (expected) {
      return {
        headers: {
          Authorization: `Bearer ${expected.accessToken}`,
          'X-Confirmed-Account': expected.userId,
          ...extra,
        },
        sentGuestToken: null,
      };
    }
    const token = await readGuestToken();
    return {
      headers: {
        ...(token ? {'X-Guest-Token': token} : {}),
        ...extra,
      },
      sentGuestToken: token,
    };
  }

  async function listComments(spotId: string, signal?: AbortSignal): Promise<ListCommentsResult> {
    const expected = snapshotSession();
    const url = `${origin}/api/comments?spotId=${encodeURIComponent(spotId)}`;
    const run = async (): Promise<ListCommentsResult> => {
      const {headers, sentGuestToken} = await buildAuthHeaders(expected);
      const response = await fetchWithTimeout(fetcher, url, {method: 'GET', headers}, timeoutMs, signal);
      assertUnchanged(expected);
      if (!expected) await saveGuestTokenFromResponse(response, sentGuestToken);
      if (response.status === 401) throw new CommentsClientError('auth', 'Sign in again to continue.', 401);
      if (response.status === 412) throw new CommentsClientError('stale-session', 'Account changed. Please try again.', 412);
      if (isRedirected(response, url)) throw new CommentsClientError('request-failed', 'Could not load comments right now.');
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new CommentsClientError('invalid-response', 'Could not load comments right now.');
      }
      assertUnchanged(expected);
      if (!response.ok) {
        const parsedError = parseErrorPayload(data, 'Could not load comments right now.');
        throw new CommentsClientError('request-failed', parsedError.error, response.status);
      }
      if (!isObject(data)) throw new CommentsClientError('invalid-response', 'Could not load comments right now.');
      const viewer = parseViewer(data.viewer);
      if (!viewer || !Array.isArray(data.comments)) {
        throw new CommentsClientError('invalid-response', 'Could not load comments right now.');
      }
      const confirmedAccountId = response.headers.get('X-Confirmed-Account');
      // Refuse a guest downgrade or mismatched account header so signed-in caches stay intact.
      if (expected && (confirmedAccountId !== expected.userId || viewer.kind !== 'account')) {
        throw new CommentsClientError('stale-session', 'Account verification failed. Sign in again.', 412);
      }
      const comments: CommentItem[] = [];
      for (const raw of data.comments) {
        const item = parseCommentItem(raw);
        if (item) comments.push(item);
      }
      return {
        viewer,
        comments,
        confirmedAccountId,
      };
    };
    const promise = run();
    // Register synchronously before any await so concurrent guest writes coalesce onto this GET.
    if (!expected && !guestToken && !pendingGuestBootstrap) {
      const bootstrap = promise.then(() => undefined).catch(() => undefined).finally(() => {
        if (pendingGuestBootstrap === bootstrap) pendingGuestBootstrap = null;
      });
      pendingGuestBootstrap = bootstrap;
    }
    return promise;
  }

  async function ensureGuestToken(spotId: string, signal?: AbortSignal): Promise<void> {
    if (snapshotSession()) return;
    if (pendingGuestBootstrap) {
      await pendingGuestBootstrap;
      if (snapshotSession() || (await readGuestToken())) return;
    }
    if (await readGuestToken()) return;
    if (!pendingGuestBootstrap) {
      await listComments(spotId, signal);
      return;
    }
    await pendingGuestBootstrap;
    if (!snapshotSession() && !(await readGuestToken())) {
      await listComments(spotId, signal);
    }
  }

  async function sendJson(
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    expected: AccountSession | null,
    payload: unknown | undefined,
    fallbackError: string,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const {headers, sentGuestToken} = await buildAuthHeaders(
      expected,
      payload === undefined ? {} : {'Content-Type': 'application/json'},
    );
    const response = await fetchWithTimeout(
      fetcher,
      url,
      {
        method,
        headers,
        ...(payload === undefined ? {} : {body: JSON.stringify(payload)}),
      },
      timeoutMs,
      signal,
    );
    assertUnchanged(expected);
    if (!expected) await saveGuestTokenFromResponse(response, sentGuestToken);
    if (isRedirected(response, url)) throw new CommentsClientError('request-failed', fallbackError);
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new CommentsClientError('invalid-response', fallbackError, response.status);
    }
    assertUnchanged(expected);
    if (!response.ok) {
      const {error, code} = parseErrorPayload(data, fallbackError);
      if (code === 'sign-in-required') throw new CommentsClientError('sign-in-required', error, response.status);
      if (code === 'terms-required') throw new CommentsClientError('terms-required', error, response.status);
      if (response.status === 401) throw new CommentsClientError('auth', error, 401);
      if (response.status === 412) throw new CommentsClientError('stale-session', error, 412);
      throw new CommentsClientError('request-failed', error, response.status);
    }
    if (!isObject(data)) throw new CommentsClientError('invalid-response', fallbackError, response.status);
    return data;
  }

  async function acceptTerms(spotId: string, signal?: AbortSignal): Promise<{termsAccepted: boolean}> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(spotId, signal);
    const data = await sendJson(
      `${origin}/api/comments/terms`,
      'POST',
      expected,
      undefined,
      'Could not save your agreement. Please try again.',
      signal,
    );
    return {termsAccepted: data.termsAccepted === true};
  }

  async function postComment(
    input: {
      spotId: string;
      text: string;
      visibility: 'public' | 'private';
      name?: string;
      photoIds?: string[];
    },
    signal?: AbortSignal,
  ): Promise<CommentItem> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(input.spotId, signal);
    const payload = expected
      ? {
          spotId: input.spotId,
          text: input.text,
          visibility: input.visibility,
          ...(input.photoIds && input.photoIds.length > 0 ? {photoIds: input.photoIds} : {}),
        }
      : {
          spotId: input.spotId,
          text: input.text,
          visibility: 'public' as const,
          name: (input.name ?? '').trim(),
        };
    const data = await sendJson(
      `${origin}/api/comments`,
      'POST',
      expected,
      payload,
      'Could not post your comment. Please try again.',
      signal,
    );
    const comment = parseCommentItem(data.comment);
    if (!comment) throw new CommentsClientError('invalid-response', 'Could not post your comment. Please try again.');
    return comment;
  }

  async function patchComment(
    commentId: string,
    input: {
      spotId: string;
      text: string;
      visibility?: 'public' | 'private';
      photoIds?: string[];
    },
    signal?: AbortSignal,
  ): Promise<CommentItem> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(input.spotId, signal);
    const payload = expected
      ? {
          text: input.text,
          ...(input.visibility ? {visibility: input.visibility} : {}),
          ...(input.photoIds ? {photoIds: input.photoIds} : {}),
        }
      : {text: input.text};
    const data = await sendJson(
      `${origin}/api/comments/${encodeURIComponent(commentId)}`,
      'PATCH',
      expected,
      payload,
      'Could not save your changes.',
      signal,
    );
    const comment = parseCommentItem(data.comment);
    if (!comment) throw new CommentsClientError('invalid-response', 'Could not save your changes.');
    return comment;
  }

  async function deleteComment(commentId: string, spotId: string, signal?: AbortSignal): Promise<void> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(spotId, signal);
    const data = await sendJson(
      `${origin}/api/comments/${encodeURIComponent(commentId)}`,
      'DELETE',
      expected,
      undefined,
      'Could not delete that comment.',
      signal,
    );
    if (data.deleted !== true) throw new CommentsClientError('request-failed', 'Could not delete that comment.');
  }

  async function reportComment(commentId: string, reason: string, spotId: string, signal?: AbortSignal): Promise<void> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(spotId, signal);
    const data = await sendJson(
      `${origin}/api/comments/${encodeURIComponent(commentId)}/report`,
      'POST',
      expected,
      {reason},
      'Could not submit that report.',
      signal,
    );
    if (data.reported !== true) throw new CommentsClientError('request-failed', 'Could not submit that report.');
  }

  async function blockAuthor(commentId: string, spotId: string, signal?: AbortSignal): Promise<void> {
    const expected = snapshotSession();
    if (!expected) await ensureGuestToken(spotId, signal);
    const data = await sendJson(
      `${origin}/api/comments/blocks`,
      'POST',
      expected,
      {commentId},
      'Could not block that account.',
      signal,
    );
    if (data.blocked !== true) throw new CommentsClientError('request-failed', 'Could not block that account.');
  }

  async function prepareAndUploadPhoto(
    rawBytes: Uint8Array,
    signal?: AbortSignal,
  ): Promise<{photo: CommentPhotoItem; dataUri: string}> {
    const expected = snapshotSession();
    if (!expected) {
      throw new CommentsClientError('sign-in-required', 'Sign in to add photos.', 401);
    }
    // Strip EXIF, GPS, XMP, IPTC, ICC, and comments on the device before any bytes leave the phone.
    const sanitized = sanitizeCommentPhoto(rawBytes);
    if (!sanitized.ok) {
      throw new CommentsClientError('invalid-photo', sanitized.reason);
    }
    if (containsExifOrGpsMetadata(sanitized.bytes)) {
      throw new CommentsClientError('invalid-photo', 'Could not strip photo metadata.');
    }
    const url = `${origin}/api/comments/photos`;
    const {headers} = await buildAuthHeaders(expected, {'Content-Type': sanitized.contentType});
    const cleanBuffer = sanitized.bytes.slice().buffer;
    const response = await fetchWithTimeout(
      fetcher,
      url,
      {method: 'POST', headers, body: cleanBuffer},
      Math.max(timeoutMs, 25000),
      signal,
    );
    assertUnchanged(expected);
    if (isRedirected(response, url)) {
      throw new CommentsClientError('request-failed', 'Could not upload that photo.');
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new CommentsClientError('invalid-response', 'Could not upload that photo.', response.status);
    }
    assertUnchanged(expected);
    if (!response.ok) {
      const {error, code} = parseErrorPayload(data, 'Could not upload that photo.');
      if (code === 'sign-in-required') throw new CommentsClientError('sign-in-required', error, response.status);
      if (response.status === 401) throw new CommentsClientError('auth', error, 401);
      if (response.status === 412) throw new CommentsClientError('stale-session', error, 412);
      throw new CommentsClientError('request-failed', error, response.status);
    }
    const photo = isObject(data) ? parseCommentPhoto(data.photo) : null;
    if (!photo) throw new CommentsClientError('invalid-response', 'Could not upload that photo.');
    return {
      photo,
      dataUri: `data:${sanitized.contentType};base64,${bytesToBase64(sanitized.bytes)}`,
    };
  }

  async function fetchPhotoDataUri(photoId: string, signal?: AbortSignal): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]+$/.test(photoId)) return null;
    const expected = snapshotSession();
    const url = `${origin}/api/comments/photos/${encodeURIComponent(photoId)}`;
    const {headers} = await buildAuthHeaders(expected);
    const response = await fetchWithTimeout(fetcher, url, {method: 'GET', headers}, Math.max(timeoutMs, 20000), signal);
    assertUnchanged(expected);
    if (!response.ok || isRedirected(response, url)) return null;
    const rawType = (response.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_PHOTO_TYPES.has(rawType)) return null;
    const buffer = await response.arrayBuffer();
    assertUnchanged(expected);
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_COMMENT_PHOTO_BYTES) return null;
    return `data:${rawType};base64,${bytesToBase64(new Uint8Array(buffer))}`;
  }

  return {
    listComments,
    acceptTerms,
    postComment,
    patchComment,
    deleteComment,
    reportComment,
    blockAuthor,
    prepareAndUploadPhoto,
    fetchPhotoDataUri,
    resetGuestToken() {
      guestToken = null;
      guestTokenLoaded = false;
      pendingGuestBootstrap = null;
    },
  };
}

export type CameraPermissionState = {granted: boolean; canAskAgain: boolean};
export type CameraPermissionResult = 'granted' | 'denied' | 'settings';

export async function ensureCameraPermission(deps: {
  getPermission: () => Promise<CameraPermissionState>;
  requestPermission: () => Promise<CameraPermissionState>;
  promptOpenSettings: () => void;
}): Promise<CameraPermissionResult> {
  let perm = await deps.getPermission();
  if (!perm.granted && perm.canAskAgain) {
    perm = await deps.requestPermission();
  }
  if (perm.granted) return 'granted';
  if (!perm.canAskAgain) {
    deps.promptOpenSettings();
    return 'settings';
  }
  return 'denied';
}

export type MobileCommentsClient = ReturnType<typeof createMobileCommentsClient>;
