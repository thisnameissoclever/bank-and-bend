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

test('storage failure and a rejected permission request do not trap a guest', async () => {
  const {actions} = setup();
  actions.requestPermissions = async () => { throw new Error('unavailable'); };
  const flow = createFirstLaunchFlow({
    async getItem() { throw new Error('storage unavailable'); },
    async setItem() { throw new Error('storage unavailable'); },
  }, actions);
  await flow.initialize();
  assert.equal(flow.getState(), 'choice');
  await flow.choose('guest');
  assert.equal(flow.getState(), 'complete');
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
