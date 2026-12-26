export const PRODUCTION_API_ORIGIN = 'https://bankandbend.com';

// Only production HTTPS or an explicit local loopback port may override API requests.
export function resolveMobileApiOrigin(raw = process.env.EXPO_PUBLIC_API_ORIGIN): string {
  if (!raw || !raw.trim()) return PRODUCTION_API_ORIGIN;
  const parsed = new URL(raw.trim());
  if (
    parsed.username ||
    parsed.password ||
    (parsed.pathname !== '/' && parsed.pathname !== '') ||
    parsed.search ||
    parsed.hash
  ) {
    throw new RangeError('Unsupported mobile API origin');
  }
  if (parsed.origin === PRODUCTION_API_ORIGIN) return PRODUCTION_API_ORIGIN;
  if (parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1' && parsed.port !== '') {
    return parsed.origin;
  }
  throw new RangeError('Unsupported mobile API origin');
}
