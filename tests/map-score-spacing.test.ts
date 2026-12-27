import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMapScoreSpacing} from '../mobile/src/map-score-spacing.ts';

test('restores each supported device spacing preference', () => {
  for (const value of ['comfy', 'balanced', 'dense'] as const) {
    assert.equal(normalizeMapScoreSpacing(value), value);
  }
});

test('defaults missing and unrecognized saved preferences to balanced', () => {
  for (const value of [undefined, null, '', 'wide', 'Balanced', 1, {}, []]) {
    assert.equal(normalizeMapScoreSpacing(value), 'balanced');
  }
});
