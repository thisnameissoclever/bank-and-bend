import {readFile} from 'node:fs/promises';
import {getDatabase} from '../lib/database.ts';
import {migrateLegacyNotes} from '../lib/legacy-notes-migration.ts';

function readArg(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const hashesPath = readArg(args, '--approved-hashes-file');
const ownerUserId = readArg(args, '--owner-user-id') ?? process.env.AVAILABILITY_EDITOR_ID;

const approvedOwnerPublicHashes = new Set<string>();
if (hashesPath) {
  const raw = JSON.parse(await readFile(hashesPath, 'utf8')) as unknown;
  if (!Array.isArray(raw) || raw.some(item => typeof item !== 'string' || !/^[0-9a-f]{64}$/.test(item))) {
    throw new Error('Approved hashes file must contain a JSON array of lowercase SHA-256 hex strings.');
  }
  for (const hash of raw) approvedOwnerPublicHashes.add(hash);
}

const report = await migrateLegacyNotes(getDatabase(), {
  ownerUserId,
  approvedOwnerPublicHashes,
  dryRun: !apply,
});

console.log(JSON.stringify(report, null, 2));
process.exit(0);
