import * as BackgroundTask from 'expo-background-task';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import Storage from 'expo-sqlite/kv-store';
import {evaluateNearbyNotifications} from './nearby-notifications.ts';
import {openSharedCatalog} from './open-catalog.ts';
import {createRefreshPolicy, refreshForWake, type RefreshMode} from './refresh-policy.ts';

const TASK_NAME = 'catalog-background-refresh';
const INTERVAL_KEY = 'catalog-refresh-interval-minutes';

TaskManager.defineTask(TASK_NAME, async ({error}) => {
 if (error) return BackgroundTask.BackgroundTaskResult.Failed;
 return await refreshCatalogForWake() ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
});

const policy = createRefreshPolicy({
 read: () => Storage.getItem(INTERVAL_KEY),
 write: value => Storage.setItem(INTERVAL_KEY, value),
 available: async () => await TaskManager.isAvailableAsync() && await BackgroundTask.getStatusAsync() === BackgroundTask.BackgroundTaskStatus.Available,
 registeredInterval: async () => {
  const options = await TaskManager.getTaskOptionsAsync<BackgroundTask.BackgroundTaskOptions | null>(TASK_NAME);
  return typeof options?.minimumInterval === 'number' ? options.minimumInterval : null;
 },
 register: async minimumInterval => {
  // Expo ignores new options for a registered task.
  if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) await BackgroundTask.unregisterTaskAsync(TASK_NAME);
  await BackgroundTask.registerTaskAsync(TASK_NAME, {minimumInterval});
  const options = await TaskManager.getTaskOptionsAsync<BackgroundTask.BackgroundTaskOptions | null>(TASK_NAME);
  if (options?.minimumInterval !== minimumInterval) throw new Error('Background refresh registration did not take effect');
 },
 unregister: async () => {
  if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) await BackgroundTask.unregisterTaskAsync(TASK_NAME);
 },
});

export async function evaluateNearbyNotificationsForSharedCatalog(): Promise<void> {
 const cache = await openSharedCatalog();
 const snapshot = cache.snapshot;
 if (!snapshot?.effectiveSpots?.length) return;
 await evaluateNearbyNotifications({
  store: Storage,
  effectiveSpots: snapshot.effectiveSpots,
  catalogWeights: snapshot.list.weights,
  catalogWeightsRevision: snapshot.list.weightsRevision,
  getPermission: () => Notifications.getPermissionsAsync(),
  getLocationPermission: () => Location.getForegroundPermissionsAsync(),
  scheduleLocalNotification: async (payload) => {
   await Notifications.scheduleNotificationAsync({
    content: {
     title: payload.title,
     body: payload.body,
     sound: 'default',
     data: payload.data,
    },
    trigger: null,
   });
  },
 });
}

export const startBackgroundRefresh = () => policy.restore();
export const getBackgroundRefreshMode = () => policy.readMode();
export const setBackgroundRefreshInterval = (minutes: number) => policy.setInterval(minutes);
export const setBackgroundRefreshMode = (mode: RefreshMode) => policy.setMode(mode);
export async function refreshCatalogForWake(): Promise<boolean> {
 const ok = await refreshForWake(openSharedCatalog);
 if (ok) {
  try {
   await evaluateNearbyNotificationsForSharedCatalog();
  } catch {
   // Keep catalog refresh status green if local notification evaluation fails.
  }
 }
 return ok;
}
