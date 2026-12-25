import {resolveMobileApiOrigin} from './api-origin.ts';

export type AccountSession = { userId: string; accessToken: string };
export type Favorite = { spotId: string; favorite: boolean; revision: number };
export type FavoriteErrorCode = 'auth' | 'stale-session' | 'conflict' | 'unavailable' | 'invalid-response' | 'timeout' | 'cancelled' | 'request-failed';

export class FavoriteError extends Error {
  readonly code: FavoriteErrorCode;
  readonly authoritative?: Favorite;
  constructor(code: FavoriteErrorCode, authoritative?: Favorite) {
    super(`Favorite request: ${code}`);
    this.name = 'FavoriteError';
    this.code = code;
    this.authoritative = authoritative;
  }
}

type Options = {
  getSession(): AccountSession | null;
  fetch?: typeof fetch;
  timeoutMs?: number;
  origin?: string;
};
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const validText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.trim() === value && !/[\s\x00-\x1f\x7f]/.test(value);
const validRevision = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

function readFavorite(spotId: string, value: unknown): Favorite {
  if (!validText(spotId) || !object(value) || (value.favorite !== undefined && typeof value.favorite !== 'boolean') || !validRevision(value.revision)) {
    throw new FavoriteError('invalid-response');
  }
  return { spotId, favorite: value.favorite === true, revision: value.revision };
}

export function createAccountFavoritesClient(options: Options) {
  const endpoint = `${options.origin ?? resolveMobileApiOrigin()}/api/me`;
  const fetcher = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 10000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647) throw new RangeError('Invalid timeout');

  function session(): AccountSession {
    let current: AccountSession | null;
    try { current = options.getSession(); } catch { throw new FavoriteError('auth'); }
    if (!current || !validText(current.userId) || !validText(current.accessToken)) throw new FavoriteError('auth');
    return { userId: current.userId, accessToken: current.accessToken };
  }
  function checkSession(expected: AccountSession) {
    try {
      const current = session();
      if (current.userId === expected.userId && current.accessToken === expected.accessToken) return;
    } catch { /* Treat a lost session as stale. */ }
    throw new FavoriteError('stale-session');
  }
  async function request<T>(method: 'GET' | 'POST', parse: (response: Response, body: unknown) => T, body?: string, signal?: AbortSignal): Promise<T> {
    const initial = session();
    if (signal?.aborted) throw new FavoriteError('cancelled');
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel: (() => void) | undefined;
    const stopped = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new FavoriteError('timeout')); }, timeoutMs);
      cancel = () => { controller.abort(); reject(new FavoriteError('cancelled')); };
      signal?.addEventListener('abort', cancel, { once: true });
    });
    try {
      return await Promise.race([stopped, (async () => {
        checkSession(initial);
        const response = await fetcher(endpoint, {
          method, headers: { Authorization: `Bearer ${initial.accessToken}`, 'X-Confirmed-Account': initial.userId, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
          credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal, ...(body === undefined ? {} : { body }),
        });
        checkSession(initial);
        if (response.status === 401) throw new FavoriteError('auth');
        if (response.status === 409 || response.status === 412) throw new FavoriteError('conflict');
        if (response.status === 503) throw new FavoriteError('unavailable');
        if (!response.ok || response.redirected) throw new FavoriteError('request-failed');
        if (method === 'GET' && response.headers.get('X-Confirmed-Account') !== initial.userId) throw new FavoriteError('stale-session');
        let data: unknown;
        try { data = await response.json(); } catch { throw new FavoriteError('invalid-response'); }
        checkSession(initial);
        return parse(response, data);
      })()]);
    } catch (error) {
      checkSession(initial);
      if (error instanceof FavoriteError) throw error;
      throw new FavoriteError('request-failed');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (cancel) signal?.removeEventListener('abort', cancel);
    }
  }
  return {
    getFavorites(signal?: AbortSignal): Promise<Favorite[]> {
      return request('GET', (_response, data) => {
        if (!object(data) || !object(data.records)) throw new FavoriteError('invalid-response');
        return Object.entries(data.records).map(([spotId, record]) => readFavorite(spotId, record));
      }, undefined, signal);
    },
    saveFavorite(spotId: string, favorite: boolean, expectedRevision: number, signal?: AbortSignal): Promise<Favorite> {
      if (!validText(spotId) || typeof favorite !== 'boolean' || !validRevision(expectedRevision)) throw new TypeError('Invalid favorite request');
      return request('POST', (_response, data) => {
        if (!object(data) || !object(data.record) || typeof data.record.favorite !== 'boolean') throw new FavoriteError('invalid-response');
        const saved = readFavorite(spotId, data.record);
        if (saved.favorite !== favorite) throw new FavoriteError('conflict', saved);
        return saved;
      }, JSON.stringify({ kind: 'favorite', spotId, favorite, expectedRevision }), signal);
    },
  };
}

