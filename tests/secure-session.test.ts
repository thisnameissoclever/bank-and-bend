import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSecureSessionStorage} from '../mobile/src/secure-session.ts';
import type {SecureSessionBackend} from '../mobile/src/secure-session.ts';

function fixture() {
 const entries = new Map<string, string>();
 let failure: {method: string; key: string; after: boolean} | null = null;
 function fail(method: string, key: string, after: boolean) {
  if (failure?.method === method && failure.key === key && failure.after === after) {
   failure = null;
   throw new Error('storage unavailable');
  }
 }
 const backend: SecureSessionBackend = {
  async getItemAsync(key) { fail('get', key, false); return entries.get(key) ?? null; },
  async setItemAsync(key, value) {
   fail('set', key, false);
   assert.ok(Buffer.byteLength(value, 'utf8') <= 1800);
   entries.set(key, value);
   fail('set', key, true);
  },
  async deleteItemAsync(key) { fail('delete', key, false); entries.delete(key); fail('delete', key, true); },
 };
 let id = 0;
 const storage = createSecureSessionStorage(backend, () => `generation${++id}`);
 return {entries, backend, storage, failNext: (method: string, key: string, after = false) => {failure = {method, key, after};}};
}

test('chunks UTF-8 at safe boundaries and removes the replaced generation', async () => {
 const {entries, storage} = fixture();
 const value = `${'a'.repeat(1799)}🐟${'é'.repeat(2000)}`;
 await storage.setItem('auth', value);
 assert.equal(await storage.getItem('auth'), value);
 await storage.setItem('auth', 'replacement');
 assert.equal(await storage.getItem('auth'), 'replacement');
 assert.deepEqual([...entries.keys()].sort(), ['bbs.4.auth.generation2.0', 'bbs.4.auth.manifest']);
 await storage.removeItem('auth');
 assert.equal(await storage.getItem('auth'), null);
 assert.equal(entries.size, 0);
});

test('recovers an interrupted chunk write without exposing partial data', async () => {
 const {entries, storage, failNext} = fixture();
 await storage.setItem('auth', 'original');
 failNext('set', 'bbs.4.auth.generation2.1', true);
 await assert.rejects(storage.setItem('auth', '🐟'.repeat(500)), /storage unavailable/);
 assert.equal(await storage.getItem('auth'), 'original');
 assert.deepEqual([...entries.keys()].sort(), ['bbs.4.auth.generation1.0', 'bbs.4.auth.manifest']);
});

test('recovers committed metadata after a lost write response', async () => {
 const {entries, storage, failNext} = fixture();
 await storage.setItem('auth', 'old');
 failNext('set', 'bbs.4.auth.manifest', true);
 await assert.rejects(storage.setItem('auth', 'new'), /storage unavailable/);
 assert.equal(await storage.getItem('auth'), 'new');
 assert.deepEqual([...entries.keys()].sort(), ['bbs.4.auth.generation2.0', 'bbs.4.auth.manifest']);
});

test('sign-out is durable across cleanup failures and lost responses', async () => {
 const {entries, storage, failNext} = fixture();
 await storage.setItem('auth', 'credential');
 failNext('delete', 'bbs.4.auth.generation1.0');
 await assert.rejects(storage.removeItem('auth'), /storage unavailable/);
 assert.equal(await storage.getItem('auth'), null);
 assert.equal(entries.size, 0);
 await storage.setItem('auth', 'second');
 failNext('set', 'bbs.4.auth.manifest', true);
 await assert.rejects(storage.removeItem('auth'), /storage unavailable/);
 assert.equal(await storage.getItem('auth'), null);
 assert.equal(entries.size, 0);
});

test('serializes concurrent writes, reads, and sign-out after errors', async () => {
 const {storage, failNext} = fixture();
 failNext('set', 'bbs.4.auth.generation1.0');
 const first = storage.setItem('auth', 'discarded');
 const second = storage.setItem('auth', 'saved');
 const read = storage.getItem('auth');
 const remove = storage.removeItem('auth');
 await assert.rejects(first, /storage unavailable/);
 await second;
 assert.equal(await read, 'saved');
 await remove;
 assert.equal(await storage.getItem('auth'), null);
});

test('rejects malformed, incomplete, oversized, and invalid records', async () => {
 const {entries, storage} = fixture();
 await assert.rejects(storage.setItem('unsafe key', 'x'), /Invalid secure session key/);
 await assert.rejects(storage.setItem('auth', 'x'.repeat(1800 * 128 + 1)), /storage limit/);
 entries.set('bbs.4.auth.manifest', '{');
 await assert.rejects(storage.getItem('auth'), /Invalid secure session manifest/);
 entries.delete('bbs.4.auth.manifest');
 await storage.setItem('auth', 'credential');
 entries.delete('bbs.4.auth.generation1.0');
 await assert.rejects(storage.getItem('auth'), /Incomplete secure session/);
});

test('setItem and removeItem recover from corrupt manifest or staging metadata', async () => {
 for (const corruptKey of ['bbs.4.auth.manifest', 'bbs.4.auth.stage']) {
  const {entries, storage} = fixture();
  entries.set(corruptKey, '{corrupt');
  await assert.rejects(storage.getItem('auth'), corruptKey.endsWith('manifest') ? /Invalid secure session manifest/ : /Invalid secure session staging record/);
  await storage.setItem('auth', 'fresh-session');
  assert.equal(await storage.getItem('auth'), 'fresh-session');
  entries.set(corruptKey, '{corrupt');
  await storage.removeItem('auth');
  assert.equal(await storage.getItem('auth'), null);
 }
});
