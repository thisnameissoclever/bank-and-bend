import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogProblems, ESTIMATED_MARGIN_FEET, evaluateCheck, lowestGround, SAME_REACH_MARGIN_FEET, usableSurveys, type Gauge, type SpotCheck, type Survey, type WaterChecks} from '../lib/water-check.ts';
import {followFishingPoint, readGauges} from '../scripts/check-water-levels.ts';

const computedAt = '2026-12-22T13:00:00.000Z';
const survey = (height: number, year: number, extra: Partial<Survey> = {}): Survey => ({source: 'USGS 3DEP', name: `survey-${year}`, year, height, ringSpread: 1.2, lowestNearby: height - 6, ...extra});
const gauge = (name: string, highestStage: number, toNavd88: number | null = 0, extra: Partial<Gauge> = {}): Gauge => ({
  name, stations: {usgs: '1'}, toNavd88, datumSource: 'Test', ...extra,
  reading: {observedStage: highestStage, observedAt: computedAt, forecastStage: highestStage, forecastThrough: '2026-12-29', highestStage, height: toNavd88 === null ? null : highestStage + toNavd88, validThrough: '2026-12-29', fetchedAt: computedAt},
});
const check = (extra: Partial<SpotCheck>): SpotCheck => ({id: 'a-bank', surface: 'ground', fishing: {lat: 45, lng: -122}, reach: 'same', reachNote: 'Test', water: [{gauge: 'river'}], surveys: [], ...extra});
const evaluate = (spot: SpotCheck, gauges: Record<string, Gauge>) => evaluateCheck(spot, {gauges, excludedSurveys: [], computedAt});

test('Independence fails on the lowest survey', () => {
  const gauges = {
    salem: gauge('Willamette at Salem', 16.44, 109.5, {low: {stage: 4.84, date: '2026-08-31', note: 'Test'}}),
    albany: gauge('Willamette at Albany', 14.87, 170.49, {low: {stage: 2.71, date: '2026-09-17', note: 'Test'}}),
  };
  const result = evaluate(check({reach: 'estimated', water: [{riseAt: ['salem', 'albany']}], surveys: [survey(146.6, 2009, {lowestNearby: 135.6}), survey(148.9, 2017, {lowestNearby: 136.4})]}), gauges);
  assert.equal(result.status, 'short');
  assert.equal(result.ground, 146.6);
  assert.equal(result.required, ESTIMATED_MARGIN_FEET);
});

test('High Rocks fails at the raw gauge figure', () => {
  const result = evaluate(check({surveys: [survey(30.2, 2010), survey(30.4, 2019)]}), {river: gauge('Clackamas near Oregon City', 30.56)});
  assert.equal(result.status, 'short');
  assert.equal(result.margin, -0.36);
});

test('Netul fails against the predicted tide', () => {
  const result = evaluate(check({reach: 'estimated', water: [{gauge: 'river', adjust: 0.5}], surveys: [survey(11.7, 2010)]}), {river: gauge('Columbia at Astoria', 11.91, 0.21)});
  assert.equal(result.status, 'short');
  assert.equal(result.water, 12.62);
});

test('a flat older survey at Stevenson is rejected as water', () => {
  const water = survey(78.7, 2010, {ringSpread: 0, lowestNearby: 78.7});
  const ground = survey(82.2, 2019, {ringSpread: 2.6, lowestNearby: 77.6});
  assert.deepEqual(lowestGround([water, ground]), {survey: ground});
  assert.match((lowestGround([water]) as {problem: string}).problem, /shows water/);
  // Ground that a newer survey shows as water is gone.
  assert.ok('problem' in lowestGround([{...ground, year: 2010}, {...water, year: 2019}]));
});

test('old, undated, excluded, and pre-rebuild surveys are left out', () => {
  const surveys = [survey(10, 2005), survey(11, 2010), {...survey(12, 2015), year: null}, survey(13, 2017), survey(14, 2019)];
  assert.deepEqual(usableSurveys(surveys, 2026, [{name: 'survey-2017'}], 2010).map(item => item.height), [14]);
});

