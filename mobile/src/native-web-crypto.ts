type CryptoBackend = {
  fill(bytes: Uint8Array): void;
  sha256(bytes: Uint8Array): Promise<ArrayBuffer>;
};

type CryptoSurface = {
  getRandomValues?: unknown;
  subtle?: {digest?: unknown} | null;
};
type Runtime = {crypto?: CryptoSurface | null; TextEncoder?: unknown; btoa?: unknown};

// Only install the operations the authentication SDK needs; unsupported operations stay unavailable.
export function installNativeWebCrypto(runtime: Runtime, backend: CryptoBackend): void {
  if (typeof runtime.TextEncoder !== 'function' || typeof runtime.btoa !== 'function') {
    throw new Error('Secure authentication is unavailable');
  }
  if (runtime.crypto == null) Object.defineProperty(runtime, 'crypto', {value: {}, configurable: true});
  const crypto = runtime.crypto!;
  if (crypto.getRandomValues == null) {
    Object.defineProperty(crypto, 'getRandomValues', {configurable: true, value: <T extends ArrayBufferView>(array: T): T => {
      const integerArray = /^(?:Int8|Uint8|Int16|Uint16|Int32|Uint32|BigInt64|BigUint64)Array$/;
      if (!ArrayBuffer.isView(array) || !integerArray.test(Object.prototype.toString.call(array).slice(8, -1)) || array.byteLength > 65536) {
        throw new TypeError('Expected an integer typed array of at most 65536 bytes');
      }
      backend.fill(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
      return array;
    }});
  }
  if (crypto.subtle == null) Object.defineProperty(crypto, 'subtle', {value: {}, configurable: true});
  const subtle = crypto.subtle!;
  if (subtle.digest == null) {
    Object.defineProperty(subtle, 'digest', {configurable: true, value: async (algorithm: string | {name: string}, data: BufferSource) => {
      const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
      if (typeof name !== 'string' || name.toUpperCase() !== 'SHA-256') throw new Error('Unsupported digest algorithm');
      let bytes: Uint8Array;
      if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      else if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
      else throw new TypeError('Expected digest bytes');
      const result = await backend.sha256(new Uint8Array(bytes));
      if (!(result instanceof ArrayBuffer) || result.byteLength !== 32) throw new Error('Invalid digest result');
      return result;
    }});
  }
  if (typeof crypto.getRandomValues !== 'function' || typeof subtle.digest !== 'function') {
    throw new Error('Secure authentication is unavailable');
  }
}
