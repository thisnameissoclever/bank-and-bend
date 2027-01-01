import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WEIGHTS} from '../lib/model.ts';
import assert from 'node:assert/strict';
import {createCatalogFiles, sha256} from '../lib/catalog-files.ts';
import {catalogShard} from '../lib/catalog.ts';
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

test('chooses newer bundled data and handles 304 with a quoted conditional tag', async () => {
 let header = '';
 const cache = await createCatalogCache({seed: changed, saved: seed, hash: sha256, save: async () => {}, fetch: async (_url, init) => { header = (init?.headers as Record<string,string>)['If-None-Match']; return new Response(null, {status: 304}); }});
 assert.equal(cache.snapshot.list.checkedAt, '2026-01-02');
 await cache.refresh();
 assert.equal(header, `"${changed.list.tag}"`);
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

test('rejects wrong tags without saving', async () => {
 let saves = 0;
 const cache = await createCatalogCache({seed, hash: sha256, save: async () => { saves++; }, fetch: async () => reply(changed.list.body, seed.list.tag)});
 await cache.refresh(); assert.equal(cache.snapshot.list.checkedAt, input.checkedAt); assert.equal(saves, 0);
});

test('uses a validated closure after a save failure and repairs storage on 304', async () => {
 const closure = {active:false, reason:'Closed', checkedAt:'2026-01-02', sourceUrls:[], revision:1};
 const remote = createCatalogFiles({...input, availabilityRecords:{[spot.id]:closure}, availabilityRevision:1});
 let saves = 0, requests = 0, durable = seed;
 const cache = await createCatalogCache({seed, saved:seed, hash:sha256, save:async files => {
  if (++saves === 1) throw new Error('disk'); durable = files;
 }, fetch:async () => ++requests === 1 ? reply(remote.list.body,remote.list.tag) : new Response(null,{status:304})});
 await cache.refresh();
 assert.equal(cache.status,'storage-error'); assert.ok(cache.lastError);
 assert.equal(cache.snapshot.effectiveSpots[0].availability?.active,false);
 assert.equal(durable.list.tag,seed.list.tag);
 await cache.refresh();
 assert.equal(cache.status,'unchanged'); assert.equal(durable.list.tag,remote.list.tag); assert.equal(saves,2);
});

test('uses verified data when opening storage failed', async () => {
 const cache = await createCatalogCache({seed, hash:sha256, initialStorageError:new Error('open'), repair:true,
  save:async () => {throw new Error('disk');}, fetch:async () => reply(changed.list.body,changed.list.tag)});
 await cache.refresh(); assert.equal(cache.status,'storage-error'); assert.equal(cache.snapshot.list.checkedAt,'2026-01-02');
});

test('times out stalled response bodies and shares concurrent refreshes', async () => {
 let calls = 0;
 const cache = await createCatalogCache({seed, hash: sha256, timeoutMs: 20, save: async () => {}, fetch: async () => { calls++; return {status: 200, headers: new Headers({etag: `"${changed.list.tag}"`}), text: () => new Promise<string>(() => {})} as Response; }});
 const first = cache.refresh(); const second = cache.refresh();
 assert.equal(first, second);
 await first; assert.equal(calls, 1); assert.equal(cache.snapshot.list.checkedAt, input.checkedAt);
});

test('rejects correctly tagged malformed list data', async () => {
 for (const mutate of [
  (list: any) => {list.version = 2;}, (list: any) => {list.spots = [];},
  (list: any) => {list.weights.seclusion = 'bad';}, (list: any) => {delete list.spots[0].name;},
  (list: any) => {list.spots[0].walk.description = null;},
  (list: any) => {list.spots[0].currentStatus.summary = 1;},
  (list: any) => {list.spots[0].visualVerification.sourceIds = [null];},
  (list: any) => {list.spots[0].parking = {lat: 1};},
  (list: any) => {list.spots[0].scheduledClosures = [null];},
  (list: any) => {list.spots[0].scheduledClosures = [{from:'2026-02-30',through:'2026-03-01',checkedAt:'2026-01-01',reason:'closed',sourceIds:[] }];},
  (list: any) => {list.spots[0].scheduledClosures = [{from:'2026-03-02',through:'2026-03-01',checkedAt:'2026-01-01',reason:'closed',sourceIds:[] }];},
  (list: any) => {list.spots[0].recurringClosures = [{startMonthDay:'02-30',throughMonthDay:'03-01',checkedAt:'2026-01-01',reason:'closed'}];},
  (list: any) => {list.spots[0].recurringClosures = [{startMonthDay:'10-01',throughMonthDay:'04-15',daysOfWeek:[7],checkedAt:'2026-01-01',reason:'closed'}];},
  (list: any) => {list.availabilityRecords[spot.id] = {active:false,reason:'closed',checkedAt:'2026-01-01',reactivateAt:'not-a-date',sourceUrls:[]};},
  (list: any) => {list.availabilityRecords[spot.id] = {active:false,reason:'closed',checkedAt:'2026-01-01',closureSchedules:[{startMonthDay:'13-01',throughMonthDay:'02-01',checkedAt:'2026-01-01',reason:'closed'}],sourceUrls:[]};},
  (list: any) => {list.spots[0].description = 'Injected';},
  (list: any) => {list.spots[0].accessAudit = {status:'supported'};},
  (list: any) => {list.spots[0].stocking = {events: [null]};},
  (list: any) => {list.availabilityRecords[spot.id] = {active: false};},
 ]) {
  const list = JSON.parse(seed.list.body); mutate(list); const body = JSON.stringify(list); const tag = sha256(body);
  let saves = 0;
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {saves++;}, fetch: async () => reply(body, tag)});
  await cache.refresh(); assert.equal(cache.status, 'refresh-error'); assert.equal(cache.snapshot.files.list.tag, seed.list.tag); assert.equal(saves, 0); assert.ok(cache.lastError);
 }
});