test('missing data gives unknown and never a pass', () => {
  const river = gauge('River', 5);
  const surveys = [survey(100, 2019)];
  const statuses = [
    evaluate(check({surveys: []}), {river}),
    evaluate(check({surveys}), {river: {...river, reading: null}}),
    evaluate(check({surveys}), {}),
    evaluate(check({surveys}), {river: gauge('River', 5, null)}),
    evaluate(check({surveys, water: []}), {river}),
    evaluate(check({surveys, water: [{riseAt: ['river']}]}), {river}),
    evaluate(check({surveys, surface: 'floating'}), {river}),
  ].map(result => result.status);
  assert.deepEqual(statuses, Array(7).fill('unknown'));
});

test('the higher of two gauges and the required margin decide the result', () => {
  const gauges = {river: gauge('Upper', 10), low: gauge('Lower', 8)};
  const both = {water: [{gauge: 'low'}, {gauge: 'river'}]};
  assert.equal(evaluate(check({...both, surveys: [survey(10 + SAME_REACH_MARGIN_FEET, 2019)]}), gauges).status, 'pass');
  assert.equal(evaluate(check({...both, surveys: [survey(9.9 + SAME_REACH_MARGIN_FEET, 2019)]}), gauges).status, 'short');
  assert.equal(evaluate(check({...both, reach: 'estimated', surveys: [survey(10 + SAME_REACH_MARGIN_FEET, 2019)]}), gauges).status, 'short');
});

test('a pond above its river uses its own surface', () => {
  const pond = {reach: 'estimated' as const, surveys: [survey(16.4, 2009, {lowestNearby: 14}), survey(16.6, 2010, {lowestNearby: 14.2})]};
  const river = gauge('Columbia at Kalama', 13);
  assert.equal(evaluate(check({...pond, water: [{gauge: 'river'}, {ownSurface: true}]}), {river}).water, 14.2);
  assert.equal(evaluate(check({...pond, water: [{gauge: 'river'}, {ownSurface: true}]}), {river: gauge('Columbia at Kalama', 15)}).water, 15);
  // A survey has no forecast, so it cannot date a result alone.
  assert.equal(evaluate(check({...pond, water: [{ownSurface: true}]}), {river}).status, 'unknown');
});

const now = Date.parse('2026-12-22T13:00:00Z');
type Reply = {status?: number; body: unknown};
type Replies = [string, Reply | Reply[]][];
// Answers each request by the first matching piece of its address, and runs the pauses between attempts at once.
// A list of replies is used in order, and its last reply repeats.
const answer = (t: {mock: typeof import('node:test').mock}, replies: Replies) => {
  const asked: string[] = [];
  t.mock.method(globalThis, 'setTimeout', ((run: () => void) => setImmediate(run)) as never);
  t.mock.method(globalThis, 'fetch', (async (url: string) => {
    asked.push(url);
    const match = replies.find(([piece]) => url.includes(piece))?.[1] ?? {status: 404, body: {}};
    const reply = Array.isArray(match) ? (match.length > 1 ? match.shift()! : match[0]) : match;
    return new Response(JSON.stringify(reply.body), {status: reply.status ?? 200});
  }) as never);
  return asked;
};
const usgsValue = (site: string, value: string | null, unit = 'ft', time = '2026-12-22T12:00:00+00:00') => ({properties: {monitoring_location_id: `USGS-${site}`, time, value, unit_of_measure: unit}});
const usgsPage = (features: unknown[], next?: string): Reply => ({body: {features, links: next ? [{rel: 'next', href: next}] : []}});
const twoStations = (): Record<string, Gauge> => ({
  creek: {name: 'Creek', stations: {usgs: '11'}, toNavd88: 100, datumSource: 'Test'},
  river: {name: 'River', stations: {usgs: '22'}, toNavd88: 0, datumSource: 'Test'},
});
const bay = (): Record<string, Gauge> => ({bay: {name: 'Bay', stations: {tides: '1'}, toNavd88: -0.5, datumSource: 'Test'}});
const levels: [string, Reply] = ['product=water_level', {body: {data: [{t: '2026-12-22 12:00', v: '6.0'}, {t: '2026-12-22 12:06', v: ''}]}}];
const ahead: [string, Reply] = ['interval=hilo', {body: {predictions: [{t: '2026-12-24 20:00', v: '9.0'}, {t: '2026-12-29 02:00', v: '1.0'}]}}];
const past: [string, Reply] = ['product=predictions', {body: {predictions: [{t: '2026-12-22 12:00', v: '4.8'}]}}];

