import {test} from 'node:test';
import assert from 'node:assert/strict';
import {responsiveLayout} from '../mobile/src/responsive-layout.ts';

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

test('the long search keeps its own row when controls need more space', () => {
  assert.equal(layout(744, 1.3).columns, true);
  assert.equal(layout(744, 1.3).headerControlsInline, false);
  assert.equal(layout(840, 1.3).headerControlsInline, false);
  assert.equal(layout(1024, 1.3).headerControlsInline, true);
  assert.equal(layout(360, 0.85).headerControlsInline, false);
});

test('landscape and split windows respond to live dimensions and insets', () => {
  assert.equal(layout(840, 1.3, 400).compactHeader, true);
  assert.equal(layout(840, 1.3, 900).compactHeader, false);
  assert.equal(layout(600, 1.3, 400).compactHeader, false);
  assert.equal(layout(840, 1.3, 400, 40, 40).compactHeader, false);
  assert.equal(layout(320, 1.3).compactTabs, true);
  assert.equal(layout(600, 1).compactTabs, false);
});

test('layout decisions follow fold, split, text size, and inset transitions', () => {
  const steps = [layout(360), layout(840), layout(840, 1.3), layout(600, 1.3), layout(840, 1.3, 900, 60, 60), layout(360)];
  assert.deepEqual(steps.map((step) => step.columns), [false, true, true, false, false, false]);
  assert.deepEqual(steps.map((step) => step.filterColumns), [false, true, true, false, true, false]);
});