test('retains the saved snapshot when a correctly tagged detail is malformed', async () => {
 for (const mutate of [(entry:any) => {for (const key of Object.keys(entry)) if (key !== 'id') delete entry[key];}, (entry:any) => {entry.sources = [null];}, (entry:any) => {entry.privacyReview = {limitations: 'bad'};}]) {
  const index = catalogShard(spot.id), part = JSON.parse(seed.shards[index].body);
  mutate(part.entries[0]);
  const partBody = JSON.stringify(part), partTag = sha256(partBody);
  const list = JSON.parse(seed.list.body); list.detailTags[index] = partTag; list.checkedAt = '2026-01-02';
  const listBody = JSON.stringify(list), listTag = sha256(listBody);
  let saves = 0;
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {saves++;}, fetch: async url => String(url).endsWith('/list') ? reply(listBody,listTag) : reply(partBody,partTag)});
  await cache.refresh();
  assert.equal(cache.status,'refresh-error'); assert.equal(cache.snapshot.files.list.tag,seed.list.tag); assert.equal(saves,0);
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

test('selects complete snapshot by availability, research date, then weights', async () => {
 const cases = [
  [{availabilityRevision: 2, checkedAt: '2026-01-01', weightsRevision: 0}, {availabilityRevision: 1, checkedAt: '2026-01-02', weightsRevision: 5}, true],
  [{availabilityRevision: 1, checkedAt: '2026-01-01', weightsRevision: 9}, {availabilityRevision: 2, checkedAt: '2026-01-02', weightsRevision: 0}, false],
  [{availabilityRevision: 1, checkedAt: '2026-01-02', weightsRevision: 0}, {availabilityRevision: 1, checkedAt: '2026-01-01', weightsRevision: 9}, true],
  [{availabilityRevision: 1, checkedAt: '2026-01-01', weightsRevision: 2}, {availabilityRevision: 1, checkedAt: '2026-01-01', weightsRevision: 1}, true],
 ] as const;
 for (const [bundleFields, savedFields, bundleWins] of cases) {
  const bundle = createCatalogFiles({...input, ...bundleFields});
  const saved = createCatalogFiles({...input, ...savedFields});
  let conditional = '';
  const cache = await createCatalogCache({seed: bundle, saved, hash: sha256, save: async () => {}, fetch: async (_url, init) => {conditional = (init?.headers as Record<string,string>)['If-None-Match']; return new Response(null, {status: 304});}});
  const expected = bundleWins ? bundle : saved;
  assert.equal(cache.snapshot.files.list.tag, expected.list.tag);
  await cache.refresh(); assert.equal(conditional, `"${expected.list.tag}"`);
 }
});

test('valid saved catalog survives a corrupt newer seed', async () => {
 const corrupt = {...changed, shards: []};
 const cache = await createCatalogCache({seed: corrupt, saved: seed, hash: sha256, fetch: neverFetch, save: async () => {}});
 assert.equal(cache.snapshot.files.list.tag, seed.list.tag);
});

test('refresh blocks availability regression while allowing a static rollback', async () => {
 const current = createCatalogFiles({...input, availabilityRevision: 3, checkedAt: '2026-03-01'});
 for (const [revision, accepted] of [[2, false], [3, true], [4, true]] as const) {
  const remote = createCatalogFiles({...input, availabilityRevision: revision, checkedAt: '2026-01-01'});
  const cache = await createCatalogCache({seed: current, hash: sha256, fetch: async () => reply(remote.list.body, remote.list.tag), save: async () => {}});
  await cache.refresh();
  assert.equal(cache.snapshot.files.list.tag, accepted ? remote.list.tag : current.list.tag);
  assert.equal(cache.status, accepted ? 'updated' : 'refresh-error');
 }
});


test('refresh accepts strong and weak tags for list and changed detail', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new weak detail'}]});
 for (const [listWeak, detailWeak] of [[false, false], [true, true], [true, false], [false, true]]) {
  let saves = 0, detailRequests = 0;
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {saves++;}, fetch: async url => {
   const path = String(url).split('/').at(-1)!;
   const isList = path === 'list';
   const file = isList ? updated.list : updated.shards[Number(path)];
   if (!isList) detailRequests++;
   return new Response(file.body, {headers: {etag: `${(isList ? listWeak : detailWeak) ? 'W/' : ''}"${file.tag}"`}});
  }});
  await cache.refresh();
  assert.equal(cache.status, 'updated');
  assert.equal(cache.snapshot.spots[0].description, 'new weak detail');
  assert.equal(detailRequests, 1); assert.equal(saves, 1);
 }
});

