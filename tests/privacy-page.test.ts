import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadPrivacyPage(enableAdMeasurement = false) {
  const full = resolve(root, 'app/privacy/page.tsx');
  let source = readFileSync(full, 'utf8');
  assert.match(source, /const SHOW_AD_MEASUREMENT = false;/);
  if (enableAdMeasurement) {
    source = source.replace('const SHOW_AD_MEASUREMENT = false;', 'const SHOW_AD_MEASUREMENT = true;');
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const styleProxy = new Proxy(
    {},
    {
      get: (_target, prop) => String(prop),
    },
  );
  const mod = { exports: {} as { default?: () => React.ReactElement } };
  const localRequire = (specifier: string) => {
    if (specifier.endsWith('.module.css')) return styleProxy;
    return require(specifier);
  };
  new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
  if (!mod.exports.default) throw new Error('Expected default export from app/privacy/page.tsx');
  return mod.exports.default;
}

test('privacy page hides ad measurement by default and keeps required disclosures', () => {
  const PrivacyPage = loadPrivacyPage();
  const html = renderToStaticMarkup(PrivacyPage());
  assert.match(html, /Bank &amp; Bend Privacy Policy/);
  assert.match(html, /Google sign-in/);
  assert.match(html, /Location/);
  assert.match(html, /Sharing and deletion/);
  assert.match(html, /href="mailto:support@bankandbend\.com"/);
  assert.match(html, /href="\/"/);
  assert.doesNotMatch(html, /Measuring ads/);
  assert.doesNotMatch(html, /OpenAI/);
  assert.doesNotMatch(html, /TikTok/);
});

test('privacy page renders approved ad measurement section when enabled', () => {
  const PrivacyPage = loadPrivacyPage(true);
  const html = renderToStaticMarkup(PrivacyPage());
  assert.match(html, /<h2>Measuring ads<\/h2>/);
  assert.match(html, /OpenAI/);
  assert.match(html, /TikTok/);
  assert.match(html, /ad click ID/);
});

test('homepage and sign-in screen link directly to /privacy', () => {
  const finder = readFileSync(resolve(root, 'app/FishingFinder.tsx'), 'utf8');
  assert.match(finder, /className="header-privacy-link" href="\/privacy">Privacy policy<\/a>/);
  assert.match(finder, /className="sidebar-footer-links"><a className="sidebar-privacy-link" href="\/privacy">Privacy policy<\/a>/);
  assert.match(finder, /className="settings-privacy-row"><a className="text-link" href="\/privacy">Bank &amp; Bend privacy policy<\/a><\/p>/);
  const externalLinks = finder.match(/className="settings-external-links">([\s\S]*?)<\/div>/)?.[1] ?? '';
  assert.ok(externalLinks.includes('FOSSGIS routing &amp; privacy'));
  assert.ok(!externalLinks.includes('·'), 'settings-external-links should use flex gap instead of middle dots');

  const signIn = readFileSync(resolve(root, 'app/auth/sign-in/page.tsx'), 'utf8');
  assert.match(signIn, /className="auth-footer-links"/);
  assert.match(signIn, /href="\/privacy" className="auth-back">Privacy policy<\/a>/);
});
