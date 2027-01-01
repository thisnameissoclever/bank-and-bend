import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createECDH, randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {
  guardAccountWrite,
  type AccountDatabase,
  type AccountIdentity,
  type Database,
  type DatabaseResult,
  type Statement,
} from '../lib/database.ts';
import {WEIGHTS, availabilityFor, fitAssessmentForDay, scoresForDay, type Spot} from '../lib/model.ts';
import {notificationSnapshot, notificationSnapshotPair} from '../lib/notification-snapshot.ts';
import {decideFavoriteNotifications} from '../lib/notification-decisions.ts';
import {createNotificationRoutes, verifyCronSecret} from '../lib/notification-routes.ts';
import {projectSpotsForNotifications, runNotificationJob} from '../lib/notification-service.ts';
import {createAvailabilityStore} from '../lib/availability-store.ts';
import {
  decryptWebPushPayload,
  encryptWebPushPayload,
  generateVapidKeys,
  isAllowedWebPushEndpoint,
  sendWebPush,
  validateWebPushSubscription,
} from '../lib/web-push.ts';
import {sendExpoPushMessages, type ExpoPushMessage} from '../lib/expo-push.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ORIGIN = 'https://bankandbend.test';
const CRON_SECRET = 'cron-secret-test-value-123456';

function createSampleSpot(id: string, name: string, overrides: Partial<Spot> = {}): Spot {
  return {
    id,
    name,
    state: 'WA',
    waterType: 'lake',
    waterSpeed: ['still'],
    region: 'Southwest WA',
    lat: 45.6543,
    lng: -122.7123,
    driveMinutes: [15, 25],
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
    parking: {lat: 45.654, lng: -122.712, label: 'Lot', confidence: 'exact', notes: '', sourceIds: []},
    fishing: {lat: 45.655, lng: -122.713, label: 'Bank', confidence: 'exact', notes: '', sourceIds: []},
    visualVerification: {status: 'checked', method: 'aerial', notes: '', sourceIds: []},
    walk: {minutes: [2, 5], description: 'Short path.'},
    accessNotes: 'Open public shore.',
    currentStatus: {label: 'Open', summary: 'Normal conditions.', checkedAt: '2026-03-01'},
    retentionNotes: 'Five trout.',
    seasonNotes: 'Open year-round.',
    crowdNotes: 'Moderate.',
    history: {visited: false, notes: 'private-history-never-exported'},
    unknowns: [],
    researchLog: [],
    seasonality: {
      monthlyScores: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7],
      rationale: 'Monthly baseline.',
      sourceIds: [],
      reviewedAt: '2026-03-01',
    },
    accessAudit: {
      status: 'supported',
      checkedAt: '2026-03-01',
      summary: 'Verified public access.',
      parkingVerified: true,
      fishingVerified: true,
      routeVerified: true,
      sourceIds: [],
      findings: [],
    },
    availability: {
      active: true,
      reason: 'Open.',
      checkedAt: '2026-03-01',
      sourceUrls: [],
    },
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
      summary: 'No advisory reported.',
      checkedAt: '2026-03-01',
      nextReviewAt: '2026-03-15',
      nextReviewAction: '',
      sourceIds: [],
    },
    ...overrides,
  };
}

function makeWebSubKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    publicKey: ecdh.getPublicKey(undefined, 'uncompressed').toString('base64url'),
    privateKey: ecdh.getPrivateKey().toString('base64url'),
    auth: auth.toString('base64url'),
  };
}

async function setupDb() {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/002-comments.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/003-notifications.sql', import.meta.url), 'utf8'));
  await pg.query('INSERT INTO auth.users VALUES ($1), ($2)', [USER_A, USER_B]);

  const bind = (runner: {query: typeof pg.query}): Database => {
    class Query implements Statement {
      values: unknown[] = [];
      sql: string;
      constructor(sql: string) { this.sql = sql; }
      bind(...values: unknown[]) { this.values = values; return this; }
      async run(): Promise<DatabaseResult> {
        const result = await runner.query<Record<string, unknown>>(this.sql, this.values);
        return {results: result.rows, meta: {changes: result.affectedRows ?? 0}, success: true};
      }
      async all<T>() { return {results: (await this.run()).results as T[]}; }
      async first<T>() { return (await this.all<T>()).results[0] ?? null; }
    }
    return {
      prepare(sql) { return new Query(sql); },
      async batch(statements) {
        return pg.transaction(async (tx) => {
          const out: DatabaseResult[] = [];
          for (const stmt of statements) {
            const q = stmt as Query;
            const res = await tx.query<Record<string, unknown>>(q.sql, q.values);
            out.push({results: res.rows, meta: {changes: res.affectedRows ?? 0}, success: true});
          }
          return out;
        });
      },
    };
  };

  const base = bind(pg);
  const db: AccountDatabase = {
    ...base,
    async withAccountWrite<T>(identity: AccountIdentity, work: (tx: Database) => Promise<T>) {
      return pg.transaction(async (tx) =>
        guardAccountWrite(bind(tx as unknown as {query: typeof pg.query}), identity, work),
      );
    },
  };

  const addFavorite = async (userId: string, spotId: string) => {
    await db
      .prepare('INSERT INTO personal_records (user_id, spot_id, payload, revision, updated_at) VALUES ($1, $2, $3, 1, $4)')
      .bind(userId, spotId, JSON.stringify({visited: false, rating: null, notes: '', lastVisited: '', favorite: true}), '2026-03-01T00:00:00Z')
      .run();
  };

  const getIdentity = async (req: Request): Promise<AccountIdentity | null> => {
    const auth = req.headers.get('authorization');
    if (auth === 'Bearer user-a') return {authId: USER_A, storageId: USER_A};
    if (auth === 'Bearer user-b') return {authId: USER_B, storageId: USER_B};
    return null;
  };

  return {pg, db, addFavorite, getIdentity};
}

