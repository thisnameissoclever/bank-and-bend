export type FirstLaunchStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

export type FirstLaunchChoice = 'guest' | 'signup' | 'login';
export type FirstLaunchState = 'loading' | 'choice' | 'working' | 'complete';
export type FirstLaunchActions = {
  signUp(): Promise<'success' | 'cancelled'>;
  logIn(): Promise<'success' | 'cancelled'>;
  requestPermissions(): Promise<unknown>;
};

export const FIRST_LAUNCH_KEY = 'first-launch-complete';

// The controller owns the single-flight lock, including across repeated taps.
export function createFirstLaunchFlow(store: FirstLaunchStore, actions: FirstLaunchActions) {
  let state: FirstLaunchState = 'loading';
  let initialization: Promise<void> | undefined;
  const listeners = new Set<(state: FirstLaunchState) => void>();
  const setState = (next: FirstLaunchState) => {
    state = next;
    listeners.forEach((listener) => listener(next));
  };
  return {
    getState: () => state,
    subscribe(listener: (state: FirstLaunchState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    initialize() {
      if (!initialization) initialization = (async () => {
        try {
          setState(await store.getItem(FIRST_LAUNCH_KEY) === '1' ? 'complete' : 'choice');
        } catch {
          setState('choice');
        }
      })();
      return initialization;
    },
    async choose(choice: FirstLaunchChoice) {
      if (state !== 'choice') return;
      setState('working');
      try {
        if (choice !== 'guest') {
          const result = await (choice === 'signup' ? actions.signUp() : actions.logIn());
          if (result !== 'success') {
            setState('choice');
            return;
          }
        }
        try { await actions.requestPermissions(); } catch { /* Permissions are optional. */ }
        try { await store.setItem(FIRST_LAUNCH_KEY, '1'); } catch { /* Continue for this session. */ }
        setState('complete');
      } catch (error) {
        setState('choice');
        throw error;
      }
    },
  };
}
