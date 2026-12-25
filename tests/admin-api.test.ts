import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createAdminRoutes} from '../lib/admin-routes.ts';
import {createAvailabilityStore} from '../lib/availability-store.ts';
import {createMemoryPhotoStorage} from '../lib/comment-photo-storage.ts';
import {createCommentRoutes} from '../lib/comment-routes.ts';
import type {CommentScreener} from '../lib/comment-screening.ts';
import {effectiveWeights} from '../lib/effective-personal-weights.ts';
import {guardAccountWrite, type AccountDatabase, type AccountIdentity, type Database, type DatabaseResult, type Statement} from '../lib/database.ts';
import {createScoringStore} from '../lib/scoring-settings.ts';
import {WEIGHTS} from '../lib/model.ts';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ORIGIN = 'https://bankandbend.test';
const GUEST_SECRET = 'admin-test-secret-for-guest-tokens-123456';

function concat(...arrays: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(arrays.reduce((sum, a) => sum + a.byteLength, 0));
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function sampleJpeg(): Uint8Array {
  const sof0 = new Uint8Array([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x20, 0x01, 0x01, 0x11, 0x00]);
  const sos = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xff, 0x00, 0x55]);
  return concat(new Uint8Array([0xff, 0xd8]), sof0, sos, new Uint8Array([0xff, 0xd9]));
}

async function setup(adminUserId: string | undefined = ADMIN_ID) {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/002-comments.sql', import.meta.url), 'utf8'));
  await pg.query('INSERT INTO auth.users VALUES ($1), ($2), ($3)', [ADMIN_ID, USER_A, USER_B]);
  await pg.query(
    "INSERT INTO account_profiles VALUES ($1, 'Site Owner'), ($2, 'Cedar River'), ($3, 'Pine_Crest')",
    [ADMIN_ID, USER_A, USER_B],
  );

  const bindRunner = (runner: {query: typeof pg.query}): Database => {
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
        return pg.transaction(async tx => {
          const out: DatabaseResult[] = [];
          for (const statement of statements) {
            const q = statement as Query;
            const res = await tx.query<Record<string, unknown>>(q.sql, q.values);
            out.push({results: res.rows, meta: {changes: res.affectedRows ?? 0}, success: true});
          }
          return out;
        });
      },
    };
  };

  const baseDb = bindRunner(pg);
  const db: AccountDatabase = {
    ...baseDb,
    async withAccountWrite<T>(identity: AccountIdentity, work: (tx: Database) => Promise<T>) {
      return pg.transaction(async tx => guardAccountWrite(bindRunner(tx as unknown as typeof pg), identity, work));
    },
  };

  const photoStorage = createMemoryPhotoStorage();
  const screener: CommentScreener = {
    async screen({text}) {
      return text.includes('HOLD_ME')
        ? {status: 'held', reason: 'Flagged in test'}
        : {status: 'approved', reason: null};
    },
  };

  const identityFromHeader = async (req: Request): Promise<AccountIdentity | null> => {
    const id = req.headers.get('x-test-user');
    return id ? {authId: id, storageId: id} : null;
  };

  const spotNames = new Map([['kress-lake', 'Kress Lake']]);
  const adminRoutes = createAdminRoutes({
    getDatabase: () => db,
    getAccountIdentity: identityFromHeader,
    adminUserId,
    spotNames,
    spots: [{
      id: 'kress-lake',
      name: 'Kress Lake',
      region: 'Kalama',
      state: 'WA',
      accessSupported: true,
      baseAvailability: {
        active: true,
        reason: 'Open daily.',
        checkedAt: '2026-12-20',
        sourceUrls: ['https://wdfw.wa.gov/'],
      },
    }],
  });

  const commentRoutes = createCommentRoutes({
    getDatabase: () => db,
    getAccountIdentity: identityFromHeader,
    getPhotoStorage: () => photoStorage,
    getScreener: () => screener,
    spotIds: new Set(['kress-lake']),
    guestSecret: GUEST_SECRET,
    adminUserId,
  });

  return {pg, db, adminRoutes, commentRoutes};
}

