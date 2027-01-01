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
  markerAppearances,
  markerGeometry,
  pointInViewport,
  project,
  zoomRegion,
  INITIAL_REGION,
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
test('marker geometry anchors the score tip and centers dots for both map layers', () => {
  for (const stocking of [false, true]) {
    for (const appearance of ['dot', 'badge', 'name'] as const) {
      const geometry = markerGeometry(appearance, stocking);
      assert.ok(geometry.width > 0 && geometry.height >= geometry.anchorY);
      assert.equal(geometry.anchorY, appearance === 'dot' ? geometry.height / 2 : 41);
    }
    assert.ok(markerGeometry('badge', stocking).width >= 74);
  }
  assert.equal(pointInViewport({x: 0, y: 600}, 400, 600), true);
  assert.equal(pointInViewport({x: -1, y: 300}, 400, 600), false);
  assert.equal(pointInViewport({x: 0, y: 0}, 0, 0), false);
});

test('dense and edge points retain an individual appearance at every zoom', () => {
  const points = Array.from({length: 100}, (_, i) => ({id: String(i), lat: 45.86 + i / 1000, lng: -122.65 + i / 1000}));
  points.push({id: 'edge', lat: 46.46, lng: -122.65});
  for (const factor of [0.001, 1, 10]) for (const stocking of [false, true]) {
    const result = markerAppearances(points, zoomRegion(INITIAL_REGION, factor), 400, 600, stocking);
    assert.equal(result.length, points.length);
    assert.ok(result.every(item => ['dot', 'badge', 'name'].includes(item)));
  }
});

test('colliding spots become separate dots while isolated spots show their score and name', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const at = (id: string, x: number, y: number) => ({id, lat: (0.5 - y / 600) * 10, lng: (x / 400 - 0.5) * 10});
  const points = [at('a', 200, 250), at('b', 210, 250), at('alone', 200, 100), at('edge', 2, 300)];
  assert.deepEqual(markerAppearances(points, region, 400, 600), ['dot', 'dot', 'name', 'dot']);
  assert.deepEqual(project(points[0], region, 400, 600), {x: 200, y: 250});
});

test('names leave room for legends and controls in Explore and Stocking', () => {
  const region = {latitude: 0, longitude: 0, latitudeDelta: 10, longitudeDelta: 10};
  const at = (x: number, y: number) => ({id: 'p', lat: (0.5 - y / 600) * 10, lng: (x / 400 - 0.5) * 10});
  assert.equal(markerAppearances([at(100, 460)], region, 400, 600)[0], 'badge');
  assert.equal(markerAppearances([at(300, 100)], region, 400, 600, true)[0], 'badge');
  assert.equal(markerAppearances([at(100, 250)], region, 400, 600, true)[0], 'name');
});

test('result framing centers a distant match and contains multiple matches', () => {
  const one = regionForResults([{id: 'a', lat: 47, lng: -121}]);
  assert.equal(one.latitude, 47);
  assert.equal(one.longitude, -121);
  const points = [{id: 'a', lat: 46, lng: -123}, {id: 'b', lat: 47, lng: -122}];
  const many = regionForResults(points);
  for (const point of points) {
    const p = project(point, many, 400, 600);
    assert.ok(p.x > 0 && p.x < 400 && p.y > 0 && p.y < 600);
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
    assert.ok(results.length > 0);
    assert.equal(markerAppearances(results, INITIAL_REGION, 393, 600, isStocking).length, results.length);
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

test('grid markerAppearances matches all-pairs reference on all catalog spots', () => {
  const spots = (JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[]).map(publicSpot);
  assert.ok(spots.length > 500);
  const reference = (points: typeof spots, region: typeof INITIAL_REGION, width: number, height: number, stocking: boolean) => {
    const positions = points.map((point) => project(point, region, width, height));
    const dxBadge = stocking ? 150 : 74;
    const dyBadge = 50;
    const dxName = 160;
    const dyName = 110;
    const nameGeometry = markerGeometry('name', stocking);
    const halfNameW = nameGeometry.width / 2;
    const nameBottomOff = nameGeometry.height - nameGeometry.anchorY;
    const intersects = (nl: number, nt: number, nr: number, nb: number, l: number, t: number, r: number, b: number) =>
      nr + 8 > l && nl - 8 < r && nb + 8 > t && nt - 8 < b;
    return positions.map((p, index) => {
      if (p.y < 41 || p.x < 37 || p.x > width - 37) return 'dot';
      for (let other = 0; other < positions.length; other++) {
        if (other === index) continue;
        const q = positions[other];
        if (Math.abs(p.x - q.x) < dxBadge && Math.abs(p.y - q.y) < dyBadge) return 'dot';
      }
      const nl = p.x - halfNameW, nr = p.x + halfNameW, nt = p.y, nb = p.y + nameBottomOff;
      const blocked = nl < 0 || nr > width || nb > height ||
        intersects(nl, nt, nr, nb, width - 66, height - 186, width, height) ||
        (stocking
          ? intersects(nl, nt, nr, nb, width - 200, 12, width, 120)
          : intersects(nl, nt, nr, nb, 18, height - 84, 165, height - 34));
      if (blocked) return 'badge';
      for (let other = 0; other < positions.length; other++) {
        if (other === index) continue;
        const q = positions[other];
        if (Math.abs(p.x - q.x) < dxName && Math.abs(p.y - q.y) < dyName) return 'badge';
      }
      return 'name';
    });
  };
  for (const factor of [0.02, 0.1, 0.5, 1, 2, 5]) {
    const region = zoomRegion(INITIAL_REGION, factor);
    for (const stocking of [false, true]) {
      assert.deepEqual(
        markerAppearances(spots, region, 393, 600, stocking),
        reference(spots, region, 393, 600, stocking),
        `factor=${factor} stocking=${stocking}`,
      );
    }
  }
});
