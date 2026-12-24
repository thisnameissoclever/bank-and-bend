import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {createAccountRuntime, type AccountChange} from '../mobile/src/account-runtime.ts';
import type {AccountSession, Favorite} from '../mobile/src/account-favorites.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return {promise, resolve};
}
function fixture() {
  let current: AccountSession | null = null;
  let listener: ((change: AccountChange) => void) | undefined;
  let signal: AbortSignal | undefined;
  let response = deferred<'success' | 'cancelled'>();
  const writes: Array<{user: string; spot: string}> = [];
  let reads = 0;
  let load: Promise<Favorite[]> = Promise.resolve([]);
  let save: ((spotId: string, favorite: boolean, revision: number) => Promise<Favorite>) | undefined;
  const calls: string[] = [];
  const permission = (name: string) => ({async read() { calls.push(name); return {granted: true, canAskAgain: false}; }, async request() { throw Error('unexpected request'); }});
  const runtime = createAccountRuntime({
    store: {async getItem() { return null; }, async setItem() { calls.push('save'); }},
    foregroundLocation: permission('location'), notifications: permission('notifications'),
    authentication: {email: async (_mode, _email, _password, s) => { signal = s; return response.promise; }, provider: async (_provider, _mode, s) => { signal = s; return response.promise; }, async recover() {}, onError() { throw Error('unexpected account error'); }},
    getSession: () => current,
    subscribeSession: next => { listener = next; return () => { listener = undefined; }; },
    createFavoriteClient: getSession => ({
      async getFavorites() { reads++; return load; },
      async saveFavorite(spotId, favorite, revision) { const user = getSession()?.userId; assert.ok(user); writes.push({user, spot: spotId}); return save ? save(spotId, favorite, revision) : {spotId, favorite, revision: revision + 1}; },
    }),
    onFirstLaunchError() { throw Error('unexpected launch error'); }, onFavoriteError() { throw Error('unexpected favorite error'); },
  });
  return {runtime, writes, calls, reads: () => reads,
    change(session: AccountSession | null, own = false) { current = session; listener?.({session, operation: own ? signal : undefined}); },
    finish(result: 'success' | 'cancelled') { response.resolve(result); },
    setLoad(next: Promise<Favorite[]>) { load = next; },
    setSave(next: typeof save) { save = next; },
  };
}
const user = {userId: 'a', accessToken: 'token-a'};

test('guest first launch asks both permissions and saves completion', async () => {
  const f = fixture();
  await f.runtime.firstLaunchSession.initialize();
  assert.equal(f.runtime.firstLaunchSession.getState(), 'choice');
  await f.runtime.firstLaunchSession.choose('guest');
  assert.equal(f.runtime.firstLaunchSession.getState(), 'complete');
  assert.deepEqual(f.calls, ['location', 'notifications', 'save']);
});

test('form-owned session notification preserves favorite save', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.change(user, true);
  assert.equal(f.reads(), 0);
  f.finish('success'); await submit; await auth;
  assert.deepEqual(f.writes, [{user: 'a', spot: 'lake'}]);
  assert.equal(f.reads(), 1);
  assert.equal(favorite.getState().saved, true);
});

test('canceling account form cancels the pending favorite', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.runtime.accountSession.cancel(); f.change(user); f.finish('success');
  await submit; await auth;
  assert.deepEqual(f.writes, []);
});

test('unrelated account change cancels the pending favorite, including logout', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.change(user); f.change(null); f.finish('success');
  await submit; await auth;
  assert.deepEqual(f.writes, []);
  assert.equal(favorite.getState().saved, false);
});

test('replacement after a form-owned sign-in cancels the pending favorite', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.change(user, true);
  f.change({userId: 'b', accessToken: 'token-b'});
  f.finish('success'); await submit; await auth;
  assert.deepEqual(f.writes, []);
});

test('switching spots cancels the old sign-in and pending favorite', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.runtime.selectSpot('river');
  f.change(user, true); f.finish('success'); await submit; await auth;
  assert.deepEqual(f.writes, []);
});

