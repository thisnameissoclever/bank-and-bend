import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dotHitSlop, dotHitSlops, hitTestMarker, layoutMarkers, resolveIosMarkerPress, resolveLocalPress, resolveNativePress, type MarkerLayout, type Rect} from '../mobile/src/marker-layout.ts';

type Point = {id: string; x: number; y: number; score: number | null};
const layout = (points: Point[], mode: 'comfy' | 'balanced' | 'dense' = 'balanced', stocking = false, scale = 1) => layoutMarkers(points, 400, 600, mode, stocking, scale);
const absolute = (point: Point, marker: MarkerLayout, rect: Rect): Rect => ({...rect, x: point.x - marker.anchorX + rect.x, y: point.y - marker.anchorY + rect.y});
const collision = (a: Rect, b: Rect, gap = 0) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
const badgeSet = (points: Point[], mode: 'comfy' | 'balanced' | 'dense') => new Set(layout(points, mode).flatMap((m, i) => m.badge ? [points[i].id] : []));

test('a 64 pixel pair keeps both scores and dot anchors', () => {
  const points = [{id: 'a', x: 160, y: 240, score: 5}, {id: 'b', x: 224, y: 240, score: 4}];
  for (const m of layout(points)) assert.ok(m.badge);
  for (const [i, m] of layout(points).entries()) {
    const offlineLeft = points[i].x - m.anchorX;
    const offlineTop = points[i].y - m.anchorY;
    const nativeAnchor = {x: m.anchorX / m.width, y: m.anchorY / m.height};
    assert.equal(offlineLeft + nativeAnchor.x * m.width, points[i].x);
    assert.equal(offlineTop + nativeAnchor.y * m.height, points[i].y);
  }
});

test('density modes preserve balanced placements and enforce their spacing', () => {
  const points = Array.from({length: 30}, (_, i) => ({id: String(i).padStart(2, '0'), x: 40 + i % 6 * 25, y: 80 + Math.floor(i / 6) * 25, score: 10 - i / 10}));
  const comfy = badgeSet(points, 'comfy'), balanced = badgeSet(points, 'balanced'), dense = badgeSet(points, 'dense');
  assert.ok([...comfy].every(id => balanced.has(id)));
  assert.ok([...balanced].every(id => dense.has(id)));
  assert.ok(comfy.size < balanced.size && balanced.size < dense.size);
  const comfortableLayout = layout(points, 'comfy'), balancedLayout = layout(points, 'balanced'), denseLayout = layout(points, 'dense');
  for (const [i, point] of points.entries()) {
    const balancedBadge = balancedLayout[i].badge;
    if (comfortableLayout[i].badge && balancedBadge) assert.deepEqual(absolute(point, comfortableLayout[i], comfortableLayout[i].badge!), absolute(point, balancedLayout[i], balancedBadge));
    if (balancedBadge && denseLayout[i].badge) assert.deepEqual(absolute(point, balancedLayout[i], balancedBadge), absolute(point, denseLayout[i], denseLayout[i].badge!));
  }
  for (const [mode, gap] of [['comfy', 24], ['balanced', 12], ['dense', 2]] as const) {
    const layouts = layout(points, mode);
    const boxes = layouts.flatMap((m, i) => m.badge ? [absolute(points[i], m, m.badge)] : []);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.equal(collision(boxes[i], boxes[j], gap), false);
  }
});

test('stable tie breaks choose the same spots regardless of input order', () => {
  const points = [{id: 'b', x: 200, y: 200, score: 4}, {id: 'a', x: 200, y: 200, score: 4}];
  const first = badgeSet(points, 'balanced'), reversed = badgeSet([...points].reverse(), 'balanced');
  assert.deepEqual(first, reversed);
  // Coincident dots cannot receive a badge without covering the other dot.
  assert.equal(first.size, 0);
  const nearby = [{id: 'b', x: 200, y: 200, score: 4}, {id: 'a', x: 205, y: 200, score: 4}];
  assert.deepEqual(badgeSet(nearby, 'balanced'), badgeSet([...nearby].reverse(), 'balanced'));
});

test('unlabelled, edge, and outside points retain centered individual dots', () => {
  const points = [{id: 'edge', x: 0, y: 0, score: 8}, {id: 'out', x: -200, y: 200, score: 8}, {id: 'invalid', x: NaN, y: 200, score: null}];
  for (const marker of layout(points)) assert.deepEqual(marker, {width: 14, height: 14, anchorX: 7, anchorY: 7});
});

