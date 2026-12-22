// Compares the height of a fishing position with the highest water expected there.
// The method is described in docs/METHODOLOGY.md. scripts/check-water-levels.ts fetches the readings.
// All heights are feet above NAVD88 unless a name says "stage".

// Lidar surveys and gauges on the same reach disagreed by about 1.1 feet in the December 2026 review,
// so a position needs 2 feet when a gauge measures its own reach. The river may fall no more than 2 feet
// between that gauge and the bank, with no dam, weir, or falls between them.
export const SAME_REACH_MARGIN_FEET = 2;
// The disagreement was about 1.7 feet where the level came from another reach or river, so those need 3 feet.
export const ESTIMATED_MARGIN_FEET = 3;
export const OBSERVATION_DAYS = 7;
// An operator's standing limit has no forecast end. It is trusted for one normal review cycle.
export const LIMIT_VALID_DAYS = 28;
// Older surveys predate changes to these banks and are less exact.
export const MAX_SURVEY_AGE_YEARS = 20;
// Water shows in bare-earth lidar as a level patch at the lowest height nearby.
export const FLAT_RING_SPREAD_FEET = 0.1;
export const FLAT_ABOVE_LOWEST_FEET = 0.5;

export type Point = {lat: number; lng: number};
export type Survey = {
  source: string;
  name: string;
  year: number | null;
  height: number;
  // Highest minus lowest height at the point and eight positions 2 meters away.
  ringSpread: number;
  // Lowest height within 30 meters, which is the water surface at a waterside position. It comes from
  // around `riverAt` when a check has one.
  lowestNearby: number;
  // Topographic and bathymetric surveys show the riverbed, so their lowest height is not the water surface.
  seesRiverbed?: boolean;
};
export type GaugeReading = {
  observedStage: number | null;
  observedAt: string | null;
  forecastStage: number | null;
  forecastThrough: string | null;
  highestStage: number;
  height: number | null;
  validThrough: string;
  fetchedAt: string;
};
export type Gauge = {
  name: string;
  stations: {usgs?: string; nwps?: string; tides?: string};
  // Feet to add to a stage to get NAVD88 height. Null when the datum is unknown.
  toNavd88: number | null;
  datumSource: string;
  low?: {stage: number; date: string; note: string};
  // A gauge without its own forecast adds the rise forecast at this gauge.
  forecastFrom?: string;
  // The Weather Service forecasts this place but publishes no readings for it.
  forecastOnly?: true;
  // The highest stage a dam operator states. A ceiling holds without a forecast until its end date.
  // Other limits, such as a full powerhouse release, only raise the level and still need a forecast.
  limit?: {stage: number; ceiling: boolean; through?: string; note: string; url: string};
  // The highest of the observations, the forecast, and the limit. Tide stations add the highest surge
  // of the last day to the predicted tide.
  reading?: GaugeReading | null;
};
// A spot with several sources uses the highest level any of them gives.
// A lake or pond can stand above the river its gauge measures. `ownSurface` adds the highest water
// surface that any usable survey shows beside the bank.
export type WaterSource = {gauge: string; adjust?: number} | {riseAt: string[]} | {ownSurface: true};
export type Structure =
  | {kind: 'floating' | 'fixed'; test: 'shoreEnd' | 'deck'; point?: Point; note: string}
  | {kind: 'floating' | 'fixed'; test: 'image'; date: string; heightAtImage: number; url: string; note: string};
export type CheckStatus = 'pass' | 'short' | 'unknown';
export type CheckResult = {
  status: CheckStatus;
  ground: number | null;
  water: number | null;
  margin: number | null;
  required: number;
  waterFrom: string | null;
  detail: string;
  computedAt: string;
  validThrough: string | null;
};
export type SpotCheck = {
  id: string;
  surface: 'ground' | 'floating' | 'fixed';
  // The spot's fishing point when the check was made. Null when the spot has none.
  fishing: Point | null;
  // Where the ground was measured when that differs from the fishing point.
  measuredAt?: Point;
  // A place in the river, for a bank whose water is more than 30 meters away.
  riverAt?: Point;
  // Surveys from this year or earlier show the bank or the riverbed before it changed.
  rebuilt?: {year: number; url: string};
  reach: 'same' | 'estimated';
  reachNote: string;
  water: WaterSource[];
  surveys: Survey[];
  structure?: Structure;
  result?: CheckResult;
};
export type WaterChecks = {
  computedAt: string;
  // Surveys whose heights cannot be compared with NAVD88 gauges.
  excludedSurveys: {name: string; reason: string}[];
  gauges: Record<string, Gauge>;
  spots: SpotCheck[];
  // `through` is the last date a reason holds when a larger flood could reach the water.
  notConnected: {id: string; reason: string; through?: string}[];
};

