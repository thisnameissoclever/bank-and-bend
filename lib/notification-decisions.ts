/** Inputs are already evaluated for the run. IDs must remain stable across runs. */
export type NotificationSpot = {
  previouslySeen?: boolean;
  stocking: readonly { id: string; status: 'confirmed' | 'scheduled' }[];
  /** Identity of the current water-quality advisory, retained after its display end date. Exclude high water. */
  waterQualityAdvisoryId: string | null;
  /** True when the advisory is past its display end date. */
  waterQualityAdvisoryExpired?: boolean;
  active: boolean;
  seasonalScore: number | null;
  /** Both runs must use the same current personal weights. */
  overallScore: number | null;
};
export type NotificationSnapshot = Readonly<Record<string, NotificationSpot>>;
export type NotificationGroup<T extends string> = { type: T; spotIds: string[] };
export type NotificationEnvelope<T extends string> = { spotIds: string[]; reasons: NotificationGroup<T>[] };
export type FavoriteType = 'stocked' | 'prospects' | 'reopened' | 'advisory';
export type NearbyType = 'stocked' | 'newSpot' | 'goodSpot';

export type FavoriteSettings = {
  accountId: string | null;
  favoriteIds: readonly string[];
  enabled?: boolean;
  stocked?: boolean;
  prospects?: boolean;
  reopened?: boolean;
  advisory?: boolean;
  prospectsThreshold?: number;
};
export type NearbySettings = {
  stocked?: boolean;
  newSpot?: boolean;
  goodSpot?: boolean;
  stockedMiles?: number;
  newSpotMiles?: number;
  goodSpotMiles?: number;
  goodSpotThreshold?: number;
};
type Run<S> = { snapshot: NotificationSnapshot; settings: S };

const favoriteEnabled = (s: FavoriteSettings, rule: FavoriteType) =>
  s.accountId !== null && (s.enabled ?? true) && (s[rule] ?? true);
const hasNewStocking = (before: NotificationSpot, after: NotificationSpot) => {
  const ids = new Set(before.stocking.filter(e => e.status === 'confirmed' && e.id).map(e => e.id));
  return after.stocking.some(e => e.status === 'confirmed' && !!e.id && !ids.has(e.id));
};
const crossed = (before: number | null, after: number | null, threshold: number) =>
  before !== null && after !== null && Number.isFinite(before) && Number.isFinite(after) && before < threshold && after >= threshold;
const groups = <T extends string>(types: readonly T[], found: Record<T, string[]>): NotificationGroup<T>[] =>
  types.filter(type => found[type].length > 0).map(type => ({ type, spotIds: found[type].sort() }));
const envelope = <T extends string>(reasons: NotificationGroup<T>[]): NotificationEnvelope<T> | null =>
  reasons.length ? { spotIds: [...new Set(reasons.flatMap(group => group.spotIds))].sort(), reasons } : null;
const getSpot = (snapshot: NotificationSnapshot, id: string) => Object.hasOwn(snapshot, id) ? snapshot[id] : undefined;

/** A missing previous run, changed account, new favorite, or enabled rule starts a baseline. */
export function decideFavoriteNotifications(previous: Run<FavoriteSettings> | null, current: Run<FavoriteSettings>): NotificationEnvelope<FavoriteType> | null {
  const found: Record<FavoriteType, string[]> = { stocked: [], prospects: [], reopened: [], advisory: [] };
  if (!previous || !current.settings.accountId || previous.settings.accountId !== current.settings.accountId) return null;
  const oldFavorites = new Set(previous.settings.favoriteIds);
  for (const id of new Set(current.settings.favoriteIds)) {
    const before = getSpot(previous.snapshot, id), after = getSpot(current.snapshot, id);
    if (!oldFavorites.has(id) || !before || !after) continue;
    const allowed = (rule: FavoriteType) => favoriteEnabled(previous.settings, rule) && favoriteEnabled(current.settings, rule);
    if (allowed('stocked') && hasNewStocking(before, after)) found.stocked.push(id);
    const threshold = current.settings.prospectsThreshold ?? 8;
    if (allowed('prospects') && threshold === (previous.settings.prospectsThreshold ?? 8) && crossed(before.seasonalScore, after.seasonalScore, threshold)) found.prospects.push(id);
    if (allowed('reopened') && !before.active && after.active) found.reopened.push(id);
    if (allowed('advisory') && !after.waterQualityAdvisoryExpired && after.waterQualityAdvisoryId && before.waterQualityAdvisoryId !== after.waterQualityAdvisoryId) found.advisory.push(id);
  }
  return envelope(groups(['stocked', 'prospects', 'reopened', 'advisory'], found));
}

/**
 * Distance is computed locally and never returned. Set rebaselineGoodSpot when
 * comparable scores under the current weights cannot be supplied for both runs.
 */
export function decideNearbyNotifications(
  previous: Run<NearbySettings> | null,
  current: Run<NearbySettings>,
  distanceMiles: (spotId: string) => number | null,
  favoriteNotification: NotificationEnvelope<FavoriteType> | null = null,
  rebaselineGoodSpot = false,
): NotificationEnvelope<NearbyType> | null {
  const found: Record<NearbyType, string[]> = { stocked: [], newSpot: [], goodSpot: [] };
  if (!previous) return null;
  const old = previous.settings, now = current.settings;
  const stable = (rule: NearbyType, oldMiles: number, newMiles: number) => !!old[rule] && !!now[rule] && oldMiles === newMiles;
  const favoriteIds = new Set(favoriteNotification?.reasons.find(reason => reason.type === 'stocked')?.spotIds ?? []);
  for (const id of Object.keys(current.snapshot)) {
    const before = getSpot(previous.snapshot, id), after = current.snapshot[id];
    const stockingMiles = now.stockedMiles ?? 25, newSpotMiles = now.newSpotMiles ?? 25, goodMiles = now.goodSpotMiles ?? 20;
    const favoriteStocked = favoriteIds.has(id);
    const threshold = now.goodSpotThreshold ?? 8;
    const stocked = !!before && stable('stocked', old.stockedMiles ?? 25, stockingMiles) && !favoriteStocked && hasNewStocking(before, after);
    const newSpot = !before && !after.previouslySeen && stable('newSpot', old.newSpotMiles ?? 25, newSpotMiles);
    const goodSpot = !!before && !rebaselineGoodSpot && stable('goodSpot', old.goodSpotMiles ?? 20, goodMiles) && threshold === (old.goodSpotThreshold ?? 8) && crossed(before.overallScore, after.overallScore, threshold);
    if (!stocked && !newSpot && !goodSpot) continue;
    const miles = distanceMiles(id);
    if (miles === null || !Number.isFinite(miles) || miles < 0) continue;
    if (stocked && miles <= stockingMiles) found.stocked.push(id);
    if (newSpot && miles <= newSpotMiles) found.newSpot.push(id);
    if (goodSpot && miles <= goodMiles) found.goodSpot.push(id);
  }
  return envelope(groups(['stocked', 'newSpot', 'goodSpot'], found));
}