test('labels stay inside edges and clear controls and legends', () => {
  for (const stocking of [false, true]) {
    const points = [{id: 'left', x: 10, y: 100, score: 8}, {id: 'right', x: 390, y: 280, score: 7}, {id: 'legend', x: 100, y: stocking ? 90 : 45, score: 9}, {id: 'controls', x: 370, y: 490, score: 6}];
    const fixed: Rect[] = [{x: 334, y: 414, width: 66, height: 186}, stocking ? {x: 10, y: 10, width: 165, height: 90} : {x: 10, y: 10, width: 147, height: 40}];
    for (const [i, m] of layout(points, 'dense', stocking).entries()) for (const local of [m.badge, m.name]) if (local) {
      const rect = absolute(points[i], m, local);
      assert.ok(rect.x >= 4 && rect.y >= 4 && rect.x + rect.width <= 396 && rect.y + rect.height <= 596);
      assert.ok(fixed.every(f => !collision(rect, f, 3)));
    }
  }
});

test('isolated names fit with edge adjustment and remain clear of all labels', () => {
  const points = [{id: 'edge', x: 20, y: 180, score: 9}, {id: 'other', x: 280, y: 290, score: 8}];
  const markers = layout(points);
  assert.ok(markers.every(m => m.name));
  const boxes = markers.flatMap((m, i) => [m.badge, m.name].flatMap(r => r ? [absolute(points[i], m, r)] : []));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.equal(collision(boxes[i], boxes[j]), false);
});

test('stocking and larger text reserve enough space; small font keeps baseline size', () => {
  const points = [{id: 'a', x: 200, y: 200, score: 8}];
  assert.equal(layout(points)[0].badge?.width, 34);
  assert.equal(layout(points, 'balanced', false, .85)[0].badge?.width, 34);
  assert.equal(layout(points, 'balanced', true)[0].badge?.width, 100);
  assert.equal(layout(points, 'balanced', true, 1.3)[0].badge?.width, 130);
  assert.equal(layout(points, 'balanced', false, 1.3)[0].name?.width, 208);
});

test('every score and name clears every other dot', () => {
  const points = Array.from({length: 25}, (_, i) => ({id: String(i), x: 30 + (i % 5) * 65, y: 40 + Math.floor(i / 5) * 70, score: 10 - i / 10}));
  for (const mode of ['comfy', 'balanced', 'dense'] as const) for (const stocking of [false, true]) {
    for (const [index, marker] of layout(points, mode, stocking).entries()) for (const local of [marker.badge, marker.name]) if (local) {
      const rect = absolute(points[index], marker, local);
      for (const [otherIndex, point] of points.entries()) if (otherIndex !== index) {
        const x = Math.max(rect.x, Math.min(rect.x + rect.width, point.x));
        const y = Math.max(rect.y, Math.min(rect.y + rect.height, point.y));
        assert.ok(Math.hypot(point.x - x, point.y - y) >= 8);
      }
    }
  }
});

test('unscored spots retain labels, including stocking flags', () => {
  const points = [{id: 'unscored', x: 100, y: 200, score: null}];
  for (const stocking of [false, true]) {
    const result = layout(points, 'balanced', stocking)[0];
    assert.ok(result.badge);
    assert.ok(result.name);
    assert.equal(result.badge.width, stocking ? 100 : 34);
  }
});

test('transparent marker bounds do not cover another dot center', () => {
  const points = [{id: 'named', x: 100, y: 100, score: 9}, {id: 'other', x: 30, y: 80, score: 8}];
  for (const mode of ['comfy', 'balanced', 'dense'] as const) {
    const markers = layout(points, mode);
    assert.ok(markers[0].badge);
    assert.equal(markers[0].name, undefined);
    for (const [index, marker] of markers.entries()) {
      const bounds = {x: points[index].x - marker.anchorX, y: points[index].y - marker.anchorY, width: marker.width, height: marker.height};
      for (const [otherIndex, other] of points.entries()) if (otherIndex !== index)
        assert.ok(other.x < bounds.x || other.x > bounds.x + bounds.width || other.y < bounds.y || other.y > bounds.y + bounds.height);
    }
  }
});

test('finite scores take priority over unscored spots with stable IDs', () => {
  const points = Array.from({length: 30}, (_, i) => ({id: String(i).padStart(2, '0'), x: 40 + i % 6 * 25, y: 80 + Math.floor(i / 6) * 25, score: i === 29 ? 1 : null}));
  const markers = layout(points);
  assert.ok(markers[29].badge);
  assert.deepEqual(badgeSet(points, 'balanced'), badgeSet([...points].reverse(), 'balanced'));
});

function assertLabelBoundsClear(points: Point[], mode: 'comfy' | 'balanced' | 'dense', stocking = false) {
  const markers = layout(points, mode, stocking);
  for (const [i, marker] of markers.entries()) for (const rect of [marker.badge, marker.name]) if (rect) {
    const label = absolute(points[i], marker, rect);
    for (const [j, other] of markers.entries()) if (j !== i && other.badge) {
      const bounds = {x: points[j].x - other.anchorX, y: points[j].y - other.anchorY, width: other.width, height: other.height};
      assert.equal(collision(label, bounds), false, `${points[i].id} label intersects ${points[j].id} marker`);
    }
  }
}

