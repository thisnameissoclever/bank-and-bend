// Lists every review that is due, undated or shown to visitors as stale on the
// live site, and every saved availability proposal the live site does not hold.
// Exits 1 while anything remains, so an update run cannot finish with work left.
//
//   node --experimental-strip-types scripts/check-review-backlog.ts [--kinds availability,status,stocking,waterQuality,proposals] [--json] [--origin URL] [--today YYYY-MM-DD]
//
// --kinds limits the check to the kinds one process covers. The default is every kind.
import {readdirSync, readFileSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {matchesRecurringClosure, type RecurringClosure} from '../lib/model.ts';

export const reviewKinds = ['availability', 'status', 'stocking', 'waterQuality', 'proposals'] as const;
export type ReviewKind = typeof reviewKinds[number];
type DateKind = Exclude<ReviewKind, 'proposals'>;

// The detail panel flags a status summary checked more than this many days ago (isStale in lib/model.ts).
export const STATUS_STALE_DAYS = 14;

type DatedRecord = {checkedAt?: string; nextReviewAt?: string; [key: string]: unknown};
export type LiveSpot = {
  id: string;
  name?: string;
  availability?: DatedRecord & {
    inactiveFrom?: string;
    reactivateAt?: string | null;
    closureSchedules?: RecurringClosure[];
  };
  currentStatus?: {checkedAt?: string};
  stocking?: DatedRecord;
  waterQuality?: DatedRecord;
  scheduledClosures?: {from: string; through: string}[];
  recurringClosures?: RecurringClosure[];
};
export type SharedRecord = DatedRecord & {revision: number};
export type ProposalFile = {file: string; data: unknown};

export type DueReview = {
  spotId: string;
  kind: DateKind;
  // due: nextReviewAt is today or earlier. undated: no review date.
  // stale: an active spot's status summary, or any spot's water-quality review, was checked
  // 14 or more days ago, so the detail or advisory panel can mark it as old.
  status: 'due' | 'undated' | 'stale';
  nextReviewAt: string | null;
  checkedAt: string | null;
  // Where the governing date came from: the saved shared record, the published
  // corpus, or the checked-in file record hidden behind a current closure.
  from: 'shared' | 'corpus' | 'file';
};

export type OpenProposal = {
  file: string;
  spotId: string;
  expectedRevision: number;
  liveRevision: number;
  // pending: the live record is still at the expected revision.
  // conflict: the live record moved without matching the proposal or replacing it with a later check.
  status: 'pending' | 'conflict';
};

export type ReviewBacklog = {
  today: string;
  kinds: ReviewKind[];
  spotCount: number;
  due: DueReview[];
  openProposals: OpenProposal[];
  proposalRecords: {applied: number; replacedByLaterProposal: number; supersededByLaterCheck: number};
};

export function pacificDay(instant: Date) {
  return instant.toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
}

// Dates are Pacific calendar days. A timestamp is converted to its Pacific day.
function day(value: unknown) {
  if (typeof value !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const time = Date.parse(value);
  return Number.isFinite(time) ? pacificDay(new Date(time)) : null;
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

function normalizeSchedule(schedule: RecurringClosure) {
  const days = schedule.daysOfWeek?.length
    ? [...new Set(schedule.daysOfWeek)].sort((a, b) => a - b)
    : undefined;
  return Object.fromEntries(
    Object.entries(schedule)
      .filter(([key, value]) => key !== 'internalNote' && value !== undefined && !(key === 'daysOfWeek' && !days))
      .map(([key, value]) => {
        if (key === 'daysOfWeek') return [key, days];
        if (key === 'reason' && typeof value === 'string') return [key, value.trim()];
        if ((key === 'sourceIds' || key === 'sourceUrls') && Array.isArray(value)) return [key, value.map(item => typeof item === 'string' ? item.trim() : item)];
        return [key, value];
      }),
  );
}

function comparable(record: DatedRecord | undefined) {
  if (!record) return undefined;
  const blankable = new Set(['reactivateAt', 'activeReason', 'nextReviewAt', 'inactiveFrom']);
  return Object.fromEntries(Object.entries(record)
    .filter(([key, value]) => {
      if (key === 'revision' || key === 'internalNote' || value === undefined) return false;
      if (blankable.has(key) && (value === null || (typeof value === 'string' && value.trim() === ''))) return false;
      return true;
    })
    .map(([key, value]) => {
      if ((key === 'reason' || key === 'activeReason') && typeof value === 'string') return [key, value.trim()];
      if (key === 'sourceUrls' && Array.isArray(value)) return [key, value.map(item => typeof item === 'string' ? item.trim() : item)];
      if (key === 'closureSchedules' && Array.isArray(value)) return [key, value.map(item => normalizeSchedule(item as RecurringClosure))];
      return [key, value];
    }));
}

function inClosure(spot: LiveSpot, fileSpot: LiveSpot | undefined, today: string) {
  return (spot.scheduledClosures ?? []).some(period => period.from <= today && today <= period.through)
    || (spot.recurringClosures ?? []).some(period => matchesRecurringClosure(period, today))
    || (spot.availability?.closureSchedules ?? []).some(period => matchesRecurringClosure(period, today))
    || (fileSpot?.scheduledClosures ?? []).some(period => period.from <= today && today <= period.through)
    || (fileSpot?.recurringClosures ?? []).some(period => matchesRecurringClosure(period, today))
    || (fileSpot?.availability?.closureSchedules ?? []).some(period => matchesRecurringClosure(period, today));
}

// The record that governs a spot's availability. The published corpus shows a
// closure's reason in place of the availability record, which drops that
// record's review date, so the checked-in file supplies it during a closure.
function governingAvailability(spot: LiveSpot | undefined, shared: SharedRecord | undefined, fileSpot: LiveSpot | undefined, today: string) {
  if (shared) return {record: shared as DatedRecord, from: 'shared' as const};
  const file = fileSpot?.availability;
  if (spot && !spot.availability?.nextReviewAt && inClosure(spot, fileSpot, today) && file) return {record: file, from: 'file' as const};
  return {record: spot?.availability, from: 'corpus' as const};
}

function reviewFor(spotId: string, kind: DateKind, record: DatedRecord | undefined, from: DueReview['from'], today: string): DueReview | null {
  const next = day(record?.nextReviewAt);
  if (next && next > today) return null;
  return {spotId, kind, status: next ? 'due' : 'undated', nextReviewAt: next, checkedAt: day(record?.checkedAt), from};
}

function statusFor(spot: LiveSpot, today: string): DueReview | null {
  if (spot.availability?.active !== true) return null;
  const checked = day(spot.currentStatus?.checkedAt);
  // Listed from day 14, the first day the panel can show the note, so the check never trails it.
  if (checked && daysBetween(checked, today) < STATUS_STALE_DAYS) return null;
  return {spotId: spot.id, kind: 'status', status: checked ? 'stale' : 'undated', nextReviewAt: null, checkedAt: checked, from: 'corpus'};
}

// A water-quality review is due at nextReviewAt, and also from day 14 after checkedAt,
// the first day the advisory panel can show "Review is over 14 days old".
function waterQualityFor(spotId: string, record: DatedRecord | undefined, today: string): DueReview | null {
  const due = reviewFor(spotId, 'waterQuality', record, 'corpus', today);
  if (due) return due;
  const checked = day(record?.checkedAt);
  if (!checked) return {spotId, kind: 'waterQuality', status: 'undated', nextReviewAt: day(record?.nextReviewAt), checkedAt: null, from: 'corpus'};
  if (daysBetween(checked, today) >= STATUS_STALE_DAYS) return {spotId, kind: 'waterQuality', status: 'stale', nextReviewAt: day(record?.nextReviewAt), checkedAt: checked, from: 'corpus'};
  return null;
}

type ProposalRecord = {spotId: string; expectedRevision: number; availability: DatedRecord};

function proposalRecords(proposal: ProposalFile): ProposalRecord[] {
  const records = (proposal.data as {records?: unknown})?.records;
  if (!Array.isArray(records)) throw new Error(`${proposal.file} has no records array.`);
  return records.map((record, index) => {
    const {spotId, expectedRevision, availability} = (record ?? {}) as Partial<ProposalRecord>;
    if (typeof spotId !== 'string' || !Number.isInteger(expectedRevision) || !availability || typeof availability !== 'object') {
      throw new Error(`${proposal.file} record ${index} needs spotId, expectedRevision and availability.`);
    }
    return {spotId, expectedRevision: expectedRevision as number, availability};
  });
}

export function reviewBacklog(input: {
  spots: LiveSpot[];
  records: Record<string, SharedRecord>;
  proposals: ProposalFile[];
  fileSpots?: LiveSpot[];
  today: string;
  kinds?: readonly ReviewKind[];
}): ReviewBacklog {
  const {spots, records, today} = input;
  const kinds = new Set(input.kinds ?? reviewKinds);
  const fileSpots = new Map((input.fileSpots ?? []).map(spot => [spot.id, spot]));
  const due: DueReview[] = [];
  for (const spot of spots) {
    const availability = governingAvailability(spot, records[spot.id], fileSpots.get(spot.id), today);
    const found = [
      reviewFor(spot.id, 'availability', availability.record, availability.from, today),
      statusFor(spot, today),
      spot.stocking ? reviewFor(spot.id, 'stocking', spot.stocking, 'corpus', today) : null,
      // Every spot needs a water-quality review, so a missing record counts as undated.
      waterQualityFor(spot.id, spot.waterQuality, today),
    ];
    for (const review of found) if (review && kinds.has(review.kind)) due.push(review);
  }

  // A later proposal for the same spot replaces an earlier one. File names carry the date.
  const latest = new Map<string, {file: string; record: ProposalRecord}>();
  let replacedByLaterProposal = 0;
  for (const proposal of [...input.proposals].sort((a, b) => a.file.localeCompare(b.file))) {
    for (const record of proposalRecords(proposal)) {
      if (latest.has(record.spotId)) replacedByLaterProposal++;
      latest.set(record.spotId, {file: proposal.file, record});
    }
  }

  const corpusById = new Map(spots.map(spot => [spot.id, spot]));
  const openProposals: OpenProposal[] = [];
  let applied = 0;
  let supersededByLaterCheck = 0;
  for (const [spotId, {file, record}] of latest) {
    const shared = records[spotId];
    const live = governingAvailability(corpusById.get(spotId), shared, fileSpots.get(spotId), today).record;
    if (live && isDeepStrictEqual(comparable(live), comparable(record.availability))) {
      applied++;
      continue;
    }
    // A later check replaces the proposal: a newer shared write, or for a spot
    // without a shared record, a newer record published in the corpus.
    const liveChecked = day(live?.checkedAt);
    const proposedChecked = day(record.availability.checkedAt);
    if (liveChecked && proposedChecked && liveChecked > proposedChecked) {
      supersededByLaterCheck++;
      continue;
    }
    const liveRevision = shared?.revision ?? 0;
    openProposals.push({
      file,
      spotId,
      expectedRevision: record.expectedRevision,
      liveRevision,
      status: liveRevision === record.expectedRevision ? 'pending' : 'conflict',
    });
  }

  const order = (a: {spotId: string}, b: {spotId: string}) => a.spotId.localeCompare(b.spotId);
  return {
    today,
    kinds: reviewKinds.filter(kind => kinds.has(kind)),
    spotCount: spots.length,
    due: due.sort((a, b) => a.kind.localeCompare(b.kind) || (a.nextReviewAt ?? a.checkedAt ?? '').localeCompare(b.nextReviewAt ?? b.checkedAt ?? '') || order(a, b)),
    openProposals: kinds.has('proposals') ? openProposals.sort((a, b) => a.file.localeCompare(b.file) || order(a, b)) : [],
    proposalRecords: {applied, replacedByLaterProposal, supersededByLaterCheck},
  };
}

export function backlogIsClear(backlog: ReviewBacklog) {
  return backlog.due.length === 0 && backlog.openProposals.length === 0;
}

const kindLabel: Record<DateKind, string> = {
  availability: 'Availability',
  status: `Status summaries on active spots ${STATUS_STALE_DAYS} or more days old`,
  stocking: 'Stocking',
  waterQuality: 'Water quality',
};

export function formatBacklog(backlog: ReviewBacklog) {
  const lines = [`Review backlog for ${backlog.today} across ${backlog.spotCount} spots.`];
  for (const kind of backlog.kinds) {
    if (kind === 'proposals') continue;
    const items = backlog.due.filter(item => item.kind === kind);
    const undated = items.filter(item => item.status === 'undated').length;
    if (kind === 'waterQuality') {
      const stale = items.filter(item => item.status === 'stale').length;
      const dueCount = items.length - undated - stale;
      lines.push('', stale > 0
        ? `${kindLabel[kind]}: ${dueCount} due, ${stale} over ${STATUS_STALE_DAYS} days old, ${undated} with no date.`
        : `${kindLabel[kind]}: ${dueCount} due, ${undated} with no date.`);
    } else {
      lines.push('', `${kindLabel[kind]}: ${items.length - undated} ${kind === 'status' ? 'stale' : 'due'}, ${undated} with no date.`);
    }
    for (const item of items) {
      const when = item.status === 'due' ? `due ${item.nextReviewAt}, `
        : item.status === 'stale' && kind === 'waterQuality' ? `over ${STATUS_STALE_DAYS} days old (due ${item.nextReviewAt}), `
        : item.status === 'undated' && kind !== 'status' ? 'no review date, ' : '';
      const source = item.from === 'corpus' ? '' : ` (${item.from === 'shared' ? 'shared record' : 'file record behind a current closure'})`;
      lines.push(`  ${item.spotId}  ${when}checked ${item.checkedAt ?? 'never'}${source}`);
    }
  }
  if (backlog.kinds.includes('proposals')) {
    const {applied, replacedByLaterProposal, supersededByLaterCheck} = backlog.proposalRecords;
    lines.push('', `Availability proposals: ${backlog.openProposals.length} records not applied. ${applied} applied, ${supersededByLaterCheck} replaced by a later check, ${replacedByLaterProposal} replaced by a later proposal.`);
    for (const item of backlog.openProposals) {
      const state = item.status === 'conflict'
        ? `expects revision ${item.expectedRevision}, live revision is ${item.liveRevision}; reconcile before applying`
        : item.expectedRevision === 0
          ? 'no shared record; recheck the spot and publish the result in data/spots.json'
          : `expects revision ${item.expectedRevision}, live revision matches`;
      lines.push(`  ${item.file}  ${item.spotId}  ${state}`);
    }
  }
  lines.push('', backlogIsClear(backlog) ? 'Nothing listed remains.' : 'The update is not finished: account for each item above.');
  return lines.join('\n');
}

export function parseArguments(args: string[]) {
  const options = {json: false, origin: 'https://bankandbend.com', today: pacificDay(new Date()), kinds: [...reviewKinds] as ReviewKind[]};
  for (let index = 0; index < args.length; index++) {
    const name = args[index];
    if (name === '--json') { options.json = true; continue; }
    if (!['--origin', '--today', '--kinds'].includes(name)) throw new Error(`Unknown argument ${name}.`);
    const value = args[++index];
    if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value.`);
    if (name === '--origin') options.origin = value.replace(/\/$/, '');
    if (name === '--today') {
      const time = Date.parse(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) throw new Error('Use --today YYYY-MM-DD.');
      options.today = value;
    }
    if (name === '--kinds') {
      const kinds = value.split(',').map(kind => kind.trim());
      if (!kinds.every(kind => (reviewKinds as readonly string[]).includes(kind))) throw new Error(`Use --kinds with any of ${reviewKinds.join(', ')}.`);
      options.kinds = kinds as ReviewKind[];
    }
  }
  return options;
}

async function fetchJson(url: string) {
  const response = await fetch(url, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(300_000)});
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return response.json();
}

async function main(args: string[]) {
  const options = parseArguments(args);
  const root = fileURLToPath(new URL('../', import.meta.url));
  const [corpus, availability] = await Promise.all([fetchJson(`${options.origin}/api/corpus`), fetchJson(`${options.origin}/api/availability`)]);
  if (!Array.isArray(corpus?.spots) || !availability?.records) throw new Error('The live endpoints did not return spots and availability records.');
  const dataDir = join(root, 'data');
  const proposals = readdirSync(dataDir)
    .filter(name => /^availability-proposals-.*\.json$/.test(name))
    .map(name => ({file: `data/${name}`, data: JSON.parse(readFileSync(join(dataDir, name), 'utf8'))}));
  const fileSpots = JSON.parse(readFileSync(join(dataDir, 'spots.json'), 'utf8'));
  const backlog = reviewBacklog({spots: corpus.spots, records: availability.records, proposals, fileSpots, today: options.today, kinds: options.kinds});
  console.log(options.json ? JSON.stringify(backlog, null, 2) : formatBacklog(backlog));
  return backlogIsClear(backlog) ? 0 : 1;
}

// Compare real paths so a symlinked or junctioned checkout still runs the check.
const realPath = (path: string) => { try { return realpathSync(path); } catch { return resolve(path); } };
if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => {
    console.error(`The review backlog check could not run: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
