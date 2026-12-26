export type RefreshResult = {status: string; unreachable: boolean};

export type OfflineTrackerOptions = {
  refresh: () => Promise<RefreshResult>;
  onRefreshed: () => void;
  setOffline: (value: boolean) => void;
  isActive: () => boolean;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  retryMs?: number;
};

// Decides when the app says "Offline": the device reports no network, or a refresh could not reach the server.
export function createOfflineTracker(options: OfflineTrackerOptions) {
  const retryMs = options.retryMs ?? 30000;
  let connection: boolean | null = null;
  // Bumped on every connection change so that older requests cannot overrule it.
  let epoch = 0;
  let inFlight = 0;
  let followUpPending = false;
  // True while an unreachable refresh is why the app says "Offline". A retry or a request must then be under way.
  let stranded = false;
  let retry: {handle: unknown} | null = null;
  let disposed = false;

  const cancelRetry = () => {
    if (retry) options.clearTimer(retry.handle);
    retry = null;
  };

  // NetInfo can report a network that reaches nothing, and then it has no change to announce when the server returns.
  const scheduleRetry = () => {
    if (retry || connection === false) return;
    const scheduled: {handle: unknown} = {handle: undefined};
    retry = scheduled;
    scheduled.handle = options.setTimer(() => {
      if (retry !== scheduled) return;
      retry = null;
      // A backgrounded app refreshes when it returns, so the retry can simply lapse.
      if (options.isActive()) void refresh().catch(() => {});
    }, retryMs);
  };

  const attempt = async (joined: boolean, isFollowUp: boolean): Promise<void> => {
    const started = epoch;
    let result: RefreshResult;
    inFlight++;
    try {
      result = await options.refresh();
    } finally {
      inFlight--;
      if (isFollowUp) followUpPending = false;
    }
    if (disposed) return;
    options.onRefreshed();
    if (started !== epoch) return;
    if (result.status === 'refresh-error' && result.unreachable) {
      if (joined) {
        // The shared request may predate a reconnect, so ask again before believing it.
        if (followUpPending) return;
        followUpPending = true;
        return attempt(false, true);
      }
      options.setOffline(true);
      stranded = connection !== false;
    } else if (
      connection !== false &&
      (result.status === 'updated' || result.status === 'unchanged' || result.status === 'storage-error')
    ) {
      options.setOffline(false);
      stranded = false;
      cancelRetry();
    }
  };

  const refresh = async (): Promise<void> => {
    if (disposed) return;
    try {
      await attempt(inFlight > 0, false);
    } finally {
      // However the request ended, a mark it did not clear needs another try.
      if (stranded && !disposed) scheduleRetry();
    }
  };

  return {
    refresh,
    connectionChanged(next: boolean | null) {
      if (disposed || next === connection) return;
      connection = next;
      epoch++;
      cancelRetry();
      // A known connection state replaces the failed request as the reason for the mark.
      if (next !== null) stranded = false;
      if (next === false) options.setOffline(true);
      else if (next === null) {
        if (stranded) scheduleRetry();
      } else {
        options.setOffline(false);
        void refresh().catch(() => {});
      }
    },
    connection: () => connection,
    dispose() {
      disposed = true;
      cancelRetry();
    },
  };
}
