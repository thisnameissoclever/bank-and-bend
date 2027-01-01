import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createCatalogFiles, sha256} from '../lib/catalog-files.ts';
import {WEIGHTS} from '../lib/model.ts';
import type {CatalogInput} from '../lib/catalog.ts';
import {createStoredCatalogCache} from '../mobile/src/catalog-storage.ts';
import type {CatalogDatabase} from '../mobile/src/catalog-storage.ts';

const spot = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8'))[0];
const seed = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-01'} as CatalogInput);
const later = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 1, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-02'} as CatalogInput);
const latest = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 2, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-03'} as CatalogInput);
const response = (files: typeof seed) => new Response(files.list.body, {status: 200, headers: {etag: `"${files.list.tag}"`}});

test('clean 304 performs no writes with an absent or present row', async () => {
 for (const present of [false, true]) {
  const db = new DatabaseSync(':memory:'); let writes = 0;
  const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => {writes++; return db.prepare(sql).run(...params);}, getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
  await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  if (present) await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
  const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
  writes = 0; await cache.refresh();
  assert.equal(cache.status, 'unchanged'); assert.equal(writes, 0);
  db.close();
 }
});

test('separate cache readers adopt the winner and refresh from its generation', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const first = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 let requests = 0;
 const second = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => ++requests === 1 ? new Response(null, {status: 304}) : response(latest)});
 await first.refresh();
 await second.refresh();
 assert.equal(second.snapshot.list.availabilityRevision, 1);
 assert.equal(second.status, 'updated');
 await second.refresh();
 assert.equal(second.snapshot.list.availabilityRevision, 2);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag);
 db.close();
});

test('two absent-row readers do not overwrite the first inserted snapshot', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 const first = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 const second = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 await first.refresh(); await second.refresh();
 assert.equal(second.snapshot.list.availabilityRevision, 1);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, later.list.tag);
 db.close();
});

test('a corrupt competing snapshot cannot replace the in-memory snapshot', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', '{broken');
 await cache.refresh();
 assert.equal(cache.status, 'storage-error');
 assert.equal(cache.snapshot.files.list.tag, seed.list.tag);
 await cache.refresh();
 assert.equal(cache.status, 'updated');
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, later.list.tag);
 db.close();
});

test('vanished and older competing rows are repaired without regressing the cache', async () => {
 for (const replacement of [null, JSON.stringify(seed)]) {
  const db = new DatabaseSync(':memory:');
  const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
  await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(later));
  const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
  if (replacement === null) await database.runAsync('DELETE FROM catalog_snapshot WHERE id = 1');
  else await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', replacement);
  await cache.refresh();
  assert.equal(cache.status, replacement === null ? 'storage-error' : 'unchanged');
  assert.equal(cache.snapshot.list.availabilityRevision, 1);
  await cache.refresh();
  assert.equal(cache.status, 'unchanged');
  const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  assert.equal(JSON.parse(row!.body).list.tag, later.list.tag);
  db.close();
 }
});

test('concurrent candidates retain the highest availability in either write order', async () => {
 for (const highFirst of [false, true]) {
  const db = new DatabaseSync(':memory:');
  const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
  const low = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
  const high = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(latest)});
  await (highFirst ? high : low).refresh();
  await (highFirst ? low : high).refresh();
  assert.equal((highFirst ? low : high).snapshot.list.availabilityRevision, 2);
  const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag);
  db.close();
 }
});

test('another write during the single repair attempt reports an error and preserves the candidate', async () => {
 const db = new DatabaseSync(':memory:'); let intercept = false;
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => {
  if (intercept && sql.startsWith('UPDATE catalog_snapshot')) {intercept = false; db.prepare('UPDATE catalog_snapshot SET body = ? WHERE id = 1').run(JSON.stringify(seed));}
  return db.prepare(sql).run(...params);
 }, getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 const low = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 let first = true;
 const high = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {if (first) {first = false; return response(latest);} return new Response(null, {status: 304});}});
 await low.refresh(); intercept = true; await high.refresh();
 assert.equal(high.status, 'storage-error'); assert.equal(high.snapshot.list.availabilityRevision, 2);
 await high.refresh(); assert.equal(high.status, 'unchanged');
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag);
 db.close();
});