test('a tide station adds the surge of the last day to the predicted tide', async t => {
  answer(t, [levels, ahead, past]);
  const gauges = bay();
  assert.deepEqual(await readGauges(gauges, now), []);
  assert.equal(gauges.bay.reading?.highestStage, 10.2);
  assert.equal(gauges.bay.reading?.height, 9.7);
  assert.equal(gauges.bay.reading?.validThrough, '2026-12-28');
});

test('a tide station with any missing or unmatched list has no reading', async t => {
  const failure: Reply = {body: {error: {message: 'No Predictions data was found.'}}};
  const cases: [string, Reply][][] = [
    [levels, ahead, [past[0], failure]],
    [levels, [ahead[0], failure], past],
    [[levels[0], failure], ahead, past],
    [levels, ahead, [past[0], {body: {predictions: []}}]],
    [levels, ahead, [past[0], {body: {predictions: [{t: '2026-12-22 11:00', v: '4.8'}]}}]],
  ];
  for (const replies of cases) {
    answer(t, replies);
    const gauges = bay();
    assert.ok((await readGauges(gauges, now)).length);
    assert.equal(gauges.bay.reading, null);
    t.mock.restoreAll();
  }
});

test('a station that fails first and then succeeds has a reading', async t => {
  // The service fails, then answers without station 11, then answers for it alone.
  const asked = answer(t, [['api.waterdata.usgs.gov', [{status: 503, body: {}}, usgsPage([usgsValue('22', '7'), usgsValue('11', null)]), usgsPage([usgsValue('11', '3')])]]]);
  const gauges = twoStations();
  assert.deepEqual(await readGauges(gauges, now), []);
  assert.equal(gauges.creek.reading?.height, 103);
  assert.equal(gauges.river.reading?.highestStage, 7);
  assert.deepEqual(asked.map(url => new URL(url).searchParams.get('monitoring_location_id')), ['USGS-11,USGS-22', 'USGS-11,USGS-22', 'USGS-11']);
});

test('every page of a USGS answer counts, and a lost page leaves its stations without a reading', async t => {
  const first = usgsPage([usgsValue('11', '3'), usgsValue('22', '7')], 'https://api.waterdata.usgs.gov/more');
  answer(t, [['/more', usgsPage([usgsValue('11', '5')])], ['api.waterdata.usgs.gov', first]]);
  const read = twoStations();
  assert.deepEqual(await readGauges(read, now), []);
  assert.equal(read.creek.reading?.highestStage, 5);
  for (const reply of [{status: 500, body: {}}, usgsPage([usgsValue('11', '1.5', 'm')])]) {
    t.mock.restoreAll();
    answer(t, [['/more', reply], ['api.waterdata.usgs.gov', first]]);
    const lost = twoStations();
    assert.ok((await readGauges(lost, now)).length);
    assert.equal(lost.creek.reading, null);
    assert.equal(lost.river.reading, null);
  }
});

