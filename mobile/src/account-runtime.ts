import type {Journal, ScoreWeights} from '@bank-and-bend/core/model';
import {createAccountFormSession, type AccountCallbacks} from './account-form.ts';
import {createAccountFavoritesClient, createMobileFavoriteController, type AccountSession, type Favorite, type FavoriteErrorCode, type MobileFavoriteController} from './account-favorites.ts';
import {PROFILE_CACHE_KEY, type createMobileProfileClient, type createMobileWeightsClient, type createWeightsStore, type StorageAdapter, type WeightSnapshot} from './account-settings-client.ts';
import {createFirstLaunchSession, type FirstLaunchStore} from './first-launch.ts';
import {createOnboardingPermissions, type OnboardingPermissionAdapter} from './onboarding-permissions.ts';

export const FAVORITE_IDS_CACHE_KEY = 'favorite-spot-ids-v1';

export type AccountChange = {session: AccountSession | null; operation?: AbortSignal};
export type AccountRuntimeOptions = {
  store: FirstLaunchStore;
  foregroundLocation: OnboardingPermissionAdapter;
  notifications: OnboardingPermissionAdapter;
  authentication: AccountCallbacks;
  getSession(): AccountSession | null;
  subscribeSession(listener: (change: AccountChange) => void): () => void;
  createFavoriteClient(getSession: () => AccountSession | null): ReturnType<typeof createAccountFavoritesClient>;
  onFirstLaunchError(error: unknown): void;
  onFavoriteError(code: FavoriteErrorCode): void;
  profileClient?: ReturnType<typeof createMobileProfileClient>;
  profileStore?: StorageAdapter;
  weightsClient?: ReturnType<typeof createMobileWeightsClient>;
  weightsStore?: ReturnType<typeof createWeightsStore>;
  signOut?: () => Promise<void>;
  clearLocalSession?: () => Promise<void>;
  onClearAccountState?: (keepUserId: string | null) => void;
};

