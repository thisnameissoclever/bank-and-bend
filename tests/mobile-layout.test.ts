import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detailTabLayout, previewHeight, previewMapHeight, previewMaxHeight, responsiveLayout} from '../mobile/src/responsive-layout.ts';
import {menuLayout} from '../mobile/src/menu-layout.ts';

const layout = (width: number, fontScale = 1, height = 900, insetLeft = 0, insetRight = 0) =>
  responsiveLayout({width, height, fontScale, insetLeft, insetRight});

test('columns fit the available width and text size', () => {
  for (const width of [320, 360]) {
    for (const scale of [0.85, 1, 1.3]) assert.equal(layout(width, scale).columns, false);
  }
  assert.equal(layout(600).columns, true);
  assert.equal(layout(673, 1.3).columns, false);
  assert.equal(layout(700, 1.3).columns, false);
  assert.equal(layout(744, 1.3).columns, true);
  assert.equal(layout(840, 1.3).columns, true);
  assert.equal(layout(1024, 1.3).columns, true);
  assert.equal(layout(700, 1, 900, 40, 100).columns, false);
});

test('menu covers narrow screens and keeps a 380 point panel on wider screens', () => {
  for (const width of [320, 360, 390, 420]) {
    assert.equal(menuLayout(width, 'map', false).panelWidth, '100%');
  }
  for (const width of [421, 600, 800]) {
    assert.equal(menuLayout(width, 'map', false).panelWidth, 380);
  }
  assert.equal(menuLayout(layout(440, 1, 400, 20, 20).availableWidth, 'map', false).panelWidth, '100%');
});

test('menu offers sorting for lists and map style in both views when online', () => {
  for (const offline of [false, true]) {
    const list = menuLayout(390, 'list', offline);
    assert.equal(list.showSort, true);
    assert.equal(list.showMapStyle, !offline);
  }
  assert.equal(menuLayout(390, 'map', false).showSort, false);
  assert.equal(menuLayout(390, 'map', false).showMapStyle, true);
  assert.equal(menuLayout(390, 'map', true).showMapStyle, false);
});

test('detail tabs stay in one row when they fit and form equal pairs when compact', () => {
  assert.equal(layout(390, 1.24).compactTabs, false);
  assert.equal(layout(390, 1.3).compactTabs, false);
  const boundary = 46 + 248 * 1.3;
  assert.equal(layout(boundary, 1.3).compactTabs, false);
  assert.equal(layout(boundary - 0.01, 1.3).compactTabs, true);
  assert.equal(layout(390, 1.3, 900, 11, 11).compactTabs, true);
  assert.equal(layout(320, 1.3).compactTabs, true);
  assert.equal(detailTabLayout.inlineWrap, 'nowrap');
  assert.equal(detailTabLayout.compactWrap, 'wrap');
  assert.equal(detailTabLayout.compactBasis, '50%');
});

test('layout decisions follow fold, split, text size, and inset transitions', () => {
  const steps = [layout(360), layout(840), layout(840, 1.3), layout(600, 1.3), layout(840, 1.3, 900, 60, 60), layout(360)];
  assert.deepEqual(steps.map((step) => step.columns), [false, true, true, false, false, false]);
  assert.deepEqual(steps.map((step) => step.filterColumns), [false, true, true, false, true, false]);
});

test('preview leaves room for the map and caps its height', () => {
  assert.equal(previewMaxHeight(0), 0);
  assert.equal(previewMaxHeight(160), 80);
  assert.equal(previewMaxHeight(200), 100);
  assert.equal(previewMaxHeight(300), 120);
  assert.equal(previewMaxHeight(430), 250);
  assert.equal(previewMaxHeight(900), 250);
});

test('preview uses measured content up to the available cap', () => {
  assert.equal(previewHeight(500, null), 250);
  assert.equal(previewHeight(500, 0), 250);
  assert.equal(previewHeight(500, 180), 180);
  assert.equal(previewHeight(500, 300), 250);
  assert.equal(previewHeight(200, 180), 100);
});

test('map and preview share the measured container height', () => {
  assert.equal(previewHeight(730, 167.5), 167.5);
  assert.equal(previewMapHeight(730, 167.5), 562.5);
});