test('a newer bundled seed survives a same-revision concurrent older snapshot on 304', async () => {
 const newerSeed = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-03'} as CatalogInput);
 const older = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-02'} as CatalogInput);
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const cache = await createStoredCatalogCache({database, seed: newerSeed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(older));
 await cache.refresh();
 assert.equal(cache.status, 'unchanged'); assert.equal(cache.snapshot.files.list.tag, newerSeed.list.tag);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, newerSeed.list.tag);
 db.close();
});

test('SQLite stores one snapshot and repairs malformed JSON on a successful 304', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {
  execAsync: async sql => db.exec(sql),
  runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
  getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null,
 };
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', '{broken');
 const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 assert.equal(cache.status, 'storage-error');
 assert.ok(cache.lastError);
 await cache.refresh();
 assert.equal(cache.status, 'unchanged');
 const row = await database.getFirstAsync<{body:string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.deepEqual(JSON.parse(row!.body), seed);
 db.close();
});

test('disk read failure keeps the seed usable', async () => {
 const database: CatalogDatabase = {execAsync: async () => {throw new Error('disk');}, runAsync: async () => ({changes: 0}), getFirstAsync: async () => null};
 const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {throw new Error('offline');}});
 assert.equal(cache.snapshot.spots[0].id, spot.id);
 assert.equal(cache.status, 'storage-error');
 await cache.refresh(); assert.equal(cache.status, 'refresh-error'); assert.ok(cache.lastError);
});

test('local reconciliation exposes another reader\'s save before an offline refresh', async () => {
 const db = new DatabaseSync(':memory:'); let writes = 0;
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => {writes++; return db.prepare(sql).run(...params);}, getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 const writer = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {throw new TypeError('offline');}});
 await writer.refresh(); writes = 0;
 await reader.reconcile();
 assert.equal(reader.snapshot.list.availabilityRevision, 1);
 await reader.refresh();
 assert.equal(reader.snapshot.list.availabilityRevision, 1);
 assert.equal(reader.status, 'refresh-error'); assert.equal(writes, 0);
 db.close();
});

test('failed refresh independently discovers a competing save', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 const writer = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {throw new TypeError('offline');}});
 await writer.refresh(); await reader.refresh();
 assert.equal(reader.snapshot.list.availabilityRevision, 1); assert.equal(reader.status, 'refresh-error');
 db.close();
});

test('reconciliation proceeds during a stalled request and an old response cannot overwrite it', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 let release!: (response: Response) => void;
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: () => new Promise<Response>(resolve => {release = resolve;})});
 const writer = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(latest)});
 const pending = reader.refresh(); await writer.refresh(); await reader.reconcile();
 assert.equal(reader.snapshot.list.availabilityRevision, 2);
 release(response(later)); await pending;
 assert.equal(reader.snapshot.list.availabilityRevision, 2);
 assert.equal(reader.status, 'unchanged');
 assert.equal(reader.lastError, null);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag); db.close();
});

test('reconciliation leaves malformed and older competing rows untouched', async () => {
 for (const replacement of ['{broken', JSON.stringify(seed)]) {
  const db = new DatabaseSync(':memory:'); let writes = 0;
  const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => {writes++; return db.prepare(sql).run(...params);}, getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
  await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(later));
  const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
  await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', replacement); writes = 0;
  await reader.reconcile();
  assert.equal(reader.snapshot.list.availabilityRevision, 1); assert.equal(writes, 0);
  if (replacement === '{broken') {assert.equal(reader.status, 'storage-error'); assert.ok(reader.lastError);}
  const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  assert.equal(row!.body, replacement); db.close();
 }
});

test('a newer network availability survives an intermediate disk reconciliation', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 let release!: (response: Response) => void;
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: () => new Promise<Response>(resolve => {release = resolve;})});
 const writer = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 const pending = reader.refresh(); await writer.refresh(); await reader.reconcile();
 release(response(latest)); await pending;
 assert.equal(reader.snapshot.list.availabilityRevision, 2);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag); db.close();
});

