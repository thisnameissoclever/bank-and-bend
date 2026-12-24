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

type PendingCompletion = {recovery?: Promise<void>};
const pendingCompletions = new WeakMap<FirstLaunchStore, PendingCompletion>();

async function reconcileCompletion(store: FirstLaunchStore, pending: PendingCompletion) {
  try {
    if (await store.getItem(FIRST_LAUNCH_KEY) !== '1') await store.setItem(FIRST_LAUNCH_KEY, '1');
    if (pendingCompletions.get(store) === pending) pendingCompletions.delete(store);
  } catch { /* Retry on a later resume. */ }
}

function retryCompletion(store: FirstLaunchStore) {
  const pending = pendingCompletions.get(store);
  if (!pending) return Promise.resolve();
  if (!pending.recovery) pending.recovery = reconcileCompletion(store, pending).finally(() => { pending.recovery = undefined; });
  return pending.recovery;
}

function saveCompletion(store: FirstLaunchStore) {
  const pending: PendingCompletion = {};
  pendingCompletions.set(store, pending);
  pending.recovery = (async () => {
    try {
      await store.setItem(FIRST_LAUNCH_KEY, '1');
      if (pendingCompletions.get(store) === pending) pendingCompletions.delete(store);
    } catch { await reconcileCompletion(store, pending); }
  })().finally(() => { pending.recovery = undefined; });
}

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
    retryCompletion: () => retryCompletion(store),
    subscribe(listener: (state: FirstLaunchState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    initialize() {
      if (!initialization) initialization = (async () => {
        try {
          if (pendingCompletions.has(store)) { setState('complete'); return; }
          const value = await store.getItem(FIRST_LAUNCH_KEY);
          setState(value === '1' || pendingCompletions.has(store) ? 'complete' : 'choice');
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
        saveCompletion(store);
        setState('complete');
      } catch (error) {
        setState('choice');
        throw error;
      }
    },
  };
}
