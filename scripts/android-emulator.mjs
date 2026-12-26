import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HOLD_MS = 22 * 60 * 1000;

function identity(env) {
  const session = [env.CODEX_THREAD_ID, env.T3CODE_THREAD_ID, env.CLAUDE_CODE_SESSION_ID]
    .map(value => String(value || '').trim()).find(Boolean);
  if (!session) throw new Error('A conversation session ID is required to own the emulator or physical device.');
  return { ...env, CODEX_THREAD_ID: session };
}

function markerPaths(root, id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id || '') || id.length > 100) throw new Error('Invalid hold ID.');
  const checkout = fs.realpathSync(root);
  const dir = path.join(checkout, '.local-build');
  fs.mkdirSync(dir, { recursive: true });
  if (fs.realpathSync(dir) !== dir) throw new Error('The hold directory must be a real directory inside the checkout.');
  const base = path.join(dir, `hold-${id}`);
  return { checkout, dir, start: `${base}.start`, stop: `${base}.stop`, done: `${base}.done` };
}

function mobileRoot(root, env) {
  if (env.STFUAI_MOBILE_ROOT) return fs.realpathSync(env.STFUAI_MOBILE_ROOT);
  const common = execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
    encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  const mainRoot = path.dirname(path.resolve(root, common));
  return fs.realpathSync(path.join(path.dirname(mainRoot), 'STFUAI-Podcasts-Mobile'));
}

async function libraries(root, env) {
  const mobile = mobileRoot(root, env);
  const queue = await import(pathToFileURL(path.join(mobile, 'scripts', 'heavy-run-queue.mjs')).href);
  const guard = require(path.join(mobile, 'scripts', 'device-launch-ownership.js'));
  const owner = require(path.join(mobile, 'scripts', 'dev-device-owner.js'));
  return { withHeavyRunSlot: queue.withHeavyRunSlot, guardLaunchOwnership: guard.guardLaunchOwnership, probe: owner.probeReality, owner,
    hasExistingClaim: async ({ root, env }) => {
      const entry = owner.readRecord({ env, strict: true }).resources.emulator;
      if (!owner.isSameConversation(entry, { sessionId: env.CODEX_THREAD_ID })) return false;
      return owner.normalizeWorktreePath(entry.worktree) !== owner.normalizeWorktreePath(root) ||
        !owner.isEntryStale(entry, { env });
    }, mobile };
}

async function guardCall(guard, action, root, env, probe) {
  const result = await guard({ action, resource: 'emulator', projectRoot: root, env, probe });
  if (result?.automated !== true) throw new Error('The ownership guard did not recognize this automated session.');
  return result;
}

function live(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; }
}

function readStart(paths) {
  if (!fs.lstatSync(paths.start).isFile()) throw new Error('Invalid hold record; inspect it before proceeding.');
  const record = JSON.parse(fs.readFileSync(paths.start, 'utf8'));
  if (!record || !Number.isSafeInteger(record.pid) || record.pid <= 0 ||
      typeof record.sessionId !== 'string' || !record.sessionId || record.root !== paths.checkout ||
      !/^[a-f0-9]{32}$/.test(record.nonce || '') || !Number.isFinite(record.deadline)) {
    throw new Error('Invalid hold record; inspect it before proceeding.');
  }
  return record;
}

function active(paths, record) {
  return !fs.existsSync(paths.done) && Date.now() <= record.deadline + 5000 && live(record.pid);
}

function ensureNoLiveHold(root) {
  const dir = markerPaths(root, 'check').dir;
  for (const file of fs.readdirSync(dir)) {
    const match = /^hold-([a-z0-9]+(?:-[a-z0-9]+)*)\.start$/.exec(file);
    if (!match) continue;
    const paths = markerPaths(root, match[1]);
    if (!fs.lstatSync(paths.start).isFile()) throw new Error('Invalid hold record; inspect it before proceeding.');
    const contents = fs.readFileSync(paths.start, 'utf8').trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(contents) &&
        !Number.isNaN(Date.parse(contents)) && new Date(contents).toISOString() === contents &&
        fs.lstatSync(paths.start).isFile() && fs.existsSync(paths.stop) && fs.lstatSync(paths.stop).isFile()) continue;
    const record = readStart(paths);
    if (!fs.existsSync(paths.done) && live(record.pid)) throw new Error(`Hold ${match[1]} is still active; stop it before releasing ownership.`);
  }
}

