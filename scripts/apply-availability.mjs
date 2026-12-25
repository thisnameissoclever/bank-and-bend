import {execFileSync, spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import postgres from 'postgres';
import {SUPABASE_DATABASE_CA} from '../lib/database-ca.ts';
import {databaseConnectionUrl} from '../lib/database-configuration.ts';
import {createAvailabilityStore} from '../lib/availability-store.ts';
import {createDatabase} from '../lib/database.ts';
import {applyAvailabilityRecords, runNotificationJob} from '../lib/notification-service.ts';
import {createScoringStore} from '../lib/scoring-settings.ts';
import {getConfiguredVapidConfig} from '../lib/web-push.ts';
import {
  AvailabilityMaintenanceError,
  processAvailabilityProposal,
  validateAvailabilityProposal,
} from './availability-maintenance.ts';

const usage = 'Usage: node --experimental-strip-types scripts/apply-availability.mjs data/availability-proposals-YYYY-MM-DD.json [--apply]';
const cwd = fileURLToPath(new URL('../', import.meta.url));
const gitOptions = {cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']};

async function committedJson(commit, path) {
  const git = spawn('git', ['show', `${commit}:${path}`], gitOptions);
  const closed = once(git, 'close');
  const chunks = [];
  git.stdout.on('data', chunk => chunks.push(chunk));
  const [status] = await closed;
  if (status !== 0) throw new AvailabilityMaintenanceError(`${path} must be checked in at the current commit.`);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AvailabilityMaintenanceError(`Invalid JSON in ${path}.`);
  }
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
    return;
  }
  const [path, mode] = args;
  if (!/^data\/availability-proposals-\d{4}-\d{2}-\d{2}\.json$/.test(path ?? '') ||
      args.length > 2 || (mode !== undefined && mode !== '--apply')) {
    throw new AvailabilityMaintenanceError(usage);
  }

  const apply = mode === '--apply';
  let commit;
  try {
    commit = execFileSync('git', ['rev-parse', 'HEAD'], gitOptions).toString().trim();
  } catch {
    throw new AvailabilityMaintenanceError('Could not read the current Bank & Bend commit.');
  }
  const proposal = await committedJson(commit, path);
  const spots = await committedJson(commit, 'data/spots.json');
  const records = validateAvailabilityProposal(proposal, spots);

  let url;
  try {
    url = databaseConnectionUrl(process.env.SUPABASE_DATABASE_URL);
  } catch (error) {
    throw new AvailabilityMaintenanceError(error.message);
  }
  const sql = postgres(url, {
    prepare: false,
    max: 1,
    connect_timeout: 10,
    ssl: {ca: SUPABASE_DATABASE_CA, rejectUnauthorized: true},
  });
  try {
    const results = await sql.begin(apply ? 'read write' : 'isolation level repeatable read read only', tx =>
      processAvailabilityProposal((text, params) => tx.unsafe(text, params), records, apply));
    console.log(JSON.stringify({proposal: path, commit, mode: apply ? 'apply' : 'dry-run', records: results}, null, 2));
    if (apply && results.some(row => row.status === 'written')) {
      const db = createDatabase(url);
      try {
        const editorId = process.env.AVAILABILITY_EDITOR_ID;
        const [availability, scoring] = await Promise.all([
          createAvailabilityStore(db, editorId).get(),
          createScoringStore(db, editorId).get(),
        ]);
        const job = await runNotificationJob({
          db,
          effectiveSpots: applyAvailabilityRecords(spots, availability.records),
          defaultWeights: scoring.weights,
          vapid: getConfiguredVapidConfig(),
        });
        console.log(JSON.stringify({notifications: {status: job.status, sentUsers: job.sentUsers, wokenExpo: job.wokenExpo}}));
      } catch {
        console.warn('Availability changes saved, but the notification run failed.');
      } finally {
        await db.close?.();
      }
    }
  } finally {
    await sql.end();
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof AvailabilityMaintenanceError) {
    console.error(error.message);
  } else {
    console.error('Availability maintenance could not finish. Recheck the database connection or rerun the dry run before applying again.');
  }
  process.exitCode = 1;
}
