export type RestoreOutcome<T> = {kind: 'success'; value: T} | {kind: 'invalid'} | {kind: 'empty'} | {kind: 'retry'};

export function createSessionRestorer<T>(options: {
  attempt(): Promise<RestoreOutcome<T>>;
  commit(result: Exclude<RestoreOutcome<T>, {kind: 'retry'}>): void;
}) {
  let disposed = false;
  let finished = false;
  let running = false;
  let pending = false;
  let paused = 0;
  let generation = 0;
  const request = () => {
    if (disposed || finished) return;
    if (running || paused) { pending = true; return; }
    running = true;
    pending = false;
    const start = generation;
    // A read can fail before the SDK returns a result, for example when the
    // device is locked. Keep the session intact until the next recovery event.
    void options.attempt().catch(() => ({kind: 'retry'} as const)).then(result => {
      if (disposed || finished || paused || generation !== start || result.kind === 'retry') return;
      finished = true;
      options.commit(result);
    }).finally(() => {
      running = false;
      if (pending && !paused && !disposed && !finished) request();
    });
  };
  return {
    request,
    suspend() {
      generation++;
      paused++;
      pending = true;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        paused--;
        if (!paused && pending) request();
      };
    },
    stop() { disposed = true; generation++; pending = false; },
  };
}