test('reconciling an older row retains the repair for a later 304', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(later));
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(seed));
 await reader.reconcile(); await reader.refresh();
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, later.list.tag); db.close();
});

test('offline refresh retains a competing storage read failure', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const offline = new TypeError('offline');
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {throw offline;}});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', '{broken');
 await reader.refresh();
 assert.equal(reader.status, 'refresh-error'); assert.equal(reader.lastError, offline);
 assert.ok(reader.reconciliationError instanceof Error); assert.equal(reader.snapshot.files.list.tag, seed.list.tag);
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(later));
 await reader.reconcile(); assert.equal(reader.reconciliationError, null);
 db.close();
});

test('reconciliation adopts changed same-revision research including a rollback', async () => {
 const sameDay = createCatalogFiles({spots: [{...spot, name: `${spot.name} revised`}], availabilityRecords: {}, availabilityRevision: 1, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-02'} as CatalogInput);
 const rolledBack = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 1, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-01'} as CatalogInput);
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(later));
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 for (const replacement of [sameDay, rolledBack]) {
  await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(replacement));
  await reader.reconcile(); assert.equal(reader.snapshot.files.list.tag, replacement.list.tag);
 }
 db.close();
});

test('a same-revision race rechecks the adopted snapshot once', async () => {
 const intermediate = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-02'} as CatalogInput);
 const corrected = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-03'} as CatalogInput);
 for (const viaConflict of [false, true]) for (const serverStillIntermediate of [false, true]) {
  const db = new DatabaseSync(':memory:');
  const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
  await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
  let release!: (value: Response) => void; const headers: string[] = [];
  const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async (_url, init) => {
   headers.push(new Headers(init?.headers).get('If-None-Match')!);
   if (headers.length === 1) return new Promise<Response>(resolve => {release = resolve;});
   return serverStillIntermediate ? new Response(null, {status: 304}) : response(corrected);
  }});
  const pending = reader.refresh();
  await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(intermediate));
  if (!viaConflict) await reader.reconcile();
  release(response(corrected)); await pending;
  assert.deepEqual(headers, [`"${seed.list.tag}"`, `"${intermediate.list.tag}"`]);
  assert.equal(reader.snapshot.files.list.tag, (serverStillIntermediate ? intermediate : corrected).list.tag);
  const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  assert.equal(JSON.parse(row!.body).list.tag, reader.snapshot.files.list.tag); db.close();
 }
});

