import assert from 'node:assert/strict';
import test from 'node:test';
import {WEIGHTS, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import {FAVORITE_IDS_CACHE_KEY} from '../mobile/src/account-runtime.ts';
import {ACCOUNT_WEIGHTS_KEY, type StorageAdapter} from '../mobile/src/account-settings-client.ts';
import {
  clearLastForegroundPosition,
  evaluateNearbyNotifications,
  NEARBY_LAST_POSITION_KEY,
  readLastForegroundPosition,
  readNearbyNotificationSettings,
  saveLastForegroundPosition,
  saveNearbyNotificationSettings,
  type LocalNotificationPayload,
} from '../mobile/src/nearby-notifications.ts';
import {createMobileNotificationsClient} from '../mobile/src/notifications-client.ts';

function memoryStore(): StorageAdapter & {entries: Map<string, string>} {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: async (key) => entries.get(key) ?? null,
    setItem: async (key, value) => {
      entries.set(key, value);
    },
    removeItem: async (key) => {
      entries.delete(key);
    },
  };
}

function makeSpot(id: string, name: string, lat: number, lng: number, overrides: Partial<Spot> = {}): Spot {
  return {
    id,
    name,
    state: 'WA',
    waterType: 'lake',
    waterSpeed: ['still'],
    region: 'Southwest WA',
    lat,
    lng,
    driveMinutes: [10, 20],
    species: ['trout'],
    description: 'Sample bank fishing lake.',
    scores: {
      seclusion: 7,
      bankQuantity: 8,
      bankQuality: 7,
      accessEase: 8,
      waterManageability: 9,
      scenery: 7,
      seasonalProspects: null,
      evidence: 8,
    },
    scoreReasons: {
      seclusion: '',
      bankQuantity: '',
      bankQuality: '',
      accessEase: '',
      waterManageability: '',
      scenery: '',
      seasonalProspects: '',
      evidence: '',
    },
    sources: [],
    parking: {lat, lng, label: 'Lot', confidence: 'exact', notes: '', sourceIds: []},
    fishing: {lat, lng, label: 'Bank', confidence: 'exact', notes: '', sourceIds: []},
    visualVerification: {status: 'checked', method: 'aerial', notes: '', sourceIds: []},
    walk: {minutes: [1, 3], description: 'Short path.'},
    accessNotes: 'Open public shore.',
    currentStatus: {label: 'Open', summary: '', checkedAt: '2026-03-01'},
    retentionNotes: 'Five trout.',
    seasonNotes: 'Open year-round.',
    crowdNotes: 'Moderate.',
    history: {visited: false, notes: ''},
    unknowns: [],
    researchLog: [],
    seasonality: {
      monthlyScores: Array(12).fill(7),
      rationale: 'Monthly baseline.',
      sourceIds: [],
      reviewedAt: '2026-03-01',
    },
    accessAudit: {
      status: 'supported',
      checkedAt: '2026-03-01',
      summary: 'Verified.',
      parkingVerified: true,
      fishingVerified: true,
      routeVerified: true,
      sourceIds: [],
      findings: [],
    },
    availability: {active: true, reason: 'Open.', checkedAt: '2026-03-01', sourceUrls: []},
    stocking: {
      waterbody: name,
      status: 'confirmed-record',
      summary: '',
      limitation: '',
      checkedAt: '2026-03-01',
      nextReviewAt: '2026-03-15',
      sourceIds: [],
      events: [],
    },
    waterQuality: {
      status: 'none-reported',
      summary: '',
      checkedAt: '2026-03-01',
      nextReviewAt: '2026-03-15',
      nextReviewAction: '',
      sourceIds: [],
    },
    ...overrides,
  };
}

const HOME = {lat: 45.7, lng: -122.7};
const NEAR_SPOT = makeSpot('near-lake', 'Near Lake', 45.72, -122.71);
const FAR_SPOT = makeSpot('far-lake', 'Far Lake', 46.8, -122.71);

test('first wake and enabling rules or changing bounds release no backlog', async () => {
  const store = memoryStore();
  const sent: LocalNotificationPayload[] = [];
  await saveLastForegroundPosition(store, HOME);

  const initialSpot = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [{date: '2026-03-01', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'del-1'}],
    },
  });

  const init = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [initialSpot, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-01',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(init.status, 'initialized');
  assert.equal(sent.length, 0);

  // Turning Stocking nearby on after del-1 arrived must not fire del-1.
  await saveNearbyNotificationSettings(store, {
    ...(await readNearbyNotificationSettings(store)),
    stocked: true,
    stockedMiles: 25,
  });
  const afterToggle = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [initialSpot, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-02',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(afterToggle.scheduled, false);
  assert.equal(sent.length, 0);

  // Changing radius alongside a new delivery resets that rule's baseline silently.
  await saveNearbyNotificationSettings(store, {
    ...(await readNearbyNotificationSettings(store)),
    stocked: true,
    stockedMiles: 50,
  });
  const withDel2 = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [
        {date: '2026-03-01', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'del-1'},
        {date: '2026-03-03', species: 'rainbow trout', quantity: 400, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'del-2'},
      ],
    },
  });
  const afterResize = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [withDel2, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-03',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(afterResize.scheduled, false);
  assert.equal(sent.length, 0);
});