export async function holdEmulator({ id, root, env = process.env, withHeavyRunSlot, guardLaunchOwnership, probe,
  hasExistingClaim, now = Date.now, sleep = delay, log = console.log }) {
  env = identity(env);
  const paths = markerPaths(root, id);
  if ([paths.start, paths.stop, paths.done].some(file => fs.existsSync(file))) throw new Error('This hold ID was already used; choose a new ID.');
  if (!withHeavyRunSlot || !guardLaunchOwnership || !probe || !hasExistingClaim) {
    const defaults = await libraries(paths.checkout, env);
    withHeavyRunSlot ||= defaults.withHeavyRunSlot;
    guardLaunchOwnership ||= defaults.guardLaunchOwnership;
    probe ||= defaults.probe;
    hasExistingClaim ||= defaults.hasExistingClaim;
  }
  return withHeavyRunSlot({ label: `Bank & Bend ${id}`, budgetMinutes: 22, timing: { maxWaitMs: 60000 },
    worktree: paths.checkout, env }, async slot => {
    if (!slot?.ticket || slot.unqueued) throw new Error('The shared heavy-run queue did not grant a ticket.');
    if (await hasExistingClaim({ root: paths.checkout, env })) {
      throw new Error('This session already owns the emulator; retain that claim and resolve it before starting a hold.');
    }
    return acquire();

    async function acquire() {
      const freeProbe = async options => {
        const reality = await probe(options);
        if (!reality?.emulator || reality.emulator.running || reality.emulator.indeterminate) {
          throw new Error('The emulator is running or its state is unknown; a new hold requires a confirmed shutdown.');
        }
        return reality;
      };
      await guardCall(guardLaunchOwnership, 'start', paths.checkout, env, freeProbe);
      let started = false;
      let interrupted = false;
      let lastProbeError = null;
      const interrupt = () => { interrupted = true; };
      process.on('SIGINT', interrupt);
      process.on('SIGTERM', interrupt);
      try {
        const record = { pid: process.pid, sessionId: env.CODEX_THREAD_ID, root: paths.checkout,
          deadline: now() + HOLD_MS, nonce: randomBytes(16).toString('hex') };
        fs.writeFileSync(paths.start, JSON.stringify(record), { flag: 'wx' });
        started = true;
        log(`Emulator reservation active: ${id}`);
        let stopRequested = false;
        let shutdownNoticeLogged = false;
        while (now() < record.deadline) {
          if (interrupted) stopRequested = true;
          if (!stopRequested) {
            try {
              if (fs.lstatSync(`${paths.stop}-${record.nonce}`).isFile()) stopRequested = true;
            } catch (error) {
              if (error.code !== 'ENOENT') throw error;
            }
          }
          if (stopRequested) {
            let reality;
            try {
              reality = await probe({ env });
              lastProbeError = null;
            } catch (error) {
              lastProbeError = error;
            }
            const emulator = reality?.emulator;
            if (emulator && !emulator.running && !emulator.indeterminate) break;
            if (!shutdownNoticeLogged) {
              log(`Stop requested. Shut down the emulator; the reservation remains active until shutdown is confirmed or the hold deadline arrives.${lastProbeError ? ` State check failed: ${lastProbeError.message}` : ''}`);
              shutdownNoticeLogged = true;
            }
          }
          const remaining = record.deadline - now();
          if (remaining > 0) await sleep(Math.min(1500, remaining));
        }
        if (lastProbeError && now() >= record.deadline) throw new Error(`Emulator state could not be verified before the hold deadline: ${lastProbeError.message}`, { cause: lastProbeError });
      } finally {
        process.removeListener('SIGINT', interrupt);
        process.removeListener('SIGTERM', interrupt);
        try {
          await guardCall(guardLaunchOwnership, 'release', paths.checkout, env, probe);
        } catch (error) {
          throw new Error(`Emulator ownership remains held: ${error.message}${lastProbeError ? ` Last state check failed: ${lastProbeError.message}.` : ''} Shut down the emulator, then run the release command from this same session and checkout.`, { cause: error });
        } finally {
          if (started) fs.writeFileSync(paths.done, 'finished\n', { flag: 'wx' });
        }
      }
      log('Emulator reservation released.');
    }
  });
}

