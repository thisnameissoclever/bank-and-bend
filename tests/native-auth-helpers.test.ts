import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {callbackCode, classifyFailedSessionRestore, requireS256Authorization} from '../mobile/src/native-auth-helpers.ts';

test('only opens an authorization URL with a single SHA-256 challenge', () => {
  const challenge = 'A'.repeat(43);
  assert.doesNotThrow(() => requireS256Authorization(`https://example.test/authorize?code_challenge_method=S256&code_challenge=${challenge}`));
  for (const value of [
    `https://example.test/authorize?code_challenge_method=plain&code_challenge=${challenge}`,
    'https://example.test/authorize?code_challenge_method=s256&code_challenge=',
    `https://example.test/authorize?code_challenge_method=s256&code_challenge=${challenge}&code_challenge=${challenge}`,
    `https://example.test/authorize?code_challenge_method=s256&code_challenge_method=plain&code_challenge=${challenge}`,
  ]) assert.throws(() => requireS256Authorization(value));
});

test('accepts a code only at the app authentication callback', () => {
  assert.equal(callbackCode('com.bankandbend.app://auth/callback?code=abc&sb_flow_id=flow'), 'abc');
  for (const value of [
    'https://auth/callback?code=abc',
    'com.bankandbend.app://elsewhere/callback?code=abc',
    'com.bankandbend.app://auth/callback/extra?code=abc',
    'com.bankandbend.app://auth/callback?code=abc&code=def',
    'com.bankandbend.app://auth/callback?code=abc&error=denied',
    'com.bankandbend.app://auth/callback?code=abc#fragment',
    'com.bankandbend.app://auth/callback?code=',
  ]) assert.throws(() => callbackCode(value));
});

test('classifies dead refresh tokens, missing sessions, and invalid stored sessions as invalid', () => {
  for (const code of ['refresh_token_not_found', 'refresh_token_already_used', 'session_expired', 'session_not_found', 'user_not_found', 'user_banned', 'bad_jwt']) {
    assert.equal(classifyFailedSessionRestore({name: 'AuthApiError', code}), 'invalid');
  }
  assert.equal(classifyFailedSessionRestore({name: 'AuthSessionMissingError'}), 'invalid');
  assert.equal(classifyFailedSessionRestore({name: 'AuthRetryableFetchError'}), 'retry');
  assert.equal(classifyFailedSessionRestore({name: 'AuthApiError', code: 'over_request_rate_limit'}), 'retry');
  assert.equal(classifyFailedSessionRestore({name: 'AuthApiError', code: 'network_error'}), 'retry');
  assert.equal(classifyFailedSessionRestore({name: 'Error'}), 'retry');
  assert.equal(classifyFailedSessionRestore(null), 'invalid');
  assert.equal(classifyFailedSessionRestore(undefined), 'invalid');
});
