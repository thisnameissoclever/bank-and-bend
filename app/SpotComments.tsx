'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import PostingTermsDialog from './PostingTermsDialog';
import './spot-comments.css';

const MAX_PHOTOS = 4;
const MAX_BODY = 4000;
const MAX_NAME = 64;

type CommentPhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
};

type CommentItem = {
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
  photos: CommentPhoto[];
};

type ViewerState = {
  kind: 'account' | 'guest';
  username: string | null;
  termsAccepted: boolean;
};

function formatCommentDate(displayDate: string | null, createdAt: string): string {
  if (displayDate && /^\d{4}-\d{2}-\d{2}$/.test(displayDate)) {
    const [year, month, day] = displayDate.split('-').map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day, 12));
    return new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}).format(utc);
  }
  const parsed = new Date(createdAt);
  if (!Number.isFinite(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/Los_Angeles',
  }).format(parsed);
}

function buildReturnHref(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

function GuestPhotoSignInDialog({onClose}: {onClose: () => void}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialogRef.current;
    if (!element) return;
    element.showModal();
    titleRef.current?.focus({preventScroll: true});
    return () => {
      if (element.open) element.close();
      if (previous?.isConnected) previous.focus({preventScroll: true});
    };
  }, []);

  const returnTo = encodeURIComponent(buildReturnHref());

  return (
    <dialog
      ref={dialogRef}
      className="spot-modal"
      aria-labelledby="guest-photo-signin-title"
      onCancel={event => {
        event.preventDefault();
        closeRef.current();
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <h2 ref={titleRef} tabIndex={-1} id="guest-photo-signin-title">Sign in to add photos</h2>
      <p>Create an account or log in to attach photos and save private comments.</p>
      <div className="spot-modal-actions">
        <button type="button" className="spot-btn-cancel" onClick={onClose}>Cancel</button>
        <a className="spot-btn-secondary-link" href={`/auth/sign-in?mode=signup&return_to=${returnTo}`} target="_top">Sign up</a>
        <a className="spot-btn-agree spot-btn-link" href={`/auth/sign-in?return_to=${returnTo}`} target="_top">Log in</a>
      </div>
    </dialog>
  );
}

function PhotoLightbox({photo, onClose}: {photo: CommentPhoto; onClose: () => void}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialogRef.current;
    if (!element) return;
    element.showModal();
    return () => {
      if (element.open) element.close();
      if (previous?.isConnected) previous.focus({preventScroll: true});
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="spot-lightbox"
      aria-label="Comment photo"
      onClick={event => {
        if (event.target === dialogRef.current) onClose();
      }}
      onCancel={event => {
        event.preventDefault();
        closeRef.current();
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <button type="button" className="spot-lightbox-close" aria-label="Close photo" onClick={onClose}>Close</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="Uploaded fishing spot photo" />
    </dialog>
  );
}

export default function SpotComments({
  spotId,
  accountId,
  onModalOpenChange,
}: {
  spotId: string;
  accountId: string | null;
  onModalOpenChange?: (open: boolean) => void;
}) {
  const [viewer, setViewer] = useState<ViewerState>({
    kind: accountId ? 'account' : 'guest',
    username: null,
    termsAccepted: false,
  });
  const [confirmedAccountId, setConfirmedAccountId] = useState<string | null | undefined>(undefined);
  const [accountMismatch, setAccountMismatch] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [guestName, setGuestName] = useState('');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [photos, setPhotos] = useState<CommentPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeIsError, setNoticeIsError] = useState(false);

  const [termsDialog, setTermsDialog] = useState<'post' | 'review' | null>(null);
  const [termsBusy, setTermsBusy] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [pendingEditSubmit, setPendingEditSubmit] = useState<string | null>(null);
  const [guestPhotoPrompt, setGuestPhotoPrompt] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<CommentPhoto | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'private'>('public');
  const [editPhotos, setEditPhotos] = useState<CommentPhoto[]>([]);
  const [editBusy, setEditBusy] = useState(false);
  const [editUploading, setEditUploading] = useState(false);
  const [editError, setEditError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set());
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const isSignedIn = viewer.kind === 'account';

  useEffect(() => {
    const anyOpen = termsDialog !== null || guestPhotoPrompt || lightboxPhoto !== null;
    onModalOpenChange?.(anyOpen);
  }, [termsDialog, guestPhotoPrompt, lightboxPhoto, onModalOpenChange]);

  useEffect(() => {
    return () => {
      onModalOpenChange?.(false);
    };
  }, [onModalOpenChange]);

  const accountPending = accountId !== null && confirmedAccountId !== accountId && !accountMismatch;
  const writesBlocked = accountMismatch || accountPending;
  const effectiveAccountId = confirmedAccountId !== undefined ? confirmedAccountId : accountId;
  const establishedAccountRef = useRef<string | null | undefined>(undefined);

  const authHeaders = useCallback((): HeadersInit => {
    return {
      'Content-Type': 'application/json',
      ...(effectiveAccountId ? {'X-Confirmed-Account': effectiveAccountId} : {}),
    };
  }, [effectiveAccountId]);

  const applyCommentsResponse = useCallback((confirmed: string | null, data: {viewer?: ViewerState; comments?: CommentItem[]}) => {
    const established = establishedAccountRef.current;
    // Allow an explicit parent sign-in transition (guest -> accountId === confirmed),
    // while refusing silent cross-tab identity switches or sign-out.
    const parentConfirmedTransition = established === null && accountId !== null && accountId === confirmed;
    if (
      (!parentConfirmedTransition && established !== undefined && established !== confirmed) ||
      (accountId !== null && accountId !== confirmed)
    ) {
      setAccountMismatch(true);
      setTermsDialog(null);
      setPendingEditSubmit(null);
      setLoadError('Account changed in another tab. Reload the page to continue.');
      return;
    }
    if (confirmed !== null) {
      establishedAccountRef.current = confirmed;
    } else if (established === undefined) {
      establishedAccountRef.current = null;
    }
    setAccountMismatch(false);
    setConfirmedAccountId(confirmed);
    setLoadError('');
    if (data.viewer) setViewer(data.viewer);
    setComments(Array.isArray(data.comments) ? data.comments : []);
  }, [accountId]);

  const loadComments = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(`/api/comments?spotId=${encodeURIComponent(spotId)}`, {cache: 'no-store'});
      const confirmed = res.headers.get('X-Confirmed-Account');
      const data = await res.json() as {viewer?: ViewerState; comments?: CommentItem[]; error?: string};
      if (!res.ok) {
        setLoadError(data.error ?? 'Could not load comments right now.');
        return;
      }
      applyCommentsResponse(confirmed, data);
    } catch {
      setLoadError('Could not load comments right now.');
    } finally {
      setLoading(false);
    }
  }, [spotId, applyCommentsResponse]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/comments?spotId=${encodeURIComponent(spotId)}`, {cache: 'no-store'})
      .then(async res => {
        const confirmed = res.headers.get('X-Confirmed-Account');
        const data = await res.json() as {viewer?: ViewerState; comments?: CommentItem[]; error?: string};
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Could not load comments right now.');
          return;
        }
        applyCommentsResponse(confirmed, data);
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load comments right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [spotId, accountId, applyCommentsResponse]);

  const flagAccountMismatch = useCallback((res: Response): boolean => {
    if (res.status !== 412) return false;
    setAccountMismatch(true);
    setTermsDialog(null);
    setPendingEditSubmit(null);
    setLoadError('Account changed in another tab. Reload the page to continue.');
    return true;
  }, []);

  async function uploadFiles(fileList: FileList | null, target: 'new' | 'edit') {
    if (writesBlocked || !fileList || fileList.length === 0) return;
    if (!isSignedIn) {
      setGuestPhotoPrompt(true);
      return;
    }
    const existing = target === 'new' ? photos : editPhotos;
    const remaining = MAX_PHOTOS - existing.length;
    if (remaining <= 0) {
      const msg = `Attach up to ${MAX_PHOTOS} photos per comment.`;
      if (target === 'new') {
        setNoticeIsError(true);
        setNotice(msg);
      } else {
        setEditError(msg);
      }
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    if (target === 'new') {
      setUploading(true);
      setNotice('');
      setNoticeIsError(false);
    } else {
      setEditUploading(true);
      setEditError('');
    }
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch('/api/comments/photos', {
          method: 'POST',
          headers: effectiveAccountId ? {'X-Confirmed-Account': effectiveAccountId} : undefined,
          body: form,
        });
        if (flagAccountMismatch(res)) return;
        const data = await res.json() as {photo?: CommentPhoto; error?: string; code?: string};
        if (data.code === 'sign-in-required') {
          setGuestPhotoPrompt(true);
          return;
        }
        if (!res.ok || !data.photo) {
          throw new Error(data.error ?? 'Could not upload that photo.');
        }
        const photo = data.photo;
        if (target === 'new') {
          setPhotos(prev => [...prev, photo]);
        } else {
          setEditPhotos(prev => [...prev, photo]);
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not upload that photo.';
      if (target === 'new') {
        setNoticeIsError(true);
        setNotice(msg);
      } else {
        setEditError(msg);
      }
    } finally {
      if (target === 'new') {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        setEditUploading(false);
        if (editFileInputRef.current) editFileInputRef.current.value = '';
      }
    }
  }

  async function submitNewComment() {
    if (writesBlocked) return;
    setPosting(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      const payload = {
        spotId,
        text: body,
        visibility: isSignedIn ? visibility : 'public',
        ...(isSignedIn ? {} : {name: guestName.trim()}),
        ...(isSignedIn && photos.length > 0 ? {photoIds: photos.map(p => p.id)} : {}),
      };
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {comment?: CommentItem; error?: string; code?: string};
      if (data.code === 'sign-in-required') {
        setGuestPhotoPrompt(true);
        return;
      }
      if (data.code === 'terms-required') {
        setViewer(v => ({...v, termsAccepted: false}));
        setTermsError('');
        setPendingEditSubmit(null);
        setTermsDialog('post');
        return;
      }
      if (!res.ok || !data.comment) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not post your comment. Please try again.');
        return;
      }
      setComments(prev => [data.comment!, ...prev]);
      setBody('');
      setPhotos([]);
      setNoticeIsError(false);
      setNotice(
        data.comment.moderationStatus === 'held'
          ? 'Saved and awaiting review before appearing publicly.'
          : data.comment.visibility === 'private'
            ? 'Private comment saved.'
            : 'Comment posted.',
      );
    } catch {
      setNoticeIsError(true);
      setNotice('Could not post your comment. Please try again.');
    } finally {
      setPosting(false);
    }
  }

  function handlePostClick() {
    if (writesBlocked) return;
    setNotice('');
    setNoticeIsError(false);
    if (!isSignedIn && !guestName.trim()) {
      setNoticeIsError(true);
      setNotice('Enter your name before posting.');
      return;
    }
    if (!body.trim() && photos.length === 0) {
      setNoticeIsError(true);
      setNotice(isSignedIn ? 'Write a comment or add a photo before posting.' : 'Write a comment before posting.');
      return;
    }
    const targetVisibility = isSignedIn ? visibility : 'public';
    if (targetVisibility === 'public' && !viewer.termsAccepted) {
      setTermsError('');
      setPendingEditSubmit(null);
      setTermsDialog('post');
      return;
    }
    void submitNewComment();
  }

  async function submitEditComment(commentId: string) {
    if (writesBlocked) return;
    setEditBusy(true);
    setEditError('');
    try {
      const payload = {
        text: editBody,
        ...(isSignedIn ? {visibility: editVisibility, photoIds: editPhotos.map(p => p.id)} : {}),
      };
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {comment?: CommentItem; error?: string; code?: string};
      if (data.code === 'terms-required') {
        setViewer(v => ({...v, termsAccepted: false}));
        setTermsError('');
        setPendingEditSubmit(commentId);
        setTermsDialog('post');
        return;
      }
      if (!res.ok || !data.comment) {
        setEditError(data.error ?? 'Could not save your changes.');
        return;
      }
      setComments(prev => prev.map(c => (c.id === commentId ? data.comment! : c)));
      setEditingId(null);
      setNoticeIsError(false);
      setNotice(
        data.comment.moderationStatus === 'held'
          ? 'Changes saved and awaiting review before appearing publicly.'
          : 'Comment updated.',
      );
    } catch {
      setEditError('Could not save your changes.');
    } finally {
      setEditBusy(false);
    }
  }

  function handleSaveEditClick(commentId: string) {
    if (writesBlocked) return;
    setEditError('');
    if (!editBody.trim() && editPhotos.length === 0) {
      setEditError(isSignedIn ? 'Write a comment or keep at least one photo.' : 'Write a comment before saving.');
      return;
    }
    if (editVisibility === 'public' && !viewer.termsAccepted) {
      setTermsError('');
      setPendingEditSubmit(commentId);
      setTermsDialog('post');
      return;
    }
    void submitEditComment(commentId);
  }

  async function handleAgreeTerms() {
    if (writesBlocked) return;
    setTermsBusy(true);
    setTermsError('');
    try {
      const res = await fetch('/api/comments/terms', {
        method: 'POST',
        headers: authHeaders(),
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {termsAccepted?: boolean; error?: string};
      if (!res.ok || !data.termsAccepted) {
        setTermsError(data.error ?? 'Could not save your agreement. Please try again.');
        return;
      }
      setViewer(v => ({...v, termsAccepted: true}));
      const mode = termsDialog;
      const editTarget = pendingEditSubmit;
      setTermsDialog(null);
      setPendingEditSubmit(null);
      if (mode === 'post') {
        if (editTarget) {
          await submitEditComment(editTarget);
        } else {
          await submitNewComment();
        }
      }
    } catch {
      setTermsError('Could not save your agreement. Please try again.');
    } finally {
      setTermsBusy(false);
    }
  }

  async function handleConfirmDelete(commentId: string) {
    if (writesBlocked) return;
    setDeleteBusyId(commentId);
    setNotice('');
    setNoticeIsError(false);
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
        headers: effectiveAccountId ? {'X-Confirmed-Account': effectiveAccountId} : undefined,
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {deleted?: boolean; error?: string};
      if (!res.ok || !data.deleted) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not delete that comment.');
        return;
      }
      setComments(prev => prev.filter(c => c.id !== commentId));
      setConfirmDeleteId(null);
      if (editingId === commentId) setEditingId(null);
      setNoticeIsError(false);
      setNotice('Comment deleted.');
    } catch {
      setNoticeIsError(true);
      setNotice('Could not delete that comment.');
    } finally {
      setDeleteBusyId(null);
    }
  }

  async function handleSubmitReport(commentId: string) {
    if (writesBlocked) return;
    setReportBusy(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}/report`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({reason: reportReason}),
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {reported?: boolean; error?: string};
      if (!res.ok || !data.reported) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not submit that report.');
        return;
      }
      setReportedIds(prev => new Set([...prev, commentId]));
      setReportingId(null);
      setReportReason('');
      setNoticeIsError(false);
      setNotice('Report saved for review.');
    } catch {
      setNoticeIsError(true);
      setNotice('Could not submit that report.');
    } finally {
      setReportBusy(false);
    }
  }

  async function handleConfirmBlock(comment: CommentItem) {
    if (writesBlocked) return;
    setBlockBusy(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      const res = await fetch('/api/comments/blocks', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({commentId: comment.id}),
      });
      if (flagAccountMismatch(res)) return;
      const data = await res.json() as {blocked?: boolean; error?: string};
      if (!res.ok || !data.blocked) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not block that account.');
        return;
      }
      setBlockingId(null);
      await loadComments();
      setNoticeIsError(false);
      setNotice(`Comments from ${comment.authorName} are hidden.`);
    } catch {
      setNoticeIsError(true);
      setNotice('Could not block that account.');
    } finally {
      setBlockBusy(false);
    }
  }

  function startEdit(comment: CommentItem) {
    setEditingId(comment.id);
    setEditBody(comment.body);
    setEditVisibility(comment.visibility);
    setEditPhotos(comment.photos);
    setEditError('');
    setConfirmDeleteId(null);
  }

  function cycleVisibility(current: 'public' | 'private', setter: (next: 'public' | 'private') => void, key: string) {
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      setter(current === 'public' ? 'private' : 'public');
    }
  }

  const returnTo = encodeURIComponent(buildReturnHref());

  return (
    <section className="spot-comments" aria-label="Spot comments">
      <div className="spot-composer">
        {!isSignedIn && (
          <label className="spot-field">
            Name
            <input
              type="text"
              maxLength={MAX_NAME}
              value={guestName}
              disabled={posting || writesBlocked}
              placeholder="Your name"
              aria-label="Name"
              onChange={event => setGuestName(event.target.value)}
            />
          </label>
        )}

        <textarea
          className="spot-textarea"
          maxLength={MAX_BODY}
          value={body}
          disabled={posting || writesBlocked}
          placeholder={isSignedIn ? 'Write a comment or add a photo...' : 'Write a comment...'}
          aria-label="Comment"
          onChange={event => setBody(event.target.value)}
        />

        {isSignedIn && (
          <div className="spot-radios" role="radiogroup" aria-label="Comment visibility">
            {(['public', 'private'] as const).map(option => {
              const checked = visibility === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  className={'spot-radio-pill ' + (checked ? 'checked' : '')}
                  disabled={posting || writesBlocked}
                  onClick={() => setVisibility(option)}
                  onKeyDown={event => {
                    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                      event.preventDefault();
                      cycleVisibility(visibility, setVisibility, event.key);
                    }
                  }}
                >
                  <span className="spot-radio-dot" aria-hidden="true" />
                  {option === 'public' ? 'Public' : 'Private'}
                </button>
              );
            })}
          </div>
        )}

        <div className="spot-composer-tools">
          <button
            type="button"
            className="spot-photo-btn"
            disabled={posting || uploading || writesBlocked || (isSignedIn && photos.length >= MAX_PHOTOS)}
            onClick={() => {
              if (!isSignedIn) {
                setGuestPhotoPrompt(true);
                return;
              }
              fileInputRef.current?.click();
            }}
          >
            {uploading ? 'Uploading...' : '+ Add photos'}
          </button>
          {isSignedIn && (
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={event => void uploadFiles(event.target.files, 'new')}
            />
          )}
          {photos.map(photo => (
            <div className="spot-thumb" key={photo.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="Attached photo preview" />
              <button
                type="button"
                className="spot-thumb-x"
                aria-label="Remove attached photo"
                disabled={posting || writesBlocked}
                onClick={() => setPhotos(prev => prev.filter(p => p.id !== photo.id))}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        {isSignedIn && visibility === 'public' && viewer.username && (
          <p className="spot-posting-as">Posting as <strong>{viewer.username}</strong></p>
        )}

        <button
          type="button"
          className="spot-btn-primary"
          disabled={posting || uploading || writesBlocked}
          onClick={handlePostClick}
        >
          {posting
            ? (isSignedIn && visibility === 'private' ? 'Saving...' : 'Posting...')
            : (isSignedIn && visibility === 'private' ? 'Save private comment' : 'Post public comment')}
        </button>

        {isSignedIn ? (
          visibility === 'public' && (
            <div className="spot-terms-row">
              <button
                type="button"
                className="spot-inline-link"
                onClick={() => {
                  setTermsError('');
                  setPendingEditSubmit(null);
                  setTermsDialog('review');
                }}
              >
                Public posting terms
              </button>
            </div>
          )
        ) : (
          <div className="spot-helper-row">
            <a href={`/auth/sign-in?return_to=${returnTo}`} target="_top">
              Sign in to add photos or private comments
            </a>
            <button
              type="button"
              className="spot-inline-link"
              onClick={() => {
                setTermsError('');
                setPendingEditSubmit(null);
                setTermsDialog('review');
              }}
            >
              Public posting terms
            </button>
          </div>
        )}

        {notice && (
          <p className={'spot-notice ' + (noticeIsError ? 'is-error' : '')} role="status">
            {notice}
          </p>
        )}
      </div>

      {loadError && (
        <div className="spot-notice is-error" role="status">
          {loadError}{' '}
          {accountMismatch ? (
            <button type="button" className="spot-inline-link" onClick={() => window.location.reload()}>
              Reload
            </button>
          ) : (
            <button type="button" className="spot-inline-link" onClick={() => void loadComments()}>
              Retry
            </button>
          )}
        </div>
      )}

      {loading ? (
        <p className="spot-empty">Loading comments...</p>
      ) : comments.length === 0 ? (
        <p className="spot-empty">No comments yet.</p>
      ) : (
        <div className="spot-comment-list">
          {comments.map(comment => {
            const isEditing = editingId === comment.id;
            const dateText = formatCommentDate(comment.displayDate, comment.createdAt);
            return (
              <article
                key={comment.id}
                className={'spot-comment ' + (comment.visibility === 'private' ? 'private' : '')}
              >
                <div className="spot-comment-head">
                  <span className="spot-author">
                    {comment.authorName}
                    {comment.visibility === 'private' && <span className="spot-badge private">Private</span>}
                    {comment.authorKind === 'guest' && <span className="spot-badge">Guest</span>}
                    {comment.moderationStatus === 'held' && <span className="spot-badge held">Pending review</span>}
                  </span>
                  {dateText && <span className="spot-date">{dateText}</span>}
                </div>

                {isEditing ? (
                  <div className="spot-edit-form">
                    <textarea
                      className="spot-textarea"
                      maxLength={MAX_BODY}
                      value={editBody}
                      disabled={editBusy || writesBlocked}
                      aria-label="Edit comment"
                      onChange={event => setEditBody(event.target.value)}
                    />
                    {isSignedIn && (
                      <>
                        <div className="spot-radios" role="radiogroup" aria-label="Edit comment visibility">
                          {(['public', 'private'] as const).map(option => {
                            const checked = editVisibility === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={checked}
                                className={'spot-radio-pill ' + (checked ? 'checked' : '')}
                                disabled={editBusy || writesBlocked}
                                onClick={() => setEditVisibility(option)}
                                onKeyDown={event => {
                                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                                    event.preventDefault();
                                    cycleVisibility(editVisibility, setEditVisibility, event.key);
                                  }
                                }}
                              >
                                <span className="spot-radio-dot" aria-hidden="true" />
                                {option === 'public' ? 'Public' : 'Private'}
                              </button>
                            );
                          })}
                        </div>
                        <div className="spot-composer-tools">
                          <button
                            type="button"
                            className="spot-photo-btn"
                            disabled={editBusy || editUploading || writesBlocked || editPhotos.length >= MAX_PHOTOS}
                            onClick={() => editFileInputRef.current?.click()}
                          >
                            {editUploading ? 'Uploading...' : '+ Add photos'}
                          </button>
                          <input
                            ref={editFileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            hidden
                            onChange={event => void uploadFiles(event.target.files, 'edit')}
                          />
                          {editPhotos.map(photo => (
                            <div className="spot-thumb" key={photo.id}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photo.url} alt="Attached photo preview" />
                              <button
                                type="button"
                                className="spot-thumb-x"
                                aria-label="Remove photo"
                                disabled={editBusy || writesBlocked}
                                onClick={() => setEditPhotos(prev => prev.filter(p => p.id !== photo.id))}
                              >
                                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                                  <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                                </svg>
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {editError && <p className="spot-inline-error" role="status">{editError}</p>}
                    <div className="spot-comment-actions">
                      <button
                        type="button"
                        className="spot-action-primary"
                        disabled={editBusy || editUploading || writesBlocked}
                        onClick={() => handleSaveEditClick(comment.id)}
                      >
                        {editBusy ? 'Saving...' : 'Save changes'}
                      </button>
                      <button type="button" disabled={editBusy} onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {comment.body && <p className="spot-comment-body">{comment.body}</p>}
                    {comment.photos.length > 0 && (
                      <div className={'spot-photo-grid ' + (comment.photos.length > 1 ? 'multi' : '')}>
                        {comment.photos.map(photo => (
                          <button
                            key={photo.id}
                            type="button"
                            className="spot-photo-tile"
                            aria-label="Open photo"
                            onClick={() => setLightboxPhoto(photo)}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.url} alt="Fishing spot photo" />
                          </button>
                        ))}
                      </div>
                    )}
                    {(comment.canEdit || comment.canDelete || comment.canReport || comment.canBlock) && (
                      <div className="spot-comment-actions">
                        {comment.canEdit && (
                          <button type="button" disabled={writesBlocked} onClick={() => startEdit(comment)}>Edit</button>
                        )}
                        {comment.canDelete && confirmDeleteId !== comment.id && (
                          <button
                            type="button"
                            className="danger"
                            disabled={writesBlocked}
                            onClick={() => setConfirmDeleteId(comment.id)}
                          >
                            Delete
                          </button>
                        )}
                        {comment.canDelete && confirmDeleteId === comment.id && (
                          <>
                            <button
                              type="button"
                              className="danger"
                              disabled={deleteBusyId === comment.id || writesBlocked}
                              onClick={() => void handleConfirmDelete(comment.id)}
                            >
                              {deleteBusyId === comment.id ? 'Deleting...' : 'Confirm delete'}
                            </button>
                            <button
                              type="button"
                              disabled={deleteBusyId === comment.id}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {comment.canReport && !reportedIds.has(comment.id) && (
                          <button
                            type="button"
                            disabled={writesBlocked}
                            onClick={() => {
                              setReportingId(reportingId === comment.id ? null : comment.id);
                              setReportReason('');
                              setBlockingId(null);
                            }}
                          >
                            Report
                          </button>
                        )}
                        {comment.canReport && reportedIds.has(comment.id) && (
                          <span className="spot-reported-label">Reported</span>
                        )}
                        {isSignedIn && comment.canBlock && (
                          <button
                            type="button"
                            disabled={writesBlocked}
                            onClick={() => {
                              setBlockingId(blockingId === comment.id ? null : comment.id);
                              setReportingId(null);
                            }}
                          >
                            Block user
                          </button>
                        )}
                      </div>
                    )}

                    {reportingId === comment.id && (
                      <div className="spot-inline-panel">
                        <label className="spot-field">
                          Reason (optional)
                          <input
                            type="text"
                            maxLength={1000}
                            value={reportReason}
                            disabled={reportBusy}
                            placeholder="What is wrong with this comment?"
                            onChange={event => setReportReason(event.target.value)}
                          />
                        </label>
                        <div className="spot-comment-actions">
                          <button
                            type="button"
                            className="spot-action-primary"
                            disabled={reportBusy || writesBlocked}
                            onClick={() => void handleSubmitReport(comment.id)}
                          >
                            {reportBusy ? 'Sending...' : 'Submit report'}
                          </button>
                          <button type="button" disabled={reportBusy} onClick={() => setReportingId(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {blockingId === comment.id && (
                      <div className="spot-inline-panel">
                        <p>Block {comment.authorName}? Their comments will be hidden from you.</p>
                        <div className="spot-comment-actions">
                          <button
                            type="button"
                            className="danger"
                            disabled={blockBusy || writesBlocked}
                            onClick={() => void handleConfirmBlock(comment)}
                          >
                            {blockBusy ? 'Blocking...' : 'Confirm block'}
                          </button>
                          <button type="button" disabled={blockBusy} onClick={() => setBlockingId(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {termsDialog !== null && (
        <PostingTermsDialog
          mode={termsDialog}
          termsAccepted={viewer.termsAccepted}
          disabled={writesBlocked}
          busy={termsBusy}
          error={termsError}
          onAgree={() => void handleAgreeTerms()}
          onClose={() => {
            setTermsDialog(null);
            setPendingEditSubmit(null);
          }}
        />
      )}

      {guestPhotoPrompt && (
        <GuestPhotoSignInDialog onClose={() => setGuestPhotoPrompt(false)} />
      )}

      {lightboxPhoto && (
        <PhotoLightbox photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
      )}
    </section>
  );
}
