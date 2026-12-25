import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createFirstLaunchFlow, createFirstLaunchSession, type FirstLaunchStore} from '../mobile/src/first-launch.ts';
import {createOnboardingPermissions, type OnboardingPermissionAdapter} from '../mobile/src/onboarding-permissions.ts';

const granted = {granted: true, canAskAgain: true};
const askable = {granted: false, canAskAgain: true};
const restricted = {granted: false, canAskAgain: false};

function adapter(initial = askable, result = granted): OnboardingPermissionAdapter {
  return {async read() { return initial; }, async request() { return result; }};
}

test('pre-grants and restricted permissions never prompt', async () => {
  let prompts = 0;
  const noPrompt = async () => { prompts++; return granted; };
  const request = createOnboardingPermissions({
    foregroundLocation: {...adapter(granted), request: noPrompt},
    notifications: {...adapter(restricted), request: noPrompt},
  });
  assert.deepEqual(await request(), {foregroundLocation: 'granted', notifications: 'declined'});
  assert.equal(prompts, 0);
});

test('a denial or error does not prevent the next permission', async () => {
  const declined = createOnboardingPermissions({foregroundLocation: adapter(askable, restricted), notifications: adapter()});
  assert.deepEqual(await declined(), {foregroundLocation: 'declined', notifications: 'granted'});
  let notificationPrompts = 0;
  const failed = createOnboardingPermissions({
    foregroundLocation: {...adapter(), async read() { throw new Error('unavailable'); }},
    notifications: {...adapter(), async request() { notificationPrompts++; throw new Error('unavailable'); }},
  });
  assert.deepEqual(await failed(), {foregroundLocation: 'unavailable', notifications: 'unavailable'});
  await failed();
  assert.equal(notificationPrompts, 1);
});

test('concurrent calls share one run and prompts are serialized', async () => {
  const calls: string[] = [];
  let finish!: (value: typeof granted) => void;
  const request = createOnboardingPermissions({
    foregroundLocation: {async read() { calls.push('location read'); return askable; }, request() {
      calls.push('location prompt'); return new Promise(resolve => { finish = resolve; });
    }},
    notifications: {async read() { calls.push('notification read'); return askable; }, async request() {
      calls.push('notification prompt'); return granted;
    }},
  });
  const first = request();
  const second = request();
  assert.equal(first, second);
  await Promise.resolve();
  assert.deepEqual(calls, ['location read', 'location prompt']);
  finish(granted);
  assert.deepEqual(await first, {foregroundLocation: 'granted', notifications: 'granted'});
  assert.deepEqual(calls, ['location read', 'location prompt', 'notification read', 'notification prompt']);
});

test('guest continues offline after permission errors and remount does not prompt', async () => {
  const values = new Map<string, string>();
  const store: FirstLaunchStore = {
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
  };
  let prompts = 0;
  const requestPermissions = createOnboardingPermissions({
    foregroundLocation: {...adapter(), async request() { prompts++; throw new Error('offline'); }},
    notifications: {...adapter(), async request() { prompts++; return restricted; }},
  });
  const actions = {async signUp() { return 'success' as const; }, async logIn() { return 'success' as const; }, requestPermissions};
  const flow = createFirstLaunchFlow(store, actions);
  await flow.initialize();
  await flow.choose('guest');
  assert.equal(flow.getState(), 'complete');
  const reopened = createFirstLaunchFlow(store, actions);
  await reopened.initialize();
  await reopened.choose('guest');
  assert.equal(reopened.getState(), 'complete');
  assert.equal(prompts, 2);
});

for (const choice of ['signup', 'login'] as const) {
  test(`${choice} prompts only after successful authentication`, async () => {
    let prompts = 0;
    let outcome: 'success' | 'cancelled' | 'error' = 'cancelled';
    const auth = async () => { if (outcome === 'error') throw new Error('offline'); return outcome; };
    const store: FirstLaunchStore = {async getItem() { return null; }, async setItem() {}};
    const requestPermissions = createOnboardingPermissions({
      foregroundLocation: {...adapter(), async request() { prompts++; return granted; }},
      notifications: {...adapter(), async request() { prompts++; return granted; }},
    });
    const flow = createFirstLaunchFlow(store, {signUp: auth, logIn: auth, requestPermissions});
    await flow.initialize();
    await flow.choose(choice);
    outcome = 'error';
    await assert.rejects(flow.choose(choice), /offline/);
    assert.equal(prompts, 0);
    outcome = 'success';
    await flow.choose(choice);
    assert.equal(prompts, 2);
    assert.equal(flow.getState(), 'complete');
  });
}

test('session survives remount during each serialized permission prompt', async () => {
  const values = new Map<string, string>();
  const store: FirstLaunchStore = {
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
  };
  const calls: string[] = [];
  let finishLocation!: (value: typeof granted) => void;
  let finishNotifications!: (value: typeof granted) => void;
  let notificationStarted!: () => void;
  const notificationPending = new Promise<void>(resolve => { notificationStarted = resolve; });
  const requestPermissions = createOnboardingPermissions({
    foregroundLocation: {async read() { return askable; }, request() {
      calls.push('location'); return new Promise(resolve => { finishLocation = resolve; });
    }},
    notifications: {async read() { return askable; }, request() {
      calls.push('notifications'); notificationStarted(); return new Promise(resolve => { finishNotifications = resolve; });
    }},
  });
  const session = createFirstLaunchSession(store, {
    async signUp() { return 'success'; }, async logIn() { return 'success'; }, requestPermissions,
  }, () => {});
  await session.initialize();
  let unsubscribe = session.subscribe(() => {});
  const selection = session.choose('guest');
  await Promise.resolve();
  unsubscribe();
  unsubscribe = session.subscribe(() => {});
  await session.initialize();
  await session.choose('guest');
  assert.deepEqual(calls, ['location']);
  finishLocation(granted);
  await notificationPending;
  unsubscribe();
  unsubscribe = session.subscribe(() => {});
  await session.initialize();
  await session.choose('guest');
  assert.deepEqual(calls, ['location', 'notifications']);
  finishNotifications(granted);
  await selection;
  assert.equal(session.getState(), 'complete');
  unsubscribe();
});
