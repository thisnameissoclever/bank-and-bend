import {getAccountIdentity} from '../../../lib/auth/server';
import {createAdminRoutes, type AdminSpotSummary} from '../../../lib/admin-routes';
import {spots} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {accessIsSupported, editableAvailabilityFor} from '../../../lib/model';
import {env} from '../../../lib/runtime';

const spotNames = new Map(spots.map(spot => [spot.id, spot.name]));
const spotSummaries: AdminSpotSummary[] = spots
  .map(spot => {
    const base = editableAvailabilityFor(spot);
    return {
      id: spot.id,
      name: spot.name,
      region: spot.region,
      state: spot.state,
      accessSupported: accessIsSupported(spot),
      baseAvailability: {
        active: base.active,
        reason: base.reason,
        checkedAt: base.checkedAt,
        ...(base.nextReviewAt ? {nextReviewAt: base.nextReviewAt} : {}),
        ...(base.inactiveFrom ? {inactiveFrom: base.inactiveFrom} : {}),
        sourceUrls: base.sourceUrls,
      },
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export function adminRoutes() {
  return createAdminRoutes({
    getDatabase,
    getAccountIdentity,
    adminUserId: env.AVAILABILITY_EDITOR_ID,
    spotNames,
    spots: spotSummaries,
  });
}
