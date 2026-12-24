import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Modal, PanResponder, Platform, Pressable, ScrollView, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {StockingOptions} from '@bank-and-bend/core/stocking-view';
import Svg, {Circle, Path} from 'react-native-svg';
import MapView, {Marker, PROVIDER_GOOGLE} from 'react-native-maps';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import type {ScoreWeights, Spot} from '@bank-and-bend/core/model';
import {
  mapGesture,
  type MapGesture,
  mapLayers,
  nativeGroups,
  offlineGroups,
  regionForResults,
  INITIAL_REGION,
  project,
  zoomRegion,
  shouldSaveMapRegion,
  searchViewportKey,
  type Region,
} from './map-layout';
import {MapPin} from './MapPin';
import {m} from './map-styles';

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
export function ExploreMap({
  spots,
  weights,
  onSpot,
  offline,
  stocking,
  onLocation,
  searchQuery = '',
  locationRoute,
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  offline: boolean;
  stocking?: {options: StockingOptions; day: string};
  onLocation: () => Promise<{lat: number; lng: number} | null>;
  searchQuery?: string;
  locationRoute: string;
}) {
  const configured = Boolean(
    Platform.OS === 'ios'
      ? Constants.expoConfig?.extra?.iosMapsConfigured
      : Constants.expoConfig?.extra?.androidMapsConfigured,
  );
  const [region, setRegion] = useState<Region>(INITIAL_REGION),
    [size, setSize] = useState({width: 0, height: 0}),
    [satellite, setSatellite] = useState(false),
    [nativeLoaded, setNativeLoaded] = useState(false),
    [nearbyIds, setNearbyIds] = useState<string[] | null>(null);
  const locationEpoch = useRef(0);
  const route = useRef(locationRoute);
  if (route.current !== locationRoute) { route.current = locationRoute; locationEpoch.current++; }
  useEffect(() => () => { locationEpoch.current++; }, []);
  const layers = mapLayers(configured, offline, nativeLoaded);
  const nativeActive = useRef(layers.native);
  nativeActive.current = layers.native;
  const offlineRef = useRef(offline);
  offlineRef.current = offline;
  const handoff = useRef<Region | null>(null);
  const pendingZoom = useRef<{key: string; latitudeDelta: number; longitudeDelta: number; zoom?: number} | null>(null);
  const stalledZoom = useRef<string | null>(null);
  const opening = useRef(false);
  const map = useRef<MapView>(null),
    current = useRef(region),
    gesture = useRef<MapGesture | null>(null),
    canvas = useRef<React.ComponentRef<typeof View>>(null),
    canvasOrigin = useRef<{x: number; y: number} | null>(null),
    touched = useRef(false),
    restored = useRef(false),
    dragging = useRef(false),
    privateRegion = useRef(false);
  const update = (r: Region, save = false) => {
    current.current = r;
    setRegion(r);
    if (shouldSaveMapRegion(save, privateRegion.current))
      void Storage.setItem(KEY, JSON.stringify(r)).catch(() =>
        console.warn('Could not save map position'),
      );
  };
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
    pendingZoom.current = null;
  }, [nativeLoaded]);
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
      onPanResponderRelease: () => { gesture.current = null; update(current.current, true); },
      onPanResponderTerminate: () => { gesture.current = null; update(current.current, true); },
    }),
  ).current;
  function applyTouches(touches: readonly {identifier: number; pageX: number; pageY: number}[]) {
    const origin = canvasOrigin.current;
    if (!origin) return;
    const next = mapGesture(gesture.current, current.current, touches.map(t => ({id: t.identifier, x: t.pageX - origin.x, y: t.pageY - origin.y})), sizeRef.current.width, sizeRef.current.height);
    gesture.current = next;
    if (next) update(next.region);
  }
  const sizeRef = useRef(size);
  sizeRef.current = size;
  function move(r: Region, save = false) {
    locationEpoch.current++;
    stalledZoom.current = null;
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
  const groups =
    size.width && size.height
      ? layers.native
        ? nativeGroups(spots, region, size.width, size.height, !offline, Boolean(stocking))
        : offlineGroups(spots, region, size.width, size.height, Boolean(stocking))
      : [];
  async function open(group: Spot[]) {
    if (opening.current) return;
    opening.current = true;
    try {
    if (group.length === 1) {
      onSpot(group[0]);
      return;
    }
    const key = group.map((spot) => spot.id).sort().join("|");
    let cameraZoom: number | undefined;
    if (nativeActive.current && map.current) {
      try { cameraZoom = (await map.current.getCamera()).zoom; }
      catch { cameraZoom = undefined; }
    }
    const previousAttempt = pendingZoom.current;
    if (previousAttempt?.key === key && cameraZoom !== undefined && previousAttempt.zoom !== undefined && cameraZoom <= previousAttempt.zoom + 0.01) {
      pendingZoom.current = null;
      setNearbyIds(group.map((spot) => spot.id));
      return;
    }
    if (stalledZoom.current === key) {
      setNearbyIds(group.map((spot) => spot.id));
      return;
    }
    const next = zoomRegion(current.current, 0.5);
    if (
      next.latitudeDelta === current.current.latitudeDelta &&
      next.longitudeDelta === current.current.longitudeDelta
    ) {
      setNearbyIds(group.map((spot) => spot.id));
      return;
    }
    const groupRegion = {...next, latitude: group[0].lat, longitude: group[0].lng};
    privateRegion.current = false;
    if (nativeActive.current) pendingZoom.current = {key, latitudeDelta: current.current.latitudeDelta, longitudeDelta: current.current.longitudeDelta, zoom: cameraZoom};
    move(groupRegion, true);
    } finally {
      opening.current = false;
    }
  }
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
            stalledZoom.current = null;
            pendingZoom.current = null;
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
            if (pendingZoom.current) {
              const previous = pendingZoom.current;
              stalledZoom.current = r.latitudeDelta >= previous.latitudeDelta * 0.99 && r.longitudeDelta >= previous.longitudeDelta * 0.99 ? previous.key : null;
              pendingZoom.current = null;
            }
            update(r, save);
          }}
        >
          {layers.native && groups.map((group) => (
            <Marker
              key={group[0].id}
              coordinate={{latitude: group[0].lat, longitude: group[0].lng}}
              anchor={{x: 0.5, y: 0.3}}
              onPress={() => void open(group)}
            >
              <MapPin spots={group} weights={weights} stocking={stocking} onPress={() => void open(group)} />
            </Marker>
          ))}
        </MapView>
        </View>
      )}
      {layers.local && (
        <View ref={canvas} onLayout={() => canvas.current?.measureInWindow((x, y) => { canvasOrigin.current = {x, y}; })} style={{flex: 1, backgroundColor: '#091713'}} {...pan.panHandlers}>
          {groups.map((group) => {
            const p = project(group[0], region, size.width, size.height);
            return (
              <View key={group[0].id} style={{position: 'absolute', left: p.x - 75, top: p.y - 15}}>
                <MapPin spots={group} weights={weights} stocking={stocking} onPress={() => void open(group)} />
              </View>
            );
          })}
        </View>
      )}
      {layers.native && !offline && (
        <View style={m.types}>
          <Pressable
            style={[m.typeButton, !satellite && m.typeSelected]}
            onPress={() => setSatellite(false)}
            accessibilityRole="button"
            accessibilityState={{selected: !satellite}}
          >
            <Text style={[m.typeText, !satellite && m.typeSelectedText]}>Map</Text>
          </Pressable>
          <Pressable
            style={[m.typeButton, satellite && m.typeSelected]}
            onPress={() => setSatellite(true)}
            accessibilityRole="button"
            accessibilityState={{selected: satellite}}
          >
            <Text style={[m.typeText, satellite && m.typeSelectedText]}>Satellite</Text>
          </Pressable>
        </View>
      )}
      {stocking ? (
        <View style={[m.stockingLegend, {top: layers.native && !offline ? 64 : 12}]} accessible accessibilityLabel="Overall fit 1 to 10. 7 days since stocking. Dashed means scheduled.">
          <Text style={m.legendText}>Overall fit {'\u00b7'} 1 to 10</Text>
          <View style={m.legendRow}><Text style={m.flag}>7d</Text><Text style={m.legendText}>Stocked 7 days ago</Text></View>
          <View style={m.legendRow}><Text style={[m.flag, m.flagScheduled]}>  </Text><Text style={m.legendText}>Dashed: scheduled</Text></View>
        </View>
      ) : <Text style={m.legend}>Overall fit {'\u00b7'} 1{'\u2013'}10</Text>}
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
      <Modal transparent visible={nearbyIds !== null} animationType="fade" onRequestClose={() => setNearbyIds(null)}>
        <SafeAreaView style={m.sheetBackdrop}>
          <View style={m.sheet} accessibilityViewIsModal>
            <View style={m.sheetHeader}>
              <Text style={m.sheetTitle}>Nearby spots</Text>
              <Pressable onPress={() => setNearbyIds(null)} accessibilityRole="button" accessibilityLabel="Close nearby spots"><Text style={m.sheetClose}>{"\u00d7"}</Text></Pressable>
            </View>
            <ScrollView>
              {spots.filter((spot) => nearbyIds?.includes(spot.id)).map((spot, index, members) => {
                const duplicate = members.filter((member) => member.name === spot.name).length > 1;
                const detail = [spot.generalAreaName, spot.region, spot.state].filter(Boolean).join(' \u00b7 ');
                return <Pressable key={spot.id} style={m.sheetRow} accessibilityRole="button"
                  onPress={() => {setNearbyIds(null); onSpot(spot);}}>
                  <Text style={m.sheetName}>{spot.name}{duplicate ? ` (${members.slice(0, index + 1).filter((member) => member.name === spot.name).length})` : ''}</Text>
                  {!!detail && <Text style={m.sheetDetail}>{detail}</Text>}
                </Pressable>;
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
