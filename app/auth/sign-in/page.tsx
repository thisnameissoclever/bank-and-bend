'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { captureConfirmedSession, clearCapturedSession, updateCapturedPassword } from '../../../lib/auth/captured-session';
import { getBrowserAuth, observeFavoriteVerifier } from '../../../lib/auth/client';
import { clearDeletedAccountPending, signalAccountDeleted, personalStorage, tabStorage, clearTabRecoveredPreferences } from '../../../lib/personal-session';
import { safeReturnPath } from '../../../lib/auth/return-path';
import { clearFavoriteIntentForOwner, confirmFavoritePassword, discardFavoriteIntent, discardPendingFavoriteIntent, enterFavoriteSignIn, favoriteDestination, prepareFavoriteCallback } from '../../../lib/favorite-intent';
import { clearFavoriteMigration } from '../../../lib/favorites';
import { cleanupBrowserPushOnAccountExit } from '../../../lib/browser-push-cleanup';
import PersonalWeights from '../../PersonalWeights';
import './signin.css';
import './weights.css';
type View = 'loading' | 'login' | 'signup' | 'reset' | 'check' | 'recovery' | 'saved' | 'account' | 'delete' | 'deleted';
export default function SignIn() {
    const [view, setView] = useState<View>('loading');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [username, setUsername] = useState('');
    const [saved, setSaved] = useState('');
    const [notice, setNotice] = useState('');
    const [guest, setGuest] = useState('/');
    const [profileLoaded, setProfileLoaded] = useState(false);
    const [confirmedUserId, setConfirmedUserId] = useState<string | null>(null);
    const cleanupSession = useRef<Awaited<ReturnType<typeof captureConfirmedSession>> | null>(null);
    const signOutSession = useRef<Awaited<ReturnType<typeof captureConfirmedSession>> | null>(null);
    const favoriteEntry = useRef<string | null>(null);
    const favoriteInitialized = useRef(false);
    const change = (next: View) => {
        if (next === 'reset') { discardFavoriteIntent(favoriteEntry.current); favoriteEntry.current = null; }
        setMessage('');
        setNotice('');
        setPassword('');
        setShow(false);
        setView(next);
    };
    const returnTo = () => window.location.pathname === '/account/delete'
        ? '/account/delete'
        : safeReturnPath(new URLSearchParams(window.location.search).get('return_to'));
    const remember = () => {
        try {
            sessionStorage.setItem('bank-bend-auth-return', returnTo());
        } catch {}
    };
    const clearReturn = () => {
        try { sessionStorage.removeItem('bank-bend-auth-return'); } catch {}
    };
    async function loadProfile(authId: string) {
        const response = await fetch('/api/account/profile', { cache: 'no-store', headers: { 'X-Confirmed-Account': authId } });
        if (response.status === 412) {
            window.location.replace('/auth/sign-in');
            throw new Error('Account changed');
        }
        if (!response.ok)
            throw new Error('profile');
        const data = await response.json();
        setUsername(data.username);
        setSaved(data.username);
        setProfileLoaded(true);
    }
    useEffect(() => {
        setGuest(window.location.pathname === '/account/delete' ? '/' : returnTo());
        const params = new URLSearchParams(window.location.search), deletion = window.location.pathname === '/account/delete';
        if (!favoriteInitialized.current) {
            favoriteEntry.current = !deletion && !params.has('recovery') && !params.has('error') ? enterFavoriteSignIn() : null;
            favoriteInitialized.current = true;
        }
        if (params.has('recovery') || params.has('error')) discardPendingFavoriteIntent();
        if (params.has('error')) {
            clearReturn();
            setMessage('This sign-in or reset link could not be used. Please try again.');
        }
        if (!deletion && !params.has('recovery') && !params.has('error') && params.get('mode') === 'reset') {
            change('reset');
            return;
        }
        if (favoriteEntry.current) {
            setView(params.get('mode') === 'signup' ? 'signup' : 'login');
            return;
        }
        try {
            void getBrowserAuth().auth.getUser().then(async ({ data, error }) => {
                if (error || !data.user) {
                    if (params.has('recovery'))
                        setMessage('We couldn’t verify this reset link. Request a new one.');
                    setView(params.has('recovery') ? 'reset' : 'login');
                    return;
                }
                setConfirmedUserId(data.user.id);
                if (params.has('recovery')) {
                    setView('recovery');
                    return;
                }
                if (deletion) {
                    setView('delete');
                    return;
                }
                try {
                    await loadProfile(data.user.id);
                    setView('account');
                }
                catch {
                    setMessage('Could not load your account. Please try again.');
                    setView('account');
                }
            }).catch(() => { setMessage('Could not load your account. Please try again.'); setView('login'); });
        }
        catch {
            setMessage('Sign-in is not available. Please try again.');
            setView('login');
        }
    }, []);
    async function oauth(provider: 'google' | 'apple') {
        setBusy(true);
        setMessage('');
        remember();
        try {
            const operation=()=>getBrowserAuth().auth.signInWithOAuth({ provider, options: { redirectTo: new URL('/auth/callback', window.location.origin).href, skipBrowserRedirect: !!favoriteEntry.current } });
            const observed=favoriteEntry.current ? await observeFavoriteVerifier(operation) : {result:await operation(),digest:null};
            const { data, error } = observed.result;
            if (error)
                throw error;
            if (favoriteEntry.current) {
                await prepareFavoriteCallback(favoriteEntry.current, observed.digest);
                if (!data.url) throw new Error('Sign-in unavailable');
                window.location.assign(data.url);
            }
        }
        catch {
            clearReturn();
            setMessage('Could not start sign-in. Please try again.');
            setBusy(false);
        }
    }
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setMessage('');
        setNotice('');
        try {
            const auth = getBrowserAuth().auth;
            if (view === 'login') {
                const { data, error } = await auth.signInWithPassword({ email, password });
                if (error)
                    throw error;
                if (favoriteEntry.current) {
                    const verified = await auth.getUser();
                    if (verified.error || !data.user?.id || verified.data.user?.id !== data.user.id) throw new Error('Account changed');
                    confirmFavoritePassword(favoriteEntry.current, data.user.id);
                }
                clearReturn();
                window.location.assign(favoriteDestination(favoriteEntry.current) ?? returnTo());
                return;
            }
            if (view === 'signup') {
                remember();
                const operation=()=>auth.signUp({ email, password, options: { emailRedirectTo: new URL('/auth/callback', window.location.origin).href } });
                const observed=favoriteEntry.current ? await observeFavoriteVerifier(operation) : {result:await operation(),digest:null};
                const { data, error } = observed.result;
                if (error)
                    throw error;
                if (data.session) {
                    if (favoriteEntry.current) {
                        const verified = await auth.getUser();
                        if (verified.error || !data.user?.id || verified.data.user?.id !== data.user.id) throw new Error('Account changed');
                        confirmFavoritePassword(favoriteEntry.current, data.user.id);
                    }
                    setPassword('');
                    clearReturn();
                    window.location.assign(favoriteDestination(favoriteEntry.current) ?? returnTo());
                    return;
                }
                if (favoriteEntry.current) await prepareFavoriteCallback(favoriteEntry.current, observed.digest);
                setPassword('');
                setNotice('If you can sign up with that email address, you’ll receive a confirmation link.');
                setView('check');
            }
            else if (view === 'reset') {
                const { error } = await auth.resetPasswordForEmail(email, { redirectTo: new URL('/auth/callback', window.location.origin).href });
                if (error)
                    throw error;
                setNotice('If that email is linked to an account, we’ll send you a password reset link.');
                setView('check');
            }
            else if (view === 'recovery') {
                if (!confirmedUserId) throw new Error('expired');
                const session = await captureConfirmedSession(confirmedUserId);
                await updateCapturedPassword(session, password);
                cleanupSession.current = session;
                setPassword('');
                clearReturn();
                setGuest('/');
                const url = new URL(window.location.href);
                url.searchParams.delete('recovery');
                url.searchParams.delete('return_to');
                window.history.replaceState(null, '', url.pathname + url.search + url.hash);
                setView('saved');
                await clearRecoverySession();
            }
            else if (view === 'account') {
                if (!confirmedUserId) throw new Error('Account unavailable');
                const response = await fetch('/api/account/profile', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Confirmed-Account': confirmedUserId }, body: JSON.stringify({ username }) });
                if (response.status === 412) {
                    window.location.replace('/auth/sign-in');
                    return;
                }
                const data = await response.json();
                if (!response.ok) {
                    setMessage(data.error || 'Could not save your username. Please try again.');
                    return;
                }
                setUsername(data.username);
                setSaved(data.username);
                setNotice('Username saved.');
            }
        }
        catch {
            if (view === 'signup') clearReturn();
            if (view !== 'signup') setPassword('');
            setShow(false);
            setMessage(view === 'login' ? 'Check your email and password and try again.' : view === 'signup' ? 'We couldn’t create your account. Try again.' : view === 'recovery' ? 'Could not save your password. Request a new link and try again.' : 'We couldn’t complete that request. Try again.');
        }
        finally {
            setBusy(false);
        }
    }
    async function clearRecoverySession() {
        try {
            if (cleanupSession.current) await clearCapturedSession(cleanupSession.current);
            cleanupSession.current = null;
            setConfirmedUserId(null);
            setMessage('');
        }
        catch {
            setMessage('Could not sign out. Please try again.');
        }
    }
    async function retryRecoverySignOut() {
        if (busy) return;
        setBusy(true);
        await clearRecoverySession();
        setBusy(false);
    }
    async function signOut() {
        if (busy || !confirmedUserId) return;
        setBusy(true);
        setMessage('');
        try {
            await cleanupBrowserPushOnAccountExit(confirmedUserId);
            if (!signOutSession.current) signOutSession.current = await captureConfirmedSession(confirmedUserId);
            await clearCapturedSession(signOutSession.current, document, 'global');
            clearTabRecoveredPreferences(tabStorage(), confirmedUserId);
            signOutSession.current = null;
            window.location.assign('/');
        }
        catch {
            if (signOutSession.current?.globalAcknowledged) clearTabRecoveredPreferences(tabStorage(), confirmedUserId);
            else signOutSession.current = null;
            setMessage('Could not sign out. Please try again.');
            setBusy(false);
        }
    }
    async function deleteAccount() {
        if (busy || !confirmedUserId) return;
        setBusy(true);
        setMessage('');
        try {
            cleanupSession.current = await captureConfirmedSession(confirmedUserId);
            const response = await fetch('/api/account', { method: 'DELETE', headers: { 'X-Confirmed-Account': confirmedUserId } });
            if (response.status === 412) {
                window.location.replace('/auth/sign-in');
                return;
            }
            const result = await response.json();
            if (!response.ok || !result.deleted)
                throw new Error('delete');
            clearTabRecoveredPreferences(tabStorage(), confirmedUserId);
            try { clearDeletedAccountPending(personalStorage(), confirmedUserId); } catch {}
            try { clearFavoriteIntentForOwner(confirmedUserId); } catch {}
            try { clearFavoriteMigration(personalStorage(), confirmedUserId); } catch {}
            try { signalAccountDeleted(personalStorage(), confirmedUserId); } catch {}
            await cleanupBrowserPushOnAccountExit(null);
        }
        catch {
            setMessage('We couldn’t complete the deletion. Try again.');
            setBusy(false);
            return;
        }
        try {
            if (cleanupSession.current) await clearCapturedSession(cleanupSession.current);
            cleanupSession.current = null;
        }
        catch {
            setMessage('Your account was deleted. Clear this session by signing out.');
        }
        setBusy(false);
        setView('deleted');
        window.history.replaceState(null, '', '/auth/sign-in');
    }
    async function retryDeletedSignOut() {
        if (busy) return;
        setBusy(true);
        try {
            if (cleanupSession.current) await clearCapturedSession(cleanupSession.current);
            cleanupSession.current = null;
            setMessage('');
        } catch { setMessage('Your account was deleted. Clear this session by signing out.'); }
        setBusy(false);
    }
    const title: Record<View, string> = { loading: 'Loading account', login: 'Log in', signup: 'Sign up', reset: 'Reset password', check: 'Check your email', recovery: 'Set a new password', saved: 'Password saved', account: 'Your account', delete: 'Delete account?', deleted: 'Account deleted' };
    return <main className="account-shell">
<header className="account-top">
<a className="account-brand" href="/" aria-disabled={busy} onClick={e => { if (busy) e.preventDefault(); }}>
<img src="/favicon.svg" alt=""/>Bank <i>&amp;</i> Bend</a>{(view === 'account' || view === 'delete') && <a href="/" aria-disabled={busy} onClick={e => { if (busy) e.preventDefault(); }}>← Back to map</a>}</header>
<div className="account-stage">
<section className={view === 'account' ? "account-view account-view-settings" : "account-view"}>
<div className="account-card">
  <div className="account-intro">
<h1>{title[view]}</h1>{(view === 'login' || view === 'signup') && <p>Keep favorites and visits in sync across devices.</p>}{view === 'reset' && <p>Enter the email address you use to log in.</p>}{view === 'check' && <p>{notice}</p>}{view === 'delete' && <p>This permanently deletes your account and all its data, including favorites and visits.</p>}</div>
  {(view === 'login' || view === 'signup') && <>
<div className="account-providers">
<button disabled={busy} onClick={() => oauth('google')}>
<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
<path fill="#4285f4" d="M22 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.62a4.8 4.8 0 0 1-2.08 3.14v2.55h3.37C20.88 17.93 22 15.32 22 12.23Z"/>
<path fill="#34a853" d="M12 22c2.7 0 4.96-.9 6.61-2.45l-3.37-2.55c-.93.63-2.12 1-3.24 1-2.6 0-4.82-1.76-5.61-4.13H2.91v2.63A10 10 0 0 0 12 22Z"/>
<path fill="#fbbc05" d="M6.39 13.87a6 6 0 0 1 0-3.74V7.5H2.91a10 10 0 0 0 0 9Z"/>
<path fill="#ea4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.86A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.95 5.49l3.34 2.6C7.18 7.72 9.39 5.96 12 5.96Z"/>
</svg>Continue with Google</button>
<button disabled={busy} onClick={() => oauth('apple')}>
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
<path fill="currentColor" d="M17.1 12.45c-.03-2 1.65-2.97 1.72-3.02-.94-1.38-2.4-1.57-2.91-1.59-1.24-.13-2.41.73-3.04.73-.63 0-1.6-.71-2.63-.69-1.36.02-2.62.79-3.32 2-1.42 2.45-.36 6.08 1.02 8.07.68.97 1.48 2.07 2.53 2.03 1.02-.04 1.41-.66 2.64-.66 1.23 0 1.58.66 2.66.64 1.1-.02 1.79-.99 2.47-1.97a8.51 8.51 0 0 0 1.12-2.29c-.03-.01-2.14-.83-2.16-3.25ZM15.1 6.55c.56-.68.94-1.61.84-2.55-.81.03-1.78.54-2.35 1.22-.52.6-.98 1.55-.86 2.47.9.07 1.81-.46 2.37-1.14Z"/>
</svg>Continue with Apple</button>
</div>
<div className="account-separator">or use email</div>
</>}
  {view === 'account' && !profileLoaded && <><p className="account-error" role="alert">{message}</p><button disabled={!confirmedUserId} onClick={() => { setMessage(''); if (confirmedUserId) void loadProfile(confirmedUserId).catch(() => setMessage('Could not load your account. Please try again.')); }}>Try again</button></>}
  {(['login', 'signup', 'reset', 'recovery', 'account'] as View[]).includes(view) && (view !== 'account' || profileLoaded) && <form onSubmit={submit} className={view === 'account' ? "username-form" : undefined}>
   {(view === 'login' || view === 'signup' || view === 'reset') && <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)}/>
</label>}
   {(view === 'login' || view === 'signup' || view === 'recovery') && <label>{view === 'recovery' ? 'New password' : 'Password'}<span className="account-password">
<input type={show ? 'text' : 'password'} autoComplete={view === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={e => setPassword(e.target.value)}/>
<button type="button" disabled={busy} className="account-text" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
</span>
</label>}
   {view === 'account' && <label htmlFor="account-username">Public username</label>}
   {view === 'account' && <div className="username-controls"><input id="account-username" required maxLength={32} value={username} onChange={e => { setUsername(e.target.value); setMessage(''); setNotice(''); }}/><button disabled={busy || !username.trim() || username === saved}>Save username</button></div>}
   {view === 'login' && <button type="button" disabled={busy} className="account-text account-forgot" onClick={() => change('reset')}>Forgot password?</button>}
   {view === 'recovery' && message && <button type="button" disabled={busy} className="account-text" onClick={() => change('reset')}>Request a new reset link</button>}
   {message && <p className="account-error" role="alert">{message}</p>}
   {view === 'account' && notice && <p role="status">{notice}</p>}
   {view !== 'account' && <button className="account-primary" disabled={busy}>{view === 'login' ? 'Log in' : view === 'signup' ? 'Create account' : view === 'reset' ? 'Send reset link' : 'Save password'}</button>}
  </form>}
  {!['login', 'signup', 'reset', 'recovery', 'account'].includes(view) && message && <p className="account-error" role="alert">{message}</p>}
  {(view === 'login' || view === 'signup') && <p className="account-switch">{view === 'login' ? 'New to Bank & Bend?' : 'Already have an account?'} <button disabled={busy} className="account-text" onClick={() => change(view === 'login' ? 'signup' : 'login')}>{view === 'login' ? 'Sign up' : 'Log in'}</button>
</p>}
  {(view === 'reset' || view === 'check') && <button disabled={busy} className="account-text" onClick={() => change('login')}>Back to log in</button>}
  {view === 'saved' && !message && <button disabled={busy} className="account-primary" onClick={() => change('login')}>Log in</button>}
  {view === 'saved' && message && <button disabled={busy} onClick={retryRecoverySignOut}>Sign out</button>}
  {view === 'account' && confirmedUserId && <PersonalWeights key={confirmedUserId} account={confirmedUserId}/>}
  {view === 'account' && <div className="account-actions account-notify-link-row">
<a className="account-button" href="/account/notifications">Notification settings</a>
</div>}
  {view === 'account' && <div className="account-actions">
<button disabled={busy} onClick={signOut}>Sign out</button>
<a className="account-text account-delete" href="/account/delete" aria-disabled={busy} onClick={e => { if (busy) e.preventDefault(); }}>Delete account</a>
</div>}
  {view === 'delete' && <div className="account-decision">
<button disabled={busy || !confirmedUserId} onClick={() => { window.history.replaceState(null, '', '/auth/sign-in'); if (confirmedUserId) void loadProfile(confirmedUserId).then(() => change('account')).catch(() => { setMessage('Could not load your account.'); setView('account'); }); }}>Cancel</button>
<button disabled={busy} className="account-danger" onClick={deleteAccount}>Delete account</button>
</div>}
  {view === 'deleted' && <>{message && <button disabled={busy} onClick={retryDeletedSignOut}>Sign out</button>}<a className="account-button" href="/">Back to map</a>
</>}
 </div>{(view === 'login' || view === 'signup') && <a className="account-guest" href={guest} aria-disabled={busy} onClick={e => { if (busy) e.preventDefault(); else { discardFavoriteIntent(favoriteEntry.current); favoriteEntry.current = null; } }}>Continue as guest</a>}<a className="account-privacy" href="/privacy">Privacy policy</a></section>
</div>
</main>;
}
