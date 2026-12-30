import {getAccountIdentity} from '../../../lib/auth/server';
import {createAdminRoutes, type AdminSpotSummary} from '../../../lib/admin-routes';
import {getResearch} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {accessIsSupported, editableAvailabilityFor} from '../../../lib/model';
import {env} from '../../../lib/runtime';

async function getAdminCatalog() {
 const {spots}=await getResearch();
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
      ...(spot.accessAudit?.summary ? {accessSummary: spot.accessAudit.summary} : {}),
      baseAvailability: {
        active: base.active,
        reason: base.reason,
        ...(base.activeReason ? {activeReason: base.activeReason} : {}),
        checkedAt: base.checkedAt,
        ...(base.nextReviewAt ? {nextReviewAt: base.nextReviewAt} : {}),
        ...(base.inactiveFrom ? {inactiveFrom: base.inactiveFrom} : {}),
        ...(base.reactivateAt ? {reactivateAt: base.reactivateAt} : {}),
        ...(base.closureSchedules?.length ? {closureSchedules: base.closureSchedules} : {}),
        ...(base.internalNote ? {internalNote: base.internalNote} : {}),
        sourceUrls: base.sourceUrls,
      },
      ...(spot.scheduledClosures?.length ? {scheduledClosures: spot.scheduledClosures} : {}),
      ...(spot.recurringClosures?.length ? {recurringClosures: spot.recurringClosures} : {}),
      sources: spot.sources.map(source => ({id: source.id, url: source.url})),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));
 return {spotNames,spots:spotSummaries};
}

export function adminRoutes() {
  return createAdminRoutes({
    getDatabase,
    getAccountIdentity,
    adminUserId: env.AVAILABILITY_EDITOR_ID,
    getAdminCatalog,
  });
}
