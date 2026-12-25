export type AccountMode = 'login' | 'signup';
export type AccountResult = 'success' | 'cancelled';
export type AccountOperation = 'email' | 'google' | 'apple' | 'recovery';
export type AccountCallbacks = {
  email(mode: AccountMode, email: string, password: string, signal: AbortSignal): Promise<AccountResult>;
  provider(provider: 'google' | 'apple', mode: AccountMode, signal: AbortSignal): Promise<AccountResult>;
  recover(email: string, signal: AbortSignal): Promise<void>;
  onError(operation: AccountOperation): void;
};
export type AccountState = {mode: AccountMode; busy: boolean} | null;

// Retain this session alongside the first-launch session, not in the screen.
export function createAccountFormSession(callbacks: AccountCallbacks) {
  let state: AccountState = null;
  let generation = 0;
  let abort: AbortController | undefined;
  let finish: ((result: AccountResult) => void) | undefined;
  const listeners = new Set<(state: AccountState) => void>();
  const update = (next: AccountState) => { state = next; listeners.forEach(listener => listener(next)); };
  const cancel = () => {
    if (!finish) return;
    const resolve = finish;
    finish = undefined;
    generation++;
    abort?.abort();
    abort = undefined;
    update(null);
    resolve('cancelled');
  };
  const run = async (operation: AccountOperation, action: (mode: AccountMode, signal: AbortSignal) => Promise<AccountResult | void>) => {
    if (!state || state.busy) return;
    const mode = state.mode;
    const current = generation;
    const controller = new AbortController();
    abort = controller;
    update({mode, busy: true});
    try {
      const result = await action(mode, controller.signal);
      if (current !== generation || !finish) return;
      abort = undefined;
      if (result === 'success') {
        const resolve = finish;
        finish = undefined;
        generation++;
        update(null);
        resolve('success');
      } else update({mode, busy: false});
    } catch {
      if (current !== generation || !finish) return;
      abort = undefined;
      update({mode, busy: false});
      callbacks.onError(operation);
    }
  };
  const present = (mode: AccountMode): Promise<AccountResult> => {
    if (finish) return Promise.resolve('cancelled');
    generation++;
    return new Promise(resolve => { finish = resolve; update({mode, busy: false}); });
  };
  return {
    getState: () => state,
    subscribe(listener: (state: AccountState) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    present,
    signUp: () => present('signup'),
    logIn: () => present('login'),
    cancel,
    switchMode() { if (state && !state.busy) update({mode: state.mode === 'login' ? 'signup' : 'login', busy: false}); },
    submit(email: string, password: string) {
      const address = email.trim();
      if (!address || !password) return Promise.resolve();
      return run('email', (mode, signal) => callbacks.email(mode, address, password, signal));
    },
    provider(provider: 'google' | 'apple') { return run(provider, (mode, signal) => callbacks.provider(provider, mode, signal)); },
    recover(email: string) { return run('recovery', async (_mode, signal) => { await callbacks.recover(email.trim(), signal); }); },
  };
}
export type AccountFormSession = ReturnType<typeof createAccountFormSession>;
