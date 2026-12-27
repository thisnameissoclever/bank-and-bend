import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clearedFilters, DEFAULT_FILTERS, filterSpots, SCORE_LABELS, WEIGHTS} from '../lib/model.ts';
import type {Spot} from '../lib/model.ts';
import {
  availableFilters,
  clearRefiningFilters,
  clearStockingFilters,
  filterCameraRequest,
  hasRefiningFilters,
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

import {createSliderGesture, weightValue} from '../mobile/src/slider-gesture.ts';

test('slider touch sequences preview and commit using the original track coordinate', () => {
  const previews: number[] = [];
  const commits: number[] = [];
  const locks: boolean[] = [];
  const gesture = createSliderGesture({
    preview: (x) => previews.push(rangeValue(x, 114, 1, 10, 0.1)),
    commit: (x) => commits.push(rangeValue(x, 114, 1, 10, 0.1)),
    drag: (active) => locks.push(active),
    clear: () => {},
  });
  gesture.start({pageX: 100, pageY: 40, locationX: 57}, 1, false);
  gesture.move({pageX: 120, pageY: 42, locationX: 5}, 1, false);
  assert.deepEqual(previews, [7.3]);
  assert.deepEqual(commits, []);
  gesture.end({pageX: 130, pageY: 42, locationX: 4}, 0, false);
  assert.deepEqual(commits, [8.2]);
  assert.deepEqual(locks, [true, false]);
  gesture.start({pageX: 100, pageY: 40, locationX: 57}, 1, false);
  gesture.move({pageX: 70, pageY: 40, locationX: 500}, 1, false);
  gesture.end({pageX: 60, pageY: 40, locationX: 500}, 0, false);
  assert.equal(commits[1], 1.9);
});

test('sliders handle taps, vertical scroll, cancellation, disabled state, and multiple touches', () => {
  const commits: number[] = [];
  const locks: boolean[] = [];
  const gesture = createSliderGesture({preview: () => {}, commit: (x) => commits.push(x), drag: (v) => locks.push(v), clear: () => {}});
  const start = {pageX: 100, pageY: 50, locationX: 35};
  gesture.start(start, 1, false);
  gesture.end({...start, pageX: 102}, 0, false);
  assert.deepEqual(commits, [37]);
  gesture.start(start, 1, false);
  gesture.move({...start, pageY: 70}, 1, false);
  gesture.end({...start, pageY: 70}, 0, false);
  gesture.start(start, 1, false);
  gesture.move({...start, pageX: 120}, 1, false);
  gesture.cancel();
  gesture.end({...start, pageX: 130}, 0, false);
  gesture.start(start, 1, true);
  gesture.end(start, 0, false);
  gesture.start(start, 1, false);
  gesture.move({...start, pageX: 120}, 2, false);
  gesture.end({...start, pageX: 130}, 0, false);
  assert.deepEqual(commits, [37]);
  assert.deepEqual(locks, [true, false]);
});

test('shared gesture commits snapped drive steps and whole account weights', () => {
  let drive = 0;
  let weight = 0;
  const start = {pageX: 40, pageY: 20, locationX: 7};
  const driveGesture = createSliderGesture({preview: () => {}, commit: (x) => { drive = rangeValue(x, 114, 15, 150, 5); }, drag: () => {}, clear: () => {}});
  driveGesture.start(start, 1, false);
  driveGesture.move({...start, pageX: 92}, 1, false);
  driveGesture.end({...start, pageX: 92}, 0, false);
  assert.equal(drive, 85);
  const weightGesture = createSliderGesture({preview: () => {}, commit: (x) => { weight = weightValue(x, 118, 18); }, drag: () => {}, clear: () => {}});
  weightGesture.start({...start, locationX: 9}, 1, false);
  weightGesture.move({...start, pageX: 73}, 1, false);
  weightGesture.end({...start, pageX: 73}, 0, false);
  assert.equal(weight, 33);
});

test('clearing refinements retains the search and sort while removing shared and stocking filters', () => {
  const original = {...DEFAULT_FILTERS, query: 'salmon', species: ['trout'], minOverall: 8};
  const stocking = {days: 30, sizes: ['catchable'] as ('catchable')[], species: ['trout'], sort: 'name'};
  const filters = clearRefiningFilters(original);
  const options = clearStockingFilters(stocking);
  assert.deepEqual(filters, {...clearedFilters(), query: 'salmon'});
  assert.deepEqual(options, {days: 0, sizes: [], species: [], sort: 'name'});
  assert.equal(hasRefiningFilters(filters, options), false);
  assert.equal(hasRefiningFilters(original, options), true);
  assert.equal(hasRefiningFilters(filters, stocking), true);
  assert.equal(original.species[0], 'trout');
  assert.equal(stocking.days, 30);
});

test('a changed drive limit uses the origin and other filter changes fit results', () => {
  const before = clearedFilters();
  const drive = {...before, drive: 40};
  assert.deepEqual(filterCameraRequest(before, drive, true), {kind: 'drive', minutes: 40});
  assert.deepEqual(filterCameraRequest(before, drive, false), {kind: 'fit'});
  assert.deepEqual(filterCameraRequest(before, {...before, species: ['trout']}, true), {kind: 'fit'});
});
