import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmdirSync, symlinkSync, unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {backlogIsClear, formatBacklog, parseArguments, reviewBacklog, type LiveSpot, type SharedRecord} from '../scripts/check-review-backlog.ts';

const today = '2026-12-21';
const status = (checkedAt: string, nextReviewAt?: string, reason = 'The bank route is open.') =>
  ({active: true, reason, checkedAt, ...(nextReviewAt ? {nextReviewAt} : {}), sourceUrls: ['https://example.gov/park']});
const shared = (revision: number, record: ReturnType<typeof status>): SharedRecord => ({...record, revision});
const spot = (id: string, extra: Partial<LiveSpot> = {}): LiveSpot =>
  ({id, availability: status('2026-12-14', '2027-01-14'), currentStatus: {checkedAt: '2026-12-14'}, waterQuality: {checkedAt: '2026-12-14', nextReviewAt: '2027-01-11'}, ...extra});
const proposal = (file: string, records: unknown[]) => ({file: `data/availability-proposals-${file}.json`, data: {records}});

test('a clear backlog passes', () => {
  const backlog = reviewBacklog({spots: [spot('a-bank')], records: {}, proposals: [], today});
  assert.equal(backlogIsClear(backlog), true);
  assert.match(formatBacklog(backlog), /Nothing listed remains/);
});

test('due, overdue and undated review dates of each kind are listed', () => {
  const spots = [
    spot('due-today', {availability: status('2026-12-14', today)}),
    spot('overdue', {availability: status('2026-11-05', '2026-11-12')}),
    spot('undated', {availability: status('2026-10-28')}),
    spot('stocking-overdue', {stocking: {checkedAt: '2026-12-01', nextReviewAt: '2026-12-08'}}),
    spot('water-current', {waterQuality: {checkedAt: '2026-12-14', nextReviewAt: '2027-01-11'}}),
    spot('timestamp-tomorrow', {availability: status('2026-12-14T08:00:00Z', '2026-12-23T07:00:00Z')}),
    // 03:00 UTC on December 22 is still December 21 in Pacific time.
    spot('timestamp-today', {availability: status('2026-12-14T08:00:00Z', '2026-12-22T03:00:00Z')}),
  ];
  const backlog = reviewBacklog({spots, records: {}, proposals: [], today});
  assert.deepEqual(backlog.due.map(item => [item.spotId, item.kind, item.status, item.nextReviewAt]), [
    ['undated', 'availability', 'undated', null],
    ['overdue', 'availability', 'due', '2026-11-12'],
    ['due-today', 'availability', 'due', today],
    ['timestamp-today', 'availability', 'due', today],
    ['stocking-overdue', 'stocking', 'due', '2026-12-08'],
  ]);
  assert.equal(backlogIsClear(backlog), false);
});

test('an active spot whose status summary visitors see as old is listed', () => {
  const spots = [
    spot('thirteen-days', {currentStatus: {checkedAt: '2026-12-08'}}),
    spot('fourteen-days', {currentStatus: {checkedAt: '2026-12-07'}}),
    spot('no-status', {currentStatus: undefined}),
    spot('inactive', {availability: {...status('2026-12-14', '2027-01-14'), active: false}, currentStatus: {checkedAt: '2026-11-01'}}),
  ];
  const backlog = reviewBacklog({spots, records: {}, proposals: [], today});
  assert.deepEqual(backlog.due.map(item => [item.spotId, item.kind, item.status]), [
    ['no-status', 'status', 'undated'],
    ['fourteen-days', 'status', 'stale'],
  ]);
});

test('a water-quality review checked 14 or more days ago is listed before its review date', () => {
  const spots = [
    spot('thirteen-days', {waterQuality: {checkedAt: '2026-12-08', nextReviewAt: '2027-01-04'}}),
    spot('fourteen-days', {waterQuality: {checkedAt: '2026-12-07', nextReviewAt: '2027-01-04'}}),
    spot('no-check-date', {waterQuality: {nextReviewAt: '2027-01-04'}}),
  ];
  const backlog = reviewBacklog({spots, records: {}, proposals: [], today});
  assert.deepEqual(backlog.due.map(({spotId, kind, status, nextReviewAt, checkedAt}) => ({spotId, kind, status, nextReviewAt, checkedAt})), [
    {spotId: 'fourteen-days', kind: 'waterQuality', status: 'stale', nextReviewAt: '2027-01-04', checkedAt: '2026-12-07'},
    {spotId: 'no-check-date', kind: 'waterQuality', status: 'undated', nextReviewAt: '2027-01-04', checkedAt: null},
  ]);
  const text = formatBacklog(backlog);
  assert.match(text, /Water quality: 0 due, 1 over 14 days old, 1 with no date\./);
  assert.match(text, /fourteen-days {2}over 14 days old \(due 2027-01-04\), checked 2026-12-07/);
});