test('threshold crossings fire once, re-arm after dropping below, and group multiple spot changes', async () => {
  const {pg, db, addFavorite} = await setupDb();
  try {
    await addFavorite(USER_A, 'kress-lake');
    await addFavorite(USER_A, 'battle-ground');
    const subKeys = makeWebSubKeys();
    await db
      .prepare("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_a', 'web', $1, 'https://fcm.googleapis.com/fcm/send/a', $2, $3)")
      .bind(USER_A, subKeys.publicKey, subKeys.auth)
      .run();

    const sent: string[] = [];
    const sendWeb = async (_sub: {endpoint: string; p256dh: string; auth: string}, payloadJson: string) => {
      sent.push(payloadJson);
      return {status: 'sent' as const, httpStatus: 201};
    };

    const spotAt = (id: string, name: string, score: number) =>
      createSampleSpot(id, name, {
        seasonality: {
          monthlyScores: Array(12).fill(score),
          rationale: 'Test.',
          sourceIds: [],
          reviewedAt: '2026-03-01',
        },
      });

    // Run 1 initializes baselines and sends nothing.
    const r1 = await runNotificationJob({
      db,
      effectiveSpots: [spotAt('kress-lake', 'Kress Lake', 7), spotAt('battle-ground', 'Battle Ground Lake', 7)],
      defaultWeights: WEIGHTS,
      day: '2026-03-01',
      sendWeb,
      captureMessages: true,
    });
    assert.equal(r1.status, 'initialized');
    assert.equal(sent.length, 0);

    // Run 2 crosses 7 -> 8 on both favorites: sends ONE grouped notification.
    const r2 = await runNotificationJob({
      db,
      effectiveSpots: [spotAt('kress-lake', 'Kress Lake', 8), spotAt('battle-ground', 'Battle Ground Lake', 8)],
      defaultWeights: WEIGHTS,
      day: '2026-03-02',
      sendWeb,
      captureMessages: true,
    });
    assert.equal(r2.sentUsers, 1);
    assert.equal(r2.sentWeb, 1);
    assert.equal(sent.length, 1);
    const grouped = JSON.parse(sent[0]) as {title: string; body: string; url: string; tag: string};
    assert.equal(grouped.title, '2 favorite spots updated');
    assert.deepEqual(Object.keys(grouped).sort(), ['body', 'tag', 'title', 'url']);
    assert.deepEqual(r2.messages[0].payload.spotIds, ['battle-ground', 'kress-lake']);

    // Run 3 stays above threshold (8 -> 9): silent.
    const r3 = await runNotificationJob({
      db,
      effectiveSpots: [spotAt('kress-lake', 'Kress Lake', 9), spotAt('battle-ground', 'Battle Ground Lake', 9)],
      defaultWeights: WEIGHTS,
      day: '2026-03-03',
      sendWeb,
    });
    assert.equal(r3.sentWeb, 0);

    // Run 4 drops below threshold (9 -> 7): silent.
    const r4 = await runNotificationJob({
      db,
      effectiveSpots: [spotAt('kress-lake', 'Kress Lake', 7), spotAt('battle-ground', 'Battle Ground Lake', 7)],
      defaultWeights: WEIGHTS,
      day: '2026-03-04',
      sendWeb,
    });
    assert.equal(r4.sentWeb, 0);

    // Run 5 climbs back across 8 on Kress Lake only: fires again with single-spot formatting.
    const r5 = await runNotificationJob({
      db,
      effectiveSpots: [spotAt('kress-lake', 'Kress Lake', 8), spotAt('battle-ground', 'Battle Ground Lake', 7)],
      defaultWeights: WEIGHTS,
      day: '2026-03-05',
      sendWeb,
    });
    assert.equal(r5.sentWeb, 1);
    assert.equal(sent.length, 2);
    const single = JSON.parse(sent[1]) as {title: string; url: string};
    assert.equal(single.title, 'Kress Lake');
    assert.equal(single.url, '/?spot=kress-lake');
  } finally {
    await pg.close();
  }
});