test('admin endpoints refuse signed-out requests, non-admin accounts, empty config, bad origin, and account mismatch', async () => {
  const ctx = await setup();
  try {
    assert.equal((await ctx.adminRoutes.getOverview(new Request(`${ORIGIN}/api/admin`))).status, 401);
    assert.equal((await ctx.adminRoutes.listAccounts(new Request(`${ORIGIN}/api/admin/accounts`))).status, 401);
    assert.equal((await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json'},
      body: JSON.stringify({commentId: 'c_1', action: 'approve'}),
    }))).status, 401);
    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json'},
      body: JSON.stringify({userId: USER_A, blocked: true}),
    }))).status, 401);

    assert.equal((await ctx.adminRoutes.getOverview(new Request(`${ORIGIN}/api/admin`, {
      headers: {'x-test-user': USER_A, 'x-confirmed-account': USER_A},
    }))).status, 403);
    assert.equal((await ctx.adminRoutes.listAccounts(new Request(`${ORIGIN}/api/admin/accounts`, {
      headers: {'x-test-user': USER_A, 'x-confirmed-account': USER_A},
    }))).status, 403);
    assert.equal((await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({commentId: 'c_1', action: 'approve'}),
    }))).status, 403);
    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({userId: USER_B, blocked: true}),
    }))).status, 403);

    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: 'https://evil.test', 'content-type': 'application/json', 'x-test-user': ADMIN_ID},
      body: JSON.stringify({userId: USER_A, blocked: true}),
    }))).status, 403);

    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID},
      body: JSON.stringify({userId: USER_A, blocked: true}),
    }))).status, 412);

    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': USER_A},
      body: JSON.stringify({userId: USER_A, blocked: true}),
    }))).status, 412);
  } finally {
    await ctx.pg.close();
  }

  const unconfigured = await setup('');
  try {
    assert.equal((await unconfigured.adminRoutes.getOverview(new Request(`${ORIGIN}/api/admin`, {
      headers: {'x-test-user': ADMIN_ID},
    }))).status, 403);
  } finally {
    await unconfigured.pg.close();
  }
});

