import {FIT_KEYS, type ScoreWeights} from '@bank-and-bend/core/model';
import type {AccountSession} from './account-favorites.ts';
import {PRODUCTION_API_ORIGIN, resolveMobileApiOrigin} from './api-origin.ts';

export const DEFAULT_API_ORIGIN = PRODUCTION_API_ORIGIN;
export const DEFAULT_WEIGHTS_KEY = 'default-scoring-weights-v1';
export const ACCOUNT_WEIGHTS_KEY = 'account-scoring-weights-v1';
export const PROFILE_CACHE_KEY = 'account-profile-v1';

export type DefaultWeightsEntry = {
  weights: ScoreWeights;
  revision: number | null;
};

export type WeightSnapshot = {
  weights: ScoreWeights;
  defaults: ScoreWeights;
  defaultsRevision: number | null;
  custom: boolean;
  version: string | null;
};
export type AccountSettingsErrorCode =
  | 'auth'
  | 'stale-session'
  | 'taken'
  | 'invalid'
  | 'conflict'
  | 'unavailable'
  | 'invalid-response'
  | 'timeout'
  | 'cancelled'
  | 'request-failed';

export class AccountSettingsError extends Error {
  readonly code: AccountSettingsErrorCode;
  constructor(code: AccountSettingsErrorCode) {
    super(`Account settings request: ${code}`);
    this.name = 'AccountSettingsError';
    this.code = code;
  }
}

export type WeightsSaveResult =
  | {kind: 'saved'; snapshot: WeightSnapshot}
  | {kind: 'conflict'; snapshot: WeightSnapshot}
  | {kind: 'failed'}
  | {kind: 'auth'};

export type StorageAdapter = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

type ClientOptions = {
  getSession(): AccountSession | null;
  fetch?: typeof fetch;
  origin?: string;
  timeoutMs?: number;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const validText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.trim() === value && !/[\s\x00-\x1f\x7f]/.test(value);
const parseRevision = (value: unknown): number | null =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
export const validWeights = (value: unknown): value is ScoreWeights =>
  isObject(value) && FIT_KEYS.every((key) => Number.isInteger(value[key]) && (value[key] as number) >= 0 && (value[key] as number) <= 100);
export const equalWeights = (a: ScoreWeights, b: ScoreWeights): boolean =>
  FIT_KEYS.every((key) => a[key] === b[key]);
const temporary = (response: Response) =>
  [500, 502, 503, 504].includes(response.status) && !response.headers.has('Retry-After');
const redirected = (response: Response, expectedUrl: string) =>
  response.redirected === true ||
  (typeof response.url === 'string' && response.url.length > 0 && response.url !== expectedUrl);

function requireSession(getSession: () => AccountSession | null): AccountSession {
  let current: AccountSession | null;
  try { current = getSession(); } catch { throw new AccountSettingsError('auth'); }
  if (!current || !validText(current.userId) || !validText(current.accessToken)) {
    throw new AccountSettingsError('auth');
  }
  return {userId: current.userId, accessToken: current.accessToken};
}

function assertSameSession(getSession: () => AccountSession | null, expected: AccountSession, userOnly = false) {
  try {
    const current = requireSession(getSession);
    if (current.userId === expected.userId && (userOnly || current.accessToken === expected.accessToken)) return;
  } catch { /* Treat lost session as stale. */ }
  throw new AccountSettingsError('stale-session');
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  if (signal?.aborted) throw new AccountSettingsError('cancelled');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const stopped = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new AccountSettingsError('timeout')); }, timeoutMs);
    onAbort = () => { controller.abort(); reject(new AccountSettingsError('cancelled')); };
    signal?.addEventListener('abort', onAbort, {once: true});
  });
  try {
    return await Promise.race([
      stopped,
      fetcher(url, {...init, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal}),
    ]);
  } catch (error) {
    if (error instanceof AccountSettingsError) throw error;
    throw new AccountSettingsError('request-failed');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
  }
}

function parseSnapshot(data: unknown): WeightSnapshot {
  if (
    !isObject(data) ||
    !isObject(data.preferences) ||
    !validWeights(data.preferences.weights) ||
    !validWeights(data.defaultWeights) ||
    typeof data.customWeights !== 'boolean' ||
    !(data.preferenceVersion === null || typeof data.preferenceVersion === 'string')
  ) {
    throw new AccountSettingsError('invalid-response');
  }
  return {
    weights: {...data.preferences.weights},
    defaults: {...data.defaultWeights},
    defaultsRevision: parseRevision(data.defaultWeightsRevision),
    custom: data.customWeights,
    version: data.preferenceVersion,
  };
}

