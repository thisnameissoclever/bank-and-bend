import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideFavoriteNotifications as favoriteEnvelope, decideNearbyNotifications as nearbyEnvelope } from '../lib/notification-decisions.ts';
import { notificationSnapshot, notificationSnapshotPair, deliveryIdentity } from '../lib/notification-snapshot.ts';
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
  const result = decideNearbyNotifications(before, after, distance, { spotIds: ['a'], reasons: [{ type: 'stocked', spotIds: ['a'] }] });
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


const snapshotSpot: Spot = {
  id: '__proto__', name: 'Example', state: 'WA', waterType: 'lake', waterSpeed: ['still'],
  region: 'Example', lat: 44, lng: -122, driveMinutes: null, species: ['trout'],
  description: '', accessNotes: '', retentionNotes: '', seasonNotes: '', crowdNotes: '',
  scores: { bankQuantity: 2, bankQuality: 8, accessEase: 8, seclusion: 8, waterManageability: 8, seasonalProspects: null, scenery: 8, evidence: 8 },
  scoreReasons: { bankQuantity: '', bankQuality: '', accessEase: '', seclusion: '', waterManageability: '', seasonalProspects: '', scenery: '', evidence: '' },
  sources: [], parking: null, fishing: null, visualVerification: { status: '', method: '', notes: '', sourceIds: [] },
  walk: { minutes: null, description: '' }, currentStatus: { label: '', summary: '', checkedAt: '2026-01-01' },
  history: { visited: false, notes: 'private' }, unknowns: [], researchLog: [],
  seasonality: { monthlyScores: [7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8], rationale: 'profile', sourceIds: [], reviewedAt: '2026-01-01' },
  accessAudit: { status: 'supported', checkedAt: '2026-01-01', summary: '', parkingVerified: true, fishingVerified: true, routeVerified: true, sourceIds: [], findings: [] },
  availability: { active: true, reason: 'private', checkedAt: '2026-01-01', sourceUrls: [] },
  scheduledClosures: [{ from: '2026-01-01', through: '2026-01-31', reason: 'closed', checkedAt: '2026-01-01', sourceIds: [] }],
  waterQuality: { category: 'bacteria', status: 'caution', summary: 'private', checkedAt: '2026-01-01', nextReviewAt: '2026-02-01', nextReviewAction: '', sourceIds: [] },
  stocking: { waterbody: 'Example', status: 'schedule-only', summary: '', limitation: '', checkedAt: '2026-01-01', nextReviewAt: '2026-02-01', sourceIds: [], events: [{ date: '2025-12-01', status: 'scheduled', species: ' Trout ', quantity: 9, size: null, sourceIds: [] }] },
};

test('snapshot uses an explicit day and preserves confirmed delivery identities', () => {
  const jan = notificationSnapshot([snapshotSpot], '2026-01-31', WEIGHTS);
  assert.equal(jan.__proto__.active, false);
  assert.equal(jan.__proto__.seasonalScore, 7);
  const confirmed: Spot = { ...snapshotSpot, stocking: { ...snapshotSpot.stocking!, events: [{ ...snapshotSpot.stocking!.events[0], status: 'confirmed' }] } };
  const feb = notificationSnapshot([confirmed], '2026-02-01', WEIGHTS, jan);
  assert.equal(feb.__proto__.active, true);
  assert.equal(feb.__proto__.seasonalScore, 8);
  assert.equal(feb.__proto__.stocking.length, 1);
  const missing: Spot = { ...confirmed, stocking: { ...confirmed.stocking!, events: [] } };
  const disappeared = notificationSnapshot([missing], '2026-02-01', WEIGHTS, feb);
  const returned = notificationSnapshot([confirmed], '2026-02-01', WEIGHTS, disappeared);
  assert.deepEqual(returned, disappeared);
  const readded = notificationSnapshotPair([], '2026-02-01', [confirmed], '2026-02-01', WEIGHTS, feb);
  assert.deepEqual(readded.after.__proto__.stocking, feb.__proto__.stocking);
  assert.equal(JSON.stringify(returned).includes('private'), false);
  assert.equal(JSON.stringify(returned).includes('-122'), false);
  assert.throws(() => notificationSnapshot([snapshotSpot], '2026-02-30', WEIGHTS));
});

