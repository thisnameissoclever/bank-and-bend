import type {AccountDatabase, AccountIdentity} from './database.ts';
import type {CommentPhotoStorage} from './comment-photo-storage.ts';
import type {CommentScreener} from './comment-screening.ts';
import {
  acceptPublicPostingTerms,
  blockCommentAuthor,
  createComment,
  deleteComment,
  listSpotComments,
  readAuthorizedCommentPhoto,
  reportComment,
  resolveCommentViewer,
  updateComment,
  uploadCommentPhoto,
  type CommentViewer,
  type StoreFailure,
} from './comment-store.ts';
import {
  createSignedGuestToken,
  GUEST_COMMENTER_HEADER,
  guestCookieHeader,
  readVerifiedGuestId,
} from './guest-commenter.ts';
import {MAX_COMMENT_PHOTO_BYTES} from './photo-sanitize.ts';

const MAX_JSON_BYTES = 16 * 1024;

export type CommentRouteDeps = {
  getDatabase: () => AccountDatabase;
  getAccountIdentity: (req: Request) => Promise<AccountIdentity | null>;
  getPhotoStorage: () => CommentPhotoStorage | null;
  getScreener: () => CommentScreener;
  spotIds: ReadonlySet<string> | (() => Promise<ReadonlySet<string>>);
  guestSecret?: string;
  adminUserId?: string;
};

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie, Authorization',
      ...extraHeaders,
    },
  });
}

function failureResponse(failure: StoreFailure, extraHeaders: Record<string, string> = {}): Response {
  return jsonResponse({error: failure.error, code: failure.code}, failure.status, extraHeaders);
}

function isSameOriginAllowed(req: Request, hasBearer: boolean, hasGuestTokenHeader: boolean): boolean {
  const origin = req.headers.get('origin');
  if (origin) return origin === new URL(req.url).origin;
  return hasBearer || hasGuestTokenHeader;
}

function accountConfirmationMatches(req: Request, authId: string, hasBearer: boolean): boolean {
  const confirmed = req.headers.get('x-confirmed-account');
  return (hasBearer || confirmed !== null) && (confirmed === null || confirmed === authId);
}

async function readBoundedBytes(req: Request, limit: number): Promise<Uint8Array | 'too-large' | 'empty' | 'invalid'> {
  const reader = req.body?.getReader();
  if (!reader) return 'empty';
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        return 'too-large';
      }
      chunks.push(value);
    }
  } catch {
    return 'invalid';
  }
  if (total === 0) return 'empty';
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readJsonBody(req: Request): Promise<{ok: true; value: unknown} | {ok: false; response: Response}> {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 415)};
  }
  const raw = await readBoundedBytes(req, MAX_JSON_BYTES);
  if (raw === 'too-large') return {ok: false, response: jsonResponse({error: 'Request too large.'}, 413)};
  if (raw === 'empty' || raw === 'invalid') return {ok: false, response: jsonResponse({error: 'Invalid request.'}, 400)};
  try {
    return {ok: true, value: JSON.parse(new TextDecoder().decode(raw))};
  } catch {
    return {ok: false, response: jsonResponse({error: 'Invalid JSON.'}, 400)};
  }
}

async function authenticateForRead(deps: CommentRouteDeps, req: Request): Promise<{
  ok: true;
  viewer: CommentViewer;
  setCookie?: string;
  guestToken?: string;
} | {ok: false; response: Response}> {
  const hasBearer = /^Bearer\s+\S+$/i.test(req.headers.get('authorization') ?? '');
  const confirmed = req.headers.get('x-confirmed-account');
  const identity = await deps.getAccountIdentity(req);
  if (identity) {
    if (confirmed !== null && confirmed !== identity.authId) {
      return {ok: false, response: jsonResponse({error: 'Account changed. Please confirm again.', code: 'account-changed'}, 412)};
    }
    return {ok: true, viewer: await resolveCommentViewer(deps.getDatabase(), identity, null)};
  }
  if (hasBearer) {
    return {ok: false, response: jsonResponse({error: 'Sign in again to continue.'}, 401)};
  }
  if (confirmed !== null) {
    return {ok: false, response: jsonResponse({error: 'Account changed. Please confirm again.', code: 'account-changed'}, 412)};
  }
  const existingGuestId = readVerifiedGuestId(req, deps.guestSecret);
  if (existingGuestId) {
    return {ok: true, viewer: {kind: 'guest', guestId: existingGuestId}};
  }
  const created = createSignedGuestToken(deps.guestSecret);
  if (created) {
    return {
      ok: true,
      viewer: {kind: 'guest', guestId: created.guestId},
      setCookie: guestCookieHeader(created.token, req.url),
      guestToken: created.token,
    };
  }
  return {ok: true, viewer: {kind: 'guest', guestId: null}};
}

