'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useEffect, useState} from 'react';
import {getBrowserAuth} from '../../../lib/auth/client';
import './notifications.css';

type NotificationSettingsState = {
  enabled: boolean;
  stocked: boolean;
  prospects: boolean;
  reopened: boolean;
  advisory: boolean;
  prospectsThreshold: number;
};

type BrowserPushState =
  | 'checking'
  | 'unsupported'
  | 'ios-home-screen'
  | 'denied'
  | 'off'
  | 'on'
  | 'unavailable';

const DEFAULT_SETTINGS: NotificationSettingsState = {
  enabled: true,
  stocked: true,
  prospects: true,
  reopened: true,
  advisory: true,
  prospectsThreshold: 8,
};

function base64UrlToUint8Array(encoded: string): Uint8Array<ArrayBuffer> {
  const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=').replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function isIosStandaloneNeeded(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & {standalone?: boolean}).standalone === true;
  return isIos && !standalone;
}

function settingsEqual(a: NotificationSettingsState, b: NotificationSettingsState): boolean {
  return (
    a.enabled === b.enabled &&
    a.stocked === b.stocked &&
    a.prospects === b.prospects &&
    a.reopened === b.reopened &&
    a.advisory === b.advisory &&
    a.prospectsThreshold === b.prospectsThreshold
  );
}

function SwitchControl({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="notify-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
    />
  );
}

