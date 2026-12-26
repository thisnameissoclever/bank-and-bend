import {createClient, type Session, type SupabaseClient} from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import NetInfo from '@react-native-community/netinfo';
import {AppState} from 'react-native';
import {createSessionRestorer} from './restore-session.ts';
import type {AccountCallbacks} from './account-form.ts';
import type {AccountChange} from './account-runtime.ts';
import type {AccountSession} from './account-favorites.ts';
import {AUTH_CALLBACK, callbackCode, classifyFailedSessionRestore, requireS256Authorization} from './native-auth-helpers.ts';
import {installNativeWebCrypto} from './native-web-crypto.ts';
import {createSecureSessionStorage} from './secure-session.ts';

const STORAGE_KEY = 'bank-and-bend-auth';
const RESET_URL = 'https://bankandbend.com/auth/sign-in?mode=reset';
type Notice = 'confirmation' | 'recovery' | 'error' | 'credentials' | 'signup';

export function createNativeAuth(notify: (event: Notice) => void, onNoStoredSession?: () => void) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const durable = createSecureSessionStorage(SecureStore, Crypto.randomUUID);
  const listeners = new Set<(change: AccountChange) => void>();
  let current: AccountSession | null = null;
  let active: SupabaseClient | undefined;
  let activeSubscription: {unsubscribe(): void} | undefined;
  let disposed = false;
  let revision = 0;
  let generation = 0;
  let writes = Promise.resolve();
  let restorer: ReturnType<typeof createSessionRestorer<{client: SupabaseClient; session: Session}>> | undefined;
  let removeReconnectListeners = () => {};

  const publish = (session: Session | null, operation?: AbortSignal) => {
    generation++;
    current = session ? {userId: session.user.id, accessToken: session.access_token} : null;
    for (const listener of listeners) listener({session: current, operation});
  };
  const save = (session: Session | null) => {
    const version = ++revision;
    writes = writes.catch(() => {}).then(async () => {
      if (version !== revision) return;
      if (session) await durable.setItem(STORAGE_KEY, JSON.stringify(session));
      else await durable.removeItem(STORAGE_KEY);
    }).catch(() => { if (!disposed && version === revision) notify('error'); });
  };
  const makeClient = (flowType: 'pkce' | 'implicit', initial?: string | null) => {
    if (!url || !key) throw new Error('Authentication is not configured');
    const memory = new Map<string, string>();
    if (initial) memory.set(STORAGE_KEY, initial);
    return createClient(url, key, {auth: {
      storageKey: STORAGE_KEY,
      storage: {
        getItem: async (name: string) => memory.get(name) ?? null,
        setItem: async (name: string, value: string) => { memory.set(name, value); },
        removeItem: async (name: string) => { memory.delete(name); },
      },
      persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, flowType,
    }});
  };
  const adopt = (client: SupabaseClient, session: Session, signal?: AbortSignal) => {
    if (disposed || signal?.aborted) return false;
    restorer?.stop();
    removeReconnectListeners();
    active?.auth.stopAutoRefresh();
    activeSubscription?.unsubscribe();
    active = client;
    const subscription = client.auth.onAuthStateChange((event, next) => {
      if (disposed || active !== client || event === 'INITIAL_SESSION') return;
      publish(next);
      if (disposed || active !== client) return;
      save(next);
    });
    activeSubscription = subscription.data.subscription;
    publish(session, signal);
    if (disposed || active !== client || signal?.aborted) return false;
    save(session);
    client.auth.startAutoRefresh();
    return true;
  };
  const succeed = (client: SupabaseClient, session: Session | null, signal: AbortSignal, started: number) => {
    if (!session || disposed || signal.aborted || started !== generation) return 'cancelled' as const;
    return adopt(client, session, signal) ? 'success' as const : 'cancelled' as const;
  };

  // Each form attempt owns its client and cannot mutate the active account before adoption.
  const authentication: AccountCallbacks = {
    async email(mode, email, password, signal) {
      if (signal.aborted) return 'cancelled';
      const started = generation;
      // Confirmation links are opened in a browser, which cannot access a mobile PKCE verifier.
      const client = makeClient('implicit');
      const result = mode === 'login'
        ? await client.auth.signInWithPassword({email, password})
        : await client.auth.signUp({email, password});
      if (signal.aborted || disposed) return 'cancelled';
      if (result.error) {
        if (mode === 'login' && result.error.code === 'invalid_credentials') { notify('credentials'); return 'cancelled'; }
        if (mode === 'signup' && result.error.status && result.error.status >= 400 && result.error.status < 500 && result.error.status !== 429) { notify('signup'); return 'cancelled'; }
        throw result.error;
      }
      if (!result.data.session && mode === 'signup') { notify('confirmation'); return 'cancelled'; }
      return succeed(client, result.data.session, signal, started);
    },
    async provider(provider, _mode, signal) {
      if (signal.aborted) return 'cancelled';
      const started = generation;
      const client = makeClient('pkce');
      if (provider === 'google') {
        installNativeWebCrypto(globalThis, {
          fill: bytes => { Crypto.getRandomValues(bytes); },
          sha256: bytes => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new Uint8Array(bytes)),
        });
        const result = await client.auth.signInWithOAuth({provider: 'google', options: {redirectTo: AUTH_CALLBACK, skipBrowserRedirect: true}});
        if (signal.aborted || disposed) return 'cancelled';
        if (result.error || !result.data.url) throw result.error ?? new Error('Missing provider URL');
        requireS256Authorization(result.data.url);
        const browser = await WebBrowser.openAuthSessionAsync(result.data.url, AUTH_CALLBACK);
        if (signal.aborted || disposed || browser.type !== 'success') return 'cancelled';
        const exchanged = await client.auth.exchangeCodeForSession(callbackCode(browser.url));
        if (signal.aborted || disposed) return 'cancelled';
        if (exchanged.error) throw exchanged.error;
        if ('redirectType' in exchanged.data && exchanged.data.redirectType === 'recovery') {
          notify('recovery');
          return 'cancelled';
        }
        return succeed(client, exchanged.data.session, signal, started);
      }
      const nonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      if (signal.aborted || disposed) return 'cancelled';
      let credential: AppleAuthentication.AppleAuthenticationCredential;
      try {
        credential = await AppleAuthentication.signInAsync({nonce: hashedNonce, requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL, AppleAuthentication.AppleAuthenticationScope.FULL_NAME]});
      } catch (error) {
        if ((error as {code?: string}).code === 'ERR_REQUEST_CANCELED' || signal.aborted || disposed) return 'cancelled';
        throw error;
      }
      if (signal.aborted || disposed) return 'cancelled';
      if (!credential.identityToken) throw new Error('Missing Apple identity token');
      const result = await client.auth.signInWithIdToken({provider: 'apple', token: credential.identityToken, nonce});
      if (signal.aborted || disposed) return 'cancelled';
      if (result.error) throw result.error;
      return succeed(client, result.data.session, signal, started);
    },
    async recover(_email, signal) {
      if (!signal.aborted && !disposed) await WebBrowser.openBrowserAsync(RESET_URL);
    },
    onError() { if (!disposed) notify('error'); },
  };

  if (url && key) {
    restorer = createSessionRestorer<{client: SupabaseClient; session: Session}>({
      async attempt() {
        const initial = await durable.getItem(STORAGE_KEY);
        if (!initial) return {kind: 'empty'};
        const client = makeClient('implicit', initial);
        let result: Awaited<ReturnType<typeof client.auth.getSession>>;
        try {
          result = await client.auth.getSession();
        } catch (error) {
          if ((error as {name?: string} | null)?.name === 'AuthSessionMissingError') return {kind: 'invalid'};
          return {kind: 'retry'};
        }
        if (result.error || !result.data.session) {
          return {kind: classifyFailedSessionRestore(result.error)};
        }
        return {kind: 'success', value: {client, session: result.data.session}};
      },
      commit(result) {
        if (disposed || active) return;
        if (result.kind === 'invalid') save(null);
        if (result.kind === 'invalid' || result.kind === 'empty') onNoStoredSession?.();
        if (result.kind === 'success') adopt(result.value.client, result.value.session);
      },
    });
    const unsubscribeNetwork = NetInfo.addEventListener(state => {
      if (state.isConnected === true && state.isInternetReachable !== false) restorer?.request();
    });
    const appSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') restorer?.request();
    });
    let removed = false;
    removeReconnectListeners = () => {
      if (removed) return;
      removed = true;
      unsubscribeNetwork();
      appSubscription.remove();
    };
    restorer.request();
    const email = authentication.email;
    const provider = authentication.provider;
    authentication.email = async (mode, address, password, signal) => {
      const resume = restorer!.suspend();
      signal.addEventListener('abort', resume, {once: true});
      try { return await email(mode, address, password, signal); }
      finally { signal.removeEventListener('abort', resume); resume(); }
    };
    authentication.provider = async (name, mode, signal) => {
      const resume = restorer!.suspend();
      signal.addEventListener('abort', resume, {once: true});
      try { return await provider(name, mode, signal); }
      finally { signal.removeEventListener('abort', resume); resume(); }
    };
  }

  const clearLocalSession = async () => {
    const client = active;
    active = undefined;
    client?.auth.stopAutoRefresh();
    activeSubscription?.unsubscribe();
    activeSubscription = undefined;
    publish(null);
    const version = ++revision;
    writes = writes.catch(() => {}).then(async () => {
      if (version === revision) await durable.removeItem(STORAGE_KEY);
    });
    await writes;
  };
  const signOut = async () => {
    const client = active;
    await clearLocalSession();
    try { await client?.auth.signOut({scope: 'global'}); } catch { /* Local credentials are already cleared. */ }
  };

  return {
    authentication,
    signOut,
    clearLocalSession,
    getSession: () => current,
    subscribeSession(listener: (change: AccountChange) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { disposed = true; restorer?.stop(); removeReconnectListeners(); active?.auth.stopAutoRefresh(); activeSubscription?.unsubscribe(); listeners.clear(); },
  };
}
