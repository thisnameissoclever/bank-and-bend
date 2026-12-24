import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clearedFilters, filterSpots, sortSpots, WEIGHTS, type Spot} from '../lib/model.ts';
import {publicSpot} from '../lib/public-research.ts';
import {DEFAULT_STOCKING, recentStockingFirst, stockingSummary} from '../lib/stocking-view.ts';
import {stockedSpecies, stockingResults} from '../mobile/src/stocking-model.ts';

const spots = (JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[]).map(publicSpot);
const day = '2026-12-23';
const drive = (spot: Spot) => spot.state === 'WA' ? 20 : 100;

test('stocking results apply shared filters, qualification, recency, and road estimates', () => {
  const filters = {...clearedFilters(), states: ['WA', 'OR'], drive: 60};
  const qualified = filterSpots(spots, filters, {}, WEIGHTS, drive).filter((spot) => stockingSummary(spot.stocking, DEFAULT_STOCKING, day).qualifies);
  assert.ok(qualified.length > 0);
  assert.deepEqual(stockingResults(spots, filters, DEFAULT_STOCKING, day, WEIGHTS, drive), recentStockingFirst(qualified, DEFAULT_STOCKING, day));
  const options = {...DEFAULT_STOCKING, sort: 'drive'};
  assert.deepEqual(stockingResults(spots, filters, options, day, WEIGHTS, drive), sortSpots(qualified, 'drive', {}, WEIGHTS, drive));
});

test('stocked species search finds events even when absent from target species and applies size and species filters', () => {
  const filters = clearedFilters();
  const baseline = stockingResults(spots, filters, DEFAULT_STOCKING, day, WEIGHTS, drive);
  const candidate = baseline.find((spot) => (spot.stocking?.events ?? []).some((event) => event.species.toLowerCase().includes('rainbow')) && ![spot.name, spot.region, spot.state, spot.description, ...spot.species].join(' ').toLowerCase().includes('rainbow'));
  assert.ok(candidate);
  const found = stockingResults(spots, {...filters, query:'rainbow'}, DEFAULT_STOCKING, day, WEIGHTS, drive);
  assert.ok(found.some((spot) => spot.id === candidate.id));
  const constrained = {...DEFAULT_STOCKING, species: ['rainbow trout'], days: 30};
  assert.ok(stockingResults(spots, filters, constrained, day, WEIGHTS, drive).every((spot) => stockingSummary(spot.stocking, constrained, day).qualifies));
  assert.ok(stockedSpecies(spots).includes('rainbow trout'));
});
