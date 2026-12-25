export const DEFAULT_REFRESH_MINUTES = 360;
export const MIN_REFRESH_MINUTES = 15;
export const REFRESH_INTERVAL_CHOICES = [60, 360, 720, 1440, 'manual'] as const;
export type RefreshMode = number | 'manual';

export function validRefreshInterval(value: unknown): value is number {
 return typeof value === 'number' && Number.isSafeInteger(value) && value >= MIN_REFRESH_MINUTES;
}

export function validRefreshMode(value: unknown): value is RefreshMode {
 return value === 'manual' || validRefreshInterval(value);
}

export function parseStoredRefreshMode(raw: string | null): RefreshMode {
 if (raw === 'manual') return 'manual';
 const parsed = raw === null || !/^\d+$/.test(raw) ? NaN : Number(raw);
 return validRefreshInterval(parsed) ? parsed : DEFAULT_REFRESH_MINUTES;
}

type Cache = {status: string; refresh(): Promise<unknown>};

// Sharing the opening operation also shares the cache's own refresh lock.
export function createSharedCatalogOpener<T extends Cache>(open: () => Promise<T>) {
 let current: T | undefined;
 let pending: Promise<T> | undefined;
 return () => {
  if (current) return Promise.resolve(current);
  if (!pending) {
   pending = open().then(cache => {
    if (cache.status !== 'storage-error') current = cache;
    return cache;
   }).finally(() => { pending = undefined; });
  }
  return pending;
 };
}

export async function refreshForWake(open: () => Promise<Cache>): Promise<boolean> {
 try {
  const cache = await open();
  await cache.refresh();
  return cache.status === 'updated' || cache.status === 'unchanged';
 } catch { return false; }
}

type Scheduler = {
 read(): Promise<string | null>;
 write(value: string): Promise<void>;
 available(): Promise<boolean>;
 registeredInterval(): Promise<number | null>;
 register(minutes: number): Promise<void>;
 unregister?: () => Promise<void>;
};
export type ScheduleResult = {
 status: 'registered' | 'unchanged' | 'unregistered' | 'unavailable' | 'error';
 interval?: number;
 mode?: RefreshMode;
 error?: unknown;
};

export function createRefreshPolicy(scheduler: Scheduler) {
 let queue: Promise<unknown> = Promise.resolve();
 function serialize<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run, run);
  queue = result.then(() => undefined, () => undefined);
  return result;
 }
 async function schedule(mode: RefreshMode): Promise<ScheduleResult> {
  if (!await scheduler.available()) {
   return mode === 'manual' ? {status: 'unavailable', mode} : {status: 'unavailable', interval: mode};
  }
  const current = await scheduler.registeredInterval();
  if (mode === 'manual') {
   if (current === null) return {status: 'unchanged', mode: 'manual'};
   if (scheduler.unregister) await scheduler.unregister();
   return {status: 'unregistered', mode: 'manual'};
  }
  if (current === mode) return {status: 'unchanged', interval: mode};
  await scheduler.register(mode);
  return {status: 'registered', interval: mode};
 }
 return {
  readMode: async (): Promise<RefreshMode> => {
   try {
    return parseStoredRefreshMode(await scheduler.read());
   } catch {
    return DEFAULT_REFRESH_MINUTES;
   }
  },
  restore: () => serialize(async (): Promise<ScheduleResult> => {
   try {
    return await schedule(parseStoredRefreshMode(await scheduler.read()));
   } catch (error) { return {status: 'error', error}; }
  }),
  setInterval: (minutes: number) => serialize(async (): Promise<ScheduleResult> => {
   if (!validRefreshInterval(minutes)) return {status: 'error', error: new RangeError('Invalid refresh interval')};
   try {
    await scheduler.write(String(minutes));
    return await schedule(minutes);
   } catch (error) { return {status: 'error', interval: minutes, error}; }
  }),
  setMode: (mode: RefreshMode) => serialize(async (): Promise<ScheduleResult> => {
   if (!validRefreshMode(mode)) return {status: 'error', error: new RangeError('Invalid refresh mode')};
   try {
    await scheduler.write(mode === 'manual' ? 'manual' : String(mode));
    return await schedule(mode);
   } catch (error) { return {status: 'error', mode, error}; }
  }),
 };
}
