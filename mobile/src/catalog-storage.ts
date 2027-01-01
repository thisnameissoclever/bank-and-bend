import type {CatalogFiles} from '@bank-and-bend/core/catalog';
import {createCatalogCache} from './catalog-cache.ts';
import type {Options} from './catalog-cache.ts';

// The single-row write is one SQLite statement, so readers see a complete snapshot.
// Triggers track changes in a tiny metadata row so unchanged checks skip reading the 15 MB snapshot body.
export type CatalogDatabase = {
 execAsync(sql: string): Promise<unknown>;
 runAsync(sql: string, ...params: (string | number | null)[]): Promise<{changes: number | bigint}>;
 getFirstAsync<T>(sql: string): Promise<T | null>;
};
type MetaRow = {present: number | null; seq: number | null};
type Baseline = {present: boolean; seq: number | null};
const META_SQL = 'SELECT (SELECT 1 FROM catalog_snapshot WHERE id = 1) AS present, (SELECT seq FROM catalog_snapshot_meta WHERE id = 1) AS seq';
const SNAPSHOT_SQL = 'SELECT (SELECT body FROM catalog_snapshot WHERE id = 1) AS body, (SELECT 1 FROM catalog_snapshot WHERE id = 1) AS present, (SELECT seq FROM catalog_snapshot_meta WHERE id = 1) AS seq';
const schema = [
 'CREATE TABLE IF NOT EXISTS catalog_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS catalog_snapshot_meta (id INTEGER PRIMARY KEY CHECK (id = 1), seq INTEGER NOT NULL)',
 'CREATE TRIGGER IF NOT EXISTS catalog_snapshot_ai AFTER INSERT ON catalog_snapshot BEGIN INSERT INTO catalog_snapshot_meta (id, seq) VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET seq = seq + 1; END',
 'CREATE TRIGGER IF NOT EXISTS catalog_snapshot_au AFTER UPDATE OF body ON catalog_snapshot BEGIN INSERT INTO catalog_snapshot_meta (id, seq) VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET seq = seq + 1; END',
 'CREATE TRIGGER IF NOT EXISTS catalog_snapshot_ad AFTER DELETE ON catalog_snapshot BEGIN INSERT INTO catalog_snapshot_meta (id, seq) VALUES (1, 1) ON CONFLICT(id) DO UPDATE SET seq = seq + 1; END',
 'INSERT INTO catalog_snapshot_meta (id, seq) SELECT 1, 1 WHERE EXISTS (SELECT 1 FROM catalog_snapshot WHERE id = 1) AND NOT EXISTS (SELECT 1 FROM catalog_snapshot_meta WHERE id = 1)',
].join('; ');

function metaToBaseline(meta: MetaRow | null): Baseline {
 return {present: meta?.present === 1, seq: meta?.seq ?? null};
}

function sameBaseline(a: Baseline, b: Baseline): boolean {
 return a.present === b.present && (!a.present || a.seq === b.seq);
}

export async function createStoredCatalogCache(options: Omit<Options, 'saved' | 'save' | 'initialStorageError' | 'repair'> & {database: CatalogDatabase}) {
 let saved: CatalogFiles | undefined;
 let initialStorageError: unknown;
 let repair = false;
 let baseline: Baseline | undefined;
 const readWinner = async () => {
  const row = await options.database.getFirstAsync<{body: string | null; present: number | null; seq: number | null}>(SNAPSHOT_SQL);
  const meta = metaToBaseline(row);
  return {winner: row?.body ?? null, accept: () => {baseline = meta;}};
 };
 try {
  await options.database.execAsync(schema);
  const row = await options.database.getFirstAsync<{body: string | null; present: number | null; seq: number | null}>(SNAPSHOT_SQL);
  baseline = metaToBaseline(row);
  if (baseline.present && row?.body !== null && row?.body !== undefined) {
   repair = true; saved = JSON.parse(row.body) as CatalogFiles; repair = false;
  }
 } catch (error) { initialStorageError = error; repair = true; }
 const readConflict = async () => {
  const meta = metaToBaseline(await options.database.getFirstAsync<MetaRow>(META_SQL));
  if (baseline !== undefined && sameBaseline(meta, baseline)) return;
  return readWinner();
 };
 return createCatalogCache({...options, saved, initialStorageError, repair, checkStorage: readConflict, save: async files => {
  await options.database.execAsync(schema);
  if (baseline === undefined) {
   const meta = metaToBaseline(await options.database.getFirstAsync<MetaRow>(META_SQL));
   if (meta.present) return readWinner();
   baseline = meta;
  }
  const body = JSON.stringify(files);
  const wasPresent = baseline.present;
  const expectedSeq = baseline.seq;
  const result = !wasPresent
   ? await options.database.runAsync(
      'INSERT INTO catalog_snapshot (id, body) SELECT 1, ? WHERE NOT EXISTS (SELECT 1 FROM catalog_snapshot WHERE id = 1) AND COALESCE((SELECT seq FROM catalog_snapshot_meta WHERE id = 1), -1) = ?',
      body,
      expectedSeq ?? -1,
     )
   : await options.database.runAsync(
      'UPDATE catalog_snapshot SET body = ? WHERE id = 1 AND COALESCE((SELECT seq FROM catalog_snapshot_meta WHERE id = 1), -1) = ?',
      body,
      expectedSeq ?? -1,
     );
  if (Number(result.changes) === 1) {
   baseline = {present: true, seq: (expectedSeq ?? 0) + 1};
   return;
  }
  return readWinner();
 }});
}
