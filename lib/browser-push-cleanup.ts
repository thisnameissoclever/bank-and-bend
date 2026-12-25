// Best-effort cleanup so a browser stops receiving the previous account's favorite notifications after exit.
export async function cleanupBrowserPushOnAccountExit(confirmedUserId: string | null): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    const endpoint = subscription.endpoint;
    if (confirmedUserId) {
      await fetch('/api/notifications/subscriptions', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Confirmed-Account': confirmedUserId,
        },
        body: JSON.stringify({endpoint}),
      }).catch(() => {});
    }
    await subscription.unsubscribe().catch(() => {});
  } catch {
    // Do not block sign-out or account deletion if the browser push service is unavailable.
  }
}
