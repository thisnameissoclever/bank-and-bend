import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clearedFilters, filterSpots, sortSpots, WEIGHTS, type Spot} from '../lib/model.ts';
import {publicSpot} from '../lib/public-research.ts';
import {DEFAULT_STOCKING, recentStockingFirst, stockingSummary} from '../lib/stocking-view.ts';
import {stockedSpecies, stockingResults} from '../mobile/src/stocking-model.ts';
import {exploreResults, initialExploreState} from '../mobile/src/explore-model.ts';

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

test('paid private waters stay out of mobile stocking results while paid public access qualifies', () => {
  const privateSpots = spots.filter((spot) => spot.paidFishing?.privateWater);
  const publicPaid = spots.find((spot) => spot.id === 'silver-lake-resort-docks');
  assert.ok(publicPaid);
  const result = stockingResults([...privateSpots, publicPaid], clearedFilters(), DEFAULT_STOCKING, '2026-02-01', WEIGHTS, drive);
  assert.deepEqual(result.map((spot) => spot.id), [publicPaid.id]);
});

test('saved payment choices filter private waters and public Turner in mobile Explore', () => {
  const privateSpots = spots.filter((spot) => spot.paidFishing?.privateWater);
  const publicTurner = spots.find((spot) => spot.id === 'or-turner-bank');
  assert.ok(publicTurner);
  assert.ok(privateSpots.some((spot) => spot.id === 'ofc-hartland-lake'));
  assert.ok(privateSpots.some((spot) => spot.id === 'ofc-turner-lake'));
  const candidates = [...privateSpots, publicTurner];
  for (const payment of ['paid', 'unpaid'] as const) {
    const state = initialExploreState({filters: {...clearedFilters(), payment, availability: []}, sort: 'name'});
    assert.equal(state.filters.payment, payment);
    assert.deepEqual(state.filters.availability, []);
    const result = exploreResults(candidates, state.filters, state.sort, WEIGHTS, {}, drive);
    assert.deepEqual(new Set(result.map((spot) => spot.id)), new Set((payment === 'paid' ? privateSpots : [publicTurner]).map((spot) => spot.id)));
  }
});
