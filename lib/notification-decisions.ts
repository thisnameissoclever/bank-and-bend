/** Inputs are already evaluated for the run. IDs must remain stable across runs. */
export type NotificationSpot = {
  stocking: readonly { id: string; status: 'confirmed' | 'scheduled' }[];
  /** Identity of the current water-quality advisory, or null. Exclude high water. */
  waterQualityAdvisoryId: string | null;
  active: boolean;
  seasonalScore: number | null;
  /** Both runs must use the same current personal weights. */
  overallScore: number | null;
};
export type NotificationSnapshot = Readonly<Record<string, NotificationSpot>>;
export type NotificationGroup<T extends string> = { type: T; spotIds: string[] };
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

/** A missing previous run, changed account, new favorite, or enabled rule starts a baseline. */
export function decideFavoriteNotifications(previous: Run<FavoriteSettings> | null, current: Run<FavoriteSettings>): NotificationGroup<FavoriteType>[] {
  const found: Record<FavoriteType, string[]> = { stocked: [], prospects: [], reopened: [], advisory: [] };
  if (!previous || !current.settings.accountId || previous.settings.accountId !== current.settings.accountId) return [];
  const oldFavorites = new Set(previous.settings.favoriteIds);
  for (const id of new Set(current.settings.favoriteIds)) {
    const before = previous.snapshot[id], after = current.snapshot[id];
    if (!oldFavorites.has(id) || !before || !after) continue;
    const allowed = (rule: FavoriteType) => favoriteEnabled(previous.settings, rule) && favoriteEnabled(current.settings, rule);
    if (allowed('stocked') && hasNewStocking(before, after)) found.stocked.push(id);
    const threshold = current.settings.prospectsThreshold ?? 8;
    if (allowed('prospects') && threshold === (previous.settings.prospectsThreshold ?? 8) && crossed(before.seasonalScore, after.seasonalScore, threshold)) found.prospects.push(id);
    if (allowed('reopened') && !before.active && after.active) found.reopened.push(id);
    if (allowed('advisory') && after.waterQualityAdvisoryId && before.waterQualityAdvisoryId !== after.waterQualityAdvisoryId) found.advisory.push(id);
  }
  return groups(['stocked', 'prospects', 'reopened', 'advisory'], found);
}

/**
 * Distance is computed locally and never returned. Set rebaselineGoodSpot when
 * comparable scores under the current weights cannot be supplied for both runs.
 */
export function decideNearbyNotifications(
  previous: Run<NearbySettings> | null,
  current: Run<NearbySettings>,
  distanceMiles: (spotId: string) => number | null,
  favoriteSettings: FavoriteSettings | null = null,
  rebaselineGoodSpot = false,
): NotificationGroup<NearbyType>[] {
  const found: Record<NearbyType, string[]> = { stocked: [], newSpot: [], goodSpot: [] };
  if (!previous) return [];
  const old = previous.settings, now = current.settings;
  const stable = (rule: NearbyType, oldMiles: number, newMiles: number) => !!old[rule] && !!now[rule] && oldMiles === newMiles;
  const favoriteIds = new Set(favoriteSettings?.favoriteIds ?? []);
  for (const id of Object.keys(current.snapshot)) {
    const before = previous.snapshot[id], after = current.snapshot[id];
    const miles = distanceMiles(id);
    if (miles === null || !Number.isFinite(miles) || miles < 0) continue;
    const stockingMiles = now.stockedMiles ?? 25, newSpotMiles = now.newSpotMiles ?? 25, goodMiles = now.goodSpotMiles ?? 20;
    const favoriteStocked = favoriteSettings !== null && favoriteEnabled(favoriteSettings, 'stocked') && favoriteIds.has(id);
    if (before && stable('stocked', old.stockedMiles ?? 25, stockingMiles) && miles <= stockingMiles && !favoriteStocked && hasNewStocking(before, after)) found.stocked.push(id);
    if (!before && stable('newSpot', old.newSpotMiles ?? 25, newSpotMiles) && miles <= newSpotMiles) found.newSpot.push(id);
    const threshold = now.goodSpotThreshold ?? 8;
    if (before && !rebaselineGoodSpot && stable('goodSpot', old.goodSpotMiles ?? 20, goodMiles) && threshold === (old.goodSpotThreshold ?? 8) && miles <= goodMiles && crossed(before.overallScore, after.overallScore, threshold)) found.goodSpot.push(id);
  }
  return groups(['stocked', 'newSpot', 'goodSpot'], found);
}
