import type {CatalogFiles} from '@bank-and-bend/core/catalog';
import {createCatalogCache} from './catalog-cache.ts';
import type {Options} from './catalog-cache.ts';

// The single-row write is one SQLite statement, so readers see a complete snapshot.
export type CatalogDatabase = {
 execAsync(sql: string): Promise<unknown>;
 runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
 getFirstAsync<T>(sql: string): Promise<T | null>;
};
const schema = 'CREATE TABLE IF NOT EXISTS catalog_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)';
export async function createStoredCatalogCache(options: Omit<Options, 'saved' | 'save' | 'initialStorageError' | 'repair'> & {database: CatalogDatabase}) {
 let saved: CatalogFiles | undefined;
 let initialStorageError: unknown;
 let repair = false;
 try {
  await options.database.execAsync(schema);
  const row = await options.database.getFirstAsync<{body: string}>('SELECT body FROM catalog_snapshot WHERE id = 1');
  if (row) { repair = true; saved = JSON.parse(row.body) as CatalogFiles; repair = false; }
 } catch (error) { initialStorageError = error; repair = true; }
 return createCatalogCache({...options, saved, initialStorageError, repair, save: async files => {
  await options.database.execAsync(schema);
  await options.database.runAsync('INSERT INTO catalog_snapshot (id, body) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body', JSON.stringify(files));
 }});
}
