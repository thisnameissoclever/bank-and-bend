import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createAccountFormSession, type AccountCallbacks, type AccountResult} from '../mobile/src/account-form.ts';

function setup() {
  const calls: string[] = [];
  const errors: string[] = [];
  const callbacks: AccountCallbacks = {
    async email(mode) { calls.push(mode); return 'success'; },
    async provider(provider) { calls.push(provider); return 'success'; },
    async recover() { calls.push('recovery'); },
    onError(operation) { errors.push(operation); },
  };
  return {callbacks, calls, errors};
}

test('presented account session completes once and supports detached first-launch callbacks', async () => {
  const {callbacks, calls} = setup();
  const session = createAccountFormSession(callbacks);
  const login = session.logIn;
  const result = login();
  assert.deepEqual(session.getState(), {mode: 'login', busy: false});
  await session.submit('  angler@example.test ', 'secret');
  assert.equal(await result, 'success');
  assert.deepEqual(calls, ['login']);
  assert.equal(session.getState(), null);
});

test('empty fields and repeated submissions do not start authentication', async () => {
  const {callbacks, calls} = setup();
  let finish!: (result: AccountResult) => void;
  callbacks.email = () => { calls.push('email'); return new Promise(resolve => { finish = resolve; }); };
  const session = createAccountFormSession(callbacks);
  const result = session.signUp();
  await session.submit(' ', 'secret');
  await session.submit('a@example.test', '');
  assert.deepEqual(calls, []);
  const pending = session.submit('a@example.test', 'secret');
  await session.submit('a@example.test', 'secret');
  await session.provider('google');
  assert.deepEqual(calls, ['email']);
  finish('success');
  await pending;
  assert.equal(await result, 'success');
});

test('cancel releases choice and an old result cannot complete a new presentation', async () => {
  const {callbacks} = setup();
  let finish!: (result: AccountResult) => void;
  let signal!: AbortSignal;
  callbacks.provider = (_provider, _mode, abortSignal) => { signal = abortSignal; return new Promise(resolve => { finish = resolve; }); };
  const session = createAccountFormSession(callbacks);
  const first = session.logIn();
  const pending = session.provider('google');
  session.cancel();
  assert.equal(signal.aborted, true);
  assert.equal(await first, 'cancelled');
  const second = session.signUp();
  finish('success');
  await pending;
  assert.deepEqual(session.getState(), {mode: 'signup', busy: false});
  session.cancel();
  assert.equal(await second, 'cancelled');
});

test('provider cancellation and recovery leave the session open; switch changes mode', async () => {
  const {callbacks, calls} = setup();
  callbacks.provider = async () => 'cancelled';
  const session = createAccountFormSession(callbacks);
  const result = session.logIn();
  await session.provider('google');
  await session.recover('a@example.test');
  assert.deepEqual(calls, ['recovery']);
  session.switchMode();
  assert.deepEqual(session.getState(), {mode: 'signup', busy: false});
  session.cancel();
  assert.equal(await result, 'cancelled');
});

test('errors expose only the operation, never credentials or thrown messages', async () => {
  const {callbacks, errors} = setup();
  callbacks.email = async () => { throw new Error('secret password in backend error'); };
  const session = createAccountFormSession(callbacks);
  const states: unknown[] = [];
  session.subscribe(state => states.push(state));
  const result = session.logIn();
  await session.submit('private@example.test', 'secret');
  assert.deepEqual(errors, ['email']);
  assert.equal(JSON.stringify(states).includes('secret'), false);
  assert.equal(JSON.stringify(states).includes('private@example.test'), false);
  session.cancel();
  assert.equal(await result, 'cancelled');
});
