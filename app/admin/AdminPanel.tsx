'use client';
import Link from 'next/link';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import AvailabilityPanel from '../AvailabilityPanel';
import type {AvailabilityInput} from '../../lib/availability';
import {
  SCORE_LABELS,
  activeRecurringClosureFor,
  availabilityFor,
  nextAvailabilityTransitionMs,
  type Availability,
  type AvailabilitySpot,
  type RecurringClosure,
  type ScheduledClosure,
  type ScoreKey,
  type ScoreWeights,
} from '../../lib/model';
import './admin.css';

type QueuePhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
};

type QueueItem = {
  id: string;
  spotId: string;
  spotName: string;
  authorKind: 'account' | 'guest';
  authorName: string;
  authorUserId: string | null;
  body: string;
  moderationStatus: 'approved' | 'held';
  moderationReason: string | null;
  createdAt: string;
  updatedAt: string;
  reportCount: number;
  reportReasons: string[];
  photos: QueuePhoto[];
};

type AccountRow = {
  userId: string;
  username: string;
  publicCommentCount: number;
  blocked: boolean;
  blockReason: string;
  updatedAt: string | null;
};

type AdminSpotSummary = {
  id: string;
  name: string;
  region: string;
  state: string;
  accessSupported: boolean;
  accessSummary?: string;
  baseAvailability: AvailabilityInput;
  scheduledClosures?: ScheduledClosure[];
  recurringClosures?: RecurringClosure[];
  sources?: Array<{id: string; url: string}>;
};

type ScoringState = {
  weights: ScoreWeights;
  revision: number;
  updatedAt: string | null;
};

type GateState = 'loading' | 'ready' | 'unauthenticated' | 'forbidden' | 'error';

const WEIGHT_KEYS = Object.keys(SCORE_LABELS) as ScoreKey[];

function formatFlag(item: QueueItem): string {
  const parts: string[] = [];
  if (item.reportCount > 0) {
    parts.push(item.reportCount === 1 ? 'Reported (1)' : `Reported (${item.reportCount})`);
  }
  if (item.moderationStatus === 'held') {
    parts.push('Held by screening');
  }
  return parts.join(' · ') || 'Review';
}

function AdminLightbox({photo, onClose}: {photo: QueuePhoto; onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    if (!el) return;
    el.showModal();
    return () => {
      if (el.open) el.close();
      if (prev?.isConnected) prev.focus({preventScroll: true});
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="admin-lightbox"
      aria-label="Comment photo"
      onClick={event => {
        if (event.target === ref.current) onClose();
      }}
      onCancel={event => {
        event.preventDefault();
        closeRef.current();
      }}
    >
      <button type="button" className="admin-btn" style={{marginBottom: 10}} onClick={onClose}>Close</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.url} alt="Comment photo awaiting review" />
    </dialog>
  );
}

