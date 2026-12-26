import type {AccountSession} from './account-favorites.ts';
import type {StorageAdapter} from './account-settings-client.ts';
import {resolveMobileApiOrigin} from './api-origin.ts';

export type FavoriteNotificationSettings = {
  enabled: boolean;
  stocked: boolean;
  prospects: boolean;
  reopened: boolean;
  advisory: boolean;
  prospectsThreshold: number;
};

export const DEFAULT_FAVORITE_NOTIFICATION_SETTINGS: FavoriteNotificationSettings = {
  enabled: true,
  stocked: true,
  prospects: true,
  reopened: true,
  advisory: true,
  prospectsThreshold: 8,
};

export const PUSH_TOKEN_STORAGE_KEY = 'expo-push-token-v1';
const SETTINGS_CACHE_PREFIX = 'favorite-notification-settings-v1:';
const SETTINGS_INDEX_KEY = 'favorite-notification-settings-users-v1';

export class NotificationsClientError extends Error {
  readonly code: 'auth' | 'stale-session' | 'request-failed' | 'timeout' | 'invalid-response';
  constructor(
    code: 'auth' | 'stale-session' | 'request-failed' | 'timeout' | 'invalid-response',
    message: string,
  ) {
    super(message);
    this.name = 'NotificationsClientError';
    this.code = code;
  }
}

export type NotificationPermissionState = {granted: boolean; canAskAgain: boolean};
export type NotificationPermissionResult = 'granted' | 'denied' | 'settings';

export async function ensureNotificationPermission(deps: {
  getPermission: () => Promise<NotificationPermissionState>;
  requestPermission: () => Promise<NotificationPermissionState>;
  promptOpenSettings: () => void;
}): Promise<NotificationPermissionResult> {
  let perm = await deps.getPermission();
  if (!perm.granted && perm.canAskAgain) {
    perm = await deps.requestPermission();
  }
  if (perm.granted) return 'granted';
  if (!perm.canAskAgain) {
    deps.promptOpenSettings();
    return 'settings';
  }
  return 'denied';
}

export function parseFavoriteNotificationSettings(input: unknown): FavoriteNotificationSettings | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (
    typeof raw.enabled !== 'boolean' ||
    typeof raw.stocked !== 'boolean' ||
    typeof raw.prospects !== 'boolean' ||
    typeof raw.reopened !== 'boolean' ||
    typeof raw.advisory !== 'boolean' ||
    typeof raw.prospectsThreshold !== 'number' ||
    !Number.isInteger(raw.prospectsThreshold) ||
    raw.prospectsThreshold < 1 ||
    raw.prospectsThreshold > 10
  ) {
    return null;
  }
  return {
    enabled: raw.enabled,
    stocked: raw.stocked,
    prospects: raw.prospects,
    reopened: raw.reopened,
    advisory: raw.advisory,
    prospectsThreshold: raw.prospectsThreshold,
  };
}

export function favoriteNotificationSettingsEqual(
  a: FavoriteNotificationSettings,
  b: FavoriteNotificationSettings,
): boolean {
  return (
    a.enabled === b.enabled &&
    a.stocked === b.stocked &&
    a.prospects === b.prospects &&
    a.reopened === b.reopened &&
    a.advisory === b.advisory &&
    a.prospectsThreshold === b.prospectsThreshold
  );
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, {...init, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal});
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new NotificationsClientError('timeout', 'The request timed out.');
    }
    throw new NotificationsClientError('request-failed', 'Could not reach the server.');
  } finally {
    clearTimeout(timer);
  }
}

export type MobileNotificationsClientOptions = {
  getSession(): AccountSession | null;
  store: StorageAdapter;
  fetch?: typeof fetch;
  origin?: string;
  timeoutMs?: number;
  onSettingsCached?: (userId: string, settings: FavoriteNotificationSettings) => void;
};