test('refresh rejects malformed, mismatched, and tampered weak tags without saving', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new weak detail'}]});
 const malformed = [null, '', 'w/"' + 'a'.repeat(64) + '"', 'W/"' + 'A'.repeat(64) + '"', 'W/"' + 'a'.repeat(63) + '"', 'W/"' + 'a'.repeat(64) + '", "' + 'b'.repeat(64) + '"'];
 for (const target of ['list', 'detail'] as const) {
  for (const invalid of [...malformed, 'mismatch', 'tamper', 'other-body']) {
   if (target === 'list' && invalid === 'other-body') continue;
   let saves = 0;
   const cache = await createCatalogCache({seed, hash: sha256, save: async () => {saves++;}, fetch: async url => {
    const path = String(url).split('/').at(-1)!;
    const isTarget = (path === 'list') === (target === 'list');
    const file = path === 'list' ? updated.list : updated.shards[Number(path)];
    let value: string | null = `W/"${file.tag}"`;
    let body = file.body;
    if (isTarget) {
     if (invalid === 'mismatch') value = `W/"${'0'.repeat(64)}"`;
     else if (invalid === 'tamper') body += ' ';
     else if (invalid === 'other-body') { body += ' '; value = `W/"${sha256(body)}"`; }
     else value = invalid;
    }
    return new Response(body, {headers: value === null ? {} : {etag: value}});
   }});
   await cache.refresh();
   assert.equal(cache.status, 'refresh-error', `${target}: ${invalid}`);
   assert.equal(cache.snapshot.files.list.tag, seed.list.tag); assert.equal(saves, 0);
  }
 }
});

// `unreachable` is what puts the Offline label on screen, so it has to mean "could not talk to the server" and nothing else.
// Expo's fetch rejects with a plain Error subclass, which is why these stubs do not throw TypeError.
test('marks a rejected list request unreachable and keeps the thrown error', async () => {
 const failure = new Error('fetch failed: test');
 const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async () => {throw failure;}});
 await cache.refresh();
 assert.equal(cache.status, 'refresh-error'); assert.equal(cache.unreachable, true); assert.equal(cache.lastError, failure);
});

test('marks a rejected part request unreachable', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new'}]});
 const failure = new Error('fetch failed: test');
 const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async url => {
  if (String(url).endsWith('/list')) return reply(updated.list.body, updated.list.tag);
  throw failure;
 }});
 await cache.refresh();
 assert.equal(cache.status, 'refresh-error'); assert.equal(cache.unreachable, true); assert.equal(cache.lastError, failure);
});

test('marks a rejected list or part body read unreachable', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new'}]});
 for (const target of ['list', 'part']) {
  const failure = new Error('fetch failed: test');
  const broken = (tag: string) => ({status: 200, headers: new Headers({etag: `"${tag}"`}), text: async (): Promise<string> => {throw failure;}}) as Response;
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async url => {
   const path = String(url).split('/').at(-1)!;
   if (path === 'list') return target === 'list' ? broken(updated.list.tag) : reply(updated.list.body, updated.list.tag);
   return broken(updated.shards[Number(path)].tag);
  }});
  await cache.refresh();
  assert.equal(cache.status, 'refresh-error', target); assert.equal(cache.unreachable, true, target); assert.equal(cache.lastError, failure, target);
 }
});

