import type {MapScoreSpacing} from './map-score-spacing.ts';
import {EXPLORE_LEGEND_BOTTOM} from './map-layout.ts';

export type Rect = {x: number; y: number; width: number; height: number};
export type MarkerLayout = {width: number; height: number; anchorX: number; anchorY: number; badge?: Rect; name?: Rect};
type LayoutPoint = {id: string; x: number; y: number; score: number | null};
type Placed = {index: number; rect: Rect};

const DOT_RADIUS = 7;
const overlaps = (a: Rect, b: Rect, gap = 0) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
const touchesDot = (rect: Rect, point: LayoutPoint) => {
  const x = Math.max(rect.x, Math.min(rect.x + rect.width, point.x));
  const y = Math.max(rect.y, Math.min(rect.y + rect.height, point.y));
  return Math.hypot(point.x - x, point.y - y) < DOT_RADIUS + 1;
};

/** All positions are in map coordinates; returned rectangles are local to each marker. */
export function layoutMarkers(points: LayoutPoint[], width: number, height: number, spacing: MapScoreSpacing, stocking: boolean, fontScale: number): MarkerLayout[] {
  const scale = Number.isFinite(fontScale) ? Math.max(1, fontScale) : 1;
  const badgeWidth = (stocking ? 100 : 34) * scale;
  const badgeHeight = (stocking ? 25 : 21) * scale;
  const controls: Rect[] = [
    {x: width - 66, y: height - 186, width: 66, height: 186},
    stocking
      ? {x: width - 200 * scale, y: 0, width: 200 * scale, height: 120 * scale}
      : {x: 18, y: height - EXPLORE_LEGEND_BOTTOM - 50 * scale, width: 147 * scale, height: 50 * scale},
  ];
  const inside = (r: Rect) => r.x >= 4 && r.y >= 4 && r.x + r.width <= width - 4 && r.y + r.height <= height - 4;
  const clearFixed = (r: Rect) => controls.every(control => !overlaps(r, control, 3));
  const ranked = points.map((point, index) => ({point, index})).filter(({point}) =>
    Number.isFinite(point.x) && Number.isFinite(point.y) && point.score !== null && Number.isFinite(point.score) &&
    point.x >= DOT_RADIUS && point.x <= width - DOT_RADIUS && point.y >= DOT_RADIUS && point.y <= height - DOT_RADIUS
  ).sort((a, b) => (b.point.score! - a.point.score!) || (a.point.id < b.point.id ? -1 : a.point.id > b.point.id ? 1 : a.index - b.index));
  const candidates = (p: LayoutPoint, diagonal: boolean): Rect[] => {
    const x = p.x, y = p.y, w = badgeWidth, h = badgeHeight;
    const positions = [
      [x - w / 2, y - 5 - h], [x - w / 2, y + 5],
      [x + 5, y - h / 2], [x - 5 - w, y - h / 2],
    ];
    if (diagonal) positions.push([x + 3, y - h - 4], [x - 3 - w, y - h - 4], [x + 3, y + 4], [x - 3 - w, y + 4]);
    return positions.map(([left, top]) => ({x: Math.round(left), y: Math.round(top), width: w, height: h}));
  };
  const addCandidates = (placed: Placed[], gap: number, diagonal: boolean) => {
    for (const {point, index} of ranked) {
      if (placed.some(item => item.index === index)) continue;
      for (const rect of candidates(point, diagonal)) {
        if (!inside(rect) || !clearFixed(rect) || points.some((other, i) => i !== index && touchesDot(rect, other)) ||
            placed.some(other => overlaps(rect, other.rect, gap))) continue;
        placed.push({index, rect});
        break;
      }
    }
  };
  const balanced: Placed[] = [];
  addCandidates(balanced, 12, false);
  let badges: Placed[];
  if (spacing === 'comfy') {
    badges = [];
    for (const item of balanced) if (!badges.some(other => overlaps(item.rect, other.rect, 24))) badges.push(item);
  } else {
    badges = [...balanced];
    if (spacing === 'dense') addCandidates(badges, 2, true);
  }
  // Names are placed after every score, and may never obscure another marker or label.
  const names: Placed[] = [];
  const nameWidth = 160 * scale, nameHeight = 52 * scale;
  for (const {point, index} of ranked) {
    const badge = badges.find(item => item.index === index);
    if (!badge || width < nameWidth + 8) continue;
    const left = Math.max(4, Math.min(width - 4 - nameWidth, Math.round(point.x - nameWidth / 2)));
    const top = Math.round(Math.max(point.y + 10, badge.rect.y + badge.rect.height + 3));
    const rect = {x: left, y: top, width: nameWidth, height: nameHeight};
    if (!inside(rect) || !clearFixed(rect) || points.some((other, i) => i !== index && touchesDot(rect, other)) ||
        badges.some(other => overlaps(rect, other.rect, 3)) || names.some(other => overlaps(rect, other.rect, 3))) continue;
    names.push({index, rect});
  }
  return points.map((point, index) => {
    const badge = badges.find(item => item.index === index)?.rect;
    const name = names.find(item => item.index === index)?.rect;
    if (!badge) return {width: 14, height: 14, anchorX: 7, anchorY: 7};
    const left = Math.min(point.x - DOT_RADIUS, badge?.x ?? Infinity, name?.x ?? Infinity);
    const top = Math.min(point.y - DOT_RADIUS, badge?.y ?? Infinity, name?.y ?? Infinity);
    const right = Math.max(point.x + DOT_RADIUS, badge ? badge.x + badge.width : -Infinity, name ? name.x + name.width : -Infinity);
    const bottom = Math.max(point.y + DOT_RADIUS, badge ? badge.y + badge.height : -Infinity, name ? name.y + name.height : -Infinity);
    const local = (rect: Rect): Rect => ({...rect, x: rect.x - left, y: rect.y - top});
    return {width: right - left, height: bottom - top, anchorX: point.x - left, anchorY: point.y - top,
      ...(badge ? {badge: local(badge)} : {}), ...(name ? {name: local(name)} : {})};
  });
}
