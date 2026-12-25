export const AUTH_CALLBACK = 'com.bankandbend.app://auth/callback';

export function requireS256Authorization(value: string): void {
  const query = new URL(value).searchParams;
  const methods = query.getAll('code_challenge_method');
  const challenges = query.getAll('code_challenge');
  if (methods.length !== 1 || methods[0].toLowerCase() !== 's256'
      || challenges.length !== 1 || !/^[A-Za-z0-9_-]{43}$/.test(challenges[0])) {
    throw new Error('Secure authentication is unavailable');
  }
}

const INVALID_SESSION_CODES = new Set([
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_expired',
  'session_not_found',
  'user_not_found',
  'user_banned',
  'bad_jwt',
]);

export function classifyFailedSessionRestore(
  error: {name?: string; code?: string} | null | undefined,
): 'invalid' | 'retry' {
  if (!error) return 'invalid';
  if (error.name === 'AuthSessionMissingError') return 'invalid';
  if (error.code && INVALID_SESSION_CODES.has(error.code)) return 'invalid';
  return 'retry';
}

export function callbackCode(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'com.bankandbend.app:' || url.hostname !== 'auth' || url.pathname !== '/callback'
      || url.username || url.password || url.port || url.hash || url.searchParams.getAll('code').length !== 1
      || url.searchParams.has('error')) throw new Error('Invalid authentication callback');
  const code = url.searchParams.get('code');
  if (!code) throw new Error('Missing authentication code');
  return code;
}
