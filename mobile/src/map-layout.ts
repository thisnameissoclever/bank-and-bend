export type Region = {latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number};
export type Point = {id: string; lat: number; lng: number; name?: string};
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
