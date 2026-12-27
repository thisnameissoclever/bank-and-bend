import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineTracker, netInfoConnection} from '../mobile/src/offline-tracker.ts';
import type {RefreshResult} from '../mobile/src/offline-tracker.ts';

const unreachable: RefreshResult = {status: 'refresh-error', unreachable: true};
const serverError: RefreshResult = {status: 'refresh-error', unreachable: false};
const success: RefreshResult = {status: 'unchanged', unreachable: false};
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

// Requests stay open until a test answers them, and timers run only when a test fires them.
function harness() {
 const requests: ((result: RefreshResult) => void)[] = [];
 const marks: boolean[] = [];
 const timers: {run: () => void; ms: number; cleared: boolean}[] = [];
 const state = {active: true, refreshed: 0, failure: null as Error | null};
 // Like the catalog cache, concurrent callers share one request.
 let shared: Promise<RefreshResult> | null = null;
 const tracker = createOfflineTracker({
  refresh: () => state.failure ? Promise.reject(state.failure) : shared ??= new Promise<RefreshResult>(resolve => requests.push(result => { shared = null; resolve(result); })),
  onRefreshed: () => { state.refreshed++; },
  setOffline: value => { marks.push(value); },
  isActive: () => state.active,
  setTimer: (run, ms) => timers.push({run, ms, cleared: false}) - 1,
  clearTimer: handle => { timers[handle as number].cleared = true; },
 });
 const answer = async (result: RefreshResult) => { requests.at(-1)!(result); await settle(); };
 const finish = async (result: RefreshResult) => { const done = tracker.refresh(); await answer(result); await done; };
 const fire = async () => { const timer = timers.at(-1)!; timer.cleared = true; timer.run(); await settle(); };
 const pending = () => timers.filter(timer => !timer.cleared).length;
 return {tracker, requests, marks, timers, state, answer, finish, fire, pending};
}

test('marks offline and schedules one retry when the server is unreachable', async () => {
 const h = harness();
 await h.finish(unreachable);
 assert.deepEqual(h.marks, [true]);
 assert.equal(h.pending(), 1);
 assert.equal(h.timers[0].ms, 30000);
 assert.equal(h.state.refreshed, 1);
});

test('clears offline when the retry succeeds and leaves no timer', async () => {
 const h = harness();
 await h.finish(unreachable);
 await h.fire();
 assert.equal(h.requests.length, 2);
 await h.answer(success);
 assert.deepEqual(h.marks, [true, false]);
 assert.equal(h.pending(), 0);
});

test('cancels the pending retry when another refresh succeeds', async () => {
 const h = harness();
 await h.finish(unreachable);
 await h.finish({status: 'updated', unreachable: false});
 assert.equal(h.pending(), 0);
});

test('keeps exactly one timer across repeated failures', async () => {
 const h = harness();
 await h.finish(unreachable);
 await h.finish(unreachable);
 assert.equal(h.timers.length, 1);
 await h.fire();
 await h.answer(unreachable);
 assert.equal(h.timers.length, 2);
 assert.equal(h.pending(), 1);
});

test('does not request anything when the retry fires while the app is not active', async () => {
 const h = harness();
 await h.finish(unreachable);
 h.state.active = false;
 await h.fire();
 assert.equal(h.requests.length, 1);
});

test('clears stale offline when a reached server answers with an error while retaining retry', async () => {
 const h = harness();
 await h.finish(serverError);
 assert.deepEqual(h.marks, [false]);
 assert.equal(h.pending(), 0);
 await h.finish(unreachable);
 await h.finish(serverError);
 assert.deepEqual(h.marks, [false, true, false]);
 assert.equal(h.pending(), 1);
});

test('schedules another retry after one that ends in a server error', async () => {
 const h = harness();
 await h.finish(unreachable);
 await h.fire();
 await h.answer(serverError);
 assert.equal(h.pending(), 1);
 assert.deepEqual(h.marks, [true, false]);
});

test('schedules another retry after one that throws', async () => {
 const h = harness();
 await h.finish(unreachable);
 h.state.failure = new Error('refresh threw');
 await h.fire();
 assert.equal(h.pending(), 1);
 assert.deepEqual(h.marks, [true]);
});

test('keeps retrying when the connection becomes unknown while marked offline', async () => {
 const h = harness();
 h.tracker.connectionChanged(true);
 await h.answer(success);
 await h.finish(unreachable);
 h.tracker.connectionChanged(null);
 assert.equal(h.pending(), 1);
 await h.fire();
 await h.answer(success);
 assert.equal(h.marks.at(-1), false);
 assert.equal(h.pending(), 0);
});

test('stays offline with no retry while the device reports no connection', async () => {
 const h = harness();
 await h.finish(unreachable);
 h.tracker.connectionChanged(false);
 h.tracker.connectionChanged(false);
 assert.deepEqual(h.marks, [true, true]);
 assert.equal(h.tracker.connection(), false);
 assert.equal(h.pending(), 0);
 await h.finish(success);
 await h.finish(unreachable);
 assert.equal(h.marks.includes(false), false);
 assert.equal(h.pending(), 0);
});

