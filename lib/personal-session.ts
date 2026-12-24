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
export function recoverLegacyPreferences(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, onRecovered?: (patch: PreferencePatch) => void): PreferencePatch {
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
 onRecovered?.(normalized);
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
export function mergeNormalizedPreferences<T extends object>(defaults: T, baseline: Partial<T>, pending: Partial<T>, overlay: Partial<T>) {
 const saved = visiblePreferences({...defaults, ...baseline}, pending, overlay);
 const fields = saved as Record<string, unknown>;
 return {...saved, stocking:normalizeStocking(fields.stocking), sort:normalizeSort(fields.sort), filters:normalizeFilters(fields.filters), weights:normalizeSavedWeights(fields.weights, fields.weightsRevision), weightsRevision:WEIGHTS_REVISION};
}
export function supersedeDevicePreferences<T extends object>(overlay: Partial<T>, patch: Partial<T>): Partial<T> {
 const next = {...overlay};
 for (const key of Object.keys(patch) as Array<keyof T>) delete next[key];
 return next;
}
const TAB_LEGACY_KEY = 'bank-bend-recovered-pending-tab-v1';
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type TabLegacy = { owner: string | null; patch: PreferencePatch; unconfirmed?: PreferencePatch };
export function tabStorage(): TabStorage | null {
 try { return window.sessionStorage; } catch { return null; }
}
function readTabLegacy(storage: TabStorage | null): TabLegacy | null {
 try {
  const raw = storage?.getItem(TAB_LEGACY_KEY);
  if (!raw) return null;
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value) || (value.owner !== null && typeof value.owner !== 'string') || !value.patch || typeof value.patch !== 'object' || Array.isArray(value.patch)) return null;
  if (value.unconfirmed !== undefined && (!value.unconfirmed || typeof value.unconfirmed !== 'object' || Array.isArray(value.unconfirmed))) return null;
  return value as TabLegacy;
 } catch { return null; }
}
function writeTabLegacy(storage: TabStorage | null, value: TabLegacy) {
 try {
  if (Object.keys(value.patch).length || Object.keys(value.unconfirmed ?? {}).length) storage?.setItem(TAB_LEGACY_KEY, JSON.stringify(value));
  else storage?.removeItem(TAB_LEGACY_KEY);
 } catch { /* The live tab still retains the overlay. */ }
}
export function saveRecoveredTabPreferences(storage: TabStorage | null, patch: PreferencePatch) {
 const value = readTabLegacy(storage);
 if (value?.owner) writeTabLegacy(storage, {...value, unconfirmed:{...patch,...value.unconfirmed}});
 else writeTabLegacy(storage, {owner:null, patch:{...patch,...value?.patch}});
}
export function saveUnconfirmedTabPreferences(storage: TabStorage | null, patch: PreferencePatch) {
 const value = readTabLegacy(storage);
 if (value?.owner) writeTabLegacy(storage, {...value, unconfirmed:{...value.unconfirmed,...patch}});
 else writeTabLegacy(storage, {owner:null, patch:{...value?.patch,...patch}});
}
export function tabRecoveredPreferences(storage: TabStorage | null, owner: string | null | undefined): PreferencePatch | null {
 const value = readTabLegacy(storage);
 if (!value) return null;
 if (owner === undefined) return value.owner === null ? value.patch : value.unconfirmed ?? {};
 const patch = value.owner === null || value.owner === owner ? {...value.patch,...value.unconfirmed} : {...value.unconfirmed};
 writeTabLegacy(storage, {owner, patch});
 return patch;
}

export function preserveUnconfirmedTabPreferences(storage: TabStorage | null) {
 const value = readTabLegacy(storage);
 if (!value) return;
 const patch = value.owner === null ? {...value.patch,...value.unconfirmed} : {...value.unconfirmed};
 writeTabLegacy(storage, {owner:null, patch});
}
export function clearTabRecoveredPreferences(storage: TabStorage | null, owner?: string) {
 try {
  const value = readTabLegacy(storage);
  if (!owner || !value || value.owner === null || value.owner === owner) storage?.removeItem(TAB_LEGACY_KEY);
 } catch { /* Storage may be unavailable. */ }
}
export function supersedeTabRecoveredPreferences(storage: TabStorage | null, patch: PreferencePatch) {
 const value = readTabLegacy(storage);
 if (value) writeTabLegacy(storage, {...value, patch:supersedeDevicePreferences(value.patch, patch), unconfirmed:supersedeDevicePreferences(value.unconfirmed ?? {}, patch)});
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
export type PendingEntry = { key: string; raw: string; patch: PreferencePatch };
const OUTBOX_PREFIX = 'bank-bend-pending-v3:';
const GENERATION_PREFIX = 'bank-bend-pending-generation-v1:';
export const ACCOUNT_DELETED_EVENT = 'bank-bend-account-deleted-event-v1';
export const ACCOUNT_DELETED_CHANNEL = 'bank-bend-account-deleted-v1';

export function pendingOutboxPrefix(owner: string) {
 return OUTBOX_PREFIX + encodeURIComponent(owner) + ':';
}
export function pendingGenerationPrefix(owner: string) {
 return GENERATION_PREFIX + encodeURIComponent(owner) + ':';
}
type OutboxStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export function personalStorage(): OutboxStorage {
 try {
  return window.localStorage;
 } catch {
  // A throwing adapter lets the outbox keep changes in memory when storage is unavailable.
  const unavailable = () => { throw new Error('Storage unavailable'); };
  return { get length() { return unavailable(); }, key: unavailable, getItem: unavailable, setItem: unavailable, removeItem: unavailable };
 }
}

export function clearDeletedAccountPending(storage: OutboxStorage, owner: string) {
 const removeMatching = (prefix: string) => {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
   const key = storage.key(i);
   if (key?.startsWith(prefix)) {
    keys.push(key);
   }
  }
  for (const key of keys) {
   storage.removeItem(key);
  }
 };
 // Remove the marker first, so already-open outboxes reject new edits.
 removeMatching(pendingGenerationPrefix(owner));
 removeMatching(pendingOutboxPrefix(owner));
 storage.removeItem(pendingPreferencesKey(owner));
}