async function authenticateForWrite(deps: CommentRouteDeps, req: Request, issueGuestIfMissing: boolean): Promise<{
  ok: true;
  viewer: CommentViewer;
  setCookie?: string;
  guestToken?: string;
} | {ok: false; response: Response}> {
  const hasBearer = /^Bearer\s+\S+$/i.test(req.headers.get('authorization') ?? '');
  const hasGuestHeader = Boolean(req.headers.get(GUEST_COMMENTER_HEADER));
  if (!isSameOriginAllowed(req, hasBearer, hasGuestHeader)) {
    return {ok: false, response: jsonResponse({error: 'Origin not allowed.'}, 403)};
  }
  const identity = await deps.getAccountIdentity(req);
  if (identity) {
    if (!accountConfirmationMatches(req, identity.authId, hasBearer)) {
      return {ok: false, response: jsonResponse({error: 'Account changed. Please confirm again.'}, 412)};
    }
    return {ok: true, viewer: await resolveCommentViewer(deps.getDatabase(), identity, null)};
  }
  if (hasBearer) {
    return {ok: false, response: jsonResponse({error: 'Sign in again to continue.'}, 401)};
  }
  if (req.headers.get('x-confirmed-account') !== null) {
    return {ok: false, response: jsonResponse({error: 'Account changed. Please confirm again.', code: 'account-changed'}, 412)};
  }
  const existingGuestId = readVerifiedGuestId(req, deps.guestSecret);
  if (existingGuestId) {
    return {ok: true, viewer: {kind: 'guest', guestId: existingGuestId}};
  }
  if (issueGuestIfMissing) {
    const created = createSignedGuestToken(deps.guestSecret);
    if (created) {
      return {
        ok: true,
        viewer: {kind: 'guest', guestId: created.guestId},
        setCookie: guestCookieHeader(created.token, req.url),
        guestToken: created.token,
      };
    }
  }
  return {ok: true, viewer: {kind: 'guest', guestId: null}};
}

function guestHeaders(auth: {setCookie?: string; guestToken?: string}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (auth.setCookie) {
    headers['Set-Cookie'] = auth.setCookie;
    // React Native fetch with credentials: 'omit' hides Set-Cookie, so native clients persist this header.
    if (auth.guestToken) headers['X-Guest-Token'] = auth.guestToken;
  }
  return headers;
}

