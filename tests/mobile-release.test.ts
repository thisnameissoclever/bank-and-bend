import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mobileReleaseDecision } from '../lib/mobile-release.ts';
import { GET } from '../app/api/mobile/v1/releases/route.ts';

const none = { action: 'none' };
const play = { kind: 'play', packageName: 'com.bankandbend.app' };
const apple = { kind: 'app-store', url: 'https://apps.apple.com/app/id123456789' };
const policy = (android: unknown, ios: unknown) => ({ schemaVersion: 1, platforms: { android, ios } });
const published = { latest: '1.10', minimum: '1.2.0' };

test('endpoint is anonymous, uncached, and starts unpublished', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  const data = await response.json();
  assert.deepEqual(data, policy({ latest: null, minimum: null }, { latest: null, minimum: null, appStoreId: null }));
  assert.deepEqual(mobileReleaseDecision(data, 'android', '0.1.0', true), none);
  assert.deepEqual(mobileReleaseDecision(data, 'ios', '0.1.0', true), none);
});

test('compares numeric components and supports staggered approvals', () => {
  const data = policy(published, { latest: null, minimum: null, appStoreId: null });
  assert.deepEqual(mobileReleaseDecision(data, 'android', '1.1.9', true), { action: 'required', target: play });
  assert.deepEqual(mobileReleaseDecision(data, 'android', '1.9', true), { action: 'optional', target: play });
  for (const installed of ['1.10', '1.10.0', '1.11', '2.0']) assert.deepEqual(mobileReleaseDecision(data, 'android', installed, true), none);
  assert.deepEqual(mobileReleaseDecision(data, 'ios', '0.1', true), none);
  assert.deepEqual(mobileReleaseDecision(policy(null, { ...published, appStoreId: '123456789' }), 'ios', '1.1', true), { action: 'required', target: apple });
  assert.deepEqual(mobileReleaseDecision(policy(null, { ...published, appStoreId: '123456789' }), 'ios', '1.9', true), { action: 'optional', target: apple });
});

test('withdrawal and a lowered minimum remove a previously required update', () => {
  assert.equal(mobileReleaseDecision(policy(published, null), 'android', '1.1', true).action, 'required');
  assert.equal(mobileReleaseDecision(policy({ latest: '1.10', minimum: '1.1' }, null), 'android', '1.1', true).action, 'optional');
  assert.deepEqual(mobileReleaseDecision(policy({ latest: null, minimum: null }, null), 'android', '1.1', true), none);
  assert.deepEqual(mobileReleaseDecision(policy({ latest: '1.1', minimum: null }, null), 'android', '1.1', true), none);
});

test('invalid, unavailable, non-store, and unsafe data never prompts', () => {
  for (const input of [null, {}, { schemaVersion: 2, platforms: { android: published } }, policy({ latest: '1.2', minimum: '1.3' }, null), policy({ latest: '1.2', minimum: 'bad' }, null), policy({ latest: null, minimum: '1.0' }, null)]) {
    assert.deepEqual(mobileReleaseDecision(input, 'android', '1.0', true), none);
  }
  for (const input of ['', '1', '1.2.3.4', '01.2', '1.2-beta', '1.-2', '9007199254740992.0']) {
    assert.deepEqual(mobileReleaseDecision(policy(published, null), 'android', input, true), none);
    assert.deepEqual(mobileReleaseDecision(policy({ latest: input, minimum: null }, null), 'android', '1.0', true), none);
  }
  for (const id of [null, '', '0', '01', '123/evil', 'https://evil.test', 123]) {
    assert.deepEqual(mobileReleaseDecision(policy(null, { ...published, appStoreId: id }), 'ios', '1.0', true), none);
  }
  assert.deepEqual(mobileReleaseDecision(policy(published, null), 'android', '1.0', false), none);
  assert.deepEqual(mobileReleaseDecision(policy({ latest: '1.10', minimum: null }, null), 'android', '1.9', true), { action: 'optional', target: play });
});
