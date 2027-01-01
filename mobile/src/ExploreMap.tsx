import React, {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AppState, PanResponder, Platform, Pressable, Text, View} from 'react-native';
import * as Location from 'expo-location';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import MapView, {Marker, PROVIDER_GOOGLE} from 'react-native-maps';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import type {ScoreWeights, Spot} from '@bank-and-bend/core/model';
import {
  mapGesture,
  type MapGesture,
  type MarkerAppearance,
  mapLayers,
  markerGeometry,
  pointInViewport,
  project,
  projectMarkers,
  regionForResults,
  INITIAL_REGION,
  zoomRegion,
  shouldSaveMapRegion,
  searchViewportKey,
  type Region,
} from './map-layout';
import {MapPin, preparePinData, type PreparedPinData} from './MapPin';
import {m} from './map-styles';
import {LocationDot} from './LocationDot';
import {createLocationDotWatch, type DotPosition} from './location-dot';

const KEY = 'explore-map-region';
function validRegion(value: unknown): value is Region {
  if (!value || typeof value !== 'object') return false;
  const r = value as Region;
  return (
    [r.latitude, r.longitude, r.latitudeDelta, r.longitudeDelta].every(Number.isFinite) &&
    Math.abs(r.latitude) <= 85 &&
    Math.abs(r.longitude) <= 180 &&
    r.latitudeDelta >= 0.0001 &&
    r.latitudeDelta <= 30 &&
    r.longitudeDelta >= 0.0001 &&
    r.longitudeDelta <= 60
  );
}