export function createMobileProfileClient(options: ClientOptions) {
  const fetcher = options.fetch ?? globalThis.fetch;
  const origin = options.origin ?? resolveMobileApiOrigin();
  const timeoutMs = options.timeoutMs ?? 10000;
  const profileUrl = `${origin}/api/account/profile`;
  const deleteUrl = `${origin}/api/account`;

  async function authedJson<T>(
    url: string,
    method: 'GET' | 'POST' | 'DELETE',
    parse: (data: unknown) => T,
    body?: string,
    signal?: AbortSignal,
    userOnly = false,
  ): Promise<T> {
    const initial = requireSession(options.getSession);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${initial.accessToken}`,
      'X-Confirmed-Account': initial.userId,
      ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
    };
    const response = await fetchWithTimeout(fetcher, url, {method, headers, ...(body === undefined ? {} : {body})}, timeoutMs, signal);
    assertSameSession(options.getSession, initial, userOnly);
    if (response.status === 401) throw new AccountSettingsError('auth');
    if (response.status === 412) throw new AccountSettingsError('stale-session');
    if (response.status === 409) throw new AccountSettingsError('taken');
    if (response.status === 400) throw new AccountSettingsError('invalid');
    if (response.status === 503) throw new AccountSettingsError('unavailable');
    if (!response.ok || redirected(response, url)) throw new AccountSettingsError('request-failed');
    let data: unknown;
    try { data = await response.json(); } catch { throw new AccountSettingsError('invalid-response'); }
    assertSameSession(options.getSession, initial, userOnly);
    return parse(data);
  }

  return {
    getProfile(signal?: AbortSignal): Promise<{username: string}> {
      return authedJson(profileUrl, 'GET', (data) => {
        if (!isObject(data) || typeof data.username !== 'string' || !data.username.trim()) {
          throw new AccountSettingsError('invalid-response');
        }
        return {username: data.username.trim()};
      }, undefined, signal);
    },
    saveProfile(username: string, signal?: AbortSignal): Promise<{username: string}> {
      const trimmed = username.trim();
      if (!trimmed) return Promise.reject(new AccountSettingsError('invalid'));
      return authedJson(profileUrl, 'POST', (data) => {
        if (!isObject(data) || typeof data.username !== 'string' || !data.username.trim()) {
          throw new AccountSettingsError('invalid-response');
        }
        return {username: data.username.trim()};
      }, JSON.stringify({username: trimmed}), signal);
    },
    deleteAccount(signal?: AbortSignal): Promise<boolean> {
      // Allow token auto-refresh for the same user while DELETE /api/account is in flight.
      return authedJson(deleteUrl, 'DELETE', (data) => {
        if (!isObject(data) || data.deleted !== true) throw new AccountSettingsError('request-failed');
        return true;
      }, undefined, signal, true);
    },
  };
}

export function createMobileWeightsClient(options: ClientOptions) {
  const fetcher = options.fetch ?? globalThis.fetch;
  const origin = options.origin ?? resolveMobileApiOrigin();
  const timeoutMs = options.timeoutMs ?? 10000;
  const meUrl = `${origin}/api/me`;
  const scoringUrl = `${origin}/api/scoring`;

  async function readOnce(expected: AccountSession, signal?: AbortSignal): Promise<Response> {
    const response = await fetchWithTimeout(fetcher, meUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${expected.accessToken}`,
        'X-Confirmed-Account': expected.userId,
      },
    }, timeoutMs, signal);
    assertSameSession(options.getSession, expected);
    return response;
  }

  async function getDefaultWeights(signal?: AbortSignal): Promise<DefaultWeightsEntry> {
    const response = await fetchWithTimeout(fetcher, scoringUrl, {method: 'GET'}, timeoutMs, signal);
    if (!response.ok || redirected(response, scoringUrl)) throw new AccountSettingsError('request-failed');
    let data: unknown;
    try { data = await response.json(); } catch { throw new AccountSettingsError('invalid-response'); }
    if (!isObject(data) || !validWeights(data.weights)) throw new AccountSettingsError('invalid-response');
    return {weights: {...data.weights}, revision: parseRevision(data.revision)};
  }

  async function readWeights(signal?: AbortSignal): Promise<WeightSnapshot> {
    const expected = requireSession(options.getSession);
    let response: Response;
    try {
      response = await readOnce(expected, signal);
    } catch (error) {
      if (error instanceof AccountSettingsError && (error.code === 'stale-session' || error.code === 'cancelled')) throw error;
      response = await readOnce(expected, signal);
    }
    if (temporary(response)) response = await readOnce(expected, signal);
    if (response.status === 401) throw new AccountSettingsError('auth');
    if (response.status === 412 || (response.ok && response.headers.get('X-Confirmed-Account') !== expected.userId)) {
      throw new AccountSettingsError('stale-session');
    }
    if (!response.ok || redirected(response, meUrl)) throw new AccountSettingsError('unavailable');
    let data: unknown;
    try { data = await response.json(); } catch { throw new AccountSettingsError('invalid-response'); }
    assertSameSession(options.getSession, expected);
    return parseSnapshot(data);
  }

  async function saveWeights(initial: WeightSnapshot, weights: ScoreWeights | null, signal?: AbortSignal): Promise<WeightsSaveResult> {
    if (weights !== null && !validWeights(weights)) return {kind: 'failed'};
    let expectedSession: AccountSession;
    try { expectedSession = requireSession(options.getSession); } catch { return {kind: 'auth'}; }
    const matches = (snapshot: WeightSnapshot) =>
      weights === null ? !snapshot.custom : snapshot.custom && equalWeights(snapshot.weights, weights);
    const unchanged = (snapshot: WeightSnapshot) =>
      snapshot.custom === initial.custom && equalWeights(snapshot.weights, initial.weights);
    let expectedVersion = initial.version;
    try {
      const current = await readWeights(signal);
      if (matches(current)) return {kind: 'saved', snapshot: current};
      if (current.version !== initial.version && !unchanged(current)) return {kind: 'conflict', snapshot: current};
      expectedVersion = current.version;
    } catch (error) {
      if (error instanceof AccountSettingsError && (error.code === 'auth' || error.code === 'stale-session')) return {kind: 'auth'};
      return {kind: 'failed'};
    }
    const post = () =>
      fetchWithTimeout(fetcher, meUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${expectedSession.accessToken}`,
          'X-Confirmed-Account': expectedSession.userId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({kind: 'scoring', command: {weights, expectedPreferenceVersion: expectedVersion}}),
      }, timeoutMs, signal);

    for (let attempt = 0; attempt < 2; attempt++) {
      let response: Response | null = null;
      try {
        assertSameSession(options.getSession, expectedSession);
        response = await post();
        assertSameSession(options.getSession, expectedSession);
      } catch (error) {
        if (error instanceof AccountSettingsError && (error.code === 'auth' || error.code === 'stale-session')) return {kind: 'auth'};
        // Reconcile uncertain network/timeout writes before deciding whether to retry.
      }
      if (response && (response.status === 401 || response.status === 412)) return {kind: 'auth'};
      if (response && !response.ok && response.status !== 409 && response.status < 500) return {kind: 'failed'};
      try {
        const snapshot = await readWeights(signal);
        if (matches(snapshot)) return {kind: 'saved', snapshot};
        if (!unchanged(snapshot)) return {kind: 'conflict', snapshot};
        if (snapshot.version !== expectedVersion || response?.status === 409) {
          if (attempt === 0 && response?.status === 409 && !response.headers.has('Retry-After')) {
            expectedVersion = snapshot.version;
            continue;
          }
          return {kind: 'conflict', snapshot};
        }
        if (response?.ok) return {kind: 'conflict', snapshot};
        if (response && !response.ok && !temporary(response)) return {kind: 'failed'};
      } catch (error) {
        if (error instanceof AccountSettingsError && (error.code === 'auth' || error.code === 'stale-session')) return {kind: 'auth'};
        return {kind: 'failed'};
      }
    }
    return {kind: 'failed'};
  }

  return {getDefaultWeights, readWeights, saveWeights};
}

export function createWeightsStore(options: {
  storage: StorageAdapter;
  getSession(): AccountSession | null;
  client: ReturnType<typeof createMobileWeightsClient>;
}) {
  let defaultEntry: DefaultWeightsEntry | null = null;
  let accountSnapshot: {userId: string; snapshot: WeightSnapshot} | null = null;
  let hydrated = false;
  let accountGeneration = 0;
  let writes = Promise.resolve();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  const persist = (action: () => Promise<void>) => {
    writes = writes.catch(() => {}).then(action).catch(() => {});
  };

  async function hydrate() {
    const version = accountGeneration;
    try {
      const [rawDefaults, rawAccount] = await Promise.all([
        options.storage.getItem(DEFAULT_WEIGHTS_KEY),
        options.storage.getItem(ACCOUNT_WEIGHTS_KEY),
      ]);
      if (rawDefaults) {
        const parsed = JSON.parse(rawDefaults);
        if (isObject(parsed) && validWeights(parsed.weights)) {
          defaultEntry = {weights: {...parsed.weights}, revision: parseRevision(parsed.revision)};
        } else if (validWeights(parsed)) {
          defaultEntry = {weights: {...parsed}, revision: null};
        }
      }
      if (version === accountGeneration && rawAccount) {
        const parsed = JSON.parse(rawAccount);
        if (
          isObject(parsed) &&
          validText(parsed.userId) &&
          isObject(parsed.snapshot) &&
          validWeights(parsed.snapshot.weights) &&
          validWeights(parsed.snapshot.defaults) &&
          typeof parsed.snapshot.custom === 'boolean' &&
          (parsed.snapshot.version === null || typeof parsed.snapshot.version === 'string')
        ) {
          const currentSession = options.getSession();
          // During cold-start async restore, retain cached weights under their userId until
          // reconcileSession confirms or clears the account; getSnapshot still gates access.
          if (!currentSession || parsed.userId === currentSession.userId) {
            accountSnapshot = {
              userId: parsed.userId,
              snapshot: {
                weights: {...parsed.snapshot.weights},
                defaults: {...parsed.snapshot.defaults},
                defaultsRevision: parseRevision(parsed.snapshot.defaultsRevision),
                custom: parsed.snapshot.custom,
                version: parsed.snapshot.version,
              },
            };
          } else {
            persist(() => options.storage.removeItem(ACCOUNT_WEIGHTS_KEY));
          }
        }
      }
    } catch { /* Corrupt local entries fall back to catalog defaults until refreshed. */ }
    hydrated = true;
    emit();
  }

  function storeDefaults(weights: ScoreWeights, revision: number | null) {
    if (defaultEntry && defaultEntry.revision !== null && revision !== null && revision < defaultEntry.revision) {
      return;
    }
    defaultEntry = {weights: {...weights}, revision};
    const serialized = JSON.stringify(defaultEntry);
    persist(() => options.storage.setItem(DEFAULT_WEIGHTS_KEY, serialized));
  }

  function storeAccount(userId: string, snapshot: WeightSnapshot) {
    accountSnapshot = {userId, snapshot};
    storeDefaults(snapshot.defaults, snapshot.defaultsRevision);
    const serialized = JSON.stringify({userId, snapshot});
    persist(() => options.storage.setItem(ACCOUNT_WEIGHTS_KEY, serialized));
    emit();
  }

  async function refresh() {
    const version = accountGeneration;
    const session = options.getSession();
    try {
      if (session) {
        const snapshot = await options.client.readWeights();
        if (version !== accountGeneration || options.getSession()?.userId !== session.userId) return;
        storeAccount(session.userId, snapshot);
      } else {
        const defaults = await options.client.getDefaultWeights();
        if (version !== accountGeneration || options.getSession() !== null) return;
        storeDefaults(defaults.weights, defaults.revision);
        emit();
      }
      await writes;
    } catch { /* Keep the last valid cached weights offline or during transient failures. */ }
  }

  function clearAccount() {
    accountGeneration++;
    accountSnapshot = null;
    persist(() => options.storage.removeItem(ACCOUNT_WEIGHTS_KEY));
    emit();
  }

  function reconcileSession(nextUserId: string | null) {
    if (!nextUserId || (accountSnapshot && accountSnapshot.userId !== nextUserId)) {
      clearAccount();
      return;
    }
    emit();
  }

  function getSnapshotForCurrentUser(): WeightSnapshot | null {
    const session = options.getSession();
    if (!session || !accountSnapshot || accountSnapshot.userId !== session.userId) return null;
    return accountSnapshot.snapshot;
  }

  function getEffectiveWeights(catalogWeights: ScoreWeights, catalogRevision = 0): ScoreWeights {
    const userSnapshot = getSnapshotForCurrentUser();
    if (userSnapshot?.custom) return userSnapshot.weights;
    let best: {weights: ScoreWeights; revision: number} = {weights: catalogWeights, revision: catalogRevision};
    if (defaultEntry) {
      const beats = defaultEntry.revision !== null ? defaultEntry.revision >= best.revision : best.revision <= 0;
      if (beats) {
        best = {weights: defaultEntry.weights, revision: defaultEntry.revision ?? best.revision};
      }
    }
    if (userSnapshot && !userSnapshot.custom) {
      if (userSnapshot.defaultsRevision !== null) {
        if (userSnapshot.defaultsRevision >= best.revision) {
          best = {weights: userSnapshot.defaults, revision: userSnapshot.defaultsRevision};
        }
      } else if (!defaultEntry || defaultEntry.revision === null || defaultEntry.revision <= catalogRevision) {
        best = {weights: userSnapshot.defaults, revision: best.revision};
      }
    }
    return best.weights;
  }

  return {
    hydrate,
    refresh,
    storeAccount,
    clearAccount,
    reconcileSession,
    getSnapshot: getSnapshotForCurrentUser,
    getEffectiveWeights,
    isHydrated: () => hydrated,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