test('moderation queue shows held and reported public comments, protects private data, and enforces block rules', async () => {
  const ctx = await setup();
  try {
    await ctx.commentRoutes.acceptTerms(new Request(`${ORIGIN}/api/comments/terms`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
    }));

    const heldPhotoRes = await ctx.commentRoutes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'image/jpeg', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: Buffer.from(sampleJpeg()),
    }));
    assert.equal(heldPhotoRes.status, 201);
    const heldPhoto = (await heldPhotoRes.json() as {photo: {id: string}}).photo;

    const heldRes = await ctx.commentRoutes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', text: 'HOLD_ME review text', visibility: 'public', photoIds: [heldPhoto.id]}),
    }));
    assert.equal(heldRes.status, 201);
    const heldComment = (await heldRes.json() as {comment: {id: string}}).comment;

    const privatePhotoRes = await ctx.commentRoutes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'image/jpeg', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: Buffer.from(sampleJpeg()),
    }));
    assert.equal(privatePhotoRes.status, 201);
    const privatePhoto = (await privatePhotoRes.json() as {photo: {id: string}}).photo;

    const privateRes = await ctx.commentRoutes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', text: 'Strictly private note', visibility: 'private', photoIds: [privatePhoto.id]}),
    }));
    const privateComment = (await privateRes.json() as {comment: {id: string}}).comment;

    const reportedRes = await ctx.commentRoutes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', text: 'Reported public note', visibility: 'public'}),
    }));
    const reportedComment = (await reportedRes.json() as {comment: {id: string}}).comment;

    await ctx.commentRoutes.submitReport(new Request(`${ORIGIN}/api/comments/${reportedComment.id}/report`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_B, 'x-confirmed-account': USER_B},
      body: JSON.stringify({reason: 'Spam link'}),
    }), reportedComment.id);

    // Admin can view held public photo but never a private comment photo.
    assert.equal((await ctx.commentRoutes.getPhoto(new Request(`${ORIGIN}/api/comments/photos/${heldPhoto.id}`, {
      headers: {'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
    }), heldPhoto.id)).status, 200);
    assert.equal((await ctx.commentRoutes.getPhoto(new Request(`${ORIGIN}/api/comments/photos/${privatePhoto.id}`, {
      headers: {'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
    }), privatePhoto.id)).status, 404);
    assert.equal((await ctx.commentRoutes.getPhoto(new Request(`${ORIGIN}/api/comments/photos/${heldPhoto.id}`, {
      headers: {'x-test-user': USER_B, 'x-confirmed-account': USER_B},
    }), heldPhoto.id)).status, 404);

    // Private comment cannot be moderated and does not appear in queue or public comment counts.
    const overviewRes = await ctx.adminRoutes.getOverview(new Request(`${ORIGIN}/api/admin`, {
      headers: {'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
    }));
    assert.equal(overviewRes.status, 200);
    const overview = await overviewRes.json() as {
      queue: Array<{id: string; spotName: string; reportCount: number; reportReasons: string[]; photos: Array<{id: string}>}>;
      accounts: Array<{userId: string; username: string; publicCommentCount: number; blocked: boolean}>;
    };
    const queueIds = overview.queue.map(item => item.id).sort();
    assert.deepEqual(queueIds, [heldComment.id, reportedComment.id].sort());
    const reportedItem = overview.queue.find(item => item.id === reportedComment.id)!;
    assert.equal(reportedItem.spotName, 'Kress Lake');
    assert.equal(reportedItem.reportCount, 1);
    assert.deepEqual(reportedItem.reportReasons, ['Spam link']);
    const heldItem = overview.queue.find(item => item.id === heldComment.id)!;
    assert.equal(heldItem.photos[0]?.id, heldPhoto.id);

    const userAAccount = overview.accounts.find(a => a.userId === USER_A)!;
    assert.equal(userAAccount.publicCommentCount, 2);

    assert.equal((await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({commentId: privateComment.id, action: 'remove'}),
    }))).status, 404);

    // Approve held comment so guests can see it.
    assert.equal((await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({commentId: heldComment.id, action: 'approve'}),
    }))).status, 200);
    const guestList = await (await ctx.commentRoutes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`))).json() as {
      comments: Array<{id: string}>;
    };
    assert.ok(guestList.comments.some(c => c.id === heldComment.id));

    // Remove and block account on reported comment; future posts and photo uploads fail with 403.
    const removeBlockRes = await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({commentId: reportedComment.id, action: 'remove_and_block', reason: 'Spam'}),
    }));
    assert.equal(removeBlockRes.status, 200);
    const removeBlockBody = await removeBlockRes.json() as {updatedAccount?: {userId: string; blocked: boolean; publicCommentCount: number}};
    assert.equal(removeBlockBody.updatedAccount?.userId, USER_A);
    assert.equal(removeBlockBody.updatedAccount?.blocked, true);
    assert.equal(removeBlockBody.updatedAccount?.publicCommentCount, 1);
    const guestListAfter = await (await ctx.commentRoutes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`))).json() as {
      comments: Array<{id: string}>;
    };
    assert.ok(!guestListAfter.comments.some(c => c.id === reportedComment.id));

    // Stale approve on an already removed comment must return 404 and never resurrect it.
    assert.equal((await ctx.adminRoutes.moderate(new Request(`${ORIGIN}/api/admin/moderation`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({commentId: reportedComment.id, action: 'approve'}),
    }))).status, 404);
    const guestListAfterStaleApprove = await (await ctx.commentRoutes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`))).json() as {
      comments: Array<{id: string}>;
    };
    assert.ok(!guestListAfterStaleApprove.comments.some(c => c.id === reportedComment.id));

    const blockedPost = await ctx.commentRoutes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', text: 'Should be blocked', visibility: 'public'}),
    }));
    assert.equal(blockedPost.status, 403);
    const blockedUpload = await ctx.commentRoutes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'image/jpeg', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: Buffer.from(sampleJpeg()),
    }));
    assert.equal(blockedUpload.status, 403);

    // Search escapes LIKE wildcards and admin cannot block self.
    const searchRes = await ctx.adminRoutes.listAccounts(new Request(`${ORIGIN}/api/admin/accounts?q=${encodeURIComponent('_Crest')}`, {
      headers: {'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
    }));
    const searchData = await searchRes.json() as {accounts: Array<{userId: string}>};
    assert.deepEqual(searchData.accounts.map(a => a.userId), [USER_B]);

    const wildcardRes = await ctx.adminRoutes.listAccounts(new Request(`${ORIGIN}/api/admin/accounts?q=${encodeURIComponent('%')}`, {
      headers: {'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
    }));
    const wildcardData = await wildcardRes.json() as {accounts: Array<{userId: string}>};
    assert.deepEqual(wildcardData.accounts, []);

    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({userId: ADMIN_ID, blocked: true}),
    }))).status, 400);

    // Unblock USER_A restores posting.
    assert.equal((await ctx.adminRoutes.updateAccount(new Request(`${ORIGIN}/api/admin/accounts`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': ADMIN_ID, 'x-confirmed-account': ADMIN_ID},
      body: JSON.stringify({userId: USER_A, blocked: false}),
    }))).status, 200);
    const unblockedPost = await ctx.commentRoutes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-test-user': USER_A, 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', text: 'Allowed again', visibility: 'public'}),
    }));
    assert.equal(unblockedPost.status, 201);
  } finally {
    await ctx.pg.close();
  }
});

test('default weights update leaves custom account weights intact and availability writes save revisions', async () => {
  const ctx = await setup();
  try {
    const customWeights = {...WEIGHTS, scenery: 99, seasonalProspects: 12};
    await ctx.db.prepare("INSERT INTO preferences (user_id, payload, updated_at) VALUES ($1, $2, $3)")
      .bind(USER_A, JSON.stringify({weights: customWeights}), new Date().toISOString())
      .run();

    const scoring = createScoringStore(ctx.db, ADMIN_ID);
    const updatedDefaults = {...WEIGHTS, scenery: 5, seasonalProspects: 88};
    const savedScoring = await scoring.save(ADMIN_ID, {weights: updatedDefaults, expectedRevision: 0});
    assert.equal(savedScoring.conflict, undefined);

    const guestWeights = effectiveWeights(updatedDefaults, null, null);
    const userWeights = effectiveWeights(updatedDefaults, USER_A, {owner: USER_A, weights: customWeights});
    assert.equal(guestWeights.seasonalProspects, 88);
    assert.equal(userWeights.seasonalProspects, 12);
    assert.equal(userWeights.scenery, 99);

    const prefRow = await ctx.db.prepare('SELECT payload FROM preferences WHERE user_id = $1').bind(USER_A).first<{payload: string}>();
    assert.deepEqual(JSON.parse(prefRow!.payload).weights, customWeights);

    const availability = createAvailabilityStore(ctx.db, ADMIN_ID);
    const savedAvail = await availability.save(ADMIN_ID, 'kress-lake', {
      active: false,
      reason: 'Scheduled shoreline repair.',
      checkedAt: '2026-12-25',
      sourceUrls: ['https://wdfw.wa.gov/'],
    }, 0);
    assert.equal(savedAvail.conflict, undefined);
    assert.equal(savedAvail.record.revision, 1);

    const readBack = await availability.get();
    assert.equal(readBack.records['kress-lake']?.active, false);
    assert.equal(readBack.records['kress-lake']?.revision, 1);
  } finally {
    await ctx.pg.close();
  }
});