test('new sign-in, enabling a disabled rule, threshold changes, and weight changes release no backlog', async () => {
  const {pg, db, addFavorite, getIdentity} = await setupDb();
  try {
    await addFavorite(USER_A, 'kress-lake');
    await addFavorite(USER_B, 'kress-lake');

    const sentA: string[] = [];
    const sentB: string[] = [];
    const sendWeb = async (sub: {endpoint: string; p256dh: string; auth: string}, payloadJson: string) => {
      if (sub.endpoint.endsWith('/a')) sentA.push(payloadJson);
      else sentB.push(payloadJson);
      return {status: 'sent' as const, httpStatus: 201};
    };

    const routes = createNotificationRoutes({
      getDatabase: () => db,
      getAccountIdentity: getIdentity,
      spots: [createSampleSpot('kress-lake', 'Kress Lake')],
      vapidConfig: () => generateVapidKeys(),
      cronSecret: () => CRON_SECRET,
      sendWeb,
    });

    const subA = makeWebSubKeys();
    const resSubA = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
        body: JSON.stringify({
          channel: 'web',
          endpoint: 'https://fcm.googleapis.com/fcm/send/a',
          p256dh: subA.publicKey,
          auth: subA.auth,
        }),
      }),
    );
    assert.equal(resSubA.status, 200);

    // Disable stocked for USER_A before the confirmed delivery lands.
    const disableRes = await routes.postSettings(
      new Request(`${ORIGIN}/api/notifications/settings`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
        body: JSON.stringify({
          enabled: true,
          stocked: false,
          prospects: true,
          reopened: true,
          advisory: true,
          prospectsThreshold: 9,
        }),
      }),
    );
    assert.equal(disableRes.status, 200);

    // Run 1 initializes baseline with no deliveries.
    await runNotificationJob({
      db,
      effectiveSpots: [createSampleSpot('kress-lake', 'Kress Lake')],
      defaultWeights: WEIGHTS,
      day: '2026-03-01',
      sendWeb,
    });

    // Now USER_B signs in and subscribes (baseline_json is null).
    const subB = makeWebSubKeys();
    await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-b', 'content-type': 'application/json'},
        body: JSON.stringify({
          channel: 'web',
          endpoint: 'https://fcm.googleapis.com/fcm/send/b',
          p256dh: subB.publicKey,
          auth: subB.auth,
        }),
      }),
    );

    // Before Run 2 runs, USER_A re-enables stocked and lowers threshold from 9 to 8.
    await routes.postSettings(
      new Request(`${ORIGIN}/api/notifications/settings`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
        body: JSON.stringify({
          enabled: true,
          stocked: true,
          prospects: true,
          reopened: true,
          advisory: true,
          prospectsThreshold: 8,
        }),
      }),
    );

    // Confirmed stocking + prospects crossing to 8 arrive in Run 2.
    // Neither USER_A (re-enabled stocked + lowered threshold) nor USER_B (new subscription) gets backlog.
    const stockedSpot = createSampleSpot('kress-lake', 'Kress Lake', {
      seasonality: {
        monthlyScores: Array(12).fill(8),
        rationale: 'Updated.',
        sourceIds: [],
        reviewedAt: '2026-03-02',
      },
      stocking: {
        waterbody: 'Kress Lake',
        status: 'confirmed-record',
        summary: '',
        limitation: '',
        checkedAt: '2026-03-02',
        nextReviewAt: '2026-03-16',
        sourceIds: [],
        events: [{date: '2026-03-02', status: 'confirmed', species: 'trout', quantity: 500, size: null, sourceIds: []}],
      },
    });
    await runNotificationJob({
      db,
      effectiveSpots: [stockedSpot],
      defaultWeights: WEIGHTS,
      day: '2026-03-02',
      sendWeb,
    });
    assert.equal(sentA.length, 0);
    assert.equal(sentB.length, 0);

    // Personal weight change before Run 3 sends nothing when no catalog change occurred.
    await db
      .prepare('INSERT INTO preferences (user_id, payload, updated_at) VALUES ($1, $2, $3)')
      .bind(USER_B, JSON.stringify({weights: {...WEIGHTS, scenery: 100, bankQuantity: 0}, weightsRevision: 5}), '2026-03-03T00:00:00Z')
      .run();
    await runNotificationJob({
      db,
      effectiveSpots: [stockedSpot],
      defaultWeights: WEIGHTS,
      day: '2026-03-03',
      sendWeb,
    });
    assert.equal(sentB.length, 0);
  } finally {
    await pg.close();
  }
});

test('scheduled stocking and high water stay silent; confirmed delivery, reopen, and water-quality advisory notify', async () => {
  const {pg, db, addFavorite} = await setupDb();
  try {
    await addFavorite(USER_A, 'kress-lake');
    const subKeys = makeWebSubKeys();
    await db
      .prepare("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_a', 'web', $1, 'https://fcm.googleapis.com/fcm/send/a', $2, $3)")
      .bind(USER_A, subKeys.publicKey, subKeys.auth)
      .run();

    const payloads: Array<{title: string; body: string; url: string; tag: string}> = [];
    const sendWeb = async (_sub: {endpoint: string; p256dh: string; auth: string}, payloadJson: string) => {
      payloads.push(JSON.parse(payloadJson));
      return {status: 'sent' as const, httpStatus: 201};
    };

    const closed = createSampleSpot('kress-lake', 'Kress Lake', {
      availability: {active: false, reason: 'Closed for work.', checkedAt: '2026-03-01', sourceUrls: []},
    });
    await runNotificationJob({db, effectiveSpots: [closed], defaultWeights: WEIGHTS, day: '2026-03-01', sendWeb});

    // Scheduled stocking window that already passed plus high-water summary send nothing.
    const scheduledAndHighWater = createSampleSpot('kress-lake', 'Kress Lake', {
      availability: {active: false, reason: 'Closed for work.', checkedAt: '2026-03-01', sourceUrls: []},
      currentStatus: {label: 'Open', summary: 'High water on river gauge.', checkedAt: '2026-03-02'},
      stocking: {
        waterbody: 'Kress Lake',
        status: 'schedule-only',
        summary: '',
        limitation: '',
        checkedAt: '2026-03-02',
        nextReviewAt: '2026-03-16',
        sourceIds: [],
        events: [{date: '2026-02-10', through: '2026-02-14', status: 'scheduled', species: 'trout', quantity: 200, size: null, sourceIds: []}],
      },
    });
    await runNotificationJob({db, effectiveSpots: [scheduledAndHighWater], defaultWeights: WEIGHTS, day: '2026-03-02', sendWeb});
    assert.equal(payloads.length, 0);

    // Reopen sends one notification.
    const reopened = createSampleSpot('kress-lake', 'Kress Lake', {
      availability: {active: true, reason: 'Reopened.', checkedAt: '2026-03-03', sourceUrls: []},
    });
    const reopenRun = await runNotificationJob({db, effectiveSpots: [reopened], defaultWeights: WEIGHTS, day: '2026-03-03', sendWeb, captureMessages: true});
    assert.equal(payloads.length, 1);
    assert.deepEqual(reopenRun.messages[0].payload.reasons, [{type: 'reopened', spotIds: ['kress-lake']}]);

    // New water-quality caution sends one advisory notification.
    const advisory = createSampleSpot('kress-lake', 'Kress Lake', {
      waterQuality: {
        advisoryId: 'adv-2026-03',
        category: 'cyanobacteria',
        status: 'caution',
        summary: 'Caution issued.',
        checkedAt: '2026-03-04',
        nextReviewAt: '2026-03-18',
        nextReviewAction: '',
        sourceIds: [],
      },
    });
    const advisoryRun = await runNotificationJob({db, effectiveSpots: [advisory], defaultWeights: WEIGHTS, day: '2026-03-04', sendWeb, captureMessages: true});
    assert.equal(payloads.length, 2);
    assert.deepEqual(advisoryRun.messages[0].payload.reasons, [{type: 'advisory', spotIds: ['kress-lake']}]);

    // Confirmed delivery sends one stocked notification.
    const confirmed = createSampleSpot('kress-lake', 'Kress Lake', {
      waterQuality: advisory.waterQuality,
      stocking: {
        waterbody: 'Kress Lake',
        status: 'confirmed-record',
        summary: '',
        limitation: '',
        checkedAt: '2026-03-05',
        nextReviewAt: '2026-03-19',
        sourceIds: [],
        events: [{date: '2026-03-05', status: 'confirmed', species: 'trout', quantity: 400, size: null, sourceIds: []}],
      },
    });
    const stockedRun = await runNotificationJob({db, effectiveSpots: [confirmed], defaultWeights: WEIGHTS, day: '2026-03-05', sendWeb, captureMessages: true});
    assert.equal(payloads.length, 3);
    assert.deepEqual(stockedRun.messages[0].payload.reasons, [{type: 'stocked', spotIds: ['kress-lake']}]);
  } finally {
    await pg.close();
  }
});

