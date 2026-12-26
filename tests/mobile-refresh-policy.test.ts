import assert from 'node:assert/strict';
import test from 'node:test';
import {createRefreshPolicy, createSharedCatalogOpener, refreshForWake} from '../mobile/src/refresh-policy.ts';

function fixture() {
 let saved: string | null = null;
 let registered: number | null = null;
 let enabled = true;
 const calls: number[] = [];
 const policy = createRefreshPolicy({
  read: async () => saved,
  write: async value => {saved = value;},
  available: async () => enabled,
  registeredInterval: async () => registered,
  register: async value => {calls.push(value); registered = value;},
 });
 return {
  policy,
  calls,
  get saved() {return saved;},
  set saved(value: string | null) {saved = value;},
  set enabled(value: boolean) {enabled = value;},
 };
}

test('restores the default and preserves an unchanged registration', async () => {
 const f = fixture();
 assert.deepEqual(await f.policy.restore(), {status: 'registered', interval: 360});
 assert.deepEqual(await f.policy.restore(), {status: 'unchanged', interval: 360});
 assert.deepEqual(f.calls, [360]);
});

test('validates, saves, restores, and serializes interval changes', async () => {
 const f = fixture();
 assert.equal((await f.policy.setInterval(14)).status, 'error');
 assert.equal((await f.policy.setInterval(15.5)).status, 'error');
 assert.equal(f.saved, null);
 await Promise.all([f.policy.setInterval(15), f.policy.setInterval(90), f.policy.restore()]);
 assert.equal(f.saved, '90');
 assert.deepEqual(f.calls, [15, 90]);
 f.saved = '15oops';
 assert.equal((await f.policy.restore()).interval, 360);
 f.saved = '45';
 assert.equal((await f.policy.restore()).interval, 45);
});

test('unavailable scheduling and errors leave the queue usable', async () => {
 const f = fixture();
 f.enabled = false;
 assert.equal((await f.policy.setInterval(30)).status, 'unavailable');
 assert.equal(f.saved, '30');
 f.enabled = true;
 assert.equal((await f.policy.restore()).interval, 30);
 let reads = 0;
 const p = createRefreshPolicy({read: async () => {if (!reads++) throw Error('storage'); return null;}, write: async () => {}, available: async () => true, registeredInterval: async () => null, register: async () => {}});
 assert.equal((await p.restore()).status, 'error');
 assert.equal((await p.restore()).status, 'registered');
 const failedWrite = createRefreshPolicy({read: async () => null, write: async () => {throw Error('storage');}, available: async () => true, registeredInterval: async () => null, register: async () => {throw Error('scheduler');}});
 assert.equal((await failedWrite.setInterval(30)).status, 'error');
 assert.equal((await failedWrite.restore()).status, 'error');
});

test('wake refresh reports the cache result and exceptions', async () => {
 for (const status of ['updated', 'unchanged', 'storage-error', 'refresh-error']) {
  const cache = {status: 'idle', refresh: async () => {cache.status = status;}};
  assert.equal(await refreshForWake(async () => cache), status === 'updated' || status === 'unchanged');
 }
 assert.equal(await refreshForWake(async () => {throw Error('open');}), false);
 assert.equal(await refreshForWake(async () => ({status: 'idle', refresh: async () => {throw Error('refresh');}})), false);
});

test('shares opens, retries rejections and storage failures, and shares a live cache', async () => {
 let calls = 0;
 let release!: () => void;
 const gate = new Promise<void>(resolve => {release = resolve;});
 const cache = {status: 'idle', refresh: async () => {}};
 const open = createSharedCatalogOpener(async () => {calls++; await gate; return cache;});
 const one = open(); const two = open();
 assert.equal(calls, 1);
 release();
 assert.equal(await one, await two);
 assert.equal(await open(), cache);
 assert.equal(calls, 1);
 let attempts = 0;
 const retry = createSharedCatalogOpener(async () => {
  attempts++;
  if (attempts === 1) throw Error('open');
  return attempts === 2 ? {...cache, status: 'storage-error'} : cache;
 });
 await assert.rejects(retry());
 assert.equal((await retry()).status, 'storage-error');
 assert.equal(await retry(), cache);
 assert.equal(attempts, 3);
});

test('supports manual-only mode by unregistering and restoring without re-registering', async () => {
 let saved: string | null = null;
 let registered: number | null = 360;
 let unregisters = 0;
 let registers = 0;
 const policy = createRefreshPolicy({
  read: async () => saved,
  write: async (value) => { saved = value; },
  available: async () => true,
  registeredInterval: async () => registered,
  register: async (value) => { registers++; registered = value; },
  unregister: async () => { unregisters++; registered = null; },
 });
 assert.equal(await policy.readMode(), 360);
 assert.deepEqual(await policy.setMode('manual'), {status: 'unregistered', mode: 'manual'});
 assert.equal(saved, 'manual');
 assert.equal(unregisters, 1);
 assert.equal(await policy.readMode(), 'manual');
 assert.deepEqual(await policy.restore(), {status: 'unchanged', mode: 'manual'});
 assert.equal(registers, 0);
 assert.deepEqual(await policy.setMode(720), {status: 'registered', interval: 720});
 assert.equal(registered, 720);
 assert.equal(await policy.readMode(), 720);
 assert.equal((await policy.setMode(10)).status, 'error');
});
