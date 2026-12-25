import {
  createCipheriv,
  createDecipheriv,
  createECDH,
  createPrivateKey,
  createPublicKey,
  hkdfSync,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject?: string;
};

export type WebPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type WebPushSendResult = {
  status: 'sent' | 'gone' | 'failed';
  httpStatus?: number;
};

const DEFAULT_SUBJECT = 'mailto:support@bankandbend.com';
const RECORD_SIZE = 4096;
const ALLOWED_ENDPOINT_SUFFIXES = [
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.push.apple.com',
];
const ALLOWED_ENDPOINT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
]);

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function fromBase64Url(encoded: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) {
    throw new RangeError('Invalid base64url encoding');
  }
  return Buffer.from(encoded, 'base64url');
}

export function generateVapidKeys(): {publicKey: string; privateKey: string} {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: toBase64Url(ecdh.getPublicKey(undefined, 'uncompressed')),
    privateKey: toBase64Url(ecdh.getPrivateKey()),
  };
}

export function isValidVapidPublicKey(encoded: string): boolean {
  try {
    const raw = fromBase64Url(encoded);
    return raw.byteLength === 65 && raw[0] === 0x04;
  } catch {
    return false;
  }
}

export function isAllowedWebPushEndpoint(
  endpoint: string,
  allowedOrigins?: readonly string[],
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password || parsed.hash) return false;
  if (allowedOrigins && allowedOrigins.includes(parsed.origin)) return true;
  if (parsed.protocol !== 'https:') return false;
  if (parsed.port !== '' && parsed.port !== '443') return false;
  const host = parsed.hostname.toLowerCase();
  if (ALLOWED_ENDPOINT_HOSTS.has(host)) return true;
  return ALLOWED_ENDPOINT_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

export function validateWebPushSubscription(
  input: {endpoint: string; p256dh: string; auth: string},
  allowedOrigins?: readonly string[],
): WebPushSubscription {
  if (!isAllowedWebPushEndpoint(input.endpoint, allowedOrigins)) {
    throw new RangeError('Unsupported push notification endpoint.');
  }
  const p256dh = fromBase64Url(input.p256dh);
  if (p256dh.byteLength !== 65 || p256dh[0] !== 0x04) {
    throw new RangeError('Invalid push encryption key.');
  }
  const curveCheck = createECDH('prime256v1');
  curveCheck.generateKeys();
  try {
    curveCheck.computeSecret(p256dh);
  } catch {
    throw new RangeError('Invalid push encryption key.');
  }
  const auth = fromBase64Url(input.auth);
  if (auth.byteLength !== 16) {
    throw new RangeError('Invalid push auth secret.');
  }
  return {endpoint: input.endpoint, p256dh: toBase64Url(p256dh), auth: toBase64Url(auth)};
}

function vapidPrivateKeyObject(config: VapidConfig): KeyObject {
  const publicBytes = fromBase64Url(config.publicKey);
  const privateBytes = fromBase64Url(config.privateKey);
  if (publicBytes.byteLength !== 65 || publicBytes[0] !== 0x04 || privateBytes.byteLength !== 32) {
    throw new RangeError('Invalid VAPID key configuration.');
  }
  const jwk = {
    kty: 'EC' as const,
    crv: 'P-256' as const,
    x: toBase64Url(publicBytes.subarray(1, 33)),
    y: toBase64Url(publicBytes.subarray(33, 65)),
    d: toBase64Url(privateBytes),
  };
  return createPrivateKey({key: jwk, format: 'jwk'});
}

function createVapidAuthorization(
  endpoint: string,
  config: VapidConfig,
  nowSeconds = Math.floor(Date.now() / 1000),
): {authorization: string; publicKey: string} {
  const audience = new URL(endpoint).origin;
  const header = toBase64Url(Buffer.from(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const payload = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: nowSeconds + 12 * 60 * 60,
        sub: config.subject || DEFAULT_SUBJECT,
      }),
    ),
  );
  const unsigned = `${header}.${payload}`;
  const key = vapidPrivateKeyObject(config);
  const signature = sign('sha256', Buffer.from(unsigned), {key, dsaEncoding: 'ieee-p1363'});
  const token = `${unsigned}.${toBase64Url(signature)}`;
  return {
    authorization: `vapid t=${token}, k=${config.publicKey}`,
    publicKey: config.publicKey,
  };
}

function deriveAes128GcmKeys(
  sharedSecret: Buffer,
  authSecret: Buffer,
  userAgentPublic: Buffer,
  appServerPublic: Buffer,
  salt: Buffer,
): {cek: Buffer; nonce: Buffer} {
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'ascii'),
    userAgentPublic,
    appServerPublic,
  ]);
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0', 'ascii'), 16),
  );
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0', 'ascii'), 12),
  );
  return {cek, nonce};
}

