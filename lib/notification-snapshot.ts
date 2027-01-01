import { availabilityFor, fitAssessmentForDay, scoresForDay } from './model.ts';
import type { AvailabilityTime, ScoreWeights, Spot } from './model.ts';
import { advisoryExpired, validSeasonDate } from './seasonality.ts';
import type { NotificationSnapshot, NotificationSpot } from './notification-decisions.ts';
import type { StockingEvent } from './stocking.ts';

/** Save this value as deliveryId before correcting identifying legacy fields. */
export function deliveryIdentity(event: StockingEvent): string {
  return event.deliveryId || JSON.stringify([event.date, event.through ?? null, event.datePrecision ?? null, event.species.trim().toLowerCase().replace(/\s+/g, ' ')]);
}

/** Pass effective catalog spots and the same weights for both sides of a comparison. */
export function notificationSnapshot(spots: readonly Spot[], day: string, weights: ScoreWeights, previous?: NotificationSnapshot, at?: AvailabilityTime): NotificationSnapshot {
  if (!validSeasonDate(day)) throw new Error('Invalid Pacific calendar day');
  const availabilityAt = at ?? day;
  const result: Record<string, NotificationSpot> = Object.create(null);
  for (const spot of spots) {
    if (typeof spot.id !== 'string' || !spot.id.trim()) continue;
    if (Object.hasOwn(result, spot.id)) throw new Error('Duplicate spot ID');
    const old = previous && Object.hasOwn(previous, spot.id) ? previous[spot.id] : undefined;
    const ids = new Set(old?.stocking.filter(event => event.status === 'confirmed').map(event => event.id) ?? []);
    for (const event of spot.stocking?.events ?? []) {
      if (event.status !== 'confirmed') continue;
      ids.add(deliveryIdentity(event));
    }
    const water = spot.waterQuality;
    result[spot.id] = {
      stocking: [...ids].sort().map(id => ({ id, status: 'confirmed' as const })),
      waterQualityAdvisoryId: water && (water.status === 'caution' || water.status === 'active') ? JSON.stringify([water.category ?? null, water.status, water.mealAdvice ?? null, water.advisoryId ?? null]) : null,
      ...(water && (water.status === 'caution' || water.status === 'active') && advisoryExpired(water, day) ? {waterQualityAdvisoryExpired: true} : {}),
      active: availabilityFor(spot, availabilityAt).active,
      seasonalScore: scoresForDay(spot, day).seasonalProspects,
      overallScore: fitAssessmentForDay(spot, weights, day).score,
    };
  }
  return result;
}

/** Compare both catalog versions using the current weights and accumulated delivery IDs. */
export function notificationSnapshotPair(
  beforeSpots: readonly Spot[],
  beforeDay: string,
  afterSpots: readonly Spot[],
  afterDay: string,
  weights: ScoreWeights,
  seen?: NotificationSnapshot,
  beforeAt?: AvailabilityTime,
  afterAt?: AvailabilityTime,
): { before: NotificationSnapshot; after: NotificationSnapshot; seen: NotificationSnapshot } {
  const before = notificationSnapshot(beforeSpots, beforeDay, weights, seen, beforeAt);
  const accumulated = Object.assign(Object.create(null), seen, before) as NotificationSnapshot;
  const after = notificationSnapshot(afterSpots, afterDay, weights, accumulated, afterAt);
  for (const id of Object.keys(after)) {
    if (!Object.hasOwn(before, id) && seen && Object.hasOwn(seen, id)) after[id].previouslySeen = true;
  }
  return { before, after, seen: Object.assign(Object.create(null), accumulated, after) as NotificationSnapshot };
}