test('a USGS request names the time window, the parameter, and the row limit', async t => {
  const asked = answer(t, [['parameter_code=63160', usgsPage([usgsValue('33', '12')])], ['api.waterdata.usgs.gov', usgsPage([usgsValue('11', '3'), usgsValue('22', '7')])]]);
  const gauges = {...twoStations(), road: {name: 'Road', stations: {usgs: '33:63160'}, toNavd88: 0, datumSource: 'Test'} as Gauge};
  assert.deepEqual(await readGauges(gauges, now), []);
  assert.equal(gauges.road.reading?.highestStage, 12);
  const names = ['monitoring_location_id', 'parameter_code', 'time', 'limit'];
  assert.deepEqual(asked.map(url => names.map(name => new URL(url).searchParams.get(name))), [
    ['USGS-11,USGS-22', '00065', '2026-12-15T13:00:00.000Z/..', '10000'],
    ['USGS-33', '63160', '2026-12-15T13:00:00.000Z/..', '10000'],
  ]);
});

test('a USGS missing-data value is not a reading', async t => {
  answer(t, [['api.waterdata.usgs.gov', usgsPage([usgsValue('11', '-999999'), usgsValue('22', '-0.4')])]]);
  const gauges = twoStations();
  assert.match((await readGauges(gauges, now)).join(), /creek: USGS returned no values/);
  assert.equal(gauges.creek.reading, null);
  assert.equal(gauges.river.reading?.highestStage, -0.4);
});

test('a gauge that stopped reporting has no reading', async t => {
  const old = '2026-12-20T12:00:00Z';
  const flow = (time?: string, primary = 7): Reply => ({body: {observed: {primaryUnits: 'ft', data: time ? [{validTime: time, primary}] : []}, forecast: {primaryUnits: 'ft', data: [{validTime: '2026-12-26T12:00:00Z', primary: 9}]}}});
  const usgs = (time: string): [string, Reply] => ['api.waterdata.usgs.gov', usgsPage([usgsValue('22', '7', 'ft', time)])];
  const river = (stations: Gauge['stations'], extra: Partial<Gauge> = {}): Record<string, Gauge> => ({river: {name: 'River', stations, toNavd88: 0, datumSource: 'Test', ...extra}});
  const stale: [Record<string, Gauge>, [string, Reply][], RegExp][] = [
    [river({usgs: '22'}), [usgs(old)], /river: the newest reading is 49 hours old/],
    [river({nwps: 'RIVR'}), [['RIVR', flow(old)]], /river: the newest reading is 49 hours old/],
    [river({nwps: 'RIVR'}), [['RIVR', flow()]], /river: no readings were returned/],
    [river({usgs: '22', nwps: 'RIVR'}), [usgs(old), ['RIVR', flow(old)]], /river: the newest reading is 49 hours old/],
    [river({tides: '1'}), [['product=water_level', {body: {data: [{t: '2026-12-20 12:00', v: '6.0'}]}}], ahead, ['product=predictions', {body: {predictions: [{t: '2026-12-20 12:00', v: '4.8'}]}}]], /river: No water level from the last day/],
  ];
  for (const [gauges, replies, problem] of stale) {
    answer(t, replies);
    assert.match((await readGauges(gauges, now)).join('; '), problem);
    assert.equal(gauges.river.reading, null);
    t.mock.restoreAll();
  }
  // A daily gauge, a slow copy of a current gauge, and a place with only a forecast all count.
  // The slow copy's higher level still sets the water.
  const current: [Record<string, Gauge>, [string, Reply][], number][] = [
    [river({nwps: 'RIVR'}), [['RIVR', flow('2026-12-21T05:00:00Z')]], 9],
    [river({usgs: '22', nwps: 'RIVR'}), [usgs('2026-12-22T12:00:00Z'), ['RIVR', flow(old, 9.5)]], 9.5],
    [river({nwps: 'RIVR'}, {forecastOnly: true}), [['RIVR', flow()]], 9],
  ];
  for (const [gauges, replies, highest] of current) {
    answer(t, replies);
    assert.deepEqual(await readGauges(gauges, now), []);
    assert.equal(gauges.river.reading?.highestStage, highest);
    t.mock.restoreAll();
  }
});

