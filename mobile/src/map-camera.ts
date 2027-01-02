import {DIRECT_MILES_PER_MINUTE, directMiles} from '../../lib/travel.ts';
import {project, type Point, type Region} from './map-layout.ts';

type Size = {width: number; height: number};
export type CameraRequest = {kind: 'fit' | 'drive' | 'spot'; serial: number; minutes?: number; spot?: Point};
const validSize = (size: Size) => Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0;

function aspectRegion(lat: number, lng: number, latSpan: number, lngSpan: number, size: Size): Region {
  const cosine = Math.max(0.1, Math.cos(lat * Math.PI / 180));
  const aspect = size.width / size.height;
  const latitudeDelta = Math.max(0.015, latSpan, lngSpan * cosine / aspect);
  return {latitude: lat, longitude: lng, latitudeDelta: Math.min(30, latitudeDelta), longitudeDelta: Math.min(60, latitudeDelta * aspect / cosine)};
}
export function fitResults(points: Point[], size: Size): Region | null {
  if (!validSize(size) || !points.length) return null;
  const latitudes = points.map(point => point.lat), longitudes = points.map(point => point.lng);
  const minLat = Math.min(...latitudes), maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes), maxLng = Math.max(...longitudes);
  const horizontal = Math.max(0.25, (size.width - 100) / size.width);
  const vertical = Math.max(0.25, (size.height - 150) / size.height);
  return aspectRegion((minLat + maxLat) / 2, (minLng + maxLng) / 2,
    (maxLat - minLat) / vertical, (maxLng - minLng) / horizontal, size);
}
export function localRegion(point: {lat: number; lng: number}, size: Size): Region | null {
  return validSize(size) ? aspectRegion(point.lat, point.lng, 0.06, 0, size) : null;
}
export function driveRegion(origin: {lat: number; lng: number}, minutes: number, size: Size): Region | null {
  if (!validSize(size) || !Number.isFinite(minutes) || minutes <= 0) return null;
  const radius = minutes * DIRECT_MILES_PER_MINUTE;
  const cosine = Math.max(0.1, Math.cos(origin.lat * Math.PI / 180));
  return aspectRegion(origin.lat, origin.lng, radius * 2 / 69 / 0.75, radius * 2 / (69 * cosine) / 0.75, size);
}
export function nearbyRegion(origin: {lat: number; lng: number}, points: Point[], size: Size): Region | null {
  const nearby = [...points].sort((a, b) => directMiles(origin, a) - directMiles(origin, b)).filter(p => directMiles(origin, p) <= 20).slice(0, 5);
  return nearby.length ? fitResults(nearby, size) : localRegion(origin, size);
}
export function usefulSavedRegion(region: Region): boolean {
  return region.latitudeDelta <= 0.5 && region.longitudeDelta <= 0.75;
}
export function selectedVisible(point: Point, region: Region, size: Size): boolean {
  if (!validSize(size)) return false;
  const p = project(point, region, size.width, size.height);
  const x = Math.min(45, size.width / 4), y = Math.min(55, size.height / 4);
  return p.x >= x && p.x <= size.width - x && p.y >= y && p.y <= size.height - y;
}

export function resizeSelectedRegion(point: Point, current: Region, size: Size, intent: (Size & {kind: 'focus' | 'ensure'}) | null): Region | null {
  if (!intent || (intent.width === size.width && intent.height === size.height)) return null;
  if (intent.kind === 'focus') return localRegion(point, size);
  return selectedVisible(point, current, size) ? null : {...current, latitude: point.lat, longitude: point.lng};
}
export function nativeReachedTarget(actual: Region, target: Region): boolean {
  return Math.abs(actual.latitude - target.latitude) <= target.latitudeDelta * 0.01 &&
    Math.abs(actual.longitude - target.longitude) <= target.longitudeDelta * 0.01;
}
