import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import type {Spot} from '@bank-and-bend/core/model';
import {
  accessPresentation,
  externalSourceUrl,
  fishingLicenseText,
  seasonPresentation,
  sourceEvidence,
  stockingPresentation,
  stockingPlanningNotes,
  waterQualityLabel,
} from '../mobile/src/spot-presentation.ts';

test('source evidence keeps warnings and distinguishes missing imagery dates', () => {
  const evidence = 'Superseded audit from 2024-01-02. Coordinates read from map right-click menus; imagery capture date not shown. Warning: the bank may be closed.';
  assert.equal(sourceEvidence(evidence), 'Superseded audit from 2024-01-02. Imagery date unknown. Warning: the bank may be closed.');
  const otherEvidence = 'Coordinates read from a survey; imagery capture date not shown. Warning: footing is uncertain.';
  assert.equal(sourceEvidence(otherEvidence), otherEvidence);
});

test('mobile source descriptions retain facts and dates without transport errors', () => {
  const facts = 'Public park with bank access. The trail closes in winter.';
  assert.equal(sourceEvidence(facts + ' Agency search extracts were readable; direct page retrieval returned 403.'), facts + ' Based on a search excerpt.');
  assert.match(sourceEvidence('Direct page retrieval returned 403; indexed text was retrieved October 27.'), /October 27/);
  assert.match(sourceEvidence('Direct PDF retrieval returned 404; the indexed text supplies historical use context, not current access confirmation.'), /Current access remains unconfirmed/);
  assert.equal(sourceEvidence('The trail starts at mile 403. Call the district before entering.'), 'The trail starts at mile 403. Call the district before entering.');
  const spots = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[];
  for (const spot of spots) {
    const evidence = [
      ...spot.sources.map(source => source.supports),
      ...(spot.accessAudit?.findings ?? []),
      ...spot.unknowns,
      ...Object.values(spot.scoreReasons),
    ];
    for (const note of evidence) {
      if (!note) continue;
      const text = sourceEvidence(note);
      assert.doesNotMatch(text, /\b(?:HTTP\s*|returned\s*)[45]\d{2}\b|retrieval (?:blocked|failed|was restricted)|automated retrieval|direct page retrieval succeeds|direct retrieval still ends|failed to retrieve|browser rendering succeeded|could not be retrieved separately/i, spot.id + ' / ' + text);
      assert.ok(text.trim(), spot.id + ' / ' + note);
    }
  }
});

test('source wording preserves dated facts while describing unavailable pages plainly', () => {
  assert.equal(sourceEvidence('Direct retrieval was restricted; indexed agency text was available.'), 'Based on a search excerpt.');
  assert.equal(sourceEvidence('The 2026 rate-sheet DOCX was unreadable through web extraction and direct retrieval returned403; a separate charge for bank-only visitors was not established.'),
    'The 2026 rate sheet was unavailable. A separate fee for bank fishing remains unconfirmed.');
  assert.equal(sourceEvidence('November 6 direct retrieval still ends July 20, 2010: anatoxin-a 0.060 and microcystin 0.211 micrograms/L. These historical samples do not establish current clearance.'),
    'As of November 6, the latest sample was from July 20, 2010. Anatoxin-a 0.060 and microcystin 0.211 micrograms/L. These historical samples do not establish current clearance.');
  assert.equal(sourceEvidence('Wind on the exposed lake and nearshore weeds can restrict control and retrieval.'),
    'Wind on the exposed lake and nearshore weeds can restrict control and retrieval.');
  assert.equal(sourceEvidence('November 13 retrieval still lists September 22 as the latest sample: anatoxin-a below detection and microcystin 0.400 micrograms/L, both below recreational guidance.'),
    'As of November 13, the latest sample was from September 22. Anatoxin-a below detection and microcystin 0.400 micrograms/L, both below recreational guidance.');
});

test('spot pages keep the research log out of the public source list', () => {
  for (const file of ['SpotOverview', 'SpotDetails', 'ScoreDetails']) {
    const view = readFileSync(new URL(`../mobile/src/${file}.tsx`, import.meta.url), 'utf8');
    assert.doesNotMatch(view, /\bresearchLog\b/, file);
  }
});

