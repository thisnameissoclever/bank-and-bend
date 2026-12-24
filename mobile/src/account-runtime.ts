import {createAccountFormSession, type AccountCallbacks} from './account-form.ts';
import {createAccountFavoritesClient, createMobileFavoriteController, type AccountSession, type FavoriteErrorCode, type MobileFavoriteController} from './account-favorites.ts';
import {createFirstLaunchSession, type FirstLaunchStore} from './first-launch.ts';
import {createOnboardingPermissions, type OnboardingPermissionAdapter} from './onboarding-permissions.ts';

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
    if (favoriteForm && !previous && change.session && activeOperation && !activeOperation.aborted && change.operation === activeOperation) return;
    favorite?.cancel();
    if (favoriteForm) accountSession.cancel();
    if (favorite) void favorite.refresh();
  });
  return {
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
        client: options.createFavoriteClient(options.getSession),
      });
      return favorite;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      favorite?.cancel();
      favorite = null;
      accountSession.cancel();
      activeOperation = undefined;
    },
  };
}
