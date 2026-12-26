import {readdir, readFile} from 'node:fs/promises';
import postgres from 'postgres';
import {SUPABASE_DATABASE_CA} from '../lib/database-ca.ts';
import {databaseConnectionUrl} from '../lib/database-configuration.ts';

const url = databaseConnectionUrl(process.env.SUPABASE_DATABASE_URL);
const dbDir = new URL('../db/', import.meta.url);
const files = (await readdir(dbDir)).filter(name => /^\d+.*\.sql$/.test(name)).sort();
const sql = postgres(url, {prepare: false, max: 1, ssl: {ca: SUPABASE_DATABASE_CA, rejectUnauthorized: true}});
try {
  await sql.begin(async tx => {
    for (const file of files) {
      const source = await readFile(new URL(file, dbDir), 'utf8');
      await tx.unsafe(source).simple();
    }
  });
} finally {
  await sql.end();
}
console.log(`Database schema is ready (${files.join(', ')}).`);
