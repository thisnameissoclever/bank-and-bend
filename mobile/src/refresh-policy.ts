export const DEFAULT_REFRESH_MINUTES = 360;
export const MIN_REFRESH_MINUTES = 15;

export function validRefreshInterval(value: unknown): value is number {
 return typeof value === 'number' && Number.isSafeInteger(value) && value >= MIN_REFRESH_MINUTES;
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
};
export type ScheduleResult = {status: 'registered' | 'unchanged' | 'unavailable' | 'error'; interval?: number; error?: unknown};

export function createRefreshPolicy(scheduler: Scheduler) {
 let queue: Promise<unknown> = Promise.resolve();
 function serialize<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run, run);
  queue = result.then(() => undefined, () => undefined);
  return result;
 }
 async function schedule(interval: number): Promise<ScheduleResult> {
  if (!await scheduler.available()) return {status: 'unavailable', interval};
  if (await scheduler.registeredInterval() === interval) return {status: 'unchanged', interval};
  await scheduler.register(interval);
  return {status: 'registered', interval};
 }
 return {
  restore: () => serialize(async (): Promise<ScheduleResult> => {
   try {
    const raw = await scheduler.read();
    const parsed = raw === null || !/^\d+$/.test(raw) ? NaN : Number(raw);
    return await schedule(validRefreshInterval(parsed) ? parsed : DEFAULT_REFRESH_MINUTES);
   } catch (error) { return {status: 'error', error}; }
  }),
  setInterval: (minutes: number) => serialize(async (): Promise<ScheduleResult> => {
   if (!validRefreshInterval(minutes)) return {status: 'error', error: new RangeError('Invalid refresh interval')};
   try {
    await scheduler.write(String(minutes));
    return await schedule(minutes);
   } catch (error) { return {status: 'error', interval: minutes, error}; }
  }),
 };
}
