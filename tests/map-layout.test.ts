import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WEIGHTS, type Spot} from '../lib/model.ts';
import {publicSpot} from '../lib/public-research.ts';
import {DEFAULT_STOCKING} from '../lib/stocking-view.ts';
import {exploreResults, initialExploreState} from '../mobile/src/explore-model.ts';
import {stockingResults} from '../mobile/src/stocking-model.ts';
import {
  mapGesture,
  mapLayers,
  groupPoints,
  project,
  zoomRegion,
  INITIAL_REGION,
  offlineGroups,
  nativeGroups,
  nativeMarkerFits,
  markerFits,
  markerBottom,
  regionForResults,
  shouldSaveMapRegion,
  searchViewportKey,
} from '../mobile/src/map-layout.ts';

test('map region saves only when requested outside a private location region', () => {
  assert.equal(shouldSaveMapRegion(true, false), true);
  assert.equal(shouldSaveMapRegion(false, false), false);
  assert.equal(shouldSaveMapRegion(true, true), false);
});
test('search viewport key ignores result ordering and distinguishes query and result changes', () => {
  const ids = ['b', 'a'];
  assert.equal(searchViewportKey(' lake ', ids), searchViewportKey('lake', ['a', 'b']));
  assert.deepEqual(ids, ['b', 'a']);
  assert.notEqual(searchViewportKey('lake', ['a', 'b']), searchViewportKey('pond', ['a', 'b']));
  assert.notEqual(searchViewportKey('lake', ['a', 'b']), searchViewportKey('lake', ['a', 'c']));
});
test('inactive search states share a sentinel and returning results becomes active', () => {
  const active = searchViewportKey('lake', ['a']);
  assert.equal(searchViewportKey('', ['a']), '');
  assert.equal(searchViewportKey('lake', []), '');
  assert.equal(searchViewportKey('lake', Array.from({length: 11}, (_, i) => String(i))), '');
  assert.notEqual(searchViewportKey('lake', ['a']), '');
  assert.notEqual(searchViewportKey('lake', ['b']), active);
});
test('projection places the region center in the center of the viewport', () => {
  assert.deepEqual(project({id: 'a', lat: 45.86, lng: -122.65}, INITIAL_REGION, 400, 600), {
    x: 200,
    y: 300,
  });
});
test('grouping retains every point at all zoom levels', () => {
  const points = Array.from({length: 50}, (_, i) => ({
    id: String(i),
    lat: 45.86 + i / 1000,
    lng: -122.65 + i / 1000,
  }));
  for (const factor of [0.001, 1, 10]) {
    const groups = groupPoints(points, zoomRegion(INITIAL_REGION, factor), 400, 600);
    assert.deepEqual(
      groups
        .flat()
        .map((p) => p.id)
        .sort(),
      points.map((p) => p.id).sort(),
    );
  }
});

test('a visible point anchors a group even when an earlier point is off screen', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const outside = {id: 'outside', lat: 0, lng: -5.1},
    inside = {id: 'inside', lat: 0, lng: -4.9};
  const groups = groupPoints([outside, inside], region, 400, 400);
  assert.equal(groups.length, 1);
  assert.equal(groups[0][0].id, 'inside');
  assert.deepEqual(groups[0].map((p) => p.id).sort(), ['inside', 'outside']);
});
test('independent group anchors leave room for labels', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const points = Array.from({length: 20}, (_, i) => ({
    id: String(i),
    lat: (i % 4) - 2,
    lng: Math.floor(i / 4) - 2,
  }));
  const groups = groupPoints(points, region, 400, 400);
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const a = project(groups[i][0], region, 400, 400),
        b = project(groups[j][0], region, 400, 400);
      assert.ok(Math.abs(a.x - b.x) >= 150 || Math.abs(a.y - b.y) >= 105);
    }
});

test('offline markers have visible anchors clear of controls and retain grouped points', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const points = [
    {id: 'center', lat: 0, lng: 0},
    {id: 'neighbor', lat: 0.1, lng: 0.1},
    {id: 'outside', lat: 0, lng: 6},
    {id: 'edge', lat: 4.99, lng: 0},
  ];
  const groups = offlineGroups(points, region, 400, 600);
  assert.deepEqual(
    groups
      .flat()
      .map((p) => p.id)
      .sort(),
    ['center', 'neighbor'],
  );
  for (const group of groups) assert.ok(markerFits(project(group[0], region, 400, 600), 400, 600));
});

test('native markers reserve their anchored height and clear map controls', () => {
  const point = {id: 'a', lat: 0, lng: 0, name: 'Kress Lake'};
  assert.equal(nativeMarkerFits({x: 200, y: 300}, 400, 600, point), true);
  assert.equal(nativeMarkerFits({x: 74, y: 300}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 200, y: 30}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 200, y: 550}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 300, y: 100}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 300, y: 100}, 400, 600, point, false), true);
  assert.equal(nativeMarkerFits({x: 300, y: 450}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 100, y: 500}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 200, y: 70}, 400, 600, {
    ...point, name: 'A very long fishing access name with several wrapped lines',
  }), false);
});

