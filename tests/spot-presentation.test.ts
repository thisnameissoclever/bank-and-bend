import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Spot} from '@bank-and-bend/core/model';
import {
  accessPresentation,
  externalSourceUrl,
  fishingLicenseText,
  seasonPresentation,
  stockingEventPresentation,
  waterQualityLabel,
} from '../mobile/src/spot-presentation.ts';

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


test('stocking events retain their date, fish, size, status, and notes independently', () => {
  const event = {
    date: '2026-03-10', status: 'confirmed' as const, species: 'rainbow trout',
    quantity: 1200, size: 'legal size', sourceIds: [], notes: 'Agency report.',
  };
  assert.equal(stockingEventPresentation(event), 'Mar 10, 2026 · 1,200 rainbow trout · legal size · Confirmed delivery · Agency report.');
  assert.equal(
    stockingEventPresentation({...event, date: '2026-03-01', datePrecision: 'month', status: 'scheduled', quantity: null, size: null, notes: undefined}),
    'March 2026 · Rainbow trout · Quantity not reported · Scheduled',
  );
  assert.equal(
    stockingEventPresentation({...event, date: '2025-12-29', through: '2026-01-03', status: 'scheduled'}),
    'Dec 29, 2025 to Jan 3, 2026 · 1,200 rainbow trout · legal size · Scheduled · Agency report.',
  );
  assert.equal(
    stockingEventPresentation({...event, date: '2026-03-10', through: '2026-03-15', status: 'confirmed'}),
    'Mar 10 to 15, 2026 · 1,200 rainbow trout · legal size · Confirmed delivery · Agency report.',
  );
});
