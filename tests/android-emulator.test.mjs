import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { claimPhysical, holdEmulator, main, releasePhysical } from '../scripts/android-emulator.mjs';

const require = createRequire(import.meta.url);
const sessionEnv = { CODEX_THREAD_ID: 'bank-session' };
const free = async () => ({ emulator: { running: false, indeterminate: false, serials: [] } });
const running = async () => ({ emulator: { running: true, indeterminate: false, serials: ['emulator-5554'] } });
const noLog = () => {};
const noClaim = async () => false;
const marker = (root, id, suffix) => path.join(root, '.local-build', `hold-${id}.${suffix}`);
const queue = async (_options, run) => run({ ticket: 'test-ticket' });

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'bank-emulator-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function stopFromSleep(root, id, observe = () => {}) {
  const record = JSON.parse(await readFile(marker(root, id, 'start'), 'utf8'));
  await observe(record);
  await writeFile(marker(root, id, `stop-${record.nonce}`), '');
}

function fakeGuard(events, extra = {}) {
  return async ({ action, ...options }) => {
    events.push(action);
    if (action === 'assert') throw new Error('Refusing emulator mutation: this session has no matching ownership record.');
    if (extra[action]) await extra[action](options);
    return { automated: true };
  };
}

test('the marker appears only after the queue grants a slot and ownership is claimed, then stop releases it', async (t) => {
  const root = await fixture(t);
  const events = [];
  let inQueue = false;
  const guard = fakeGuard(events, { start: async () => {
    assert.equal(inQueue, true);
    await assert.rejects(readFile(marker(root, 'one', 'start')));
  }});
  await holdEmulator({ id: 'one', root, env: sessionEnv, guardLaunchOwnership: guard, probe: free, hasExistingClaim: noClaim, log: noLog,
    withHeavyRunSlot: async (_options, run) => {
      await assert.rejects(readFile(marker(root, 'one', 'start')));
      inQueue = true;
      try { return await run({ ticket: 'test-ticket' }); } finally { inQueue = false; }
    },
    sleep: () => stopFromSleep(root, 'one', (record) => {
      assert.equal(inQueue, true);
      assert.ok(events.includes('start'));
      assert.equal(record.sessionId, sessionEnv.CODEX_THREAD_ID);
      assert.ok(record.nonce);
    }),
  });
  assert.deepEqual(events.filter((event) => event !== 'assert'), ['start', 'release']);
});

test('an unrelated stop signal cannot end another hold', async (t) => {
  const root = await fixture(t);
  const events = [];
  let sleeps = 0;
  await holdEmulator({ id: 'signal', root, env: sessionEnv, guardLaunchOwnership: fakeGuard(events),
    probe: free, hasExistingClaim: noClaim, log: noLog, withHeavyRunSlot: queue,
    sleep: async () => {
      sleeps += 1;
      if (sleeps === 1) {
        await writeFile(marker(root, 'signal', 'stop-00000000000000000000000000000000'), '');
      } else {
        assert.equal(events.includes('release'), false);
        await stopFromSleep(root, 'signal');
      }
    },
  });
  assert.equal(sleeps, 2);
  assert.equal(events.includes('release'), true);
});

test('a queue refusal never claims ownership or writes a start marker', async (t) => {
  const root = await fixture(t);
  const events = [];
  await assert.rejects(holdEmulator({ id: 'denied', root, env: sessionEnv, guardLaunchOwnership: fakeGuard(events),
    probe: free, hasExistingClaim: noClaim, log: noLog, withHeavyRunSlot: async () => { throw new Error('queue denied'); } }), /queue denied/);
  assert.equal(events.includes('start'), false);
  await assert.rejects(readFile(marker(root, 'denied', 'start')));
  await assert.rejects(holdEmulator({ id: 'unqueued', root, env: sessionEnv, guardLaunchOwnership: fakeGuard(events),
    probe: free, hasExistingClaim: noClaim, log: noLog, withHeavyRunSlot: async (_options, run) => run({ unqueued: true }) }), /queue/i);
  assert.equal(events.includes('start'), false);
});

