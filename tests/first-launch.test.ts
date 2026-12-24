import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createFirstLaunchFlow, FIRST_LAUNCH_KEY, type FirstLaunchActions, type FirstLaunchStore} from '../mobile/src/first-launch.ts';

function setup() {
  const values = new Map<string, string>();
  const store: FirstLaunchStore = {
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
  };
  let permissions = 0;
  const actions: FirstLaunchActions = {
    async signUp() { return 'success'; },
    async logIn() { return 'success'; },
    async requestPermissions() { permissions++; return 'denied'; },
  };
  return {values, store, actions, permissions: () => permissions};
}

test('guest completes offline, survives permission denial, and remount reads local completion', async () => {
  const {store, actions, values, permissions} = setup();
  actions.signUp = actions.logIn = async () => { throw new Error('network unavailable'); };
  const flow = createFirstLaunchFlow(store, actions);
  assert.equal(flow.getState(), 'loading');
  await flow.initialize();
  assert.equal(flow.getState(), 'choice');
  await flow.choose('guest');
  assert.equal(flow.getState(), 'complete');
  assert.equal(permissions(), 1);
  assert.equal(values.get(FIRST_LAUNCH_KEY), '1');
  const reopened = createFirstLaunchFlow(store, actions);
  assert.equal(reopened.getState(), 'loading');
  await reopened.initialize();
  assert.equal(reopened.getState(), 'complete');
  assert.equal(permissions(), 1);
});

for (const choice of ['signup', 'login'] as const) {
  test(`${choice} completes after successful authentication and permissions`, async () => {
    const {store, actions, permissions} = setup();
    let calls = 0;
    actions[choice === 'signup' ? 'signUp' : 'logIn'] = async () => { calls++; return 'success'; };
    const flow = createFirstLaunchFlow(store, actions);
    await flow.initialize();
    await flow.choose(choice);
    assert.equal(calls, 1);
    assert.equal(permissions(), 1);
    assert.equal(flow.getState(), 'complete');
  });
  test(`${choice} cancellation returns to choice without storing completion`, async () => {
    const {store, actions, values, permissions} = setup();
    actions[choice === 'signup' ? 'signUp' : 'logIn'] = async () => 'cancelled';
    const flow = createFirstLaunchFlow(store, actions);
    await flow.initialize();
    await flow.choose(choice);
    assert.equal(flow.getState(), 'choice');
    assert.equal(values.size, 0);
    assert.equal(permissions(), 0);
  });
}

test('duplicate taps do not start a second flow while authentication or permissions are pending', async () => {
  const {store, actions, permissions} = setup();
  let finish!: (value: 'success') => void;
  let calls = 0;
  actions.signUp = () => { calls++; return new Promise((resolve) => { finish = resolve; }); };
  const flow = createFirstLaunchFlow(store, actions);
  await flow.initialize();
  const first = flow.choose('signup');
  await flow.choose('guest');
  assert.equal(flow.getState(), 'working');
  assert.equal(calls, 1);
  finish('success');
  await first;
  assert.equal(permissions(), 1);
  assert.equal(flow.getState(), 'complete');
});

test('unreadable completion opens the map without prompting or writing', async () => {
  const {actions, permissions} = setup();
  let writes = 0;
  const flow = createFirstLaunchFlow({
    async getItem() { throw new Error('storage unavailable'); },
    async setItem() { writes++; },
  }, actions);
  await flow.initialize();
  await flow.choose('guest');
  await flow.retryCompletion();
  assert.equal(flow.getState(), 'complete');
  assert.equal(permissions(), 0);
  assert.equal(writes, 0);
});

test('rejected optional permission still completes a fresh install', async () => {
  const {store, actions} = setup();
  actions.requestPermissions = async () => { throw new Error('unavailable'); };
  const flow = createFirstLaunchFlow(store, actions);
  await flow.initialize();
  await flow.choose('guest');
  assert.equal(flow.getState(), 'complete');
});

