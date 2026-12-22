// Compares every connected fishing position with the highest water expected there and
// writes the results to data/water-checks.json. Reads public gauges, forecasts, and lidar.
// It changes no spot and writes nothing to the database.
//
//   node --experimental-strip-types scripts/check-water-levels.ts [--dry-run] [--survey id,id|all]
//
// Ground is measured when a check has no surveys or its point has moved. --survey measures it again.
// A check measured somewhere other than its fishing point keeps the old point after a move, and the
// move stays a problem until someone measures the new place and updates `fishing` by hand.
// Exits 1 when an available spot fails, is unknown, is missing, or has a review date past its result.
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogProblems, evaluateCheck, LIMIT_VALID_DAYS, OBSERVATION_DAYS, type CatalogSpot, type Gauge, type GaugeReading, type Point, type SpotCheck, type Survey, type WaterChecks} from '../lib/water-check.ts';

const CHECKS_FILE = 'data/water-checks.json';
const DAY = 86_400_000;
const USGS_TURNS = 3;
// Most gauges report at least hourly. Foster Lake and Canby Ferry report about once a day, and a
// day's reading can be published hours late. Canby Ferry sometimes skips days.
const STALE_HOURS = 36;
const FEET_PER_METER = 3.280839895;
const MODELS = 'https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/';
const GROUND_SERVICES = [
  {source: 'USGS 3DEP', url: 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/', scale: FEET_PER_METER},
  {source: 'Oregon lidar', url: `${MODELS}DIGITAL_TERRAIN_MODEL_MOSAIC/ImageServer/`, scale: 1},
];
const DECK_SERVICES = [{source: 'Oregon lidar surface', url: `${MODELS}DIGITAL_SURFACE_MODEL_MOSAIC/ImageServer/`, scale: 1}];

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
export const pacificDate = (time: number | string) => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles'}).format(new Date(time));

async function getJson(url: string, body?: Record<string, string>): Promise<any> {
  let problem: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const response = await fetch(url, {signal: AbortSignal.timeout(45_000), ...(body ? {method: 'POST', body: new URLSearchParams({...body, f: 'json'})} : {})});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      // NOAA's tide service reports a failure with HTTP 200 and an error that has no code.
      if (data.error) throw new Error(String(data.error.message ?? data.error));
      return data;
    } catch (error) {
      problem = error;
      await pause(1000 * (attempt + 1));
    }
  }
  throw new Error(`${url.slice(0, 120)}: ${problem}`);
}

async function inTurns<T>(items: T[], workers: number, run: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({length: workers}, async () => { while (next < items.length) await run(items[next++]); }));
}

type Reading = {time: number; stage: number};
const highest = (values: Reading[]) => values.reduce<Reading | null>((high, value) => (!high || value.stage > high.stage ? value : high), null);

// USGS slows its older service, waterservices.usgs.gov, on purpose from November 16, 2026 and
// retires it on February 22, 2027. This service replaces it. Without a key it allows few
// requests an hour, so one request asks for every station that reports a parameter.
const USGS_READINGS = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items';

// The station id may name the USGS parameter, as in 14243550:63160. Gauge height is the default.
// A station with no values is asked for again after the others. A request that loses any page
// counts for none of its stations, because the lost page may hold the highest level.
async function usgsReadings(stations: string[], since: number, problems: string[]): Promise<Map<string, Reading[]>> {
  const found = new Map<string, Reading[]>();
  let waiting = stations;
  for (let turn = 0; waiting.length && turn < USGS_TURNS; turn++) {
    if (turn) await pause(5000 * turn);
    const last = turn === USGS_TURNS - 1;
    for (const [parameter, group] of Map.groupBy(waiting, station => station.split(':')[1] ?? '00065')) {
      const byId = new Map(group.map(station => [`USGS-${station.split(':')[0]}`, station]));
      const query = new URLSearchParams({f: 'json', monitoring_location_id: [...byId.keys()].join(','), parameter_code: parameter, time: `${new Date(since).toISOString()}/..`, limit: '10000', skipGeometry: 'true', properties: 'monitoring_location_id,time,value,unit_of_measure'});
      const readings = new Map<string, Reading[]>();
      try {
        for (let page: string | undefined = `${USGS_READINGS}?${query}`; page;) {
          const data = await getJson(page);
          for (const {properties: {monitoring_location_id: id, time, value, unit_of_measure: unit}} of data.features) {
            const station = byId.get(id);
            // USGS marks missing data with a value such as -999999.
            if (!station || value === null || value === '' || !(Number(value) > -900)) continue;
            if (unit !== 'ft') throw new Error(`${station} reports in ${unit}`);
            if (!readings.has(station)) readings.set(station, []);
            readings.get(station)!.push({time: Date.parse(time), stage: Number(value)});
          }
          page = data.links?.find((link: any) => link.rel === 'next')?.href;
        }
        for (const [station, values] of readings) found.set(station, values);
      } catch (error) {
        if (last) problems.push(`USGS: ${(error as Error).message}`);
      }
    }
    waiting = stations.filter(station => !found.has(station));
  }
  return found;
}