test('marks a timed out request unreachable', async () => {
 const cache = await createCatalogCache({seed, hash: sha256, timeoutMs: 20, save: async () => {}, fetch: async () => new Promise<Response>(() => {})});
 await cache.refresh();
 assert.equal(cache.status, 'refresh-error'); assert.equal(cache.unreachable, true); assert.match(String(cache.lastError), /Catalog refresh timed out/);
});

test('does not mark a slow storage wait unreachable after a successful response', async () => {
 let release!: () => void;
 const blocked = new Promise<void>(resolve => {release = resolve;});
 let checks = 0;
 const cache = await createCatalogCache({seed, hash: sha256, timeoutMs: 20, save: async () => {}, checkStorage: async () => {if (++checks === 1) await blocked;}, fetch: async () => new Response(null, {status: 304})});
 const reconciling = cache.reconcile();
 const refreshing = cache.refresh();
 setTimeout(release, 60);
 await Promise.all([reconciling, refreshing]);
 assert.equal(cache.status, 'unchanged'); assert.equal(cache.unreachable, false); assert.equal(cache.lastError, null);
});

test('allows slow local hashing after a completed transfer', async () => {
 let saves = 0;
 const cache = await createCatalogCache({seed, timeoutMs: 20, hash: async body => {
  if (body === changed.list.body) await new Promise(resolve => setTimeout(resolve, 60));
  return sha256(body);
 }, save: async () => {saves++;}, fetch: async () => reply(changed.list.body, changed.list.tag)});
 await cache.refresh();
 assert.equal(cache.status, 'updated'); assert.equal(cache.unreachable, false);
 assert.equal(cache.snapshot.files.list.tag, changed.list.tag); assert.equal(saves, 1);
});

test('gives each list and part transfer its own deadline', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new'}]});
 let calls = 0;
 const cache = await createCatalogCache({seed, timeoutMs: 150, hash: sha256, save: async () => {}, fetch: async url => {
  calls++;
  await new Promise(resolve => setTimeout(resolve, 90));
  const path = String(url).split('/').at(-1)!;
  const file = path === 'list' ? updated.list : updated.shards[Number(path)];
  return reply(file.body, file.tag);
 }});
 await cache.refresh();
 assert.equal(calls, 2); assert.equal(cache.status, 'updated'); assert.equal(cache.unreachable, false);
 assert.equal(cache.snapshot.files.list.tag, updated.list.tag);
});

test('ignores a response arriving after a transfer times out', async () => {
 let release!: (response: Response) => void;
 let bodyReads = 0, saves = 0;
 const pending = new Promise<Response>(resolve => {release = resolve;});
 const cache = await createCatalogCache({seed, timeoutMs: 20, hash: sha256, save: async () => {saves++;}, fetch: async () => pending});
 await cache.refresh();
 assert.equal(cache.status, 'refresh-error'); assert.equal(cache.unreachable, true);
 release({status: 200, headers: new Headers({etag: `"${changed.list.tag}"`}), text: async () => {bodyReads++; return changed.list.body;}} as Response);
 await new Promise(resolve => setTimeout(resolve, 10));
 assert.equal(bodyReads, 0); assert.equal(saves, 0); assert.equal(cache.snapshot.files.list.tag, seed.list.tag);
});

test('cancels sibling transfers on timeout and ignores their late responses', async () => {
 const other = (JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as CatalogInput['spots']).find(item => catalogShard(item.id) !== catalogShard(spot.id))!;
 const two = createCatalogFiles({...input, spots: [spot, other]});
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'first'}, {...other, description: 'second'}]});
 let release!: (response: Response) => void;
 let requests = 0, bodyReads = 0, saves = 0, aborted = false;
 const pending = new Promise<Response>(resolve => {release = resolve;});
 const cache = await createCatalogCache({seed: two, timeoutMs: 30, concurrency: 2, hash: sha256, save: async () => {saves++;}, fetch: async (url, init) => {
  const path = String(url).split('/').at(-1)!;
  if (path === 'list') return reply(updated.list.body, updated.list.tag);
  requests++;
  if (requests === 1) {
   init?.signal?.addEventListener('abort', () => {aborted = true;});
   return pending;
  }
  return new Promise<Response>(() => {});
 }});
 await cache.refresh();
 assert.equal(cache.status, 'refresh-error'); assert.equal(cache.unreachable, true); assert.equal(requests, 2); assert.equal(aborted, true);
 release({status: 200, headers: new Headers(), text: async () => {bodyReads++; return '';}} as Response);
 await new Promise(resolve => setTimeout(resolve, 10));
 assert.equal(requests, 2); assert.equal(bodyReads, 0); assert.equal(saves, 0); assert.equal(cache.snapshot.files.list.tag, two.list.tag);
});

