import {test} from 'node:test';
import assert from 'node:assert/strict';
import {firstFailedCard, leaveDecision} from '../mobile/src/unsaved-guard.ts';

test('leaving with nothing to save goes ahead when idle', () => {
 assert.equal(leaveDecision({dirty: false, busy: false}), 'proceed');
 assert.equal(leaveDecision({dirty: false, busy: true}), 'ignore');
});

test('leaving with unsaved changes asks first', () => {
 assert.equal(leaveDecision({dirty: true, busy: false}), 'prompt');
});

test('leaving with unsaved changes during a save or location request is ignored', () => {
 assert.equal(leaveDecision({dirty: true, busy: true}), 'ignore');
});

test('a save with no failures reports no card', () => {
 assert.equal(firstFailedCard({}), null);
 assert.equal(firstFailedCard({spacing: true, favorites: true, nearby: true, refresh: true}), null);
});

test('a failed save reports the failing card', () => {
 assert.equal(firstFailedCard({favorites: true, refresh: false}), 'refresh');
});

test('several failed saves report the card highest on the screen', () => {
 assert.equal(firstFailedCard({refresh: false, nearby: false, favorites: true}), 'refresh');
 assert.equal(firstFailedCard({refresh: false, nearby: false, favorites: false}), 'refresh');
 assert.equal(firstFailedCard({spacing: false, refresh: false, favorites: false, nearby: false}), 'spacing');
 assert.equal(firstFailedCard({favorites: false, nearby: false}), 'favorites');
});