test('marker touch bounds leave other visible scores and names accessible in both input orders', () => {
  const points = [{id: 'b', x: 258.9, y: 25, score: 3}, {id: 'a', x: 350.5, y: 59, score: 4}];
  for (const order of [points, [...points].reverse()]) {
    const markers = layout(order, 'dense');
    assert.ok(markers.every(marker => marker.badge));
    assertLabelBoundsClear(order, 'dense');
  }
});

test('marker touch bounds protect scores and names throughout the viewport', () => {
  const points = Array.from({length: 35}, (_, i) => ({id: String(i), x: 10 + (i % 7) * 62.7, y: 20 + Math.floor(i / 7) * 90.3, score: 10 - i / 10}));
  for (const mode of ['comfy', 'balanced', 'dense'] as const) for (const stocking of [false, true])
    assertLabelBoundsClear(points, mode, stocking);
});

test('expanded name touch bounds leave the neighboring dot unobstructed', () => {
  const points = [{id: 'named', x: 100, y: 100, score: 9}, {id: 'other', x: 183, y: 100, score: 8}];
  const marker = layout(points)[0];
  assert.ok(marker.badge);
  assert.equal(marker.name, undefined);
});

test('dot hit padding stays clear of rendered marker bounds', () => {
  const dot: MarkerLayout = {width: 14, height: 14, anchorX: 7, anchorY: 7};
  const label: MarkerLayout = {width: 34, height: 40, anchorX: 17, anchorY: 33, badge: {x: 0, y: 0, width: 34, height: 21}};
  assert.equal(dotHitSlop(0, [{x: 100, y: 100}], [dot]), 10);
  assert.equal(dotHitSlop(0, [{x: 100, y: 100}, {x: 120, y: 100}], [dot, dot]), 6);
  assert.equal(dotHitSlop(0, [{x: 100, y: 100}, {x: 110, y: 100}], [dot, dot]), 0);
  assert.equal(dotHitSlop(0, [{x: 100, y: 100}, {x: 100, y: 140}], [dot, label]), 0);
  assert.equal(dotHitSlop(1, [{x: 100, y: 100}, {x: 100, y: 140}], [dot, label]), 0);
  assert.equal(dotHitSlop(0, [{x: 100, y: 100}, {x: 120, y: 120}], [dot, dot]), 6);
});


test('hit testing selects shifted labels, nearby dots, and rejects transparent bounds', () => {
  const points = [{x: 100, y: 100}, {x: 111, y: 100}];
  const markers: MarkerLayout[] = [
    {width: 70, height: 70, anchorX: 50, anchorY: 50, badge: {x: 0, y: 0, width: 34, height: 21}, name: {x: 0, y: 25, width: 30, height: 15}},
    {width: 14, height: 14, anchorX: 7, anchorY: 7},
  ];
  assert.equal(hitTestMarker({x: 60, y: 60}, points, markers), 0);
  assert.equal(hitTestMarker({x: 55, y: 80}, points, markers), 0);
  assert.equal(hitTestMarker({x: 108, y: 100}, points, markers), 1);
  assert.equal(hitTestMarker({x: 102, y: 100}, points, markers), 0);
  assert.equal(hitTestMarker({x: 90, y: 90}, points, markers), null);
  assert.equal(hitTestMarker({x: NaN, y: 60}, points, markers), null);
});


test('confirmed native presses use visible hits, native fallback, and reject gestures', () => {
  const points = [{x: 100, y: 100}, {x: 150, y: 100}];
  const markers: MarkerLayout[] = [
    {width: 34, height: 40, anchorX: 17, anchorY: 33, badge: {x: 0, y: 0, width: 34, height: 21}},
    {width: 14, height: 14, anchorX: 7, anchorY: 7},
  ];
  assert.equal(resolveNativePress(points, markers, {touch: {x: 100, y: 75}, markerIndex: 1, blocked: false}), 0);
  assert.equal(resolveNativePress(points, markers, {touch: {x: 158, y: 100}, markerIndex: 1, blocked: false}), 1);
  assert.equal(resolveNativePress(points, markers, {markerIndex: 1, blocked: false}), 1);
  assert.equal(resolveNativePress(points, markers, {mapPoint: {x: 100, y: 75}, blocked: false}), 0);
  assert.equal(resolveNativePress(points, markers, {mapPoint: {x: 300, y: 300}, blocked: false}), null);
  assert.equal(resolveNativePress(points, markers, {touch: {x: 100, y: 75}, markerIndex: 1, blocked: true}), null);
});


