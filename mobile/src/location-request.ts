export type Permission = {granted: boolean; canAskAgain: boolean};

export function createLocationRequest<T>(deps: {
  permission: () => Promise<Permission>;
  ask: () => Promise<Permission>;
  chooseSettings: (choose: (open: boolean) => void) => void;
  subscribe: (change: (state: string) => void) => () => void;
  openSettings: () => Promise<void>;
  position: () => Promise<T>;
  denied: () => void;
  failed: (settings: boolean) => void;
  success: (value: T) => void;
}) {
  let cancelCurrent: (() => void) | null = null;
  let settingsTrip = false;
  let generation = 0;
  const cancel = () => { cancelCurrent?.(); };
  const background = () => { if (!settingsTrip) cancel(); };
  async function locate(): Promise<T | null> {
    generation++;
    cancel();
    let cancelled = false;
    let cleanup = () => {};
    let release!: () => void;
    const cancelledPromise = new Promise<null>(resolve => { release = () => resolve(null); });
    const stop = () => { cancelled = true; settingsTrip = false; cleanup(); cleanup = () => {}; release(); };
    cancelCurrent = stop;
    const run = async (): Promise<T | null> => {
      try {
        let permission = await deps.permission();
        if (cancelled) return null;
        if (!permission.granted) deps.denied();
        if (!permission.granted && permission.canAskAgain) permission = await deps.ask();
        if (cancelled) return null;
        if (!permission.granted && !permission.canAskAgain) {
          const open = await new Promise<boolean>(resolve => deps.chooseSettings(resolve));
          if (cancelled || !open) return null;
          let departed = false;
          let returned!: () => void;
          const returnPromise = new Promise<void>(resolve => { returned = resolve; });
          settingsTrip = true;
          cleanup = deps.subscribe(state => {
            if (state === 'inactive' || state === 'background') departed = true;
            if (state === 'active' && departed) { settingsTrip = false; returned(); }
          });
          try { await deps.openSettings(); } catch {
            if (!cancelled) deps.failed(true);
            return null;
          }
          if (cancelled) return null;
          await returnPromise;
          if (cancelled) return null;
          cleanup(); cleanup = () => {};
          settingsTrip = false;
          permission = await deps.permission();
        }
        if (cancelled || !permission.granted) return null;
        const value = await deps.position();
        if (cancelled) return null;
        deps.success(value);
        return value;
      } catch {
        if (!cancelled) deps.failed(false);
        return null;
      }
    };
    try { return await Promise.race([run(), cancelledPromise]); }
    finally {
      if (cancelCurrent === stop) { cleanup(); cancelCurrent = null; settingsTrip = false; }
    }
  }
  const readForeground = async (): Promise<'granted' | 'denied' | 'stale'> => {
    const started = generation;
    let granted = false;
    try { granted = (await deps.permission()).granted; } catch { /* Treat an unreadable permission as revoked. */ }
    return generation !== started ? 'stale' : granted ? 'granted' : 'denied';
  };
  return {locate, cancel, background, readForeground, generation: () => generation, isPending: () => cancelCurrent !== null};
}
