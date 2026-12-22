import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogProblems, ESTIMATED_MARGIN_FEET, evaluateCheck, lowestGround, SAME_REACH_MARGIN_FEET, usableSurveys, type Gauge, type SpotCheck, type Survey, type WaterChecks} from '../lib/water-check.ts';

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

test('the catalog check compares stored dates and points', () => {
  const surveys = [survey(20, 2019)];
  const passing = check({surveys});
  const gauges = {river: gauge('River', 10)};
  const checks: WaterChecks = {computedAt, excludedSurveys: [], gauges, spots: [{...passing, result: evaluate(passing, gauges)}], notConnected: [{id: 'a-lake', reason: 'Test'}]};
  const spot = (extra = {}) => ({id: 'a-bank', waterType: 'river', fishing: {lat: 45, lng: -122}, availability: {active: true, nextReviewAt: '2026-12-29'}, ...extra});
  assert.deepEqual(catalogProblems([spot(), {id: 'a-lake', waterType: 'lake', availability: {active: true}}], checks), []);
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

test('no connected spot is available without a passing result or past its valid date', () => {
  assert.deepEqual(catalogProblems(JSON.parse(readFileSync('data/spots.json', 'utf8')), checks), []);
});