test('source summaries distinguish excerpts, area coordinates, and unconfirmed access', () => {
  assert.equal(sourceEvidence('Direct State Parks alert-index retrieval returned HTTP403, so that full live index could not be inspected.'),
    'The full list of current State Parks alerts was unavailable.');
  assert.equal(sourceEvidence('Indexed excerpt was available; direct old and new document URLs failed to retrieve.'), 'Only a search excerpt was available.');
  const park = 'Public park operated by the Army Corps of Engineers; good walking access around the lake; rainbow trout stocking.';
  assert.equal(sourceEvidence(park + ' Agency search extracts were readable; direct page retrieval returned 403.'),
    park + ' Based on a search excerpt.');
  const fish = 'October 27 delivery: 4,000 rainbow trout at 2.6 fish per pound.';
  const caution = 'Stocking does not establish the bank route.';
  assert.equal(sourceEvidence(fish + ' The current indexed WDFW table was read October 31; a separate direct page open returned HTTP 403. ' + caution),
    fish + ' Checked a search excerpt from the WDFW table on October 31. ' + caution);
  const area = 'It is not a verified fishing platform or route endpoint. Area identity only.';
  assert.equal(sourceEvidence(area + ' Oregon Hikers text and feature coordinate were available in indexed search; direct page fetch returned 403.'),
    area + ' An Oregon Hikers excerpt included coordinates for the island.');
  assert.equal(sourceEvidence('Fresh retrieval failed HTTP 502; home page timed out. No current bank-access conclusion is drawn from the failed retrieval.'),
    'The marina map and home page were unavailable. Current bank access remains unconfirmed.');
});

test('only external HTTP and HTTPS source addresses are offered as links', () => {
  assert.equal(externalSourceUrl('https://example.org/report'), 'https://example.org/report');
  assert.equal(externalSourceUrl('http://example.org'), 'http://example.org/');
  assert.equal(externalSourceUrl('https://example.org', 'observed route estimate'), null);
  for (const value of ['', 'Observation', '/internal', 'javascript:alert(1)', 'file:///tmp/test'])
    assert.equal(externalSourceUrl(value), null);
});
test('water review labels distinguish consumption limits and algae', () => {
  const base = {
    status: 'active' as const,
    summary: '',
    checkedAt: '2026-01-01',
    nextReviewAt: '2026-02-01',
    nextReviewAction: '',
    sourceIds: [],
  };
  assert.equal(waterQualityLabel({...base, category: 'fish-consumption'}), 'Fish consumption limits');
  assert.equal(
    waterQualityLabel({...base, category: 'cyanobacteria', status: 'caution'}),
    'Algae caution',
  );
  assert.equal(waterQualityLabel({...base, status: 'unavailable'}), 'Advisory status unavailable');
});

test('supported approximate pins retain distinct notes without repeating directions', () => {
  const spot = {
    walk: {description: 'Walk the path'},
    accessNotes: 'Walk the path',
    accessAudit: {status: 'supported', routeVerified: true, parkingVerified: true, fishingVerified: true},
    parking: {lat: 1, lng: 2, label: 'Lot entrance', confidence: 'approximate', notes: 'Walk the path'},
    fishing: {lat: 1, lng: 2, label: 'Bank opening', confidence: 'exact', notes: 'Uneven footing'},
  } as unknown as Spot;
  const data = accessPresentation(spot);
  assert.deepEqual(data.directions, ['Walk the path']);
  assert.deepEqual(data.pins, [
    {letter: 'P', label: 'Lot entrance', notes: '', approximate: true},
    {letter: 'F', label: 'Bank opening', notes: 'Uneven footing', approximate: false},
  ]);
});
test('license language follows private paid and Oregon website rules', () => {
  const base = {
    state: 'OR',
    species: ['trout'],
    seasonNotes: '',
    retentionNotes: '',
    fishingBackground: '',
  } as unknown as Spot;
  assert.match(
    fishingLicenseText({...base, paidFishing: {licenseRequired: false} as Spot['paidFishing']})!,
    /^No state fishing license/,
  );
  assert.match(
    fishingLicenseText({...base, paidFishing: {} as Spot['paidFishing']})!,
    /^Confirm fishing-license/,
  );
  assert.match(fishingLicenseText(base)!, /^Oregon fishing license/);
  assert.equal(fishingLicenseText({...base, seasonNotes: 'A fishing license is required.'}), null);
});
test('seasonal display distinguishes active and expired override from monthly profile', () => {
  const spot = {
    seasonality: {
      monthlyScores: Array(12).fill(5),
      rationale: 'Typical season.',
      sourceIds: ['profile'],
      reviewedAt: '2026-01-01',
    },
    seasonalOverride: {
      score: 8,
      from: '2026-06-01',
      through: '2026-06-10',
      reason: 'Recent delivery.',
      sourceIds: ['event'],
      checkedAt: '2026-06-01',
    },
  };
  const active = seasonPresentation(spot, '2026-06-05');
  assert.equal(active.assessment.basis, 'recent');
  assert.equal(active.assessment.through, '2026-06-10');
  assert.equal(active.profile?.rationale, 'Typical season.');
  assert.equal(active.currentMonth, 5);
  const expired = seasonPresentation(spot, '2026-06-11');
  assert.equal(expired.assessment.basis, 'calendar');
  assert.equal(expired.assessment.reason, 'Typical season.');
  assert.equal(expired.months[5], 5);
});


