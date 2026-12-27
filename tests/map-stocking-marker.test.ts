import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {StockingEvent, StockingReview} from '../lib/stocking.ts';
import {DEFAULT_STOCKING, stockingMarker} from '../lib/stocking-view.ts';
import {mapStockingMarker} from '../mobile/src/map-stocking-marker.ts';

const event = (patch: Partial<StockingEvent> = {}): StockingEvent => ({date: '2026-11-09', through: '2026-11-13', status: 'confirmed', species: 'Rainbow', quantity: 1000, size: 'Legals', sourceIds: [], ...patch});
const review = (events: StockingEvent[]): StockingReview => ({waterbody: 'Test', status: 'confirmed-record', summary: '', checkedAt: '2026-12-01', nextReviewAt: '2027-01-01', sourceIds: [], events});
const marker = (r: StockingReview | undefined, day: string) => mapStockingMarker(r, DEFAULT_STOCKING, day);

test('Turner Lake mixed-unit flag and accessible label use elapsed days', () => {
  const spots = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as {id: string; stocking: StockingReview}[];
  const turner = spots.find(spot => spot.id === 'or-turner-bank')!.stocking;
  assert.equal(stockingMarker(turner, DEFAULT_STOCKING, '2026-12-27').flag, '44d-1mo');
  assert.deepEqual(marker(turner, '2026-12-27'), {flag: '44-48d', label: '44 to 48 days ago', assumed: false});
});

test('other marker cases retain the core flag and label', () => {
  const cases: [StockingReview | undefined, string][] = [
    [review([event()]), '2026-12-12'],
    [review([event()]), '2027-01-15'],
    [review([event({date: '2026-11-01', through: undefined, datePrecision: 'month'})]), '2026-12-27'],
    [review([event({status: 'scheduled'})]), '2026-12-27'],
    [review([event({date: '2027-01-01', through: '2027-01-05', status: 'scheduled'})]), '2026-12-27'],
    [undefined, '2026-12-27'],
  ];
  for (const [r, day] of cases) assert.deepEqual(marker(r, day), stockingMarker(r, DEFAULT_STOCKING, day));
});

test('an ongoing confirmed window caps the newest date at today', () => {
  const r = review([event({date: '2026-11-09', through: '2026-12-31'})]);
  assert.deepEqual(marker(r, '2026-12-27'), {flag: '0-48d', label: '0 to 48 days ago', assumed: false});
});