test('a failed start marker releases the claim', async (t) => {
  const root = await fixture(t);
  const events = [];
  const guard = fakeGuard(events, { start: async () => {
    await mkdir(path.dirname(marker(root, 'bad-marker', 'start')), { recursive: true });
    await mkdir(marker(root, 'bad-marker', 'start'));
  }});
  await assert.rejects(holdEmulator({ id: 'bad-marker', root, env: sessionEnv, guardLaunchOwnership: guard,
    probe: free, hasExistingClaim: noClaim, log: noLog, withHeavyRunSlot: queue }));
  assert.deepEqual(events.filter((event) => event !== 'assert'), ['start', 'release']);
});

test('missing session and invalid identifiers cannot claim the emulator', async (t) => {
  const root = await fixture(t);
  for (const [id, env] of [['valid', {}], ['../escape', sessionEnv], ['', sessionEnv]]) {
    const events = [];
    await assert.rejects(holdEmulator({ id, root, env, guardLaunchOwnership: fakeGuard(events),
      probe: free, hasExistingClaim: noClaim, log: noLog, withHeavyRunSlot: queue }));
    assert.equal(events.includes('start'), false);
  }
});

test('a refused ownership claim never writes a start marker', async (t) => {
  const root = await fixture(t);
  const events = [];
  await assert.rejects(holdEmulator({ id: 'blocked', root, env: sessionEnv, probe: free, hasExistingClaim: noClaim, log: noLog,
    withHeavyRunSlot: queue, guardLaunchOwnership: fakeGuard(events, { start: () => { throw new Error('foreign owner'); } }) }), /foreign owner/);
  await assert.rejects(readFile(marker(root, 'blocked', 'start')));
  assert.equal(events.includes('release'), false);
});

for (const deadlineReached of [false, true]) {
  test(deadlineReached ? 'deadline drops the queue but retains a running emulator claim' : 'early stop retains queue and claim until shutdown',
    { skip: !process.env.STFUAI_MOBILE_ROOT && 'STFUAI_MOBILE_ROOT is not configured' }, async (t) => {
      const root = await fixture(t);
      const mobileRoot = process.env.STFUAI_MOBILE_ROOT;
      const { guardLaunchOwnership } = require(path.join(mobileRoot, 'scripts', 'device-launch-ownership.js'));
      const owner = require(path.join(mobileRoot, 'scripts', 'dev-device-owner.js'));
      const env = { ...sessionEnv, STFUAI_MOBILE_ROOT: mobileRoot, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'private-owner.json') };
      const foreignEnv = { ...env, CODEX_THREAD_ID: 'foreign-session' };
      let activeQueue = false;
      let time = 0;
      let sleeps = 0;
      let isRunning = false;
      const probe = () => isRunning ? running() : free();
      const queued = async (_options, run) => {
        activeQueue = true;
        try { return await run({ ticket: 'test-ticket' }); } finally { activeQueue = false; }
      };
      const hold = holdEmulator({ id: 'stop-running', root, env, withHeavyRunSlot: queued,
        guardLaunchOwnership, probe, now: () => time, log: noLog,
        sleep: async () => {
          sleeps += 1;
          assert.ok(sleeps <= 2, 'unexpected repeated sleep');
          assert.equal(activeQueue, true);
          if (sleeps === 1) {
            isRunning = true;
            await stopFromSleep(root, 'stop-running');
          } else {
            assert.equal(owner.readRecord({ env, strict: true }).resources.emulator.sessionId, env.CODEX_THREAD_ID);
            await assert.rejects(guardLaunchOwnership({ resource: 'emulator', action: 'start', projectRoot: mobileRoot,
              env: foreignEnv, probe: running }), /Refusing|ownership/i);
            if (deadlineReached) time = 22 * 60 * 1000;
            else isRunning = false;
          }
        },
      });
      if (deadlineReached) {
        await assert.rejects(hold, /ownership remains held|shutdown has not been confirmed/i);
        assert.equal(activeQueue, false);
        assert.equal(time, 22 * 60 * 1000);
        assert.equal(owner.readRecord({ env, strict: true }).resources.emulator.sessionId, env.CODEX_THREAD_ID);
        await assert.rejects(guardLaunchOwnership({ resource: 'emulator', action: 'start', projectRoot: mobileRoot,
          env: foreignEnv, probe: running }), /Refusing|ownership/i);
        await guardLaunchOwnership({ resource: 'emulator', action: 'release', projectRoot: root, env, probe: free });
      } else {
        await hold;
        assert.equal(activeQueue, false);
        assert.equal(owner.readRecord({ env, strict: true }).resources.emulator, null);
      }
      assert.equal(sleeps, 2);
    });
}

