'use client';
import {useEffect, useRef} from 'react';

export default function PostingTermsDialog({
  mode,
  termsAccepted,
  disabled = false,
  busy = false,
  error = '',
  onAgree,
  onClose,
}: {
  mode: 'post' | 'review';
  termsAccepted: boolean;
  disabled?: boolean;
  busy?: boolean;
  error?: string;
  onAgree: () => void;
  onClose: () => void;
}) {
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

  const showAgree = !disabled && (mode === 'post' || !termsAccepted);

  return (
    <dialog
      ref={dialogRef}
      className="spot-modal"
      aria-labelledby="posting-terms-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy) closeRef.current();
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <h2 ref={titleRef} tabIndex={-1} id="posting-terms-title">Public posting terms</h2>
      <p>Confirm these rules before posting publicly. Public comments and photos are visible to everyone.</p>
      <ul>
        <li>No harassment, hate speech, threats, or explicit content.</li>
        <li>No spam, ads, or someone else&apos;s private information.</li>
        <li>Only add photos you have permission to share.</li>
      </ul>
      <p className="spot-modal-contact">
        Report issues or request removal at <a href="mailto:support@bankandbend.com">support@bankandbend.com</a>.
      </p>
      {error && <p className="spot-inline-error" role="status">{error}</p>}
      <div className="spot-modal-actions">
        <button type="button" className="spot-btn-cancel" disabled={busy} onClick={onClose}>
          {showAgree ? 'Cancel' : 'Close'}
        </button>
        {showAgree && (
          <button type="button" className="spot-btn-agree" disabled={busy} onClick={onAgree}>
            {busy ? 'Saving...' : mode === 'post' ? 'Agree and post' : 'Agree'}
          </button>
        )}
      </div>
    </dialog>
  );
}
