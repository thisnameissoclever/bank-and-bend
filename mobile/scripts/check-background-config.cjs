// Run with node mobile/scripts/check-background-config.cjs after installing mobile dependencies.
// This checks Expo's iOS introspection result; it does not build or inspect a signed app.
const path = require('node:path');
const { createRequire } = require('node:module');

process.env.EXPO_NO_DOTENV = '1';
process.env.EXPO_OFFLINE = '1';
delete process.env.GOOGLE_MAPS_IOS_KEY;
delete process.env.GOOGLE_MAPS_ANDROID_KEY;

const projectRoot = path.resolve(__dirname, '..');
const originalConsole = { log: console.log, warn: console.warn, error: console.error };
console.log = console.warn = console.error = () => {};

async function main() {
  const expoRequire = createRequire(require.resolve('expo/package.json', { paths: [projectRoot] }));
  const cliRequire = createRequire(expoRequire.resolve('@expo/cli/package.json'));
  const defaults = cliRequire('@expo/prebuild-config/build/plugins/withDefaultPlugins.js');
  const { getConfig } = expoRequire('expo/config');
  const { compileModsAsync } = expoRequire('expo/config-plugins');

  let { exp } = getConfig(projectRoot, { skipSDKVersionRequirement: true, isModdedConfig: true });
  exp = defaults.withVersionedExpoSDKPlugins(exp);
  exp = defaults.withLegacyExpoPlugins(exp);
  exp = defaults.withIosExpoPlugins(exp, { bundleIdentifier: exp.ios.bundleIdentifier });
  exp = await compileModsAsync(exp, {
    projectRoot,
    introspect: true,
    platforms: ['ios'],
    assertMissingModProviders: false,
    ignoreExistingNativeFiles: true,
  });

  const plist = exp.ios?.infoPlist;
  if (!plist) throw new Error('missing plist');
  const modes = plist.UIBackgroundModes;
  const identifiers = plist.BGTaskSchedulerPermittedIdentifiers;
  const once = (values, value) => Array.isArray(values) && values.filter(item => item === value).length === 1;
  if (!once(modes, 'processing')) throw new Error('processing mode');
  if (!once(identifiers, 'com.expo.modules.backgroundtask.processing')) throw new Error('task identifier');
  if (modes.includes('location') || plist.NSLocationAlwaysUsageDescription || plist.NSLocationAlwaysAndWhenInUseUsageDescription) {
    throw new Error('background location');
  }
}

main().then(() => {
  originalConsole.log('iOS background configuration passed.');
}, () => {
  // Expo errors may contain the evaluated configuration or environment values.
  originalConsole.error('iOS background configuration check failed.');
  process.exitCode = 1;
});
