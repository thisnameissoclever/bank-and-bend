import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createMobileFavoriteController, type AccountSession, type Favorite} from '../mobile/src/account-favorites.ts';

function setup() {
  let session: AccountSession | null = null;
  let saved: Favorite[] = [];
  const writes: Array<[boolean, number]> = [];
  const client = {
    async getFavorites() { return saved; },
    async saveFavorite(spotId: string, favorite: boolean, revision: number) { writes.push([favorite, revision]); const item = {spotId, favorite, revision: revision + 1}; saved = [item]; return item; },
  };
  const controller = createMobileFavoriteController('lake', {getSession: () => session, client, async logIn() { session = {userId: 'a', accessToken: 'token'}; return 'success'; }, async signUp() { return 'cancelled'; }, onError() {}});
  return {controller, writes, setSession(value: AccountSession | null) { session = value; }, setSaved(value: Favorite[]) { saved = value; }};
}

test('guest cancellation does not save, login saves once', async () => {
  const {controller, writes} = setup();
  await controller.refresh();
  await controller.save();
  assert.equal(controller.getState().prompt, true);
  controller.cancel();
  assert.equal(writes.length, 0);
  await controller.save();
  await controller.authenticate('login');
  assert.deepEqual(writes, [[true, 0]]);
  assert.equal(controller.getState().saved, true);
  await controller.remove();
  assert.deepEqual(writes, [[true, 0], [false, 1]]);
});

test('existing revision and account changes are refreshed before writing', async () => {
  const {controller, writes, setSession, setSaved} = setup();
  setSession({userId: 'a', accessToken: 'first'});
  setSaved([{spotId: 'lake', favorite: true, revision: 7}]);
  await controller.refresh();
  await controller.remove();
  assert.deepEqual(writes, [[false, 7]]);
  setSession({userId: 'b', accessToken: 'second'});
  await controller.save();
  assert.deepEqual(writes, [[false, 7]]);
});

test('cancel invalidates pending login and repeated login is ignored', async () => {
  let session: AccountSession | null = null;
  let resolve!: (value: 'success') => void;
  let logins = 0;
  let writes = 0;
  const controller = createMobileFavoriteController('lake', {getSession: () => session, logIn: () => { logins++; return new Promise(done => { resolve = done; }); }, async signUp() { return 'cancelled'; }, onError() {}, client: {async getFavorites() { return []; }, async saveFavorite(spotId, favorite, revision) { writes++; return {spotId, favorite, revision: revision + 1}; }}});
  await controller.refresh(); await controller.save();
  const pending = controller.authenticate('login');
  await controller.authenticate('login');
  controller.cancel();
  session = {userId: 'a', accessToken: 'token'};
  resolve('success'); await pending;
  assert.equal(logins, 1); assert.equal(writes, 0);
});

test('authentication saves only once and leaves an existing favorite unchanged', async () => {
  let session: AccountSession | null = null;
  let records: Favorite[] = [];
  let writes = 0;
  const controller = createMobileFavoriteController('lake', {
    getSession: () => session,
    async logIn() { session = {userId: 'a', accessToken: 'token'}; return 'success'; },
    async signUp() { return 'cancelled'; }, onError() {},
    client: {async getFavorites() { return records; }, async saveFavorite(spotId, favorite, revision) { writes++; return {spotId, favorite, revision: revision + 1}; }},
  });
  controller.subscribe(state => { if (state.loaded && state.busy) void controller.save(); });
  await controller.refresh(); await controller.save(); await controller.authenticate('login');
  assert.equal(writes, 1);
  session = null;
  records = [{spotId: 'lake', favorite: true, revision: 4}];
  await controller.refresh(); await controller.save(); await controller.authenticate('login');
  assert.equal(writes, 1);
  assert.equal(controller.getState().busy, false);
});

test('replacing the account during authentication load cannot save to the replacement', async () => {
  let session: AccountSession | null = null;
  let resolve!: (value: Favorite[]) => void;
  let loads = 0;
  let writes = 0;
  const controller = createMobileFavoriteController('lake', {
    getSession: () => session,
    async logIn() { session = {userId: 'a', accessToken: 'one'}; return 'success'; },
    async signUp() { return 'cancelled'; }, onError() {},
    client: {getFavorites() { loads++; return loads === 1 ? new Promise(done => { resolve = done; }) : Promise.resolve([]); }, async saveFavorite(spotId, favorite, revision) { writes++; return {spotId, favorite, revision: revision + 1}; }},
  });
  await controller.refresh(); await controller.save();
  const pending = controller.authenticate('login');
  await Promise.resolve();
  session = {userId: 'b', accessToken: 'two'};
  resolve([]); await pending;
  assert.equal(writes, 0);
  assert.equal(controller.getState().loaded, true);
});

test('save retries a failed read and cancellation invalidates an outstanding load', async () => {
  let session: AccountSession | null = {userId: 'a', accessToken: 'token'};
  let loads = 0;
  let writes = 0;
  let resolve!: (value: Favorite[]) => void;
  const controller = createMobileFavoriteController('lake', {
    getSession: () => session, async logIn() { return 'cancelled'; }, async signUp() { return 'cancelled'; }, onError() {},
    client: {getFavorites() { loads++; if (loads === 1) return Promise.reject(new Error('offline')); if (loads === 3) return new Promise(done => { resolve = done; }); return Promise.resolve([]); }, async saveFavorite(spotId, favorite, revision) { writes++; return {spotId, favorite, revision: revision + 1}; }},
  });
  await controller.refresh();
  assert.equal(controller.getState().loaded, false);
  await controller.save();
  assert.equal(writes, 1);
  const pending = controller.refresh();
  controller.cancel();
  session = null;
  resolve([]); await pending;
  assert.equal(controller.getState().loaded, false);
  assert.equal(writes, 1);
});

test('cancelling save while its initial refresh is in flight never writes or prompts', async () => {
  let session: AccountSession | null = {userId: 'a', accessToken: 'token'};
  let loads = 0;
  let writes = 0;
  let resolve!: (value: Favorite[]) => void;
  const controller = createMobileFavoriteController('lake', {
    getSession: () => session, async logIn() { return 'cancelled'; }, async signUp() { return 'cancelled'; }, onError() {},
    client: {
      getFavorites() { loads++; return loads === 1 ? Promise.reject(new Error('offline')) : new Promise(done => { resolve = done; }); },
      async saveFavorite(spotId, favorite, revision) { writes++; return {spotId, favorite, revision: revision + 1}; },
    },
  });
  await controller.refresh();
  assert.equal(controller.getState().loaded, false);
  const saving = controller.save();
  controller.cancel();
  session = null;
  await controller.refresh();
  resolve([]);
  await saving;
  assert.equal(writes, 0);
  assert.equal(controller.getState().prompt, false);
});
