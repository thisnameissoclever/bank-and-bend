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

test('ADR 0010, ADR 0019, and lessons-learned agree on the physical Android device procedure', () => {
  const adr0010 = normalized('docs/adr/0010-builds-testing-and-cost.md');
  const adr0019 = normalized('docs/adr/0019-shared-android-emulator.md');
  const lessons = normalized('docs/lessons-learned.md');

  for (const [name, text] of [
    ['docs/adr/0010-builds-testing-and-cost.md', adr0010],
    ['docs/adr/0019-shared-android-emulator.md', adr0019],
    ['docs/lessons-learned.md', lessons],
  ] as const) {
    assert.match(text, /physical-device/, `${name} must name physical-device`);
    assert.match(text, /npm run devices -- claim-physical/, `${name} must document claim-physical`);
    assert.match(text, /npm run devices -- release-physical/, `${name} must document release-physical`);
  }

  assert.doesNotMatch(adr0010, /\bowner\s+tests\s+on\s+an?\s+android\b/i);
});
