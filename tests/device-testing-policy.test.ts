import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function normalized(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8').replace(/\s+/g, ' ');
}

test('devices CLI exports physical-device reservation commands and reports them in usage', async () => {
  const mod = (await import(new URL('../scripts/android-emulator.mjs', import.meta.url).href)) as {
    claimPhysical?: unknown;
    releasePhysical?: unknown;
    main: (args?: string[]) => Promise<void>;
  };
  assert.equal(typeof mod.claimPhysical, 'function');
  assert.equal(typeof mod.releasePhysical, 'function');
  await assert.rejects(
    () => mod.main(['invalid-cmd']),
    /Usage:.*claim-physical.*release-physical/,
  );
});

test('ADR 0019 documents the physical Android device commands and ADR 0010 links to it', () => {
  const adr0010 = normalized('docs/adr/0010-builds-testing-and-cost.md');
  const adr0019 = normalized('docs/adr/0019-shared-android-emulator.md');

  assert.match(adr0019, /physical-device/);
  assert.match(adr0019, /npm run devices -- claim-physical/);
  assert.match(adr0019, /npm run devices -- release-physical/);
  assert.match(adr0010, /\]\((?:\.\/)?0019-shared-android-emulator\.md(?:#[^)]*)?\)/);
  assert.doesNotMatch(adr0010, /\bowner\s+tests\s+on\s+an?\s+android\b/i);
});