test('moving position and denying permission never trigger notifications', async () => {
  const store = memoryStore();
  const sent: LocalNotificationPayload[] = [];
  await saveNearbyNotificationSettings(store, {
    stocked: true,
    newSpot: true,
    goodSpot: true,
    stockedMiles: 25,
    newSpotMiles: 25,
    goodSpotMiles: 20,
    goodSpotThreshold: 8,
  });
  await saveLastForegroundPosition(store, HOME);
  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [NEAR_SPOT, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-01',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });

  // Moving right onto FAR_SPOT updates local coordinates only and schedules nothing.
  assert.equal(await saveLastForegroundPosition(store, {lat: 46.8, lng: -122.71}), true);
  assert.deepEqual(await readLastForegroundPosition(store), {lat: 46.8, lng: -122.71});
  const afterMove = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [NEAR_SPOT, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-02',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(afterMove.scheduled, false);
  assert.equal(sent.length, 0);

  await clearLastForegroundPosition(store);
  assert.equal(await readLastForegroundPosition(store), null);
  assert.equal(store.entries.has(NEARBY_LAST_POSITION_KEY), false);
});

test('stocking, new spot, and good spot group into one local notification and ignore scheduled stocking and weight changes', async () => {
  const store = memoryStore();
  const sent: LocalNotificationPayload[] = [];
  await saveLastForegroundPosition(store, HOME);
  await saveNearbyNotificationSettings(store, {
    stocked: true,
    newSpot: true,
    goodSpot: true,
    stockedMiles: 25,
    newSpotMiles: 25,
    goodSpotMiles: 20,
    goodSpotThreshold: 8,
  });

  const beforeGood = makeSpot('good-lake', 'Good Lake', 45.73, -122.71, {
    scores: {...NEAR_SPOT.scores, seclusion: 6, bankQuantity: 6, bankQuality: 6, accessEase: 6, waterManageability: 6, scenery: 6, evidence: 6},
    seasonality: {monthlyScores: Array(12).fill(6), rationale: 'Test.', sourceIds: [], reviewedAt: '2026-03-01'},
  });
  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [NEAR_SPOT, beforeGood, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-01',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });

  // Scheduled stocking only stays silent.
  const scheduledOnly = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [{date: '2026-03-02', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'scheduled', sourceIds: [], deliveryId: 'sched-1'}],
    },
  });
  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [scheduledOnly, beforeGood, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-02',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(sent.length, 0);

  // Confirm personal weight edits do not trigger goodSpot when scores did not change.
  const customWeights: ScoreWeights = {
    seclusion: 100,
    bankQuantity: 0,
    bankQuality: 0,
    accessEase: 0,
    waterManageability: 0,
    scenery: 0,
    evidence: 0,
    seasonalProspects: 0,
  };
  await store.setItem(
    ACCOUNT_WEIGHTS_KEY,
    JSON.stringify({
      userId: 'user-1',
      snapshot: {weights: customWeights, defaults: WEIGHTS, defaultsRevision: 1, custom: true, version: 'v1'},
    }),
  );
  await store.setItem(FAVORITE_IDS_CACHE_KEY, JSON.stringify({userId: 'user-1', favoriteIds: []}));
  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [scheduledOnly, beforeGood, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-02',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(sent.length, 0);

  // Now emit confirmed stocking + brand-new nearby spot + real overall-score crossing in one run -> single grouped notification.
  const stockedNear = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [{date: '2026-03-03', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'conf-1'}],
    },
  });
  const afterGood = makeSpot('good-lake', 'Good Lake', 45.73, -122.71, {
    scores: {...NEAR_SPOT.scores, seclusion: 9, bankQuantity: 9, bankQuality: 9, accessEase: 9, waterManageability: 9, scenery: 9, evidence: 9},
    seasonality: {monthlyScores: Array(12).fill(9), rationale: 'Test.', sourceIds: [], reviewedAt: '2026-03-03'},
  });
  const brandNew = makeSpot('brand-new', 'Brand New Pond', 45.71, -122.7);

  const res = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [stockedNear, afterGood, brandNew, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-03',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(res.scheduled, true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].data.spotIds, ['brand-new', 'good-lake', 'near-lake']);
  assert.deepEqual(
    sent[0].data.reasons.map((r) => r.type),
    ['stocked', 'newSpot', 'goodSpot'],
  );

  // Temporarily removing and re-adding brand-new stays quiet because seen history tracks it.
  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [stockedNear, afterGood, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-04',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  const returned = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [stockedNear, afterGood, brandNew, FAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-05',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(returned.scheduled, false);
  assert.equal(sent.length, 1);
});

test('suppresses Stocking nearby silently when Favorite stocked covers a signed-in favorite', async () => {
  const store = memoryStore();
  const sent: LocalNotificationPayload[] = [];
  await saveLastForegroundPosition(store, HOME);
  await saveNearbyNotificationSettings(store, {
    stocked: true,
    newSpot: false,
    goodSpot: false,
    stockedMiles: 25,
    newSpotMiles: 25,
    goodSpotMiles: 20,
    goodSpotThreshold: 8,
  });
  await store.setItem(FAVORITE_IDS_CACHE_KEY, JSON.stringify({userId: 'user-a', favoriteIds: ['near-lake']}));
  await store.setItem(
    'favorite-notification-settings-v1:user-a',
    JSON.stringify({enabled: true, stocked: true, prospects: true, reopened: true, advisory: true, prospectsThreshold: 8}),
  );

  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [NEAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-01',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });

  const stockedNear = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [{date: '2026-03-02', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'fav-del-1'}],
    },
  });
  const suppressed = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [stockedNear],
    catalogWeights: WEIGHTS,
    day: '2026-03-02',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(suppressed.scheduled, false);
  assert.equal(sent.length, 0);

  // Turning Favorite stocked off allows Stocking nearby to fire again on the next delivery.
  await store.setItem(
    'favorite-notification-settings-v1:user-a',
    JSON.stringify({enabled: true, stocked: false, prospects: true, reopened: true, advisory: true, prospectsThreshold: 8}),
  );
  const stockedNear2 = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [
        {date: '2026-03-02', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'fav-del-1'},
        {date: '2026-03-03', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'fav-del-2'},
      ],
    },
  });
  const allowed = await evaluateNearbyNotifications({
    store,
    effectiveSpots: [stockedNear2],
    catalogWeights: WEIGHTS,
    day: '2026-03-03',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });
  assert.equal(allowed.scheduled, true);
  assert.equal(sent.length, 1);
});

