export type CommentPrincipal =
 | {kind: 'guest'; verifiedGuestId: string | null; termsAccepted: boolean; validatedPhotoIds: readonly string[]}
 | {kind: 'account'; userId: string; username: string; termsAccepted: boolean; validatedPhotoIds: readonly string[]};
export type CommentAuthor = {kind: 'guest'; verifiedGuestId: string} | {kind: 'account'; userId: string};
export type CommentAccess = {visibility: 'public' | 'private'; author: CommentAuthor};
export type CommentDraft = {text: string; authorName: string; visibility: 'public' | 'private'; photoIds: string[]};
export type DraftResult = {ok: true; draft: CommentDraft} | {ok: false; reason: 'invalid' | 'sign-in-required' | 'terms-required' | 'name-required' | 'content-required'};

const nonblank = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

// The principal and photo IDs must be resolved and validated by the server.
export function normalizeCommentDraft(input: unknown, principal: CommentPrincipal): DraftResult {
 if (!input || typeof input !== 'object' || Array.isArray(input)) return {ok: false, reason: 'invalid'};
 const value = input as Record<string, unknown>;
 if (Object.keys(value).some(key => !['text', 'name', 'visibility', 'photoRequested'].includes(key))) return {ok: false, reason: 'invalid'};
 if ((value.text !== undefined && typeof value.text !== 'string') || (value.name !== undefined && typeof value.name !== 'string') ||
     (value.visibility !== undefined && value.visibility !== 'public' && value.visibility !== 'private') ||
     (value.photoRequested !== undefined && typeof value.photoRequested !== 'boolean')) return {ok: false, reason: 'invalid'};
 if (!principal || (principal.kind !== 'guest' && principal.kind !== 'account') || !Array.isArray(principal.validatedPhotoIds) ||
     principal.validatedPhotoIds.some(id => !nonblank(id) || !/^[A-Za-z0-9_-]+$/.test(id)) ||
     new Set(principal.validatedPhotoIds).size !== principal.validatedPhotoIds.length) return {ok: false, reason: 'invalid'};
 if (principal.kind === 'guest' && (value.photoRequested === true || principal.validatedPhotoIds.length > 0)) return {ok: false, reason: 'sign-in-required'};
 if (principal.kind === 'guest' && !nonblank(principal.verifiedGuestId)) return {ok: false, reason: 'invalid'};
 if (principal.kind === 'account' && value.photoRequested === true && principal.validatedPhotoIds.length === 0) return {ok: false, reason: 'invalid'};
 if (principal.kind === 'guest' && value.visibility === 'private') return {ok: false, reason: 'invalid'};
 if (principal.termsAccepted !== true) return {ok: false, reason: 'terms-required'};
 if (principal.kind === 'account' && (!nonblank(principal.userId) || !nonblank(principal.username) || principal.username.includes('@'))) return {ok: false, reason: 'invalid'};
 const authorName = principal.kind === 'account' ? principal.username.trim() : typeof value.name === 'string' ? value.name.trim() : '';
 if (!authorName) return {ok: false, reason: 'name-required'};
 const text = typeof value.text === 'string' ? value.text.trim() : '';
 if (!text && principal.validatedPhotoIds.length === 0) return {ok: false, reason: 'content-required'};
 return {ok: true, draft: {text, authorName, visibility: value.visibility === 'private' ? 'private' : 'public', photoIds: [...principal.validatedPhotoIds]}};
}

export function isCommentAuthor(comment: CommentAccess, principal: CommentPrincipal | null): boolean {
 if (!principal || !comment?.author || (comment.visibility === 'private' && comment.author.kind !== 'account') || (comment.visibility !== 'private' && comment.visibility !== 'public')) return false;
 return comment.author.kind === 'account' && principal.kind === 'account' && nonblank(comment.author.userId) && comment.author.userId === principal.userId ||
  comment.author.kind === 'guest' && principal.kind === 'guest' && nonblank(comment.author.verifiedGuestId) && comment.author.verifiedGuestId === principal.verifiedGuestId;
}

export function canReadComment(comment: CommentAccess, principal: CommentPrincipal | null): boolean {
 return comment?.visibility === 'public' || comment?.visibility === 'private' && comment.author?.kind === 'account' && isCommentAuthor(comment, principal);
}

export const canEditComment = isCommentAuthor;
export const canRemoveComment = isCommentAuthor;
export const canReadCommentPhoto = canReadComment;