export function createCommentRoutes(deps: CommentRouteDeps) {
  const getSpotIds = () => typeof deps.spotIds === 'function' ? deps.spotIds() : Promise.resolve(deps.spotIds);
  return {
    async listComments(req: Request): Promise<Response> {
      try {
        const spotId = new URL(req.url).searchParams.get('spotId')?.trim() ?? '';
        if (!(await getSpotIds()).has(spotId)) {
          return jsonResponse({error: 'Unknown fishing location.'}, 400);
        }
        const auth = await authenticateForRead(deps, req);
        if (!auth.ok) return auth.response;
        const result = await listSpotComments(deps.getDatabase(), spotId, auth.viewer);
        const headers = guestHeaders(auth);
        if (auth.viewer.kind === 'account') headers['X-Confirmed-Account'] = auth.viewer.identity.authId;
        return jsonResponse(result, 200, headers);
      } catch {
        return jsonResponse({error: 'Could not load comments right now.'}, 503);
      }
    },

    async postComment(req: Request): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, true);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const storage = deps.getPhotoStorage();
        if (!storage) {
          const input = parsed.value as Record<string, unknown> | null;
          if (Array.isArray(input?.photoIds) && input.photoIds.length > 0) {
            return jsonResponse({error: 'Photo storage is not configured.'}, 503);
          }
        }
        const unavailableStorage: CommentPhotoStorage = storage ?? {
          bucket: 'comment-photos',
          isPublic: false,
          async put() { throw new Error('Photo storage is not configured.'); },
          async get() { return null; },
          async remove() {},
        };
        const result = await createComment(
          deps.getDatabase(),
          unavailableStorage,
          deps.getScreener(),
          auth.viewer,
          await getSpotIds(),
          parsed.value,
        );
        const headers = guestHeaders(auth);
        if (!result.ok) return failureResponse(result, headers);
        return jsonResponse({comment: result.comment}, 201, headers);
      } catch {
        return jsonResponse({error: 'Could not save your comment. Please try again.'}, 503);
      }
    },

    async patchComment(req: Request, commentId: string): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, false);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const unavailableStorage: CommentPhotoStorage = deps.getPhotoStorage() ?? {
          bucket: 'comment-photos',
          isPublic: false,
          async put() { throw new Error('Photo storage is not configured.'); },
          async get() { return null; },
          async remove() {},
        };
        const result = await updateComment(
          deps.getDatabase(),
          unavailableStorage,
          deps.getScreener(),
          auth.viewer,
          commentId,
          parsed.value,
        );
        if (!result.ok) return failureResponse(result);
        return jsonResponse({comment: result.comment});
      } catch {
        return jsonResponse({error: 'Could not update your comment. Please try again.'}, 503);
      }
    },

    async removeComment(req: Request, commentId: string): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, false);
        if (!auth.ok) return auth.response;
        const unavailableStorage: CommentPhotoStorage = deps.getPhotoStorage() ?? {
          bucket: 'comment-photos',
          isPublic: false,
          async put() { throw new Error('Photo storage is not configured.'); },
          async get() { return null; },
          async remove() {},
        };
        const result = await deleteComment(deps.getDatabase(), unavailableStorage, auth.viewer, commentId);
        if (!result.ok) return failureResponse(result);
        return jsonResponse({deleted: true});
      } catch {
        return jsonResponse({error: 'Could not delete your comment. Please try again.'}, 503);
      }
    },

    async acceptTerms(req: Request): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, true);
        if (!auth.ok) return auth.response;
        const result = await acceptPublicPostingTerms(deps.getDatabase(), auth.viewer);
        const headers = guestHeaders(auth);
        if (!result.ok) return failureResponse(result, headers);
        return jsonResponse(result, 200, headers);
      } catch {
        return jsonResponse({error: 'Could not save terms acceptance. Please try again.'}, 503);
      }
    },

    async submitReport(req: Request, commentId: string): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, true);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const reason = parsed.value && typeof parsed.value === 'object' && !Array.isArray(parsed.value)
          ? (parsed.value as Record<string, unknown>).reason
          : '';
        const result = await reportComment(deps.getDatabase(), auth.viewer, commentId, reason);
        const headers = guestHeaders(auth);
        if (!result.ok) return failureResponse(result, headers);
        return jsonResponse(result, 201, headers);
      } catch {
        return jsonResponse({error: 'Could not submit that report. Please try again.'}, 503);
      }
    },

    async blockAuthor(req: Request): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, true);
        if (!auth.ok) return auth.response;
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return parsed.response;
        const commentId = parsed.value && typeof parsed.value === 'object' && !Array.isArray(parsed.value)
          ? (parsed.value as Record<string, unknown>).commentId
          : '';
        if (typeof commentId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(commentId)) {
          return jsonResponse({error: 'Invalid comment.'}, 400);
        }
        const result = await blockCommentAuthor(deps.getDatabase(), auth.viewer, commentId);
        const headers = guestHeaders(auth);
        if (!result.ok) return failureResponse(result, headers);
        return jsonResponse(result, 201, headers);
      } catch {
        return jsonResponse({error: 'Could not block that account. Please try again.'}, 503);
      }
    },

    async uploadPhoto(req: Request): Promise<Response> {
      try {
        const auth = await authenticateForWrite(deps, req, false);
        if (!auth.ok) return auth.response;
        if (auth.viewer.kind !== 'account') {
          return jsonResponse({error: 'Sign in to add photos.', code: 'sign-in-required'}, 401);
        }
        const storage = deps.getPhotoStorage();
        if (!storage) {
          return jsonResponse({error: 'Photo uploads are not configured right now.'}, 503);
        }
        const contentLengthHeader = req.headers.get('content-length');
        if (contentLengthHeader) {
          const parsedLen = Number(contentLengthHeader);
          if (Number.isFinite(parsedLen) && parsedLen > MAX_COMMENT_PHOTO_BYTES + 128 * 1024) {
            return jsonResponse({error: 'Photos must be 5 MB or smaller.'}, 413);
          }
        }
        const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
        let fileBytes: Uint8Array;
        if (contentType.startsWith('multipart/form-data')) {
          const form = await req.formData() as unknown as {get(name: string): unknown};
          const entry = form.get('file') ?? form.get('photo');
          if (!(entry instanceof File)) {
            return jsonResponse({error: 'Choose a photo to upload.'}, 400);
          }
          if (entry.size > MAX_COMMENT_PHOTO_BYTES) {
            return jsonResponse({error: 'Photos must be 5 MB or smaller.'}, 413);
          }
          fileBytes = new Uint8Array(await entry.arrayBuffer());
        } else {
          const raw = await readBoundedBytes(req, MAX_COMMENT_PHOTO_BYTES);
          if (raw === 'too-large') return jsonResponse({error: 'Photos must be 5 MB or smaller.'}, 413);
          if (raw === 'empty' || raw === 'invalid') return jsonResponse({error: 'Choose a valid photo file.'}, 400);
          fileBytes = raw;
        }
        const result = await uploadCommentPhoto(deps.getDatabase(), storage, auth.viewer, fileBytes);
        if (!result.ok) return failureResponse(result);
        return jsonResponse({photo: result.photo}, 201);
      } catch {
        return jsonResponse({error: 'Could not upload that photo. Please try again.'}, 503);
      }
    },

    async getPhoto(req: Request, photoId: string): Promise<Response> {
      try {
        if (!/^[A-Za-z0-9_-]+$/.test(photoId)) {
          return jsonResponse({error: 'Photo not found.'}, 404);
        }
        const storage = deps.getPhotoStorage();
        if (!storage) return jsonResponse({error: 'Photo not found.'}, 404);
        const hasBearer = /^Bearer\s+\S+$/i.test(req.headers.get('authorization') ?? '');
        const confirmed = req.headers.get('x-confirmed-account');
        const identity = await deps.getAccountIdentity(req);
        if (identity && confirmed !== null && confirmed !== identity.authId) {
          return jsonResponse({error: 'Account changed. Please confirm again.', code: 'account-changed'}, 412);
        }
        if (!identity && hasBearer) {
          return jsonResponse({error: 'Sign in again to continue.'}, 401);
        }
        if (!identity && confirmed !== null) {
          return jsonResponse({error: 'Account changed. Please confirm again.', code: 'account-changed'}, 412);
        }
        const viewer: CommentViewer = identity
          ? await resolveCommentViewer(deps.getDatabase(), identity, null)
          : {kind: 'guest', guestId: readVerifiedGuestId(req, deps.guestSecret)};
        const result = await readAuthorizedCommentPhoto(deps.getDatabase(), storage, viewer, photoId, deps.adminUserId);
        if (!result.ok) return failureResponse(result);
        return new Response(Buffer.from(result.bytes), {
          status: 200,
          headers: {
            'Content-Type': result.contentType,
            'Content-Length': String(result.bytes.byteLength),
            'Cache-Control': 'private, no-store',
            Vary: 'Cookie, Authorization',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'",
          },
        });
      } catch {
        return jsonResponse({error: 'Could not load that photo.'}, 503);
      }
    },
  };
}