test('stocking presentation uses monthly plans and same-water plan sources', () => {
  const review = {waterbody: 'Test lake', status: 'confirmed-record', summary: '', checkedAt: '2026-12-12', nextReviewAt: '2026-12-19', sourceIds: [], events: [
    {date: '2026-11-20', status: 'confirmed', species: 'rainbow trout', quantity: 1000, size: '0.8 fish per pound, approximately 1.25 lb each; legals', fishPerPound: 0.8, lifeStage: 'Legals', sourceIds: []},
    {date: '2026-11-01', through: '2026-12-31', status: 'scheduled', species: 'rainbow trout', quantity: null, size: 'catchable rainbow', sourceIds: []},
  ]};
  const spot = {state: 'WA', stocking: review, sources: []} as unknown as Spot;
  const display = stockingPresentation(spot, [spot], '2026-12-23')!;
  assert.ok(display.lastCatchable && typeof display.lastCatchable === 'object');
  assert.match(display.lastCatchable.rows[0].detail, /legal-size.*1.25 lb/);
  assert.ok(display.planned && typeof display.planned === 'object');
  assert.equal(display.planned.dateText, 'Now through Dec 31');
  const noEvents = {...spot, stocking: {...spot.stocking!, events: []}};
  assert.equal(stockingPresentation(noEvents, [noEvents, spot], '2026-12-23')!.planned, 'none-announced');
});

test('stocking presentation keeps overlapping agency office plans separate', () => {
  const plan = {date: '2027-05-17', through: '2027-05-21', status: 'scheduled', species: 'rainbow trout', size: 'legal-size', sourceIds: []};
  const spot = {state: 'OR', sources: [], stocking: {waterbody: 'Test lake', status: 'schedule-only', summary: '', checkedAt: '2026-12-12', nextReviewAt: '2026-12-19', sourceIds: [], events: [
    {...plan, quantity: 2100, notes: 'ODFW office: Clackamas. Entries may overlap.'},
    {...plan, quantity: 1400, notes: 'Entries may overlap.'},
  ]}} as unknown as Spot;
  const planned = stockingPresentation(spot, [spot], '2026-12-23')!.planned;
  assert.ok(planned && typeof planned === 'object');
  assert.deepEqual(planned.rows.map(row => row.office), ['Listed by ODFW Clackamas', 'Listed by ODFW']);
});

test('planning notes retain distinct allocation facts once for current and later plans', () => {
  const plan = {date: '2027-05-01', through: '2027-05-31', status: 'scheduled', species: 'rainbow trout', quantity: null, size: 'catchable', sourceIds: []};
  const note = 'Fish averaging 1.25 lb are allocated across two windows. The remaining share is unspecified. Delivery dates have not been announced.';
  const spot = {stocking: {events: [
    {...plan, notes: note}, {...plan, notes: note.toUpperCase().replace('ACROSS TWO', 'ACROSS   TWO')},
    {...plan, date: '2026-01-01', through: '2026-01-31', notes: 'Past allocation.'},
    {...plan, notes: 'Delivery dates have not been announced.'},
    {...plan, notes: 'ODFW office: Clackamas. Clackamas lists 2,335 legal-size trout. The entries may overlap. The combined quantity is unknown.'},
    {...plan, notes: 'ODFW office: N Willamette Watershed District. N Willamette lists 4,000 legal-size trout. The entries may overlap. The combined quantity is unknown.'},
    {...plan, notes: 'The remaining quantity and any delivery date are unknown.'},
  ]}} as unknown as Spot;
  assert.deepEqual(stockingPlanningNotes(spot, '2026-12-23'), [
    'Fish averaging 1.25 lb are allocated across two windows.',
    'The remaining share is unspecified.',
    'The entries may overlap.',
    'The combined quantity is unknown.',
    'The remaining quantity and any delivery date are unknown.',
  ]);
});
