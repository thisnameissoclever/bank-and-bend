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
  assert.match(html, /<h2>Accounts and sign-in<\/h2>/);
  assert.match(html, /Google, Apple, or an email address and password/);
  assert.match(html, /custom weights/);
  assert.match(html, /<h2>Comments and photos<\/h2>/);
  assert.match(html, /typed name/);
  assert.match(html, /sent to OpenRouter to screen for unsafe content/);
  assert.doesNotMatch(html, /OpenAI/);
  assert.match(html, /strip camera and GPS metadata/);
  assert.match(html, /<h2>Location and notifications<\/h2>/);
  assert.match(html, /FOSSGIS/);
  assert.match(html, /push token to send the alerts you choose/);
  assert.match(html, /refresh fishing spot data in the background/);
  assert.match(html, /never enter our database/);
  assert.match(html, /<h2>Google Maps on Android<\/h2>/);
  assert.match(html, /Google automatically receives your IP address, device model, Android version, and details about how you pan and zoom/);
  assert.match(html, /crash reports to fix problems/);
  assert.match(html, /Maps-specific identifier to count daily users/);
  assert.match(html, /<h2>Sharing and deletion<\/h2>/);
  assert.match(html, /href="\/account\/delete"/);
  assert.match(html, /bankandbend\.com\/(?:<wbr\/>)?account\/(?:<wbr\/>)?delete/);
  assert.match(html, /href="mailto:support@bankandbend\.com"/);
  assert.match(html, /privacy questions/);
  assert.match(html, /href="\/"/);
  assert.doesNotMatch(html, /Measuring ads/);
  assert.doesNotMatch(html, /ad click ID/);
  assert.doesNotMatch(html, /TikTok/);
});

test('eas.json pins all iOS builds to the minimum-cost medium resource class', () => {
  const eas = JSON.parse(readFileSync(resolve(root, 'mobile/eas.json'), 'utf8')) as {
    cli?: { appVersionSource?: string };
    build: Record<string, { ios?: { resourceClass?: string }; android?: { buildType?: string } }>;
  };
  assert.equal(eas.cli?.appVersionSource, 'local');
  const profiles = Object.entries(eas.build);
  assert.ok(profiles.length >= 3, 'Expected development, preview, and production profiles');
  for (const [name, profile] of profiles) {
    assert.equal(profile.ios?.resourceClass, 'medium', `Profile ${name} must use ios.resourceClass "medium"`);
  }
  assert.equal(eas.build.production?.android?.buildType, 'app-bundle');
  assert.doesNotMatch(JSON.stringify(eas), /"large"/i);
});

test('privacy page renders approved ad measurement section when enabled', () => {
  const PrivacyPage = loadPrivacyPage(true);
  const html = renderToStaticMarkup(PrivacyPage());
  assert.match(html, /<h2>Measuring ads<\/h2>/);
  assert.match(html, /OpenAI/);
  assert.match(html, /TikTok/);
  assert.match(html, /ad click ID/);
  assert.match(html, /<h2>Google Maps on Android<\/h2>/);
  assert.match(html, /Google automatically receives your IP address, device model, Android version, and details about how you pan and zoom/);
  assert.match(html, /crash reports to fix problems/);
  assert.match(html, /Maps-specific identifier to count daily users/);
});

test('homepage and sign-in screen link directly to /privacy', () => {
  const finder = readFileSync(resolve(root, 'app/FishingFinder.tsx'), 'utf8');
  assert.match(finder, /className="header-privacy-link" href="\/privacy">Privacy policy<\/a>/);
  assert.match(finder, /className="sidebar-footer-links"><a className="sidebar-privacy-link" href="\/privacy">Privacy policy<\/a>/);
  const settingsLinks = finder.match(/<div className="settings-links">([\s\S]*?)<\/div>/)?.[1] ?? '';
  assert.match(settingsLinks, /href="\/privacy">Bank &amp; Bend privacy policy<\/a>/);
  assert.match(settingsLinks, /href="https:\/\/routing\.openstreetmap\.de\/about\.html"[^>]*>FOSSGIS routing &amp; privacy<\/a>/);
  assert.match(settingsLinks, /href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>OpenStreetMap contributors<\/a>/);
  assert.match(settingsLinks, /href="https:\/\/www\.openstreetmap\.org\/fixthemap"[^>]*>Fix the map<\/a>/);
  assert.ok(!settingsLinks.includes('·'), 'settings-links should use flex gap instead of middle dots');

  const signIn = readFileSync(resolve(root, 'app/auth/sign-in/page.tsx'), 'utf8');
  assert.match(signIn, /className="account-privacy" href="\/privacy">Privacy policy<\/a>/);
});
