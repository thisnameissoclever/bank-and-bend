import {CATALOG_SHARDS, parseCatalogETag, reconstructCatalog} from '@bank-and-bend/core/catalog';
import type {CatalogDetail, CatalogFiles, CatalogList} from '@bank-and-bend/core/catalog';
import {resolveMobileApiOrigin} from './api-origin.ts';

export type Hash = (body: string) => string | Promise<string>;
type Snapshot = {files: CatalogFiles; list: CatalogList; spots: Awaited<ReturnType<typeof reconstructCatalog>>['spots']; effectiveSpots: Awaited<ReturnType<typeof reconstructCatalog>>['effectiveSpots']};
type SaveConflict = {winner: string | null; accept: () => void};
export type Options = {seed: CatalogFiles; saved?: CatalogFiles | null; hash: Hash; fetch: typeof fetch; save: (files: CatalogFiles) => Promise<void | SaveConflict>; checkStorage?: () => Promise<void | SaveConflict>; timeoutMs?: number; concurrency?: number; initialStorageError?: unknown; repair?: boolean; origin?: string};
const tagPattern = /^[a-f0-9]{64}$/;

// Availability carries live closures; research and weights break ties in that order.
function newer(a: CatalogList, b: CatalogList): boolean {
 return a.availabilityRevision !== b.availabilityRevision ? a.availabilityRevision > b.availabilityRevision
  : a.checkedAt !== b.checkedAt ? a.checkedAt > b.checkedAt
  : a.weightsRevision > b.weightsRevision;
}

async function validate(files: CatalogFiles, hash: Hash, verifiedShards?: Map<string, {shard: number; body: string; entries: CatalogDetail[]}>): Promise<Snapshot> {
 if (!files?.list || !tagPattern.test(files.list.tag) || await hash(files.list.body) !== files.list.tag || !Array.isArray(files.shards) || files.shards.length !== CATALOG_SHARDS) throw new Error('Invalid catalog files');
 const list = JSON.parse(files.list.body) as CatalogList;
 if (!list || typeof list !== 'object') throw new Error('Invalid catalog list');
 if (files.shards.some((part, i) => !part || part.tag !== list.detailTags?.[i])) throw new Error('Invalid catalog parts');
 const data = await reconstructCatalog(list, files.shards.map(part => part.body), hash, verifiedShards);
 return {files, list, ...data};
}

