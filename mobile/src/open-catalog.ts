import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import type {CatalogFiles} from '@bank-and-bend/core/catalog';
import {createCatalogCache} from './catalog-cache.ts';
import {createStoredCatalogCache} from './catalog-storage.ts';

export async function openCatalog() {
 const seed = require('../generated/catalog.json') as CatalogFiles;
 const hash = (body: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body);
 let database: SQLite.SQLiteDatabase;
 try { database = await SQLite.openDatabaseAsync('catalog.db'); }
 catch (error) {
  return createCatalogCache({seed, hash, fetch, initialStorageError: error, repair: true, save: async () => {throw error;}});
 }
 return createStoredCatalogCache({database, seed, hash, fetch});
}