async function weatherService(station: string, since: number) {
  const data = await getJson(`https://api.water.noaa.gov/nwps/v1/gauges/${station}/stageflow`);
  const read = (block: any, from: number): Reading[] => (block?.primaryUnits && block.primaryUnits !== 'ft' ? [] : block?.data ?? [])
    .map((item: any) => ({time: Date.parse(item.validTime), stage: Number(item.primary)})).filter((item: Reading) => item.stage > -900 && item.time >= from);
  return {observed: read(data.observed, since), forecast: read(data.forecast, 0)};
}

const tideDate = (time: number) => pacificDate(time).replaceAll('-', '');
async function tideStation(station: string, since: number, now: number) {
  const ask = async (query: string) => getJson(`https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=research&time_zone=gmt&units=english&format=json&datum=MLLW&station=${station}&${query}`);
  const parse = (items: any[] | undefined): Reading[] => (items ?? []).filter(item => item.v !== '').map(item => ({time: Date.parse(`${item.t.replace(' ', 'T')}Z`), stage: Number(item.v)}));
  const range = (from: number, to: number) => `begin_date=${tideDate(from)}&end_date=${tideDate(to)}`;
  const [levels, past, ahead] = await Promise.all([ask(`product=water_level&${range(since, now + DAY)}`), ask(`product=predictions&${range(since, now + DAY)}`), ask(`product=predictions&interval=hilo&${range(now, now + OBSERVATION_DAYS * DAY)}`)]);
  const observed = parse(levels.data).filter(item => item.time >= since);
  const predicted = new Map(parse(past.predictions).map(item => [item.time, item.stage]));
  const tides = parse(ahead.predictions);
  if (!observed.length || !predicted.size || !tides.length) throw new Error('NOAA returned no water levels or no predictions');
  const surges = observed.filter(item => item.time > now - DAY && predicted.has(item.time)).map(item => item.stage - predicted.get(item.time)!);
  if (!surges.length) throw new Error('No water level from the last day matches a prediction');
  const surge = Math.max(0, ...surges);
  return {observed, forecast: tides.map(item => ({time: item.time, stage: item.stage + surge}))};
}

const round = (value: number) => Math.round(value * 100) / 100;

