import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WEIGHTS} from '../lib/model.ts';
import assert from 'node:assert/strict';
import {createCatalogFiles, sha256} from '../lib/catalog-files.ts';
import type {CatalogInput} from '../lib/catalog.ts';
import {createCatalogCache} from '../mobile/src/catalog-cache.ts';

const spot = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8'))[0] as CatalogInput['spots'][number];
const input = {spots: [spot], availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: '2026-01-01'} as CatalogInput;
const seed = createCatalogFiles(input);
const changed = createCatalogFiles({...input, checkedAt: '2026-01-02'});
const reply = (body: string, tag: string) => new Response(body, {status: 200, headers: {etag: `"${tag}"`}});
const neverFetch: typeof fetch = async () => { throw new Error('offline'); };

test('starts offline and rejects corrupt or incomplete saved files', async () => {
 for (const saved of [{...seed, list: {...seed.list, body: 'bad'}}, {...seed, shards: []}]) {
  const cache = await createCatalogCache({seed, saved, hash: sha256, fetch: neverFetch, save: async () => {}});
  assert.equal(cache.snapshot.list.checkedAt, input.checkedAt);
  assert.equal((await cache.refresh()).list.checkedAt, input.checkedAt);
 }
});

test('accepts stale saved data and handles 304 with a quoted conditional tag', async () => {
 let header = '';
 const cache = await createCatalogCache({seed: changed, saved: seed, hash: sha256, save: async () => { throw new Error('unexpected save'); }, fetch: async (_url, init) => { header = (init?.headers as Record<string,string>)['If-None-Match']; return new Response(null, {status: 304}); }});
 assert.equal(cache.snapshot.list.checkedAt, input.checkedAt);
 await cache.refresh();
 assert.equal(header, `"${seed.list.tag}"`);
});

test('updates changed list and only changed shard, saving once', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new'}]});
 const paths: string[] = []; let saves = 0;
 const cache = await createCatalogCache({seed, hash: sha256, save: async () => { saves++; }, fetch: async url => {
  const path = String(url).split('/').at(-1)!; paths.push(path);
  return path === 'list' ? reply(updated.list.body, updated.list.tag) : reply(updated.shards[Number(path)].body, updated.shards[Number(path)].tag);
 }});
 await cache.refresh();
 assert.equal(cache.snapshot.spots[0].description, 'new');
 assert.equal(paths.length, 2); assert.equal(saves, 1);
});

test('rejects wrong tags and preserves data on save failure', async () => {
 for (const failSave of [false, true]) {
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => { throw new Error('disk'); }, fetch: async () => reply(changed.list.body, failSave ? changed.list.tag : seed.list.tag)});
  await cache.refresh(); assert.equal(cache.snapshot.list.checkedAt, input.checkedAt);
 }
});

test('times out stalled response bodies and shares concurrent refreshes', async () => {
 let calls = 0;
 const cache = await createCatalogCache({seed, hash: sha256, timeoutMs: 20, save: async () => {}, fetch: async () => { calls++; return {status: 200, headers: new Headers({etag: `"${changed.list.tag}"`}), text: () => new Promise<string>(() => {})} as Response; }});
 const first = cache.refresh(); const second = cache.refresh();
 assert.equal(first, second);
 await first; assert.equal(calls, 1); assert.equal(cache.snapshot.list.checkedAt, input.checkedAt);
});

test('rejects correctly tagged malformed list data', async () => {
 for (const mutate of [(list: any) => {list.version = 2;}, (list: any) => {list.spots = [];}, (list: any) => {list.weights.seclusion = 'bad';}, (list: any) => {delete list.spots[0].name;}]) {
  const list = JSON.parse(seed.list.body); mutate(list); const body = JSON.stringify(list); const tag = sha256(body);
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async () => reply(body, tag)});
  await cache.refresh(); assert.equal(cache.status, 'refresh-error'); assert.equal(cache.snapshot.files.list.tag, seed.list.tag); assert.ok(cache.lastError);
 }
});

test('does not start additional shard requests after timeout', async () => {
 const changedFiles = createCatalogFiles({...input, spots: [{...spot, description: 'changed'}]});
 let shardCalls = 0;
 const cache = await createCatalogCache({seed, hash: sha256, concurrency: 1, timeoutMs: 20, save: async () => {}, fetch: async url => {
  if (String(url).endsWith('/list')) return reply(changedFiles.list.body, changedFiles.list.tag);
  shardCalls++; return new Promise<Response>(() => {});
 }});
 await cache.refresh(); assert.equal(cache.status, 'refresh-error'); assert.equal(shardCalls, 1);
});
