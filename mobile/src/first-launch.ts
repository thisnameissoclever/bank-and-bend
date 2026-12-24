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
  let pending = false;
  let recovery: Promise<void> | undefined;
  const reconcile = async () => {
    try {
      if (await store.getItem(FIRST_LAUNCH_KEY) !== '1') await store.setItem(FIRST_LAUNCH_KEY, '1');
      pending = false;
    } catch { /* Retry on a later resume. */ }
  };
  const retryCompletion = () => {
    if (!pending) return Promise.resolve();
    if (!recovery) recovery = reconcile().finally(() => { recovery = undefined; });
    return recovery;
  };
  const saveCompletion = () => {
    pending = true;
    recovery = (async () => {
      try { await store.setItem(FIRST_LAUNCH_KEY, '1'); pending = false; }
      catch { await reconcile(); }
    })().finally(() => { recovery = undefined; });
  };

  const listeners = new Set<(state: FirstLaunchState) => void>();
  const setState = (next: FirstLaunchState) => {
    state = next;
    listeners.forEach((listener) => listener(next));
  };
  return {
    getState: () => state,
    retryCompletion,
    subscribe(listener: (state: FirstLaunchState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    initialize() {
      if (!initialization) initialization = (async () => {
        try {
          setState(await store.getItem(FIRST_LAUNCH_KEY) === '1' ? 'complete' : 'choice');
        } catch {
          setState('complete');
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
        saveCompletion();
        setState('complete');
      } catch (error) {
        setState('choice');
        throw error;
      }
    },
  };
}

// Create once at app bootstrap and retain this session across gate remounts.
export function createFirstLaunchSession(store: FirstLaunchStore, actions: FirstLaunchActions, onError: (error: unknown) => void) {
  const flow = createFirstLaunchFlow(store, actions);
  return {
    getState: flow.getState,
    subscribe: flow.subscribe,
    initialize: flow.initialize,
    retryCompletion: flow.retryCompletion,
    async choose(choice: FirstLaunchChoice) {
      try { await flow.choose(choice); } catch (error) { onError(error); }
    },
  };
}
export type FirstLaunchSession = ReturnType<typeof createFirstLaunchSession>;
