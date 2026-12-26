import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';

export const GUEST_COMMENTER_COOKIE = 'bb_guest_commenter';
export const GUEST_COMMENTER_HEADER = 'x-guest-token';

const GUEST_ID_PATTERN = /^gst_[0-9a-f]{24}$/;

function resolveGuestSecret(explicit?: string): string | null {
  const candidate = explicit ??
    process.env.COMMENT_GUEST_SECRET ??
    process.env.NEON_AUTH_COOKIE_SECRET ??
    process.env.SUPABASE_DATABASE_URL;
  if (!candidate || candidate.trim().length < 16) return null;
  return createHmac('sha256', candidate).update('bank-and-bend:guest-commenter:v1').digest('hex');
}

function signGuestId(guestId: string, secret: string): string {
  return createHmac('sha256', secret).update(guestId).digest('base64url');
}

export function createSignedGuestToken(explicitSecret?: string): {guestId: string; token: string} | null {
  const secret = resolveGuestSecret(explicitSecret);
  if (!secret) return null;
  const guestId = `gst_${randomBytes(12).toString('hex')}`;
  return {guestId, token: `${guestId}.${signGuestId(guestId, secret)}`};
}

export function verifySignedGuestToken(token: string | null | undefined, explicitSecret?: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const secret = resolveGuestSecret(explicitSecret);
  if (!secret) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const guestId = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!GUEST_ID_PATTERN.test(guestId) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
  const expected = signGuestId(guestId, secret);
  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return null;
  return guestId;
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function readVerifiedGuestId(request: Request, explicitSecret?: string): string | null {
  const headerToken = request.headers.get(GUEST_COMMENTER_HEADER);
  if (headerToken) {
    return verifySignedGuestToken(headerToken.trim(), explicitSecret);
  }
  const cookieToken = parseCookieHeader(request.headers.get('cookie'), GUEST_COMMENTER_COOKIE);
  return verifySignedGuestToken(cookieToken, explicitSecret);
}

export function guestCookieHeader(token: string, requestUrl: string): string {
  const isHttps = new URL(requestUrl).protocol === 'https:';
  return `${GUEST_COMMENTER_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${isHttps ? '; Secure' : ''}`;
}
