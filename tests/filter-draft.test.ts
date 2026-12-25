import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clearedFilters, DEFAULT_FILTERS, filterSpots, SCORE_LABELS, WEIGHTS} from '../lib/model.ts';
import type {Spot} from '../lib/model.ts';
import {
  availableFilters,
  gestureIntent,
  rangeValue,
  setScoreMinimum,
} from '../mobile/src/filter-draft.ts';

const spots = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
const noDrive = () => null;

test('guest preview and applied filters both use the website model without personal restrictions', () => {
  const draft = {
    ...DEFAULT_FILTERS,
    visited: ['visited'],
    minRating: 8,
    favorites: true,
    species: ['trout'],
  };
  const applied = availableFilters(draft, false);
  const expected = {...draft, visited: [], minRating: 0, favorites: false};
  assert.deepEqual(applied, expected);
  assert.deepEqual(
    filterSpots(spots, applied, {}, WEIGHTS, noDrive),
    filterSpots(spots, expected, {}, WEIGHTS, noDrive),
  );
  assert.deepEqual(availableFilters(draft, true), draft);
  assert.deepEqual(draft.visited, ['visited']);
});

test('score edits preserve other thresholds and reset matches the website', () => {
  const initial = {...DEFAULT_FILTERS, minScores: {seclusion: 4}};
  for (const key of Object.keys(SCORE_LABELS) as (keyof typeof SCORE_LABELS)[]) {
    const changed = setScoreMinimum(initial, key, 7);
    assert.equal(changed.minScores[key], 7);
    if (key !== 'seclusion') assert.equal(changed.minScores.seclusion, 4);
    assert.equal(initial.minScores.seclusion, 4);
  }
  const cleared = availableFilters(clearedFilters(), false);
  assert.deepEqual(cleared, clearedFilters());
  assert.deepEqual(
    filterSpots(spots, cleared, {}, WEIGHTS, noDrive),
    filterSpots(spots, clearedFilters(), {}, WEIGHTS, noDrive),
  );
});

test('range positions clamp and round to score and drive increments', () => {
  assert.equal(rangeValue(-10, 114, 1, 10, 0.1), 1);
  assert.equal(rangeValue(57, 114, 1, 10, 0.1), 5.5);
  assert.equal(rangeValue(300, 114, 1, 10, 1), 10);
  assert.equal(rangeValue(57, 114, 15, 150, 5), 85);
});

test('slider gesture intent distinguishes taps, horizontal drags, and vertical scrolling', () => {
  assert.equal(gestureIntent(4, 5), 'tap');
  assert.equal(gestureIntent(12, 3), 'horizontal');
  assert.equal(gestureIntent(-9, 2), 'horizontal');
  assert.equal(gestureIntent(2, -12), 'vertical');
  assert.equal(gestureIntent(9, 9), 'vertical');
});


test('favorite-only access keeps favorites without exposing other journal filters', () => {
  const draft = {...DEFAULT_FILTERS, visited: ['visited'], minRating: 8, favorites: true};
  assert.deepEqual(availableFilters(draft, false, true), {...draft, visited: [], minRating: 0});
  assert.deepEqual(availableFilters(draft, false, false), {...draft, visited: [], minRating: 0, favorites: false});
  assert.deepEqual(availableFilters(draft, true, true), draft);
});
