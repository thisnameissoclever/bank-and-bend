import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMobileReleaseClient, mobileReleaseDecision } from '../lib/mobile-release.ts';
import { GET } from '../app/api/mobile/v1/releases/route.ts';

const none = { action: 'none' };
const play = { kind: 'play', packageName: 'com.bankandbend.app' };
const apple = { kind: 'app-store', url: 'https://apps.apple.com/app/id123456789' };
const policy = (android: unknown, ios: unknown) => ({ schemaVersion: 1, platforms: { android, ios } });
const published = { latest: '1.10', minimum: '1.2.0' };

test('endpoint is anonymous, uncached, and publishes valid platform policies', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  const data = await response.json();
  assert.equal(data.schemaVersion, 1);
  for (const platform of ['android', 'ios'] as const) {
    const release = data.platforms[platform];
    const parse = (value: unknown): number[] => {
      assert.equal(typeof value, 'string');
      assert.match(value as string, /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/);
      const parts = (value as string).split('.').map(Number);
      assert.ok(parts.every(Number.isSafeInteger));
      return [parts[0], parts[1], parts[2] ?? 0];
    };
    if (release.latest === null) {
      assert.equal(release.minimum, null);
    } else {
      const latest = parse(release.latest);
      if (release.minimum !== null) {
        const minimum = parse(release.minimum);
        assert.ok(minimum.every((part, i) => part === latest[i]) || minimum.some((part, i) => part < latest[i] && minimum.slice(0, i).every((p, j) => p === latest[j])));
      }
    }
    if (platform === 'ios') {
      const id = data.platforms.ios.appStoreId;
      if (id !== null || release.latest !== null) assert.match(id, /^[1-9]\d*$/);
    }
  }
});

test('unpublished platform policy never prompts', () => {
  const data = policy({ latest: null, minimum: null }, { latest: null, minimum: null, appStoreId: null });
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
  assert.deepEqual(mobileReleaseDecision(policy(null, { latest: null, minimum: null, appStoreId: '123456789' }), 'ios', '1.1', true), none);
});

test('a missing minimum never prompts on either platform', () => {
  assert.deepEqual(mobileReleaseDecision(policy({ latest: '1.10' }, null), 'android', '1.0', true), none);
  assert.deepEqual(mobileReleaseDecision(policy(null, { latest: '1.10', appStoreId: '123456789' }), 'ios', '1.0', true), none);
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


test('release client sends only the fixed anonymous request and shares a pending check', async () => {
  let calls = 0;
  let finish!: (value: { ok: boolean; json: () => Promise<unknown> }) => void;
  const client = createMobileReleaseClient('ios', '1.9', true, (url, init) => {
    calls++;
    assert.equal(url, 'https://bankandbend.com/api/mobile/v1/releases');
    assert.equal(init.method, 'GET');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    assert.deepEqual(Object.keys(init).sort(), ['cache', 'credentials', 'method', 'redirect', 'signal']);
    return new Promise(resolve => { finish = resolve; });
  });
  const first = client.check();
  assert.equal(client.check(), first);
  assert.equal(calls, 1);
  finish({ ok: true, json: async () => policy(null, { ...published, appStoreId: '123456789' }) });
  assert.deepEqual(await first, { action: 'optional', target: apple });
});

test('release client avoids requests for invalid versions and non-store builds', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; throw new Error('unexpected'); };
  assert.deepEqual(await createMobileReleaseClient('android', 'bad', true, fetcher).check(), none);
  assert.deepEqual(await createMobileReleaseClient('android', '1.0', false, fetcher).check(), none);
  assert.equal(calls, 0);
});

test('release client treats failures and malformed bodies as no update', async () => {
  const cases = [
    async () => { throw new Error('offline'); },
    async () => ({ ok: false, json: async () => { throw new Error('must not read'); } }),
    async () => ({ ok: true, json: async () => { throw new Error('invalid JSON'); } }),
    async () => ({ ok: true, json: async () => policy({ latest: 'broken', minimum: null }, null) }),
  ];
  for (const fetcher of cases) {
    assert.deepEqual(await createMobileReleaseClient('android', '1.0', true, fetcher).check(), none);
  }
});

test('release client times out even when fetch or body ignores abort', async () => {
  const never = () => new Promise<never>(() => {});
  assert.deepEqual(await createMobileReleaseClient('android', '1.0', true, never, 10).check(), none);
  assert.deepEqual(await createMobileReleaseClient('android', '1.0', true, async () => ({ ok: true, json: never }), 10).check(), none);
});

test('invalidation and disposal discard late responses and allow a fresh lower minimum', async () => {
  let finish!: (data: unknown) => void;
  let calls = 0;
  const client = createMobileReleaseClient('ios', '1.1', true, async () => {
    calls++;
    if (calls === 1) return { ok: true, json: () => new Promise(resolve => { finish = resolve; }) };
    return { ok: true, json: async () => policy(null, { latest: '1.10', minimum: '1.1', appStoreId: '123456789' }) };
  });
  const stale = client.check();
  await Promise.resolve();
  client.invalidate();
  assert.deepEqual(await client.check(), { action: 'optional', target: apple });
  finish(policy(null, { ...published, appStoreId: '123456789' }));
  assert.deepEqual(await stale, none);
  client.dispose();
  assert.deepEqual(await client.check(), none);
  assert.equal(calls, 2);
});

test('fresh checks reflect rollback and iOS releases at equal and newer installed versions', async () => {
  let current: unknown = policy(null, { ...published, appStoreId: '123456789' });
  const fetcher = async () => ({ ok: true, json: async () => current });
  const client = createMobileReleaseClient('ios', '1.1', true, fetcher);
  assert.deepEqual(await client.check(), { action: 'required', target: apple });
  current = policy(null, { latest: '1.1', minimum: null, appStoreId: '123456789' });
  assert.deepEqual(await client.check(), none);
  for (const installed of ['1.10', '1.10.0', '1.11', '2.0']) {
    current = policy(null, { ...published, appStoreId: '123456789' });
    assert.deepEqual(await createMobileReleaseClient('ios', installed, true, fetcher).check(), none);
  }
});


test('disposing during a pending request discards its eventual result', async () => {
  let finish!: (data: unknown) => void;
  const client = createMobileReleaseClient('android', '1.0', true, async () => ({
    ok: true,
    json: () => new Promise(resolve => { finish = resolve; }),
  }));
  const pending = client.check();
  await Promise.resolve();
  client.dispose();
  finish(policy(published, null));
  assert.deepEqual(await pending, none);
  assert.deepEqual(await client.check(), none);
});

test('release client supports an explicit policy URL override and app config pins runtimeVersion', async () => {
  let seen = '';
  const client = createMobileReleaseClient('android', '1.0', true, async (url) => {
    seen = url;
    return { ok: true, json: async () => policy(published, null) };
  }, undefined, 'http://127.0.0.1:46939/api/mobile/v1/releases');
  assert.deepEqual(await client.check(), { action: 'required', target: play });
  assert.equal(seen, 'http://127.0.0.1:46939/api/mobile/v1/releases');
  const config = (await import('../mobile/app.config.js')).default;
  assert.equal(config.runtimeVersion, config.version);
});
