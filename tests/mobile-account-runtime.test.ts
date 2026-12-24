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
      async saveFavorite(spotId, favorite, revision) { const user = getSession()?.userId; assert.ok(user); writes.push({user, spot: spotId}); return {spotId, favorite, revision: revision + 1}; },
    }),
    onFirstLaunchError() { throw Error('unexpected launch error'); }, onFavoriteError() { throw Error('unexpected favorite error'); },
  });
  return {runtime, writes, calls, reads: () => reads,
    change(session: AccountSession | null, own = false) { current = session; listener?.({session, operation: own ? signal : undefined}); },
    finish(result: 'success' | 'cancelled') { response.resolve(result); },
    setLoad(next: Promise<Favorite[]>) { load = next; },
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