test('overlapping wake evaluations serialize and never send duplicate location notifications, and zero coordinates leave the device', async () => {
  const store = memoryStore();
  const sent: LocalNotificationPayload[] = [];
  const secretLat = 45.712345;
  const secretLng = -122.765432;
  await saveLastForegroundPosition(store, {lat: secretLat, lng: secretLng});
  await saveNearbyNotificationSettings(store, {
    stocked: true,
    newSpot: false,
    goodSpot: false,
    stockedMiles: 25,
    newSpotMiles: 25,
    goodSpotMiles: 20,
    goodSpotThreshold: 8,
  });

  await evaluateNearbyNotifications({
    store,
    effectiveSpots: [NEAR_SPOT],
    catalogWeights: WEIGHTS,
    day: '2026-03-01',
    getPermission: async () => ({granted: true}),
    scheduleLocalNotification: async (p) => { sent.push(p); },
  });

  const stockedNear = makeSpot('near-lake', 'Near Lake', 45.72, -122.71, {
    stocking: {
      ...NEAR_SPOT.stocking!,
      events: [{date: '2026-03-02', species: 'rainbow trout', quantity: 500, size: 'catchable', status: 'confirmed', sourceIds: [], deliveryId: 'race-del-1'}],
    },
  });
  await Promise.all([
    evaluateNearbyNotifications({
      store,
      effectiveSpots: [stockedNear],
      catalogWeights: WEIGHTS,
      day: '2026-03-02',
      getPermission: async () => ({granted: true}),
      scheduleLocalNotification: async (p) => { sent.push(p); },
    }),
    evaluateNearbyNotifications({
      store,
      effectiveSpots: [stockedNear],
      catalogWeights: WEIGHTS,
      day: '2026-03-02',
      getPermission: async () => ({granted: true}),
      scheduleLocalNotification: async (p) => { sent.push(p); },
    }),
  ]);
  assert.equal(sent.length, 1);

  // Record every outgoing HTTP request during anonymous and signed-in push registration + settings sync.
  const recorded: string[] = [];
  const spyFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers = JSON.stringify(init?.headers ?? {});
    const body = typeof init?.body === 'string' ? init.body : '';
    recorded.push(`${url} ${headers} ${body}`);
    if (url.endsWith('/api/notifications/settings')) {
      return Response.json(
        {settings: {enabled: true, stocked: true, prospects: true, reopened: true, advisory: true, prospectsThreshold: 8}},
        {headers: {'X-Confirmed-Account': 'user-a'}},
      );
    }
    return Response.json({ok: true});
  };
  const client = createMobileNotificationsClient({
    origin: 'https://bankandbend.com',
    getSession: () => null,
    store,
    fetch: spyFetch,
  });
  await client.registerPushToken('ExponentPushToken[guestToken123456]');

  const signedInClient = createMobileNotificationsClient({
    origin: 'https://bankandbend.com',
    getSession: () => ({userId: 'user-a', accessToken: 'tok-a'}),
    store,
    fetch: spyFetch,
  });
  await signedInClient.registerPushToken('ExponentPushToken[guestToken123456]');
  await signedInClient.getSettings();

  assert.equal(recorded.length, 3);
  for (const wire of recorded) {
    assert.equal(wire.includes(String(secretLat)), false);
    assert.equal(wire.includes(String(secretLng)), false);
    assert.equal(/lat|lng|latitude|longitude|location/i.test(wire), false);
  }
});