test('native grouping favors a safe geographic anchor and excludes offscreen members', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const points = [
    {id: 'edge', lat: 0, lng: -3.5},
    {id: 'safe', lat: 0, lng: -2.5},
    {id: 'outside', lat: 0, lng: -5.1},
  ];
  const groups = nativeGroups(points, region, 400, 600);
  assert.equal(groups.length, 1);
  assert.equal(groups[0][0].id, 'safe');
  assert.deepEqual(groups[0].map((p) => p.id).sort(), ['edge', 'safe']);
  assert.deepEqual(project(groups[0][0], region, 400, 600), {x: 100, y: 300});
});

test('a centered search result remains visible on the native map', () => {
  const point = {id: 'result', lat: 47, lng: -121, name: 'Kress Lake'};
  assert.deepEqual(nativeGroups([point], regionForResults([point]), 400, 600), [[point]]);
});
test('result framing centers a distant match and contains multiple matches', () => {
  const one = regionForResults([{id: 'a', lat: 47, lng: -121}]);
  assert.equal(one.latitude, 47);
  assert.equal(one.longitude, -121);
  const many = regionForResults([
    {id: 'a', lat: 46, lng: -123},
    {id: 'b', lat: 47, lng: -122},
  ]);
  for (const p of [
    {id: 'a', lat: 46, lng: -123},
    {id: 'b', lat: 47, lng: -122},
  ]) {
    const projected = project(p, many, 400, 600);
    assert.ok(markerFits(projected, 400, 600));
  }
});

test('long names reserve additional height and clear nearby anchors', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const long = {id: 'long', name: 'Mt. Hood Community College Pond · north bank', lat: 0, lng: 0};
  const nearby = {id: 'nearby', name: 'Kress Lake', lat: -2, lng: 0};
  assert.ok(markerBottom(long) > markerBottom(nearby));
  assert.equal(markerFits({x: 200, y: 450}, 400, 600, long), false);
  const groups = groupPoints([long, nearby], region, 400, 600);
  assert.equal(groups.length, 1);
  assert.deepEqual(
    groups
      .flat()
      .map((p) => p.id)
      .sort(),
    ['long', 'nearby'],
  );
});


test('stocking key reserves its footprint without changing ordinary map geometry', () => {
  const point = {id: 'a', lat: 0, lng: 0, name: 'Kress Lake'};
  assert.equal(nativeMarkerFits({x: 300, y: 135}, 400, 600, point, false), true);
  assert.equal(nativeMarkerFits({x: 300, y: 135}, 400, 600, point, false, true), false);
  assert.equal(nativeMarkerFits({x: 100, y: 300}, 400, 600, point, true, true), true);
  assert.equal(markerFits({x: 300, y: 100}, 400, 600, point, true), false);
  assert.equal(markerFits({x: 100, y: 300}, 400, 600, point, true), true);
});


test('raised Explore legend clears marker bounds and leaves Stocking geometry unchanged', () => {
  const point = {id: 'a', lat: 0, lng: 0};
  assert.equal(markerFits({x: 100, y: 421}, 400, 600, point), true);
  assert.equal(markerFits({x: 100, y: 422}, 400, 600, point), false);
  assert.equal(markerFits({x: 100, y: 422}, 400, 600, point, true), true);
  assert.equal(markerFits({x: 220, y: 422}, 400, 600, point), true);
  assert.equal(nativeMarkerFits({x: 100, y: 442}, 400, 600, point), true);
  assert.equal(nativeMarkerFits({x: 100, y: 443}, 400, 600, point), false);
  assert.equal(nativeMarkerFits({x: 100, y: 443}, 400, 600, point, true, true), true);
  assert.equal(nativeMarkerFits({x: 220, y: 443}, 400, 600, point), true);
});

test('grouping chooses an anchor clear of the raised Explore legend', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const at = (id: string, x: number, y: number) => ({id, lat: (0.5 - y / 600) * 10, lng: (x / 400 - 0.5) * 10});
  for (const [group, blockedY, clearY] of [[offlineGroups, 423, 420], [nativeGroups, 444, 440]] as const) {
    const blocked = at('blocked', 100, blockedY), clear = at('clear', 100, clearY);
    const groups = group([blocked, clear], region, 400, 600);
    assert.equal(groups.length, 1);
    assert.equal(groups[0][0].id, 'clear');
    assert.deepEqual(groups[0].map(p => p.id).sort(), ['blocked', 'clear']);
  }
});