test('a saved shared record governs the availability date over the corpus file record', () => {
  const backlog = reviewBacklog({
    spots: [spot('a-bank', {availability: status('2026-12-14', '2027-01-14')})],
    records: {'a-bank': shared(3, status('2026-11-05', '2026-11-12'))},
    proposals: [],
    today,
  });
  assert.deepEqual(backlog.due.map(item => [item.spotId, item.nextReviewAt, item.from]), [['a-bank', '2026-11-12', 'shared']]);
});

test('a current closure does not hide the review date of the underlying file record', () => {
  const closed = spot('closed-bank', {
    availability: {active: false, reason: 'Closed for the holidays.', checkedAt: '2026-12-12'},
    scheduledClosures: [{from: '2026-12-20', through: '2027-01-01'}],
  });
  const fileSpots = [spot('closed-bank', {availability: status('2026-12-12', '2026-12-19')})];
  const backlog = reviewBacklog({spots: [closed], records: {}, proposals: [], fileSpots, today});
  assert.deepEqual(backlog.due.map(item => [item.spotId, item.nextReviewAt, item.from]), [['closed-bank', '2026-12-19', 'file']]);
  const recurringClosed = spot('recurring-bank', {
    availability: {active: false, reason: 'Closed for winter season.', checkedAt: '2026-12-12'},
    recurringClosures: [{startMonthDay: '11-01', throughMonthDay: '03-31', reason: 'Closed for winter season.', checkedAt: '2026-12-12'}],
  });
  const recurringFiles = [spot('recurring-bank', {availability: status('2026-12-12', '2026-12-19')})];
  const recurringBacklog = reviewBacklog({spots: [recurringClosed], records: {}, proposals: [], fileSpots: recurringFiles, today});
  assert.deepEqual(recurringBacklog.due.map(item => [item.spotId, item.nextReviewAt, item.from]), [['recurring-bank', '2026-12-19', 'file']]);
  const fileOnlySchedule = [spot('file-schedule-bank', {
    availability: {
      ...status('2026-12-12', '2026-12-19'),
      closureSchedules: [{startMonthDay: '11-01', throughMonthDay: '03-31', reason: 'Winter closure.', checkedAt: '2026-12-12'}],
    },
  })];
  const liveFileSchedule = spot('file-schedule-bank', {
    availability: {active: false, reason: 'Winter closure.', checkedAt: '2026-12-12'},
  });
  const fileScheduleBacklog = reviewBacklog({spots: [liveFileSchedule], records: {}, proposals: [], fileSpots: fileOnlySchedule, today});
  assert.deepEqual(fileScheduleBacklog.due.map(item => [item.spotId, item.nextReviewAt, item.from]), [['file-schedule-bank', '2026-12-19', 'file']]);
  const fileOnlyRecurring = [spot('file-recurring-bank', {
    availability: status('2026-12-12', '2026-12-19'),
    recurringClosures: [{startMonthDay: '11-01', throughMonthDay: '03-31', reason: 'Winter closure.', checkedAt: '2026-12-12'}],
  })];
  const liveFileRecurring = spot('file-recurring-bank', {
    availability: {active: false, reason: 'Winter closure.', checkedAt: '2026-12-12'},
  });
  const fileRecurringBacklog = reviewBacklog({spots: [liveFileRecurring], records: {}, proposals: [], fileSpots: fileOnlyRecurring, today});
  assert.deepEqual(fileRecurringBacklog.due.map(item => [item.spotId, item.nextReviewAt, item.from]), [['file-recurring-bank', '2026-12-19', 'file']]);
});