export async function readGauges(gauges: Record<string, Gauge>, now: number): Promise<string[]> {
  const since = now - OBSERVATION_DAYS * DAY;
  const problems: string[] = [];
  const stations = [...new Set(Object.values(gauges).flatMap(gauge => gauge.stations.usgs ?? []))];
  const usgs = await usgsReadings(stations, since, problems);
  // A gauge with any failed source has no reading, because the source that failed may hold the highest level.
  const failed = new Set<string>();
  const found = new Map<string, {observed: Reading | null; forecast: Reading | null; through: number | null}>();
  await inTurns(Object.entries(gauges), 6, async ([key, {stations: {usgs: usgsId, nwps, tides}, forecastOnly}]) => {
    const observed: Reading[] = [...(usgsId ? usgs.get(usgsId) ?? [] : [])];
    const forecast: Reading[] = [];
    const fail = (error: Error) => { failed.add(key); problems.push(`${key}: ${error.message}`); };
    if (usgsId && !observed.length) fail(new Error('USGS returned no values'));
    if (nwps) await weatherService(nwps, since).then(data => { observed.push(...data.observed); forecast.push(...data.forecast); }, fail);
    if (tides) await tideStation(tides, since, now).then(data => { observed.push(...data.observed); forecast.push(...data.forecast); }, fail);
    // Two services may copy one gauge at different speeds, so its newest reading from either one counts.
    const newest = observed.reduce((latest, item) => Math.max(latest, item.time), -Infinity);
    const hours = (now - newest) / 3_600_000;
    if (!failed.has(key) && (usgsId || nwps || tides) && !forecastOnly && !(hours <= STALE_HOURS)) fail(new Error(observed.length ? `the newest reading is ${Math.round(hours)} hours old` : 'no readings were returned'));
    found.set(key, {observed: highest(observed), forecast: highest(forecast), through: forecast.length ? Math.max(...forecast.map(item => item.time)) : null});
  });
  for (const [key, gauge] of Object.entries(gauges)) {
    const own = found.get(key)!;
    const other = gauge.forecastFrom ? found.get(gauge.forecastFrom) : undefined;
    let ahead = own.forecast?.stage ?? null;
    let through = own.through;
    if (ahead === null && own.observed && other?.forecast && other.observed) {
      ahead = own.observed.stage + Math.max(0, other.forecast.stage - other.observed.stage);
      through = other.through;
    }
    const hasStation = Object.keys(gauge.stations).length > 0;
    if (failed.has(key) || (gauge.forecastFrom && failed.has(gauge.forecastFrom)) || (hasStation && !own.observed && ahead === null) || (!hasStation && !gauge.limit)) { gauge.reading = null; problems.push(`${key}: no reading`); continue; }
    const top = Math.max(own.observed?.stage ?? -Infinity, ahead ?? -Infinity, gauge.limit?.stage ?? -Infinity);
    const limit = gauge.limit?.ceiling ? pacificDate(now + LIMIT_VALID_DAYS * DAY) : null;
    const ends = gauge.limit?.through && limit && gauge.limit.through < limit ? gauge.limit.through : limit;
    const reading: GaugeReading = {
      observedStage: own.observed && round(own.observed.stage),
      observedAt: own.observed && new Date(own.observed.time).toISOString(),
      forecastStage: ahead === null ? null : round(ahead),
      forecastThrough: through === null ? null : pacificDate(through),
      highestStage: round(top),
      height: gauge.toNavd88 === null ? null : round(top + gauge.toNavd88),
      validThrough: ends ?? pacificDate(through ?? own.observed?.time ?? now),
      fetchedAt: new Date(now).toISOString(),
    };
    gauge.reading = reading;
  }
  return problems;
}

// The point, eight positions 2 meters away, and a grid that finds the water within 30 meters.
const OFFSETS: [number, number][] = [[0, 0], ...Array.from({length: 8}, (_, turn): [number, number] => [2 * Math.cos(turn * Math.PI / 4), 2 * Math.sin(turn * Math.PI / 4)])];
for (const [step, inner, outer] of [[2.5, 0, 15.1], [7.5, 15.1, 30.1]]) for (let north = -30; north <= 30; north += step) for (let east = -30; east <= 30; east += step) {
  const distance = Math.hypot(north, east);
  if (distance > inner && distance <= outer) OFFSETS.push([north, east]);
}

export async function measureGround(point: Point, deck = false): Promise<Survey[]> {
  const degree = 1 / 111_320;
  const east = degree / Math.cos(point.lat * Math.PI / 180);
  const here = JSON.stringify({x: point.lng, y: point.lat, spatialReference: {wkid: 4326}});
  const all = JSON.stringify({points: OFFSETS.map(([n, e]) => [point.lng + e * east, point.lat + n * degree]), spatialReference: {wkid: 4326}});
  const surveys: Survey[] = [];
  await Promise.all((deck ? DECK_SERVICES : GROUND_SERVICES).map(async ({source, url, scale}) => {
    const listed = await getJson(`${url}identify`, {geometry: here, geometryType: 'esriGeometryPoint', returnGeometry: 'false', returnCatalogItems: 'true'});
    // Overviews and the coarse national grid are not single surveys. A survey without a height here has no data at the point.
    const items = (listed.catalogItems?.features ?? []).map((item: any) => item.attributes)
      .filter((item: any, index: number) => !/^(Ov_|n\d\dw\d\d\d)/.test(item.Name) && Number.isFinite(Number(listed.properties?.Values?.[index] ?? NaN)));
    await Promise.all(items.map(async (item: any) => {
      const sampled = await getJson(`${url}getSamples`, {geometry: all, geometryType: 'esriGeometryMultipoint', returnFirstValueOnly: 'true', mosaicRule: JSON.stringify({mosaicMethod: 'esriMosaicLockRaster', lockRasterIds: [item.OBJECTID]})});
      const heights = new Map<number, number>();
      for (const sample of sampled.samples ?? []) { const height = Number(sample.value) * scale; if (Number.isFinite(height) && height > -50) heights.set(sample.locationId, height); }
      if (!heights.has(0)) return;
      const ring = [...heights].filter(([index]) => index <= 8).map(([, height]) => height);
      const dated = String(item.EndDate || item.StartDate || '').slice(0, 4);
      const year = Number(/^(19|20)\d\d$/.test(dated) ? dated : item.Name.match(/20\d\d/)?.[0]) || null;
      surveys.push({source, name: item.Name, year, height: round(heights.get(0)!), ringSpread: round(Math.max(...ring) - Math.min(...ring)), lowestNearby: round(Math.min(...heights.values())), ...(/BATHY/i.test(item.Name) ? {seesRiverbed: true} : {})});
    }));
  }));
  return surveys.sort((a, b) => a.height - b.height || a.name.localeCompare(b.name));
}