test('cron route, availability trigger, Expo silent wake, and account unbind enforce auth and store no location', async () => {
  const {pg, db, addFavorite, getIdentity} = await setupDb();
  try {
    await addFavorite(USER_A, 'kress-lake');
    const expoBatches: ExpoPushMessage[][] = [];
    const sendExpo = async (messages: readonly ExpoPushMessage[]) => {
      expoBatches.push([...messages]);
      return {sent: messages.length, goneTokens: [], failed: 0};
    };

    const guestToken = 'ExponentPushToken[guestDeviceToken1234]';
    const userToken = 'ExponentPushToken[userDeviceToken1234]';
    const baseSpot = createSampleSpot('kress-lake', 'Kress Lake', {
      availability: {active: false, reason: 'Closed.', checkedAt: '2026-03-01', sourceUrls: []},
    });
    const routes = createNotificationRoutes({
      getDatabase: () => db,
      getAccountIdentity: getIdentity,
      spots: [baseSpot],
      availabilityEditorId: () => USER_A,
      cronSecret: () => CRON_SECRET,
      day: () => '2026-03-01',
      sendExpo,
    });

    // Cron secret fails closed.
    assert.equal(verifyCronSecret(null, CRON_SECRET), false);
    assert.equal(verifyCronSecret('Bearer wrong', CRON_SECRET), false);
    assert.equal(verifyCronSecret(`Bearer ${CRON_SECRET}`, CRON_SECRET), true);
    assert.equal((await routes.runJob(new Request(`${ORIGIN}/api/notifications/run`))).status, 401);

    const unsetRoutes = createNotificationRoutes({
      getDatabase: () => db,
      getAccountIdentity: getIdentity,
      spots: [baseSpot],
      cronSecret: () => undefined,
    });
    assert.equal(
      (await unsetRoutes.runJob(new Request(`${ORIGIN}/api/notifications/run`, {headers: {authorization: `Bearer ${CRON_SECRET}`}}))).status,
      503,
    );

    // Guest phone registers an Expo push token with no account.
    const guestRes = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({channel: 'expo', token: guestToken}),
      }),
    );
    assert.equal(guestRes.status, 200);

    // Signed-in phone binds an Expo push token to USER_A.
    const userRes = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
        body: JSON.stringify({channel: 'expo', token: userToken}),
      }),
    );
    assert.equal(userRes.status, 200);

    // Daily cron run initializes baseline.
    const initRun = await routes.runJob(
      new Request(`${ORIGIN}/api/notifications/run`, {
        method: 'GET',
        headers: {authorization: `Bearer ${CRON_SECRET}`},
      }),
    );
    assert.equal(initRun.status, 200);
    assert.equal((await initRun.json() as {status: string}).status, 'initialized');

    // Availability save flips kress-lake active and triggers the job.
    await createAvailabilityStore(db, USER_A).save(
      USER_A,
      'kress-lake',
      {active: true, reason: 'Reopened today.', checkedAt: '2026-03-01', sourceUrls: []},
      0,
    );
    const afterSave = await routes.executeJob();
    assert.equal(afterSave.sentExpo, 1);
    assert.equal(afterSave.wokenExpo, 1);

    const visible = expoBatches.flat().find((msg) => msg.to === userToken);
    const wake = expoBatches.flat().find((msg) => msg.to === guestToken);
    assert.ok(visible?.title);
    assert.equal(visible?.data?.kind, 'favorite-notification');
    assert.equal(wake?._contentAvailable, true);
    assert.equal(wake?.title, undefined);
    assert.equal(wake?.data?.kind, 'catalog-wake');

    // Privacy check: zero latitude, longitude, or GPS values persisted or sent.
    const runStateRow = await pg.query<{spots_json: string; seen_json: string}>('SELECT spots_json, seen_json FROM notification_run_state');
    const serializedAll = JSON.stringify({
      spots: runStateRow.rows[0].spots_json,
      seen: runStateRow.rows[0].seen_json,
      batches: expoBatches,
    });
    assert.equal(serializedAll.includes('45.6543'), false);
    assert.equal(serializedAll.includes('-122.7123'), false);
    assert.equal(serializedAll.includes('private-history-never-exported'), false);

    // Unauthenticated or wrong-user unbind is refused; owning user unbinds cleanly.
    const badUnbind = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({channel: 'expo', token: userToken, unbindAccount: true}),
      }),
    );
    assert.equal(badUnbind.status, 401);

    const wrongUserUnbind = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-b', 'content-type': 'application/json'},
        body: JSON.stringify({channel: 'expo', token: userToken, unbindAccount: true}),
      }),
    );
    assert.equal(wrongUserUnbind.status, 200);
    assert.equal((await wrongUserUnbind.json() as {unbound: boolean}).unbound, false);

    const goodUnbind = await routes.postSubscription(
      new Request(`${ORIGIN}/api/notifications/subscriptions`, {
        method: 'POST',
        headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
        body: JSON.stringify({channel: 'expo', token: userToken, unbindAccount: true}),
      }),
    );
    assert.equal(goodUnbind.status, 200);
    assert.equal((await goodUnbind.json() as {unbound: boolean}).unbound, true);
    const rowAfter = await pg.query<{user_id: string | null}>('SELECT user_id FROM push_subscriptions WHERE endpoint = $1', [userToken]);
    assert.equal(rowAfter.rows[0].user_id, null);
  } finally {
    await pg.close();
  }
});

