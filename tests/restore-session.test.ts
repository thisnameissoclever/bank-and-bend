import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createSessionRestorer, type RestoreOutcome} from '../mobile/src/restore-session.ts';

const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('retries a transient failure on reconnect and commits once', async () => {
  let calls = 0;
  const committed: string[] = [];
  const restorer = createSessionRestorer<string>({
    async attempt() { calls++; return calls === 1 ? {kind: 'retry'} : {kind: 'success', value: 'account'}; },
    commit(result) { committed.push(result.kind); },
  });
  restorer.request();
  await flush();
  assert.deepEqual(committed, []);
  restorer.request();
  await flush();
  restorer.request();
  assert.equal(calls, 2);
  assert.deepEqual(committed, ['success']);
});

test('coalesces events and ignores an old result during sign-in', async () => {
  let resolve!: (result: RestoreOutcome<string>) => void;
  let calls = 0;
  const committed: string[] = [];
  const restorer = createSessionRestorer<string>({
    attempt() { calls++; return calls === 1 ? new Promise(r => { resolve = r; }) : Promise.resolve({kind: 'retry'}); },
    commit(result) { committed.push(result.kind); },
  });
  restorer.request();
  restorer.request();
  restorer.request();
  const resume = restorer.suspend();
  resolve({kind: 'success', value: 'old'});
  await flush();
  assert.equal(calls, 1);
  assert.deepEqual(committed, []);
  resume();
  await flush();
  assert.equal(calls, 2);
});

test('only definitive invalidity commits removal, and disposal rejects late results', async () => {
  const kinds: string[] = [];
  const invalid = createSessionRestorer<string>({attempt: async () => ({kind: 'invalid'}), commit: outcome => kinds.push(outcome.kind)});
  invalid.request();
  await flush();
  assert.deepEqual(kinds, ['invalid']);
  let resolve!: (result: RestoreOutcome<string>) => void;
  const late = createSessionRestorer<string>({attempt: () => new Promise(r => { resolve = r; }), commit: outcome => kinds.push(outcome.kind)});
  late.request();
  late.stop();
  resolve({kind: 'success', value: 'old'});
  await flush();
  assert.deepEqual(kinds, ['invalid']);
});