test('an unavailable probe retains the queue and claim until shutdown is confirmed',
  { skip: !process.env.STFUAI_MOBILE_ROOT && 'STFUAI_MOBILE_ROOT is not configured' }, async (t) => {
    const root = await fixture(t);
    const mobileRoot = process.env.STFUAI_MOBILE_ROOT;
    const { guardLaunchOwnership } = require(path.join(mobileRoot, 'scripts', 'device-launch-ownership.js'));
    const owner = require(path.join(mobileRoot, 'scripts', 'dev-device-owner.js'));
    const env = { ...sessionEnv, STFUAI_MOBILE_ROOT: mobileRoot, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'private-owner.json') };
    let queued = false;
    let sleeps = 0;
    let unavailable = false;
    const probe = async () => {
      if (unavailable) throw new Error('probe unavailable');
      return free();
    };
    await holdEmulator({ id: 'probe-error', root, env, guardLaunchOwnership, probe, log: noLog,
      withHeavyRunSlot: async (_options, run) => {
        queued = true;
        try { return await run({ ticket: 'test-ticket' }); } finally { queued = false; }
      },
      sleep: async () => {
        sleeps += 1;
        assert.ok(sleeps <= 2, 'unexpected repeated sleep');
        if (sleeps === 1) {
          unavailable = true;
          await stopFromSleep(root, 'probe-error');
        } else {
          assert.equal(queued, true);
          assert.equal(owner.readRecord({ env, strict: true }).resources.emulator.sessionId, env.CODEX_THREAD_ID);
          unavailable = false;
        }
      },
    });
    assert.equal(sleeps, 2);
    assert.equal(queued, false);
    assert.equal(owner.readRecord({ env, strict: true }).resources.emulator, null);
  });

test('interoperates with the actual STFUAI ownership guard in both directions', { skip: !process.env.STFUAI_MOBILE_ROOT && 'STFUAI_MOBILE_ROOT is not configured' }, async (t) => {
  const root = await fixture(t);
  const mobileRoot = process.env.STFUAI_MOBILE_ROOT;
  const { guardLaunchOwnership } = require(path.join(mobileRoot, 'scripts', 'device-launch-ownership.js'));
  const owner = require(path.join(mobileRoot, 'scripts', 'dev-device-owner.js'));
  const env = { ...sessionEnv, STFUAI_MOBILE_ROOT: mobileRoot, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'private-owner.json') };
  const foreignEnv = { ...env, CODEX_THREAD_ID: 'mobile-session' };
  const mobile = (action, probe = free) => guardLaunchOwnership({ resource: 'emulator', action, projectRoot: mobileRoot, env: foreignEnv, probe });
  const record = () => owner.readRecord({ env, strict: true }).resources.emulator;

  // A mobile start holds the boot window even while the probe reports vacancy.
  await mobile('start');
  await assert.rejects(holdEmulator({ id: 'mobile-first', root, env, withHeavyRunSlot: queue,
    guardLaunchOwnership, probe: free, log: noLog }), /Refusing|ownership/i);
  assert.equal(record().sessionId, foreignEnv.CODEX_THREAD_ID);
  await mobile('release');

  // An existing claim in this checkout remains owned after a rejected nested hold.
  await guardLaunchOwnership({ resource: 'emulator', action: 'start', projectRoot: root, env, probe: free });
  await assert.rejects(holdEmulator({ id: 'same-session', root, env, withHeavyRunSlot: queue,
    guardLaunchOwnership, probe: free, log: noLog }), /already owns/i);
  assert.equal(record().sessionId, env.CODEX_THREAD_ID);
  await guardLaunchOwnership({ resource: 'emulator', action: 'release', projectRoot: root, env, probe: free });

  // A Bank & Bend claim blocks mobile during boot and while the device runs.
  await holdEmulator({ id: 'bank-first', root, env, withHeavyRunSlot: queue, guardLaunchOwnership, probe: free, log: noLog,
    sleep: async () => {
      assert.equal(record().sessionId, env.CODEX_THREAD_ID);
      await assert.rejects(main(['stop', 'bank-first'], root, { ...foreignEnv, STFUAI_MOBILE_ROOT: mobileRoot }), /session/i);
      await assert.rejects(main(['release'], root, { ...env, STFUAI_MOBILE_ROOT: mobileRoot }), /active/i);
      await assert.rejects(mobile('start', free), /Refusing|ownership/i);
      await assert.rejects(mobile('start', running), /Refusing|ownership/i);
      await assert.rejects(guardLaunchOwnership({ resource: 'emulator', action: 'release', projectRoot: root,
        env, probe: running }), /shutdown has not been confirmed/i);
      assert.equal(record().sessionId, env.CODEX_THREAD_ID);
      await main(['stop', 'bank-first'], root, { ...env, STFUAI_MOBILE_ROOT: mobileRoot });
    } });
  assert.equal(record(), null);
  await mobile('start');
  await mobile('release');
});