test('proposal matching normalizes internalNote, blank optionals, whitespace, and daysOfWeek ordering', () => {
  const schedule = {
    startMonthDay: '11-01',
    throughMonthDay: '03-31',
    daysOfWeek: [5, 1, 5],
    reason: '  Winter closure.  ',
    checkedAt: '2026-12-12',
    internalNote: 'Proposal internal note hidden from visitors.',
    sourceUrls: [' https://example.gov/winter '],
  };
  const proposalAvail = {
    active: false,
    reason: ' Closed for maintenance. ',
    activeReason: '  ',
    reactivateAt: null,
    internalNote: 'Recheck park alerts page next week.',
    checkedAt: '2026-12-12',
    nextReviewAt: '2027-01-12',
    closureSchedules: [schedule],
    sourceUrls: [' https://example.gov/park '],
  };
  const liveAvail = {
    active: false,
    reason: 'Closed for maintenance.',
    checkedAt: '2026-12-12',
    nextReviewAt: '2027-01-12',
    closureSchedules: [{
      startMonthDay: '11-01',
      throughMonthDay: '03-31',
      daysOfWeek: [1, 5],
      reason: 'Winter closure.',
      checkedAt: '2026-12-12',
      sourceUrls: ['https://example.gov/winter'],
    }],
    sourceUrls: ['https://example.gov/park'],
  };
  const backlog = reviewBacklog({
    spots: [spot('norm-bank')],
    records: {'norm-bank': {...liveAvail, revision: 2}},
    proposals: [proposal('2026-12-12', [{spotId: 'norm-bank', expectedRevision: 1, availability: proposalAvail}])],
    today,
  });
  assert.equal(backlogIsClear(backlog), true);
  assert.equal(backlog.proposalRecords.applied, 1);
});

test('a spot with no water-quality record is listed as undated', () => {
  const backlog = reviewBacklog({spots: [spot('no-water-review', {waterQuality: undefined})], records: {}, proposals: [], today});
  assert.deepEqual(backlog.due.map(item => [item.spotId, item.kind, item.status]), [['no-water-review', 'waterQuality', 'undated']]);
});

test('a proposal for a spot with no shared record is compared with the governing file record during a closure', () => {
  const proposed = status('2026-12-12', '2027-01-02', 'The park road reopens after the holiday closure.');
  const closed = (id: string) => spot(id, {
    availability: {active: false, reason: 'Closed for the holidays.', checkedAt: '2026-12-12'},
    scheduledClosures: [{from: '2026-12-20', through: '2027-01-01'}],
  });
  const fileSpots = [
    spot('deployed', {availability: proposed}),
    spot('newer-file', {availability: status('2026-12-16', '2027-01-02')}),
    spot('older-file', {availability: status('2026-11-20', '2027-01-02')}),
  ];
  const records = ['deployed', 'newer-file', 'older-file'].map(spotId => ({spotId, expectedRevision: 0, availability: proposed}));
  const backlog = reviewBacklog({spots: fileSpots.map(item => closed(item.id)), records: {}, proposals: [proposal('2026-12-12', records)], fileSpots, today});
  assert.deepEqual(backlog.openProposals.map(item => [item.spotId, item.status]), [['older-file', 'pending']]);
  assert.deepEqual(backlog.proposalRecords, {applied: 1, replacedByLaterProposal: 0, supersededByLaterCheck: 1});
});

test('kinds limit what the check covers', () => {
  const spots = [spot('a-bank', {availability: status('2026-11-05', '2026-11-12'), stocking: {checkedAt: '2026-12-01', nextReviewAt: '2026-12-08'}})];
  const proposals = [proposal('2026-12-14', [{spotId: 'a-bank', expectedRevision: 0, availability: status('2026-11-05', '2027-01-14')}])];
  const stockingOnly = reviewBacklog({spots, records: {}, proposals, today, kinds: ['stocking']});
  assert.deepEqual([stockingOnly.due.map(item => item.kind), stockingOnly.openProposals.length], [['stocking'], 0]);
  assert.doesNotMatch(formatBacklog(stockingOnly), /Availability/);
  const withProposals = reviewBacklog({spots, records: {}, proposals, today, kinds: ['proposals']});
  assert.deepEqual([withProposals.due.length, withProposals.openProposals.length], [0, 1]);
});

