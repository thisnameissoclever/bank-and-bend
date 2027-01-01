import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { affectsWebsite, shouldSkip } from '../scripts/ignore-website-build.mjs';

const HEAD = 'a'.repeat(40);
const BASE = 'b'.repeat(40);
function fixture({ previous = BASE, environment = 'production', paths = ['docs/a.md'], localMain = BASE, remote = BASE, failures = [], head = HEAD, diffOutput } = {}) {
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args, options });
    assert.equal(command, 'git');
    assert.equal(options.timeout, 10000);
    assert.equal(options.windowsHide, true);
    assert.equal(options.env.GIT_TERMINAL_PROMPT, '0');
    if (failures.includes(args[0])) throw new Error('git failed');
    if (args[0] === 'rev-parse' && args[2] === 'HEAD^{commit}') return `${head}\n`;
    if (args[0] === 'rev-parse' && args[2] === 'refs/remotes/origin/main^{commit}') {
      if (localMain === null) throw new Error('missing ref');
      return `${localMain}\n`;
    }
    if (args[0] === 'ls-remote') return `${remote}\trefs/heads/main\n`;
    if (args[0] === 'rev-parse') return `${args[2].replace(/\^\{commit\}$/, '')}\n`;
    if (args[0] === 'diff') return diffOutput ?? (paths.length ? `${paths.join('\0')}\0` : '');
    throw new Error(`unexpected command ${args}`);
  };
  const skip = shouldSkip({ env: { VERCEL_ENV: environment, VERCEL_GIT_PREVIOUS_SHA: previous }, run });
  return { skip, calls };
}

test('classifies maintenance paths and leaves unknown or website inputs eligible', () => {
  for (const path of ['docs/a.md', 'tests/a.ts', 'mobile/a', 'brand/a', '.agents/a', '.claude/a', '.github/a', 'README.md', '.env.example', 'scripts/android-emulator.mjs', 'scripts/run-notifications.ts', 'data/research-refresh-2026-12-21.json', 'data/coverage-followup-2026-12-13-or.json', 'data/spots.json', 'data/access-audit.json', 'data/coverage-audit.json', 'data/new-2026-12-21.json', 'lib/corpus-date.ts', 'scripts/publish-research.ts']) assert.equal(affectsWebsite(path), false, path);
  for (const path of ['Docs/a.md', 'README.MD', 'new.md/other', 'app/a', 'components/a', 'hooks/a', 'lib/a', 'public/a', 'db/a', 'proxy.ts', 'package.json', 'scripts/ignore-website-build.mjs', 'scripts/new.mjs', 'data/nested/file.json', 'data/file.JSON', 'data/file.txt', 'unknown']) assert.equal(affectsWebsite(path), true, path);
});

test('skips snapshot research changes while preserving website and unknown builds', () => {
  const research = ['data/spots.json', 'data/access-audit.json', 'data/coverage-audit.json'];
  assert.equal(fixture({ paths: research }).skip, true);
  assert.equal(fixture({ paths: ['data/research-refresh-2026-12-21.json', 'lib/corpus-date.ts'] }).skip, true);
  assert.equal(fixture({ paths: [...research, 'scripts/publish-research.ts'] }).skip, true);
  assert.equal(fixture({ paths: [...research, 'app/page.tsx'] }).skip, false);
  assert.equal(fixture({ paths: [...research, 'unknown'] }).skip, false);
});

test('uses a complete endpoint diff and handles names, deletions, renames and net reverts', () => {
  const f = fixture({ paths: ['docs/a b.md', 'tests/removed.ts'] });
  assert.equal(f.skip, true);
  assert.deepEqual(f.calls.at(-1).args, ['diff', '--no-renames', '--name-only', '-z', BASE, HEAD, '--']);
  assert.equal(fixture({ paths: ['docs/old', 'app/new'] }).skip, false);
  assert.equal(fixture({ paths: [] }).skip, true);
  assert.equal(fixture({ diffOutput: 'docs/a.md' }).skip, false);
  assert.equal(fixture({ diffOutput: 'docs/a.md\0\0' }).skip, false);
});

test('falls back to main for preview only, and fetches its SHA without prompting when ref is missing', () => {
  assert.equal(fixture({ previous: '', environment: 'production' }).skip, false);
  assert.equal(fixture({ previous: '', environment: 'preview' }).skip, true);
  const f = fixture({ previous: '', environment: 'preview', localMain: null });
  assert.equal(f.skip, true);
  assert.deepEqual(f.calls.find(c => c.args[0] === 'ls-remote').args, ['ls-remote', '--refs', 'https://github.com/thisnameissoclever/bank-and-bend.git', 'refs/heads/main']);
  assert.equal(fixture({ previous: '', environment: 'preview', localMain: null, remote: 'garbage' }).skip, false);
});

test('builds on invalid identifiers, matching commits, command failures and missing objects', () => {
  assert.equal(fixture({ previous: 'HEAD~1' }).skip, false);
  assert.equal(fixture({ previous: HEAD }).skip, false);
  assert.equal(fixture({ head: 'bad' }).skip, false);
  assert.equal(fixture({ failures: ['rev-parse'] }).skip, false);
  assert.equal(fixture({ failures: ['diff'] }).skip, false);
  assert.equal(fixture({ previous: '', environment: 'preview', localMain: null, failures: ['ls-remote'] }).skip, false);
  const run = (cmd, args) => {
    if (args[2] === 'HEAD^{commit}') return HEAD;
    throw new Error('base missing');
  };
  assert.equal(shouldSkip({ env: { VERCEL_GIT_PREVIOUS_SHA: BASE }, run }), false);
});

test('preserves deployment settings and invokes the filter without dependencies', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.regions, ['pdx1']);
  assert.deepEqual(config.git.deploymentEnabled, { '**': false, main: true });
  assert.deepEqual(config.crons, [{ path: '/api/notifications/run', schedule: '15 14 * * *' }]);
  assert.equal(config.ignoreCommand, 'node scripts/ignore-website-build.mjs');
  assert.equal(config.installCommand, 'pnpm --filter bank-and-bend... install --frozen-lockfile');
});


test('web type checking inherits the root inputs and excludes non-web projects', () => {
  const root = JSON.parse(readFileSync(new URL('../tsconfig.json', import.meta.url), 'utf8'));
  const web = JSON.parse(readFileSync(new URL('../tsconfig.web.json', import.meta.url), 'utf8'));
  const nextConfig = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
  assert.match(nextConfig, /typescript:\s*\{\s*tsconfigPath:\s*["']tsconfig\.web\.json["']/);
  assert.equal(web.extends, './tsconfig.json');
  assert.equal(web.include, undefined);
  assert.equal(web.compilerOptions, undefined);
  for (const entry of ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts', '.next/dev/types/**/*.ts', '**/*.mts']) {
    assert.ok(root.include.includes(entry), entry);
  }
  assert.deepEqual(web.exclude, [...root.exclude, 'mobile', 'tests', 'scripts']);
  for (const entry of ['mobile', 'tests', 'scripts']) assert.ok(!root.exclude.includes(entry), entry);
});
