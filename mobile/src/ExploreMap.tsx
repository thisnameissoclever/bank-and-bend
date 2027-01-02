import React, {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AppState, PanResponder, Platform, Pressable, Text, View, useWindowDimensions, type GestureResponderEvent} from 'react-native';
import * as Location from 'expo-location';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import MapView, {Marker, PROVIDER_GOOGLE} from 'react-native-maps';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import {type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import {
  mapGesture,
  type MapGesture,
  mapLayers,
  pointInViewport,
  INITIAL_REGION,
  project,
  zoomRegion,
  shouldSaveMapRegion,
  type Region,
} from './map-layout';
import {MapPin, preparePinData, type PreparedPinData} from './MapPin';
import {dotHitSlops, layoutMarkers, resolveIosMarkerPress, resolveLocalPress, resolveNativePress, type MarkerLayout} from './marker-layout';
import type {MapScoreSpacing} from './map-score-spacing';
import {projectNative, type NativeProjection} from './map-projection';
import {m} from './map-styles';
import {Icon} from './ExploreIcons';
import {LocationDot} from './LocationDot';
import {createLocationDotWatch, type DotPosition} from './location-dot';
import {driveRegion, fitResults, localRegion, nearbyRegion, nativeReachedTarget, resizeSelectedRegion, usefulSavedRegion, type CameraRequest} from './map-camera';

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
const NativeSpotMarker = memo(function NativeSpotMarker({spot, index, layout, pinData, fontScale, highlighted, pressRef}: {
  spot: Spot; index: number; layout: MarkerLayout; pinData: PreparedPinData; fontScale: number;
  highlighted: boolean; pressRef: React.MutableRefObject<(index: number) => void>;
}) {
  const markerRef = useRef<React.ComponentRef<typeof Marker>>(null);
  const [tracksViewChanges, setTracksViewChanges] = useState(true);
  const visualKey = JSON.stringify([layout, pinData, fontScale, highlighted, spot.name]);
  useEffect(() => {
    setTracksViewChanges(true);
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      markerRef.current?.redraw();
      inner = requestAnimationFrame(() => setTracksViewChanges(false));
    });
    return () => { cancelAnimationFrame(outer); if (inner) cancelAnimationFrame(inner); };
  }, [visualKey]);
  const coordinate = useMemo(() => ({latitude: spot.lat, longitude: spot.lng}), [spot.lat, spot.lng]);
  const anchor = useMemo(() => ({x: layout.anchorX / layout.width, y: layout.anchorY / layout.height}), [layout.anchorX, layout.anchorY, layout.width, layout.height]);
  const onPress = useCallback(() => pressRef.current(index), [index, pressRef]);
  return <Marker ref={markerRef} coordinate={coordinate} anchor={anchor} tracksViewChanges={tracksViewChanges}
    accessible accessibilityRole="button" accessibilityLabel={pinData.label} onPress={onPress}>
    <MapPin spot={spot} layout={layout} pinData={pinData} fontScale={fontScale} highlighted={highlighted} />
  </Marker>;
}, (a, b) => a.spot === b.spot && a.index === b.index && a.pinData === b.pinData && a.fontScale === b.fontScale &&
  a.highlighted === b.highlighted && a.pressRef === b.pressRef && JSON.stringify(a.layout) === JSON.stringify(b.layout));