export async function claimPhysical({ root, env = process.env, owner, probe,
  purpose = 'Bank & Bend physical Android device check', log = console.log }) {
  env = identity(env);
  const checkout = fs.realpathSync(root);
  if (!owner || !probe) {
    const defaults = await libraries(checkout, env);
    owner ||= defaults.owner;
    probe ||= defaults.probe;
  }
  const resource = owner.RESOURCES.PHYSICAL;
  const reality = await probe({ env });
  if (!owner.resourceIsRunning(reality, resource)) {
    throw new Error('No usable physical Android device found. Check `adb devices -l`.');
  }
  const state = reality[resource] || {};
  const observed = state.serials?.length ? { serials: state.serials, adbPort: state.adbPort } : undefined;
  const who = { sessionId: env.CODEX_THREAD_ID, worktree: checkout, purpose };
  const result = owner.claim([resource], who, {
    env,
    commandInFlight: true,
    running: new Set([resource]),
    provedFree: new Set(owner.resourceProvedFree(reality, resource) ? [resource] : []),
    requireMatchingWorktree: true,
    observed,
  });
  if (!result?.acquired) throw new Error('Could not acquire the shared device ownership lock.');
  if (result.lost?.length) {
    const conflict = result.lost[0];
    const holder = conflict.entry?.sessionId ? ` held by session ${conflict.entry.sessionId}` : '';
    throw new Error(`Refusing physical-device claim (${conflict.reason})${holder}.`);
  }
  // Keep the in-flight mark from the claim. Bank & Bend has no turn-end hook renewing the registry's
  // 30-minute liveness clock, so this mark is what holds the reservation for the registry's command
  // window (two hours by default). Running claim-physical again renews it; release-physical ends it.
  log(`Physical Android device reservation active for up to two hours (run claim-physical again to renew): ${(state.serials || []).join(', ') || resource}`);
}

export async function releasePhysical({ root, env = process.env, owner, log = console.log }) {
  env = identity(env);
  const checkout = fs.realpathSync(root);
  if (!owner) {
    const defaults = await libraries(checkout, env);
    owner = defaults.owner;
  }
  const resource = owner.RESOURCES.PHYSICAL;
  const result = owner.release([resource], { sessionId: env.CODEX_THREAD_ID, worktree: checkout },
    { env, requireMatchingWorktree: true, strict: true });
  if (!result?.acquired) throw new Error('Could not acquire the shared device ownership lock.');
  const remaining = result.record?.resources?.[resource];
  if (remaining) {
    throw new Error(`Refusing physical-device release: held by session ${remaining.sessionId || 'unknown'}.`);
  }
  log('Physical Android device reservation released.');
}

