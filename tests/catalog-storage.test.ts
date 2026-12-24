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
 const database: CatalogDatabase = {execAsync: async () => {throw new Error('disk');}, runAsync: async () => {}, getFirstAsync: async () => null};
 const cache = await createStoredCatalogCache({database, seed, hash: sha256, fetch: async () => {throw new Error('offline');}});
 assert.equal(cache.snapshot.spots[0].id, spot.id);
 assert.equal(cache.status, 'storage-error');
 await cache.refresh(); assert.equal(cache.status, 'refresh-error'); assert.ok(cache.lastError);
});
