import type {WaterQuality} from '@bank-and-bend/core/model';

export function externalSourceUrl(value: string, kind = ''): string | null {
  if (/\b(?:internal|observed|observation)\b/i.test(kind)) return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname ? url.href : null;
  } catch {
    return null;
  }
}

export function waterQualityLabel(review: WaterQuality): string {
  if (review.category === 'fish-consumption' && review.status === 'active')
    return 'Fish consumption limits';
  if (review.category === 'cyanobacteria' && review.status === 'caution') return 'Algae caution';
  return {
    'none-reported': 'No active advisory reported',
    'none-found': 'No active advisory found',
    caution: 'Water quality caution',
    active: 'Active water advisory',
    unavailable: 'Advisory status unavailable',
  }[review.status];
}
