import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import type {CatalogFiles} from '@bank-and-bend/core/catalog';
import {createCatalogCache} from './catalog-cache.ts';
import {createStoredCatalogCache} from './catalog-storage.ts';
import {createSharedCatalogOpener} from './refresh-policy.ts';

async function createCatalog() {
 const seed = require('../generated/catalog.json') as CatalogFiles;
 const hash = (body: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body);
 let database: SQLite.SQLiteDatabase;
 try { database = await SQLite.openDatabaseAsync('catalog.db'); }
 catch (error) {
  return createCatalogCache({seed, hash, fetch, initialStorageError: error, repair: true, save: async () => {throw error;}});
 }
 return createStoredCatalogCache({database, seed, hash, fetch});
}

export const openSharedCatalog = createSharedCatalogOpener(createCatalog);

export function openCatalog() {
 // Registration is foreground-only and never delays the local snapshot.
 void import('./background-refresh.ts').then(module => module.startBackgroundRefresh()).then(result => {
  if (result.status === 'error') console.warn('Background catalog scheduling failed');
 }).catch(() => { console.warn('Background catalog scheduling could not start'); });
 return openSharedCatalog();
}
