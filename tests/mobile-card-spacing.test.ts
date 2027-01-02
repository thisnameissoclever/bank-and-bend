import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as model from '../lib/model.ts';
import * as season from '../lib/seasonality.ts';
import * as stocking from '../lib/stocking-view.ts';
import * as display from '../lib/stocking-display.ts';
import {densityMetrics} from '../mobile/src/display-density.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
type Node = {type: unknown; props: Record<string, any>; children: Node[]};
const react = {
  createElement: (type: unknown, props: Record<string, any> | null, ...children: Node[]): Node => ({type, props: props ?? {}, children: children.flat(Infinity)}),
  memo: (component: unknown) => component,
};
const styles = (file: string) => load(file, {'react-native': {StyleSheet: {create: (value: unknown) => value}}}).s;
function load(file: string, mocks: Record<string, any>): any {
  const source = readFileSync(new URL(`../mobile/src/${file}`, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React}}).outputText;
  const module = {exports: {}};
  new Function('require', 'module', 'exports', compiled)((name: string) => {
    if (name in mocks) return mocks[name];
    throw new Error(`Unexpected import ${name}`);
  }, module, module.exports);
  return module.exports;
}
const flatten = (value: any): Record<string, any> => Object.assign({}, ...(Array.isArray(value) ? value.flat(Infinity) : [value]).filter(Boolean));
const native = {View: 'View', Text: 'Text', Pressable: 'Pressable', Alert: {}, Linking: {}};
const spots: model.Spot[] = JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8'));
const spot = spots.find(s => s.id === 'or-walter-bank');
assert.ok(spot);
function render(file: string, exportName: string, density: typeof densityMetrics.balanced): Node {
  const mocks = {
    react: {...react, default: react}, 'react-native': native,
    'react-native-svg': {default: 'Svg', Path: 'Path'},
    '@bank-and-bend/core/model': model, '@bank-and-bend/core/seasonality': season,
    '@bank-and-bend/core/stocking-view': stocking, '@bank-and-bend/core/stocking-display': display,
    './ExploreIcons': {Icon: 'Icon'}, './DisplayDensity': {useDisplayDensity: () => density},
    './explore-styles': {s: styles('explore-styles.ts')}, './stocking-styles': {s: styles('stocking-styles.ts')},
  };
  return load(file, mocks)[exportName]({
    spot, weights: model.WEIGHTS, day: '2027-01-01', options: stocking.DEFAULT_STOCKING,
    onSpot() {}, onHistory() {}, onShowMap() {}, highlighted: false,
  });
}
function effectiveHeight(style: Record<string, any>): number {
  return style.minHeight - (style.borderTopWidth ?? 0) - (style.borderBottomWidth ?? 0);
}

test('native cards leave no trailing padding after their map action', () => {
  for (const density of Object.values(densityMetrics)) {
    for (const [file, name] of [['ExploreCard.tsx', 'ExploreCard'], ['StockingCard.tsx', 'StockingCard']]) {
      const card = render(file, name, density);
      const outer = flatten(card.props.style);
      const map = card.children.at(-1)!;
      const mapStyle = flatten(map.props.style);
      assert.equal(outer.paddingBottom ?? outer.paddingVertical ?? outer.padding ?? 0, 0, name);
      assert.equal(effectiveHeight(mapStyle), 44, name);
      assert.equal(mapStyle.borderTopWidth, 1, name);
      assert.equal(flatten(card.children[0].props.style).paddingTop, density.cardPadding, name);
      if (name === 'StockingCard') {
        const footer = card.children.at(-2)!;
        const footerStyle = flatten(footer.props.style);
        assert.equal(footerStyle.paddingTop ?? footerStyle.paddingVertical ?? footerStyle.padding ?? 0, 0);
        assert.equal(mapStyle.marginTop ?? 0, 0);
        assert.equal(footerStyle.flexWrap, 'wrap');
        for (const action of footer.children.slice(1)) assert.ok(effectiveHeight(flatten(action.props.style)) >= 44);
      }
    }
    const preview = render('SpotPreview.tsx', 'SpotPreview', density);
    assert.equal(flatten(preview.props.style).padding, density.cardPadding);
  }
});