// Anything dumpsys leaves out stays null, and null never counts as permission to take the screen.
// Line formats observed 2026-12-26 on Android 17 (Pixel Tablet and Pixel Pro Fold phones):
//   dumpsys power:  "  mWakefulness=Awake" (plus a numeric "mWakefulness=1" per power group) and
//                   "lastUserActivityTime=754125711 (219634 ms ago)". The similarly named
//                   "mLastUserActivityTime(excludingAttention)=754125711" carries no age.
//   dumpsys trust:  'User "..." (id=0, flags=0x4c13) (current): trustState=..., deviceLocked=0, ...'
function readPhoneState({ power, windows, trust, activities }) {
  const wakefulness = [...power.matchAll(/\bmWakefulness=(Awake|Asleep|Dozing|Dreaming)\b/g)].map(match => match[1]);
  // A foldable can report more than one power group, so the most recent touch wins.
  // One line we cannot read could be the latest touch, so it makes the whole age unknown.
  const ages = [...power.matchAll(/(?<![A-Za-z])lastUserActivityTime=(.*)/g)].map(match => {
    const age = /^\d+ \((?:(\d+) ms ago|now)\)/.exec(match[1]);
    return age ? Number(age[1] ?? 0) : null;
  });
  // deviceLocked says whether the owner's PIN or fingerprint is needed. A docked tablet on its screen
  // saver shows a keyguard that a tap dismisses, so the keyguard only decides when trust says nothing.
  const deviceLocked = /\(current\):.*\bdeviceLocked=([01])\b/.exec(trust)?.[1];
  const keyguard = /\b(?:isKeyguardShowing|mDreamingLockscreen)=true\b/.test(windows) ? true
    : /\bisKeyguardShowing=false\b/.test(windows) ? false : null;
  return {
    wakefulness: wakefulness.includes('Awake') ? 'Awake' : wakefulness[0] ?? null,
    locked: deviceLocked ? deviceLocked === '1' : keyguard,
    lastUserActivityMs: ages.length && !ages.includes(null) ? Math.min(...ages) : null,
    topPackage: /\btopResumedActivity=ActivityRecord\{\S+ u\d+ ([A-Za-z0-9._]+)\//.exec(activities)?.[1] ?? null,
  };
}

export function idleVerdict({ wakefulness, locked, lastUserActivityMs, topPackage, idleMinutes }) {
  const top = `top ${topPackage || 'unknown'}`;
  const refuse = reason => ({ usable: false, reason });
  if (locked === true) return refuse('locked');
  if (locked !== false) return refuse('lock state unknown');
  if (!['Awake', 'Asleep', 'Dozing', 'Dreaming'].includes(wakefulness)) return refuse('wakefulness unknown');
  if (wakefulness !== 'Awake') return { usable: true, reason: `${wakefulness.toLowerCase()}, ${top}` };
  if (!Number.isFinite(lastUserActivityMs)) return refuse('activity unknown');
  if (!(Number.isFinite(idleMinutes) && idleMinutes > 0)) return refuse('invalid idle limit');
  if (lastUserActivityMs < idleMinutes * 60000) {
    return refuse(`in use (${top}, last touch ${Math.floor(lastUserActivityMs / 1000)} s ago)`);
  }
  return { usable: true, reason: `idle ${Math.floor(lastUserActivityMs / 60000)} min, ${top}` };
}

// Read-only check to run before driving a physical phone: unlocked does not mean free.
export function deviceIdle({ serial, env = process.env, run, now = Date.now, log = console.log, idleMinutes = 5 }) {
  if (typeof serial !== 'string' || !/^[A-Za-z0-9._:-]+$/.test(serial)) throw new Error('Invalid device serial.');
  run ||= args => execFileSync('adb', ['-s', serial, 'shell', ...args], {
    encoding: 'utf8', timeout: 10000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env, maxBuffer: 16 * 1024 * 1024,
  });
  const state = readPhoneState({
    power: run(['dumpsys', 'power']),
    windows: run(['dumpsys', 'window']),
    trust: run(['dumpsys', 'trust']),
    activities: run(['dumpsys', 'activity', 'activities']),
  });
  const { usable, reason } = idleVerdict({ ...state, idleMinutes });
  if (!usable) throw new Error(`${serial}: NOT usable: ${reason}`);
  log(`${serial}: usable (${reason})`);
}

export async function main(args = process.argv.slice(2), root = process.cwd(), env = process.env) {
  const [command = 'status', id, ...extra] = args;
  if (extra.length || !['hold', 'stop', 'status', 'release', 'claim-physical', 'release-physical', 'device-idle'].includes(command) ||
      (['hold', 'stop', 'device-idle'].includes(command) ? !id : id !== undefined)) {
    throw new Error('Usage: android-emulator.mjs hold <id> | stop <id> | status | release | claim-physical | release-physical | device-idle <serial>');
  }
  if (command === 'device-idle') return deviceIdle({ serial: id, env });
  if (command === 'hold') return holdEmulator({ id, root, env });
  if (command === 'claim-physical') return claimPhysical({ root, env });
  if (command === 'release-physical') return releasePhysical({ root, env });
  if (command === 'status') {
    const mobile = mobileRoot(root, env);
    const child = spawnSync(process.execPath, [path.join(mobile, 'scripts', 'dev-devices.mjs'), 'status'],
      { stdio: 'inherit', env, shell: false, windowsHide: true, timeout: 15000 });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error(`Device status failed with exit code ${child.status}.`);
    return;
  }
  env = identity(env);
  const checkout = fs.realpathSync(root);
  const { guardLaunchOwnership, probe } = await libraries(checkout, env);
  if (command === 'release') {
    ensureNoLiveHold(checkout);
    await guardCall(guardLaunchOwnership, 'release', checkout, env, probe);
    return;
  }
  const paths = markerPaths(checkout, id);
  const record = readStart(paths);
  if (record.sessionId !== env.CODEX_THREAD_ID || !active(paths, record)) throw new Error('This hold is not live in this session and checkout.');
  await guardCall(guardLaunchOwnership, 'assert', checkout, env, probe);
  if (!active(paths, record)) throw new Error('The hold ended before it could be stopped.');
  fs.writeFileSync(`${paths.stop}-${record.nonce}`, '', { flag: 'wx' });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