test('a station USGS never returns has no reading, and the others keep theirs', async t => {
  answer(t, [['api.waterdata.usgs.gov', usgsPage([usgsValue('22', '7')])]]);
  const gauges = twoStations();
  assert.match((await readGauges(gauges, now)).join(), /creek: USGS returned no values/);
  assert.equal(gauges.creek.reading, null);
  assert.equal(gauges.river.reading?.highestStage, 7);
});

test('a gauge without a forecast borrows the rise forecast at another gauge', async t => {
  const gauges = (): Record<string, Gauge> => ({
    creek: {name: 'Creek', stations: {usgs: '11'}, toNavd88: 100, datumSource: 'Test', forecastFrom: 'river'},
    river: {name: 'River', stations: {usgs: '22', nwps: 'RIVR'}, toNavd88: 0, datumSource: 'Test'},
  });
  const flow = {observed: {primaryUnits: 'ft', data: [{validTime: '2026-12-22T11:00:00Z', primary: 7}]}, forecast: {primaryUnits: 'ft', data: [{validTime: '2026-12-26T12:00:00Z', primary: 9.5}]}};
  const readings: [string, Reply] = ['api.waterdata.usgs.gov', usgsPage([usgsValue('11', '3'), usgsValue('22', '7')])];
  answer(t, [readings, ['RIVR', {body: flow}]]);
  const read = gauges();
  assert.deepEqual(await readGauges(read, now), []);
  assert.equal(read.creek.reading?.highestStage, 5.5);
  assert.equal(read.creek.reading?.height, 105.5);
  assert.equal(read.creek.reading?.validThrough, '2026-12-26');
  // Without the other gauge's forecast, the creek's own high water is unknown.
  t.mock.restoreAll();
  answer(t, [readings, ['RIVR', {status: 500, body: {}}]]);
  const failed = gauges();
  assert.ok((await readGauges(failed, now)).length);
  assert.equal(failed.creek.reading, null);
});

test('a moved point is measured again only when the check measures the fishing point', () => {
  const surveys = [survey(20, 2019)];
  const moved = {lat: 45.001, lng: -122};
  const place = {lat: 45.0002, lng: -122};
  const after = (extra: Partial<SpotCheck>) => { const item = check({surveys, ...extra}); followFishingPoint(item, moved); return item; };
  for (const item of [after({}), after({surface: 'fixed', structure: {kind: 'fixed', test: 'deck', note: 'Test'}})]) {
    assert.deepEqual(item.fishing, moved);
    assert.deepEqual(item.surveys, []);
  }
  const kept = [
    after({measuredAt: place}),
    after({surface: 'floating', structure: {kind: 'floating', test: 'shoreEnd', point: place, note: 'Test'}}),
    after({surface: 'fixed', structure: {kind: 'fixed', test: 'image', date: '2025-06', heightAtImage: 12, url: 'https://example.com', note: 'Test'}}),
  ];
  const gauges = {river: gauge('River', 10)};
  for (const item of kept) {
    assert.deepEqual(item.fishing, {lat: 45, lng: -122});
    assert.deepEqual(item.surveys, surveys);
    const spot = {id: 'a-bank', waterType: 'river', fishing: moved, availability: {active: true, nextReviewAt: '2026-12-29'}};
    assert.match(catalogProblems([spot], {computedAt, excludedSurveys: [], gauges, spots: [{...item, result: evaluate(item, gauges)}], notConnected: []})[0], /moved/);
  }
});