test('failed completion writes reconcile and retry without repeating permissions', async () => {
  for (const mode of ['transient', 'committed', 'persistent'] as const) {
    const {actions, permissions} = setup();
    let value: string | null = null;
    let writes = 0;
    let available = mode !== 'persistent';
    const store: FirstLaunchStore = {
      async getItem() { return value; },
      async setItem(_key, next) {
        writes++;
        if (mode === 'committed' && writes === 1) { value = next; throw new Error('lost response'); }
        if (!available || (mode === 'transient' && writes === 1)) throw new Error('unavailable');
        value = next;
      },
    };
    const flow = createFirstLaunchFlow(store, actions);
    await flow.initialize();
    await flow.choose('guest');
    await flow.retryCompletion();
    assert.equal(flow.getState(), 'complete');
    if (mode === 'persistent') {
      assert.equal(value, null);
      available = true;
      await Promise.all([flow.retryCompletion(), flow.retryCompletion()]);
    }
    assert.equal(value, '1');
    assert.equal(permissions(), 1);
    assert.equal(writes, mode === 'committed' ? 1 : mode === 'transient' ? 2 : 3);
    const reopened = createFirstLaunchFlow(store, actions);
    await reopened.initialize();
    assert.equal(reopened.getState(), 'complete');
    assert.equal(permissions(), 1);
  }
});

test('a pending permission request holds the single-flight lock', async () => {
  const {store, actions} = setup();
  let finish!: () => void;
  let requests = 0;
  actions.requestPermissions = () => { requests++; return new Promise<void>((resolve) => { finish = resolve; }); };
  const flow = createFirstLaunchFlow(store, actions);
  await flow.initialize();
  const first = flow.choose('guest');
  await flow.choose('guest');
  assert.equal(requests, 1);
  assert.equal(flow.getState(), 'working');
  finish();
  await first;
  assert.equal(flow.getState(), 'complete');
});

test('authentication errors return to choice and are reported to the caller', async () => {
  const {store, actions, values} = setup();
  actions.logIn = async () => { throw new Error('offline'); };
  const flow = createFirstLaunchFlow(store, actions);
  await flow.initialize();
  await assert.rejects(flow.choose('login'), /offline/);
  assert.equal(flow.getState(), 'choice');
  assert.equal(values.size, 0);
});


test('remount shares failed persistence and recovers on resume', async () => {
  let value: string | null = null;
  let writes = 0;
  let available = false;
  const store: FirstLaunchStore = {
    async getItem() { return value; },
    async setItem(_key, next) { writes++; if (!available) throw new Error('unavailable'); value = next; },
  };
  const {actions, permissions} = setup();
  const first = createFirstLaunchFlow(store, actions);
  await first.initialize();
  await first.choose('guest');
  await first.retryCompletion();
  const reopened = createFirstLaunchFlow(store, actions);
  await reopened.initialize();
  assert.equal(reopened.getState(), 'complete');
  available = true;
  await reopened.retryCompletion();
  assert.equal(value, '1');
  assert.equal(writes, 3);
  assert.equal(permissions(), 1);
});

test('remount during a pending write shares the operation and isolates other stores', async () => {
  let finish!: () => void;
  let writes = 0;
  const store: FirstLaunchStore = {
    async getItem() { return null; },
    setItem() { writes++; return new Promise<void>(resolve => { finish = resolve; }); },
  };
  const {actions, permissions} = setup();
  const first = createFirstLaunchFlow(store, actions);
  await first.initialize();
  await first.choose('guest');
  const reopened = createFirstLaunchFlow(store, actions);
  await reopened.initialize();
  assert.equal(reopened.getState(), 'complete');
  const retry = reopened.retryCompletion();
  const other = createFirstLaunchFlow({async getItem() { return null; }, async setItem() {}}, actions);
  await other.initialize();
  assert.equal(other.getState(), 'choice');
  assert.equal(writes, 1);
  finish();
  await retry;
  assert.equal(permissions(), 1);
});
