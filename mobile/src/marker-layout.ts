import type {MapScoreSpacing} from './map-score-spacing.ts';

export type Rect = {x: number; y: number; width: number; height: number};
export type MarkerLayout = {width: number; height: number; anchorX: number; anchorY: number; badge?: Rect; name?: Rect};
type LayoutPoint = {id: string; x: number; y: number; score: number | null};
type Placed = {index: number; rect: Rect; bounds: Rect};

const DOT_RADIUS = 7;
const overlaps = (a: Rect, b: Rect, gap = 0) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
const touchesDot = (rect: Rect, point: LayoutPoint) => {
  const x = Math.max(rect.x, Math.min(rect.x + rect.width, point.x));
  const y = Math.max(rect.y, Math.min(rect.y + rect.height, point.y));
  return Math.hypot(point.x - x, point.y - y) < DOT_RADIUS + 1;
};

const markerBounds = (point: LayoutPoint, ...rects: (Rect | undefined)[]): Rect => {
  const parts: Rect[] = [{x: point.x - DOT_RADIUS, y: point.y - DOT_RADIUS, width: 14, height: 14}, ...rects.filter((rect): rect is Rect => rect !== undefined)];
  const left = Math.min(...parts.map(rect => rect.x));
  const top = Math.min(...parts.map(rect => rect.y));
  const right = Math.max(...parts.map(rect => rect.x + rect.width));
  const bottom = Math.max(...parts.map(rect => rect.y + rect.height));
  return {x: left, y: top, width: right - left, height: bottom - top};
};
const containsPoint = (rect: Rect, point: LayoutPoint) =>
  point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;

// A viewport grid keeps collision checks local while retaining the exact geometry tests.
class SpatialIndex<T> {
  private cells = new Map<string, T[]>();
  private readonly cellSize = 128;
  private keys(rect: Rect): string[] {
    const keys: string[] = [];
    for (let x = Math.floor(rect.x / this.cellSize); x <= Math.floor((rect.x + rect.width) / this.cellSize); x++)
      for (let y = Math.floor(rect.y / this.cellSize); y <= Math.floor((rect.y + rect.height) / this.cellSize); y++) keys.push(`${x},${y}`);
    return keys;
  }
  add(rect: Rect, value: T) {
    for (const key of this.keys(rect)) {
      const cell = this.cells.get(key);
      if (cell) cell.push(value); else this.cells.set(key, [value]);
    }
  }
  *values(rect: Rect, margin = 0): IterableIterator<T> {
    const expanded = {x: rect.x - margin, y: rect.y - margin, width: rect.width + 2 * margin, height: rect.height + 2 * margin};
    const found = new Set<T>();
    for (const key of this.keys(expanded)) for (const value of this.cells.get(key) ?? []) {
      if (!found.has(value)) { found.add(value); yield value; }
    }
  }
  query(rect: Rect, margin = 0): T[] {
    return [...this.values(rect, margin)];
  }
}