test('map layers keep local pins until imagery loads and retain a loaded map offline', () => {
  assert.deepEqual(mapLayers(true, true, false), {mountNative: false, native: false, local: true});
  assert.deepEqual(mapLayers(false, false, false), {mountNative: false, native: false, local: true});
  assert.deepEqual(mapLayers(true, false, false), {mountNative: true, native: false, local: true});
  assert.deepEqual(mapLayers(true, false, true), {mountNative: true, native: true, local: false});
  assert.deepEqual(mapLayers(true, true, true), {mountNative: true, native: true, local: false});
  assert.deepEqual(mapLayers(true, false, true), {mountNative: true, native: true, local: false});
});

test('initial phone viewport includes catalog pins in Explore and Stocking', () => {
  const spots = (JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[]).map(publicSpot);
  const filters = initialExploreState().filters;
  const drive = () => null;
  const explore = exploreResults(spots, filters, 'overall', WEIGHTS, {}, drive);
  const stocking = stockingResults(spots, filters, DEFAULT_STOCKING, '2026-12-23', WEIGHTS, drive);
  for (const [results, isStocking] of [[explore, false], [stocking, true]] as const) {
    assert.ok(offlineGroups(results, INITIAL_REGION, 393, 600, isStocking).length > 0);
    assert.ok(nativeGroups(results, INITIAL_REGION, 393, 600, true, isStocking).length > 0);
  }
});


test('local pinch keeps the geographic point beneath the moving gesture center', () => {
  const start = [{id: 1, x: 80, y: 180}, {id: 2, x: 180, y: 180}];
  const first = mapGesture(null, INITIAL_REGION, start, 400, 600)!;
  const expanded = mapGesture(first, first.region, [{id: 1, x: 60, y: 210}, {id: 2, x: 260, y: 210}], 400, 600)!;
  assert.equal(expanded.region.latitudeDelta, INITIAL_REGION.latitudeDelta / 2);
  const anchor = {id: 'anchor', lng: INITIAL_REGION.longitude + (130 / 400 - 0.5) * INITIAL_REGION.longitudeDelta, lat: INITIAL_REGION.latitude - (180 / 600 - 0.5) * INITIAL_REGION.latitudeDelta};
  const projected = project(anchor, expanded.region, 400, 600);
  assert.ok(Math.abs(projected.x - 160) < 1e-9 && Math.abs(projected.y - 210) < 1e-9);
  const shrunk = mapGesture(first, first.region, [{id: 1, x: 105, y: 180}, {id: 2, x: 155, y: 180}], 400, 600)!;
  assert.equal(shrunk.region.latitudeDelta, INITIAL_REGION.latitudeDelta * 2);
});

test('local gesture rebases when fingers change and clamps invalid or extreme input', () => {
  const one = mapGesture(null, INITIAL_REGION, [{id: 1, x: 100, y: 100}], 400, 600)!;
  const pan = mapGesture(one, one.region, [{id: 1, x: 130, y: 120}], 400, 600)!;
  const added = mapGesture(pan, pan.region, [{id: 1, x: 130, y: 120}, {id: 2, x: 200, y: 120}], 400, 600)!;
  assert.deepEqual(added.region, pan.region);
  const removed = mapGesture(added, added.region, [{id: 2, x: 200, y: 120}], 400, 600)!;
  assert.deepEqual(removed.region, added.region);
  const continued = mapGesture(removed, removed.region, [{id: 2, x: 210, y: 120}], 400, 600)!;
  assert.ok(continued.region.longitude < removed.region.longitude);
  const zero = mapGesture(null, INITIAL_REGION, [{id: 1, x: 1, y: 1}, {id: 2, x: 1, y: 1}], 400, 600)!;
  const separated = mapGesture(zero, zero.region, [{id: 1, x: 0, y: 1}, {id: 2, x: 2, y: 1}], 400, 600)!;
  assert.deepEqual(separated.region, INITIAL_REGION);
  assert.equal(mapGesture(null, INITIAL_REGION, [{id: 1, x: 0, y: 0}], Infinity, 600), null);
  const extreme = mapGesture(added, added.region, [{id: 1, x: -100000000, y: -100000000}, {id: 2, x: 100000000, y: 100000000}], 400, 600)!;
  assert.ok(extreme.region.latitudeDelta >= 0.0001 && extreme.region.longitudeDelta >= 0.0001);
  const far = mapGesture(one, one.region, [{id: 1, x: 1e8, y: 1e8}], 400, 600)!;
  assert.ok(Math.abs(far.region.latitude) <= 85 && Math.abs(far.region.longitude) <= 180);
  const wide = mapGesture(added, added.region, [{id: 1, x: 164.999, y: 120}, {id: 2, x: 165.001, y: 120}], 400, 600)!;
  assert.ok(wide.region.latitudeDelta <= 30 && wide.region.longitudeDelta <= 60);
});
