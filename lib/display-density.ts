export type DisplayDensity='comfy'|'balanced'|'dense';
export const DISPLAY_DENSITY_KEY='bank-bend-display-density';
export function normalizeDisplayDensity(value:unknown):DisplayDensity{return value==='comfy'||value==='dense'?value:'balanced'}