test('the catalog check compares stored dates and points', () => {
  const surveys = [survey(20, 2019)];
  const passing = check({surveys});
  const gauges = {river: gauge('River', 10)};
  const checks: WaterChecks = {computedAt, excludedSurveys: [], gauges, spots: [{...passing, result: evaluate(passing, gauges)}], notConnected: [{id: 'a-lake', reason: 'Test'}]};
  const spot = (extra = {}) => ({id: 'a-bank', waterType: 'river', fishing: {lat: 45, lng: -122}, availability: {active: true, nextReviewAt: '2026-12-29'}, ...extra});
  assert.deepEqual(catalogProblems([spot(), {id: 'a-lake', waterType: 'lake', availability: {active: true}}], checks), []);
  const pond = {id: 'a-lake', waterType: 'pond', availability: {active: true, nextReviewAt: '2026-12-30'}};
  const until = (through: string) => ({...checks, notConnected: [{id: 'a-lake', reason: 'Test', through}]});
  assert.deepEqual(catalogProblems([pond], until('2026-12-30')), []);
  assert.match(catalogProblems([pond], until('2026-12-29'))[0], /leaving it out ends/);
  assert.match(catalogProblems([spot({waterType: 'pond'})], {...checks, spots: [{...checks.spots[0], reach: 'estimated'}]})[0], /its own water surface/);
  assert.match(catalogProblems([spot({availability: {active: true, nextReviewAt: '2026-12-30'}})], checks)[0], /runs out/);
  assert.match(catalogProblems([spot({fishing: {lat: 45.1, lng: -122}})], checks)[0], /moved/);
  assert.match(catalogProblems([spot({id: 'b-bank'})], checks)[0], /no water check/);
  assert.deepEqual(catalogProblems([spot({id: 'b-bank', availability: {active: false}})], checks), []);
  // A spot closed on the check date needs a result only once it can reopen without a review.
  const closed = (nextReviewAt: string) => spot({id: 'b-bank', availability: {active: true, nextReviewAt}, scheduledClosures: [{from: '2026-12-20', through: '2027-01-01'}]});
  assert.deepEqual(catalogProblems([closed('2027-01-02')], checks), []);
  assert.equal(catalogProblems([closed('2027-01-03')], checks).length, 1);
  const short = {...checks, spots: [{...passing, result: {...evaluate(passing, gauges), status: 'short' as const}}]};
  assert.match(catalogProblems([spot()], short)[0], /is short/);
});

const checks: WaterChecks = JSON.parse(readFileSync('data/water-checks.json', 'utf8'));

test('The Cove is checked as connected water', () => {
  const cove = checks.spots.find(item => item.id === 'or-cove-bank');
  assert.ok(cove);
  assert.equal(cove.result?.status, 'short');
});

test('every stored result matches its stored inputs', () => {
  for (const item of checks.spots) assert.deepEqual(item.result, evaluateCheck(item, checks), item.id);
});

test('each stored gauge has a reporting station or an operating limit', () => {
  for (const [key, gauge] of Object.entries(checks.gauges)) {
    assert.ok(gauge.stations.usgs || gauge.stations.nwps || gauge.stations.tides || gauge.limit, key);
  }
});

test('no connected spot is available without a passing result or past its valid date', () => {
  assert.deepEqual(catalogProblems(JSON.parse(readFileSync('data/spots.json', 'utf8')), checks), []);
});

test('spots off for high water give no advice about where to stand', () => {
  const advice = /\bdry (?:\S+ )?(?:bank|ground|lawn|sand|gravel|grass|shore|margin|footing|bench)\b|\bstay on the (?:upper |near )?(?:bank|beach|lawn|strip)|\b(?:fish|cast) from the\b|\bstand (?:on|at) the\b|\bstep down (?:to|onto) the\b/i;
  const off = new Set(checks.spots.filter(item => item.result?.status !== 'pass').map(item => item.id));
  const spots: {id: string; walk?: {description?: string}; accessNotes?: string; fishing?: {label?: string; notes?: string} | null; parking?: {notes?: string} | null; scoreReasons?: {accessEase?: string}}[] = JSON.parse(readFileSync('data/spots.json', 'utf8'));
  for (const spot of spots.filter(item => off.has(item.id))) {
    for (const text of [spot.walk?.description, spot.accessNotes, spot.fishing?.label, spot.fishing?.notes, spot.parking?.notes, spot.scoreReasons?.accessEase]) assert.doesNotMatch(text ?? '', advice, spot.id);
  }
});