test('labels avoid the list and close preview controls', () => {
  const points = [{id: 'bottom', x: 200, y: 530, score: 8}, {id: 'top', x: 300, y: 65, score: 7}];
  const fixed: Rect[] = [{x: 145, y: 535, width: 110, height: 55}, {x: 250, y: 10, width: 140, height: 44}];
  const markers = layoutMarkers(points, 400, 600, 'dense', false, 1, {list: true, close: true});
  for (const [i, marker] of markers.entries()) for (const local of [marker.badge, marker.name]) if (local)
    assert.ok(fixed.every(rect => !collision(absolute(points[i], marker, local), rect, 3)));
});


test('short map reserves the left legend and horizontal controls at large text size', () => {
  const points = [{id: 'left', x: 100, y: 70, score: 8}, {id: 'right', x: 300, y: 130, score: 7}];
  const fixed: Rect[] = [{x: 10, y: 10, width: 165 * 1.3, height: 90 * 1.3}, {x: 196, y: 114, width: 194, height: 66}, {x: 10, y: 115, width: 110 * 1.3, height: 55}, {x: 390 - 150 * 1.3, y: 10, width: 140 * 1.3, height: 44 * 1.3}];
  const markers = layoutMarkers(points, 390, 180, 'dense', true, 1.3, {list: true, close: true, compact: true});
  for (const [i, marker] of markers.entries()) for (const local of [marker.badge, marker.name]) if (local)
    assert.ok(fixed.every(rect => !collision(absolute(points[i], marker, local), rect, 3)));
});


test('indexed offline hit areas match the full scan for visible dots', () => {
  const points = Array.from({length: 300}, (_, i) => ({id: String(i), x: (i * 79) % 600 - 100, y: (i * 137) % 800 - 100, score: i % 10}));
  for (const mode of ['comfy', 'balanced', 'dense'] as const) {
    const markers = layout(points, mode, true, 1.15);
    const slops = dotHitSlops(points, markers, 400, 600);
    for (const [i, point] of points.entries()) {
      if (point.x >= 0 && point.x <= 400 && point.y >= 0 && point.y <= 600)
        assert.equal(slops[i], dotHitSlop(i, points, markers));
    }
  }
});


test('local presses resolve the closest visible dot and label before the receiving marker', () => {
  const points = [{x: 100, y: 100}, {x: 108, y: 100}];
  const markers: MarkerLayout[] = [
    {width: 60, height: 40, anchorX: 7, anchorY: 30, badge: {x: 15, y: 0, width: 34, height: 21}},
    {width: 14, height: 14, anchorX: 7, anchorY: 7},
  ];
  const origin = {x: 25, y: 50};
  assert.equal(resolveLocalPress(points, markers, 1, {pageX: 127, pageY: 150}, origin), 0);
  assert.equal(resolveLocalPress(points, markers, 0, {pageX: 132, pageY: 150}, origin), 1);
  assert.equal(resolveLocalPress(points, markers, 1, {pageX: 150, pageY: 130}, origin), 0);
  // A tap in transparent space or added hit padding keeps the receiving marker.
  assert.equal(resolveLocalPress(points, markers, 1, {pageX: 120, pageY: 140}, origin), 1);
  // Accessibility activation and an unavailable measurement retain the requested marker.
  assert.equal(resolveLocalPress(points, markers, 1), 1);
  assert.equal(resolveLocalPress(points, markers, 1, {pageX: 127, pageY: 150}, null), 1);
});


test('iOS marker presses use a recent projected physical touch and retain direct activation fallback', () => {
  const points = [{x: 100, y: 100}, {x: 108, y: 100}];
  const markers: MarkerLayout[] = points.map(() => ({width: 14, height: 14, anchorX: 7, anchorY: 7}));
  const touch = {x: 102, y: 100, started: 1000, ended: 1050, valid: true, blocked: false, consumed: false};
  assert.equal(resolveIosMarkerPress(points, markers, 1, touch, 1100, true), 0);
  assert.equal(resolveIosMarkerPress(points, markers, 1, touch, 1100, false), 1);
  assert.equal(resolveIosMarkerPress(points, markers, 1, null, 1100, true), 1);
  assert.equal(resolveIosMarkerPress(points, markers, 1, touch, 1800, true), 1);
  assert.equal(resolveIosMarkerPress(points, markers, 1, {...touch, valid: false}, 1100, true), 1);
  assert.equal(resolveIosMarkerPress(points, markers, 1, {...touch, blocked: true}, 1100, true), null);
  assert.equal(resolveIosMarkerPress(points, markers, 1, {...touch, consumed: true}, 1100, true), null);
});
