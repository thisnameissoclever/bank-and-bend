#!/usr/bin/env node
// Builds the upload-signed Android release (Play bundle and a universal APK for device tests) from
// this checkout, inside the shared heavy-run queue so it never overlaps another build or emulator.
//
// Reads signing and public build settings from the main checkout's private .env and the keystore
// in its .local-signing folder (docs/adr/0022-credential-storage.md). Prints no secret.
// Needs mobile/android to exist already (expo prebuild) with the upload signing block in its
// app/build.gradle. That folder is not tracked, so the script refuses any output that is not signed
// with the upload key.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BUILD_ENV_KEYS = [
  'EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'GOOGLE_MAPS_ANDROID_KEY',
  'ANDROID_UPLOAD_KEYSTORE_PASSWORD', 'ANDROID_UPLOAD_KEY_ALIAS', 'ANDROID_UPLOAD_KEY_PASSWORD',
];
const KEYSTORE = path.join('.local-signing', 'bank-and-bend-upload.jks');
const BUDGET_MINUTES = 45;

export function parseEnvFile(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

export function buildEnvironment({ base, fileValues, keystoreFile }) {
  const missing = BUILD_ENV_KEYS.filter(key => !(base[key] || fileValues[key]));
  if (missing.length) throw new Error(`Missing build settings: ${missing.join(', ')}`);
  // The Play bundle is a store build, which is what turns on the store update prompts.
  const env = { EXPO_PUBLIC_STORE_BUILD: 'true', ...base, NODE_ENV: 'production', ANDROID_UPLOAD_KEYSTORE_FILE: keystoreFile };
  for (const key of BUILD_ENV_KEYS) env[key] = base[key] || fileValues[key];
  return env;
}

function mainCheckout(root) {
  const common = execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
    encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  return path.dirname(path.resolve(root, common));
}

export function sha256Fingerprint(text) {
  const match = /SHA-?256(?: digest)?:\s*([0-9A-Fa-f:]{64,95})/.exec(text);
  return match ? match[1].replace(/:/g, '').toLowerCase() : null;
}

function capture(command, args, options) {
  return execFileSync(command, args, { ...options, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
}

// A regenerated mobile/android signs release builds with the debug key and still builds cleanly.
function assertUploadSigned(apk, bundle, keystoreFile, env) {
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
  if (!sdk) throw new Error('ANDROID_HOME is not set, so the signing certificate cannot be checked.');
  const tools = path.join(sdk, 'build-tools');
  const newest = fs.readdirSync(tools).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  const apksigner = path.join(tools, newest, process.platform === 'win32' ? 'apksigner.bat' : 'apksigner');
  const signed = sha256Fingerprint(capture(apksigner, ['verify', '--print-certs', apk], { env, shell: process.platform === 'win32' }));
  const expected = sha256Fingerprint(capture('keytool', ['-list', '-v', '-keystore', keystoreFile,
    '-alias', env.ANDROID_UPLOAD_KEY_ALIAS, '-storepass:env', 'ANDROID_UPLOAD_KEYSTORE_PASSWORD'], { env }));
  // apksigner cannot read a bundle, which is signed as a plain jar, so keytool reads that one.
  const bundleSigned = sha256Fingerprint(capture('keytool', ['-printcert', '-jarfile', bundle], { env }));
  if (!signed || !expected || signed !== expected) {
    throw new Error('The built APK is not signed with the upload key. Restore the upload signing block in mobile/android/app/build.gradle.');
  }
  if (bundleSigned !== expected) {
    throw new Error('The built bundle is not signed with the upload key. Restore the upload signing block in mobile/android/app/build.gradle.');
  }
}

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, windowsHide: true, stdio: ['ignore', options.log, options.log] });
    child.on('error', reject);
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`${path.basename(command)} exited with ${code}`))));
  });
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const main = mainCheckout(root);
  const android = path.join(root, 'mobile', 'android');
  if (!fs.existsSync(path.join(android, 'gradlew.bat'))) throw new Error('mobile/android is missing; run expo prebuild first.');
  const keystoreFile = path.join(main, KEYSTORE);
  if (!fs.existsSync(keystoreFile)) throw new Error(`Upload keystore not found in the main checkout (${KEYSTORE}).`);
  const envFile = path.join(main, '.env');
  const env = buildEnvironment({
    base: process.env,
    fileValues: fs.existsSync(envFile) ? parseEnvFile(fs.readFileSync(envFile, 'utf8')) : {},
    keystoreFile,
  });
  const out = path.join(root, '.local-build');
  fs.mkdirSync(out, { recursive: true });
  const logPath = path.join(out, 'android-release-build.log');
  const log = fs.openSync(logPath, 'w');
  const queueRoot = process.env.STFUAI_MOBILE_ROOT || path.join(path.dirname(main), 'STFUAI-Podcasts-Mobile');
  const { withHeavyRunSlot } = await import(pathToFileURL(path.join(queueRoot, 'scripts', 'heavy-run-queue.mjs')).href);
  const gradle = path.join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  await withHeavyRunSlot({ label: 'Bank & Bend release build', budgetMinutes: BUDGET_MINUTES, worktree: root, env: process.env }, async slot => {
    if (!slot?.ticket || slot.unqueued) throw new Error('The shared heavy-run queue did not grant a ticket.');
    await run(process.execPath, ['--experimental-strip-types', path.join(root, 'scripts', 'build-mobile-seed.ts'), '--live'], { cwd: path.join(root, 'mobile'), env, log });
    await run(gradle, [':app:assembleRelease', ':app:bundleRelease', '--no-daemon', '--max-workers=2'], { cwd: android, env, log, shell: process.platform === 'win32' });
  });
  fs.closeSync(log);
  const outputs = path.join(android, 'app', 'build', 'outputs');
  assertUploadSigned(path.join(outputs, 'apk', 'release', 'app-release.apk'),
    path.join(outputs, 'bundle', 'release', 'app-release.aab'), keystoreFile, env);
  const copies = [
    [path.join(outputs, 'apk', 'release', 'app-release.apk'), path.join(out, 'bank-and-bend-release.apk')],
    [path.join(outputs, 'bundle', 'release', 'app-release.aab'), path.join(out, 'bank-and-bend-release.aab')],
  ];
  for (const [from, to] of copies) {
    fs.copyFileSync(from, to);
    console.log(`${to} (${(fs.statSync(to).size / 1048576).toFixed(1)} MB)`);
  }
  console.log(`Log: ${logPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`${error.message} (log: .local-build/android-release-build.log)`);
    process.exitCode = 1;
  });
}