test('switching spots while loading ignores the old response', async () => {
  const f = fixture(); f.change(user); const pending = deferred<Favorite[]>(); f.setLoad(pending.promise);
  const old = f.runtime.selectSpot('lake')!; const loading = old.refresh();
  const next = f.runtime.selectSpot('river')!;
  pending.resolve([{spotId: 'lake', favorite: true, revision: 1}]); await loading;
  assert.equal(old.getState().saved, false);
  assert.equal(next.getState().loaded, false);
  assert.deepEqual(f.writes, []);
});

test('dispose cancels form and ignores later authentication completion', async () => {
  const f = fixture(); const favorite = f.runtime.selectSpot('lake')!;
  await favorite.refresh(); await favorite.save();
  const auth = favorite.authenticate('login');
  const submit = f.runtime.accountSession.submit('a@example.com', 'password');
  f.runtime.dispose(); f.change(user, true); f.finish('success');
  await submit; await auth;
  assert.deepEqual(f.writes, []);
  assert.equal(f.runtime.selectSpot('river'), null);
});


test('logout discards a pending account favorites response', async () => {
  const f = fixture();
  const pending = deferred<Favorite[]>();
  f.setLoad(pending.promise);
  f.change(user);
  f.change(null);
  pending.resolve([{spotId: 'lake', favorite: true, revision: 1}]);
  await pending.promise;
  await Promise.resolve();
  assert.equal(f.runtime.getFavorites().available, false);
  assert.deepEqual(f.runtime.getFavorites().journal, {});
  f.runtime.dispose();
});


test('a pending list read cannot undo a completed favorite write', async () => {
  const f = fixture(); f.change(user); await f.runtime.refreshFavorites();
  const spot = f.runtime.selectSpot('lake')!; await spot.refresh();
  const pending = deferred<Favorite[]>(); f.setLoad(pending.promise);
  const refresh = f.runtime.refreshFavorites();
  await spot.save();
  pending.resolve([{spotId: 'lake', favorite: false, revision: 0}]);
  await refresh;
  assert.equal(f.runtime.getFavorites().journal.lake.favorite, true);
  assert.equal(f.runtime.getFavorites().journal.lake.revision, 1);
  f.runtime.dispose();
});

test('an older save response cannot replace a newer revision', async () => {
  const f = fixture(); f.change(user); await f.runtime.refreshFavorites();
  const first = f.runtime.selectSpot('lake')!; await first.refresh();
  const saves: Array<ReturnType<typeof deferred<Favorite>>> = [];
  f.setSave(() => { const response = deferred<Favorite>(); saves.push(response); return response.promise; });
  const one = first.save();
  const second = f.runtime.selectSpot('lake2')!; await second.refresh();
  const third = f.runtime.selectSpot('lake')!; await third.refresh();
  const two = third.save();
  saves[1].resolve({spotId: 'lake', favorite: true, revision: 2}); await two;
  saves[0].resolve({spotId: 'lake', favorite: false, revision: 1}); await one;
  assert.equal(f.runtime.getFavorites().journal.lake.revision, 2);
  assert.equal(f.runtime.getFavorites().journal.lake.favorite, true);
  f.runtime.dispose();
});

test('token refresh preserves records while account change clears them', async () => {
  const f = fixture(); f.setLoad(Promise.resolve([{spotId: 'lake', favorite: true, revision: 3}]));
  f.change(user); await f.runtime.refreshFavorites();
  const pending = deferred<Favorite[]>(); f.setLoad(pending.promise);
  f.change({userId: 'a', accessToken: 'token-new'});
  assert.equal(f.runtime.getFavorites().journal.lake.favorite, true);
  const other = deferred<Favorite[]>(); f.setLoad(other.promise);
  f.change({userId: 'b', accessToken: 'token-b'});
  assert.equal(f.runtime.getFavorites().available, false);
  assert.deepEqual(f.runtime.getFavorites().journal, {});
  other.resolve([{spotId: 'river', favorite: true, revision: 1}]);
  await f.runtime.refreshFavorites();
  pending.resolve([{spotId: 'lake', favorite: true, revision: 3}]);
  await pending.promise; await Promise.resolve();
  assert.equal(f.runtime.getFavorites().journal.lake, undefined);
  assert.equal(f.runtime.getFavorites().journal.river.favorite, true);
  f.runtime.dispose();
});