test('same-session stale claim can be renewed only after confirmed vacancy',
  { skip: !process.env.STFUAI_MOBILE_ROOT && 'STFUAI_MOBILE_ROOT is not configured' }, async (t) => {
    const root = await fixture(t);
    const mobileRoot = process.env.STFUAI_MOBILE_ROOT;
    const owner = require(path.join(mobileRoot, 'scripts', 'dev-device-owner.js'));
    const env = { ...sessionEnv, STFUAI_MOBILE_ROOT: mobileRoot, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'private-owner.json') };
    const identity = { sessionId: env.CODEX_THREAD_ID, worktree: root };
    const makeRecord = async (now) => {
      const record = owner.emptyRecord();
      record.resources.emulator = owner.buildEntry(identity, { now, starting: true, commandInFlight: true });
      await writeFile(env.STFUAI_DEVICE_OWNER_FILE, JSON.stringify(record));
    };
    const options = { root, env, withHeavyRunSlot: queue, log: noLog };
    await makeRecord(new Date().toISOString());
    await assert.rejects(holdEmulator({ ...options, id: 'fresh', probe: free }), /already owns/);
    await makeRecord('2000-01-01T00:00:00.000Z');
    assert.equal(owner.isEntryStale(owner.readRecord({ env, strict: true }).resources.emulator, { env }), true);
    await assert.rejects(holdEmulator({ ...options, id: 'running', probe: running }), /running|unknown/);
    assert.equal(owner.readRecord({ env, strict: true }).resources.emulator.claimedAt, '2000-01-01T00:00:00.000Z');
    await holdEmulator({ ...options, id: 'stale', probe: free, sleep: () => stopFromSleep(root, 'stale') });
    assert.equal(owner.readRecord({ env, strict: true }).resources.emulator, null);
  });

test('claimPhysical and releasePhysical validate attachment, conflicts, and ownership', async (t) => {
  const root = await fixture(t);
  const calls = [];
  let attached = false;
  let lost = [];
  let remainingAfterRelease = null;
  const fakeOwner = {
    RESOURCES: { PHYSICAL: 'physical-device' },
    resourceIsRunning: (reality, resource) => Boolean(reality[resource]?.running),
    resourceProvedFree: (reality, resource) => !reality[resource]?.running && !reality[resource]?.indeterminate,
    claim: (resources, who, options) => {
      calls.push({ kind: 'claim', resources, who, options });
      return { acquired: true, lost };
    },
    refresh: () => {
      calls.push({ kind: 'refresh' });
      return { acquired: true };
    },
    release: (resources, who, options) => {
      calls.push({ kind: 'release', resources, who, options });
      return { acquired: true, record: { resources: { 'physical-device': remainingAfterRelease } } };
    },
  };
  const probe = async () => ({
    'physical-device': { running: attached, indeterminate: false, serials: attached ? ['adb-tablet'] : [], adbPort: 5037 },
  });

  await assert.rejects(
    () => claimPhysical({ root, env: sessionEnv, owner: fakeOwner, probe, log: noLog }),
    /No usable physical Android device found/,
  );
  assert.equal(calls.length, 0);

  attached = true;
  await claimPhysical({ root, env: sessionEnv, owner: fakeOwner, probe, log: noLog });
  assert.deepEqual(calls.map((c) => c.kind), ['claim'], 'the in-flight mark must not be cleared by a refresh');
  assert.equal(calls[0].who.purpose, 'Bank & Bend physical Android device check');
  assert.equal('doing' in calls[0].options, false);
  assert.deepEqual(calls[0].resources, ['physical-device']);
  assert.deepEqual(calls[0].options.observed, { serials: ['adb-tablet'], adbPort: 5037 });
  assert.equal(calls[0].options.commandInFlight, true);

  lost = [{ reason: 'held-by-another-conversation', entry: { sessionId: 'other-session' } }];
  await assert.rejects(
    () => claimPhysical({ root, env: sessionEnv, owner: fakeOwner, probe, log: noLog }),
    /Refusing physical-device claim \(held-by-another-conversation\) held by session other-session/,
  );

  remainingAfterRelease = { sessionId: 'other-session' };
  await assert.rejects(
    () => releasePhysical({ root, env: sessionEnv, owner: fakeOwner, log: noLog }),
    /Refusing physical-device release: held by session other-session/,
  );

  remainingAfterRelease = null;
  await releasePhysical({ root, env: sessionEnv, owner: fakeOwner, log: noLog });
  assert.equal(calls.at(-1).kind, 'release');
});

