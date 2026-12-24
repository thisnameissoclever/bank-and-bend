import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocationRequest} from '../mobile/src/location-request.ts';

function fixture() {
  let permission = {granted: false, canAskAgain: false};
  let choose: (open: boolean) => void = () => {};
  let change: ((state: string) => void) | null = null;
  let listeners = 0, positions = 0, denied = 0, failures = 0, successes = 0;
  let fix: () => Promise<number> = async () => { positions++; return 42; };
  let open: () => Promise<void> = async () => {};
  let read: () => Promise<typeof permission> = async () => permission;
  const request = createLocationRequest({
    permission: () => read(),
    ask: async () => permission,
    chooseSettings: (cb) => { choose = cb; },
    subscribe: (cb) => { change = cb; listeners++; return () => { change = null; listeners--; }; },
    openSettings: () => open(), position: () => fix(),
    denied: () => { denied++; }, failed: () => { failures++; }, success: () => { successes++; },
  });
  return {request, choose: (value: boolean) => choose(value), state: (value: string) => change?.(value),
    grant: (value: boolean) => { permission = {granted: value, canAskAgain: false}; },
    setFix: (f: () => Promise<number>) => {fix = f;}, setOpen: (f: () => Promise<void>) => {open = f;},
    setRead: (f: () => Promise<typeof permission>) => {read = f;},
    counts: () => ({listeners, positions, denied, failures, successes})};
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));
test('Settings round trip rechecks permission and delivers once', async () => {
  const f = fixture(); const pending = f.request.locate(); await tick(); f.choose(true); await tick();
  assert.equal(f.counts().listeners, 1); f.state('inactive'); f.grant(true); f.state('active');
  assert.equal(await pending, 42); assert.deepEqual(f.counts(), {listeners: 0, positions: 1, denied: 1, failures: 0, successes: 1});
});
test('a newer completed location action invalidates an older foreground denial or error', async () => {
  for (const reject of [false, true]) {
    const f = fixture(); let resolve!: (p: {granted: boolean; canAskAgain: boolean}) => void;
    let fail!: (e: Error) => void;
    f.setRead(() => new Promise((yes, no) => {resolve = yes; fail = no;}));
    const automatic = f.request.readForeground();
    f.setRead(async () => ({granted: true, canAskAgain: false}));
    assert.equal(await f.request.locate(), 42);
    if (reject) fail(Error('permission read failed')); else resolve({granted: false, canAskAgain: false});
    assert.equal(await automatic, 'stale');
    assert.equal(f.counts().successes, 1);
  }
});
test('foreground revocation and errors remain denied without a newer action', async () => {
  const f = fixture();
  assert.equal(await f.request.readForeground(), 'denied');
  f.setRead(async () => { throw Error('permission read failed'); });
  assert.equal(await f.request.readForeground(), 'denied');
});
test('denial, cancel, dismissal, and failed Settings clean up', async () => {
  for (const mode of ['denied', 'cancel', 'failure', 'unmount']) {
    const f = fixture(); if (mode === 'failure') f.setOpen(async () => { throw Error(); });
    const pending = f.request.locate(); await tick();
    if (mode === 'unmount') f.request.cancel(); else f.choose(mode !== 'cancel');
    await tick(); if (mode === 'denied') { f.state('background'); f.state('active'); }
    assert.equal(await pending, null); assert.equal(f.counts().listeners, 0);
    assert.equal(f.counts().successes, 0); assert.equal(f.counts().failures, mode === 'failure' ? 1 : 0);
  }
});
test('new requests and ordinary background discard stale fixes', async () => {
  const f = fixture(); f.grant(true); let finish!: (v: number) => void;
  f.setFix(() => new Promise(resolve => {finish = resolve;}));
  const first = f.request.locate(); await tick(); f.request.background(); assert.equal(await first, null);
  f.setFix(async () => 7); const second = f.request.locate(); assert.equal(await second, 7);
  finish(42); await tick(); assert.equal(f.counts().successes, 1);
});
test('new request cancels a pending Settings trip and removes its listener', async () => {
  const f = fixture(); const first = f.request.locate(); await tick(); f.choose(true); await tick();
  f.grant(true); const second = f.request.locate(); assert.equal(await first, null); assert.equal(await second, 42);
  assert.equal(f.counts().listeners, 0); assert.equal(f.counts().successes, 1);
});
test('active without departure does not resume and later background cancels after return', async () => {
  const f = fixture(); let opened!: () => void;
  f.setOpen(() => new Promise(resolve => {opened = resolve;}));
  const pending = f.request.locate(); await tick(); f.choose(true); await tick();
  f.state('active'); assert.equal(f.counts().positions, 0);
  f.state('inactive'); f.state('active'); f.request.background();
  assert.equal(await pending, null); opened(); await tick();
  assert.equal(f.counts().listeners, 0); assert.equal(f.counts().successes, 0);
});
