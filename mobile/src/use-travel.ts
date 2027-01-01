import {startTransition, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, AppState, Linking} from 'react-native';
import * as Location from 'expo-location';
import Storage from 'expo-sqlite/kv-store';
import {comparisonMinutes, destination, directMiles, type Origin} from '@bank-and-bend/core/travel';
import {
  applyRouteBatch,
  estimatesFor,
  loadRoutes,
  type SavedRoutes,
} from '@bank-and-bend/core/route-loader';
import type {Spot} from '@bank-and-bend/core/model';
import {createLocationRequest} from './location-request';
import {
  clearLastForegroundPosition,
  LAST_KNOWN_MAX_AGE_MS,
  readForegroundPositionWithFallback,
  saveLastForegroundPosition,
} from './nearby-notifications';

export function useTravel(spots: Spot[], offline: boolean) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [saved, setSaved] = useState<SavedRoutes>({origin: '', routes: {}});
  const [active, setActive] = useState(AppState.currentState === 'active');
  const originKey = origin ? JSON.stringify(origin) : '';
  const routes = useMemo(() => estimatesFor(saved, originKey, spots), [saved, originKey, spots]);
  const priority = useRef<string[]>([]);
  const posAbortRef = useRef<AbortController | null>(null);
  const request = useRef<ReturnType<typeof createLocationRequest<Origin>> | null>(null);
  if (!request.current) request.current = createLocationRequest<Origin>({
    permission: () => Location.getForegroundPermissionsAsync(),
    ask: () => Location.requestForegroundPermissionsAsync(),
    chooseSettings: (choose) => Alert.alert('Location unavailable', 'Allow location access in Settings.', [
      {text: 'Cancel', style: 'cancel', onPress: () => choose(false)},
      {text: 'Open Settings', onPress: () => choose(true)},
    ], {cancelable: true, onDismiss: () => choose(false)}),
    subscribe: (change) => { const listener = AppState.addEventListener('change', change); return () => listener.remove(); },
    openSettings: () => Linking.openSettings(),
    position: () => {
      posAbortRef.current?.abort();
      const ac = new AbortController();
      posAbortRef.current = ac;
      return readForegroundPositionWithFallback({
        getCurrentPosition: () => Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced}),
        getLastKnownPosition: () => Location.getLastKnownPositionAsync({maxAge: LAST_KNOWN_MAX_AGE_MS}),
        signal: ac.signal,
      });
    },
    denied: () => {
      setOrigin(null);
      setSaved({origin: '', routes: {}});
      void clearLastForegroundPosition(Storage);
    },
    failed: (settings) => settings
      ? Alert.alert('Settings unavailable', 'Open your device settings to allow location access.')
      : Alert.alert('Location unavailable', 'Your current location could not be found.'),
    success: (point) => {
      setSaved({origin: JSON.stringify(point), routes: {}});
      setOrigin(point);
      void saveLastForegroundPosition(Storage, point);
    },
  });
  const mounted = useRef(false);
  const locate = useCallback(async () => {
    setActive(false);
    posAbortRef.current?.abort();
    const pending = request.current!.locate();
    const generation = request.current!.generation();
    try { return await pending; }
    finally {
      if (mounted.current && AppState.currentState === 'active' && request.current?.generation() === generation)
        setActive(true);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    mounted.current = true;
    let foregroundEpoch = 0;
    const mountAbort = new AbortController();
    const mountGen = request.current!.generation();
    void Location.getForegroundPermissionsAsync()
      .then(async (perm) => {
        if (!alive) return;
        if (!perm.granted) {
          await clearLastForegroundPosition(Storage);
          return;
        }
        if (AppState.currentState !== 'active' || request.current?.generation() !== mountGen) return;
        try {
          const point = await readForegroundPositionWithFallback({
            // Opening the app must stay silent, so Android's location-accuracy dialog is left to an explicit request.
            getCurrentPosition: () => Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false}),
            getLastKnownPosition: () => Location.getLastKnownPositionAsync({maxAge: LAST_KNOWN_MAX_AGE_MS}),
            signal: mountAbort.signal,
          });
          if (!alive || AppState.currentState !== 'active' || request.current?.generation() !== mountGen) return;
          setSaved({origin: JSON.stringify(point), routes: {}});
          setOrigin(point);
          await saveLastForegroundPosition(Storage, point);
        } catch {
          // Wait for the next explicit location request if a passive initial fix fails.
        }
      })
      .catch(() => {});
    const listener = AppState.addEventListener('change', (state) => {
      const epoch = ++foregroundEpoch;
      const foreground = state === 'active';
      setActive(false);
      if (!foreground) {
        if (state === 'background') {
          posAbortRef.current?.abort();
          request.current?.background();
        }
        return;
      }
      if (request.current?.isPending()) {
        return;
      }
      void request.current!.readForeground()
        .then((permission) => {
          if (!alive || epoch !== foregroundEpoch) return;
          if (permission === 'stale') return;
          if (permission === 'denied') {
            request.current?.cancel();
            setOrigin(null);
            setSaved({origin: '', routes: {}});
            void clearLastForegroundPosition(Storage);
          }
          setActive(true);
        });
    });
    return () => {
      alive = false;
      mounted.current = false;
      mountAbort.abort();
      posAbortRef.current?.abort();
      request.current?.cancel();
      listener.remove();
    };
  }, []);
  useEffect(() => {
    if (!origin || offline || !active) return;
    const controller = new AbortController();
    void loadRoutes(
      origin,
      spots,
      controller.signal,
      (batch, result) => {
        if (!controller.signal.aborted)
          startTransition(() => setSaved((previous) => applyRouteBatch(previous, originKey, batch, result)));
      },
      () => priority.current,
    ).catch(() => {
      if (!controller.signal.aborted) console.warn('Road estimates unavailable.');
    });
    return () => controller.abort();
  }, [origin, originKey, spots, offline, active]);
  const comparison = useCallback(
    (spot: Spot) => comparisonMinutes(spot, origin, routes),
    [origin, routes],
  );
  const description = useCallback(
    (spot: Spot) => {
      if (!origin) return 'Drive time unavailable';
      const route = routes[spot.id];
      if (route?.minutes != null && route.miles != null)
        return `${route.minutes} min · ${route.miles.toFixed(1)} mi${route.approximate ? ' · area est.' : ''}`;
      return `${directMiles(origin, destination(spot)).toFixed(1)} mi direct`;
    },
    [origin, routes],
  );
  return {origin, locate, comparison, description, priority};
}