test('does not mark a server or validation failure unreachable', async () => {
 const updated = createCatalogFiles({...input, spots: [{...spot, description: 'new'}]});
 const older = createCatalogFiles({...input, availabilityRevision: -1});
 const cases: [string, typeof fetch][] = [
  ['list status 500', async () => new Response(null, {status: 500})],
  ['list tag mismatch', async () => reply(changed.list.body, seed.list.tag)],
  ['part status 500', async url => String(url).endsWith('/list') ? reply(updated.list.body, updated.list.tag) : new Response(null, {status: 500})],
  ['regressed availability', async () => reply(older.list.body, older.list.tag)],
 ];
 for (const [name, fetcher] of cases) {
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: fetcher});
  await cache.refresh();
  assert.equal(cache.status, 'refresh-error', name); assert.equal(cache.unreachable, false, name);
 }
});

test('clears unreachable after a later successful refresh', async () => {
 let requests = 0;
 const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async () => {
  if (++requests === 1) throw new Error('fetch failed: test');
  return new Response(null, {status: 304});
 }});
 await cache.refresh(); assert.equal(cache.unreachable, true);
 await cache.refresh(); assert.equal(cache.status, 'unchanged'); assert.equal(cache.unreachable, false);
});

test('accepts floating weekday anchors in catalog and strips internalNote from list and shards', () => {
 const withAnchor = createCatalogFiles({
  ...input,
  spots: [{
   ...spot,
   recurringClosures: [{
    startAnchor: {month: 4, weekday: 6, occurrence: 4, offsetDays: -1},
    throughAnchor: {month: 5, weekday: 1, occurrence: 'last', offsetDays: -3},
    reason: 'Closed until Memorial Day weekend.',
    checkedAt: '2026-12-29',
    internalNote: 'SECRET_SPOT_RECURRING_NOTE',
    sourceUrls: ['https://example.gov/park'],
   }],
  }],
  availabilityRecords: {
   [spot.id]: {
    active: false,
    reason: 'Closed for dock work.',
    checkedAt: '2026-12-29',
    reactivateAt: '2027-04-16T08:00-07:00',
    internalNote: 'SECRET_AVAILABILITY_NOTE',
    closureSchedules: [{
     startMonthDay: '11-01',
     throughMonthDay: '03-31',
     reason: 'Winter closure.',
     checkedAt: '2026-12-29',
     internalNote: 'SECRET_SCHEDULE_NOTE',
     sourceUrls: ['https://example.gov/winter'],
    }],
    sourceUrls: ['https://example.gov/dock'],
    revision: 1,
   },
  },
  availabilityRevision: 1,
 });
 assert.equal(withAnchor.list.body.includes('SECRET_'), false);
 for (const shard of withAnchor.shards) {
  assert.equal(shard.body.includes('SECRET_'), false);
 }
 const list = JSON.parse(withAnchor.list.body);
 assert.deepEqual(list.spots[0].recurringClosures[0].startAnchor, {month: 4, weekday: 6, occurrence: 4, offsetDays: -1});
 assert.equal('internalNote' in list.availabilityRecords[spot.id], false);
 assert.equal('internalNote' in list.availabilityRecords[spot.id].closureSchedules[0], false);
});

test('rejects invalid floating weekday anchors in catalog validation', async () => {
 for (const closure of [
  {startMonthDay: '04-01', startAnchor: {month: 4, weekday: 6, occurrence: 4}, throughMonthDay: '05-01', checkedAt: '2026-12-29', reason: 'bad'},
  {startAnchor: {month: 13, weekday: 6, occurrence: 4}, throughMonthDay: '05-01', checkedAt: '2026-12-29', reason: 'bad'},
  {startAnchor: {month: 4, weekday: 6, occurrence: 4, offsetDays: 8}, throughMonthDay: '05-01', checkedAt: '2026-12-29', reason: 'bad'},
  {startAnchor: {month: 4, weekday: 6, occurrence: 4}, throughMonthDay: '05-01', wrapsYear: 'yes', checkedAt: '2026-12-29', reason: 'bad'},
 ]) {
  const list = JSON.parse(seed.list.body);
  list.spots[0].recurringClosures = [closure];
  const body = JSON.stringify(list);
  const tag = sha256(body);
  const cache = await createCatalogCache({seed, hash: sha256, save: async () => {}, fetch: async () => reply(body, tag)});
  await cache.refresh();
  assert.equal(cache.status, 'refresh-error', JSON.stringify(closure));
 }
});
