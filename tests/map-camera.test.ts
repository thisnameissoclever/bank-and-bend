import {test} from 'node:test';
import assert from 'node:assert/strict';
import {driveRegion, fitResults, localRegion, nearbyRegion, nativeReachedTarget, resizeSelectedRegion, selectedVisible, usefulSavedRegion} from '../mobile/src/map-camera.ts';
import {project} from '../mobile/src/map-layout.ts';
const phone = {width: 390, height: 490};
const origin = {lat: 45.6, lng: -122.6};
const points = [{id: 'a', lat: 45.61, lng: -122.61}, {id: 'b', lat: 45.7, lng: -122.5}];

test('fits every result with room for controls at phone and wide sizes', () => {
  for (const size of [phone, {width: 720, height: 400}]) {
    const region = fitResults(points, size)!;
    for (const point of points) {
      const p = project(point, region, size.width, size.height);
      assert.ok(p.x >= 49 && p.x <= size.width - 49);
      assert.ok(p.y >= 74 && p.y <= size.height - 74);
    }
  }
  assert.equal(fitResults(points, {width: 0, height: 10}), null);
  assert.equal(fitResults([], phone), null);
  const single = fitResults([{id: 'distant', lat: 47, lng: -121}], phone)!;
  assert.equal(single.latitude, 47);
  assert.equal(single.longitude, -121);
  assert.ok(single.latitudeDelta < 0.1);
});

test('drive range uses direct-distance radius and respects map aspect ratio', () => {
  const region = driveRegion(origin, 60, phone)!;
  const latRadius = 30 / 69;
  const lngRadius = latRadius / Math.cos(origin.lat * Math.PI / 180);
  assert.ok(selectedVisible({id: 'north', lat: origin.lat + latRadius, lng: origin.lng}, region, phone));
  assert.ok(selectedVisible({id: 'east', lat: origin.lat, lng: origin.lng + lngRadius}, region, phone));
  assert.equal(driveRegion(origin, 0, phone), null);
});

test('startup prefers nearby spots and preserves useful local saved regions', () => {
  const distant = {id: 'far', lat: 48, lng: -120};
  const region = nearbyRegion(origin, [...points, distant], phone)!;
  assert.ok(region.latitudeDelta < 0.5);
  assert.equal(usefulSavedRegion(region), true);
  assert.equal(usefulSavedRegion({...region, latitudeDelta: 1.2}), false);
  assert.deepEqual(nearbyRegion(origin, [distant], phone), localRegion(origin, phone));
});

test('selected spot visibility accounts for margins after a resize', () => {
  const region = localRegion(origin, phone)!;
  assert.equal(selectedVisible({id: 'a', ...origin}, region, phone), true);
  assert.equal(selectedVisible({id: 'b', lat: 47, lng: -122}, region, phone), false);
});


test('selected camera uses the resized map when a focus request precedes layout', () => {
  const spot = {id: 'selected', ...origin};
  const oldSize = {width: 390, height: 180};
  const oldRegion = localRegion(spot, oldSize)!;
  const resized = resizeSelectedRegion(spot, oldRegion, phone, {...oldSize, kind: 'focus'})!;
  assert.deepEqual(resized, localRegion(spot, phone));
  assert.notEqual(resized.longitudeDelta, oldRegion.longitudeDelta);
  assert.equal(resizeSelectedRegion(spot, resized, phone, {...phone, kind: 'focus'}), null);
});

test('native handoff accepts its target center when the provider adjusts zoom for layout', () => {
  const target = localRegion(origin, phone)!;
  assert.equal(nativeReachedTarget({...target, latitudeDelta: target.latitudeDelta * 1.5}, target), true);
  assert.equal(nativeReachedTarget({...target, latitude: target.latitude + target.latitudeDelta}, target), false);
});


test('manual intervention cancels resize centering after a spot is panned offscreen', () => {
  const spot = {id: 'selected', ...origin};
  const panned = {...localRegion(spot, phone)!, latitude: origin.lat + 1};
  const resized = {width: 390, height: 180};
  assert.equal(resizeSelectedRegion(spot, panned, resized, null), null);
  const pendingPreview = {...phone, kind: 'ensure' as const};
  assert.equal(resizeSelectedRegion(spot, panned, resized, pendingPreview)?.latitude, origin.lat);
});