export default function AdminPanel() {
  const [gate, setGate] = useState<GateState>('loading');
  const [gateMessage, setGateMessage] = useState('');
  const [confirmedAccount, setConfirmedAccount] = useState<string | null>(null);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [accountMismatch, setAccountMismatch] = useState(false);

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [accountQuery, setAccountQuery] = useState('');
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [spots, setSpots] = useState<AdminSpotSummary[]>([]);
  const skipInitialAccountSearchRef = useRef(true);

  const [scoringRevision, setScoringRevision] = useState(0);
  const [weightDraft, setWeightDraft] = useState<Record<string, string>>({});
  const [weightBusy, setWeightBusy] = useState(false);
  const [weightError, setWeightError] = useState('');
  const [weightConflict, setWeightConflict] = useState(false);

  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [availabilityEditing, setAvailabilityEditing] = useState(false);
  const [availabilityState, setAvailabilityState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [availabilityReloadNonce, setAvailabilityReloadNonce] = useState(0);
  const [spotFilter, setSpotFilter] = useState('');
  const [selectedSpotId, setSelectedSpotId] = useState('');
  const [overrides, setOverrides] = useState<Record<string, Availability>>({});
  const [availabilityError, setAvailabilityError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<QueuePhoto | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeIsError, setNoticeIsError] = useState(false);

  const writeHeaders = useCallback((): HeadersInit => {
    return {
      'Content-Type': 'application/json',
      ...(confirmedAccount ? {'X-Confirmed-Account': confirmedAccount} : {}),
    };
  }, [confirmedAccount]);

  const applyScoring = useCallback((scoring: ScoringState) => {
    setScoringRevision(scoring.revision);
    const next: Record<string, string> = {};
    for (const key of WEIGHT_KEYS) {
      next[key] = String(scoring.weights[key]);
    }
    setWeightDraft(next);
    setWeightConflict(false);
    setWeightError('');
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin', {cache: 'no-store'});
      if (res.status === 401) {
        setGate('unauthenticated');
        setGateMessage('Sign in with the administrator account to open this panel.');
        return;
      }
      if (res.status === 403) {
        setGate('forbidden');
        setGateMessage('');
        return;
      }
      const data = await res.json() as {
        adminUserId?: string;
        queue?: QueueItem[];
        accounts?: AccountRow[];
        scoring?: ScoringState;
        spots?: AdminSpotSummary[];
        error?: string;
      };
      if (!res.ok) {
        setGate('error');
        setGateMessage(data.error ?? 'Could not load the admin panel.');
        return;
      }
      setConfirmedAccount(res.headers.get('X-Confirmed-Account'));
      setAdminUserId(data.adminUserId ?? null);
      setAccountMismatch(false);
      setQueue(Array.isArray(data.queue) ? data.queue : []);
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      skipInitialAccountSearchRef.current = true;
      const spotList = Array.isArray(data.spots) ? data.spots : [];
      setSpots(spotList);
      if (spotList.length > 0) {
        setSelectedSpotId(prev => prev || spotList[0].id);
      }
      if (data.scoring) applyScoring(data.scoring);
      setGate('ready');
    } catch {
      setGate('error');
      setGateMessage('Could not load the admin panel.');
    }
  }, [applyScoring]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin', {cache: 'no-store'})
      .then(async res => {
        if (cancelled) return;
        if (res.status === 401) {
          setGate('unauthenticated');
          setGateMessage('Sign in with the administrator account to open this panel.');
          return;
        }
        if (res.status === 403) {
          setGate('forbidden');
          setGateMessage('');
          return;
        }
        const data = await res.json() as {
          adminUserId?: string;
          queue?: QueueItem[];
          accounts?: AccountRow[];
          scoring?: ScoringState;
          spots?: AdminSpotSummary[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setGate('error');
          setGateMessage(data.error ?? 'Could not load the admin panel.');
          return;
        }
        setConfirmedAccount(res.headers.get('X-Confirmed-Account'));
        setAdminUserId(data.adminUserId ?? null);
        setAccountMismatch(false);
        setQueue(Array.isArray(data.queue) ? data.queue : []);
        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
        skipInitialAccountSearchRef.current = true;
        const spotList = Array.isArray(data.spots) ? data.spots : [];
        setSpots(spotList);
        if (spotList.length > 0) {
          setSelectedSpotId(prev => prev || spotList[0].id);
        }
        if (data.scoring) applyScoring(data.scoring);
        setGate('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setGate('error');
          setGateMessage('Could not load the admin panel.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [applyScoring]);

  useEffect(() => {
    if (gate !== 'ready' || !availabilityOpen) return;
    let cancelled = false;
    fetch('/api/availability', {cache: 'no-store'})
      .then(async res => {
        const data = await res.json() as {records?: Record<string, Availability>; error?: string};
        if (cancelled) return;
        if (!res.ok) {
          setAvailabilityState('error');
          setAvailabilityError(data.error ?? 'Could not load spot availability.');
          return;
        }
        setAvailabilityError('');
        setOverrides(data.records ?? {});
        setAvailabilityState('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setAvailabilityState('error');
          setAvailabilityError('Could not load spot availability.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [gate, availabilityOpen, availabilityReloadNonce]);

  useEffect(() => {
    if (gate !== 'ready') return;
    if (skipInitialAccountSearchRef.current && accountQuery === '') {
      skipInitialAccountSearchRef.current = false;
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setAccountsLoading(true);
      setAccountsError('');
      fetch(`/api/admin/accounts?q=${encodeURIComponent(accountQuery)}`, {cache: 'no-store'})
        .then(async res => {
          if (cancelled) return;
          const data = await res.json() as {accounts?: AccountRow[]; error?: string};
          if (cancelled) return;
          if (!res.ok) {
            setAccountsError(data.error ?? 'Could not load accounts.');
            return;
          }
          if (Array.isArray(data.accounts)) {
            setAccounts(data.accounts);
          }
        })
        .catch(() => {
          if (!cancelled) setAccountsError('Could not load accounts.');
        })
        .finally(() => {
          if (!cancelled) setAccountsLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [accountQuery, gate]);

  function flagMismatchIfNeeded(res: Response): boolean {
    if (res.status !== 412) return false;
    setAccountMismatch(true);
    setNoticeIsError(true);
    setNotice('Account changed in another tab. Reload the page to continue.');
    return true;
  }

  async function handleModeration(item: QueueItem, action: 'approve' | 'remove' | 'remove_and_block') {
    if (accountMismatch) return;
    setBusyCommentId(item.id);
    setNotice('');
    setNoticeIsError(false);
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: writeHeaders(),
        body: JSON.stringify({commentId: item.id, action}),
      });
      if (flagMismatchIfNeeded(res)) return;
      const data = await res.json() as {queue?: QueueItem[]; accounts?: AccountRow[]; updatedAccount?: AccountRow; error?: string};
      if (!res.ok) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not update moderation status.');
        return;
      }
      if (Array.isArray(data.queue)) setQueue(data.queue);
      if (Array.isArray(data.accounts) && !accountQuery.trim()) {
        setAccounts(data.accounts);
      } else if (data.updatedAccount) {
        const updated = data.updatedAccount;
        setAccounts(prev => prev.map(row => (row.userId === updated.userId ? updated : row)));
      } else if (Array.isArray(data.accounts)) {
        const byId = new Map(data.accounts.map(row => [row.userId, row]));
        setAccounts(prev => prev.map(row => byId.get(row.userId) ?? row));
      }
      setNotice(
        action === 'approve'
          ? 'Comment approved.'
          : action === 'remove_and_block'
            ? `Comment removed and ${item.authorName} blocked.`
            : 'Comment removed.',
      );
    } catch {
      setNoticeIsError(true);
      setNotice('Could not update moderation status.');
    } finally {
      setBusyCommentId(null);
    }
  }

  async function handleSaveWeights() {
    if (accountMismatch) return;
    setWeightError('');
    setNotice('');
    setNoticeIsError(false);
    const parsedWeights: Record<string, number> = {};
    let anyPositive = false;
    for (const key of WEIGHT_KEYS) {
      const raw = (weightDraft[key] ?? '').trim();
      const num = Number(raw);
      if (raw === '' || !Number.isInteger(num) || num < 0 || num > 100) {
        setWeightError('Use whole numbers from 0 to 100.');
        return;
      }
      parsedWeights[key] = num;
      if (num > 0) anyPositive = true;
    }
    if (!anyPositive) {
      setWeightError('Keep at least one weight above zero.');
      return;
    }
    setWeightBusy(true);
    try {
      const res = await fetch('/api/scoring', {
        method: 'POST',
        headers: writeHeaders(),
        body: JSON.stringify({weights: parsedWeights, expectedRevision: scoringRevision}),
      });
      if (flagMismatchIfNeeded(res)) return;
      const data = await res.json() as ScoringState & {error?: string; conflict?: boolean};
      if (res.status === 409 || data.conflict) {
        setWeightConflict(true);
        setWeightError(data.error ?? 'Default weights changed in another tab. Reload before saving.');
        return;
      }
      if (!res.ok) {
        setWeightError(data.error ?? 'Could not save default weights.');
        return;
      }
      applyScoring(data);
      setNotice('Default scoring weights saved.');
    } catch {
      setWeightError('Could not save default weights.');
    } finally {
      setWeightBusy(false);
    }
  }

  async function reloadWeights() {
    setWeightError('');
    try {
      const res = await fetch('/api/scoring', {cache: 'no-store'});
      if (!res.ok) throw new Error('Could not reload default weights.');
      const data = await res.json() as ScoringState;
      applyScoring(data);
    } catch {
      setWeightError('Could not reload default weights.');
    }
  }

  async function handleAccountToggle(account: AccountRow) {
    if (accountMismatch) return;
    setBusyAccountId(account.userId);
    setNotice('');
    setNoticeIsError(false);
    try {
      const nextBlocked = !account.blocked;
      const res = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: writeHeaders(),
        body: JSON.stringify({userId: account.userId, blocked: nextBlocked}),
      });
      if (flagMismatchIfNeeded(res)) return;
      const data = await res.json() as {account?: AccountRow; error?: string};
      if (!res.ok || !data.account) {
        setNoticeIsError(true);
        setNotice(data.error ?? 'Could not update account status.');
        return;
      }
      const updated = data.account;
      setAccounts(prev => prev.map(row => (row.userId === updated.userId ? updated : row)));
      setNotice(nextBlocked ? `${updated.username} blocked.` : `${updated.username} unblocked.`);
    } catch {
      setNoticeIsError(true);
      setNotice('Could not update account status.');
    } finally {
      setBusyAccountId(null);
    }
  }

  const filteredSpots = useMemo(() => {
    const q = spotFilter.trim().toLowerCase();
    if (!q) return spots;
    return spots.filter(spot =>
      spot.name.toLowerCase().includes(q) ||
      spot.region.toLowerCase().includes(q) ||
      spot.state.toLowerCase().includes(q),
    );
  }, [spots, spotFilter]);

  const selectedSpot = useMemo(() => {
    return filteredSpots.find(spot => spot.id === selectedSpotId) ?? filteredSpots[0] ?? null;
  }, [filteredSpots, selectedSpotId]);

  const selectedAvailability: Availability | null = useMemo(() => {
    if (!selectedSpot) return null;
    const override = overrides[selectedSpot.id];
    if (override) return override;
    return {...selectedSpot.baseAvailability, revision: 0};
  }, [selectedSpot, overrides]);

  const selectedSpotProxy: AvailabilitySpot | null = useMemo(() => {
    if (!selectedSpot || !selectedAvailability) return null;
    return {
      availability: selectedAvailability,
      accessAudit: {
        status: selectedSpot.accessSupported ? 'supported' : 'unresolved',
        routeVerified: selectedSpot.accessSupported,
        parkingVerified: selectedSpot.accessSupported,
        fishingVerified: selectedSpot.accessSupported,
        summary: selectedSpot.accessSummary ?? (selectedSpot.baseAvailability.active ? selectedSpot.baseAvailability.reason : ''),
        findings: [],
        checkedAt: selectedAvailability.checkedAt,
        sourceIds: [],
      },
      ...(selectedSpot.scheduledClosures?.length ? {scheduledClosures: selectedSpot.scheduledClosures} : {}),
      ...(selectedSpot.recurringClosures?.length ? {recurringClosures: selectedSpot.recurringClosures} : {}),
      sources: selectedSpot.sources ?? [],
      currentStatus: {
        checkedAt: selectedAvailability.checkedAt,
      },
    };
  }, [selectedSpot, selectedAvailability]);

  const effectiveAvailability: Availability | null = useMemo(
    () => (selectedSpotProxy ? availabilityFor(selectedSpotProxy, nowMs) : selectedAvailability),
    [selectedSpotProxy, selectedAvailability, nowMs],
  );
  const activeRecurring = useMemo(
    () => (selectedSpotProxy ? activeRecurringClosureFor(selectedSpotProxy, nowMs) : null),
    [selectedSpotProxy, nowMs],
  );

  useEffect(() => {
    setAvailabilityEditing(false);
  }, [selectedSpot?.id]);

  useEffect(() => {
    if (!availabilityOpen) return;
    const update = () => setNowMs(Date.now());
    const interval = setInterval(update, 60000);
    const onVisible = () => {
      if (!document.hidden) update();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [availabilityOpen]);

  useEffect(() => {
    if (!availabilityOpen || !selectedSpotProxy) return;
    const nextMs = nextAvailabilityTransitionMs([selectedSpotProxy], nowMs);
    if (nextMs === null) return;
    const delay = Math.min(Math.max(nextMs - Date.now(), 0) + 50, 86400000);
    const timer = setTimeout(() => setNowMs(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [availabilityOpen, selectedSpotProxy, nowMs]);

  async function saveSpotAvailability(spotId: string, next: Availability): Promise<Availability> {
    if (accountMismatch) {
      throw new Error('Account changed. Reload the page to continue.');
    }
    const expectedRevision = overrides[spotId]?.revision ?? 0;
    const {revision: _ignored, ...availability} = next;
    void _ignored;
    const res = await fetch('/api/availability', {
      method: 'POST',
      headers: writeHeaders(),
      body: JSON.stringify({spotId, expectedRevision, availability}),
    });
    if (flagMismatchIfNeeded(res)) {
      throw new Error('Account changed. Reload the page to continue.');
    }
    const data = await res.json() as {record?: Availability; error?: string};
    if (!res.ok || !data.record) {
      throw new Error(data.error ?? 'Could not save availability.');
    }
    const saved = data.record;
    setOverrides(prev => ({...prev, [spotId]: saved}));
    setNoticeIsError(false);
    setNotice(`Availability saved for ${spots.find(s => s.id === spotId)?.name ?? spotId}.`);
    return saved;
  }

  const header = (
    <header className="admin-header">
      <div className="admin-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span>Bank <span className="amp">&amp;</span> Bend · Admin</span>
      </div>
      <Link className="admin-back" href="/">&larr; Explore</Link>
    </header>
  );

  if (gate !== 'ready') {
    return (
      <div className="admin-shell">
        {header}
        <main className="admin-gate-wrap">
          <section className="admin-card">
            <h1>
              {gate === 'loading'
                ? 'Checking access'
                : gate === 'unauthenticated'
                  ? 'Sign in required'
                  : gate === 'forbidden'
                    ? 'Administrator access only'
                    : 'Admin panel unavailable'}
            </h1>
            {(gate === 'loading' || gateMessage) && (
              <p className="admin-sub">
                {gate === 'loading' ? 'Verifying your account...' : gateMessage}
              </p>
            )}
            {gate === 'unauthenticated' && (
              <a className="admin-btn admin-btn-primary" href="/auth/sign-in?return_to=%2Fadmin" target="_top">
                Sign in
              </a>
            )}
            {gate === 'forbidden' && (
              <a className="admin-btn" style={{alignSelf: 'flex-start'}} href="/auth/sign-in?return_to=%2Fadmin" target="_top">
                Switch account
              </a>
            )}
            {gate === 'error' && (
              <button type="button" className="admin-btn admin-btn-primary" onClick={() => void loadOverview()}>
                Retry
              </button>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      {header}
      <main className="admin-main">
        {notice && (
          <div className={'admin-notice ' + (noticeIsError ? 'is-error' : '')} role="status">
            <span>{notice}</span>
            {accountMismatch && (
              <button type="button" className="admin-btn" onClick={() => window.location.reload()}>
                Reload
              </button>
            )}
          </div>
        )}

        <section className="admin-card" aria-labelledby="admin-moderation-heading">
          <div>
            <h1 id="admin-moderation-heading">Comment moderation</h1>
            <p className="admin-sub">Reported comments and items held by screening.</p>
          </div>
          {queue.length === 0 ? (
            <p className="admin-empty">Nothing waiting for review.</p>
          ) : (
            <div className="admin-queue-list">
              {queue.map(item => {
                const busy = busyCommentId === item.id;
                const canBlock = item.authorKind === 'account' && Boolean(item.authorUserId) && item.authorUserId !== adminUserId;
                return (
                  <article className="admin-queue-item" key={item.id}>
                    <div className="admin-q-head">
                      <span>
                        {item.authorKind === 'guest' ? `Guest: ${item.authorName}` : item.authorName} · {item.spotName}
                      </span>
                      <span className="admin-q-flag">{formatFlag(item)}</span>
                    </div>
                    {item.body && <p className="admin-q-body">{item.body}</p>}
                    {item.reportReasons.length > 0 && (
                      <p className="admin-q-reasons">Report notes: {item.reportReasons.join('; ')}</p>
                    )}
                    {item.photos.length > 0 && (
                      <div className="admin-q-photos">
                        {item.photos.map(photo => (
                          <button
                            key={photo.id}
                            type="button"
                            className="admin-q-photo"
                            aria-label="Open comment photo"
                            onClick={() => setLightboxPhoto(photo)}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.url} alt="Comment photo awaiting review" />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="admin-q-actions">
                      <button
                        type="button"
                        className="admin-btn admin-btn-approve"
                        disabled={busy || accountMismatch}
                        onClick={() => void handleModeration(item, 'approve')}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-remove"
                        disabled={busy || accountMismatch}
                        onClick={() => void handleModeration(item, 'remove')}
                      >
                        Remove
                      </button>
                      {canBlock && (
                        <button
                          type="button"
                          className="admin-btn admin-btn-remove"
                          disabled={busy || accountMismatch}
                          onClick={() => void handleModeration(item, 'remove_and_block')}
                        >
                          Remove &amp; block
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="admin-card" aria-labelledby="admin-weights-heading">
          <div>
            <h2 id="admin-weights-heading">Default scoring weights</h2>
            <p className="admin-sub">Importance values (0 to 100) for signed-out visitors, accounts without custom weights, and the research download.</p>
          </div>
          <div className="admin-weights-grid">
            {WEIGHT_KEYS.map(key => (
              <label className="admin-weight-item" key={key}>
                <span>{SCORE_LABELS[key]}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  disabled={weightBusy || accountMismatch}
                  value={weightDraft[key] ?? ''}
                  aria-label={`Default ${SCORE_LABELS[key]}`}
                  onChange={event => setWeightDraft(prev => ({...prev, [key]: event.target.value}))}
                />
              </label>
            ))}
          </div>
          {weightError && <p className="admin-inline-error" role="status">{weightError}</p>}
          <div className="admin-q-actions">
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              disabled={weightBusy || accountMismatch}
              onClick={() => void handleSaveWeights()}
            >
              {weightBusy ? 'Saving...' : 'Save default weights'}
            </button>
            {weightConflict && (
              <button type="button" className="admin-btn" disabled={weightBusy} onClick={() => void reloadWeights()}>
                Reload saved weights
              </button>
            )}
          </div>
        </section>

        <section className="admin-card full" aria-labelledby="admin-availability-heading">
          <div className="admin-section-row">
            <div>
              <h2 id="admin-availability-heading">Spot availability</h2>
              <p className="admin-sub">Edit active status, closure dates, and reasons for any spot.</p>
            </div>
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                setAvailabilityOpen(open => {
                  const next = !open;
                  if (next && availabilityState !== 'ready') setAvailabilityState('loading');
                  return next;
                });
              }}
            >
              {availabilityOpen ? 'Hide editor' : 'Open editor'}
            </button>
          </div>

          {availabilityOpen && (
            <div className="admin-availability-controls">
              <div className="admin-spot-picker">
                <div className="admin-spot-picker-top">
                  <input
                    className="admin-search-input"
                    type="search"
                    placeholder="Search by name, region, or state"
                    aria-label="Search spots"
                    value={spotFilter}
                    onChange={event => setSpotFilter(event.target.value)}
                  />
                </div>
                {spotFilter.trim().length > 0 && (
                  <div className="admin-spot-results" role="listbox" aria-label="Matching spots">
                    {filteredSpots.length === 0 ? (
                      <p className="admin-empty" style={{padding: '10px 12px'}}>No matching spots.</p>
                    ) : (
                      filteredSpots.slice(0, 20).map(spot => (
                        <button
                          key={spot.id}
                          type="button"
                          role="option"
                          aria-selected={selectedSpot?.id === spot.id}
                          className={'admin-spot-option ' + (selectedSpot?.id === spot.id ? 'is-selected' : '')}
                          onClick={() => {
                            setSelectedSpotId(spot.id);
                            setSpotFilter('');
                          }}
                        >
                          <span>{spot.name}</span>
                          <small>{spot.region} · {spot.state}</small>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {availabilityState === 'loading' && (
                <p className="admin-empty">Loading current spot availability...</p>
              )}
              {availabilityState === 'error' && (
                <div className="admin-q-actions">
                  <p className="admin-inline-error" role="status">{availabilityError}</p>
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={() => {
                      setAvailabilityState('loading');
                      setAvailabilityReloadNonce(n => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </div>
              )}
              {availabilityState === 'ready' && selectedSpot && selectedAvailability && effectiveAvailability && (
                <>
                  <div className="admin-section-row">
                    <p className="admin-sub" style={{margin: 0}}>
                      Selected: <strong>{selectedSpot.name}</strong> ({selectedSpot.region} · {selectedSpot.state})
                    </p>
                    <div className="admin-spot-actions">
                      {!availabilityEditing && !accountMismatch && (
                        <button
                          type="button"
                          className="availability-edit-btn"
                          onClick={() => setAvailabilityEditing(true)}
                        >
                          Edit availability
                        </button>
                      )}
                      <a className="admin-btn" href={`/#spot=${encodeURIComponent(selectedSpot.id)}`}>
                        Open on map
                      </a>
                    </div>
                  </div>
                  <AvailabilityPanel
                    key={`${selectedSpot.id}:${selectedAvailability.revision}`}
                    status={effectiveAvailability}
                    editableStatus={selectedAvailability}
                    canEdit={!accountMismatch}
                    accessLocked={!selectedSpot.accessSupported}
                    showInactiveReason
                    spotRecurringClosures={selectedSpot.recurringClosures}
                    activeRecurringClosure={activeRecurring}
                    defaultActiveReason={selectedSpot.accessSummary ?? (selectedSpot.baseAvailability.active ? selectedSpot.baseAvailability.reason : '')}
                    nowMs={nowMs}
                    editing={availabilityEditing}
                    onEditingChange={setAvailabilityEditing}
                    onSave={async next => {
                      const saved = await saveSpotAvailability(selectedSpot.id, next);
                      setAvailabilityEditing(false);
                      return saved;
                    }}
                  />
                </>
              )}
            </div>
          )}
        </section>

        <section className="admin-card full" aria-labelledby="admin-accounts-heading">
          <div>
            <h2 id="admin-accounts-heading">User accounts</h2>
            <p className="admin-sub">Blocked accounts cannot post, edit, or add photos to comments.</p>
          </div>
          <input
            className="admin-search-input"
            type="search"
            placeholder="Search usernames"
            aria-label="Search usernames"
            value={accountQuery}
            onChange={event => setAccountQuery(event.target.value)}
          />
          {accountsError && <p className="admin-inline-error" role="status">{accountsError}</p>}
          {accountsLoading ? (
            <p className="admin-empty">Searching accounts...</p>
          ) : accounts.length === 0 ? (
            <p className="admin-empty">No matching accounts.</p>
          ) : (
            <div className="admin-acct-list">
              {accounts.map(account => {
                const isSelf = account.userId === adminUserId;
                const busy = busyAccountId === account.userId;
                return (
                  <div className="admin-acct-row" key={account.userId}>
                    <span className="admin-acct-name">{account.username}</span>
                    <span className="admin-acct-meta">
                      {account.publicCommentCount === 1
                        ? '1 public comment'
                        : `${account.publicCommentCount} public comments`}
                    </span>
                    <span className={account.blocked ? 'admin-status-blk' : 'admin-status-ok'}>
                      {account.blocked ? 'Blocked' : 'Active'}
                    </span>
                    {isSelf ? (
                      <span className="admin-badge-self">Admin</span>
                    ) : (
                      <button
                        type="button"
                        className="admin-btn admin-acct-action"
                        disabled={busy || accountMismatch}
                        onClick={() => void handleAccountToggle(account)}
                      >
                        {account.blocked ? 'Unblock' : 'Block'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {lightboxPhoto && (
        <AdminLightbox photo={lightboxPhoto} onClose={() => setLightboxPhoto(null)} />
      )}
    </div>
  );
}