test('Web Push encrypts RFC 8291 payloads, validates endpoints, and prunes HTTP 410 subscriptions', async () => {
  const vapid = generateVapidKeys();
  const recipient = makeWebSubKeys();
  const payload = JSON.stringify({title: 'Kress Lake', body: 'Confirmed fish delivery.', url: '/?spot=kress-lake', tag: 't1'});
  const encrypted = encryptWebPushPayload(
    {endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: recipient.publicKey, auth: recipient.auth},
    payload,
  );
  assert.equal(decryptWebPushPayload(encrypted, recipient.privateKey, recipient.auth), payload);

  assert.equal(isAllowedWebPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true);
  assert.equal(isAllowedWebPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true);
  assert.equal(isAllowedWebPushEndpoint('http://127.0.0.1:8080/internal'), false);
  assert.equal(isAllowedWebPushEndpoint('https://evil.example.com/push'), false);

  const sentGone = await sendWebPush(
    {endpoint: 'https://fcm.googleapis.com/fcm/send/gone', p256dh: recipient.publicKey, auth: recipient.auth},
    payload,
    vapid,
    {
      fetcher: async (_url, init) => {
        const headers = init?.headers as Record<string, string>;
        assert.match(headers.Authorization, /^vapid t=.+, k=/);
        assert.equal(headers['Content-Encoding'], 'aes128gcm');
        return new Response(null, {status: 410});
      },
    },
  );
  assert.equal(sentGone.status, 'gone');

  const expoResult = await sendExpoPushMessages(
    [
      {to: 'ExponentPushToken[validToken12345]'},
      {to: 'ExponentPushToken[deadToken123456]'},
    ],
    {
      fetcher: async () =>
        Response.json({
          data: [
            {status: 'ok'},
            {status: 'error', details: {error: 'DeviceNotRegistered'}},
          ],
        }),
    },
  );
  assert.equal(expoResult.sent, 1);
  assert.deepEqual(expoResult.goneTokens, ['ExponentPushToken[deadToken123456]']);
});

test('notification projection preserves dated advisory decisions and legacy snapshot identity', () => {
  const base = createSampleSpot('dated-advisory', 'Dated advisory', {
    sources: [{id: 'water-source', title: 'Private source text', url: 'https://example.org/private', checkedAt: '2026-03-01', kind: 'health', supports: 'Private source details'}],
    waterQuality: {
      status: 'active', category: 'combined', advisoryKind: 'fish-consumption', mealAdvice: 'catch-and-release',
      advisoryId: 'existing-advisory', summary: 'Private summary', checkedAt: '2026-03-01',
      nextReviewAt: '2026-04-01', nextReviewAction: 'Private action', sourceIds: ['water-source'],
      advisoryEnd: {through: '2026-03-10', basis: 'published', reason: 'Private reason'},
    },
  });
  const water = base.waterQuality!;
  const cases: Spot[] = [
    base,
    {...base, waterQuality: {...water, advisoryEnd: {...water.advisoryEnd!, basis: 'estimated'}}},
    {...base, waterQuality: {...water, advisoryKind: 'bacteria'}},
    {...base, waterQuality: {...water, category: 'cyanobacteria', advisoryKind: 'cyanobacteria', advisoryEnd: {...water.advisoryEnd!, includesMealAdvice: true}}},
    {...base, waterQuality: {...water, category: 'bacteria', advisoryKind: undefined, advisoryEnd: {...water.advisoryEnd!, includesMealAdvice: false}}},
    {...base, waterQuality: {...water, category: undefined, advisoryKind: undefined, advisoryEnd: {...water.advisoryEnd!, basis: 'estimated', includesMealAdvice: true}}},
    {...base, waterQuality: {...water, advisoryEnd: {...water.advisoryEnd!, through: '2026-02-30'}}},
    {...base, waterQuality: {...water, advisoryEnd: {...water.advisoryEnd!, includesMealAdvice: 'true'}}} as unknown as Spot,
  ];
  for (const spot of cases) {
    const projected = JSON.parse(JSON.stringify(projectSpotsForNotifications([spot]))) as Spot[];
    for (const day of ['2026-03-10', '2026-03-11']) {
      assert.deepEqual(notificationSnapshot(projected, day, WEIGHTS), notificationSnapshot([spot], day, WEIGHTS));
    }
    assert.doesNotMatch(JSON.stringify(projected), /Private|private-history|45\.6543|122\.7123/);
  }
  const published = projectSpotsForNotifications([cases[0]]) as unknown as Spot[];
  const estimated = projectSpotsForNotifications([cases[1]]) as unknown as Spot[];
  const otherHazard = projectSpotsForNotifications([cases[2]]) as unknown as Spot[];
  assert.equal(scoresForDay(published[0], '2026-03-11').seasonalProspects, 7);
  assert.equal(scoresForDay(estimated[0], '2026-03-11').seasonalProspects, null);
  assert.equal(scoresForDay(otherHazard[0], '2026-03-11').seasonalProspects, null);
  const covered = JSON.parse(JSON.stringify(projectSpotsForNotifications([cases[3]]))) as Spot[];
  assert.equal(covered[0].waterQuality?.advisoryEnd?.includesMealAdvice, true);
  assert.equal(scoresForDay(covered[0], '2026-03-11').seasonalProspects, 7);
  const uncovered = JSON.parse(JSON.stringify(projectSpotsForNotifications([cases[4]]))) as Spot[];
  assert.equal(uncovered[0].waterQuality?.advisoryEnd?.includesMealAdvice, false);
  assert.equal(scoresForDay(uncovered[0], '2026-03-11').seasonalProspects, null);
  const legacy = createSampleSpot('dated-advisory', 'Dated advisory', {sources: base.sources, waterQuality: {...water, advisoryKind: undefined, advisoryEnd: undefined}});
  const prior = JSON.parse(JSON.stringify(projectSpotsForNotifications([legacy]))) as Spot[];
  const pair = notificationSnapshotPair(prior, '2026-03-10', published, '2026-03-10', WEIGHTS);
  assert.equal(pair.before[base.id].waterQualityAdvisoryId, pair.after[base.id].waterQualityAdvisoryId);
  const settings = {accountId: USER_A, favoriteIds: [base.id]};
  assert.equal(decideFavoriteNotifications({snapshot: pair.before, settings}, {snapshot: pair.after, settings}), null);
  const expired = notificationSnapshot(published, '2026-03-11', WEIGHTS);
  assert.equal(expired[base.id].waterQualityAdvisoryId, pair.after[base.id].waterQualityAdvisoryId);
  assert.equal(expired[base.id].waterQualityAdvisoryExpired, true);
  const renewed = {...base, waterQuality: {...water, advisoryEnd: {...water.advisoryEnd!, through: '2026-04-10'}}};
  const renewedSnapshot = notificationSnapshot([renewed], '2026-03-11', WEIGHTS);
  const advisorySettings = {...settings, stocked: false, prospects: false, reopened: false};
  const decide = (before: typeof expired, after: typeof expired) => decideFavoriteNotifications({snapshot: before, settings: advisorySettings}, {snapshot: after, settings: advisorySettings});
  assert.equal(decide(expired, renewedSnapshot), null);
  const newAlert = {...renewed, waterQuality: {...renewed.waterQuality, advisoryId: 'new-advisory'}};
  const newSnapshot = notificationSnapshot([newAlert], '2026-03-11', WEIGHTS);
  assert.deepEqual(decide(expired, newSnapshot)?.reasons, [{type: 'advisory', spotIds: [base.id]}]);
  const newExpired = notificationSnapshot([{...base, waterQuality: {...water, advisoryId: 'new-expired'}}], '2026-03-11', WEIGHTS);
  assert.equal(decide(expired, newExpired), null);
  const legacySnapshot = notificationSnapshot([{...base, waterQuality: {...water, status: 'none-found'}}], '2026-03-11', WEIGHTS);
  assert.equal(legacySnapshot[base.id].waterQualityAdvisoryExpired, undefined);
  assert.deepEqual(decide(legacySnapshot, newSnapshot)?.reasons, [{type: 'advisory', spotIds: [base.id]}]);
});