export type MobileFavoriteState = {saved: boolean; busy: boolean; prompt: boolean; loaded: boolean};
export function createMobileFavoriteController(spotId: string, options: {
  getSession(): AccountSession | null;
  logIn(): Promise<'success' | 'cancelled'>;
  signUp(): Promise<'success' | 'cancelled'>;
  onError(code: FavoriteErrorCode): void;
  client?: ReturnType<typeof createAccountFavoritesClient>;
}) {
  const client = options.client ?? createAccountFavoritesClient({getSession: options.getSession});
  let state: MobileFavoriteState = {saved: false, busy: false, prompt: false, loaded: false};
  let generation = 0;
  let revision = 0;
  let identity: AccountSession | null = null;
  const listeners = new Set<(state: MobileFavoriteState) => void>();
  const emit = (next: MobileFavoriteState) => { state = next; listeners.forEach(listener => listener(next)); };
  const same = (a: AccountSession | null, b: AccountSession | null) => !!a && !!b && a.userId === b.userId && a.accessToken === b.accessToken;
  const report = (error: unknown) => options.onError(error instanceof FavoriteError ? error.code : 'request-failed');
  async function load(current: AccountSession, version: number, keepBusy = false) {
    const records = await client.getFavorites();
    if (version !== generation) return false;
    if (!same(current, options.getSession())) { await refresh(); return false; }
    const item = records.find(record => record.spotId === spotId);
    revision = item?.revision ?? 0;
    identity = current;
    emit({saved: item?.favorite ?? false, busy: keepBusy, prompt: false, loaded: true});
    return true;
  }
  async function refresh() {
    const version = ++generation;
    const current = options.getSession();
    identity = null;
    revision = 0;
    if (!current) { emit({saved: false, busy: false, prompt: false, loaded: true}); return; }
    emit({saved: false, busy: true, prompt: false, loaded: false});
    try { await load(current, version); }
    catch (error) { if (version === generation) { emit({saved: false, busy: false, prompt: false, loaded: false}); report(error); } }
  }
  async function save(value: boolean, continuation = false) {
    if (state.busy && !continuation) return;
    if (!state.loaded) {
      const expected = generation + 1;
      await refresh();
      if (generation !== expected || !state.loaded || state.busy) return;
    }
    const current = options.getSession();
    if (!current) { if (value) emit({...state, prompt: true}); return; }
    if (!same(identity, current)) { await refresh(); return; }
    if (state.saved === value) { if (continuation) emit({...state, busy: false}); return; }
    const version = generation;
    emit({...state, busy: true, prompt: false});
    if (version !== generation) return;
    if (!same(current, options.getSession())) { await refresh(); return; }
    try {
      const result = await client.saveFavorite(spotId, value, revision);
      if (version !== generation) return;
      if (!same(current, options.getSession())) { await refresh(); return; }
      revision = result.revision;
      emit({saved: result.favorite, busy: false, prompt: false, loaded: true});
    } catch (error) {
      if (version !== generation) return;
      emit({...state, busy: false, loaded: false});
      report(error);
    }
  }
  async function authenticate(mode: 'login' | 'signup') {
    if (!state.prompt || state.busy) return;
    const version = ++generation;
    emit({...state, busy: true, prompt: false});
    try {
      const result = await (mode === 'login' ? options.logIn() : options.signUp());
      if (version !== generation) return;
      const current = options.getSession();
      if (result !== 'success' || !current) { emit({saved: false, busy: false, prompt: false, loaded: true}); return; }
      if (!await load(current, version, true) || version !== generation) return;
      if (!same(current, options.getSession())) { await refresh(); return; }
      await save(true, true);
    } catch (error) {
      if (version !== generation) return;
      emit({saved: false, busy: false, prompt: false, loaded: false});
      report(error);
    }
  }
  return {
    spotId, getState: () => state,
    subscribe(listener: (state: MobileFavoriteState) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refresh, save: () => save(true), remove: () => save(false), authenticate,
    cancel() { generation++; emit({...state, busy: false, prompt: false}); },
  };
}
export type MobileFavoriteController = ReturnType<typeof createMobileFavoriteController>;