export function receiveAccountDeletion(storage: OutboxStorage, deletedAccounts: Set<string>, owner: unknown, current: string | null | undefined) {
 if (typeof owner !== 'string') return false;
 deletedAccounts.add(owner);
 if (owner !== current) return false;
 try {
  clearDeletedAccountPending(storage, owner);
 } catch {
  // Session invalidation must still proceed if storage is unavailable.
 }
 return true;
}

export function preferenceLocks(navigator: Pick<Navigator, 'locks'>): Pick<LockManager, 'request'> | undefined {
 try {
  return navigator.locks;
 } catch {
  return undefined;
 }
}

export function preferenceSyncError(queue: PreferenceOutbox, error: unknown) {
 if (queue.hasUnsavedMemory()) return 'Changes are only in this tab. Keep it open until they sync.';
 return error instanceof Error ? error.message : 'Sync unavailable';
}

export function signalAccountDeleted(storage: OutboxStorage, owner: string) {
 try {
  storage.setItem(ACCOUNT_DELETED_EVENT, owner);
  storage.removeItem(ACCOUNT_DELETED_EVENT);
 } catch {
  // BroadcastChannel can still notify tabs if local storage is unavailable.
 }
 notifyAccountDeleted(owner);
}

export function notifyAccountDeleted(owner: string) {
 try {
  const channel = new BroadcastChannel(ACCOUNT_DELETED_CHANNEL);
  channel.postMessage(owner);
  channel.close();
 } catch {
  // The storage event is the fallback when BroadcastChannel is unavailable.
 }
}

let lastEditTime = 0;
function editTime(now: () => number) {
 lastEditTime = Math.max(lastEditTime + 1, Math.floor(now() * 1000));
 return String(lastEditTime).padStart(16, '0');
}

export class PreferenceOutbox {
 private memory: PendingEntry[] = [];
 private storage: OutboxStorage;
 private owner: string;
 private generation: string | null = null;
 private now: () => number;

 constructor(storage: OutboxStorage, owner: string, now = () => performance.timeOrigin + performance.now()) {
  this.storage = storage;
  this.owner = owner;
  this.now = now;
  try {
   const key = pendingGenerationPrefix(owner);
   storage.setItem(key, '1');
   this.generation = key;
  } catch {
   // Changes will remain in memory if storage is unavailable.
  }
 }

 private invalidated() {
  return this.generation !== null && this.storage.getItem(this.generation) !== '1';
 }

 add(patch: PreferencePatch) {
  const key = pendingOutboxPrefix(this.owner) + editTime(this.now) + ':' + crypto.randomUUID();
  const raw = JSON.stringify(patch);
  const entry = { key, raw, patch: parse(raw) };
  try {
   if (this.invalidated()) {
    return false;
   }
   this.storage.setItem(key, raw);
   if (this.invalidated()) {
    this.storage.removeItem(key);
    return false;
   }
  } catch {
   this.memory.push(entry);
  }
  return true;
 }

 read(): PendingEntry[] {
  const entries: PendingEntry[] = [];
  const addEntry = (key: string, raw: string) => {
   try {
    entries.push({ key, raw, patch: parse(raw) });
   } catch {
    // Preserve malformed stored data for recovery while reading other entries.
   }
  };
  try {
   if (this.invalidated()) {
    this.memory = [];
    return [];
   }
   const legacyKey = pendingPreferencesKey(this.owner);
   const legacy = this.storage.getItem(legacyKey);
   if (legacy) {
    addEntry(legacyKey, legacy);
   }
   const prefix = pendingOutboxPrefix(this.owner);
   const keys: string[] = [];
   for (let i = 0; i < this.storage.length; i++) {
    const key = this.storage.key(i);
    if (key?.startsWith(prefix)) {
     keys.push(key);
    }
   }
   for (const key of keys.sort()) {
    const raw = this.storage.getItem(key);
    if (raw) {
     addEntry(key, raw);
    }
   }
  } catch {
   // Keep edits made while storage is unavailable in memory.
  }
  const legacyKey = pendingPreferencesKey(this.owner);
  return [...entries, ...this.memory].sort((a, b) =>
   a.key === legacyKey ? -1 : b.key === legacyKey ? 1 : a.key.localeCompare(b.key));
 }

 hasUnsavedMemory() {
  return this.memory.length > 0;
 }

 patch() {
  return Object.assign({}, ...this.read().map(entry => entry.patch)) as PreferencePatch;
 }

 remove(entries: PendingEntry[]) {
  for (const entry of entries) {
   try {
    if (this.storage.getItem(entry.key) === entry.raw) {
     this.storage.removeItem(entry.key);
    }
   } catch {
    // Leave an entry in storage if removal fails, so it can be retried.
   }
  }
  const keys = new Set(entries.map(entry => entry.key));
  this.memory = this.memory.filter(entry => !keys.has(entry.key));
 }

 async flush(send: (patch: PreferencePatch) => Promise<void>, locks?: Pick<LockManager, 'request'>) {
  const run = async () => {
   const entries = this.read();
   if (!entries.length) {
    return false;
   }
   await send(Object.assign({}, ...entries.map(entry => entry.patch)));
   this.remove(entries);
   return true;
  };
  return locks ? locks.request('bank-bend-preferences:' + encodeURIComponent(this.owner), run) : run();
 }
}