// RFC 8291 (aes128gcm) content encryption using built-in Node crypto.
export function encryptWebPushPayload(
  subscription: WebPushSubscription,
  payloadJson: string,
  options?: {salt?: Buffer; appServerPrivateKey?: Buffer},
): Uint8Array {
  const userAgentPublic = fromBase64Url(subscription.p256dh);
  const authSecret = fromBase64Url(subscription.auth);
  if (userAgentPublic.byteLength !== 65 || userAgentPublic[0] !== 0x04) {
    throw new RangeError('Invalid push encryption key.');
  }
  if (authSecret.byteLength !== 16) {
    throw new RangeError('Invalid push auth secret.');
  }
  const plaintext = Buffer.from(payloadJson, 'utf8');
  if (plaintext.byteLength > RECORD_SIZE - 17) {
    throw new RangeError('Push payload exceeds single-record limit.');
  }

  const ecdh = createECDH('prime256v1');
  if (options?.appServerPrivateKey) ecdh.setPrivateKey(options.appServerPrivateKey);
  else ecdh.generateKeys();
  const appServerPublic = ecdh.getPublicKey(undefined, 'uncompressed');
  const sharedSecret = ecdh.computeSecret(userAgentPublic);
  const salt = options?.salt ?? randomBytes(16);
  const {cek, nonce} = deriveAes128GcmKeys(sharedSecret, authSecret, userAgentPublic, appServerPublic, salt);

  const padded = Buffer.concat([plaintext, Buffer.from([0x02])]);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(16 + 4 + 1 + appServerPublic.byteLength);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(appServerPublic.byteLength, 20);
  appServerPublic.copy(header, 21);
  return Buffer.concat([header, ciphertext]);
}

// Used by unit tests to verify RFC 8291 interoperability end to end.
export function decryptWebPushPayload(
  encrypted: Uint8Array,
  recipientPrivateKey: string,
  authSecretEncoded: string,
): string {
  const buf = Buffer.from(encrypted);
  if (buf.byteLength < 86 + 17) throw new RangeError('Truncated push payload.');
  const salt = buf.subarray(0, 16);
  const keyLen = buf.readUInt8(20);
  if (keyLen !== 65 || buf.byteLength < 21 + keyLen + 17) {
    throw new RangeError('Invalid push payload header.');
  }
  const appServerPublic = buf.subarray(21, 21 + keyLen);
  const body = buf.subarray(21 + keyLen);
  const ciphertext = body.subarray(0, body.byteLength - 16);
  const tag = body.subarray(body.byteLength - 16);

  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(fromBase64Url(recipientPrivateKey));
  const userAgentPublic = ecdh.getPublicKey(undefined, 'uncompressed');
  const sharedSecret = ecdh.computeSecret(appServerPublic);
  const authSecret = fromBase64Url(authSecretEncoded);
  const {cek, nonce} = deriveAes128GcmKeys(sharedSecret, authSecret, userAgentPublic, appServerPublic, salt);

  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(tag);
  const padded = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  let end = padded.byteLength - 1;
  while (end >= 0 && padded[end] === 0x00) end--;
  if (end < 0 || padded[end] !== 0x02) throw new Error('Invalid Web Push padding delimiter.');
  return padded.subarray(0, end).toString('utf8');
}

export function getConfiguredVapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey || !isValidVapidPublicKey(publicKey)) return null;
  try {
    // Validate the private key matches a usable P-256 curve key before sending.
    const key = vapidPrivateKeyObject({publicKey, privateKey});
    void createPublicKey(key);
  } catch {
    return null;
  }
  return {
    publicKey,
    privateKey,
    subject: process.env.VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT,
  };
}

export async function sendWebPush(
  subscription: WebPushSubscription,
  payloadJson: string,
  vapid: VapidConfig,
  options?: {fetcher?: typeof fetch; allowedOrigins?: readonly string[]; ttlSeconds?: number; timeoutMs?: number},
): Promise<WebPushSendResult> {
  if (!isAllowedWebPushEndpoint(subscription.endpoint, options?.allowedOrigins)) {
    return {status: 'failed'};
  }
  const fetcher = options?.fetcher ?? globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 10000);
  try {
    const encrypted = encryptWebPushPayload(subscription, payloadJson);
    const {authorization} = createVapidAuthorization(subscription.endpoint, vapid);
    const response = await fetcher(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(options?.ttlSeconds ?? 86400),
        Urgency: 'normal',
      },
      body: Buffer.from(encrypted),
      redirect: 'error',
      signal: controller.signal,
    });
    if (response.status === 404 || response.status === 410) {
      return {status: 'gone', httpStatus: response.status};
    }
    if (response.ok) return {status: 'sent', httpStatus: response.status};
    return {status: 'failed', httpStatus: response.status};
  } catch {
    return {status: 'failed'};
  } finally {
    clearTimeout(timer);
  }
}
