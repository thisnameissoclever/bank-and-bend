import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { addBundleInputs }: { addBundleInputs: (contents: string) => string } = require('../mobile/plugins/with-catalog-inputs.cjs');

test('bundle input declarations are idempotent and cover workspace files', () => {
  const original = 'apply plugin: "com.facebook.react"\n';
  const output = addBundleInputs(original);
  assert.equal(addBundleInputs(output), output);
  assert.ok(output.startsWith(original));
  assert.match(output, /startsWith\('createBundle'\).*endsWith\('JsAndAssets'\)/);
  const paths = [...output.matchAll(/new File\(rootProject\.projectDir, '([^']+)'\)/g)].map(match => match[1]);
  const androidDir = path.resolve('mobile/android');
  assert.deepEqual(paths.map(value => path.resolve(androidDir, value)), [
    path.resolve('mobile/generated/catalog.json'),
    path.resolve('mobile/package.json'),
    path.resolve('mobile/pnpm-lock.yaml'),
    path.resolve('lib/package.json'),
    path.resolve('lib'),
  ]);
  assert.match(output, /inputs\.file\(new File\(rootProject\.projectDir, '\.\.\/generated\/catalog\.json'\)\)/);
  assert.match(output, /includes: \['\*\*\/\*\.ts', '\*\*\/\*\.tsx'\]/);
  assert.match(output, /excludes: \['node_modules\/\*\*'\]/);
});

test('malformed generated markers fail instead of silently dropping inputs', () => {
  assert.throws(() => addBundleInputs('// @generated begin bank-and-bend bundle inputs'), /Invalid.*markers/);
  assert.throws(() => addBundleInputs('// @generated end bank-and-bend bundle inputs'), /Invalid.*markers/);
});

test('a missing catalog remains a required Gradle input', () => {
  const output = addBundleInputs('');
  const declaration = output.split('\n').find(line => line.includes("'../generated/catalog.json'"));
  assert.equal(declaration?.trim(), "inputs.file(new File(rootProject.projectDir, '../generated/catalog.json'))");
  assert.doesNotMatch(output, /\.exists\(|\.optional\(/);
});