test('proposal records are matched against the live records, whatever the file claims', () => {
  const checked = status('2026-12-04', '2027-01-04', 'Rechecked and unchanged.');
  const records: Record<string, SharedRecord> = {
    applied: shared(2, {...checked, reason: ' Rechecked and unchanged. '}),
    'later-check': shared(4, status('2026-12-16', '2027-01-16')),
    pending: shared(1, status('2026-11-05', '2026-11-12')),
    conflict: shared(5, status('2026-12-04', '2027-01-04', 'Another edit on the same day.')),
  };
  const older = {availability: status('2026-10-28', '2026-11-11')};
  const spots = [
    spot('applied'), spot('later-check'), spot('pending'), spot('conflict'),
    spot('new-row', older),
    spot('published', {availability: checked}),
    spot('newer-file-record', {availability: status('2026-12-12', '2027-04-24')}),
  ];
  const record = (spotId: string, expectedRevision: number) => ({spotId, expectedRevision, availability: checked});
  const proposals = [{file: 'data/availability-proposals-2026-12-04.json', data: {applied: true, records: [
    record('applied', 1), record('later-check', 3), record('pending', 1), record('conflict', 4),
    record('new-row', 0), record('published', 0), record('newer-file-record', 0),
  ]}}];
  const backlog = reviewBacklog({spots, records, proposals, today});
  assert.deepEqual(backlog.openProposals.map(item => [item.spotId, item.status, item.liveRevision]), [
    ['conflict', 'conflict', 5],
    ['new-row', 'pending', 0],
    ['pending', 'pending', 1],
  ]);
  assert.deepEqual(backlog.proposalRecords, {applied: 2, replacedByLaterProposal: 0, supersededByLaterCheck: 2});
  assert.match(formatBacklog(backlog), /live revision is 5; reconcile before applying/);
  assert.match(formatBacklog(backlog), /new-row  no shared record; recheck the spot and publish the result in data\/spots\.json/);
});

test('a later proposal for the same spot replaces an earlier one', () => {
  const older = {spotId: 'a-bank', expectedRevision: 1, availability: status('2026-11-27', '2026-12-04')};
  const newer = {spotId: 'a-bank', expectedRevision: 1, availability: status('2026-12-16', '2027-01-16')};
  const proposals = [proposal('2026-12-16', [newer]), proposal('2026-11-27', [older])];
  const pending = reviewBacklog({spots: [spot('a-bank')], records: {'a-bank': shared(1, status('2026-11-05', '2027-01-30'))}, proposals, today});
  assert.deepEqual(pending.openProposals.map(item => item.file), ['data/availability-proposals-2026-12-16.json']);
  assert.equal(pending.proposalRecords.replacedByLaterProposal, 1);
  const done = reviewBacklog({spots: [spot('a-bank')], records: {'a-bank': shared(2, newer.availability)}, proposals, today});
  assert.equal(backlogIsClear(done), true);
});

test('a malformed proposal stops the check', () => {
  assert.throws(
    () => reviewBacklog({spots: [], records: {}, proposals: [proposal('2026-12-21', [{spotId: 'a-bank'}])], today}),
    /record 0 needs spotId, expectedRevision and availability/,
  );
});

test('arguments are checked strictly', () => {
  assert.deepEqual(parseArguments(['--kinds', 'stocking', '--today', today, '--json']).kinds, ['stocking']);
  assert.throws(() => parseArguments(['--kinds=stocking']), /Unknown argument/);
  assert.throws(() => parseArguments(['--kinds']), /needs a value/);
  assert.throws(() => parseArguments(['--kinds', 'parking']), /Use --kinds/);
  assert.throws(() => parseArguments(['--today', '2026-13-45']), /Use --today/);
});

test('the command reports a failed read with exit code 2, also through a linked folder', () => {
  const scripts = fileURLToPath(new URL('../scripts/', import.meta.url));
  const linked = mkdtempSync(join(tmpdir(), 'review-backlog-'));
  const link = join(linked, 'scripts');
  try {
    symlinkSync(scripts, link, process.platform === 'win32' ? 'junction' : 'dir');
    for (const script of [join(scripts, 'check-review-backlog.ts'), join(link, 'check-review-backlog.ts')]) {
      const run = spawnSync(process.execPath, ['--experimental-strip-types', script, '--origin', 'http://127.0.0.1:9'], {encoding: 'utf8', windowsHide: true, timeout: 120_000});
      assert.equal(run.status, 2, `${script}: ${run.stderr}`);
      assert.match(run.stderr, /could not run/);
    }
  } finally {
    // Remove the link itself first, never through it, so the real scripts folder is untouched.
    try { unlinkSync(link); } catch { try { rmdirSync(link); } catch { /* not created */ } }
    rmdirSync(linked);
  }
});
