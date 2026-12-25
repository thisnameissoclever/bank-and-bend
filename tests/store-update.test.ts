import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStoreUpdateController} from '../mobile/src/store-update.ts';
import {createMobileReleaseClient, type ReleaseDecision, type ReleaseOutcome} from '../lib/mobile-release.ts';

const none: ReleaseDecision = {action: 'none'};
const ios: ReleaseDecision = {action: 'optional', target: {kind: 'app-store', url: 'https://apps.apple.com/app/id123'}};
const required: ReleaseDecision = {action: 'required', target: {kind: 'app-store', url: 'https://apps.apple.com/app/id123'}};
const play: ReleaseDecision = {action: 'optional', target: {kind: 'play', packageName: 'com.bankandbend.app'}};
const ok = (decision: ReleaseDecision): ReleaseOutcome => ({status: 'ok', decision});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return {promise, resolve};
}

test('coalesces concurrent checks and prompts only once per session', async () => {
  const first = deferred<ReleaseOutcome>();
  let calls = 0;
  let prompts = 0;
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController({checkOutcome: () => ++calls === 1 ? first.promise : Promise.resolve(ok(ios)), dispose() {}}, {
    onDecision: (decision) => decisions.push(decision), onOptionalIos: () => { prompts++; },
  });
  const one = controller.check();
  assert.equal(controller.check(), one);
  first.resolve(ok(ios));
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
  const controller = createStoreUpdateController({checkOutcome: async () => ok(sequence.shift()!), dispose() {}}, {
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
  const response = deferred<ReleaseOutcome>();
  let changes = 0;
  let disposals = 0;
  const controller = createStoreUpdateController({checkOutcome: () => response.promise, dispose: () => { disposals++; }}, {
    onDecision: () => { changes++; }, onOptionalIos: () => { changes++; },
  });
  const pending = controller.check();
  controller.dispose();
  response.resolve(ok(required));
  await pending;
  await controller.check();
  assert.equal(changes, 0);
  assert.equal(disposals, 1);
});

test('optional Play flow runs only when injected and only once', async () => {
  let launches = 0;
  const controller = createStoreUpdateController({checkOutcome: async () => ok(play), dispose() {}}, {
    onDecision() {}, onOptionalIos() {}, onOptionalPlay: () => { launches++; },
  });
  await controller.check();
  await controller.check();
  assert.equal(launches, 1);
  const withoutNativeFlow = createStoreUpdateController({checkOutcome: async () => ok(play), dispose() {}}, {
    onDecision() {}, onOptionalIos: () => { throw new Error('unexpected iOS prompt'); },
  });
  await withoutNativeFlow.check();
});

test('rejected or unavailable checks leave the last decision intact and permit another check', async () => {
  let count = 0;
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController({checkOutcome: async () => {
    count++;
    if (count === 2) throw new Error('offline');
    if (count === 3) return {status: 'unavailable'};
    return ok(count === 1 ? required : none);
  }, dispose() {}}, {onDecision: (decision) => decisions.push(decision), onOptionalIos() {}});
  await controller.check();
  await controller.check();
  await controller.check();
  await controller.check();
  assert.deepEqual(decisions, [required, none]);
});

test('real release client keeps required gate active across offline, HTTP error, redirect, and invalid policy responses', async () => {
  const policyUrl = 'https://policy.example/api/mobile/v1/releases';
  const requiredBody = {schemaVersion: 1, platforms: {android: {latest: '0.2.0', minimum: '0.2.0'}}};
  const withdrawnBody = {schemaVersion: 1, platforms: {android: {latest: '0.1.0', minimum: null}}};
  const responses: Array<() => Promise<{ok: boolean; redirected?: boolean; url?: string; json: () => Promise<unknown>}>> = [
    async () => ({ok: true, url: policyUrl, json: async () => requiredBody}),
    async () => { throw new TypeError('network down'); },
    async () => ({ok: false, url: policyUrl, json: async () => withdrawnBody}),
    async () => ({ok: true, redirected: true, url: policyUrl, json: async () => withdrawnBody}),
    async () => ({ok: true, url: 'https://captive.example/login', json: async () => withdrawnBody}),
    async () => ({ok: true, url: policyUrl, json: async () => ({schemaVersion: 99})}),
    async () => ({ok: true, url: policyUrl, json: async () => withdrawnBody}),
  ];
  const client = createMobileReleaseClient('android', '0.1.0', true, async () => responses.shift()!(), 5000, policyUrl);
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController(client, {
    onDecision: (decision) => decisions.push(decision),
    onOptionalIos() {},
  });
  for (let i = 0; i < 7; i++) await controller.check();
  assert.deepEqual(decisions, [
    {action: 'required', target: {kind: 'play', packageName: 'com.bankandbend.app'}},
    {action: 'none'},
  ]);
});

test('withdrawing a release with latest null and minimum null clears required gate', async () => {
  const policyUrl = 'https://policy.example/api/mobile/v1/releases';
  const requiredBody = {schemaVersion: 1, platforms: {android: {latest: '0.2.0', minimum: '0.2.0'}}};
  const removedBody = {schemaVersion: 1, platforms: {android: {latest: null, minimum: null}}};
  const responses = [requiredBody, removedBody];
  const client = createMobileReleaseClient('android', '0.1.0', true, async () => ({ok: true, url: policyUrl, json: async () => responses.shift()}), 5000, policyUrl);
  const decisions: ReleaseDecision[] = [];
  const controller = createStoreUpdateController(client, {onDecision: (d) => decisions.push(d), onOptionalIos() {}});
  await controller.check();
  await controller.check();
  assert.deepEqual(decisions, [
    {action: 'required', target: {kind: 'play', packageName: 'com.bankandbend.app'}},
    {action: 'none'},
  ]);
});

test('invalidate settles a pending check immediately even when fetch ignores AbortSignal', async () => {
  const client = createMobileReleaseClient('android', '0.1.0', true, () => new Promise(() => {}), 60000);
  const pending = client.checkOutcome();
  client.invalidate();
  const outcome = await Promise.race([
    pending,
    new Promise((_, reject) => setTimeout(() => reject(new Error('hung after invalidate')), 250)),
  ]);
  assert.deepEqual(outcome, {status: 'unavailable'});
});
