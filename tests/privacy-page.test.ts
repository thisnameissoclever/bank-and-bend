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
