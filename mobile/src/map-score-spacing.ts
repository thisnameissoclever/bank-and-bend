export type MapScoreSpacing = 'comfy' | 'balanced' | 'dense';

export function normalizeMapScoreSpacing(value: unknown): MapScoreSpacing {
  return value === 'comfy' || value === 'dense' || value === 'balanced' ? value : 'balanced';
}