test('pair uses current weights on both sides and detects a real change', () => {
  const bankWeights = { ...WEIGHTS, bankQuantity: 100, scenery: 0 };
  const sceneryWeights = { ...WEIGHTS, bankQuantity: 0, scenery: 100 };
  const baseline = notificationSnapshot([snapshotSpot], '2026-02-01', bankWeights);
  const pair = notificationSnapshotPair([snapshotSpot], '2026-02-01', [snapshotSpot], '2026-02-01', sceneryWeights, baseline);
  assert.ok(baseline.__proto__.overallScore! < 8);
  assert.ok(pair.after.__proto__.overallScore! >= 8);
  assert.equal(nearbyEnvelope(run(nearby, pair.before), run(nearby, pair.after), () => 1), null);
  const changed: Spot = { ...snapshotSpot, scores: { ...snapshotSpot.scores, scenery: 10 } };
  const low: Spot = { ...snapshotSpot, scores: { ...snapshotSpot.scores, scenery: 2 } };
  const crossing = notificationSnapshotPair([low], '2026-02-01', [changed], '2026-02-01', sceneryWeights);
  assert.deepEqual(nearbyEnvelope(run(nearby, crossing.before), run(nearby, crossing.after), () => 1), { spotIds: ['__proto__'], reasons: [{ type: 'goodSpot', spotIds: ['__proto__'] }] });
});

test('metadata updates and duplicate deliveries are silent; advisory status changes notify', () => {
  const event = { ...snapshotSpot.stocking!.events[0], status: 'confirmed' as const };
  const original: Spot = { ...snapshotSpot, stocking: { ...snapshotSpot.stocking!, events: [event] } };
  const updated: Spot = { ...original, waterQuality: { ...original.waterQuality!, summary: 'new summary', checkedAt: '2026-02-02' }, stocking: { ...original.stocking!, events: [{ ...event, quantity: 50 }, event] } };
  const pair = notificationSnapshotPair([original], '2026-02-01', [updated], '2026-02-02', WEIGHTS);
  const account = { accountId: 'account', favoriteIds: ['__proto__'] };
  assert.equal(favoriteEnvelope(run(account, pair.before), run(account, pair.after)), null);
  const active: Spot = { ...updated, waterQuality: { ...updated.waterQuality!, status: 'active' } };
  const status = notificationSnapshotPair([updated], '2026-02-02', [active], '2026-02-02', WEIGHTS);
  assert.deepEqual(favoriteEnvelope(run(account, status.before), run(account, status.after)), { spotIds: ['__proto__'], reasons: [{ type: 'advisory', spotIds: ['__proto__'] }] });
  const noWater: Spot = { ...original, waterQuality: undefined, currentStatus: { ...original.currentStatus, summary: 'High water' } };
  const highWater = notificationSnapshotPair([noWater], '2026-02-01', [noWater], '2026-02-02', WEIGHTS);
  assert.equal(favoriteEnvelope(run(account, highWater.before), run(account, highWater.after)), null);
});

test('signed-out or disabled favorite settings do not suppress nearby stocking', () => {
  const before = run(nearby, { a: spot() });
  const after = run(nearby, { a: spot({ stocking: [delivery('new')] }) });
  const expected = { spotIds: ['a'], reasons: [{ type: 'stocked', spotIds: ['a'] }] };
  assert.deepEqual(nearbyEnvelope(before, after, () => 1, null), expected);
  assert.deepEqual(nearbyEnvelope(before, after, () => 1, { spotIds: ['a'], reasons: [{type:'advisory', spotIds:['a']}] }), expected);
});

test('envelopes combine reasons and skip distance for non-candidates',()=>{
 const before=run(favorites,{a:spot()}); const after=run(favorites,{a:spot({seasonalScore:8,stocking:[delivery('a')]})});
 assert.deepEqual(favoriteEnvelope(before,after),{spotIds:['a'],reasons:[{type:'stocked',spotIds:['a']},{type:'prospects',spotIds:['a']}]});
 assert.equal(nearbyEnvelope(run({}, {a:spot()}),run({}, {a:spot()}),()=>{throw new Error('unexpected distance')}),null);
 assert.equal(favoriteEnvelope(run({...favorites,favoriteIds:['toString']},{}),run({...favorites,favoriteIds:['toString']},{})),null);
});


