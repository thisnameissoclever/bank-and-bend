export type Region = {latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number};
export type Point = {id: string; lat: number; lng: number; name?: string};
// Reserve room for the enlarged legend above the map provider's logo.
export const EXPLORE_LEGEND_BOTTOM = 34;
export const INITIAL_REGION: Region = {
  latitude: 45.86,
  longitude: -122.65,
  latitudeDelta: 1.2,
  longitudeDelta: 1.2,
};
export function project<T extends Pick<Point, 'lat' | 'lng'>>(point: T, region: Region, width: number, height: number) {
  return {
    x: width * (0.5 + (point.lng - region.longitude) / region.longitudeDelta),
    y: height * (0.5 - (point.lat - region.latitude) / region.latitudeDelta),
  };
}
export function pointInViewport(point: {x: number; y: number}, width: number, height: number) {
  return width > 0 && height > 0 && point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height;
}
export type MarkerAppearance = 'dot' | 'badge' | 'name';

// The anchor is the point of the score marker, or the center of the dot.
export function markerGeometry(appearance: MarkerAppearance, stocking = false) {
  if (appearance === 'dot') return {width: 14, height: 14, anchorY: 7};
  return {width: appearance === 'name' ? 160 : stocking ? 150 : 74, height: appearance === 'name' ? 93 : 41, anchorY: 41};
}


// Appearance never changes a point's position or removes it from the map.
export function markerAppearances<T extends Point>(points: T[], region: Region, width: number, height: number, stocking = false): MarkerAppearance[] {
  const positions = points.map(point => project(point, region, width, height));
  return positions.map((p, index) => {
    const near = (dx: number, dy: number) => positions.some((q, other) => other !== index && Math.abs(p.x - q.x) < dx && Math.abs(p.y - q.y) < dy);
    if (near(stocking ? 150 : 74, 50) || p.y < 41 || p.x < 37 || p.x > width - 37) return 'dot';
    const geometry = markerGeometry('name', stocking);
    const nameLeft = p.x - geometry.width / 2, nameRight = p.x + geometry.width / 2, nameTop = p.y, nameBottom = p.y + geometry.height - geometry.anchorY;
    const intersects = (left: number, top: number, right: number, bottom: number) =>
      nameRight + 8 > left && nameLeft - 8 < right && nameBottom + 8 > top && nameTop - 8 < bottom;
    const blocked = nameLeft < 0 || nameRight > width || nameBottom > height ||
      intersects(width - 66, height - 186, width, height) ||
      (stocking ? intersects(width - 200, 12, width, 120) : intersects(18, height - 84, 165, height - 34));
    return !near(160, 110) && !blocked ? 'name' : 'badge';
  });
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
