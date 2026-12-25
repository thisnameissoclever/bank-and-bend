import type {Permission} from './location-request';

export type OnboardingPermissionResult = 'granted' | 'declined' | 'unavailable';
export type OnboardingPermissionAdapter = {
  read(): Promise<Permission>;
  request(): Promise<Permission>;
};

export function createOnboardingPermissions(deps: {
  foregroundLocation: OnboardingPermissionAdapter;
  notifications: OnboardingPermissionAdapter;
}) {
  let run: Promise<{foregroundLocation: OnboardingPermissionResult; notifications: OnboardingPermissionResult}> | undefined;
  async function check(adapter: OnboardingPermissionAdapter): Promise<OnboardingPermissionResult> {
    try {
      let permission = await adapter.read();
      if (!permission.granted && permission.canAskAgain) permission = await adapter.request();
      return permission.granted ? 'granted' : 'declined';
    } catch {
      return 'unavailable';
    }
  }
  return () => {
    if (!run) run = (async () => ({
      foregroundLocation: await check(deps.foregroundLocation),
      notifications: await check(deps.notifications),
    }))();
    return run;
  };
}