const round = (value: number) => Math.round(value * 100) / 100;
const text = (value: number) => (Math.round(value * 10) / 10).toFixed(1);

export function isFlatWater(survey: Survey): boolean {
  return survey.ringSpread <= FLAT_RING_SPREAD_FEET && survey.height - survey.lowestNearby <= FLAT_ABOVE_LOWEST_FEET;
}

export function usableSurveys(surveys: Survey[], checkedYear: number, excluded: {name: string}[] = [], rebuiltYear = 0): Survey[] {
  return surveys.filter(survey => survey.year !== null && survey.year > rebuiltYear && checkedYear - survey.year < MAX_SURVEY_AGE_YEARS && !excluded.some(item => item.name === survey.name));
}

// Returns the lowest survey that shows ground, or the reason none can be used. Expects usable surveys only.
export function lowestGround(recent: Survey[]): {survey: Survey} | {problem: string} {
  if (!recent.length) return {problem: 'No lidar survey from the last 20 years covers the point.'};
  const ground = recent.filter(survey => !isFlatWater(survey));
  if (!ground.length) return {problem: 'Every lidar survey shows water at the point.'};
  // An older survey can show water where a later one shows ground. The reverse means the ground is gone or was never there.
  const newestGround = Math.max(...ground.map(survey => survey.year!));
  const newestWater = Math.max(-Infinity, ...recent.filter(isFlatWater).map(survey => survey.year!));
  if (newestWater > newestGround) return {problem: `The ${newestWater} lidar survey shows water at the point.`};
  return {survey: ground.reduce((low, survey) => (survey.height < low.height ? survey : low))};
}

// Lidar water surface beside the point, from the lowest survey that does not see the riverbed.
export function lidarWaterSurface(recent: Survey[]): number | null {
  const heights = recent.filter(survey => !survey.seesRiverbed).map(survey => survey.lowestNearby);
  return heights.length ? Math.min(...heights) : null;
}

type Level = {height: number; from: string; validThrough: string};
type UndatedLevel = {height: number; from: string; validThrough: string | null};

export function waterLevel(check: Pick<SpotCheck, 'water'>, recent: Survey[], gauges: Record<string, Gauge>): Level | {problem: string} {
  const levels: UndatedLevel[] = [];
  for (const source of check.water) {
    if ('ownSurface' in source) {
      const surfaces = recent.filter(survey => !survey.seesRiverbed).map(survey => survey.lowestNearby);
      if (!surfaces.length) return {problem: 'No lidar survey gives the water surface beside the point.'};
      levels.push({height: Math.max(...surfaces), from: 'the highest lidar water surface beside the bank', validThrough: null});
      continue;
    }
    if ('riseAt' in source) {
      const surface = lidarWaterSurface(recent);
      if (surface === null) return {problem: 'No lidar survey gives the water surface beside the point.'};
      const rises: Level[] = [];
      for (const key of source.riseAt) {
        const gauge = gauges[key];
        if (!gauge?.reading || !gauge.low) return {problem: `No current reading or low-water stage is available for ${gauge?.name ?? key}.`};
        const rise = gauge.reading.highestStage - gauge.low.stage;
        rises.push({height: rise, from: `lidar water surface ${text(surface)} plus the ${text(rise)}-foot rise at ${gauge.name}`, validThrough: gauge.reading.validThrough});
      }
      const highest = rises.reduce((high, rise) => (rise.height > high.height ? rise : high));
      levels.push({height: surface + highest.height, from: highest.from, validThrough: rises.map(rise => rise.validThrough).sort()[0]});
      continue;
    }
    const gauge = gauges[source.gauge];
    if (!gauge?.reading) return {problem: `No current reading is available for ${gauge?.name ?? source.gauge}.`};
    if (gauge.reading.height === null) return {problem: `The datum of ${gauge.name} is unknown.`};
    levels.push({height: gauge.reading.height + (source.adjust ?? 0), from: `${gauge.name}${source.adjust ? ` with ${source.adjust} feet for the reach` : ''}`, validThrough: gauge.reading.validThrough});
  }
  // A survey carries no forecast, so at least one other source has to give the date.
  const dates = levels.flatMap(level => level.validThrough ?? []).sort();
  if (!dates.length) return {problem: 'No gauge, tide station, or comparable river gives the water level.'};
  const highest = levels.reduce((high, level) => (level.height > high.height ? level : high));
  return {...highest, validThrough: dates[0]};
}

