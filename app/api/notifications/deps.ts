import {getAccountIdentity} from '../../../lib/auth/server';
import {spots} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {createNotificationRoutes} from '../../../lib/notification-routes';

export function notificationRoutes() {
  return createNotificationRoutes({
    getDatabase,
    getAccountIdentity,
    spots,
    availabilityEditorId: () => process.env.AVAILABILITY_EDITOR_ID,
  });
}