test('physical-device reservation interoperates with the actual STFUAI ownership record',
  { skip: !process.env.STFUAI_MOBILE_ROOT && 'STFUAI_MOBILE_ROOT is not configured' }, async (t) => {
    const root = await fixture(t);
    const otherRoot = await fixture(t);
    const mobileRoot = process.env.STFUAI_MOBILE_ROOT;
    const owner = require(path.join(mobileRoot, 'scripts', 'dev-device-owner.js'));
    const env = { ...sessionEnv, STFUAI_MOBILE_ROOT: mobileRoot, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'private-owner.json') };
    const foreignEnv = { ...env, CODEX_THREAD_ID: 'foreign-session' };
    const attachedProbe = async () => ({
      'physical-device': { running: true, indeterminate: false, serials: ['adb-test-device'], adbPort: 5037 },
    });

    await claimPhysical({ root, env, owner, probe: attachedProbe, log: noLog });
    const entry = owner.readRecord({ env, strict: true }).resources['physical-device'];
    assert.equal(entry.sessionId, env.CODEX_THREAD_ID);
    assert.equal(entry.purpose, 'Bank & Bend physical Android device check');
    assert.ok(Number.isFinite(Date.parse(entry.commandStartedAt)));

    await claimPhysical({ root, env, owner, probe: attachedProbe, log: noLog });
    const renewed = owner.readRecord({ env, strict: true }).resources['physical-device'];
    assert.ok(Number.isFinite(Date.parse(renewed.commandStartedAt)));

    // Simulated future claims write future timestamps, so they run against a copy of the record.
    const holdEnv = { ...env, STFUAI_DEVICE_OWNER_FILE: path.join(root, 'hold-duration-owner.json') };
    await writeFile(holdEnv.STFUAI_DEVICE_OWNER_FILE, await readFile(env.STFUAI_DEVICE_OWNER_FILE));
    const foreignClaimAfter = (minutes) => owner.claim(['physical-device'],
      { sessionId: foreignEnv.CODEX_THREAD_ID, worktree: otherRoot }, {
        env: holdEnv,
        now: new Date(Date.parse(renewed.commandStartedAt) + minutes * 60000).toISOString(),
        commandInFlight: true,
        running: new Set(['physical-device']),
        provedFree: new Set(),
        requireMatchingWorktree: true,
        observed: { serials: ['adb-test-device'], adbPort: 5037 },
      });
    const holder = () => owner.readRecord({ env: holdEnv, strict: true }).resources['physical-device'].sessionId;
    for (const minutes of [31, 119]) {
      const refused = foreignClaimAfter(minutes);
      assert.deepEqual(refused.lost.map((l) => l.reason), ['held-by-another-conversation'], `at +${minutes} minutes`);
      assert.equal(holder(), env.CODEX_THREAD_ID);
    }
    const takeover = foreignClaimAfter(121);
    assert.equal(takeover.acquired, true);
    assert.deepEqual(takeover.lost, []);
    assert.equal(holder(), foreignEnv.CODEX_THREAD_ID);

    await assert.rejects(
      () => claimPhysical({ root, env: foreignEnv, owner, probe: attachedProbe, log: noLog }),
      /Refusing physical-device claim/,
    );
    await assert.rejects(
      () => releasePhysical({ root, env: foreignEnv, owner, log: noLog }),
      /Refusing physical-device release/,
    );
    await assert.rejects(
      () => releasePhysical({ root: otherRoot, env, owner, log: noLog }),
      /different worktree/,
    );

    await main(['release-physical'], root, env);
    assert.equal(owner.readRecord({ env, strict: true }).resources['physical-device'], null);
  });