export function evaluateCheck(check: SpotCheck, {gauges, excludedSurveys, computedAt}: Pick<WaterChecks, 'gauges' | 'excludedSurveys' | 'computedAt'>): CheckResult {
  const recent = usableSurveys(check.surveys, Number(computedAt.slice(0, 4)), excludedSurveys, check.rebuilt?.year);
  const required = check.reach === 'same' ? SAME_REACH_MARGIN_FEET : ESTIMATED_MARGIN_FEET;
  const unknown = (detail: string, water: Level | null = null): CheckResult =>
    ({status: 'unknown', ground: null, water: water && round(water.height), margin: null, required, waterFrom: water?.from ?? null, detail, computedAt, validThrough: water?.validThrough ?? null});
  const level = waterLevel(check, recent, gauges);
  if ('problem' in level) return unknown(level.problem);
  const {structure} = check;
  if (check.surface !== 'ground' && !structure) return unknown('Nothing shows that people can reach the structure at high water.', level);
  if (structure?.test === 'image') {
    const margin = structure.heightAtImage - level.height;
    return {
      status: margin >= 0 ? 'pass' : 'short', ground: structure.heightAtImage, water: round(level.height), margin: round(margin), required: 0, waterFrom: level.from,
      detail: `An image from ${structure.date} shows the structure usable with the water at ${text(structure.heightAtImage)} feet.`, computedAt, validThrough: level.validThrough,
    };
  }
  const ground = lowestGround(recent);
  if ('problem' in ground) return unknown(ground.problem, level);
  const margin = ground.survey.height - level.height;
  const place = structure ? (structure.test === 'deck' ? 'Deck' : 'Shore end') : 'Ground';
  return {
    // Rounding first keeps the stored numbers and the stored status in agreement.
    status: round(margin) >= required ? 'pass' : 'short', ground: ground.survey.height, water: round(level.height), margin: round(margin), required, waterFrom: level.from,
    detail: `${place} ${text(ground.survey.height)} feet in the ${ground.survey.year} ${ground.survey.source} survey.`, computedAt, validThrough: level.validThrough,
  };
}

export type CatalogSpot = {id: string; waterType: string; fishing?: Point | null; availability?: {active?: boolean; nextReviewAt?: string; inactiveFrom?: string}; scheduledClosures?: {from: string; through: string}[]};

// True when a spot was closed on the date of the check and is reviewed again before anyone can use it.
function closedUntilReview(spot: CatalogSpot, date: string): boolean {
  if (spot.availability?.inactiveFrom && spot.availability.inactiveFrom <= date) return true;
  const closure = spot.scheduledClosures?.find(period => period.from <= date && date <= period.through);
  if (!closure || !spot.availability?.nextReviewAt) return false;
  const reopens = new Date(Date.parse(`${closure.through}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return spot.availability.nextReviewAt <= reopens;
}

// Compares stored dates only, so an unchanged file never starts failing as days pass.
export function catalogProblems(spots: CatalogSpot[], checks: WaterChecks): string[] {
  const problems: string[] = [];
  const byId = new Map(checks.spots.map(check => [check.id, check]));
  const left = new Map(checks.notConnected.map(entry => [entry.id, entry]));
  for (const spot of spots) {
    const check = byId.get(spot.id);
    if (check && left.has(spot.id)) problems.push(`${spot.id} is both checked and listed as not connected.`);
    if (left.has(spot.id) && spot.waterType === 'river') problems.push(`${spot.id} is on a river but is listed as not connected.`);
    if (check && check.reach === 'estimated' && /^(lake|pond)$/.test(spot.waterType) && !check.water.some(source => 'ownSurface' in source || 'riseAt' in source)) problems.push(`${spot.id} is a ${spot.waterType} whose check leaves out its own water surface.`);
    if (!spot.availability?.active || closedUntilReview(spot, checks.computedAt.slice(0, 10))) continue;
    if (!check) {
      const reason = left.get(spot.id);
      const reviewed = spot.availability.nextReviewAt;
      if (!reason) problems.push(`${spot.id} is available but has no water check and no reason for leaving it out.`);
      else if (reason.through && (!reviewed || reviewed > reason.through)) problems.push(`${spot.id} has review date ${reviewed ?? 'none'}, after its reason for leaving it out ends on ${reason.through}.`);
      continue;
    }
    if (check.result?.status !== 'pass') {
      problems.push(`${spot.id} is available but its water check is ${check.result?.status ?? 'missing'}.`);
      continue;
    }
    if (check.fishing?.lat !== spot.fishing?.lat || check.fishing?.lng !== spot.fishing?.lng) problems.push(`${spot.id} moved after its water check.`);
    const review = spot.availability.nextReviewAt;
    if (!review || !check.result.validThrough || review > check.result.validThrough) problems.push(`${spot.id} has review date ${review ?? 'none'}, after its water check runs out on ${check.result.validThrough}.`);
  }
  return problems;
}
