import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {developmentSeed, liveSeed} from '../scripts/build-mobile-seed.ts';
import {reconstructCatalog} from '../lib/catalog.ts';
import {sha256} from '../lib/catalog-files.ts';
import {publicSpot} from '../lib/public-research.ts';
import type {Spot} from '../lib/model.ts';

test('development seed reconstructs every public spot', async () => {
 const files = await developmentSeed();
 const source = JSON.parse(await readFile(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
 const restored = await reconstructCatalog(JSON.parse(files.list.body), files.shards.map(part => part.body), sha256);
 assert.deepEqual(restored.spots, source.map(publicSpot));
});

test('live seed verifies every body and rejects damaged shards', async () => {
 const files = await developmentSeed(); let requests = 0;
 const fetcher: typeof fetch = async input => {
  requests++;
  const path = String(input).split('/').at(-1)!;
  const file = path === 'list' ? files.list : files.shards[Number(path)];
  return new Response(path === '0' ? file.body + ' ' : file.body, {headers: {etag: `"${file.tag}"`}});
 };
 await assert.rejects(liveSeed(fetcher), /hash mismatch/);
 assert.equal(requests, 2);
});

test('live seed accepts a consistent snapshot sequentially', async () => {
 const files = await developmentSeed(); let active = 0;
 const fetcher: typeof fetch = async input => {
  assert.equal(active++, 0);
  const path = String(input).split('/').at(-1)!;
  const file = path === 'list' ? files.list : files.shards[Number(path)];
  active--;
  return new Response(file.body, {headers: {etag: `"${file.tag}"`}});
 };
 assert.deepEqual(await liveSeed(fetcher), files);
});
