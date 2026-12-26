import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createAvailabilityStore} from '../lib/availability-store.ts';
import {createDatabase} from '../lib/database.ts';
import type {Spot} from '../lib/model.ts';
import {applyAvailabilityRecords, runNotificationJob} from '../lib/notification-service.ts';
import {createScoringStore} from '../lib/scoring-settings.ts';
import {getConfiguredVapidConfig} from '../lib/web-push.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const spotsPath = `${root}data/spots.json`;

async function main() {
  const dbUrl = process.env.SUPABASE_DATABASE_URL?.trim();
  const remoteOrigin = process.env.BANK_BEND_ORIGIN?.trim();
  const cronSecret = process.env.CRON_SECRET?.trim();

  if (remoteOrigin && cronSecret && !dbUrl) {
    const endpoint = `${remoteOrigin.replace(/\/$/, '')}/api/notifications/run`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {Authorization: `Bearer ${cronSecret}`},
    });
    if (!response.ok) {
      throw new Error(`Notification runner returned HTTP ${response.status}.`);
    }
    console.log(await response.text());
    return;
  }

  if (!dbUrl) {
    throw new Error('Set SUPABASE_DATABASE_URL (or BANK_BEND_ORIGIN and CRON_SECRET) before running notifications.');
  }

  const db = createDatabase(dbUrl);
  try {
    const baseSpots = JSON.parse(readFileSync(spotsPath, 'utf8')) as Spot[];
    const editorId = process.env.AVAILABILITY_EDITOR_ID;
    const [availability, scoring] = await Promise.all([
      createAvailabilityStore(db, editorId).get(),
      createScoringStore(db, editorId).get(),
    ]);
    const result = await runNotificationJob({
      db,
      effectiveSpots: applyAvailabilityRecords(baseSpots, availability.records),
      defaultWeights: scoring.weights,
      vapid: getConfiguredVapidConfig(),
    });
    console.log(
      JSON.stringify({
        status: result.status,
        day: result.day,
        catalogChanged: result.catalogChanged,
        sentUsers: result.sentUsers,
        sentWeb: result.sentWeb,
        sentExpo: result.sentExpo,
        wokenExpo: result.wokenExpo,
        prunedSubscriptions: result.prunedSubscriptions,
      }),
    );
  } finally {
    await db.close?.();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Notification run failed.');
  process.exitCode = 1;
});
