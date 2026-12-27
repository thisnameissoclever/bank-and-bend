export type GeoBounds = {northEast: {latitude: number; longitude: number}; southWest: {latitude: number; longitude: number}};
export type ScreenPoint = {x: number; y: number};
export type NativeProjection = {bounds: GeoBounds; corners: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint]};

const limit = 85.05112878;
function mercator(latitude: number) {
  const radians = Math.max(-limit, Math.min(limit, latitude)) * Math.PI / 180;
  return Math.log(Math.tan(Math.PI / 4 + radians / 2));
}

// The four corners are NW, NE, SW, SE. A projective transform also accounts for
// the map camera's rotation and tilt without making a bridge call per marker.
export function projectNative(point: {lat: number; lng: number}, projection: NativeProjection): ScreenPoint | null {
  const {northEast: ne, southWest: sw} = projection.bounds;
  const [p00, p10, p01, p11] = projection.corners;
  const span = ((ne.longitude - sw.longitude + 360) % 360) || 360;
  let longitude = ((point.lng - sw.longitude + 540) % 360) - 180;
  if (longitude < -180 + span / 2) longitude += 360;
  const x = longitude / span;
  const north = mercator(ne.latitude), south = mercator(sw.latitude);
  const y = (north - mercator(point.lat)) / (north - south);
  const dx1 = p10.x - p11.x, dx2 = p01.x - p11.x, dx3 = p00.x - p10.x - p01.x + p11.x;
  const dy1 = p10.y - p11.y, dy2 = p01.y - p11.y, dy3 = p00.y - p10.y - p01.y + p11.y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(det) < 1e-9) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  const denom = g * x + h * y + 1;
  if (Math.abs(denom) < 1e-9) return null;
  const result = {
    x: ((p10.x - p00.x + g * p10.x) * x + (p01.x - p00.x + h * p01.x) * y + p00.x) / denom,
    y: ((p10.y - p00.y + g * p10.y) * x + (p01.y - p00.y + h * p01.y) * y + p00.y) / denom,
  };
  return Number.isFinite(result.x) && Number.isFinite(result.y) ? result : null;
}