// Keep the signal passed to the adapter as the identity of its active operation.
export function createAccountRuntime(options: AccountRuntimeOptions) {
  let disposed = false;
  let activeOperation: AbortSignal | undefined;
  let favoriteForm: object | undefined;
  let favorite: MobileFavoriteController | null = null;
  let observed = options.getSession();
  const same = (a: AccountSession | null, b: AccountSession | null) =>
    a === b || (!!a && !!b && a.userId === b.userId && a.accessToken === b.accessToken);
  let records: Journal = {};
  let loaded = false;
  let generation = 0;
  let cachedProfile: {userId: string; username: string} | null = null;
  let profileGeneration = 0;
  let profileWrites = Promise.resolve();
  let favoriteIdsWrites = Promise.resolve();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(listener => listener());
  const source = options.createFavoriteClient(options.getSession);
  let pending: {identity: AccountSession | null; promise: Promise<Favorite[]>} | undefined;
  const asRecord = (row: Favorite) => ({visited: false, rating: null, notes: '', lastVisited: '', favorite: row.favorite, revision: row.revision});

  const persistProfile = (action: () => Promise<void>) => {
    if (!options.profileStore) return;
    profileWrites = profileWrites.catch(() => {}).then(action).catch(() => {});
  };
  const persistFavoriteIds = (action: () => Promise<void>) => {
    if (!options.profileStore) return;
    favoriteIdsWrites = favoriteIdsWrites.catch(() => {}).then(action).catch(() => {});
  };
  const storeCachedProfile = (userId: string, username: string) => {
    cachedProfile = {userId, username};
    const serialized = JSON.stringify(cachedProfile);
    persistProfile(() => options.profileStore!.setItem(PROFILE_CACHE_KEY, serialized));
  };
  const storeCachedFavoriteIds = (userId: string, journal: Journal) => {
    const favoriteIds = Object.entries(journal)
      .filter(([, entry]) => entry.favorite)
      .map(([spotId]) => spotId)
      .sort();
    const serialized = JSON.stringify({userId, favoriteIds});
    persistFavoriteIds(() => options.profileStore!.setItem(FAVORITE_IDS_CACHE_KEY, serialized));
  };
  const clearCachedFavoriteIds = () => {
    persistFavoriteIds(() => options.profileStore!.removeItem(FAVORITE_IDS_CACHE_KEY));
  };
  const clearCachedProfile = () => {
    profileGeneration++;
    cachedProfile = null;
    persistProfile(() => options.profileStore!.removeItem(PROFILE_CACHE_KEY));
  };
  const reconcileProfileCache = (nextUserId: string | null) => {
    if (!nextUserId || (cachedProfile && cachedProfile.userId !== nextUserId)) clearCachedProfile();
  };
  if (options.profileStore) {
    const version = profileGeneration;
    void options.profileStore.getItem(PROFILE_CACHE_KEY).then((raw) => {
      if (disposed || version !== profileGeneration || !raw) return;
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (
          parsed &&
          typeof parsed === 'object' &&
          typeof (parsed as {userId?: unknown}).userId === 'string' &&
          typeof (parsed as {username?: unknown}).username === 'string' &&
          (parsed as {username: string}).username.trim().length > 0
        ) {
          const entry = {
            userId: (parsed as {userId: string}).userId,
            username: (parsed as {username: string}).username.trim(),
          };
          const currentUser = options.getSession()?.userId ?? null;
          if (!currentUser || entry.userId === currentUser) cachedProfile = entry;
          else persistProfile(() => options.profileStore!.removeItem(PROFILE_CACHE_KEY));
        }
      } catch { /* Ignore corrupt cached username; next online read replaces it. */ }
    }).catch(() => {});
  }

  const client = {
    getFavorites(): Promise<Favorite[]> {
      const identity = options.getSession();
      if (pending && same(pending.identity, identity)) return pending.promise;
      const version = generation;
      const before = records;
      const promise = (async () => {
        const rows = await source.getFavorites();
        if (disposed || version !== generation || !same(identity, options.getSession())) return rows;
        const next: Journal = {};
        for (const row of rows) {
          const current = records[row.spotId];
          next[row.spotId] = current && current.revision > row.revision ? current : asRecord(row);
        }
        // A write completed while the list request was in flight.
        for (const [spotId, current] of Object.entries(records)) {
          if (!next[spotId] && current !== before[spotId]) next[spotId] = current;
        }
        records = next;
        loaded = true;
        if (identity) storeCachedFavoriteIds(identity.userId, next);
        emit();
        return Object.entries(next).map(([spotId, record]) => ({spotId, favorite: record.favorite, revision: record.revision}));
      })();
      const entry = {identity, promise};
      pending = entry;
      void promise.finally(() => { if (pending === entry) pending = undefined; }).catch(() => {});
      return promise;
    },
    async saveFavorite(spotId: string, value: boolean, revision: number, signal?: AbortSignal) {
      const identity = options.getSession();
      const version = generation;
      const row = await source.saveFavorite(spotId, value, revision, signal);
      if (!disposed && version === generation && same(identity, options.getSession()) && (!records[spotId] || records[spotId].revision < row.revision)) {
        records = {...records, [spotId]: asRecord(row)};
        if (identity) storeCachedFavoriteIds(identity.userId, records);
        emit();
      }
      return row;
    },
  };
  const refreshFavorites = async () => {
    if (!options.getSession()) return;
    try { await client.getFavorites(); } catch { /* A later foreground refresh can try again. */ }
  };
  const requireProfileClient = () => {
    if (!options.profileClient) throw new Error('Profile client is not configured');
    return options.profileClient;
  };
  const requireWeightsClient = () => {
    if (!options.weightsClient) throw new Error('Weights client is not configured');
    return options.weightsClient;
  };
  const getProfile = async () => {
    const userId = options.getSession()?.userId;
    const result = await requireProfileClient().getProfile();
    if (!disposed && userId && options.getSession()?.userId === userId) storeCachedProfile(userId, result.username);
    return result;
  };
  const saveProfile = async (username: string) => {
    const userId = options.getSession()?.userId;
    const result = await requireProfileClient().saveProfile(username);
    if (!disposed && userId && options.getSession()?.userId === userId) storeCachedProfile(userId, result.username);
    return result;
  };
  const withOperation = async <T>(signal: AbortSignal, action: () => Promise<T>) => {
    activeOperation = signal;
    try { return await action(); }
    finally { if (activeOperation === signal) activeOperation = undefined; }
  };
  const accountSession = createAccountFormSession({
    email: (mode, email, password, signal) => withOperation(signal, () => options.authentication.email(mode, email, password, signal)),
    provider: (provider, mode, signal) => withOperation(signal, () => options.authentication.provider(provider, mode, signal)),
    recover: options.authentication.recover,
    onError: options.authentication.onError,
  });
  const requestPermissions = createOnboardingPermissions({foregroundLocation: options.foregroundLocation, notifications: options.notifications});
  const firstLaunchSession = createFirstLaunchSession(options.store, {
    signUp: accountSession.signUp, logIn: accountSession.logIn, requestPermissions,
  }, options.onFirstLaunchError);
  const presentFavorite = async (mode: 'login' | 'signup') => {
    const owner = {};
    favoriteForm = owner;
    try { return await accountSession.present(mode); }
    finally { if (favoriteForm === owner) favoriteForm = undefined; }
  };
  const unsubscribe = options.subscribeSession(change => {
    if (disposed || same(observed, change.session)) return;
    const previous = observed;
    observed = change.session;
    generation++;
    pending = undefined;
    if (previous?.userId !== change.session?.userId) {
      records = {};
      loaded = false;
      clearCachedFavoriteIds();
      reconcileProfileCache(change.session?.userId ?? null);
      options.weightsStore?.reconcileSession(change.session?.userId ?? null);
      options.onClearAccountState?.(change.session?.userId ?? null);
      emit();
      void options.weightsStore?.refresh();
      if (change.session && options.profileClient) void getProfile().catch(() => {});
    }
    if (favoriteForm && !previous && change.session && activeOperation && !activeOperation.aborted && change.operation === activeOperation) return;
    if (change.session) void refreshFavorites();
    favorite?.cancel();
    if (favoriteForm) accountSession.cancel();
    if (favorite) void favorite.refresh();
  });
  if (observed) {
    void refreshFavorites();
    if (options.profileClient) void getProfile().catch(() => {});
  }
  return {
    getFavorites: () => ({journal: records, available: loaded && !!options.getSession(), userId: options.getSession()?.userId ?? null}),
    subscribeFavorites(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refreshFavorites,
    getEffectiveWeights: (fallback: ScoreWeights, fallbackRevision = 0) => options.weightsStore?.getEffectiveWeights(fallback, fallbackRevision) ?? fallback,
    getWeightSnapshot: () => options.weightsStore?.getSnapshot() ?? null,
    subscribeWeights(listener: () => void) { return options.weightsStore?.subscribe(listener) ?? (() => {}); },
    refreshWeights: () => options.weightsStore?.refresh() ?? Promise.resolve(),
    async readWeights() {
      const userId = options.getSession()?.userId;
      const snapshot = await requireWeightsClient().readWeights();
      if (!disposed && userId && options.getSession()?.userId === userId) {
        options.weightsStore?.storeAccount(userId, snapshot);
      }
      return snapshot;
    },
    async saveWeights(initial: WeightSnapshot, weights: ScoreWeights | null) {
      const userId = options.getSession()?.userId;
      const result = await requireWeightsClient().saveWeights(initial, weights);
      if (!disposed && (result.kind === 'saved' || result.kind === 'conflict') && userId && options.getSession()?.userId === userId) {
        options.weightsStore?.storeAccount(userId, result.snapshot);
      }
      return result;
    },
    getCachedUsername: () => {
      const userId = options.getSession()?.userId;
      return userId && cachedProfile?.userId === userId ? cachedProfile.username : null;
    },
    getProfile,
    saveProfile,
    async signOut() {
      generation++;
      pending = undefined;
      records = {};
      loaded = false;
      clearCachedFavoriteIds();
      clearCachedProfile();
      options.weightsStore?.clearAccount();
      options.onClearAccountState?.(null);
      emit();
      await options.signOut?.();
    },
    async deleteAccount() {
      const userId = options.getSession()?.userId;
      await requireProfileClient().deleteAccount();
      if (options.getSession()?.userId === userId || !options.getSession()) {
        generation++;
        pending = undefined;
        records = {};
        loaded = false;
        clearCachedFavoriteIds();
        clearCachedProfile();
        options.weightsStore?.clearAccount();
        options.onClearAccountState?.(null);
        emit();
        await options.clearLocalSession?.();
      }
    },
    clearStaleGuestCaches() {
      if (options.getSession()) return;
      generation++;
      pending = undefined;
      records = {};
      loaded = false;
      clearCachedFavoriteIds();
      clearCachedProfile();
      options.weightsStore?.clearAccount();
      options.onClearAccountState?.(null);
      emit();
    },
    firstLaunchSession,
    accountSession,
    selectSpot(spotId: string | null) {
      if (disposed) return null;
      if (favorite?.spotId === spotId) return favorite;
      favorite?.cancel();
      if (favoriteForm) accountSession.cancel();
      favorite = spotId === null ? null : createMobileFavoriteController(spotId, {
        getSession: options.getSession,
        logIn: () => presentFavorite('login'),
        signUp: () => presentFavorite('signup'),
        onError: options.onFavoriteError,
        client,
      });
      return favorite;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      listeners.clear();
      unsubscribe();
      favorite?.cancel();
      favorite = null;
      accountSession.cancel();
      activeOperation = undefined;
    },
  };
}
