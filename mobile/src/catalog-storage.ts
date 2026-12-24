import type {CatalogFiles} from '@bank-and-bend/core/catalog';
import {createCatalogCache} from './catalog-cache.ts';
import type {Options} from './catalog-cache.ts';

// The single-row write is one SQLite statement, so readers see a complete snapshot.
export type CatalogDatabase = {
 execAsync(sql: string): Promise<unknown>;
 runAsync(sql: string, ...params: (string | number | null)[]): Promise<{changes: number | bigint}>;
 getFirstAsync<T>(sql: string): Promise<T | null>;
};
const schema = 'CREATE TABLE IF NOT EXISTS catalog_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)';
export async function createStoredCatalogCache(options: Omit<Options, 'saved' | 'save' | 'initialStorageError' | 'repair'> & {database: CatalogDatabase}) {
 let saved: CatalogFiles | undefined;
 let initialStorageError: unknown;
 let repair = false;
 let baseline: string | null | undefined;
 try {
  await options.database.execAsync(schema);
  const row = await options.database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  baseline = row?.body ?? null;
  if (row) { repair = true; saved = JSON.parse(row.body) as CatalogFiles; repair = false; }
 } catch (error) { initialStorageError = error; repair = true; }
 const readConflict = async () => {
  const row = await options.database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  const body = row?.body ?? null;
  if (body === baseline) return;
  return {winner: body, accept: () => {baseline = body;}};
 };
 return createCatalogCache({...options, saved, initialStorageError, repair, checkStorage: readConflict, save: async files => {
  await options.database.execAsync(schema);
  if (baseline === undefined) {
   const row = await options.database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
   if (row) return {winner: row.body, accept: () => {baseline = row.body;}};
   baseline = null;
  }
  const body = JSON.stringify(files);
  const result = baseline === null
   ? await options.database.runAsync('INSERT INTO catalog_snapshot (id, body) VALUES (1, ?) ON CONFLICT(id) DO NOTHING', body)
   : await options.database.runAsync('UPDATE catalog_snapshot SET body = ? WHERE id = 1 AND body = ?', body, baseline);
  if (Number(result.changes) === 1) { baseline = body; return; }
  const row = await options.database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  return {winner: row?.body ?? null, accept: () => {baseline = row?.body ?? null;}};
 }});
}
