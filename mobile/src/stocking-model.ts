import {filterSpots, sortSpots, type AvailabilityTime, type DriveLookup, type Filters, type Journal, type ScoreWeights, type Spot} from '@bank-and-bend/core/model';
import {recentStockingFirst, stockingSpecies, stockingSummary, type StockingOptions} from '@bank-and-bend/core/stocking-view';

export function stockingResults(spots: Spot[], filters: Filters, options: StockingOptions, day: string, weights: ScoreWeights, drive: DriveLookup, journal: Journal = {}, at?: AvailabilityTime): Spot[] {
  const query = filters.query.trim().toLowerCase();
  const filtered = filterSpots(spots, {...filters, query: ''}, journal, weights, drive, at).filter((spot) => {
    const matches = !query || [spot.name, spot.region, spot.state, spot.description, ...spot.species, ...(spot.stocking?.events ?? []).flatMap((event) => [event.species, stockingSpecies(event.species)])].join(' ').toLowerCase().includes(query);
    return matches && stockingSummary(spot.stocking, options, day).qualifies;
  });
  return options.sort === 'recent' ? recentStockingFirst(filtered, options, day) : sortSpots(filtered, options.sort, journal, weights, drive);
}

export function stockedSpecies(spots: Spot[]): string[] {
  return [...new Set(spots.flatMap((spot) => (spot.stocking?.events ?? []).map((event) => stockingSpecies(event.species))))].sort();
}
