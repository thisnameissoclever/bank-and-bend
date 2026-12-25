import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {installNativeWebCrypto} from '../mobile/src/native-web-crypto.ts';

type CryptoTestSurface = {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
  subtle: {digest(algorithm: string | {name: string}, data: BufferSource): Promise<ArrayBuffer>};
};

test('installs missing operations and honors typed-array offsets', async () => {
  const runtime: {crypto?: CryptoTestSurface; TextEncoder: unknown; btoa: unknown} = {TextEncoder, btoa};
  let hashed: number[] = [];
  installNativeWebCrypto(runtime, {
    fill(bytes) { bytes.fill(7); },
    async sha256(bytes) { hashed = [...bytes]; return new Uint8Array(32).buffer; },
  });
  const crypto = runtime.crypto!;
  const storage = new Uint8Array([1, 2, 3, 4, 5, 6]);
  const view = new Uint16Array(storage.buffer, 2, 1);
  assert.equal(crypto.getRandomValues(view), view);
  assert.deepEqual([...storage], [1, 2, 7, 7, 5, 6]);
  await crypto.subtle.digest({name: 'sha-256'}, new DataView(storage.buffer, 1, 3));
  assert.deepEqual(hashed, [2, 7, 7]);
  await crypto.subtle.digest('SHA-256', new Uint8Array([8, 9]).buffer);
  assert.deepEqual(hashed, [8, 9]);
  assert.throws(() => crypto.getRandomValues(new Float32Array(1)));
  assert.throws(() => crypto.getRandomValues(new Uint8Array(65537)));
  await assert.rejects(crypto.subtle.digest('SHA-1', storage));
});

test('preserves existing operations and rejects missing runtime prerequisites', () => {
  const fill = <T extends ArrayBufferView>(array: T) => array;
  const digest = async () => new Uint8Array(32).buffer;
  const existing = {getRandomValues: fill, subtle: {digest}};
  const backend = {fill() { throw new Error('unexpected'); }, async sha256() { throw new Error('unexpected'); }};
  installNativeWebCrypto({crypto: existing, TextEncoder, btoa}, backend);
  assert.equal(existing.getRandomValues, fill);
  assert.equal(existing.subtle.digest, digest);
  const partial: {getRandomValues: typeof fill; subtle?: {digest?: unknown}} = {getRandomValues: fill};
  installNativeWebCrypto({crypto: partial, TextEncoder, btoa}, backend);
  assert.equal(partial.getRandomValues, fill);
  assert.equal(typeof partial.subtle?.digest, 'function');
  const digestOnly: {subtle: {digest: typeof digest}; getRandomValues?: unknown} = {subtle: {digest}};
  installNativeWebCrypto({crypto: digestOnly, TextEncoder, btoa}, backend);
  assert.equal(digestOnly.subtle.digest, digest);
  assert.equal(typeof digestOnly.getRandomValues, 'function');
  assert.throws(() => installNativeWebCrypto({TextEncoder}, backend));
  assert.throws(() => installNativeWebCrypto({btoa}, backend));
  assert.throws(() => installNativeWebCrypto({crypto: {getRandomValues: 1}, TextEncoder, btoa}, backend));
});

test('rejects a backend digest of the wrong size', async () => {
  const runtime: {crypto?: CryptoTestSurface; TextEncoder: unknown; btoa: unknown} = {TextEncoder, btoa};
  installNativeWebCrypto(runtime, {fill() {}, async sha256() { return new ArrayBuffer(1); }});
  await assert.rejects(runtime.crypto!.subtle.digest('SHA-256', new Uint8Array([1])));
});
