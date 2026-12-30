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
