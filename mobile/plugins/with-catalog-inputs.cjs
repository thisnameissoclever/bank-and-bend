const START = '// @generated begin bank-and-bend bundle inputs';
const END = '// @generated end bank-and-bend bundle inputs';

const BUNDLE_INPUTS = `${START}
tasks.matching { it.name.startsWith('createBundle') && it.name.endsWith('JsAndAssets') }.configureEach {
    inputs.file(new File(rootProject.projectDir, '../generated/catalog.json'))
    inputs.file(new File(rootProject.projectDir, '../package.json'))
    inputs.file(new File(rootProject.projectDir, '../pnpm-lock.yaml'))
    inputs.file(new File(rootProject.projectDir, '../../lib/package.json'))
    inputs.files(fileTree(dir: new File(rootProject.projectDir, '../../lib'), includes: ['**/*.ts', '**/*.tsx'], excludes: ['node_modules/**']))
}
${END}`;

function addBundleInputs(contents) {
  const start = contents.indexOf(START);
  const end = contents.indexOf(END);
  if (start === -1 && end === -1) return `${contents.trimEnd()}\n\n${BUNDLE_INPUTS}\n`;
  if (start === -1 || end < start || contents.indexOf(START, start + START.length) !== -1 || contents.indexOf(END, end + END.length) !== -1) {
    throw new Error('Invalid bank-and-bend bundle inputs markers in app build.gradle');
  }
  return contents.slice(0, start) + BUNDLE_INPUTS + contents.slice(end + END.length);
}

function withCatalogInputs(config) {
  const { withAppBuildGradle } = require('expo/config-plugins');
  return withAppBuildGradle(config, config => {
    if (config.modResults.language !== 'groovy') throw new Error('Expected a Groovy app build.gradle');
    config.modResults.contents = addBundleInputs(config.modResults.contents);
    return config;
  });
}

module.exports = withCatalogInputs;
module.exports.addBundleInputs = addBundleInputs;