test('successful repair clears the reconciliation diagnostic', async () => {
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', '{broken');
 await reader.reconcile(); assert.ok(reader.reconciliationError);
 await reader.refresh(); assert.equal(reader.reconciliationError, null); db.close();
});

test('a same-revision recheck gets its own transfer deadline', async t => {
 t.mock.timers.enable({apis: ['setTimeout']});
 const intermediate = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-02'} as CatalogInput);
 const corrected = createCatalogFiles({spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-03'} as CatalogInput);
 const db = new DatabaseSync(':memory:');
 const database: CatalogDatabase = {execAsync: async sql => db.exec(sql), runAsync: async (sql, ...params) => db.prepare(sql).run(...params), getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null};
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 let calls = 0; let secondAborted = false; let releaseFirst!: (value: Response) => void;
 let reportSecond!: () => void;
 const secondStarted = new Promise<void>(resolve => {reportSecond = resolve;});
 const reader = await createStoredCatalogCache({database, seed, hash: sha256, timeoutMs: 300, fetch: async (_url, init) => {
  calls++;
  if (calls === 1) return new Promise<Response>(resolve => {releaseFirst = resolve;});
  reportSecond();
  return new Promise<Response>((_resolve, reject) => {
   init?.signal?.addEventListener('abort', () => {secondAborted = true; reject(new DOMException('aborted', 'AbortError'));}, {once: true});
  });
 }});
 let finished = false;
 const pending = reader.refresh().then(() => {finished = true;});
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(intermediate));
 await reader.reconcile();
 t.mock.timers.tick(150);
 releaseFirst(response(corrected));
 await secondStarted;
 t.mock.timers.tick(150);
 await Promise.resolve();
 assert.equal(finished, false);
 assert.equal(secondAborted, false);
 t.mock.timers.tick(149);
 await Promise.resolve();
 assert.equal(finished, false);
 assert.equal(secondAborted, false);
 t.mock.timers.tick(1);
 await pending;
 assert.equal(calls, 2);
 assert.equal(secondAborted, true);
 assert.equal(reader.status, 'refresh-error');
 assert.match(String(reader.lastError), /timed out/);
 assert.equal(reader.unreachable, true);
 assert.equal(reader.snapshot.files.list.tag, intermediate.list.tag);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, intermediate.list.tag);
 db.close();
});

test('metadata sequence skips reading body when unchanged and triggers detect out-of-band mutations', async () => {
 const db = new DatabaseSync(':memory:');
 let bodyReads = 0;
 const database: CatalogDatabase = {
  execAsync: async sql => db.exec(sql),
  runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
  getFirstAsync: async <T>(sql: string) => {
   if (sql.includes('SELECT body') || sql.includes('AS body')) bodyReads++;
   return (db.prepare(sql).get() as T | undefined) ?? null;
  },
 };
 await database.execAsync('CREATE TABLE catalog_snapshot (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
 await database.runAsync('INSERT INTO catalog_snapshot VALUES (1, ?)', JSON.stringify(seed));
 const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => new Response(null, {status: 304})});
 assert.equal(bodyReads, 1);
 bodyReads = 0;
 await cache.reconcile();
 await cache.refresh();
 assert.equal(bodyReads, 0);
 assert.equal(cache.status, 'unchanged');

 const seq = () => (db.prepare('SELECT seq FROM catalog_snapshot_meta WHERE id = 1').get() as {seq: number} | undefined)?.seq ?? null;
 const initialSeq = seq();
 assert.equal(initialSeq, 1);

 // Out-of-band UPDATE bumps seq and is adopted by reconcile.
 await database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1', JSON.stringify(later));
 assert.equal(seq(), 2);
 await cache.reconcile();
 assert.equal(cache.snapshot.list.availabilityRevision, 1);
 assert.equal(bodyReads, 1);

 // Out-of-band DELETE bumps seq and is detected on reconcile.
 bodyReads = 0;
 await database.runAsync('DELETE FROM catalog_snapshot WHERE id = 1');
 assert.equal(seq(), 3);
 await cache.reconcile();
 assert.equal(cache.status, 'storage-error');
 assert.equal(bodyReads, 1);

 // Out-of-band INSERT bumps seq and is adopted on reconcile.
 bodyReads = 0;
 await database.runAsync('INSERT INTO catalog_snapshot (id, body) VALUES (1, ?)', JSON.stringify(latest));
 assert.equal(seq(), 4);
 await cache.reconcile();
 assert.equal(cache.snapshot.list.availabilityRevision, 2);
 assert.equal(bodyReads, 1);

 // Subsequent unchanged checks skip body reads again.
 bodyReads = 0;
 await cache.reconcile();
 await cache.refresh();
 assert.equal(bodyReads, 0);
 db.close();
});

test('a competing UPDATE immediately after initial INSERT is detected on reconcile instead of masked', async () => {
 const db = new DatabaseSync(':memory:');
 let interceptInsert = true;
 const database: CatalogDatabase = {
  execAsync: async sql => db.exec(sql),
  runAsync: async (sql, ...params) => {
   const res = db.prepare(sql).run(...params);
   if (interceptInsert && sql.startsWith('INSERT INTO catalog_snapshot')) {
    interceptInsert = false;
    db.prepare('UPDATE catalog_snapshot SET body = ? WHERE id = 1').run(JSON.stringify(latest));
   }
   return res;
  },
  getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() as T | undefined) ?? null,
 };
 const first = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => response(later)});
 await first.refresh();
 assert.equal(first.snapshot.list.availabilityRevision, 1);
 assert.equal(interceptInsert, false);
 // Because first recorded seq=1 deterministically instead of re-reading seq=2, reconcile must detect the newer snapshot.
 await first.reconcile();
 assert.equal(first.snapshot.list.availabilityRevision, 2);
 const row = await database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
 assert.equal(JSON.parse(row!.body).list.tag, latest.list.tag);
 db.close();
});