test('does not retry for a mark that a lost connection now explains', async () => {
 const h = harness();
 await h.finish(unreachable);
 h.tracker.connectionChanged(false);
 h.tracker.connectionChanged(null);
 assert.equal(h.pending(), 0);
});

test('asks once more when a request shared from before a reconnect fails', async () => {
 const h = harness();
 const older = h.tracker.refresh();
 h.tracker.connectionChanged(true);
 const third = h.tracker.refresh();
 assert.equal(h.requests.length, 1);
 await h.answer(unreachable);
 assert.equal(h.requests.length, 2);
 await h.answer(success);
 await Promise.all([older, third]);
 assert.equal(h.requests.length, 2);
 assert.equal(h.marks.includes(true), false);
 assert.equal(h.pending(), 0);
});

test('marks offline when the fresh request after a shared failure also fails', async () => {
 const h = harness();
 void h.tracker.refresh();
 h.tracker.connectionChanged(true);
 await h.answer(unreachable);
 await h.answer(unreachable);
 assert.equal(h.requests.length, 2);
 assert.equal(h.marks.at(-1), true);
 assert.equal(h.pending(), 1);
});

test('asks again after a second reconnect overtakes the fresh request', async () => {
 const h = harness();
 void h.tracker.refresh();
 h.tracker.connectionChanged(true);
 await h.answer(unreachable);
 h.tracker.connectionChanged(null);
 h.tracker.connectionChanged(true);
 await h.answer(unreachable);
 assert.equal(h.requests.length, 3);
 assert.equal(h.marks.includes(true), false);
});

test('ignores a result from before a connection change', async () => {
 const h = harness();
 h.tracker.connectionChanged(true);
 await h.answer(success);
 const done = h.tracker.refresh();
 h.tracker.connectionChanged(null);
 await h.answer(unreachable);
 await done;
 assert.deepEqual(h.marks, [false, false]);
 assert.equal(h.pending(), 0);
 assert.equal(h.state.refreshed, 2);
 assert.equal(h.requests.length, 2);
});

test('cancels the timer and ignores later results after dispose', async () => {
 const h = harness();
 await h.finish(unreachable);
 const done = h.tracker.refresh();
 h.tracker.dispose();
 assert.equal(h.pending(), 0);
 await h.answer(success);
 await done;
 await h.fire();
 h.tracker.connectionChanged(false);
 await h.tracker.refresh();
 assert.deepEqual(h.marks, [true]);
 assert.equal(h.requests.length, 2);
});

test('maps only a disconnected device to a hard disconnect', () => {
 for (const isInternetReachable of [true, false, null]) {
  assert.equal(netInfoConnection({isConnected: false, isInternetReachable}), false);
  assert.equal(netInfoConnection({isConnected: true, isInternetReachable}), true);
  assert.equal(netInfoConnection({isConnected: null, isInternetReachable}), null);
 }
});

test('probes an unvalidated connection once and accepts a successful response', async () => {
 const h = harness();
 h.tracker.connectionChanged(false);
 h.tracker.connectionChanged(true, true);
 h.tracker.connectionChanged(true, true);
 assert.equal(h.requests.length, 1); assert.equal(h.marks.at(-1), true);
 await h.answer(success);
 assert.equal(h.marks.at(-1), false); assert.equal(h.pending(), 0);
});

test('retries an unvalidated connection after a real network failure', async () => {
 const h = harness();
 h.tracker.connectionChanged(true, true);
 await h.answer(unreachable);
 h.tracker.connectionChanged(true, true);
 assert.equal(h.requests.length, 1); assert.equal(h.marks.at(-1), true); assert.equal(h.pending(), 1);
 await h.fire(); await h.answer(success);
 assert.equal(h.marks.at(-1), false); assert.equal(h.pending(), 0);
});

test('checks again when a connected network becomes unvalidated during an old request', async () => {
 const h = harness();
 h.tracker.connectionChanged(true);
 h.tracker.connectionChanged(true, true);
 h.tracker.connectionChanged(true, true);
 assert.equal(h.requests.length, 1);
 await h.answer(success);
 assert.equal(h.requests.length, 2);
 await h.answer(unreachable);
 assert.equal(h.marks.at(-1), true); assert.equal(h.pending(), 1);
});

test('ignores the unvalidated probe after a real disconnect', async () => {
 const h = harness();
 h.tracker.connectionChanged(true, true);
 h.tracker.connectionChanged(false);
 await h.answer(success);
 assert.equal(h.marks.at(-1), true); assert.equal(h.pending(), 0); assert.equal(h.tracker.connection(), false);
});

test('keeps retrying after a reached server error until the catalog refresh succeeds', async () => {
 const h = harness();
 h.tracker.connectionChanged(true, true);
 await h.answer(unreachable);
 await h.fire(); await h.answer(serverError);
 assert.equal(h.marks.at(-1), false); assert.equal(h.pending(), 1);
 await h.fire(); await h.answer(success);
 assert.equal(h.pending(), 0); assert.equal(h.requests.length, 3);
});

test('clears a hard disconnect after an unvalidated network reaches the server', async () => {
 const h = harness();
 h.tracker.connectionChanged(false);
 h.tracker.connectionChanged(true, true);
 await h.answer(serverError);
 assert.deepEqual(h.marks, [true, false]);
});
