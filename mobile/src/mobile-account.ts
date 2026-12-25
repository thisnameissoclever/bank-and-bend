import {useEffect, useState} from 'react';
import {Alert} from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import {createAccountRuntime} from './account-runtime';
import {createAccountFavoritesClient} from './account-favorites';
import {createNativeAuth} from './native-auth';

export type MobileAccountRuntime = ReturnType<typeof createAccountRuntime>;

// The effect owns each runtime and its subscriptions, including development remounts.
export function useMobileAccount(): MobileAccountRuntime | null {
  const [runtime, setRuntime] = useState<MobileAccountRuntime | null>(null);
  useEffect(() => {
    const auth = createNativeAuth((event) => {
      if (event === 'confirmation') Alert.alert('Check your email', "If you can sign up with that email address, you'll receive a confirmation link.");
      else if (event === 'credentials') Alert.alert("Couldn't sign in", 'Check your email and password and try again.');
      else if (event === 'signup') Alert.alert("Couldn't sign up", "We couldn't create your account.");
      else if (event === 'error') Alert.alert("Couldn't sign in", 'Please try again.');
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
    });
    setRuntime(account);
    return () => { account.dispose(); auth.dispose(); };
  }, []);
  return runtime;
}
