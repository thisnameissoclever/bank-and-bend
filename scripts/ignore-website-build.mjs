import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPOSITORY = 'https://github.com/thisnameissoclever/bank-and-bend.git';
const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const maintenanceScripts = new Set([
  'scripts/android-emulator.mjs',
  'scripts/android-release-build.mjs',
  'scripts/apply-availability.mjs',
  'scripts/availability-maintenance.ts',
  'scripts/build-mobile-seed.ts',
  'scripts/check-review-backlog.ts',
  'scripts/migrate-legacy-notes.ts',
  'scripts/migrate.mjs',
  'scripts/research-sources.py',
  'scripts/run-notifications.ts',
]);
const report = /^data\/(?:availability-proposals|coverage-expansion|coverage-omissions|coverage-or-launches|coverage-or-shoreline|coverage-wa-launches|paid-fishing-review|prospects-sources|research-refresh|stocking-refresh)-\d{4}-\d{2}-\d{2}\.json$/;
const followup = /^data\/coverage-followup-\d{4}-\d{2}-\d{2}-(?:or|wa)\.json$/;

export function affectsWebsite(path) {
  if (/^(?:docs|tests|mobile|brand|\.agents|\.claude|\.github)\//.test(path)) return false;
  if (/^[^/]+\.md$/.test(path) || path === '.env.example') return false;
  if (maintenanceScripts.has(path) || report.test(path) || followup.test(path)) return false;
  return true;
}

export function shouldSkip({ env = process.env, run = execFileSync } = {}) {
  const git = (...args) => run('git', args, {
    encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024,
    windowsHide: true, env: { ...env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const head = git('rev-parse', '--verify', 'HEAD^{commit}').trim();
    if (!SHA.test(head)) return false;
    // HEAD^ misses earlier commits in a push and changes since a failed deployment.
    let base = env.VERCEL_GIT_PREVIOUS_SHA;
    if (base) {
      if (!SHA.test(base)) return false;
    } else {
      if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF === 'main') return false;
      try {
        base = git('rev-parse', '--verify', 'refs/remotes/origin/main^{commit}').trim();
      } catch {
        const remote = git('ls-remote', '--refs', REPOSITORY, 'refs/heads/main').trim();
        const match = /^([0-9a-f]{40}|[0-9a-f]{64})\s+refs\/heads\/main$/i.exec(remote);
        if (!match) return false;
        base = match[1];
      }
      if (!SHA.test(base)) return false;
    }
    if (head.toLowerCase() === base.toLowerCase()) return false;
    const verifiedBase = git('rev-parse', '--verify', `${base}^{commit}`).trim();
    if (verifiedBase.toLowerCase() !== base.toLowerCase()) return false;
    const output = git('diff', '--no-renames', '--name-only', '-z', base, head, '--');
    if (output && !output.endsWith('\0')) return false;
    const paths = output ? output.slice(0, -1).split('\0') : [];
    if (paths.some((path) => !path)) return false;
    return paths.every((path) => !affectsWebsite(path));
  } catch {
    // A shallow clone or an unavailable baseline must never suppress a release.
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = shouldSkip() ? 0 : 1;
}
