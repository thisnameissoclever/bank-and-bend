export type Region = {latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number};
export type Point = {id: string; lat: number; lng: number; name?: string};
// Reserve room for the enlarged legend above the map provider's logo.
export const EXPLORE_LEGEND_BOTTOM = 34;
const EXPLORE_LEGEND_HEIGHT = 40;
const EXPLORE_LEGEND_RIGHT = 145;
export const INITIAL_REGION: Region = {
  latitude: 45.86,
  longitude: -122.65,
  latitudeDelta: 1.2,
  longitudeDelta: 1.2,
};
export function project(point: Point, region: Region, width: number, height: number) {
  return {
    x: width * (0.5 + (point.lng - region.longitude) / region.longitudeDelta),
    y: height * (0.5 - (point.lat - region.latitude) / region.latitudeDelta),
  };
}
// Reserve space for wrapped labels at the supported 130% text scale.
export function markerBottom(point: Point, grouped = true): number {
  if (!point.name) return 105;
  let lines = 1,
    used = 0;
  for (const word of point.name.split(/\s+/)) {
    const length = word.length;
    if (used && used + 1 + length > 11) {
      lines++;
      used = 0;
    }
    if (used) used++;
    used += length;
    while (used > 11) {
      lines++;
      used -= 11;
    }
  }
  return Math.max(105, 53 + lines * 20 + (grouped ? 20 : 0));
}
export function groupPoints<T extends Point>(
  points: T[],
  region: Region,
  width: number,
  height: number,
): T[][] {
  const groups: T[][] = [];
  // Choose on-screen anchors first so an off-screen point cannot hide a visible one.
  const ordered = points
    .map((point) => ({point, p: project(point, region, width, height)}))
    .sort((a, b) => {
      const visible = ({x, y}: {x: number; y: number}) => x >= 0 && x <= width && y >= 0 && y <= height;
      return Number(visible(b.p)) - Number(visible(a.p));
    });
  for (const {point, p} of ordered) {
    const group = groups.find((g) => {
      const q = project(g[0], region, width, height);
      return (
        Math.abs(p.x - q.x) < 150 &&
        Math.abs(p.y - q.y) < Math.max(markerBottom(g[0]), markerBottom(point)) + 15
      );
    });
    if (group) group.push(point);
    else groups.push([point]);
  }
  return groups;
}
export function zoomRegion(region: Region, factor: number): Region {
  const delta = Math.min(30, Math.max(0.0001, region.latitudeDelta * factor));
  return {
    ...region,
    latitudeDelta: delta,
    longitudeDelta: Math.min(60, Math.max(0.0001, region.longitudeDelta * factor)),
  };
}

export function shouldSaveMapRegion(saveRequested: boolean, privateRegion: boolean): boolean {
  return saveRequested && !privateRegion;
}

export function searchViewportKey(query: string, spotIds: string[]): string {
  const normalizedQuery = query.trim();
  if (!normalizedQuery || spotIds.length === 0 || spotIds.length > 10) return '';
  return JSON.stringify([normalizedQuery, [...spotIds].sort()]);
}

// The marker remains anchored to its geographic position. Edge markers appear when panned into the safe area.
export function markerFits(
  p: {x: number; y: number},
  width: number,
  height: number,
  point?: Point,
  stocking = false,
): boolean {
  const left = p.x - 75,
    right = p.x + 75,
    top = p.y - 15,
    bottom = p.y + (point ? markerBottom(point) : 105);
  if (left < 0 || right > width || top < 0 || bottom > height) return false;
  const overlaps = (a: number, b: number, c: number, d: number) =>
    right > a && left < c && bottom > b && top < d;
  return !(stocking && overlaps(width - 190, 12, width, 112)) &&
    !overlaps(width - 66, height - 186, width, height) &&
    !overlaps(0, height - (stocking ? 64 : EXPLORE_LEGEND_BOTTOM + EXPLORE_LEGEND_HEIGHT), stocking ? 135 : EXPLORE_LEGEND_RIGHT, height);
}
export function offlineGroups<T extends Point>(
  points: T[],
  region: Region,
  width: number,
  height: number,
  stocking = false,
): T[][] {
  const visible = points.filter((point) => {
    const p = project(point, region, width, height);
    return p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
  });
  const ordered = [...visible].sort(
    (a, b) =>
      Number(markerFits(project(b, region, width, height), width, height, b, stocking)) -
      Number(markerFits(project(a, region, width, height), width, height, a, stocking)),
  );
  return groupPoints(ordered, region, width, height).filter((g) =>
    markerFits(project(g[0], region, width, height), width, height, g[0], stocking),
  );
}

