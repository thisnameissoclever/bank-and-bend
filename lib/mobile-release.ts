export type ReleasePlatform = 'android' | 'ios';
export type ReleaseDecision =
  | { action: 'none' }
  | { action: 'optional' | 'required'; target: { kind: 'play'; packageName: 'com.bankandbend.app' } | { kind: 'app-store'; url: string } };
export type ReleaseOutcome =
  | { status: 'ok'; decision: ReleaseDecision }
  | { status: 'unavailable' };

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

function parseReleasePolicy(policy: unknown, platform: ReleasePlatform, installedVersion: unknown, isStoreBuild: boolean): ReleaseOutcome {
  if (!isStoreBuild || (platform !== 'android' && platform !== 'ios')) return { status: 'ok', decision: { action: 'none' } };
  const root = record(policy);
  const platforms = record(root?.platforms);
  const release = record(platforms?.[platform]);
  const installed = version(installedVersion);
  if (root?.schemaVersion !== 1 || !release || !installed) return { status: 'unavailable' };
  if (!Object.prototype.hasOwnProperty.call(release, 'minimum')) return { status: 'unavailable' };
  // An explicit null pair withdraws the release and unblocks any previously gated build.
  if (release.latest === null && release.minimum === null) {
    if (platform === 'ios' && release.appStoreId !== null && !(typeof release.appStoreId === 'string' && /^[1-9]\d*$/.test(release.appStoreId))) {
      return { status: 'unavailable' };
    }
    return { status: 'ok', decision: { action: 'none' } };
  }
  const latest = version(release.latest);
  if (!latest) return { status: 'unavailable' };

  const minimum = release.minimum === null ? null : version(release.minimum);
  if ((release.minimum !== null && !minimum) || (minimum && compare(minimum, latest) > 0)) return { status: 'unavailable' };
  let target: Exclude<ReleaseDecision, { action: 'none' }>['target'];
  if (platform === 'android') {
    target = { kind: 'play', packageName: 'com.bankandbend.app' };
  } else {
    const id = release.appStoreId;
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id)) return { status: 'unavailable' };
    target = { kind: 'app-store', url: `https://apps.apple.com/app/id${id}` };
  }
  if (minimum && compare(installed, minimum) < 0) return { status: 'ok', decision: { action: 'required', target } };
  if (compare(installed, latest) < 0) return { status: 'ok', decision: { action: 'optional', target } };
  return { status: 'ok', decision: { action: 'none' } };
}

// Treat an unavailable or invalid policy as no gate so cold offline launches keep working.
export function mobileReleaseDecision(policy: unknown, platform: ReleasePlatform, installedVersion: unknown, isStoreBuild: boolean): ReleaseDecision {
  const outcome = parseReleasePolicy(policy, platform, installedVersion, isStoreBuild);
  return outcome.status === 'ok' ? outcome.decision : { action: 'none' };
}

const RELEASE_URL = 'https://bankandbend.com/api/mobile/v1/releases';
const RELEASE_TIMEOUT_MS = 5000;

type ReleaseResponse = Pick<Response, 'ok' | 'json'> & { redirected?: boolean; url?: string };
type ReleaseFetch = (url: string, init: RequestInit) => Promise<ReleaseResponse>;

// Each instance represents one installed build. Invalidating it discards any pending result.
export function createMobileReleaseClient(
  platform: ReleasePlatform,
  installedVersion: unknown,
  isStoreBuild: boolean,
  fetchRelease: ReleaseFetch = fetch,
  timeoutMs = RELEASE_TIMEOUT_MS,
  releaseUrl: string = RELEASE_URL,
) {
  let pending: Promise<ReleaseOutcome> | null = null;
  let pendingDecision: Promise<ReleaseDecision> | null = null;
  let controller: AbortController | null = null;
  let activeTimer: ReturnType<typeof setTimeout> | undefined;
  let resolveTimeout: ((outcome: ReleaseOutcome) => void) | null = null;
  let generation = 0;
  let disposed = false;
  const unavailable: ReleaseOutcome = { status: 'unavailable' };

  function clearActiveTimer() {
    if (activeTimer !== undefined) {
      clearTimeout(activeTimer);
      activeTimer = undefined;
    }
    if (resolveTimeout) {
      const done = resolveTimeout;
      resolveTimeout = null;
      done(unavailable);
    }
  }

  function invalidate() {
    generation++;
    clearActiveTimer();
    controller?.abort();
    controller = null;
    pending = null;
    pendingDecision = null;
  }

  function checkOutcome(): Promise<ReleaseOutcome> {
    if (disposed || !isStoreBuild || !version(installedVersion) || (platform !== 'android' && platform !== 'ios')) {
      return Promise.resolve({ status: 'ok', decision: { action: 'none' } });
    }
    if (pending) return pending;
    const current = generation;
    const requestController = new AbortController();
    controller = requestController;
    const timeout = new Promise<ReleaseOutcome>(resolve => {
      resolveTimeout = resolve;
      activeTimer = setTimeout(() => {
        activeTimer = undefined;
        resolveTimeout = null;
        requestController.abort();
        resolve(unavailable);
      }, Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : RELEASE_TIMEOUT_MS);
    });
    const request = (async (): Promise<ReleaseOutcome> => {
      try {
        const response = await fetchRelease(releaseUrl, {
          method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', signal: requestController.signal,
        });
        // React Native's whatwg-fetch ignores redirect: 'error', so check response flags directly.
        if (!response.ok || response.redirected === true) return unavailable;
        if (typeof response.url === 'string' && response.url.length > 0 && response.url !== releaseUrl) return unavailable;
        const data: unknown = await response.json();
        return parseReleasePolicy(data, platform, installedVersion, isStoreBuild);
      } catch {
        return unavailable;
      }
    })();
    const result = Promise.race([request, timeout]).then(outcome =>
      current === generation && !disposed ? outcome : unavailable,
    ).finally(() => {
      if (current === generation) {
        clearActiveTimer();
        controller = null;
        pending = null;
        pendingDecision = null;
      }
    });
    pending = result;
    return result;
  }

  function check(): Promise<ReleaseDecision> {
    if (pendingDecision) return pendingDecision;
    const outcomePromise = checkOutcome();
    const decisionPromise = outcomePromise.then((outcome): ReleaseDecision => outcome.status === 'ok' ? outcome.decision : { action: 'none' });
    if (pending === outcomePromise) pendingDecision = decisionPromise;
    return decisionPromise;
  }

  return { check, checkOutcome, invalidate, dispose: () => { disposed = true; invalidate(); } };
}
