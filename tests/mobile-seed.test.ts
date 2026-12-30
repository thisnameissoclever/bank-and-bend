import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {developmentSeed, liveSeed} from '../scripts/build-mobile-seed.ts';
import {reconstructCatalog} from '../lib/catalog.ts';
import {sha256} from '../lib/catalog-files.ts';
import {publicSpot,publicVisitorSpot} from '../lib/public-research.ts';
import type {Spot} from '../lib/model.ts';

test('development seed reconstructs every public spot', async () => {
 const files = await developmentSeed();
 const source = JSON.parse(await readFile(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
 const restored = await reconstructCatalog(JSON.parse(files.list.body), files.shards.map(part => part.body), sha256);
 assert.deepEqual(restored.spots, source.map(spot => publicVisitorSpot(publicSpot(spot))));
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


test('live seed accepts strong, weak, and mixed tags', async () => {
 const files = await developmentSeed();
 for (const [listWeak, detailWeak] of [[false, false], [true, true], [true, false], [false, true]]) {
  const fetcher: typeof fetch = async input => {
   const path = String(input).split('/').at(-1)!;
   const isList = path === 'list';
   const file = isList ? files.list : files.shards[Number(path)];
   return new Response(file.body, {headers: {etag: `${(isList ? listWeak : detailWeak) ? 'W/' : ''}"${file.tag}"`}});
  };
  assert.deepEqual(await liveSeed(fetcher), files);
 }
});

test('live seed rejects malformed, mismatched, and tampered weak tags', async () => {
 const files = await developmentSeed();
 const malformed = [null, '', 'w/"' + 'a'.repeat(64) + '"', 'W/"' + 'A'.repeat(64) + '"', 'W/"' + 'a'.repeat(63) + '"', 'W/"' + 'a'.repeat(64) + '", "' + 'b'.repeat(64) + '"'];
 for (const target of ['list', '0'] as const) {
  for (const invalid of [...malformed, 'mismatch', 'tamper', 'other-body']) {
   const fetcher: typeof fetch = async input => {
    const path = String(input).split('/').at(-1)!;
    const file = path === 'list' ? files.list : files.shards[Number(path)];
    let value: string | null = `W/"${file.tag}"`;
    let body = file.body;
    if (path === target) {
     if (invalid === 'mismatch') value = `W/"${'0'.repeat(64)}"`;
     else if (invalid === 'tamper') body += ' ';
     else if (invalid === 'other-body') { body += ' '; value = `W/"${sha256(body)}"`; }
     else value = invalid;
    }
    return new Response(body, {headers: value === null ? {} : {etag: value}});
   };
   if (target === 'list' && invalid === 'other-body') continue;
   await assert.rejects(liveSeed(fetcher), /Invalid catalog tag|hash mismatch|shard tag mismatch/, `${target}: ${invalid}`);
  }
 }
});

test('cloud builds generate a verified live seed and enable store updates only in production', async () => {
 const mobilePackage = JSON.parse(await readFile(new URL('../mobile/package.json', import.meta.url), 'utf8'));
 const eas = JSON.parse(await readFile(new URL('../mobile/eas.json', import.meta.url), 'utf8'));
 assert.equal(mobilePackage.scripts['eas-build-post-install'], 'node --experimental-strip-types ../scripts/build-mobile-seed.ts --live');
 assert.equal(eas.build.production.env.EXPO_PUBLIC_STORE_BUILD, 'true');
 for (const name of ['development', 'preview']) {
  assert.notEqual(eas.build[name].env?.EXPO_PUBLIC_STORE_BUILD, 'true', name);
  assert.equal(eas.build[name].extends, undefined, name);
 }
});
