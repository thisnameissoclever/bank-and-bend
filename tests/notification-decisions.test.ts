import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideFavoriteNotifications, decideNearbyNotifications } from '../lib/notification-decisions.ts';
import type { FavoriteSettings, NearbySettings, NotificationSpot } from '../lib/notification-decisions.ts';

const spot = (changes: Partial<NotificationSpot> = {}): NotificationSpot => ({ stocking: [], waterQualityAdvisoryId: null, active: true, seasonalScore: 7, overallScore: 7, ...changes });
const favorites: FavoriteSettings = { accountId: 'account', favoriteIds: ['a', 'b'] };
const nearby: NearbySettings = { stocked: true, newSpot: true, goodSpot: true };
const run = <S>(settings: S, snapshot: Record<string, NotificationSpot>) => ({ settings, snapshot });
const delivery = (id: string, status: 'confirmed' | 'scheduled' = 'confirmed') => ({ id, status });

test('favorite changes are grouped deterministically and confirmed identities control stocking', () => {
  const old = run(favorites, { b: spot(), a: spot({ stocking: [delivery('old')], active: false }) });
  const current = run(favorites, { b: spot({ stocking: [delivery('b')], seasonalScore: 8 }), a: spot({ stocking: [delivery('scheduled', 'scheduled'), delivery('old'), delivery('new')], active: true, waterQualityAdvisoryId: 'advisory' }) });
  assert.deepEqual(decideFavoriteNotifications(old, current), [
    { type: 'stocked', spotIds: ['a', 'b'] }, { type: 'prospects', spotIds: ['b'] },
    { type: 'reopened', spotIds: ['a'] }, { type: 'advisory', spotIds: ['a'] },
  ]);
  assert.deepEqual(decideFavoriteNotifications(current, run(favorites, { ...current.snapshot, a: spot({ ...current.snapshot.a, stocking: [...current.snapshot.a.stocking].reverse() }) })), []);
  assert.deepEqual(decideFavoriteNotifications(old, run(favorites, { a: spot({ stocking: [delivery('old'), delivery('scheduled', 'scheduled')] }), b: spot() })), [{ type: 'reopened', spotIds: ['a'] }]);
});

test('favorite baselines, account changes, toggles, favorites, thresholds, and null scores do not release history', () => {
  const before = run(favorites, { a: spot(), b: spot() });
  const changed = run(favorites, { a: spot({ seasonalScore: 9, stocking: [delivery('x')], waterQualityAdvisoryId: 'water' }), b: spot() });
  assert.deepEqual(decideFavoriteNotifications(null, changed), []);
  assert.deepEqual(decideFavoriteNotifications(run({ ...favorites, accountId: 'other' }, before.snapshot), changed), []);
  assert.deepEqual(decideFavoriteNotifications(run({ ...favorites, favoriteIds: ['b'] }, before.snapshot), changed), []);
  assert.deepEqual(decideFavoriteNotifications(run({ ...favorites, enabled: false }, before.snapshot), changed), []);
  assert.deepEqual(decideFavoriteNotifications(run({ ...favorites, stocked: false, prospects: false, advisory: false }, before.snapshot), changed), []);
  assert.deepEqual(decideFavoriteNotifications(run({ ...favorites, prospectsThreshold: 9 }, before.snapshot), run(favorites, { a: spot({ seasonalScore: 8 }), b: spot() })), []);
  assert.deepEqual(decideFavoriteNotifications(run(favorites, { a: spot({ seasonalScore: null }) }), run(favorites, { a: spot({ seasonalScore: 8 }) })), []);
});

test('crossings can recur and water-quality identity changes trigger only on onset or change', () => {
  const state = (score: number, advisory: string | null) => run(favorites, { a: spot({ seasonalScore: score, waterQualityAdvisoryId: advisory }) });
  assert.deepEqual(decideFavoriteNotifications(state(7, null), state(8, 'one')), [{ type: 'prospects', spotIds: ['a'] }, { type: 'advisory', spotIds: ['a'] }]);
  assert.deepEqual(decideFavoriteNotifications(state(8, 'one'), state(9, 'one')), []);
  assert.deepEqual(decideFavoriteNotifications(state(9, 'one'), state(7, null)), []);
  assert.deepEqual(decideFavoriteNotifications(state(7, 'one'), state(8, 'two')), [{ type: 'prospects', spotIds: ['a'] }, { type: 'advisory', spotIds: ['a'] }]);
});

test('nearby decisions apply independent distances, suppress favorites, and never return position', () => {
  const before = run(nearby, { a: spot(), b: spot(), c: spot() });
  const after = run(nearby, { a: spot({ stocking: [delivery('a')], overallScore: 8 }), b: spot({ stocking: [delivery('b')], overallScore: 8 }), c: spot({ stocking: [delivery('c')] }), d: spot() });
  const distance = (id: string) => ({ a: 20, b: 25, c: 26, d: 25 } as Record<string, number>)[id];
  const result = decideNearbyNotifications(before, after, distance, { accountId: 'account', favoriteIds: ['a'] });
  assert.deepEqual(result, [{ type: 'stocked', spotIds: ['b'] }, { type: 'newSpot', spotIds: ['d'] }, { type: 'goodSpot', spotIds: ['a'] }]);
  assert.equal(JSON.stringify(result).includes('20'), false);
  assert.deepEqual(decideNearbyNotifications(before, after, () => null), []);
  assert.deepEqual(decideNearbyNotifications(null, after, distance), []);
});

test('nearby setting changes, weight baselines, and position alone are silent', () => {
  const before = run(nearby, { a: spot() });
  const after = run(nearby, { a: spot({ stocking: [delivery('new')], overallScore: 9 }), b: spot() });
  assert.deepEqual(decideNearbyNotifications(run({}, before.snapshot), after, () => 1), []);
  assert.deepEqual(decideNearbyNotifications(run({ ...nearby, stockedMiles: 1, newSpotMiles: 1, goodSpotMiles: 1 }, before.snapshot), after, () => 1), []);
  assert.deepEqual(decideNearbyNotifications(before, run({ ...nearby, goodSpotThreshold: 9, stocked: false, newSpot: false }, after.snapshot), () => 1), []);
  assert.deepEqual(decideNearbyNotifications(before, run({ ...nearby, stocked: false, newSpot: false }, after.snapshot), () => 1, null, true), []);
  assert.deepEqual(decideNearbyNotifications(before, before, () => 1), []);
  assert.deepEqual(decideNearbyNotifications(before, run(nearby, { a: spot({ stocking: [delivery('later', 'scheduled')] }) }), () => 1), []);
});
