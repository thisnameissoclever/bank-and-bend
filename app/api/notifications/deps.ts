import {getAccountIdentity} from '../../../lib/auth/server';
import {getResearch} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {createNotificationRoutes} from '../../../lib/notification-routes';

export function notificationRoutes() {
  return createNotificationRoutes({
    getDatabase,
    getAccountIdentity,
    spots: async () => (await getResearch()).spots,
    availabilityEditorId: () => process.env.AVAILABILITY_EDITOR_ID,
  });
}
