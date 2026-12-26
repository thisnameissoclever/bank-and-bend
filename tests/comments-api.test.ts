import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {guardAccountWrite, type AccountDatabase, type AccountIdentity, type Database, type DatabaseResult, type Statement} from '../lib/database.ts';
import {createMemoryPhotoStorage} from '../lib/comment-photo-storage.ts';
import {createCommentRoutes} from '../lib/comment-routes.ts';
import type {CommentScreener} from '../lib/comment-screening.ts';
import {containsExifOrGpsMetadata} from '../lib/photo-sanitize.ts';
import {createSignedGuestToken, GUEST_COMMENTER_HEADER} from '../lib/guest-commenter.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const GUEST_SECRET = 'test-secret-for-signed-guest-tokens-123456';
const ORIGIN = 'https://bankandbend.test';

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function sampleJpegWithGps(): Uint8Array {
  const exif = new TextEncoder().encode('Exif\0\0GPSInfo45.7341,-122.7123');
  const app1 = concat(new Uint8Array([0xff, 0xe1, ((exif.byteLength + 2) >>> 8) & 0xff, (exif.byteLength + 2) & 0xff]), exif);
  const sof0 = new Uint8Array([0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x20, 0x01, 0x01, 0x11, 0x00]);
  const sos = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xff, 0x00, 0x55]);
  return concat(new Uint8Array([0xff, 0xd8]), app1, sof0, sos, new Uint8Array([0xff, 0xd9]));
}

async function setup() {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/002-comments.sql', import.meta.url), 'utf8'));
  await pg.query('INSERT INTO auth.users VALUES ($1), ($2)', [USER_A, USER_B]);
  await pg.query("INSERT INTO account_profiles VALUES ($1, 'Cedar River'), ($2, 'Moss Pine')", [USER_A, USER_B]);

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

  const storage = createMemoryPhotoStorage();
  const screenCalls: Array<{text: string; photoCount: number}> = [];
  let flagNext = false;
  const screener: CommentScreener = {
    async screen({text, photos}) {
      screenCalls.push({text, photoCount: photos.length});
      if (flagNext || text.includes('BLOCK_ME')) {
        flagNext = false;
        return {status: 'held', reason: 'Flagged by test screener.'};
      }
      return {status: 'approved', reason: null};
    },
  };

  const routes = createCommentRoutes({
    getDatabase: () => db,
    getAccountIdentity: async req => {
      const auth = req.headers.get('authorization');
      if (auth === 'Bearer user-a') return {authId: USER_A, storageId: USER_A};
      if (auth === 'Bearer user-b') return {authId: USER_B, storageId: USER_B};
      return null;
    },
    getPhotoStorage: () => storage,
    getScreener: () => screener,
    spotIds: new Set(['kress-lake']),
    guestSecret: GUEST_SECRET,
  });

  return {
    pg,
    db,
    storage,
    routes,
    screenCalls,
    flagNextScreen() { flagNext = true; },
  };
}

test('private comments and photos stay hidden from other accounts and guests, and photo EXIF/GPS is stripped', async () => {
  const ctx = await setup();
  try {
    assert.equal(ctx.storage.isPublic, false);
    const gpsPhoto = sampleJpegWithGps();
    assert.equal(containsExifOrGpsMetadata(gpsPhoto), true);

    const uploadRes = await ctx.routes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'image/jpeg'},
      body: Buffer.from(gpsPhoto),
    }));
    assert.equal(uploadRes.status, 201);
    const {photo} = await uploadRes.json() as {photo: {id: string; url: string}};

    const postRes = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', text: '', visibility: 'private', photoIds: [photo.id]}),
    }));
    assert.equal(postRes.status, 201);
    const {comment} = await postRes.json() as {comment: {id: string; visibility: string; moderationStatus: string}};
    assert.equal(comment.visibility, 'private');
    assert.equal(comment.moderationStatus, 'private');
    // Private comments must never touch OpenRouter screening.
    assert.equal(ctx.screenCalls.length, 0);

    // Author reads stripped photo cleanly.
    const ownPhotoRes = await ctx.routes.getPhoto(new Request(`${ORIGIN}${photo.url}`, {
      headers: {authorization: 'Bearer user-a'},
    }), photo.id);
    assert.equal(ownPhotoRes.status, 200);
    const servedBytes = new Uint8Array(await ownPhotoRes.arrayBuffer());
    assert.equal(containsExifOrGpsMetadata(servedBytes), false);
    assert.equal(new TextDecoder('latin1').decode(servedBytes).includes('45.7341'), false);

    // Another account and a signed-out guest cannot read the private comment or its photo.
    for (const headers of [{authorization: 'Bearer user-b'}, {} as Record<string, string>]) {
      const listRes = await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {headers}));
      const list = await listRes.json() as {comments: Array<{id: string}>};
      assert.equal(list.comments.length, 0);
      const photoRes = await ctx.routes.getPhoto(new Request(`${ORIGIN}${photo.url}`, {headers}), photo.id);
      assert.equal(photoRes.status, 404);
    }

    // Another account cannot edit or delete it.
    const badPatch = await ctx.routes.patchComment(new Request(`${ORIGIN}/api/comments/${comment.id}`, {
      method: 'PATCH',
      headers: {authorization: 'Bearer user-b', 'content-type': 'application/json'},
      body: JSON.stringify({text: 'hack'}),
    }), comment.id);
    assert.equal(badPatch.status, 403);
    const badDelete = await ctx.routes.removeComment(new Request(`${ORIGIN}/api/comments/${comment.id}`, {
      method: 'DELETE',
      headers: {authorization: 'Bearer user-b'},
    }), comment.id);
    assert.equal(badDelete.status, 403);
  } finally {
    await ctx.pg.close();
  }
});

