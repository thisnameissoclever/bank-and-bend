import { DEFAULT_FILTERS, filterSpots, normalizeFilters, normalizeSort, sortSpots, type AvailabilityTime, type DriveLookup, type Filters, type Journal, type ScoreWeights, type Spot } from '@bank-and-bend/core/model';

export type ExploreState = { view: 'map' | 'list'; filters: Filters; sort: string };

export function initialExploreState(preferences?: unknown): ExploreState {
 const source = preferences && typeof preferences === 'object' ? preferences as Record<string, unknown> : {};
 const saved = source.filters && typeof source.filters === 'object' ? source.filters as Record<string, unknown> : {};
 const allowed = Object.fromEntries(Object.keys(DEFAULT_FILTERS).filter(key => key !== 'query' && Object.hasOwn(saved, key)).map(key => [key, saved[key]]));
 return { view: 'map', filters: normalizeFilters(allowed), sort: normalizeSort(source.sort) };
}

export function exploreResults(spots: Spot[], filters: Filters, sort: string, weights: ScoreWeights, journal: Journal = {}, drive: DriveLookup = () => null, at?: AvailabilityTime): Spot[] {
 return sortSpots(filterSpots(spots, filters, journal, weights, drive, at), sort, journal, weights, drive);
}

// A spot opened from a notification may be outside the current result set.
export function mapPreviewResults<T extends {id: string}>(results: T[], temporary: T | null, previewOpen: boolean): T[] {
 if (!previewOpen || !temporary || results.some(spot => spot.id === temporary.id)) return results;
 return [...results, temporary];
}

export function retainedHighlight(id: string | null, resultIds: readonly string[], temporaryId: string | null, detailsOpen: boolean): string | null {
 if (!id || detailsOpen || id === temporaryId || resultIds.includes(id)) return id;
 return null;
}
