import type {Filters, ScoreKey} from '@bank-and-bend/core/model';

export function availableFilters(filters: Filters, hasJournal: boolean, hasFavorites = hasJournal): Filters {
  return hasJournal ? filters : {...filters, visited: [], minRating: 0, favorites: hasFavorites && filters.favorites};
}

export function setScoreMinimum(filters: Filters, key: ScoreKey, value: number): Filters {
  return {...filters, minScores: {...filters.minScores, [key]: value}};
}

export function rangeValue(x: number, width: number, min: number, max: number, step: number): number {
  const value = min + Math.round((((x - 7) / Math.max(1, width - 14)) * (max - min)) / step) * step;
  return Number(Math.max(min, Math.min(max, value)).toFixed(1));
}

export function gestureIntent(dx: number, dy: number): 'tap' | 'horizontal' | 'vertical' {
  if (Math.abs(dx) <= 6 && Math.abs(dy) <= 6) return 'tap';
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
}
