import React, {useEffect, useRef, useState} from 'react';
import {PanResponder, Platform, Pressable, Text, View} from 'react-native';
import Svg, {Circle, Path} from 'react-native-svg';
import MapView, {Marker, PROVIDER_GOOGLE} from 'react-native-maps';
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import type {ScoreWeights, Spot} from '@bank-and-bend/core/model';
import {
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
  onGroup,
  onLocation,
  searchQuery = '',
}: {
  spots: Spot[];
  weights: ScoreWeights;
  onSpot: (spot: Spot) => void;
  offline: boolean;
  onGroup?: (spots: Spot[]) => void;
  onLocation: () => Promise<{lat: number; lng: number} | null>;
  searchQuery?: string;
}) {
  const configured = Boolean(
    Platform.OS === 'ios'
      ? Constants.expoConfig?.extra?.iosMapsConfigured
      : Constants.expoConfig?.extra?.androidMapsConfigured,
  );
  const [region, setRegion] = useState<Region>(INITIAL_REGION),
    [size, setSize] = useState({width: 0, height: 0}),
    [satellite, setSatellite] = useState(false);
  const map = useRef<MapView>(null),
    current = useRef(region),
    start = useRef(region),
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
            map.current?.animateToRegion(saved, 0);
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
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 5,
      onPanResponderGrant: () => {
        start.current = current.current;
        touched.current = true;
      },
      onPanResponderMove: (_, g) => {
        const r = start.current;
        update({
          ...r,
          longitude: Math.max(
            -180,
            Math.min(180, r.longitude - (g.dx / Math.max(1, sizeRef.current.width)) * r.longitudeDelta),
          ),
          latitude: Math.max(
            -85,
            Math.min(85, r.latitude + (g.dy / Math.max(1, sizeRef.current.height)) * r.latitudeDelta),
          ),
        });
      },
      onPanResponderRelease: () => update(current.current, true),
    }),
  ).current;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  function move(r: Region, save = false) {
    touched.current = true;
    update(r, save);
    map.current?.animateToRegion(r, 250);
  }
  async function locate() {
    const fix = await onLocation();
    if (fix) {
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
      ? configured
        ? nativeGroups(spots, region, size.width, size.height, !offline)
        : offlineGroups(spots, region, size.width, size.height)
      : [];
  function open(group: Spot[]) {
    if (group.length === 1) {
      onSpot(group[0]);
      return;
    }
    const next = zoomRegion(current.current, 0.5);
    if (
      next.latitudeDelta === current.current.latitudeDelta &&
      next.longitudeDelta === current.current.longitudeDelta
    ) {
      onGroup?.(group);
      return;
    }
    const groupRegion = {...next, latitude: group[0].lat, longitude: group[0].lng};
    privateRegion.current = false;
    move(groupRegion, true);
  }
  return (
    <View style={m.surface} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {configured ? (
        <MapView
          ref={map}
          style={{flex: 1}}
          provider={PROVIDER_GOOGLE}
          initialRegion={INITIAL_REGION}
          mapType={satellite ? 'satellite' : 'standard'}
          onPanDrag={() => {
            touched.current = true;
            dragging.current = true;
          }}
          onRegionChangeComplete={(r, details) => {
            const save = Boolean(restored.current && (details?.isGesture || dragging.current));
            dragging.current = false;
            update(r, save);
          }}
        >
          {groups.map((group) => (
            <Marker
              key={group[0].id}
              coordinate={{latitude: group[0].lat, longitude: group[0].lng}}
              anchor={{x: 0.5, y: 0.3}}
              onPress={() => open(group)}
            >
              <MapPin spots={group} weights={weights} onPress={() => open(group)} />
            </Marker>
          ))}
        </MapView>
      ) : (
        <View style={{flex: 1}} {...pan.panHandlers}>
          {groups.map((group) => {
            const p = project(group[0], region, size.width, size.height);
            return (
              <View key={group[0].id} style={{position: 'absolute', left: p.x - 75, top: p.y - 15}}>
                <MapPin spots={group} weights={weights} onPress={() => open(group)} />
              </View>
            );
          })}
        </View>
      )}
      {configured && !offline && (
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
      <Text style={m.legend}>Overall fit · 1–10</Text>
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
}
