import {useEffect, useState} from 'react';
import {Alert} from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import {createAccountRuntime} from './account-runtime';
import {createAccountFavoritesClient} from './account-favorites';
import {createMobileProfileClient, createMobileWeightsClient, createWeightsStore} from './account-settings-client';
import {openDeviceCommentsCache} from './comments-cache';
import {createMobileCommentsClient} from './comments-client';
import {createNativeAuth} from './native-auth';
import {intersectNearbyFavoriteBaseline} from './nearby-notifications';
import {createMobileNotificationsClient} from './notifications-client';

export type MobileAccountRuntime = ReturnType<typeof createAccountRuntime> & {
  commentsClient: ReturnType<typeof createMobileCommentsClient>;
  commentsCache: ReturnType<typeof openDeviceCommentsCache>;
  notificationsClient: ReturnType<typeof createMobileNotificationsClient>;
};

// The effect owns each runtime and its subscriptions, including development remounts.
export function useMobileAccount(): MobileAccountRuntime | null {
  const [runtime, setRuntime] = useState<MobileAccountRuntime | null>(null);
  useEffect(() => {
    let accountRef: ReturnType<typeof createAccountRuntime> | null = null;
    const auth = createNativeAuth(
      (event) => {
        if (event === 'confirmation') Alert.alert('Check your email', "If you can sign up with that email address, you'll receive a confirmation link.");
        else if (event === 'credentials') Alert.alert("Couldn't sign in", 'Check your email and password and try again.');
        else if (event === 'signup') Alert.alert("Couldn't sign up", "We couldn't create your account.");
        else if (event === 'error') Alert.alert("Couldn't sign in", 'Please try again.');
      },
      () => {
        if (accountRef) accountRef.clearStaleGuestCaches();
        else queueMicrotask(() => { accountRef?.clearStaleGuestCaches(); });
      },
    );
    const weightsClient = createMobileWeightsClient({getSession: auth.getSession});
    const weightsStore = createWeightsStore({storage: Storage, getSession: auth.getSession, client: weightsClient});
    const profileClient = createMobileProfileClient({getSession: auth.getSession});
    const commentsCache = openDeviceCommentsCache({
      guardWrite: (viewerKey) => !viewerKey.startsWith('account:') || auth.getSession()?.userId === viewerKey.slice('account:'.length),
    });
    const commentsClient = createMobileCommentsClient({getSession: auth.getSession, guestStore: Storage});
    const notificationsClient = createMobileNotificationsClient({
      getSession: auth.getSession,
      store: Storage,
      onSettingsCached: (userId, settings) => {
        void intersectNearbyFavoriteBaseline(Storage, userId, settings);
      },
    });
    const account = createAccountRuntime({
      store: Storage,
      foregroundLocation: {
        read: Location.getForegroundPermissionsAsync,
        request: Location.requestForegroundPermissionsAsync,
      },
      notifications: {
        read: Notifications.getPermissionsAsync,
        request: Notifications.requestPermissionsAsync,
      },
      authentication: auth.authentication,
      getSession: auth.getSession,
      subscribeSession: auth.subscribeSession,
      createFavoriteClient: (getSession) => createAccountFavoritesClient({getSession}),
      onFirstLaunchError: () => {},
      onFavoriteError: () => Alert.alert('Favorites could not sync', 'Please retry.'),
      profileClient,
      profileStore: Storage,
      weightsClient,
      weightsStore,
      signOut: async () => {
        await notificationsClient.unbindCurrentAccount();
        await auth.signOut();
      },
      clearLocalSession: auth.clearLocalSession,
      onClearAccountState: (keepUserId) => {
        void commentsCache.clearAccountEntries(keepUserId);
        if (!keepUserId) void notificationsClient.clearAccountSettingsCache();
      },
    });
    accountRef = account;
    void weightsStore.hydrate().then(() => weightsStore.refresh());
    setRuntime({...account, commentsClient, commentsCache, notificationsClient});
    return () => { account.dispose(); auth.dispose(); };
  }, []);
  return runtime;
}