export function ExploreMap({
  spots,
  weights,
  onSpot,
  offline,
  stocking,
  day,
  onLocation,
  origin,
  cameraRequest,
  highlightedId,
  showListButton,
  onShowList,
  onClosePreview,
  locationRoute,
  satellite,
  scoreSpacing,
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
  origin: {lat: number; lng: number} | null;
  cameraRequest: (Omit<CameraRequest, 'spot'> & {spot?: Spot}) | null;
  highlightedId: string | null;
  showListButton: boolean;
  onShowList: () => void;
  onClosePreview?: () => void;
  locationRoute: string;
  satellite: boolean;
  scoreSpacing: MapScoreSpacing;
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
    [nativeLoaded, setNativeLoaded] = useState(false),
    [storageReady, setStorageReady] = useState(false);
  const {fontScale} = useWindowDimensions();
  const [nativeProjection, setNativeProjection] = useState<NativeProjection | null>(null);
  const projectionEpoch = useRef(0);
  const projectionReady = useRef(false);
  const nativeCanvas = useRef<React.ComponentRef<typeof View>>(null);
  const nativeOrigin = useRef<{x: number; y: number} | null>(null);
  const nativeTouch = useRef<{x: number; y: number; started: number; ended?: number; valid: boolean; blocked: boolean; consumed: boolean} | null>(null);
  const locationEpoch = useRef(0);
  const route = useRef(locationRoute);
  if (route.current !== locationRoute) { route.current = locationRoute; locationEpoch.current++; }
  useEffect(() => () => { locationEpoch.current++; projectionEpoch.current++; }, []);
  const layers = mapLayers(configured, offline, nativeLoaded);
  const [position, setPosition] = useState<DotPosition | null>(null);
  const [locationAllowed, setLocationAllowed] = useState(false);
  useEffect(() => {
    const watcher = createLocationDotWatch({
      permission: async () => (await Location.getForegroundPermissionsAsync()).granted,
      watch: (onPosition, onError) => Location.watchPositionAsync(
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
    usefulRestore = useRef(false),
    startupHandled = useRef(false),
    consumedRequest = useRef<number | null>(null),
    pendingFocus = useRef<{id: string; width: number; height: number; kind: 'focus' | 'ensure'} | null>(null),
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
  useEffect(() => () => { if (gestureRaf.current) cancelAnimationFrame(gestureRaf.current); }, []);
  useEffect(() => {
    let alive = true;
    Storage.getItem(KEY)
      .then((value) => {
        if (!alive || touched.current || !value) return;
        try {
          const saved: unknown = JSON.parse(value);
          if (validRegion(saved)) {
            usefulRestore.current = usefulSavedRegion(saved);
            update(saved);
            if (nativeActive.current) {
              handoff.current = saved;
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
        if (alive) setStorageReady(true);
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
    if (gestureRaf.current) cancelAnimationFrame(gestureRaf.current);
    gestureRaf.current = 0;
    const next = pendingRegion.current;
    pendingRegion.current = null;
    update(next ?? current.current, save);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => { touched.current = true; pendingFocus.current = null; locationEpoch.current++; return false; },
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
    if (!gestureRaf.current) gestureRaf.current = requestAnimationFrame(() => {
      gestureRaf.current = 0;
      const nextRegion = pendingRegion.current;
      pendingRegion.current = null;
      if (nextRegion) setRegion(nextRegion);
    });
  }
  const sizeRef = useRef(size);
  sizeRef.current = size;
  function move(r: Region, save = false) {
    if (gestureRaf.current) cancelAnimationFrame(gestureRaf.current);
    gestureRaf.current = 0; pendingRegion.current = null;
    locationEpoch.current++;
    projectionReady.current = false;
    setNativeProjection(null);
    if (nativeTouch.current) { nativeTouch.current.valid = false; nativeTouch.current.blocked = true; }
    touched.current = true;
    update(r, save);
    if (nativeActive.current) {
      handoff.current = r;
      map.current?.animateToRegion(r, 250);
    }
  }
  async function locate() {
    const epoch = ++locationEpoch.current;
    const fix = await onLocation();
    if (fix && epoch === locationEpoch.current) {
      privateRegion.current = true;
      const next = localRegion(fix, sizeRef.current);
      if (next) move(next);
    }
  }
  useEffect(() => {
    if (!storageReady || !size.width || !size.height) return;
    if (cameraRequest && consumedRequest.current !== cameraRequest.serial) {
      consumedRequest.current = cameraRequest.serial;
      startupHandled.current = true;
      pendingFocus.current = cameraRequest.kind === 'spot' && cameraRequest.spot
        ? {id: cameraRequest.spot.id, width: size.width, height: size.height, kind: 'focus'} : null;
      const next = cameraRequest.kind === 'spot' && cameraRequest.spot
        ? localRegion(cameraRequest.spot, size)
        : cameraRequest.kind === 'drive' && origin && cameraRequest.minutes
          ? driveRegion(origin, cameraRequest.minutes, size)
          : cameraRequest.kind === 'fit' ? fitResults(spots, size) : null;
      if (next) {
        privateRegion.current = cameraRequest.kind === 'drive';
        move(next);
      }
      return;
    }
    if (!startupHandled.current && origin && !touched.current && !usefulRestore.current) {
      const next = nearbyRegion(origin, spots, size);
      startupHandled.current = true;
      if (next) { privateRegion.current = true; move(next); }
    }
  }, [storageReady, size.width, size.height, cameraRequest, origin, spots]);
  const previousSize = useRef(size);
  useEffect(() => {
    const old = previousSize.current;
    previousSize.current = size;
    if (!old.width || !old.height || !size.width || !size.height || (old.width === size.width && old.height === size.height)) return;
    const selected = highlightedId && spots.find(spot => spot.id === highlightedId);
    const focus = pendingFocus.current;
    if (selected) {
      const next = resizeSelectedRegion(selected, current.current, size, focus?.id === selected.id ? focus : null);
      if (focus?.id === selected.id && (focus.width !== size.width || focus.height !== size.height)) pendingFocus.current = null;
      if (next) move(next);
    }
  }, [size.width, size.height]);
  async function refreshProjection() {
    const instance = map.current;
    const epoch = ++projectionEpoch.current;
    projectionReady.current = false;
    if (!instance || !nativeActive.current || !sizeRef.current.width || !sizeRef.current.height) return;
    try {
      const bounds = await instance.getMapBoundaries();
      const {northEast: ne, southWest: sw} = bounds;
      const corners = await Promise.all([
        instance.pointForCoordinate({latitude: ne.latitude, longitude: sw.longitude}),
        instance.pointForCoordinate(ne),
        instance.pointForCoordinate(sw),
        instance.pointForCoordinate({latitude: sw.latitude, longitude: ne.longitude}),
      ]);
      if (epoch === projectionEpoch.current && nativeActive.current) {
        projectionReady.current = true;
        setNativeProjection({bounds, corners: [corners[0], corners[1], corners[2], corners[3]]});
      }
    } catch {
      // A map that is being unmounted or resized may temporarily reject projection requests.
      if (epoch === projectionEpoch.current) { projectionReady.current = false; setNativeProjection(null); }
    }
  }
  useEffect(() => { if (layers.native && !handoff.current) void refreshProjection(); }, [layers.native, size.width, size.height]);
  const compactControls = Boolean(onClosePreview && size.height > 0 && size.height < 230);
  const pinData = useMemo(() => spots.map(spot => preparePinData(spot, weights, stocking, day)), [spots, weights, stocking, day]);
  const scores = useMemo(() => pinData.map(data => data.score), [pinData]);
  const points = useMemo(() => spots.map((spot, index) => ({
    id: spot.id,
    ...((layers.native && nativeProjection ? projectNative(spot, nativeProjection) : null) ?? project(spot, region, size.width, size.height)),
    score: scores[index],
  })), [spots, scores, region, size.width, size.height, layers.native, nativeProjection]);
  const layouts = useMemo(
    () => layoutMarkers(points, size.width, size.height, scoreSpacing, Boolean(stocking), fontScale, {list: showListButton && spots.length > 0, close: Boolean(onClosePreview), compact: compactControls}),
    [points, size.width, size.height, scoreSpacing, Boolean(stocking), fontScale, showListButton, onClosePreview, spots.length, compactControls],
  );
  const hitSlops = useMemo(
    () => layers.local ? dotHitSlops(points, layouts, size.width, size.height) : [],
    [layers.local, points, layouts, size.width, size.height],
  );
  const hasVisibleSpots = points.some(point => pointInViewport(point, size.width, size.height));
  function startNativeTouch(event: GestureResponderEvent) {
    locationEpoch.current++;
    touched.current = true;
    pendingFocus.current = null;
    const touches = event.nativeEvent.touches, origin = nativeOrigin.current;
    const touch = touches[0];
    nativeTouch.current = {
      x: touch && origin ? touch.pageX - origin.x : 0,
      y: touch && origin ? touch.pageY - origin.y : 0,
      started: Date.now(), valid: touches.length === 1 && Boolean(origin) && projectionReady.current,
      blocked: touches.length !== 1, consumed: false,
    };
  }
  function moveNativeTouch(event: GestureResponderEvent) {
    const state = nativeTouch.current, origin = nativeOrigin.current, touches = event.nativeEvent.touches;
    if (!state || !origin || touches.length !== 1 ||
        Math.hypot(touches[0].pageX - origin.x - state.x, touches[0].pageY - origin.y - state.y) > 8) {
      if (state) { state.valid = false; state.blocked = true; }
    }
  }
  function endNativeTouch(event: GestureResponderEvent, cancelled = false) {
    const state = nativeTouch.current, origin = nativeOrigin.current, touch = event.nativeEvent.changedTouches[0];
    if (!state) return;
    if (origin && touch && Math.hypot(touch.pageX - origin.x - state.x, touch.pageY - origin.y - state.y) > 8)
      state.blocked = true;
    if (cancelled || !origin || !touch || Date.now() - state.started > 700 || state.blocked) state.valid = false;
    state.ended = Date.now();
  }
  function selectSpot(spot: Spot) {
    pendingFocus.current = {id: spot.id, width: sizeRef.current.width, height: sizeRef.current.height, kind: 'ensure'};
    onSpot(spot);
  }
  function nativePress(fallbackIndex?: number, coordinate?: {latitude: number; longitude: number}) {
    if (!nativeActive.current) return;
    if (Platform.OS !== 'android') {
      if (fallbackIndex === undefined) return;
      const captured = nativeTouch.current;
      const now = Date.now();
      const index = resolveIosMarkerPress(points, layouts, fallbackIndex, captured, now, projectionReady.current);
      if (captured && now - captured.started <= 700 && (captured.ended === undefined || now - captured.ended <= 700)) captured.consumed = true;
      if (index !== null) selectSpot(spots[index]);
      return;
    }
    const captured = nativeTouch.current;
    const touch = captured && (captured.ended === undefined || Date.now() - captured.ended <= 700) ? captured : null;
    if (touch?.consumed) return;
    const mapPoint = coordinate && nativeProjection && projectionReady.current
      ? projectNative({lat: coordinate.latitude, lng: coordinate.longitude}, nativeProjection) : null;
    const index = resolveNativePress(points, layouts, {
      touch: touch?.valid && Date.now() - touch.started <= 700 ? touch : undefined,
      mapPoint: mapPoint ?? undefined, markerIndex: fallbackIndex, blocked: Boolean(touch?.blocked),
    });
    if (touch) touch.consumed = true;
    if (index !== null) selectSpot(spots[index]);
  }
  const nativePressRef = useRef<(index: number) => void>(() => {});
  nativePressRef.current = nativePress;
  const localPressRef = useRef<(index: number, event: GestureResponderEvent) => void>(() => {});
  localPressRef.current = (index, event) => {
    const touch = event.nativeEvent.changedTouches?.[0];
    const selected = resolveLocalPress(points, layouts, index, touch, canvasOrigin.current);
    selectSpot(spots[selected]);
  };
  const pressHandlers = useMemo(() => spots.map((_, index) =>
    (event: GestureResponderEvent) => localPressRef.current(index, event)), [spots]);
  return (
    <View style={m.surface} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {layers.mountNative && (
        // Keep the native map parent attached as loading changes accessibility and touch handling.
        <View collapsable={false} ref={nativeCanvas} onLayout={() => nativeCanvas.current?.measureInWindow((x, y) => { nativeOrigin.current = {x, y}; })}
          style={{position: 'absolute', top: 0, right: 0, bottom: 0, left: 0}}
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
          moveOnMarkerPress={false}
          onTouchStart={startNativeTouch}
          onTouchMove={moveNativeTouch}
          onTouchEnd={endNativeTouch}
          onTouchCancel={(event) => endNativeTouch(event, true)}
          onPress={(event) => { if (event.nativeEvent.action !== 'marker-press') nativePress(undefined, event.nativeEvent.coordinate); }}
          onMapLoaded={() => {
            if (offlineRef.current || nativeActive.current) return;
            setNativeLoaded(true);
          }}
          onRegionChange={() => {
            projectionEpoch.current++;
            projectionReady.current = false;
            setNativeProjection(null);
            if (nativeTouch.current) { nativeTouch.current.valid = false; nativeTouch.current.blocked = true; }
          }}
          onPanDrag={() => {
            if (!nativeActive.current) return;
            locationEpoch.current++;
            pendingFocus.current = null;
            handoff.current = null;
            touched.current = true;
            dragging.current = true;
            if (nativeTouch.current) { nativeTouch.current.valid = false; nativeTouch.current.blocked = true; }
          }}
          onRegionChangeComplete={(r, details) => {
            if (!nativeActive.current) return;
            if (handoff.current && !details?.isGesture && !dragging.current) {
              const target = handoff.current;
              if (!nativeReachedTarget(r, target)) {
                return;
              }
            }
            handoff.current = null;
            if (details?.isGesture || dragging.current) { touched.current = true; locationEpoch.current++; }
            const save = Boolean(restored.current && (details?.isGesture || dragging.current));
            dragging.current = false;
            update(r, save);
            void refreshProjection();
          }}
        >
          {layers.native && spots.map((spot, index) => <NativeSpotMarker key={spot.id} spot={spot} index={index}
            layout={layouts[index]} pinData={pinData[index]} fontScale={fontScale} highlighted={spot.id === highlightedId}
            pressRef={nativePressRef} />)}
        </MapView>
        </View>
      )}
      {layers.local && (
        <View ref={canvas} onLayout={() => canvas.current?.measureInWindow((x, y) => { canvasOrigin.current = {x, y}; })} style={{flex: 1, backgroundColor: '#091713'}} {...pan.panHandlers}>
          {spots.map((spot, index) => {
            const p = points[index];
            if (!pointInViewport(p, size.width, size.height)) return null;
            const geometry = layouts[index];
            return (
              <View key={spot.id} pointerEvents="box-none" style={{position: 'absolute', left: p.x - geometry.anchorX - 10, top: p.y - geometry.anchorY - 10, padding: 10}}>
                <MapPin spot={spot} layout={geometry} pinData={pinData[index]} fontScale={fontScale} hitSlop={hitSlops[index]} highlighted={spot.id === highlightedId} onPress={pressHandlers[index]} />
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
      {spots.length > 0 && !hasVisibleSpots && <View pointerEvents="box-none" style={[m.restoreContainer, onClosePreview && m.restoreContainerPreview]}><Pressable style={m.restore} accessibilityRole="button" onPress={() => { pendingFocus.current = null; const next = fitResults(spots, size); if (next) { privateRegion.current = false; move(next); } }}><Text style={m.restoreText}>Zoom to spots</Text></Pressable></View>}
      {showListButton && spots.length > 0 && <View pointerEvents="box-none" style={[m.listContainer, compactControls && m.listContainerCompact]}><Pressable style={m.listButton} accessibilityRole="button" accessibilityLabel="Show list" onPress={onShowList}><Icon name="list" color="#122b20" /><Text style={m.listText}>List</Text></Pressable></View>}
      {onClosePreview && <Pressable style={m.closePreview} accessibilityRole="button" onPress={onClosePreview}><Icon name="close" color="#f2f7f3" /><Text style={m.closeText}>Close preview</Text></Pressable>}
      {hasVisibleSpots && (stocking ? (
        <View style={m.stockingLegend} accessible accessibilityLabel="Overall fit 1 to 10. 7 days since stocking. Dashed means scheduled.">
          <Text style={m.legendText}>Overall fit {'\u00b7'} 1 to 10</Text>
          <View style={m.legendRow}><Text style={m.flag}>7d</Text><Text style={m.legendText}>Stocked 7 days ago</Text></View>
          <View style={m.legendRow}><Text style={[m.flag, m.flagScheduled]}>  </Text><Text style={m.legendText}>Dashed: scheduled</Text></View>
        </View>
      ) : <Text style={m.legend}>Overall fit {'\u00b7'} 1 to 10</Text>)}
      <View style={[m.controls, compactControls && m.controlsCompact]}>
        <Pressable
          style={m.button}
          onPress={() => { pendingFocus.current = null; void locate(); }}
          accessibilityRole="button"
          accessibilityLabel="Center on my location"
        >
          <Text style={m.buttonText}>⌖</Text>
        </Pressable>
        <Pressable
          style={m.button}
          onPress={() => { pendingFocus.current = null; move(zoomRegion(current.current, 0.5), true); }}
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
        >
          <Text style={m.buttonText}>＋</Text>
        </Pressable>
        <Pressable
          style={m.button}
          onPress={() => { pendingFocus.current = null; move(zoomRegion(current.current, 2), true); }}
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
        >
          <Text style={m.buttonText}>−</Text>
        </Pressable>
      </View>
    </View>
  );
}
