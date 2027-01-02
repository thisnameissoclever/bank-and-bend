import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearedFilters, filterSpots, sortSpots, WEIGHTS, type Spot } from '../lib/model.ts';
import { publicSpot } from '../lib/public-research.ts';
import { exploreResults, initialExploreState, mapPreviewResults, retainedHighlight } from '../mobile/src/explore-model.ts';

const spots = (JSON.parse(readFileSync(new URL('../data/spots.json', import.meta.url), 'utf8')) as Spot[]).map(publicSpot);
const unknownDrive = () => null;
test('each launch starts on map and restores only permitted preferences', () => {
 const initial = initialExploreState();
 assert.equal(initial.view, 'map');
 assert.equal(initial.sort, 'overall');
 assert.equal(initial.filters.query, '');
 const saved = initialExploreState({view:'list', location:{lat:1,lng:2}, sort:'name', filters:{states:['OR'], query:'old search', location:{lat:1,lng:2}}});
 assert.equal(saved.view, 'map');
 assert.equal(saved.sort, 'name');
 assert.deepEqual(saved.filters.states, ['OR']);
 assert.equal(saved.filters.query, '');
 assert.equal('location' in saved, false);
 assert.equal('location' in saved.filters, false);
 assert.equal(initialExploreState({sort:'invalid'}).sort, 'overall');
});
test('real public spots follow shared filtering and sorting without a location', () => {
 const filters = {...clearedFilters(), states:['WA','OR'], species:['trout','salmon'], waterType:['lake','river'], minOverall:5, payment:'unpaid' as const};
 const expected = sortSpots(filterSpots(spots, filters, {}, WEIGHTS, unknownDrive), 'name', {}, WEIGHTS, unknownDrive);
 assert.deepEqual(exploreResults(spots, filters, 'name', WEIGHTS), expected);
 assert.ok(expected.length > 0);
 for (const spot of expected) {
  assert.ok(filters.states.includes(spot.state));
  assert.ok(spot.species.some(species => filters.species.includes(species)));
  assert.ok(filters.waterType.includes(spot.waterType));
  assert.equal(Boolean(spot.paidFishing), false);
 }
});
test('The full park and launch name finds both Daybreak banks on web and mobile', () => {
 const filters = {...clearedFilters(), query:'Daybreak Regional Park and Boat Launch'};
 const webResults = filterSpots(spots, filters, {}, WEIGHTS, unknownDrive);
 const mobileResults = exploreResults(spots, filters, 'name', WEIGHTS);
 for (const id of ['daybreak-regional-park-upper-bank', 'daybreak-lower-restored-trail']) {
  assert.ok(webResults.some(spot => spot.id === id), `Web results include ${id}`);
  assert.ok(mobileResults.some(spot => spot.id === id), `Mobile results include ${id}`);
 }
});
test('paid and score filters, weighted sorting, and supplied drive lookup match shared model', () => {
 const drive = (spot:Spot) => spot.state === 'WA' ? 20 : 100;
 const filters = {...clearedFilters(), payment:'paid' as const, minScores:{accessEase:5}, drive:60};
 const weights = {...WEIGHTS, accessEase:100};
 const expected = sortSpots(filterSpots(spots, filters, {}, weights, drive), 'overall', {}, weights, drive);
 assert.deepEqual(exploreResults(spots, filters, 'overall', weights, {}, drive), expected);
});

test('a notification preview adds its spot only to the map and only while open', () => {
 const filtered = [{id: 'match'}];
 const outside = {id: 'notification'};
 assert.deepEqual(mapPreviewResults(filtered, outside, true), [filtered[0], outside]);
 assert.deepEqual(filtered, [{id: 'match'}]);
 assert.equal(mapPreviewResults(filtered, outside, false), filtered);
 assert.equal(mapPreviewResults(filtered, filtered[0], true), filtered);
});

test('a filtered-out highlight is cleared unless details or the temporary preview still own it', () => {
 assert.equal(retainedHighlight('spot', ['other'], null, false), null);
 assert.equal(retainedHighlight('spot', ['spot'], null, false), 'spot');
 assert.equal(retainedHighlight('spot', ['other'], 'spot', false), 'spot');
 assert.equal(retainedHighlight('spot', ['other'], null, true), 'spot');
 assert.equal(retainedHighlight(null, ['spot'], null, false), null);
});