/** All positions are in map coordinates; returned rectangles are local to each marker. */
export function layoutMarkers(points: LayoutPoint[], width: number, height: number, spacing: MapScoreSpacing, stocking: boolean, fontScale: number, overlays: {list?: boolean; close?: boolean; compact?: boolean} = {}): MarkerLayout[] {
  const scale = Number.isFinite(fontScale) ? Math.max(1, fontScale) : 1;
  const badgeWidth = (stocking ? 100 : 34) * scale;
  const badgeHeight = (stocking ? 25 : 21) * scale;
  const controls: Rect[] = [
    overlays.compact ? {x: width - 194, y: height - 66, width: 194, height: 66} : {x: width - 66, y: height - 186, width: 66, height: 186},
    stocking
      ? {x: 10, y: 10, width: 165 * scale, height: 90 * scale}
      : {x: 10, y: 10, width: 147 * scale, height: 40 * scale},
    ...(overlays.list ? [{x: overlays.compact ? 10 : width / 2 - 55 * scale, y: height - 65, width: 110 * scale, height: 55}] : []),
    ...(overlays.close ? [{x: width - 150 * scale, y: 10, width: 140 * scale, height: 44 * scale}] : []),
  ];
  const inside = (r: Rect) => r.x >= 4 && r.y >= 4 && r.x + r.width <= width - 4 && r.y + r.height <= height - 4;
  const clearFixed = (r: Rect) => controls.every(control => !overlaps(r, control, 3));
  const ranked = points.map((point, index) => ({point, index})).filter(({point}) =>
    Number.isFinite(point.x) && Number.isFinite(point.y) && (point.score === null || Number.isFinite(point.score)) &&
    point.x >= DOT_RADIUS && point.x <= width - DOT_RADIUS && point.y >= DOT_RADIUS && point.y <= height - DOT_RADIUS
  ).sort((a, b) => ((b.point.score ?? -Infinity) - (a.point.score ?? -Infinity)) || (a.point.id < b.point.id ? -1 : a.point.id > b.point.id ? 1 : a.index - b.index));
  const pointGrid = new SpatialIndex<{point: LayoutPoint; index: number}>();
  points.forEach((point, index) => {
    if (Number.isFinite(point.x) && Number.isFinite(point.y)) pointGrid.add({x: point.x, y: point.y, width: 0, height: 0}, {point, index});
  });
  const candidates = (p: LayoutPoint, diagonal: boolean): Rect[] => {
    const x = p.x, y = p.y, w = badgeWidth, h = badgeHeight;
    const positions = [
      [x - w / 2, y - 5 - h], [x - w / 2, y + 5],
      [x + 5, y - h / 2], [x - 5 - w, y - h / 2],
    ];
    if (diagonal) positions.push([x + 3, y - h - 4], [x - 3 - w, y - h - 4], [x + 3, y + 4], [x - 3 - w, y + 4]);
    for (const offset of diagonal ? [DOT_RADIUS, 11] : [DOT_RADIUS]) {
      for (const left of [x - offset, x + offset - w])
        for (const top of [y - h - 5, y + 5]) positions.push([left, top]);
    }
    if (diagonal) for (const top of [y - 7, y + 7 - h])
      for (const left of [x - 5 - w, x + 5]) positions.push([left, top]);
    return positions.map(([left, top]) => ({x: Math.round(left), y: Math.round(top), width: w, height: h}));
  };
  const addCandidates = (placed: Placed[], gap: number, diagonal: boolean) => {
    const placedGrid = new SpatialIndex<Placed>();
    const placedIndices = new Set<number>();
    for (const item of placed) { placedGrid.add(item.bounds, item); placedIndices.add(item.index); }
    for (const {point, index} of ranked) {
      if (placedIndices.has(index)) continue;
      const dotBounds = markerBounds(point);
      for (const rect of candidates(point, diagonal)) {
        const bounds = markerBounds(point, rect);
        if (!inside(rect) || !clearFixed(rect) || pointGrid.query(bounds, DOT_RADIUS + 1).some(({point: other, index: i}) => i !== index &&
            (touchesDot(rect, other) || containsPoint(bounds, other) || (touchesDot(bounds, other) && !touchesDot(dotBounds, other)))) ||
            placedGrid.query(bounds, gap).some(other => overlaps(rect, other.rect, gap) || overlaps(bounds, other.rect) || overlaps(other.bounds, rect))) continue;
        const item = {index, rect, bounds};
        placed.push(item); placedGrid.add(bounds, item); placedIndices.add(index);
        break;
      }
    }
  };
  const balanced: Placed[] = [];
  addCandidates(balanced, 12, false);
  let badges: Placed[];
  if (spacing === 'comfy') {
    badges = [];
    const comfyGrid = new SpatialIndex<Placed>();
    for (const item of balanced) if (!comfyGrid.query(item.rect, 24).some(other => overlaps(item.rect, other.rect, 24))) {
      badges.push(item); comfyGrid.add(item.rect, item);
    }
  } else {
    badges = [...balanced];
    if (spacing === 'dense') addCandidates(badges, 2, true);
  }
  // Names are placed after every score, and may never obscure another marker or label.
  const names: Placed[] = [];
  const currentBounds = new Map(badges.map(badge => [badge.index, badge.bounds]));
  const badgeByIndex = new Map(badges.map(badge => [badge.index, badge]));
  const badgeGrid = new SpatialIndex<Placed>();
  for (const badge of badges) badgeGrid.add(badge.bounds, badge);
  const nameGrid = new SpatialIndex<Placed>();
  const nameWidth = 160 * scale, nameHeight = 52 * scale;
  for (const {point, index} of ranked) {
    const badge = badgeByIndex.get(index);
    if (!badge || width < nameWidth + 8) continue;
    const left = Math.max(4, Math.min(width - 4 - nameWidth, Math.round(point.x - nameWidth / 2)));
    const top = Math.round(Math.max(point.y + 10, badge.rect.y + badge.rect.height + 3));
    const rect = {x: left, y: top, width: nameWidth, height: nameHeight};
    const bounds = markerBounds(point, badge.rect, rect);
    if (!inside(rect) || !clearFixed(rect) || pointGrid.query(bounds, DOT_RADIUS + 1).some(({point: other, index: i}) => i !== index && touchesDot(bounds, other)) ||
        badgeGrid.query(bounds, 3).some(other => overlaps(rect, other.rect, 3) || (other.index !== index &&
          (overlaps(bounds, other.rect) || overlaps(currentBounds.get(other.index)!, rect)))) ||
        nameGrid.query(bounds, 3).some(other => overlaps(rect, other.rect, 3) || overlaps(bounds, other.rect) || overlaps(other.bounds, rect))) continue;
    const item = {index, rect, bounds};
    names.push(item); nameGrid.add(bounds, item);
    currentBounds.set(index, bounds);
    badgeGrid.add(bounds, badge);
  }
  const nameByIndex = new Map(names.map(name => [name.index, name]));
  return points.map((point, index) => {
    const badge = badgeByIndex.get(index)?.rect;
    const name = nameByIndex.get(index)?.rect;
    if (!badge) return {width: 14, height: 14, anchorX: 7, anchorY: 7};
    const bounds = markerBounds(point, badge, name);
    const local = (rect: Rect): Rect => ({...rect, x: rect.x - bounds.x, y: rect.y - bounds.y});
    return {width: bounds.width, height: bounds.height, anchorX: point.x - bounds.x, anchorY: point.y - bounds.y,
      badge: local(badge), ...(name ? {name: local(name)} : {})};
  });
}

