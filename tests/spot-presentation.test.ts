import {test} from 'node:test';
import assert from 'node:assert/strict';
import {externalSourceUrl, waterQualityLabel} from '../mobile/src/spot-presentation.ts';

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
