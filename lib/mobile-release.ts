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

  if (!Object.prototype.hasOwnProperty.call(release, 'minimum')) return none;
  const minimum = release.minimum === null ? null : version(release.minimum);
  if ((release.minimum !== null && !minimum) || (minimum && compare(minimum, latest) > 0)) return none;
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

const RELEASE_URL = 'https://bankandbend.com/api/mobile/v1/releases';
const RELEASE_TIMEOUT_MS = 5000;

type ReleaseFetch = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'json'>>;

// Each instance represents one installed build. Invalidating it discards any pending result.
export function createMobileReleaseClient(
  platform: ReleasePlatform,
  installedVersion: unknown,
  isStoreBuild: boolean,
  fetchRelease: ReleaseFetch = fetch,
  timeoutMs = RELEASE_TIMEOUT_MS,
  releaseUrl: string = RELEASE_URL,
) {
  let pending: Promise<ReleaseDecision> | null = null;
  let controller: AbortController | null = null;
  let generation = 0;
  let disposed = false;
  const none: ReleaseDecision = { action: 'none' };

  function invalidate() {
    generation++;
    controller?.abort();
    controller = null;
    pending = null;
  }

  function check(): Promise<ReleaseDecision> {
    if (disposed || !isStoreBuild || !version(installedVersion) || (platform !== 'android' && platform !== 'ios')) {
      return Promise.resolve(none);
    }
    if (pending) return pending;
    const current = generation;
    const requestController = new AbortController();
    controller = requestController;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<ReleaseDecision>(resolve => {
      timer = setTimeout(() => {
        requestController.abort();
        resolve(none);
      }, Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : RELEASE_TIMEOUT_MS);
    });
    const request = (async (): Promise<ReleaseDecision> => {
      try {
        const response = await fetchRelease(releaseUrl, {
          method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', signal: requestController.signal,
        });
        if (!response.ok) return none;
        const data: unknown = await response.json();
        return mobileReleaseDecision(data, platform, installedVersion, isStoreBuild);
      } catch {
        return none;
      }
    })();
    const result = Promise.race([request, timeout]).then(decision =>
      current === generation && !disposed ? decision : none,
    ).finally(() => {
      clearTimeout(timer);
      if (current === generation) {
        controller = null;
        pending = null;
      }
    });
    pending = result;
    return result;
  }

  return { check, invalidate, dispose: () => { disposed = true; invalidate(); } };
}
