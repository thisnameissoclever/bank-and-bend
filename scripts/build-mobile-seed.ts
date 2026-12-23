import {readFile, mkdir, writeFile, rename, unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createCatalogFiles, sha256} from '../lib/catalog-files.ts';
import {CATALOG_SHARDS, reconstructCatalog} from '../lib/catalog.ts';
import type {CatalogFile, CatalogFiles, CatalogList} from '../lib/catalog.ts';
import type {Spot} from '../lib/model.ts';
import {WEIGHTS} from '../lib/model.ts';
import {CORPUS_DATE} from '../lib/corpus-date.ts';
import {publicSpot} from '../lib/public-research.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const url = 'https://bankandbend.com/api/catalog/v1';
export async function developmentSeed(): Promise<CatalogFiles> {
 const spots = JSON.parse(await readFile(resolve(root, 'data/spots.json'), 'utf8')) as Spot[];
 return createCatalogFiles({spots: spots.map(publicSpot), availabilityRecords: {}, availabilityRevision: 0, weights: WEIGHTS, weightsRevision: 0, checkedAt: CORPUS_DATE});
}
export async function liveSeed(fetcher: typeof fetch = fetch, timeoutMs = 15000): Promise<CatalogFiles> {
 async function get(path: string): Promise<CatalogFile> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {timer = setTimeout(() => {controller.abort(); reject(new Error('Catalog request timed out'));}, timeoutMs);});
  try {
   return await Promise.race([(async () => {
    const response = await fetcher(`${url}/${path}`, {signal: controller.signal});
    if (response.status !== 200) throw new Error(`Catalog request failed: ${path}`);
    const etag = response.headers.get('etag');
    if (!etag || !/^"[a-f0-9]{64}"$/.test(etag)) throw new Error(`Invalid catalog tag: ${path}`);
    const body = await response.text(); const tag = etag.slice(1, -1);
    if (sha256(body) !== tag) throw new Error(`Catalog hash mismatch: ${path}`);
    return {body, tag};
   })(), deadline]);
  } finally {if (timer) clearTimeout(timer); controller.abort();}
 }
 const listFile = await get('list');
 const list = JSON.parse(listFile.body) as CatalogList;
 if (!Array.isArray(list.detailTags) || list.detailTags.length !== CATALOG_SHARDS) throw new Error('Invalid catalog list');
 const shards: CatalogFile[] = [];
 for (let index = 0; index < CATALOG_SHARDS; index++) {
  const shard = await get(String(index));
  if (shard.tag !== list.detailTags[index]) throw new Error(`Catalog shard tag mismatch: ${index}`);
  shards.push(shard);
 }
 await reconstructCatalog(list, shards.map(shard => shard.body), sha256);
 return {list: listFile, shards};
}
export async function writeSeed(files: CatalogFiles, destination: string): Promise<void> {
 await mkdir(dirname(destination), {recursive: true});
 const temporary = `${destination}.${randomUUID()}.tmp`;
 try { await writeFile(temporary, JSON.stringify(files), {flag: 'wx'}); await rename(temporary, destination); }
 finally { await unlink(temporary).catch(error => {if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;}); }
}
async function main() {
 const args = process.argv.slice(2);
 if (args.some(arg => arg !== '--live') || args.length > 1) throw new Error('Use --live for a release seed, or no arguments for a development seed');
 await writeSeed(args[0] === '--live' ? await liveSeed() : await developmentSeed(), resolve(root, 'mobile/generated/catalog.json'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
