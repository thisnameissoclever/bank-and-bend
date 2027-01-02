import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMapScoreSpacing} from '../mobile/src/map-score-spacing.ts';
import {densityMetrics} from '../mobile/src/display-density.ts';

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

test('display density supplies the shared spacing contract', () => {
  const expected = {
    cardPadding: [18, 14, 8], topGap: [10, 8, 6], footerTop: [16, 12, 8],
    exploreFooterPad: [14, 11, 6], exploreActionTop: [14, 10, 6],
    bodyGap: [8, 5, 3], lineGap: [8, 6, 5], listInset: [22, 18, 12],
    itemGap: [14, 10, 6], sectionGap: [22, 18, 12], settingsTop: [12, 8, 6],
    settingsSide: [20, 16, 10], settingsBottom: [18, 14, 8], segmentTop: [14, 10, 6],
  };
  for (const density of Object.values(densityMetrics)) {
    assert.deepEqual(Object.keys(density).sort(), Object.keys(expected).sort());
  }
  for (const [field, values] of Object.entries(expected)) {
    const key = field as keyof typeof expected;
    assert.deepEqual([densityMetrics.comfy[key], densityMetrics.balanced[key], densityMetrics.dense[key]], values);
    assert.ok(values[0] > values[1] && values[1] > values[2], `${field} must decrease with density`);
  }
});