test('notification job lease prevents overlapping runs, preserves catch-and-release advisories across all real spots, and isolates bad Web Push keys', async () => {
  // 1. Parity check across all real spots in data/spots.json (including catch-and-release advisory spots like offut-lake-resort).
  const allSpots = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
  const projected = projectSpotsForNotifications(allSpots) as unknown as Spot[];
  for (let i = 0; i < allSpots.length; i++) {
    const real = allSpots[i];
    const proj = projected[i];
    assert.deepEqual(scoresForDay(proj, '2026-12-25'), scoresForDay(real, '2026-12-25'), `scoresForDay mismatch on ${real.id}`);
    assert.deepEqual(fitAssessmentForDay(proj, WEIGHTS, '2026-12-25').score, fitAssessmentForDay(real, WEIGHTS, '2026-12-25').score, `fit mismatch on ${real.id}`);
    assert.equal(availabilityFor(proj, '2026-12-25').active, availabilityFor(real, '2026-12-25').active, `availability mismatch on ${real.id}`);
  }
  const offut = projected.find((spot) => spot.id === 'offut-lake-resort');
  assert.ok(offut);
  assert.equal(scoresForDay(offut, '2026-12-25').seasonalProspects, null);

  // 2. Off-curve 65-byte p256dh key is rejected on validate and fails safely inside sendWebPush.
  const badKey = Buffer.alloc(65, 0x01);
  badKey[0] = 0x04;
  const auth = randomBytes(16).toString('base64url');
  assert.throws(() =>
    validateWebPushSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/bad',
      p256dh: badKey.toString('base64url'),
      auth,
    }),
  );
  const badSend = await sendWebPush(
    {endpoint: 'https://fcm.googleapis.com/fcm/send/bad', p256dh: badKey.toString('base64url'), auth},
    JSON.stringify({title: 'Test', body: 'Body', url: '/', tag: 't'}),
    generateVapidKeys(),
    {fetcher: async () => new Response(null, {status: 201})},
  );
  assert.equal(badSend.status, 'failed');
  // 3. Projection strips internalNote and activeReason while preserving sub-day reactivateAt transitions.
  const timed: Spot = {
    ...allSpots[0],
    id: 'timed-reopen-test',
    accessAudit: {status: 'supported', checkedAt: '2026-12-28', summary: 'Open route.', parkingVerified: true, fishingVerified: true, routeVerified: true, sourceIds: [], findings: []},
    availability: {
      active: false,
      reason: 'Closed for morning repair.',
      activeReason: 'Open daily.',
      checkedAt: '2026-12-29',
      reactivateAt: '2026-12-29T08:00:00-08:00',
      internalNote: 'Reviewer-only internal note.',
      sourceUrls: ['https://example.gov/park'],
      closureSchedules: [{startMonthDay: '07-16', throughMonthDay: '09-15', reason: 'Summer closure.', checkedAt: '2026-12-29', internalNote: 'Schedule internal note.'}],
    },
    recurringClosures: [{startMonthDay: '11-01', throughMonthDay: '11-02', reason: 'Annual closure.', checkedAt: '2026-12-29', internalNote: 'Corpus internal note.'}],
  };
  const [projTimed] = projectSpotsForNotifications([timed]);
  assert.equal('internalNote' in (projTimed.availability ?? {}), false);
  assert.equal('activeReason' in (projTimed.availability ?? {}), false);
  assert.equal('internalNote' in (projTimed.availability?.closureSchedules?.[0] ?? {}), false);
  assert.equal('internalNote' in (projTimed.recurringClosures?.[0] ?? {}), false);
  assert.equal(availabilityFor(projTimed as unknown as Spot, '2026-12-29T07:59:00-08:00').active, false);
  assert.equal(availabilityFor(projTimed as unknown as Spot, '2026-12-29T08:00:00-08:00').active, true);
  const pair = notificationSnapshotPair(
    [projTimed as unknown as Spot],
    '2026-12-29',
    [projTimed as unknown as Spot],
    '2026-12-29',
    WEIGHTS,
    undefined,
    '2026-12-29T07:59:00-08:00',
    '2026-12-29T08:00:00-08:00',
  );
  assert.equal(pair.before['timed-reopen-test'].active, false);
  assert.equal(pair.after['timed-reopen-test'].active, true);

  // 3. Concurrent job lease returns busy, 200-spot grouped Web Push stays under 4079 bytes, deleted account is not resurrected, and unauthenticated Expo POST cannot clear user_id.
  const {pg, db, addFavorite, getIdentity} = await setupDb();
  try {
    await pg.query("INSERT INTO notification_job_lock (id, lock_token, locked_until) VALUES ('singleton', 'other', now() + interval '5 minutes')");
    const busyRun = await runNotificationJob({
      db,
      effectiveSpots: [createSampleSpot('kress-lake', 'Kress Lake')],
      defaultWeights: WEIGHTS,
      day: '2026-03-01',
    });
    assert.equal(busyRun.status, 'busy');
    await pg.query("DELETE FROM notification_job_lock WHERE id = 'singleton'");

    const spotsBefore = Array.from({length: 200}, (_, idx) =>
      createSampleSpot(`sample-spot-${String(idx).padStart(3, '0')}-river-bank`, `Spot ${idx}`, {
        seasonality: {monthlyScores: Array(12).fill(7), rationale: 'Test.', sourceIds: [], reviewedAt: '2026-03-01'},
      }),
    );
    const spotsAfter = spotsBefore.map((s) => ({
      ...s,
      seasonality: {monthlyScores: Array(12).fill(8), rationale: 'Test.', sourceIds: [], reviewedAt: '2026-03-02'},
    }));
    for (const spot of spotsBefore) await addFavorite(USER_A, spot.id);
    const subKeys = makeWebSubKeys();
    await db
      .prepare("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_a', 'web', $1, 'https://fcm.googleapis.com/fcm/send/a', $2, $3)")
      .bind(USER_A, subKeys.publicKey, subKeys.auth)
      .run();
    const sentWebPayloads: string[] = [];
    const sendWeb = async (_sub: {endpoint: string; p256dh: string; auth: string}, payloadJson: string) => {
      sentWebPayloads.push(payloadJson);
      return {status: 'sent' as const, httpStatus: 201};
    };
    await runNotificationJob({db, effectiveSpots: spotsBefore, defaultWeights: WEIGHTS, day: '2026-03-01', sendWeb});
    const run2 = await runNotificationJob({db, effectiveSpots: spotsAfter, defaultWeights: WEIGHTS, day: '2026-03-02', sendWeb});
    assert.equal(run2.sentWeb, 1);
    assert.ok(Buffer.byteLength(sentWebPayloads[0], 'utf8') < 4079);
    const parsedWeb = JSON.parse(sentWebPayloads[0]) as Record<string, unknown>;
    assert.deepEqual(Object.keys(parsedWeb).sort(), ['body', 'tag', 'title', 'url']);

    // Deleted account with a stale in-memory row is not resurrected by baselineUpdates.
    await pg.query('DELETE FROM notification_settings WHERE user_id = $1', [USER_B]);
    await pg.query('DELETE FROM auth.users WHERE id = $1', [USER_B]);
    await pg.query("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_deleted', 'expo', $1, 'ExponentPushToken[deletedUser12345]', NULL, NULL)", [USER_B]);
    await runNotificationJob({db, effectiveSpots: spotsAfter, defaultWeights: WEIGHTS, day: '2026-03-03', sendWeb, sendExpo: async (m) => ({sent: m.length, goneTokens: [], failed: 0})});
    assert.equal((await pg.query('SELECT user_id FROM notification_settings WHERE user_id = $1', [USER_B])).rows.length, 0);

    // Unauthenticated Expo POST cannot clear user_id on a bound token.
    const routes = createNotificationRoutes({
      getDatabase: () => db,
      getAccountIdentity: getIdentity,
      spots: spotsAfter,
      day: () => '2026-03-03',
    });
    const token = 'ExponentPushToken[boundUserToken1234]';
    await routes.postSubscription(new Request(`${ORIGIN}/api/notifications/subscriptions`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
      body: JSON.stringify({channel: 'expo', token}),
    }));
    await routes.postSubscription(new Request(`${ORIGIN}/api/notifications/subscriptions`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({channel: 'expo', token}),
    }));
    const tokenRow = await pg.query<{user_id: string | null}>('SELECT user_id FROM push_subscriptions WHERE endpoint = $1', [token]);
    assert.equal(tokenRow.rows[0].user_id, USER_A);

    // Stale run whose lease expired while waiting on sendWeb must not overwrite Run B's state or user baselines.
    const spotsC = spotsAfter.map((s, idx) =>
      idx === 0
        ? {
            ...s,
            stocking: {
              ...s.stocking!,
              events: [
                {
                  date: '2026-03-04',
                  species: 'rainbow trout',
                  quantity: 500,
                  size: 'catchable',
                  status: 'confirmed' as const,
                  sourceIds: [],
                  deliveryId: 'stale-run-delivery-1',
                },
              ],
            },
          }
        : s,
    );
    const stateBeforeStale = await pg.query<{run_version: string; spots_json: string}>("SELECT run_version, spots_json FROM notification_run_state WHERE id = 'singleton'");
    let releaseRunA!: () => void;
    let enteredRunA!: () => void;
    const runAEntered = new Promise<void>((resolve) => { enteredRunA = resolve; });
    const runAGate = new Promise<void>((resolve) => { releaseRunA = resolve; });
    const runAPromise = runNotificationJob({
      db,
      effectiveSpots: spotsC,
      defaultWeights: WEIGHTS,
      day: '2026-03-04',
      sendWeb: async () => {
        enteredRunA();
        await runAGate;
        return {status: 'sent', httpStatus: 201};
      },
    });
    await runAEntered;
    await pg.query("UPDATE notification_job_lock SET locked_until = now() - interval '1 minute' WHERE id = 'singleton'");
    const runB = await runNotificationJob({
      db,
      effectiveSpots: spotsAfter,
      defaultWeights: WEIGHTS,
      day: '2026-03-05',
      sendWeb,
    });
    assert.equal(runB.status, 'completed');
    const stateAfterB = await pg.query<{run_version: string; pacific_day: string}>("SELECT run_version, pacific_day FROM notification_run_state WHERE id = 'singleton'");
    const userAAfterB = await pg.query<{baseline_json: string}>('SELECT baseline_json FROM notification_settings WHERE user_id = $1', [USER_A]);
    assert.equal(Number(stateAfterB.rows[0].run_version), Number(stateBeforeStale.rows[0].run_version) + 1);
    assert.equal(stateAfterB.rows[0].pacific_day, '2026-03-05');

    releaseRunA();
    const runA = await runAPromise;
    assert.equal(runA.status, 'busy');
    const stateAfterA = await pg.query<{run_version: string; pacific_day: string}>("SELECT run_version, pacific_day FROM notification_run_state WHERE id = 'singleton'");
    const userAAfterA = await pg.query<{baseline_json: string}>('SELECT baseline_json FROM notification_settings WHERE user_id = $1', [USER_A]);
    assert.deepEqual(stateAfterA.rows[0], stateAfterB.rows[0]);
    assert.equal(userAAfterA.rows[0].baseline_json, userAAfterB.rows[0].baseline_json);
  } finally {
    await pg.close();
  }
});