// Google centers the marker horizontally and places the coordinate 30% down its view.
export function nativeMarkerFits(
  p: {x: number; y: number},
  width: number,
  height: number,
  point: Point,
  showTypes = true,
  stocking = false,
): boolean {
  const markerHeight = 15 + markerBottom(point);
  const left = p.x - 75, right = p.x + 75;
  const top = p.y - markerHeight * 0.3, bottom = p.y + markerHeight * 0.7;
  if (left < 0 || right > width || top < 0 || bottom > height) return false;
  const overlaps = (a: number, b: number, c: number, d: number) =>
    right > a && left < c && bottom > b && top < d;
  return !(stocking && overlaps(width - 190, showTypes ? 64 : 12, width, showTypes ? 164 : 112)) &&
    !(showTypes && overlaps(width - 165, 0, width, 70)) &&
    !overlaps(width - 66, height - 186, width, height) &&
    !overlaps(0, height - (stocking ? 64 : EXPLORE_LEGEND_BOTTOM + EXPLORE_LEGEND_HEIGHT), stocking ? 135 : EXPLORE_LEGEND_RIGHT, height);
}

export function nativeGroups<T extends Point>(
  points: T[], region: Region, width: number, height: number, showTypes = true, stocking = false,
): T[][] {
  const visible = points.filter((point) => {
    const p = project(point, region, width, height);
    return p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
  });
  const fits = (point: T) => nativeMarkerFits(project(point, region, width, height), width, height, point, showTypes, stocking);
  const ordered = [...visible].sort((a, b) => Number(fits(b)) - Number(fits(a)));
  return groupPoints(ordered, region, width, height).filter((group) => fits(group[0]));
}
export function regionForResults(points: Point[]): Region {
  const lats = points.map((p) => p.lat),
    lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats),
    maxLat = Math.max(...lats),
    minLng = Math.min(...lngs),
    maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.min(30, Math.max(0.06, (maxLat - minLat) * 3)),
    longitudeDelta: Math.min(60, Math.max(0.06, (maxLng - minLng) * 3)),
  };
}

// Keep an already loaded native map alive offline so retained imagery can remain visible.
export function mapLayers(configured: boolean, offline: boolean, loaded: boolean) {
  const native = configured && loaded;
  return {mountNative: configured && (!offline || loaded), native, local: !native};
}

export type MapTouch = {id: number; x: number; y: number};
export type MapGesture = {ids: string; baseline: Region; touches: MapTouch[]; region: Region};

// Rebase whenever the participating fingers change, so adding or lifting one cannot move the map.
export function mapGesture(previous: MapGesture | null, region: Region, touches: MapTouch[], width: number, height: number): MapGesture | null {
  const active = [...touches].sort((a, b) => a.id - b.id).slice(0, 2);
  if (!active.length || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
      active.some(t => !Number.isFinite(t.x) || !Number.isFinite(t.y))) return null;
  const ids = active.map(t => t.id).join(',');
  const distance = (ts: MapTouch[]) => ts.length === 2 ? Math.hypot(ts[1].x - ts[0].x, ts[1].y - ts[0].y) : 1;
  if (!previous || previous.ids !== ids || distance(previous.touches) === 0 || distance(active) === 0)
    return {ids, baseline: region, touches: active, region};
  const center = (ts: MapTouch[]) => ({x: ts.reduce((sum, t) => sum + t.x, 0) / ts.length, y: ts.reduce((sum, t) => sum + t.y, 0) / ts.length});
  const from = center(previous.touches), to = center(active);
  const base = previous.baseline;
  const scaled = zoomRegion(base, distance(previous.touches) / distance(active));
  const longitude = base.longitude + (from.x / width - 0.5) * base.longitudeDelta - (to.x / width - 0.5) * scaled.longitudeDelta;
  const latitude = base.latitude - (from.y / height - 0.5) * base.latitudeDelta + (to.y / height - 0.5) * scaled.latitudeDelta;
  return {...previous, region: {...scaled, latitude: Math.max(-85, Math.min(85, latitude)), longitude: Math.max(-180, Math.min(180, longitude))}};
}