test('favorite baseline changes leave nearby stocking eligible', () => {
  const before = run(nearby, { a: spot() });
  const after = run(nearby, { a: spot({ stocking: [delivery('new')] }) });
  const current = run({ accountId: 'account', favoriteIds: ['a'] }, after.snapshot);
  const prior = [
    { accountId: 'account', favoriteIds: ['a'], stocked: false },
    { accountId: 'account', favoriteIds: [] },
    { accountId: 'other', favoriteIds: ['a'] },
  ];
  for (const settings of prior) {
    const favorite = favoriteEnvelope(run(settings, before.snapshot), current);
    assert.equal(favorite, null);
    assert.deepEqual(nearbyEnvelope(before, after, () => 1, favorite), { spotIds: ['a'], reasons: [{ type: 'stocked', spotIds: ['a'] }] });
  }
});

test('serialized seen history keeps a returning spot quiet across runs', () => {
  const first = notificationSnapshotPair([], '2026-02-01', [snapshotSpot], '2026-02-01', WEIGHTS);
  const absent = notificationSnapshotPair([snapshotSpot], '2026-02-01', [], '2026-02-02', WEIGHTS, first.seen);
  const stored = JSON.parse(JSON.stringify(absent.seen));
  const returned = notificationSnapshotPair([], '2026-02-02', [snapshotSpot], '2026-02-03', WEIGHTS, stored);
  assert.equal(nearbyEnvelope(run(nearby, returned.before), run(nearby, returned.after), () => 1), null);
  const next = notificationSnapshotPair([snapshotSpot], '2026-02-03', [snapshotSpot], '2026-02-04', WEIGHTS, returned.seen);
  assert.equal(nearbyEnvelope(run(nearby, next.before), run(nearby, next.after), () => 1), null);
});

test('stable IDs distinguish deliveries and replacement advisories while preserving corrections', () => {
  const scheduled = snapshotSpot.stocking!.events[0];
  const confirmed = { ...scheduled, status: 'confirmed' as const };
  const base: Spot = { ...snapshotSpot, stocking: { ...snapshotSpot.stocking!, events: [confirmed] } };
  const corrected = { ...confirmed, deliveryId: deliveryIdentity(confirmed), date: '2025-12-02', species: 'Salmon' };
  const newer: Spot = { ...base, stocking: { ...base.stocking!, events: [corrected] } };
  const account = { accountId: 'account', favoriteIds: ['__proto__'] };
  const pair = notificationSnapshotPair([base], '2026-02-01', [newer], '2026-02-01', WEIGHTS);
  assert.equal(favoriteEnvelope(run(account, pair.before), run(account, pair.after)), null);
  const extra: Spot = { ...newer, stocking: { ...newer.stocking!, events: [corrected, { ...corrected, deliveryId: 'second-delivery' }] } };
  const deliveryPair = notificationSnapshotPair([newer], '2026-02-01', [extra], '2026-02-01', WEIGHTS);
  assert.deepEqual(favoriteEnvelope(run(account, deliveryPair.before), run(account, deliveryPair.after))?.reasons, [{ type: 'stocked', spotIds: ['__proto__'] }]);
  const replaced: Spot = { ...newer, waterQuality: { ...newer.waterQuality!, advisoryId: 'replacement' } };
  const advisoryPair = notificationSnapshotPair([newer], '2026-02-01', [replaced], '2026-02-01', WEIGHTS);
  assert.deepEqual(favoriteEnvelope(run(account, advisoryPair.before), run(account, advisoryPair.after))?.reasons, [{ type: 'advisory', spotIds: ['__proto__'] }]);
  const scheduledPair = notificationSnapshotPair([snapshotSpot], '2026-02-01', [base], '2026-02-01', WEIGHTS);
  assert.deepEqual(favoriteEnvelope(run(account, scheduledPair.before), run(account, scheduledPair.after))?.reasons, [{ type: 'stocked', spotIds: ['__proto__'] }]);
});