export async function createCatalogCache(options: Options) {
 const base = `${options.origin ?? resolveMobileApiOrigin()}/api/catalog/v1`;
 const verifiedShards = new Map<string, {shard: number; body: string; entries: CatalogDetail[]}>();
 let current: Snapshot;
 let repair = !!options.repair;
 let preferredSeed = false;
 let status: 'idle'|'refreshing'|'updated'|'unchanged'|'refresh-error'|'storage-error' = options.initialStorageError ? 'storage-error' : 'idle';
 let lastError: unknown = options.initialStorageError ?? null;
 // Whether the last refresh failed because the server could not be talked to, which is what "Offline" means.
 let unreachable = false;
 // Expo's fetch rejects with a plain Error subclass, so neither the class nor the message identifies a transport failure.
 // Remember the exact objects the request and body reads rejected with instead, and pass them along untouched.
 const transportFailures = new WeakSet<object>();
 const transport = async <T>(request: Promise<T>): Promise<T> => {
  try { return await request; }
  catch (error) { if (typeof error === 'object' && error !== null) transportFailures.add(error); throw error; }
 };
 if (options.saved) {
  try { current = await validate(options.saved, options.hash, verifiedShards); }
  catch (error) { current = await validate(options.seed, options.hash, verifiedShards); repair = true; status = 'storage-error'; lastError = error; }
  // A header only decides whether the seed merits validation; it is never used as data.
  try {
   const header = JSON.parse(options.seed.list.body) as CatalogList;
   if (newer(header, current.list)) {
    const bundled = await validate(options.seed, options.hash, verifiedShards);
    if (newer(bundled.list, current.list)) { current = bundled; repair = true; preferredSeed = true; }
   }
  } catch { /* The validated saved snapshot remains usable. */ }
 } else current = await validate(options.seed, options.hash, verifiedShards);
 let reconciliationError: unknown = status === 'storage-error' ? lastError : null;
 let pending: Promise<Snapshot> | undefined;
 // Serialize baseline changes with saves, while leaving network requests independent.
 let storageQueue: Promise<void> = Promise.resolve();
 const withStorage = <T>(action: () => Promise<T>): Promise<T> => {
  const result = storageQueue.then(action);
  storageQueue = result.then(() => undefined, () => undefined);
  return result;
 };
 const reconcile = (): Promise<Snapshot> => withStorage(async () => {
  let observed: void | SaveConflict = undefined;
  try {
   observed = await options.checkStorage?.();
   if (!observed) { if (options.checkStorage && !repair) reconciliationError = null; return current; }
   if (observed.winner === null) throw new Error('Catalog snapshot disappeared during read');
   const winner = await validate(JSON.parse(observed.winner) as CatalogFiles, options.hash, verifiedShards);
   observed.accept();
   reconciliationError = null;
   const preserveCurrent = winner.list.availabilityRevision < current.list.availabilityRevision ||
    ((preferredSeed || repair) && newer(current.list, winner.list));
   if (preserveCurrent) repair = true;
   else { current = winner; repair = false; preferredSeed = false; }
   return current;
  } catch (error) {
   // Keep the observed baseline for a later conditional repair, as refresh does.
   observed?.accept(); repair = true; reconciliationError = error; status = 'storage-error'; lastError = error;
   return current;
  }
 });
 const refresh = (): Promise<Snapshot> => {
  if (pending) return pending;
  status = 'refreshing'; lastError = null; unreachable = false;
  const run = async (): Promise<Snapshot> => {
   const controller = new AbortController();
   const timedOut = new Error('Catalog refresh timed out');
   const transfer = async (url: string, init: RequestInit, accept: (response: Response) => boolean) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    const deadline = new Promise<never>((_, reject) => {
     timer = setTimeout(() => { reject(timedOut); controller.abort(); }, options.timeoutMs ?? 15000);
     onAbort = () => reject(new Error('Catalog refresh aborted'));
     controller.signal.addEventListener('abort', onAbort, {once: true});
    });
    try {
     return await Promise.race([deadline, (async () => {
      const response = await transport(options.fetch(url, init));
      if (controller.signal.aborted) throw new Error('Catalog refresh aborted');
      const body = accept(response) ? await transport(response.text()) : null;
      return {response, body};
     })()]);
    } finally {
     if (timer) clearTimeout(timer);
     if (onAbort) controller.signal.removeEventListener('abort', onAbort);
    }
   };
   const work = async (started: Snapshot) => {
    const {response, body} = await transfer(`${base}/list`, {headers: {'If-None-Match': `"${started.files.list.tag}"`}, signal: controller.signal}, response => response.status === 200);
    if (response.status === 304) return started;
    if (response.status !== 200) throw new Error('Catalog list request failed');
    if (body === null) throw new Error('Catalog list request failed');
    const tag = parseCatalogETag(response.headers.get('etag'));
    if (!tag) throw new Error('Invalid catalog ETag');
    if (await options.hash(body) !== tag) throw new Error('Catalog list tag mismatch');
    const list = JSON.parse(body) as CatalogList;
    if (!Array.isArray(list?.detailTags) || list.detailTags.length !== CATALOG_SHARDS || list.detailTags.some(value => typeof value !== 'string' || !tagPattern.test(value))) throw new Error('Invalid detail tags');
    const shards = started.files.shards.slice();
    let next = 0;
    const worker = async () => {
     while (next < CATALOG_SHARDS) {
      if (controller.signal.aborted) throw new Error('Catalog refresh aborted');
      const index = next++;
      if (shards[index].tag === list.detailTags[index]) continue;
      const {response: part, body: partBody} = await transfer(`${base}/${index}`, {signal: controller.signal}, response => response.status === 200 && parseCatalogETag(response.headers.get('etag')) === list.detailTags[index]);
      if (part.status !== 200 || parseCatalogETag(part.headers.get('etag')) !== list.detailTags[index] || partBody === null) throw new Error('Invalid part response');
      if (await options.hash(partBody) !== list.detailTags[index]) throw new Error('Catalog part tag mismatch');
      if (controller.signal.aborted) throw new Error('Catalog refresh aborted');
      shards[index] = {body: partBody, tag: list.detailTags[index]};
     }
    };
    await Promise.all(Array.from({length: Math.max(1, Math.min(8, Math.floor(options.concurrency ?? 4) || 1))}, worker));
    const candidate = await validate({list: {body, tag}, shards}, options.hash, verifiedShards);
    if (controller.signal.aborted) throw timedOut;
    // Compare against the baseline used for this request so concurrent reconciliation wins cleanly instead of tripping a false regression error.
    if (candidate.list.availabilityRevision < started.list.availabilityRevision) throw new Error('Catalog availability revision regressed');
    return candidate;
   };
   try {
    let started = current;
    let result = await work(started);
    let rechecked = false;
    while (true) {
     const outcome = await withStorage(async (): Promise<{snapshot: Snapshot; recheck: boolean}> => {
      if (controller.signal.aborted) throw timedOut;
      if (!rechecked && current !== started && result.list.availabilityRevision === current.list.availabilityRevision && result.files.list.tag !== current.files.list.tag) return {snapshot: current, recheck: true};
      // Preserve a concurrent reconciliation unless the response has newer availability.
      const candidate = current === started || result.list.availabilityRevision > current.list.availabilityRevision ? result : current;
      const changed = candidate !== current;
      if (changed || repair || options.checkStorage) {
       let conflict: void | SaveConflict;
       try { conflict = changed || repair ? await options.save(candidate.files) : await options.checkStorage?.(); }
       catch (error) { current = candidate; repair = true; status = 'storage-error'; lastError = error; return {snapshot: current, recheck: false}; }
       let retried = false;
       while (conflict) {
        const observed = conflict;
        try {
         if (observed.winner === null) throw new Error('Catalog snapshot disappeared during save');
         const winner = await validate(JSON.parse(observed.winner) as CatalogFiles, options.hash, verifiedShards);
         const candidateWins = winner.list.availabilityRevision < candidate.list.availabilityRevision ||
          (!changed && preferredSeed && newer(candidate.list, winner.list));
         if (candidateWins) {
          observed.accept();
          if (retried) { current = candidate; repair = true; status = 'storage-error'; lastError = new Error('Catalog changed during repair'); return {snapshot: current, recheck: false}; }
          retried = true;
          try { conflict = await options.save(candidate.files); }
          catch (error) { current = candidate; repair = true; status = 'storage-error'; lastError = error; return {snapshot: current, recheck: false}; }
          continue;
         }
         const changedOnDisk = winner.files.list.tag !== current.files.list.tag;
         const needsRecheck = !rechecked && winner.list.availabilityRevision === candidate.list.availabilityRevision && winner.files.list.tag !== candidate.files.list.tag;
         observed.accept(); current = winner; repair = false; preferredSeed = false; reconciliationError = null; status = changedOnDisk ? 'updated' : 'unchanged'; return {snapshot: current, recheck: needsRecheck};
        } catch (error) { observed.accept(); repair = true; status = 'storage-error'; lastError = error; return {snapshot: current, recheck: false}; }
       }
       current = candidate; repair = false; preferredSeed = false; reconciliationError = null;
      }
      status = changed ? 'updated' : 'unchanged';
      return {snapshot: current, recheck: false};
     });
     if (!outcome.recheck) return outcome.snapshot;
     started = outcome.snapshot; rechecked = true;
     if (controller.signal.aborted) throw timedOut;
     result = await work(started);
    }
   } catch (error) {
    controller.abort();
    await reconcile();
    status = 'refresh-error'; lastError = error;
    // Judged by the error that ended this refresh: the abort above also fails sibling requests after, say, a bad response.
    unreachable = error === timedOut || transportFailures.has(error as object);
    return current;
   }
  };
  pending = run().finally(() => { pending = undefined; });
  return pending;
 };
 return {get snapshot() { return current; }, get status() { return status; }, get lastError() { return lastError; }, get unreachable() { return unreachable; }, get reconciliationError() { return reconciliationError; }, reconcile, refresh};
}
