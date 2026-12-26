import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('ADR 0010 and lessons-learned require agent testing on attached unlocked physical Android hardware', () => {
  const adr = readFileSync(resolve(root, 'docs/adr/0010-builds-testing-and-cost.md'), 'utf8');
  assert.match(adr, /reserve `physical-device`/);
  assert.match(adr, /attached unlocked physical Android hardware/);
  assert.match(adr, /T3 Code's Device panel/);
  assert.doesNotMatch(adr, /The owner tests on an Android phone/);

  const lessons = readFileSync(resolve(root, 'docs/lessons-learned.md'), 'utf8');
  assert.match(lessons, /Test release builds on attached physical Android hardware before handoff/);
  assert.match(lessons, /reserve `physical-device`/);
});
