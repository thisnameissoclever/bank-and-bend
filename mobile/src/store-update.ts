import type {ReleaseDecision, ReleaseOutcome} from '@bank-and-bend/core/mobile-release';

type UpdateDecision = Exclude<ReleaseDecision, {action: 'none'}>;
type Client = {checkOutcome(): Promise<ReleaseOutcome>; dispose(): void};
type Handlers = {
  onDecision(decision: ReleaseDecision): void;
  onOptionalIos(decision: UpdateDecision): void;
  onOptionalPlay?: () => void | Promise<void>;
};

// A controller is scoped to one mounted app and coalesces foreground checks.
// Unavailable checks leave the last authoritative server decision intact so an
// offline retry never dismisses an active required update screen.
export function createStoreUpdateController(client: Client, handlers: Handlers) {
  let disposed = false;
  let pending: Promise<void> | null = null;
  let current: ReleaseDecision = {action: 'none'};
  let optionalShown = false;
  let generation = 0;

  function check(): Promise<void> {
    if (disposed) return Promise.resolve();
    if (pending) return pending;
    const epoch = generation;
    const request = client.checkOutcome().then((outcome) => {
      if (disposed || epoch !== generation || outcome.status !== 'ok') return;
      const {decision} = outcome;
      current = decision;
      handlers.onDecision(decision);
      if (decision.action !== 'optional' || optionalShown) return;
      if (decision.target.kind === 'app-store') {
        optionalShown = true;
        handlers.onOptionalIos(decision);
      } else if (handlers.onOptionalPlay) {
        optionalShown = true;
        void Promise.resolve().then(() => {
          if (!disposed && epoch === generation && current.action === 'optional') return handlers.onOptionalPlay?.();
        }).catch(() => {});
      }
    }).catch(() => {}).finally(() => {
      if (pending === request) pending = null;
    });
    pending = request;
    return request;
  }

  return {
    check,
    isCurrent: (decision: ReleaseDecision) => !disposed && current.action === 'optional' &&
      decision.action === 'optional' && JSON.stringify(current.target) === JSON.stringify(decision.target),
    dispose: () => { disposed = true; generation++; client.dispose(); },
  };
}
