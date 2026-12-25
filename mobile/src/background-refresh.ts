import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import Storage from 'expo-sqlite/kv-store';
import {openSharedCatalog} from './open-catalog.ts';
import {createRefreshPolicy, refreshForWake} from './refresh-policy.ts';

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
});

export const startBackgroundRefresh = () => policy.restore();
export const setBackgroundRefreshInterval = (minutes: number) => policy.setInterval(minutes);
export const refreshCatalogForWake = () => refreshForWake(openSharedCatalog);
