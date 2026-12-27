import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectNative, type NativeProjection} from '../mobile/src/map-projection.ts';

const corners = [{x: 0, y: 0}, {x: 400, y: 0}, {x: 0, y: 800}, {x: 400, y: 800}] as NativeProjection['corners'];
const bounds = {northEast: {latitude: 50, longitude: -120}, southWest: {latitude: 40, longitude: -130}};
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test('native projection matches calibrated corners and uses Mercator latitude', () => {
  const projection = {bounds, corners};
  assert.deepEqual(projectNative({lat: 50, lng: -130}, projection), corners[0]);
  assert.deepEqual(projectNative({lat: 40, lng: -120}, projection), corners[3]);
  const center = projectNative({lat: 45, lng: -125}, projection)!;
  near(center.x, 200);
  assert.ok(center.y > 400);
});

test('native projection handles a rotated and tilted camera', () => {
  const perspective = [{x: 20, y: 10}, {x: 350, y: 30}, {x: -20, y: 700}, {x: 420, y: 760}] as NativeProjection['corners'];
  const projection = {bounds, corners: perspective};
  const points = [{lat: 50, lng: -130}, {lat: 50, lng: -120}, {lat: 40, lng: -130}, {lat: 40, lng: -120}];
  points.forEach((point, i) => { const actual = projectNative(point, projection)!; near(actual.x, perspective[i].x); near(actual.y, perspective[i].y); });
});

test('native projection crosses the antimeridian and rejects degenerate input', () => {
  const projection = {bounds: {northEast: {latitude: 10, longitude: -170}, southWest: {latitude: -10, longitude: 170}}, corners};
  near(projectNative({lat: 0, lng: 180}, projection)!.x, 200);
  assert.equal(projectNative({lat: 0, lng: 180}, {...projection, corners: [corners[0], corners[0], corners[0], corners[0]]}), null);
});
