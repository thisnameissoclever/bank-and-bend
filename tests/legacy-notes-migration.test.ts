import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import type {Database, DatabaseResult, Statement} from '../lib/database.ts';
import {draftApprovalHash, migrateLegacyNotes} from '../lib/legacy-notes-migration.ts';

async function setupDb() {
  const pg = new PGlite();
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
  await pg.exec(readFileSync(new URL('../db/001-initial.sql', import.meta.url), 'utf8'));
  await pg.exec(readFileSync(new URL('../db/002-comments.sql', import.meta.url), 'utf8'));
  class Query implements Statement {
    values: unknown[] = [];
    sql: string;
    constructor(sql: string) { this.sql = sql; }
    bind(...values: unknown[]) { this.values = values; return this; }
    async run(): Promise<DatabaseResult> {
      const res = await pg.query<Record<string, unknown>>(this.sql, this.values);
      return {results: res.rows, meta: {changes: res.affectedRows ?? 0}, success: true};
    }
    async all<T>() { return {results: (await this.run()).results as T[]}; }
    async first<T>() { return (await this.all<T>()).results[0] ?? null; }
  }
  const db: Database = {
    prepare(sql) { return new Query(sql); },
    async batch(statements) {
      return pg.transaction(async tx => {
        const out: DatabaseResult[] = [];
        for (const s of statements) {
          const q = s as Query;
          const res = await tx.query<Record<string, unknown>>(q.sql, q.values);
          out.push({results: res.rows, meta: {changes: res.affectedRows ?? 0}, success: true});
        }
        return out;
      });
    },
  };
  return {pg, db};
}

test('dry run reports draft counts without modifying personal_records, and live apply respects owner approval hashes and non-owner privacy', async () => {
  const {pg, db} = await setupDb();
  try {
    const ownerId = 'owner-1';
    const otherId = 'other-1';
    await pg.query("INSERT INTO account_profiles VALUES ($1, 'Owner Name'), ($2, 'Other Name')", [ownerId, otherId]);
    const ownerPayload = JSON.stringify({
      visited: true,
      rating: 8,
      lastVisited: '2026-10-24',
      favorite: true,
      notes: 'October 24, 2026:\nPrivate timeline note.\n\nOctober 25, 2026:\nGreat bank access.',
    });
    const otherPayload = JSON.stringify({
      visited: true,
      rating: 6,
      lastVisited: '2026-10-20',
      favorite: false,
      notes: 'Keep this private.',
    });
    await pg.query('INSERT INTO personal_records VALUES ($1, $2, $3, 3, $4)', [ownerId, 'kress-lake', ownerPayload, '2026-10-25T18:00:00Z']);
    await pg.query('INSERT INTO personal_records VALUES ($1, $2, $3, 1, $4)', [otherId, 'kress-lake', otherPayload, '2026-10-20T18:00:00Z']);

    const approved = new Set([draftApprovalHash('kress-lake', 'Great bank access.')]);
    const dryRun = await migrateLegacyNotes(db, {
      ownerUserId: ownerId,
      approvedOwnerPublicHashes: approved,
      dryRun: true,
    });
    assert.equal(dryRun.dryRun, true);
    assert.equal(dryRun.totalDrafts, 3);
    assert.equal(dryRun.publicDrafts, 1);
    assert.equal(dryRun.privateDrafts, 2);
    assert.equal(dryRun.inserted, 0);
    assert.equal((await pg.query('SELECT id FROM spot_comments')).rows.length, 0);

    const applied = await migrateLegacyNotes(db, {
      ownerUserId: ownerId,
      approvedOwnerPublicHashes: approved,
      dryRun: false,
    });
    assert.equal(applied.inserted, 3);

    // Repeating apply is idempotent.
    const repeated = await migrateLegacyNotes(db, {
      ownerUserId: ownerId,
      approvedOwnerPublicHashes: approved,
      dryRun: false,
    });
    assert.equal(repeated.inserted, 0);

    const rows = await pg.query<{author_user_id: string; visibility: string; moderation_status: string; body: string}>(
      'SELECT author_user_id, visibility, moderation_status, body FROM spot_comments ORDER BY created_at ASC, body ASC',
    );
    assert.equal(rows.rows.length, 3);
    assert.deepEqual(
      rows.rows.map(r => [r.author_user_id, r.visibility, r.moderation_status, r.body]),
      [
        [otherId, 'private', 'private', 'Keep this private.'],
        [ownerId, 'private', 'private', 'Private timeline note.'],
        [ownerId, 'public', 'approved', 'Great bank access.'],
      ],
    );

    // Original personal_records stay untouched.
    const untouchedOwner = await pg.query<{payload: string; revision: number}>(
      'SELECT payload, revision FROM personal_records WHERE user_id = $1',
      [ownerId],
    );
    assert.equal(untouchedOwner.rows[0]?.payload, ownerPayload);
    assert.equal(untouchedOwner.rows[0]?.revision, 3);
  } finally {
    await pg.close();
  }
});
