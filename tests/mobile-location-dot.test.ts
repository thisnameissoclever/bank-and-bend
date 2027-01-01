import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocationDotWatch, type DotPosition} from '../mobile/src/location-dot.ts';
import {pointInViewport, project} from '../mobile/src/map-layout.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return {promise, resolve};
}

test('the foreground watch accepts fresh valid positions and clears on stop', async () => {
  let callback!: (position: DotPosition, timestamp: number) => void;
  let error!: () => void;
  let removed = 0;
  const values: (DotPosition | null)[] = [];
  const watcher = createLocationDotWatch({
    permission: async () => true,
    watch: async (position, failure) => { callback = position; error = failure; return {remove: () => { removed++; }}; },
    publish: value => values.push(value), now: () => 100,
  });
  await watcher.start();
  callback({lat: 45, lng: -122}, 99);
  callback({lat: NaN, lng: -122}, 100);
  assert.deepEqual(values, [null]);
  callback({lat: 45, lng: -122}, 100);
  assert.deepEqual(values.at(-1), {lat: 45, lng: -122});
  error();
  assert.equal(removed, 1);
  assert.equal(values.at(-1), null);
  callback({lat: 46, lng: -122}, 101);
  assert.equal(values.at(-1), null);
});

test('a late permission or subscription cannot restart a stopped watch', async () => {
  const permission = deferred<boolean>();
  let starts = 0;
  const watcher = createLocationDotWatch({permission: () => permission.promise,
    watch: async () => { starts++; return {remove() {}}; }, publish() {}, now: () => 100});
  const pending = watcher.start();
  watcher.stop();
  permission.resolve(true);
  await pending;
  assert.equal(starts, 0);

  const subscription = deferred<{remove: () => void}>();
  let removed = 0;
  let callback!: (position: DotPosition, timestamp: number) => void;
  const values: (DotPosition | null)[] = [];
  const late = createLocationDotWatch({permission: async () => true,
    watch: position => { callback = position; return subscription.promise; },
    publish: value => values.push(value), now: () => 100});
  const starting = late.start();
  await Promise.resolve();
  late.stop();
  callback({lat: 45, lng: -122}, 101);
  subscription.resolve({remove: () => { removed++; }});
  await starting;
  assert.equal(removed, 1);
  assert.deepEqual(values, [null, null]);
});

test('permission denial and watch failure clear the position', async () => {
  let allowed = true;
  let callback!: (position: DotPosition, timestamp: number) => void;
  const values: (DotPosition | null)[] = [];
  let removed = 0;
  const watcher = createLocationDotWatch({permission: async () => allowed,
    watch: async position => { callback = position; return {remove: () => { removed++; }}; },
    publish: value => values.push(value), now: () => 100});
  await watcher.start();
  callback({lat: 45, lng: -122}, 100);
  allowed = false;
  await watcher.start();
  assert.equal(removed, 1);
  assert.equal(values.at(-1), null);
  const failed = createLocationDotWatch({permission: async () => true,
    watch: async () => { throw Error('unavailable'); }, publish: value => values.push(value), now: () => 100});
  await failed.start();
  assert.equal(values.at(-1), null);
});

test('native map checks permission without starting an Expo watch and rechecks on resume or locate', async () => {
  let allowed = true;
  let watches = 0;
  let removes = 0;
  const permissions: boolean[] = [];
  const watcher = createLocationDotWatch({
    permission: async () => allowed,
    watch: async () => { watches++; return {remove: () => { removes++; }}; },
    publish() {}, publishPermission: value => permissions.push(value), now: () => 100,
  });
  await watcher.start();
  assert.equal(watches, 1);
  await watcher.start(true);
  assert.equal(removes, 1);
  assert.equal(watches, 1);
  assert.equal(permissions.at(-1), true);
  watcher.stop();
  assert.equal(permissions.at(-1), false);
  allowed = false;
  await watcher.start(true);
  assert.equal(permissions.at(-1), false);
  allowed = true;
  await watcher.start(true);
  assert.equal(permissions.at(-1), true);
  assert.equal(watches, 1);
});

test('late native permission cannot enable the indicator after backgrounding', async () => {
  const permission = deferred<boolean>();
  const permissions: boolean[] = [];
  const watcher = createLocationDotWatch({permission: () => permission.promise,
    watch: async () => { throw Error('unexpected watch'); }, publish() {},
    publishPermission: value => permissions.push(value), now: () => 100});
  const pending = watcher.start(true);
  watcher.stop();
  permission.resolve(true);
  await pending;
  assert.equal(permissions.at(-1), false);
});

test('the offline dot projects the same coordinates as map pins', () => {
  const region = {latitude: 45, longitude: -122, latitudeDelta: 2, longitudeDelta: 4};
  const position = project({lat: 45.5, lng: -121}, region, 400, 200);
  assert.deepEqual(position, {x: 300, y: 50});
  assert.equal(pointInViewport(position, 400, 200), true);
  assert.equal(pointInViewport(project({lat: 48, lng: -121}, region, 400, 200), 400, 200), false);
});