export function createMobileNotificationsClient(options: MobileNotificationsClientOptions) {
  const origin = options.origin ?? resolveMobileApiOrigin();
  const fetcher = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 10000;
  let lastRegisteredToken: string | null = null;
  const cachedSettings = new Map<string, FavoriteNotificationSettings>();
  let cacheQueue: Promise<unknown> = Promise.resolve();
  let pushQueue: Promise<unknown> = Promise.resolve();

  const serializeCache = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = cacheQueue.then(run, run);
    cacheQueue = next.then(() => undefined, () => undefined);
    return next;
  };

  const serializePush = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = pushQueue.then(run, run);
    pushQueue = next.then(() => undefined, () => undefined);
    return next;
  };

  const cacheKeyFor = (userId: string) => `${SETTINGS_CACHE_PREFIX}${userId}`;

  const snapshotSession = (): AccountSession | null => {
    try {
      const current = options.getSession();
      if (!current?.userId || !current?.accessToken) return null;
      return {userId: current.userId, accessToken: current.accessToken};
    } catch {
      return null;
    }
  };

  const assertUnchanged = (expected: AccountSession) => {
    const now = snapshotSession();
    if (!now || now.userId !== expected.userId || now.accessToken !== expected.accessToken) {
      throw new NotificationsClientError('stale-session', 'Your account changed. Please try again.');
    }
  };

  async function readIndexedUsers(): Promise<string[]> {
    try {
      const raw = await options.store.getItem(SETTINGS_INDEX_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
    } catch {
      return [];
    }
  }

  async function writeIndexedUsers(users: string[]): Promise<void> {
    const unique = [...new Set(users)];
    if (unique.length === 0) {
      await options.store.removeItem(SETTINGS_INDEX_KEY).catch(() => {});
      return;
    }
    await options.store.setItem(SETTINGS_INDEX_KEY, JSON.stringify(unique)).catch(() => {});
  }

  async function readCachedSettings(userId: string): Promise<FavoriteNotificationSettings | null> {
    const mem = cachedSettings.get(userId);
    if (mem) return mem;
    try {
      const raw = await options.store.getItem(cacheKeyFor(userId));
      if (!raw) return null;
      const parsed = parseFavoriteNotificationSettings(JSON.parse(raw));
      if (parsed) cachedSettings.set(userId, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  async function writeCachedSettings(userId: string, settings: FavoriteNotificationSettings): Promise<void> {
    await serializeCache(async () => {
      if (snapshotSession()?.userId !== userId) return;
      cachedSettings.set(userId, settings);
      try {
        await options.store.setItem(cacheKeyFor(userId), JSON.stringify(settings));
      } catch {
        // Keep the in-memory copy if local storage is unavailable.
      }
      const indexed = await readIndexedUsers();
      await writeIndexedUsers([...indexed, userId]);
      options.onSettingsCached?.(userId, settings);
    });
  }

  async function clearAccountSettingsCache(keepUserId?: string | null): Promise<void> {
    await serializeCache(async () => {
      const indexed = await readIndexedUsers();
      const users = new Set<string>([...cachedSettings.keys(), ...indexed]);
      let keepPresent = false;
      for (const id of users) {
        if (keepUserId && id === keepUserId) {
          keepPresent = true;
          continue;
        }
        cachedSettings.delete(id);
        await options.store.removeItem(cacheKeyFor(id)).catch(() => {});
      }
      await writeIndexedUsers(keepUserId && keepPresent ? [keepUserId] : []);
    });
  }

  async function getSettings(): Promise<FavoriteNotificationSettings> {
    const session = snapshotSession();
    if (!session) throw new NotificationsClientError('auth', 'Sign in to manage favorite notifications.');
    const response = await fetchWithTimeout(
      fetcher,
      `${origin}/api/notifications/settings`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'X-Confirmed-Account': session.userId,
        },
      },
      timeoutMs,
    );
    assertUnchanged(session);
    if (response.status === 401) throw new NotificationsClientError('auth', 'Sign in again to continue.');
    if (response.status === 412) throw new NotificationsClientError('stale-session', 'Your account changed. Please reload.');
    if (!response.ok || response.redirected) {
      throw new NotificationsClientError('request-failed', 'Could not load notification settings.');
    }
    const confirmed = response.headers.get('X-Confirmed-Account');
    if (confirmed !== session.userId) {
      throw new NotificationsClientError('stale-session', 'Your account changed. Please reload.');
    }
    const payload = (await response.json()) as {settings?: unknown};
    const parsed = parseFavoriteNotificationSettings(payload?.settings);
    if (!parsed) throw new NotificationsClientError('invalid-response', 'Could not read notification settings.');
    assertUnchanged(session);
    await writeCachedSettings(session.userId, parsed);
    return parsed;
  }

  async function saveSettings(next: FavoriteNotificationSettings): Promise<FavoriteNotificationSettings> {
    const session = snapshotSession();
    if (!session) throw new NotificationsClientError('auth', 'Sign in to save favorite notifications.');
    const response = await fetchWithTimeout(
      fetcher,
      `${origin}/api/notifications/settings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
          'X-Confirmed-Account': session.userId,
        },
        body: JSON.stringify(next),
      },
      timeoutMs,
    );
    assertUnchanged(session);
    if (response.status === 401) throw new NotificationsClientError('auth', 'Sign in again to continue.');
    if (response.status === 412) throw new NotificationsClientError('stale-session', 'Your account changed. Please reload.');
    if (!response.ok || response.redirected) {
      throw new NotificationsClientError('request-failed', 'Could not save notification settings.');
    }
    const payload = (await response.json()) as {settings?: unknown};
    const parsed = parseFavoriteNotificationSettings(payload?.settings);
    if (!parsed) throw new NotificationsClientError('invalid-response', 'Could not save notification settings.');
    assertUnchanged(session);
    await writeCachedSettings(session.userId, parsed);
    return parsed;
  }

  async function postPushTokenOnce(trimmed: string, session: AccountSession | null): Promise<void> {
    const headers: Record<string, string> = {'Content-Type': 'application/json'};
    if (session) {
      headers.Authorization = `Bearer ${session.accessToken}`;
      headers['X-Confirmed-Account'] = session.userId;
    }
    const response = await fetchWithTimeout(
      fetcher,
      `${origin}/api/notifications/subscriptions`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({channel: 'expo', token: trimmed}),
      },
      timeoutMs,
    );
    if (!response.ok) {
      throw new NotificationsClientError('request-failed', 'Could not register this device for notifications.');
    }
  }

  function registerPushToken(token: string): Promise<void> {
    const trimmed = token.trim();
    if (!trimmed) return Promise.resolve();
    return serializePush(async () => {
      lastRegisteredToken = trimmed;
      await options.store.setItem(PUSH_TOKEN_STORAGE_KEY, trimmed).catch(() => {});
      const initial = snapshotSession();
      await postPushTokenOnce(trimmed, initial);
      // Re-sync once if authentication completed or switched while registration was in flight.
      const latest = snapshotSession();
      if (latest?.userId !== initial?.userId || latest?.accessToken !== initial?.accessToken) {
        await postPushTokenOnce(trimmed, latest);
      }
    });
  }

  function unbindCurrentAccount(): Promise<void> {
    return serializePush(async () => {
      const session = snapshotSession();
      if (!session) return;
      const token = lastRegisteredToken ?? (await options.store.getItem(PUSH_TOKEN_STORAGE_KEY).catch(() => null));
      if (!token) return;
      try {
        await fetchWithTimeout(
          fetcher,
          `${origin}/api/notifications/subscriptions`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.accessToken}`,
              'X-Confirmed-Account': session.userId,
            },
            body: JSON.stringify({channel: 'expo', token, unbindAccount: true}),
          },
          5000,
        );
      } catch {
        // Sign-out proceeds even when offline; the next sign-in or token refresh reconciles ownership.
      }
    });
  }

  return {
    readCachedSettings,
    clearAccountSettingsCache,
    getSettings,
    saveSettings,
    registerPushToken,
    unbindCurrentAccount,
    getLastRegisteredToken: () => lastRegisteredToken,
  };
}

export type MobileNotificationsClient = ReturnType<typeof createMobileNotificationsClient>;