export default function NotificationSettings() {
  const [phase, setPhase] = useState<'loading' | 'signed-out' | 'ready' | 'error'>('loading');
  const [confirmedUserId, setConfirmedUserId] = useState<string | null>(null);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [saved, setSaved] = useState<NotificationSettingsState>(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState<NotificationSettingsState>(DEFAULT_SETTINGS);
  const [pushState, setPushState] = useState<BrowserPushState>('checking');
  const [pushBusy, setPushBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function detectPush(serverVapidKey: string | null) {
      if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        if (active) setPushState(isIosStandaloneNeeded() ? 'ios-home-screen' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        if (active) setPushState('denied');
        return;
      }
      if (!serverVapidKey) {
        if (active) setPushState('unavailable');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = await reg?.pushManager.getSubscription();
        if (active) setPushState(sub && Notification.permission === 'granted' ? 'on' : 'off');
      } catch {
        if (active) setPushState('off');
      }
    }

    async function load() {
      try {
        const {data, error: authError} = await getBrowserAuth().auth.getUser();
        if (!active) return;
        if (authError || !data.user) {
          setPhase('signed-out');
          return;
        }
        setConfirmedUserId(data.user.id);
        const res = await fetch('/api/notifications/settings', {
          cache: 'no-store',
          headers: {'X-Confirmed-Account': data.user.id},
        });
        if (!active) return;
        if (res.status === 401 || res.status === 412) {
          setPhase('signed-out');
          return;
        }
        if (!res.ok) {
          setPhase('error');
          setError('Could not load your notification settings.');
          return;
        }
        const payload = (await res.json()) as {
          settings: NotificationSettingsState;
          vapidPublicKey: string | null;
        };
        setSaved(payload.settings);
        setDraft(payload.settings);
        setVapidPublicKey(payload.vapidPublicKey);
        setPhase('ready');
        await detectPush(payload.vapidPublicKey);
      } catch {
        if (active) {
          setPhase('error');
          setError('Could not load your notification settings.');
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  async function toggleBrowserPush() {
    if (pushBusy || !confirmedUserId) return;
    setPushBusy(true);
    setError('');
    setNotice('');
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const existing = await reg.pushManager.getSubscription();
      if (pushState === 'on') {
        if (existing) {
          const endpoint = existing.endpoint;
          const res = await fetch('/api/notifications/subscriptions', {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              'X-Confirmed-Account': confirmedUserId,
            },
            body: JSON.stringify({endpoint}),
          });
          if (res.status === 412) {
            window.location.replace('/auth/sign-in');
            return;
          }
          await existing.unsubscribe();
        }
        setPushState('off');
        setNotice('Browser notifications turned off.');
        return;
      }

      if (!vapidPublicKey) {
        setPushState('unavailable');
        return;
      }
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (permission === 'denied') {
        setPushState('denied');
        setError('Allow notifications in your browser settings to turn them on.');
        return;
      }
      if (permission !== 'granted') {
        setPushState('off');
        return;
      }

      const sub =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(vapidPublicKey),
        }));
      const p256dh = bytesToBase64Url(sub.getKey('p256dh'));
      const auth = bytesToBase64Url(sub.getKey('auth'));
      const res = await fetch('/api/notifications/subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Confirmed-Account': confirmedUserId,
        },
        body: JSON.stringify({
          channel: 'web',
          endpoint: sub.endpoint,
          p256dh,
          auth,
        }),
      });
      if (res.status === 412) {
        window.location.replace('/auth/sign-in');
        return;
      }
      if (!res.ok) {
        setError('Could not enable browser notifications. Please try again.');
        return;
      }
      setPushState('on');
      setNotice('Browser notifications turned on.');
    } catch {
      setError('Could not update browser notifications. Please try again.');
    } finally {
      setPushBusy(false);
    }
  }

  async function saveSettings() {
    if (saveBusy || !confirmedUserId || settingsEqual(draft, saved)) return;
    setSaveBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/notifications/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Confirmed-Account': confirmedUserId,
        },
        body: JSON.stringify(draft),
      });
      if (res.status === 412) {
        window.location.replace('/auth/sign-in');
        return;
      }
      if (!res.ok) {
        setError('Could not save your notification settings. Please try again.');
        return;
      }
      const payload = (await res.json()) as {settings: NotificationSettingsState};
      setSaved(payload.settings);
      setDraft(payload.settings);
      setNotice('Settings saved.');
    } catch {
      setError('Could not save your notification settings. Please try again.');
    } finally {
      setSaveBusy(false);
    }
  }

  const pushSummary: Record<BrowserPushState, string> = {
    checking: 'Checking this browser',
    unsupported: 'This browser cannot receive notifications',
    'ios-home-screen': 'Add Bank & Bend to your Home Screen to enable notifications on iPhone',
    denied: 'Blocked in browser settings',
    off: 'Turned off for this browser',
    on: 'Turned on for this browser',
    unavailable: 'Not available right now',
  };

  const dirty = !settingsEqual(draft, saved);

  return (
    <div className="notify-shell">
      <header className="notify-header">
        <Link className="notify-brand" href="/">
          <Image src="/favicon.svg" alt="" width={30} height={30} unoptimized />
          <span>
            Bank <i>&amp;</i> Bend
          </span>
        </Link>
        <Link className="notify-back" href="/auth/sign-in">
          &larr; Account &amp; settings
        </Link>
      </header>

      <main className="notify-main">
        <h1>Notification settings</h1>

        {phase === 'loading' && (
          <section className="notify-card">
            <p className="notify-status-sub">Loading notification settings…</p>
          </section>
        )}

        {phase === 'signed-out' && (
          <section className="notify-card">
            <div className="notify-row-text">
              <div className="notify-status-title">Sign in for favorite notifications</div>
              <div className="notify-status-sub">
                Choose which updates you get when a favorite spot changes.
              </div>
            </div>
            <a className="notify-btn-primary" href="/auth/sign-in?return_to=%2Faccount%2Fnotifications">
              Log in
            </a>
          </section>
        )}

        {phase === 'error' && (
          <section className="notify-card">
            <p className="notify-error" role="alert">
              {error || 'Could not load your notification settings.'}
            </p>
            <button type="button" className="notify-btn-secondary" onClick={() => window.location.reload()}>
              Try again
            </button>
          </section>
        )}

        {phase === 'ready' && (
          <>
            <section className="notify-card">
              <div className="notify-status-row">
                <div>
                  <div className="notify-status-title">Browser notifications</div>
                  <div className="notify-status-sub">{pushSummary[pushState]}</div>
                </div>
                {(pushState === 'on' || pushState === 'off') && (
                  <button
                    type="button"
                    className="notify-btn-secondary"
                    disabled={pushBusy}
                    onClick={() => {
                      void toggleBrowserPush();
                    }}
                  >
                    {pushBusy ? 'Updating…' : pushState === 'on' ? 'Disable' : 'Enable'}
                  </button>
                )}
              </div>
            </section>

            <section className="notify-card">
              <div className="notify-toggle-row">
                <h2>Favorite spots</h2>
                <SwitchControl
                  checked={draft.enabled}
                  disabled={saveBusy}
                  label="Favorite notifications"
                  onToggle={() => {
                    setNotice('');
                    setDraft((current) => ({...current, enabled: !current.enabled}));
                  }}
                />
              </div>

              <div className={`notify-indent${draft.enabled ? '' : ' notify-indent-disabled'}`}>
                <div className="notify-toggle-row">
                  <div className="notify-row-text">
                    <span className="notify-row-label">Favorite stocked</span>
                    <span className="notify-row-desc">Confirmed fish deliveries</span>
                  </div>
                  <SwitchControl
                    checked={draft.stocked}
                    disabled={saveBusy || !draft.enabled}
                    label="Favorite stocked"
                    onToggle={() => {
                      setNotice('');
                      setDraft((current) => ({...current, stocked: !current.stocked}));
                    }}
                  />
                </div>

                <div>
                  <div className="notify-toggle-row">
                    <div className="notify-row-text">
                      <span className="notify-row-label">Current-season prospects</span>
                      <span className="notify-row-desc">Notify when a favorite reaches this score</span>
                    </div>
                    <SwitchControl
                      checked={draft.prospects}
                      disabled={saveBusy || !draft.enabled}
                      label="Current-season prospects"
                      onToggle={() => {
                        setNotice('');
                        setDraft((current) => ({...current, prospects: !current.prospects}));
                      }}
                    />
                  </div>
                  <div className="notify-inline-setting">
                    <label className="notify-inline-label" htmlFor="favorite-prospects-threshold">
                      Threshold
                    </label>
                    <select
                      id="favorite-prospects-threshold"
                      className="notify-select"
                      aria-label="Favorite prospects threshold"
                      disabled={saveBusy || !draft.enabled || !draft.prospects}
                      value={draft.prospectsThreshold}
                      onChange={(event) => {
                        setNotice('');
                        setDraft((current) => ({
                          ...current,
                          prospectsThreshold: Number(event.target.value),
                        }));
                      }}
                    >
                      <option value={7}>7 / 10</option>
                      <option value={8}>8 / 10</option>
                      <option value={9}>9 / 10</option>
                      <option value={10}>10 / 10</option>
                    </select>
                  </div>
                </div>

                <div className="notify-toggle-row">
                  <div className="notify-row-text">
                    <span className="notify-row-label">Favorite reopens</span>
                    <span className="notify-row-desc">Changes from inactive to active</span>
                  </div>
                  <SwitchControl
                    checked={draft.reopened}
                    disabled={saveBusy || !draft.enabled}
                    label="Favorite reopens"
                    onToggle={() => {
                      setNotice('');
                      setDraft((current) => ({...current, reopened: !current.reopened}));
                    }}
                  />
                </div>

                <div className="notify-toggle-row">
                  <div className="notify-row-text">
                    <span className="notify-row-label">Water-quality advisory</span>
                    <span className="notify-row-desc">New caution or active advisory</span>
                  </div>
                  <SwitchControl
                    checked={draft.advisory}
                    disabled={saveBusy || !draft.enabled}
                    label="Water-quality advisory"
                    onToggle={() => {
                      setNotice('');
                      setDraft((current) => ({...current, advisory: !current.advisory}));
                    }}
                  />
                </div>
              </div>
            </section>

            {error && (
              <p className="notify-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="notify-saved" role="status">
                {notice}
              </p>
            )}

            <button
              type="button"
              className="notify-btn-primary"
              disabled={!dirty || saveBusy}
              onClick={() => {
                void saveSettings();
              }}
            >
              {saveBusy ? 'Saving…' : 'Save settings'}
            </button>
          </>
        )}

        <p className="notify-footer">
          <a href="/privacy">Privacy policy</a>
        </p>
      </main>
    </div>
  );
}
