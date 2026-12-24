export type ReleasePlatform = 'android' | 'ios';
export type ReleaseDecision =
  | { action: 'none' }
  | { action: 'optional' | 'required'; target: { kind: 'play'; packageName: 'com.bankandbend.app' } | { kind: 'app-store'; url: string } };

type Version = [number, number, number];

function version(value: unknown): Version | null {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/.test(value)) return null;
  const parts = value.split('.').map(Number);
  if (parts.some(part => !Number.isSafeInteger(part))) return null;
  return [parts[0], parts[1], parts[2] ?? 0];
}

function compare(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

// Treat an unavailable or invalid policy as no gate so the app can keep working offline.
export function mobileReleaseDecision(policy: unknown, platform: ReleasePlatform, installedVersion: unknown, isStoreBuild: boolean): ReleaseDecision {
  const none: ReleaseDecision = { action: 'none' };
  if (!isStoreBuild || (platform !== 'android' && platform !== 'ios')) return none;
  const root = record(policy);
  const platforms = record(root?.platforms);
  const release = record(platforms?.[platform]);
  const installed = version(installedVersion);
  const latest = version(release?.latest);
  if (root?.schemaVersion !== 1 || !release || !installed || !latest) return none;

  const minimum = release.minimum == null ? null : version(release.minimum);
  if ((release.minimum != null && !minimum) || (minimum && compare(minimum, latest) > 0)) return none;
  let target: Exclude<ReleaseDecision, { action: 'none' }>['target'];
  if (platform === 'android') {
    target = { kind: 'play', packageName: 'com.bankandbend.app' };
  } else {
    const id = release.appStoreId;
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) return none;
    target = { kind: 'app-store', url: `https://apps.apple.com/app/id${id}` };
  }
  if (minimum && compare(installed, minimum) < 0) return { action: 'required', target };
  if (compare(installed, latest) < 0) return { action: 'optional', target };
  return none;
}
