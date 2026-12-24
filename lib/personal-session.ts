import {normalizeFilters,normalizeSavedWeights,normalizeSort,WEIGHTS_REVISION} from './model.ts';
import {normalizeStocking} from './stocking-view.ts';

export const DEVICE_PREFERENCES_KEY = 'bank-bend-preferences-v1';
const LEGACY_PENDING_KEY = 'bank-bend-pending-v1';
const RECOVERED_MARKER = '_legacyPendingRecovered';
type PreferencePatch = Record<string, unknown>;
function object(value: unknown): PreferencePatch {
 return value && typeof value === 'object' && !Array.isArray(value) ? value as PreferencePatch : {};
}
function parse(value: string | null): PreferencePatch {
 if (!value) return {};
 return object(JSON.parse(value));
}
/** Recover the ownerless old queue only into device settings, marking the saved copy before removing the queue. */
export function recoverLegacyPreferences(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): PreferencePatch {
 const device = parse(storage.getItem(DEVICE_PREFERENCES_KEY));
 const raw = storage.getItem(LEGACY_PENDING_KEY);
 if (!raw || device[RECOVERED_MARKER]) {
  const {[RECOVERED_MARKER]: _marker,...preferences} = device;
  return preferences;
 }
 const legacy = parse(raw);
 const normalized = {...legacy,
  ...(legacy.stocking ? {stocking:normalizeStocking(legacy.stocking)} : {}),
  ...(legacy.sort ? {sort:normalizeSort(legacy.sort)} : {}),
  ...(legacy.filters ? {filters:normalizeFilters(legacy.filters)} : {}),
  ...(legacy.weights ? {weights:normalizeSavedWeights(legacy.weights,legacy.weightsRevision),weightsRevision:WEIGHTS_REVISION} : {})};
 const recovered = {...device,...normalized,[RECOVERED_MARKER]:true};
 storage.setItem(DEVICE_PREFERENCES_KEY,JSON.stringify(recovered));
 try { storage.removeItem(LEGACY_PENDING_KEY); } catch { /* The marker prevents a repeated recovery. */ }
 const {[RECOVERED_MARKER]: _marker,...preferences} = recovered;
 return preferences;
}
export function saveDevicePreferences(storage: Pick<Storage, 'getItem' | 'setItem'>, preferences: object) {
 const saved = parse(storage.getItem(DEVICE_PREFERENCES_KEY));
 storage.setItem(DEVICE_PREFERENCES_KEY,JSON.stringify({...preferences,...(saved[RECOVERED_MARKER] ? {[RECOVERED_MARKER]:true} : {})}));
}
/** Device-only changes remain visible but never enter the account's upload queue. */
export function visiblePreferences<T extends object>(remote: T, pending: Partial<T>, deviceOverlay: Partial<T>): T {
 return {...remote,...pending,...deviceOverlay};
}
export function supersedeDevicePreferences<T extends object>(overlay: Partial<T>, patch: Partial<T>): Partial<T> {
 const next = {...overlay};
 for (const key of Object.keys(patch) as Array<keyof T>) delete next[key];
 return next;
}
export function pendingPreferencesKey(owner: string) {
 return 'bank-bend-pending-v2:' + encodeURIComponent(owner);
}

export async function postPersonal(owner: string, body: unknown, check: (response: Response, owner: string) => void, keepalive = false) {
 const response = await fetch('/api/me', {method:'POST', keepalive, headers:{'Content-Type':'application/json', 'X-Confirmed-Account':owner}, body:JSON.stringify(body)});
 check(response, owner);
 return response;
}

export function personalWriteState(status: number, owner: string, current: string | null | undefined, invalid: boolean) {
 if (status === 401 || status === 412) return 'invalidate';
 if (invalid || current !== owner) return 'stale';
 return 'current';
}