/** Limit added dot touch area to the nearest other rendered marker. */
export function dotHitSlop(index: number, points: {x: number; y: number}[], markers: MarkerLayout[]): number {
  const point = points[index], marker = markers[index];
  if (!point || !marker || marker.badge || marker.name || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return 0;
  let clearance = 10;
  for (let i = 0; i < points.length; i++) {
    if (i === index || !markers[i] || !Number.isFinite(points[i].x) || !Number.isFinite(points[i].y)) continue;
    const other = markers[i];
    const left = points[i].x - other.anchorX, top = points[i].y - other.anchorY;
    const dx = Math.max(left - point.x, 0, point.x - left - other.width);
    const dy = Math.max(top - point.y, 0, point.y - top - other.height);
    clearance = Math.min(clearance, Math.max(dx, dy) - DOT_RADIUS);
  }
  return Math.max(0, clearance);
}

/** Calculate offline dot hit areas using only nearby marker bounds. */
export function dotHitSlops(points: {x: number; y: number}[], markers: MarkerLayout[], width: number, height: number): number[] {
  const grid = new SpatialIndex<number>();
  points.forEach((point, index) => {
    const marker = markers[index];
    if (!marker || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    grid.add({x: point.x - marker.anchorX, y: point.y - marker.anchorY, width: marker.width, height: marker.height}, index);
  });
  return points.map((point, index) => {
    const marker = markers[index];
    if (!marker || marker.badge || marker.name || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > width || point.y < 0 || point.y > height) return 0;
    let clearance = 10;
    for (const i of grid.values({x: point.x, y: point.y, width: 0, height: 0}, DOT_RADIUS + 10)) {
      if (i === index) continue;
      const other = markers[i], left = points[i].x - other.anchorX, top = points[i].y - other.anchorY;
      const dx = Math.max(left - point.x, 0, point.x - left - other.width);
      const dy = Math.max(top - point.y, 0, point.y - top - other.height);
      clearance = Math.min(clearance, Math.max(dx, dy) - DOT_RADIUS);
      if (clearance <= 0) return 0;
    }
    return Math.max(0, clearance);
  });
}

/** Find the visible dot or label under a map-relative point. */
export function hitTestMarker(touch: {x: number; y: number}, points: {x: number; y: number}[], markers: MarkerLayout[]): number | null {
  if (!Number.isFinite(touch.x) || !Number.isFinite(touch.y)) return null;
  let nearest: number | null = null, distance = Infinity;
  for (const [index, point] of points.entries()) {
    if (!markers[index] || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const d = Math.hypot(point.x - touch.x, point.y - touch.y);
    if (d <= DOT_RADIUS && d < distance) { nearest = index; distance = d; }
  }
  if (nearest !== null) return nearest;
  for (const [index, marker] of markers.entries()) {
    const point = points[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    for (const rect of [marker.badge, marker.name]) {
      if (!rect) continue;
      const x = point.x - marker.anchorX + rect.x, y = point.y - marker.anchorY + rect.y;
      if (touch.x >= x && touch.x <= x + rect.width && touch.y >= y && touch.y <= y + rect.height) return index;
    }
  }
  return null;
}

/** Resolve a local touch in window coordinates, retaining marker activation for accessibility and hit padding. */
export function resolveLocalPress(
  points: {x: number; y: number}[], markers: MarkerLayout[], markerIndex: number,
  touch?: {pageX: number; pageY: number}, origin?: {x: number; y: number} | null,
): number {
  if (!touch || !origin) return markerIndex;
  return hitTestMarker({x: touch.pageX - origin.x, y: touch.pageY - origin.y}, points, markers) ?? markerIndex;
}

/** Resolve a confirmed native map or marker press. */
export function resolveNativePress(
  points: {x: number; y: number}[], markers: MarkerLayout[],
  press: {touch?: {x: number; y: number}; mapPoint?: {x: number; y: number}; markerIndex?: number; blocked: boolean},
): number | null {
  if (press.blocked) return null;
  const position = press.touch ?? press.mapPoint;
  const hit = position ? hitTestMarker(position, points, markers) : null;
  return hit ?? press.markerIndex ?? null;
}

/** Resolve an iOS marker press only; an unprojected or accessibility activation keeps its marker. */
export function resolveIosMarkerPress(
  points: {x: number; y: number}[], markers: MarkerLayout[], markerIndex: number,
  touch: {x: number; y: number; started: number; ended?: number; valid: boolean; blocked: boolean; consumed: boolean} | null,
  now: number, projectionReady: boolean,
): number | null {
  const recent = touch && now - touch.started <= 700 && (touch.ended === undefined || now - touch.ended <= 700) ? touch : null;
  if (recent?.consumed || recent?.blocked) return null;
  return resolveNativePress(points, markers, {
    touch: recent?.valid && projectionReady ? recent : undefined, markerIndex, blocked: false,
  });
}
