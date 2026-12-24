import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideFavoriteNotifications as favoriteEnvelope, decideNearbyNotifications as nearbyEnvelope } from '../lib/notification-decisions.ts';
import { notificationSnapshot } from '../lib/notification-snapshot.ts';
import { WEIGHTS } from '../lib/model.ts';
import type { Spot } from '../lib/model.ts';
const decideFavoriteNotifications = (...args: Parameters<typeof favoriteEnvelope>) => favoriteEnvelope(...args)?.reasons ?? [];
const decideNearbyNotifications = (...args: Parameters<typeof nearbyEnvelope>) => nearbyEnvelope(...args)?.reasons ?? [];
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


test('snapshot uses one explicit day, retains delivery identities, and contains no private fields', () => {
 const sample = { id:'__proto__', scores:{bankQuantity:8,bankQuality:8,accessEase:8,seclusion:8,waterManageability:8,seasonalProspects:null,scenery:8,evidence:8}, scoreReasons:{}, sources:[], seasonality:{monthlyScores:[7,8,8,8,8,8,8,8,8,8,8,8],rationale:'profile',sourceIds:[],reviewedAt:'2026-01-01'}, accessAudit:{status:'supported',routeVerified:true}, availability:{active:true,reason:'private',checkedAt:'2026-01-01',sourceUrls:[]}, scheduledClosures:[{from:'2026-01-01',through:'2026-01-31',reason:'closed',checkedAt:'2026-01-01',sourceIds:[]}], waterQuality:{category:'bacteria',status:'caution',summary:'private',checkedAt:'2026-01-01'}, stocking:{events:[{date:'2025-12-01',status:'scheduled',species:' Trout ',quantity:9,sourceIds:[]}]}, lat:44, lng:-122 } as unknown as Spot;
 const jan = notificationSnapshot([sample],'2026-01-31',WEIGHTS);
 assert.equal(jan.__proto__.active,false); assert.equal(jan.__proto__.seasonalScore,7);
 const confirmed = {...sample,stocking:{...sample.stocking!,events:[{...sample.stocking!.events[0],status:'confirmed' as const}]}};
 const feb = notificationSnapshot([confirmed],'2026-02-01',WEIGHTS,jan);
 assert.equal(feb.__proto__.active,true); assert.equal(feb.__proto__.seasonalScore,8); assert.equal(feb.__proto__.stocking.length,1);
 const disappeared = notificationSnapshot([{...confirmed,stocking:{...confirmed.stocking,events:[]}}],'2026-02-01',WEIGHTS,feb);
 const returned = notificationSnapshot([confirmed],'2026-02-01',WEIGHTS,disappeared);
 assert.deepEqual(returned,disappeared);
 assert.equal(JSON.stringify(returned).includes('private'),false); assert.equal(JSON.stringify(returned).includes('-122'),false);
 assert.throws(()=>notificationSnapshot([sample],'2026-02-30',WEIGHTS));
});

test('envelopes combine reasons and skip distance for non-candidates',()=>{
 const before=run(favorites,{a:spot()}); const after=run(favorites,{a:spot({seasonalScore:8,stocking:[delivery('a')]})});
 assert.deepEqual(favoriteEnvelope(before,after),{spotIds:['a'],reasons:[{type:'stocked',spotIds:['a']},{type:'prospects',spotIds:['a']}]});
 assert.equal(nearbyEnvelope(run({}, {a:spot()}),run({}, {a:spot()}),()=>{throw new Error('unexpected distance')}),null);
 assert.equal(favoriteEnvelope(run({...favorites,favoriteIds:['toString']},{}),run({...favorites,favoriteIds:['toString']},{})),null);
});
