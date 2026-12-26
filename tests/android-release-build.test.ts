import test from 'node:test';
import assert from 'node:assert/strict';
import {buildEnvironment, parseEnvFile, sha256Fingerprint} from '../scripts/android-release-build.mjs';

const complete = {
  EXPO_PUBLIC_SUPABASE_URL: 'u', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k', GOOGLE_MAPS_ANDROID_KEY: 'm',
  ANDROID_UPLOAD_KEYSTORE_PASSWORD: 'p', ANDROID_UPLOAD_KEY_ALIAS: 'a', ANDROID_UPLOAD_KEY_PASSWORD: 'q',
};

test('the env file parser reads plain and quoted values and skips comments', () => {
  assert.deepEqual(parseEnvFile('# note\nA=1\r\nB="two words"\nC=\'x\'\nnot a line\n'), {A: '1', B: 'two words', C: 'x'});
});

test('the build environment takes settings from the file, prefers the shell, and points at the keystore', () => {
  const env = buildEnvironment({base: {PATH: 'p', GOOGLE_MAPS_ANDROID_KEY: 'shell'}, fileValues: complete, keystoreFile: 'K'});
  assert.equal(env.GOOGLE_MAPS_ANDROID_KEY, 'shell');
  assert.equal(env.ANDROID_UPLOAD_KEY_ALIAS, 'a');
  assert.equal(env.ANDROID_UPLOAD_KEYSTORE_FILE, 'K');
  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.EXPO_PUBLIC_STORE_BUILD, 'true');
  assert.equal(env.PATH, 'p');
});

test('a missing setting stops the build and names only the setting', () => {
  const {ANDROID_UPLOAD_KEY_PASSWORD: _omitted, ...partial} = complete;
  assert.throws(() => buildEnvironment({base: {}, fileValues: partial, keystoreFile: 'K'}), /Missing build settings: ANDROID_UPLOAD_KEY_PASSWORD$/);
});

test('certificate fingerprints from apksigner and keytool compare equal', () => {
  const hex = 'ab'.repeat(32);
  const colons = hex.toUpperCase().match(/../g)!.join(':');
  assert.equal(sha256Fingerprint(`Signer #1 certificate SHA-256 digest: ${hex}\n`), hex);
  assert.equal(sha256Fingerprint(`Certificate fingerprints:\n\t SHA1: 00:11\n\t SHA256: ${colons}\n`), hex);
  assert.equal(sha256Fingerprint('no certificate here'), null);
});