test('enforces terms, screening, guest photo block, content requirement, report, and block', async () => {
  const ctx = await setup();
  try {
    const guest = createSignedGuestToken(GUEST_SECRET)!;

    // Guest photo upload is refused.
    const guestUpload = await ctx.routes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: guest.token, 'content-type': 'image/jpeg'},
      body: Buffer.from(sampleJpegWithGps()),
    }));
    assert.equal(guestUpload.status, 401);

    // Public post without accepted terms is refused.
    const noTerms = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: guest.token, 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', name: 'Jordan', text: 'Hello'}),
    }));
    assert.equal(noTerms.status, 403);

    // Accept terms as guest, verify empty comment refused, then post public comment.
    const termsRes = await ctx.routes.acceptTerms(new Request(`${ORIGIN}/api/comments/terms`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: guest.token},
    }));
    assert.equal(termsRes.status, 200);

    const emptyPost = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: guest.token, 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', name: 'Jordan', text: '   '}),
    }));
    assert.equal(emptyPost.status, 400);

    const guestPost = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: guest.token, 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', name: 'Jordan', text: 'Gravel bank is clear.'}),
    }));
    assert.equal(guestPost.status, 201);
    assert.equal(ctx.screenCalls.length, 1);

    // User A accepts terms, posts one flagged comment (held) and one approved comment.
    await ctx.routes.acceptTerms(new Request(`${ORIGIN}/api/comments/terms`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a'},
    }));
    const heldRes = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', text: 'BLOCK_ME spam text'}),
    }));
    assert.equal(heldRes.status, 201);
    const {comment: heldComment} = await heldRes.json() as {comment: {id: string; moderationStatus: string}};
    assert.equal(heldComment.moderationStatus, 'held');

    const okRes = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', text: 'East shore was quiet.'}),
    }));
    assert.equal(okRes.status, 201);
    const {comment: okComment} = await okRes.json() as {comment: {id: string}};

    // User B sees approved comments only (not the held comment).
    const bBefore = await (await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {authorization: 'Bearer user-b'},
    }))).json() as {comments: Array<{id: string}>};
    assert.equal(bBefore.comments.some(c => c.id === heldComment.id), false);
    assert.equal(bBefore.comments.some(c => c.id === okComment.id), true);

    // User B reports and blocks User A.
    const reportRes = await ctx.routes.submitReport(new Request(`${ORIGIN}/api/comments/${okComment.id}/report`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-b', 'content-type': 'application/json'},
      body: JSON.stringify({reason: 'Duplicate post'}),
    }), okComment.id);
    assert.equal(reportRes.status, 201);
    const savedReports = await ctx.pg.query<{comment_id: string; reason: string}>('SELECT comment_id, reason FROM comment_reports');
    assert.equal(savedReports.rows[0]?.comment_id, okComment.id);

    const blockRes = await ctx.routes.blockAuthor(new Request(`${ORIGIN}/api/comments/blocks`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-b', 'content-type': 'application/json'},
      body: JSON.stringify({commentId: okComment.id}),
    }));
    assert.equal(blockRes.status, 201);

    // User B no longer sees User A's comment, while the guest still sees it.
    const bAfter = await (await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {authorization: 'Bearer user-b'},
    }))).json() as {comments: Array<{id: string}>};
    assert.equal(bAfter.comments.some(c => c.id === okComment.id), false);
    const guestAfter = await (await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {[GUEST_COMMENTER_HEADER]: guest.token},
    }))).json() as {comments: Array<{id: string}>};
    assert.equal(guestAfter.comments.some(c => c.id === okComment.id), true);

    // Editing a public comment re-runs screening.
    ctx.flagNextScreen();
    const editRes = await ctx.routes.patchComment(new Request(`${ORIGIN}/api/comments/${okComment.id}`, {
      method: 'PATCH',
      headers: {authorization: 'Bearer user-a', 'content-type': 'application/json'},
      body: JSON.stringify({text: 'Updated text'}),
    }), okComment.id);
    assert.equal(editRes.status, 200);
    const edited = await editRes.json() as {comment: {moderationStatus: string}};
    assert.equal(edited.comment.moderationStatus, 'held');

    // A stale X-Confirmed-Account header after sign-out must return 412 rather than falling through to guest.
    const stalePost = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-confirmed-account': USER_A},
      body: JSON.stringify({spotId: 'kress-lake', name: 'Jordan', text: 'Should be rejected'}),
    }));
    assert.equal(stalePost.status, 412);
    const staleTerms = await ctx.routes.acceptTerms(new Request(`${ORIGIN}/api/comments/terms`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'x-confirmed-account': USER_A},
    }));
    assert.equal(staleTerms.status, 412);
    const staleReport = await ctx.routes.submitReport(new Request(`${ORIGIN}/api/comments/${okComment.id}/report`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'application/json', 'x-confirmed-account': USER_A},
      body: JSON.stringify({reason: 'stale'}),
    }), okComment.id);
    assert.equal(staleReport.status, 412);
    const stalePhoto = await ctx.routes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {origin: ORIGIN, 'content-type': 'image/jpeg', 'x-confirmed-account': USER_A},
      body: Buffer.from(sampleJpegWithGps()),
    }));
    assert.equal(stalePhoto.status, 412);
  } finally {
    await ctx.pg.close();
  }
});