export const measuredPoint = (check: SpotCheck): Point | null => (check.structure && 'point' in check.structure ? check.structure.point : undefined) ?? check.measuredAt ?? check.fishing;

async function measureCheck(check: SpotCheck): Promise<Survey[] | null> {
  const point = measuredPoint(check);
  if (!point) return null;
  const surveys = await measureGround(point, check.structure?.test === 'deck');
  if (!check.riverAt) return surveys;
  // A survey that misses the river there gives no water surface, so it is left out.
  const river = new Map((await measureGround(check.riverAt)).map(survey => [survey.name, survey.lowestNearby]));
  return surveys.filter(survey => river.has(survey.name)).map(survey => ({...survey, lowestNearby: river.get(survey.name)!}));
}

// A new fishing point is measured again only when the check measures the fishing point itself.
export function followFishingPoint(check: SpotCheck, current: Point | null): void {
  if (current?.lat === check.fishing?.lat && current?.lng === check.fishing?.lng) return;
  const measuredElsewhere = check.measuredAt || check.structure?.test === 'image' || (check.structure && 'point' in check.structure && check.structure.point);
  if (measuredElsewhere) return;
  check.fishing = current;
  check.surveys = [];
}

async function main() {
  const flags = process.argv.slice(2);
  const wanted = flags.includes('--survey') ? flags[flags.indexOf('--survey') + 1]?.split(',') ?? [] : [];
  const checks: WaterChecks = JSON.parse(readFileSync(CHECKS_FILE, 'utf8'));
  const spots: (CatalogSpot & {name: string})[] = JSON.parse(readFileSync('data/spots.json', 'utf8'));
  const spotById = new Map(spots.map(spot => [spot.id, spot]));
  const now = Date.now();
  const problems = await readGauges(checks.gauges, now);
  for (const check of checks.spots) {
    const fishing = spotById.get(check.id)?.fishing;
    followFishingPoint(check, fishing ? {lat: fishing.lat, lng: fishing.lng} : null);
  }
  await inTurns(checks.spots.filter(check => check.structure?.test !== 'image' && (!check.surveys.length || wanted.includes(check.id) || wanted.includes('all'))), 6, async check => {
    await measureCheck(check).then(surveys => { if (surveys) check.surveys = surveys; }, error => { problems.push(`${check.id}: ${error.message}`); });
  });
  checks.computedAt = new Date(now).toISOString();
  for (const check of checks.spots) check.result = evaluateCheck(check, checks);
  if (!flags.includes('--dry-run')) writeFileSync(CHECKS_FILE, `${JSON.stringify(checks, null, 2)}\n`);
  for (const status of ['short', 'unknown', 'pass'] as const) {
    const group = checks.spots.filter(check => check.result!.status === status);
    console.log(`\n${status}: ${group.length}`);
    for (const {id, result} of group) console.log(`  ${id}: ${result!.margin === null ? result!.detail : `${result!.margin} of ${result!.required} feet. ${result!.detail} Water ${result!.water} from ${result!.waterFrom}. Valid through ${result!.validThrough}.`}`);
  }
  console.log(`\nLeft out as not connected: ${checks.notConnected.length}`);
  const catalog = catalogProblems(spots, checks);
  for (const problem of [...problems, ...catalog]) console.log(`PROBLEM ${problem}`);
  if (problems.length || catalog.length) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) await main();