test('notification_run_state stores exact afterAt timestamp so sub-day reactivateAt transitions are not skipped', async () => {
  const {pg, db, addFavorite} = await setupDb();
  try {
    await addFavorite(USER_A, 'timed-lake');
    const subKeys = makeWebSubKeys();
    await db
      .prepare("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_t', 'web', $1, 'https://fcm.googleapis.com/fcm/send/t', $2, $3)")
      .bind(USER_A, subKeys.publicKey, subKeys.auth)
      .run();
    await db
      .prepare('INSERT INTO notification_settings (user_id, enabled, stocked, prospects, reopened, advisory, prospects_threshold, baseline_json, updated_at) VALUES ($1, true, false, false, true, false, 8, NULL, now())')
      .bind(USER_A)
      .run();

    const timedSpot = createSampleSpot('timed-lake', 'Timed Lake', {
      availability: {
        active: false,
        reason: 'Dock closed until 08:00 PT.',
        activeReason: 'Dock reopened.',
        checkedAt: '2026-03-01',
        reactivateAt: '2026-03-01T08:00:00-08:00',
        sourceUrls: [],
      },
    });
    const sent: string[] = [];
    const sendWeb = async (_sub: {endpoint: string; p256dh: string; auth: string}, payloadJson: string) => {
      sent.push(payloadJson);
      return {status: 'sent' as const, httpStatus: 201};
    };

    const snapshotAt = new Date('2026-03-01T07:59:00-08:00');
    const init = await runNotificationJob({
      db,
      effectiveSpots: [timedSpot],
      defaultWeights: WEIGHTS,
      at: snapshotAt,
      sendWeb,
    });
    assert.equal(init.status, 'initialized');
    const rowAfterInit = await pg.query<{updated_at: Date | string}>("SELECT updated_at FROM notification_run_state WHERE id = 'singleton'");
    assert.equal(new Date(rowAfterInit.rows[0].updated_at).toISOString(), snapshotAt.toISOString());

    const afterReopen = new Date('2026-03-01T08:01:00-08:00');
    const reopenRun = await runNotificationJob({
      db,
      effectiveSpots: [timedSpot],
      defaultWeights: WEIGHTS,
      at: afterReopen,
      sendWeb,
    });
    assert.equal(reopenRun.status, 'completed');
    assert.equal(reopenRun.sentWeb, 1);
    assert.equal(sent.length, 1);
    const rowAfterReopen = await pg.query<{updated_at: Date | string}>("SELECT updated_at FROM notification_run_state WHERE id = 'singleton'");
    assert.equal(new Date(rowAfterReopen.rows[0].updated_at).toISOString(), afterReopen.toISOString());
  } finally {
    await pg.close();
  }
});

test('runNotificationJob parses date-only at strings as Pacific midnight', async () => {
  const {pg, db} = await setupDb();
  try {
    const init = await runNotificationJob({
      db,
      effectiveSpots: [],
      defaultWeights: WEIGHTS,
      at: '2026-03-01',
    });
    assert.equal(init.status, 'initialized');
    assert.equal(init.day, '2026-03-01');
    const row = await pg.query<{updated_at: Date | string}>("SELECT updated_at FROM notification_run_state WHERE id = 'singleton'");
    assert.equal(new Date(row.rows[0].updated_at).toISOString(), '2026-03-01T08:00:00.000Z');
  } finally {
    await pg.close();
  }
});