const NativeSpotMarker = memo(function NativeSpotMarker({
  spot,
  appearance,
  weights,
  stocking,
  pinData,
  onSelect,
}: {
  spot: Spot;
  appearance: MarkerAppearance;
  weights: ScoreWeights;
  stocking?: {options: StockingOptions; day: string};
  pinData: PreparedPinData;
  onSelect: (spot: Spot) => void;
}) {
  const markerRef = useRef<React.ComponentRef<typeof Marker>>(null);
  const visualKey = `${appearance}|${pinData.scoreText}|${pinData.bg}|${pinData.flag ?? ''}|${pinData.assumed ? 1 : 0}|${pinData.label}`;
  const [tracksViewChanges, setTracksViewChanges] = useState(true);
  useEffect(() => {
    setTracksViewChanges(true);
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      markerRef.current?.redraw();
      innerFrame = requestAnimationFrame(() => {
        setTracksViewChanges(false);
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, [visualKey]);
  const coordinate = useMemo(() => ({latitude: spot.lat, longitude: spot.lng}), [spot.lat, spot.lng]);
  const geometry = markerGeometry(appearance, Boolean(stocking));
  const anchor = useMemo(() => ({x: 0.5, y: geometry.anchorY / geometry.height}), [geometry.anchorY, geometry.height]);
  const handlePress = useCallback(() => onSelect(spot), [onSelect, spot]);
  return (
    <Marker
      ref={markerRef}
      coordinate={coordinate}
      anchor={anchor}
      tracksViewChanges={tracksViewChanges}
      accessible
      accessibilityRole="button"
      accessibilityLabel={pinData.label}
      onPress={handlePress}
    >
      <MapPin spot={spot} appearance={appearance} weights={weights} stocking={stocking} pinData={pinData} />
    </Marker>
  );
});

export const ExploreMap = memo(function ExploreMap({
  spots,
  weights,
  onSpot,
  offline,
  stocking,
  day,
  onLocation,
  searchQuery = '',
  locationRoute,
  satellite,
  visible,
  locationRevision,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  offline: boolean;
  stocking?: {options: StockingOptions; day: string};
  day?: string;
  onLocation: () => Promise<{lat: number; lng: number} | null>;
  searchQuery?: string;
  locationRoute: string;
  satellite: boolean;
  visible: boolean;
  locationRevision: number;
}) {
  const configured = Boolean(
    Platform.OS === 'ios'
      ? Constants.expoConfig?.extra?.iosMapsConfigured
      : Constants.expoConfig?.extra?.androidMapsConfigured,
  );
  const [region, setRegion] = useState<Region>(INITIAL_REGION),
    [size, setSize] = useState({width: 0, height: 0}),
    [nativeLoaded, setNativeLoaded] = useState(false);
  const [position, setPosition] = useState<DotPosition | null>(null);
  const [locationAllowed, setLocationAllowed] = useState(false);
  const layers = mapLayers(configured, offline, nativeLoaded);
  useEffect(() => {
    const watcher = createLocationDotWatch({
      permission: async () => (await Location.getForegroundPermissionsAsync()).granted,
      watch: (onPosition, onError) => Location.watchPositionAsync(
        // GPS remains available when the native map closes and the device is offline.
        {accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 5000, mayShowUserSettingsDialog: false},
        fix => onPosition({lat: fix.coords.latitude, lng: fix.coords.longitude}, fix.timestamp),
        onError,
      ),
      publish: setPosition,
      publishPermission: setLocationAllowed,
      now: Date.now,
    });
    const refresh = (state: string | null | undefined) => {
      if (visible && state === 'active') void watcher.start(layers.native);
      else watcher.stop();
    };
    refresh(AppState.currentState);
    const listener = AppState.addEventListener('change', refresh);
    return () => { listener.remove(); watcher.stop(); };
  }, [visible, locationRevision, layers.native]);
  const locationEpoch = useRef(0);
  const route = useRef(locationRoute);
  if (route.current !== locationRoute) { route.current = locationRoute; locationEpoch.current++; }
  useEffect(() => () => { locationEpoch.current++; }, []);
  const nativeActive = useRef(layers.native);
  nativeActive.current = layers.native;
  const offlineRef = useRef(offline);
  offlineRef.current = offline;
  const handoff = useRef<Region | null>(null);
  const map = useRef<MapView>(null),
    current = useRef(region),
    gesture = useRef<MapGesture | null>(null),
    canvas = useRef<React.ComponentRef<typeof View>>(null),
    canvasOrigin = useRef<{x: number; y: number} | null>(null),
    touched = useRef(false),
    restored = useRef(false),
    dragging = useRef(false),
    privateRegion = useRef(false),
    pendingRegion = useRef<Region | null>(null),
    gestureRaf = useRef(0);
  const update = (r: Region, save = false) => {
    current.current = r;
    setRegion(r);
    if (shouldSaveMapRegion(save, privateRegion.current))
      void Storage.setItem(KEY, JSON.stringify(r)).catch(() =>
        console.warn('Could not save map position'),
      );
  };
  useEffect(() => () => {
    if (gestureRaf.current) cancelAnimationFrame(gestureRaf.current);
  }, []);
  useEffect(() => {
    let alive = true;
    Storage.getItem(KEY)
      .then((value) => {
        if (!alive || touched.current || !value) return;
        try {
          const saved: unknown = JSON.parse(value);
          if (validRegion(saved)) {
            update(saved);
            if (nativeActive.current) {
              handoff.current = null;
              map.current?.animateToRegion(saved, 0);
            }
          }
        } catch {
          console.warn('Could not read saved map position');
        }
      })
      .catch(() => console.warn('Could not load map position'))
      .finally(() => {
        restored.current = true;
      });
    return () => {
      alive = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!nativeLoaded) return;
    handoff.current = current.current;
    map.current?.animateToRegion(current.current, 0);
  }, [nativeLoaded]);
  const flushGesture = (save = false) => {
    if (gestureRaf.current) {
      cancelAnimationFrame(gestureRaf.current);
      gestureRaf.current = 0;
    }
    const next = pendingRegion.current;
    pendingRegion.current = null;
    update(next ?? current.current, save);
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (e, g) => e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) + Math.abs(g.dy) > 5,
      onPanResponderGrant: (e) => {
        locationEpoch.current++;
        touched.current = true;
        gesture.current = null;
        applyTouches(e.nativeEvent.touches);
      },
      onPanResponderStart: (e) => applyTouches(e.nativeEvent.touches),
      onPanResponderMove: (e) => applyTouches(e.nativeEvent.touches),
      onPanResponderEnd: (e) => applyTouches(e.nativeEvent.touches),
      onPanResponderRelease: () => { gesture.current = null; flushGesture(true); },
      onPanResponderTerminate: () => { gesture.current = null; flushGesture(true); },
    }),
  ).current;
  function applyTouches(touches: readonly {identifier: number; pageX: number; pageY: number}[]) {
    const origin = canvasOrigin.current;
    if (!origin) return;
    const next = mapGesture(gesture.current, current.current, touches.map(t => ({id: t.identifier, x: t.pageX - origin.x, y: t.pageY - origin.y})), sizeRef.current.width, sizeRef.current.height);
    gesture.current = next;
    if (!next) return;
    current.current = next.region;
    pendingRegion.current = next.region;
    if (!gestureRaf.current) {
      gestureRaf.current = requestAnimationFrame(() => {
        gestureRaf.current = 0;
        const r = pendingRegion.current;
        pendingRegion.current = null;
        if (r) setRegion(r);
      });
    }
  }
  const sizeRef = useRef(size);
  sizeRef.current = size;
  function move(r: Region, save = false) {
    locationEpoch.current++;
    touched.current = true;
    update(r, save);
    if (nativeActive.current) {
      handoff.current = null;
      map.current?.animateToRegion(r, 250);
    }
  }
  async function locate() {
    const epoch = ++locationEpoch.current;
    const fix = await onLocation();
    if (fix && epoch === locationEpoch.current) {
      privateRegion.current = true;
      move({...current.current, latitude: fix.lat, longitude: fix.lng});
    }
  }
  const searchKey = searchViewportKey(
    searchQuery,
    spots.map((spot) => spot.id),
  );
  useEffect(() => {
    if (!searchQuery.trim() || spots.length === 0 || spots.length > 10) return;
    privateRegion.current = false;
    move(regionForResults(spots));
  }, [searchKey]);

  const pinDataList = useMemo(
    () => spots.map((spot) => preparePinData(spot, weights, stocking, day)),
    [spots, weights, stocking, day],
  );
  const lastLayoutRef = useRef<{positions: {x: number; y: number}[]; appearances: MarkerAppearance[]}>({positions: [], appearances: []});
  const isStocking = Boolean(stocking);
  const projectedLayout = useMemo(() => {
    if (!visible && size.width > 0 && lastLayoutRef.current.appearances.length === spots.length) {
      return lastLayoutRef.current;
    }
    const next = projectMarkers(spots, region, size.width, size.height, isStocking);
    lastLayoutRef.current = next;
    return next;
  }, [spots, region, size.width, size.height, isStocking, visible]);
  const {positions, appearances} = projectedLayout;
  const pressHandlers = useMemo(() => spots.map((spot) => () => onSpot(spot)), [spots, onSpot]);

  return (
    <View style={m.surface} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {layers.mountNative && (
        <View style={{position: 'absolute', top: 0, right: 0, bottom: 0, left: 0}}
          pointerEvents={layers.native ? 'auto' : 'none'}
          accessibilityElementsHidden={!layers.native}
          importantForAccessibility={layers.native ? 'auto' : 'no-hide-descendants'}>
        <MapView
          ref={map}
          style={{flex: 1}}
          provider={PROVIDER_GOOGLE}
          initialRegion={current.current}
          mapType={satellite ? 'satellite' : 'standard'}
          showsUserLocation={layers.native && visible && locationAllowed}
          showsMyLocationButton={false}
          onTouchStart={() => { locationEpoch.current++; }}
          onMapLoaded={() => {
            if (offlineRef.current || nativeActive.current) return;
            setNativeLoaded(true);
          }}
          onPanDrag={() => {
            if (!nativeActive.current) return;
            locationEpoch.current++;
            handoff.current = null;
            touched.current = true;
            dragging.current = true;
          }}
          onRegionChangeComplete={(r, details) => {
            if (!nativeActive.current) return;
            if (handoff.current && !details?.isGesture && !dragging.current) {
              const target = handoff.current;
              if (Math.abs(r.latitude - target.latitude) > target.latitudeDelta * 0.01 ||
                  Math.abs(r.longitude - target.longitude) > target.longitudeDelta * 0.01) return;
            }
            handoff.current = null;
            const save = Boolean(restored.current && (details?.isGesture || dragging.current));
            dragging.current = false;
            update(r, save);
          }}
        >
          {layers.native && spots.map((spot, index) => (
            <NativeSpotMarker
              key={spot.id}
              spot={spot}
              appearance={appearances[index]}
              weights={weights}
              stocking={stocking}
              pinData={pinDataList[index]}
              onSelect={onSpot}
            />
          ))}
        </MapView>
        </View>
      )}
      {layers.local && (
        <View ref={canvas} onLayout={() => canvas.current?.measureInWindow((x, y) => { canvasOrigin.current = {x, y}; })} style={{flex: 1, backgroundColor: '#091713'}} {...pan.panHandlers}>
          {spots.map((spot, index) => {
            const p = positions[index];
            if (!p || !pointInViewport(p, size.width, size.height)) return null;
            const appearance = appearances[index];
            const geometry = markerGeometry(appearance, isStocking);
            const padding = appearance === 'dot' ? 10 : 0;
            return (
              <View key={spot.id} pointerEvents="box-none" style={{position: 'absolute', left: p.x - geometry.width / 2 - padding, top: p.y - geometry.anchorY - padding, padding}}>
                <MapPin spot={spot} appearance={appearance} weights={weights} stocking={stocking} pinData={pinDataList[index]} onPress={pressHandlers[index]} />
              </View>
            );
          })}
          {position && (() => {
            const p = project(position, region, size.width, size.height);
            return pointInViewport(p, size.width, size.height) ?
              <View pointerEvents="none" style={{position: 'absolute', left: p.x - 18, top: p.y - 18}}><LocationDot /></View> : null;
          })()}
        </View>
      )}
      {stocking ? (
        <View style={m.stockingLegend} accessible accessibilityLabel="Overall fit 1 to 10. 7 days since stocking. Dashed means scheduled.">
          <Text style={m.legendText}>Overall fit {'\u00b7'} 1 to 10</Text>
          <View style={m.legendRow}><Text style={m.flag}>7d</Text><Text style={m.legendText}>Stocked 7 days ago</Text></View>
          <View style={m.legendRow}><Text style={[m.flag, m.flagScheduled]}>  </Text><Text style={m.legendText}>Dashed: scheduled</Text></View>
        </View>
      ) : <Text style={m.legend}>Overall fit {'\u00b7'} 1 to 10</Text>}
      <View style={m.controls}>
        <Pressable
          style={m.button}
          onPress={() => void locate()}
          accessibilityRole="button"
          accessibilityLabel="Center on my location"
        >
          <Text style={m.buttonText}>⌖</Text>
        </Pressable>
        <Pressable
          style={m.button}
          onPress={() => move(zoomRegion(current.current, 0.5), true)}
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
        >
          <Text style={m.buttonText}>＋</Text>
        </Pressable>
        <Pressable
          style={m.button}
          onPress={() => move(zoomRegion(current.current, 2), true)}
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
        >
          <Text style={m.buttonText}>−</Text>
        </Pressable>
      </View>
    </View>
  );
});
