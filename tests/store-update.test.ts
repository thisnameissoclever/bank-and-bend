import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStoreUpdateController} from '../mobile/src/store-update.ts';
import type {ReleaseDecision} from '../lib/mobile-release.ts';

const none: ReleaseDecision = {action: 'none'};
const ios: ReleaseDecision = {action: 'optional', target: {kind: 'app-store', url: 'https://apps.apple.com/app/id123'}};
const required: ReleaseDecision = {action: 'required', target: {kind: 'app-store', url: 'https://apps.apple.com/app/id123'}};
const play: ReleaseDecision = {action: 'optional', target: {kind: 'play', packageName: 'com.bankandbend.app'}};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return {promise, resolve};
}

test('coalesces concurrent checks and prompts only once per session', async () => {
  const first = deferred<ReleaseDecision>();
  let calls = 0;
  let prompts = 0;
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController({check: () => ++calls === 1 ? first.promise : Promise.resolve(ios), dispose() {}}, {
    onDecision: (decision) => decisions.push(decision), onOptionalIos: () => { prompts++; },
  });
  const one = controller.check();
  assert.equal(controller.check(), one);
  first.resolve(ios);
  await one;
  await controller.check();
  assert.equal(calls, 2);
  assert.equal(prompts, 1);
  assert.equal(decisions.length, 2);
  assert.equal(controller.isCurrent(ios), true);
});

test('a required update can be withdrawn and stale optional actions are rejected', async () => {
  const sequence = [ios, required, none];
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController({check: async () => sequence.shift()!, dispose() {}}, {
    onDecision: (decision) => decisions.push(decision), onOptionalIos() {},
  });
  await controller.check();
  assert.equal(controller.isCurrent(ios), true);
  await controller.check();
  assert.equal(controller.isCurrent(ios), false);
  await controller.check();
  assert.deepEqual(decisions, [ios, required, none]);
});

test('disposal prevents late results and disposes the release client', async () => {
  const response = deferred<ReleaseDecision>();
  let changes = 0;
  let disposals = 0;
  const controller = createStoreUpdateController({check: () => response.promise, dispose: () => { disposals++; }}, {
    onDecision: () => { changes++; }, onOptionalIos: () => { changes++; },
  });
  const pending = controller.check();
  controller.dispose();
  response.resolve(required);
  await pending;
  await controller.check();
  assert.equal(changes, 0);
  assert.equal(disposals, 1);
});

test('optional Play flow runs only when injected and only once', async () => {
  let launches = 0;
  const controller = createStoreUpdateController({check: async () => play, dispose() {}}, {
    onDecision() {}, onOptionalIos() {}, onOptionalPlay: () => { launches++; },
  });
  await controller.check();
  await controller.check();
  assert.equal(launches, 1);
  const withoutNativeFlow = createStoreUpdateController({check: async () => play, dispose() {}}, {
    onDecision() {}, onOptionalIos: () => { throw new Error('unexpected iOS prompt'); },
  });
  await withoutNativeFlow.check();
});

test('rejected checks leave the last decision intact and permit another check', async () => {
  let count = 0;
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController({check: async () => {
    if (++count === 2) throw new Error('offline');
    return count === 1 ? required : none;
  }, dispose() {}}, {onDecision: (decision) => decisions.push(decision), onOptionalIos() {}});
  await controller.check();
  await controller.check();
  await controller.check();
  assert.deepEqual(decisions, [required, none]);
});
