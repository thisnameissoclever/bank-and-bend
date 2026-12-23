import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, AppState, Linking} from 'react-native';
import * as Location from 'expo-location';
import {comparisonMinutes, destination, directMiles, type Origin} from '@bank-and-bend/core/travel';
import {
  applyRouteBatch,
  estimatesFor,
  loadRoutes,
  type SavedRoutes,
} from '@bank-and-bend/core/route-loader';
import type {Spot} from '@bank-and-bend/core/model';

export function useTravel(spots: Spot[], offline: boolean) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [saved, setSaved] = useState<SavedRoutes>({origin: '', routes: {}});
  const [active, setActive] = useState(AppState.currentState === 'active');
  const originKey = origin ? JSON.stringify(origin) : '';
  const routes = useMemo(() => estimatesFor(saved, originKey, spots), [saved, originKey, spots]);
  const priority = useRef<string[]>([]);
  const requestId = useRef(0);
  const locationRequest = useRef(false);
  const locate = useCallback(async (): Promise<Origin | null> => {
    const id = ++requestId.current;
    locationRequest.current = true;
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && id === requestId.current) {
        setOrigin(null);
        setSaved({origin: '', routes: {}});
      }
      if (!permission.granted && permission.canAskAgain)
        permission = await Location.requestForegroundPermissionsAsync();
      if (id !== requestId.current) return null;
      if (!permission.granted) {
        if (!permission.canAskAgain)
          Alert.alert('Location unavailable', 'Allow location access in Settings.', [
            {text: 'Cancel', style: 'cancel'},
            {
              text: 'Open Settings',
              onPress: () => {
                void Linking.openSettings().catch(() =>
                  Alert.alert(
                    'Settings unavailable',
                    'Open your device settings to allow location access.',
                  ),
                );
              },
            },
          ]);
        return null;
      }
      const fix = await Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced});
      if (id !== requestId.current) return null;
      const point = {lat: fix.coords.latitude, lng: fix.coords.longitude};
      setSaved({origin: JSON.stringify(point), routes: {}});
      setOrigin(point);
      return point;
    } catch {
      if (id === requestId.current)
        Alert.alert('Location unavailable', 'Your current location could not be found.');
      return null;
    } finally {
      if (id === requestId.current) locationRequest.current = false;
    }
  }, []);
  useEffect(() => {
    let alive = true;
    let foregroundEpoch = 0;
    const listener = AppState.addEventListener('change', (state) => {
      const epoch = ++foregroundEpoch;
      const foreground = state === 'active';
      setActive(false);
      if (!foreground) {
        if (state === 'background') {
          requestId.current++;
          locationRequest.current = false;
        }
        return;
      }
      if (locationRequest.current) {
        setActive(true);
        return;
      }
      void Location.getForegroundPermissionsAsync()
        .then((permission) => {
          if (!alive || epoch !== foregroundEpoch) return;
          if (!permission.granted) {
            requestId.current++;
            setOrigin(null);
            setSaved({origin: '', routes: {}});
          }
          setActive(true);
        })
        .catch(() => {
          if (alive && epoch === foregroundEpoch) {
            requestId.current++;
            setOrigin(null);
            setSaved({origin: '', routes: {}});
            setActive(true);
          }
        });
    });
    return () => {
      alive = false;
      requestId.current++;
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
          setSaved((previous) => applyRouteBatch(previous, originKey, batch, result));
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