test('native guest receives X-Guest-Token header without cookies or Origin and completes full lifecycle', async () => {
  const ctx = await setup();
  try {
    const listRes = await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`));
    assert.equal(listRes.status, 200);
    const token = listRes.headers.get('X-Guest-Token');
    assert.ok(token && token.startsWith('gst_'), 'Expected X-Guest-Token header on initial guest GET');
    assert.ok(listRes.headers.get('Set-Cookie'), 'Set-Cookie must still be emitted for browser clients');

    const termsRes = await ctx.routes.acceptTerms(new Request(`${ORIGIN}/api/comments/terms`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: token},
    }));
    assert.equal(termsRes.status, 200);

    const postRes = await ctx.routes.postComment(new Request(`${ORIGIN}/api/comments`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: token, 'content-type': 'application/json'},
      body: JSON.stringify({spotId: 'kress-lake', name: 'Casey', text: 'Shoreline was dry.'}),
    }));
    assert.equal(postRes.status, 201);
    const {comment} = await postRes.json() as {comment: {id: string; canEdit: boolean; canDelete: boolean}};
    assert.equal(comment.canEdit, true);
    assert.equal(comment.canDelete, true);

    const patchRes = await ctx.routes.patchComment(new Request(`${ORIGIN}/api/comments/${comment.id}`, {
      method: 'PATCH',
      headers: {[GUEST_COMMENTER_HEADER]: token, 'content-type': 'application/json'},
      body: JSON.stringify({text: 'Shoreline was dry near the west point.'}),
    }), comment.id);
    assert.equal(patchRes.status, 200);

    const reportRes = await ctx.routes.submitReport(new Request(`${ORIGIN}/api/comments/${comment.id}/report`, {
      method: 'POST',
      headers: {[GUEST_COMMENTER_HEADER]: token, 'content-type': 'application/json'},
      body: JSON.stringify({reason: 'Testing native guest report'}),
    }), comment.id);
    assert.equal(reportRes.status, 201);

    const deleteRes = await ctx.routes.removeComment(new Request(`${ORIGIN}/api/comments/${comment.id}`, {
      method: 'DELETE',
      headers: {[GUEST_COMMENTER_HEADER]: token},
    }), comment.id);
    assert.equal(deleteRes.status, 200);
  } finally {
    await ctx.pg.close();
  }
});

test('expired bearer tokens and mismatched account headers fail closed on read routes', async () => {
  const ctx = await setup();
  try {
    const expiredList = await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {authorization: 'Bearer expired-token'},
    }));
    assert.equal(expiredList.status, 401);
    assert.equal(expiredList.headers.get('X-Guest-Token'), null);

    const mismatchedList = await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {authorization: 'Bearer user-a', 'x-confirmed-account': USER_B},
    }));
    assert.equal(mismatchedList.status, 412);

    const staleList = await ctx.routes.listComments(new Request(`${ORIGIN}/api/comments?spotId=kress-lake`, {
      headers: {'x-confirmed-account': USER_A},
    }));
    assert.equal(staleList.status, 412);

    const uploadRes = await ctx.routes.uploadPhoto(new Request(`${ORIGIN}/api/comments/photos`, {
      method: 'POST',
      headers: {authorization: 'Bearer user-a', 'content-type': 'image/jpeg'},
      body: Buffer.from(sampleJpegWithGps()),
    }));
    const {photo} = await uploadRes.json() as {photo: {id: string; url: string}};

    const expiredPhoto = await ctx.routes.getPhoto(new Request(`${ORIGIN}${photo.url}`, {
      headers: {authorization: 'Bearer expired-token'},
    }), photo.id);
    assert.equal(expiredPhoto.status, 401);

    const mismatchedPhoto = await ctx.routes.getPhoto(new Request(`${ORIGIN}${photo.url}`, {
      headers: {authorization: 'Bearer user-a', 'x-confirmed-account': USER_B},
    }), photo.id);
    assert.equal(mismatchedPhoto.status, 412);

    const stalePhoto = await ctx.routes.getPhoto(new Request(`${ORIGIN}${photo.url}`, {
      headers: {'x-confirmed-account': USER_A},
    }), photo.id);
    assert.equal(stalePhoto.status, 412);
  } finally {
    await ctx.pg.close();
  }
});
