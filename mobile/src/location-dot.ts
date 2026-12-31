export type DotPosition = {lat: number; lng: number};

type WatchDependencies = {
  permission: () => Promise<boolean>;
  watch: (onPosition: (position: DotPosition, timestamp: number) => void, onError: () => void) => Promise<{remove: () => void}>;
  publish: (position: DotPosition | null) => void;
  publishPermission?: (granted: boolean) => void;
  now: () => number;
};

// Each start owns its permission request, callbacks, and eventual subscription.
export function createLocationDotWatch(deps: WatchDependencies) {
  let generation = 0;
  let subscription: {remove: () => void} | null = null;
  function stop() {
    generation++;
    subscription?.remove();
    subscription = null;
    deps.publish(null);
    deps.publishPermission?.(false);
  }
  async function start(native = false) {
    stop();
    const current = generation;
    try {
      if (!await deps.permission() || current !== generation) return;
      deps.publishPermission?.(true);
      if (native) return;
      const started = deps.now();
      const next = await deps.watch((position, timestamp) => {
        if (current !== generation || timestamp < started || !Number.isFinite(timestamp) ||
            !Number.isFinite(position.lat) || !Number.isFinite(position.lng) ||
            Math.abs(position.lat) > 90 || Math.abs(position.lng) > 180) return;
        deps.publish(position);
      }, () => { if (current === generation) stop(); });
      if (current !== generation) next.remove();
      else subscription = next;
    } catch {
      if (current === generation) stop();
    }
  }
  return {start, stop};
}
