import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clearedFilters,filterSpots,normalizeFilters,activeFilterCount} from '../lib/model.ts';
import {validSummary} from '../lib/catalog-validation.ts';
import {DEFAULT_STOCKING,stockingSummary} from '../lib/stocking-view.ts';
import {reviewBacklog} from '../scripts/check-review-backlog.ts';
import {preferencePatch} from '../lib/preferences.ts';
import type {Spot} from '../lib/model.ts';
import {readSharedView,shareLink} from '../lib/share-links.ts';
const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
test('paid and unpaid filters partition the same corpus without changing other filters',()=>{
 const all=clearedFilters();
 const paid=filterSpots(spots,{...all,payment:'paid'},{});
 const unpaid=filterSpots(spots,{...all,payment:'unpaid'},{});
 assert.ok(paid.length>=4);
 assert.equal(paid.length+unpaid.length,spots.length);
 assert.ok(paid.every(s=>s.paidFishing));assert.ok(unpaid.every(s=>!s.paidFishing));
 assert.ok(paid.some(s=>s.id==='rainbow-trout-farm-sandy'));
 assert.ok(paid.some(s=>s.id==='hornings-hideout-trout'));
 assert.ok(!filterSpots(spots,{...all,payment:'paid',availability:['active']},{}).some(s=>s.id==='hornings-hideout-trout'));
 assert.ok(filterSpots(spots,{...all,payment:'paid',states:['WA']},{}).every(s=>s.state==='WA'));
 assert.equal(activeFilterCount({...all,payment:'paid'}),activeFilterCount(all)+1);
});
test('paid preference survives server validation and legacy preferences default to all',()=>{
 const before={...clearedFilters(),payment:'paid' as const,drive:75,species:['trout'],minScores:{seclusion:6}};
 const saved=preferencePatch.parse({filters:before,sort:'name'});
 assert.deepEqual(normalizeFilters(saved.filters),before);
 const legacy:Partial<typeof before>={...before};
 delete legacy.payment;
 assert.equal(normalizeFilters(legacy).payment,'all');
 assert.equal(preferencePatch.parse({filters:legacy}).filters?.payment,'all');
 assert.equal(normalizeFilters({...legacy,payment:'bogus'}).payment,'all');
 assert.equal(preferencePatch.safeParse({filters:{...legacy,payment:'bogus'}}).success,false);
});
test('paid access fees have dated attached sources and private license exceptions are explicit',()=>{
 for(const s of spots.filter(s=>s.paidFishing)){
  const p=s.paidFishing!;assert.match(p.checkedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(p.summary.length>20);
  assert.ok(p.sourceIds.length>0);
  for(const id of p.sourceIds)assert.ok(s.sources.some(src=>src.id===id),s.id+' fee source');
 }
 assert.equal(spots.find(s=>s.id==='hornings-hideout-trout')?.paidFishing?.licenseRequired,false);
 assert.equal(spots.find(s=>s.id==='silver-lake-resort-docks')?.paidFishing?.licenseRequired,true);
});
test('unverified walking distance stays unknown and does not crash filtering',()=>{
 const candidate=spots.find(s=>s.id==='indian-springs-trout-farm')!;
 assert.equal(candidate.walk.minutes,null);
 assert.equal(filterSpots([candidate],{...clearedFilters(),walk:5},{}).length,1);
});
test('expanded drive limits filter road times and survive preference and shared-link validation',()=>{
 const spot=spots.find(s=>s.id==='rainbow-trout-farm-sandy')!;
 for(const minutes of [120,135,150]){
  const filters={...clearedFilters(),payment:'paid' as const,drive:minutes};
  assert.equal(filterSpots([spot],filters,{},undefined,()=>minutes).length,1);
  assert.equal(filterSpots([spot],filters,{},undefined,()=>minutes+1).length,0);
  assert.equal(preferencePatch.parse({filters}).filters?.drive,minutes);
  const shared=readSharedView(new URL(shareLink('https://bankandbend.com/',{filters})).hash);
  assert.equal(shared.filters?.drive,minutes);
  assert.equal(shared.filters?.payment,'paid');
 }
 assert.equal(preferencePatch.safeParse({filters:{...clearedFilters(),drive:151}}).success,false);
});

test('catalog validation accepts legacy paid records and rejects malformed or contradictory private-water flags',()=>{
 const publicPaid=spots.find(s=>s.id==='silver-lake-resort-docks')!;
 const legacy={...publicPaid.paidFishing!};
 delete legacy.privateWater;
 assert.equal(validSummary({...publicPaid,paidFishing:legacy}),true);
 assert.equal(validSummary({...publicPaid,paidFishing:{...legacy,privateWater:false}}),true);
 assert.equal(validSummary({...publicPaid,paidFishing:{...legacy,privateWater:'true'}}),false);
 assert.equal(validSummary({...publicPaid,paidFishing:{...legacy,privateWater:true}}),false);
 const withoutStocking={...publicPaid};
 delete withoutStocking.stocking;
 assert.equal(validSummary({...withoutStocking,paidFishing:{...legacy,privateWater:true}}),true);
});

test('private fishing waters remain searchable without entering stocking results or backlog',()=>{
 const privateSpots=spots.filter(s=>s.paidFishing?.privateWater);
 for(const id of ['indian-springs-trout-farm','ofc-hartland-lake','ofc-turner-lake','hornings-hideout-trout','zeek-creek'])assert.ok(privateSpots.some(s=>s.id===id),id);
 for(const spot of spots.filter(s=>s.id.startsWith('ofc-')&&['lake','pond','reservoir'].includes(s.waterType)))assert.equal(spot.paidFishing?.privateWater,true,spot.id);
 const filters=clearedFilters();
 for(const spot of privateSpots){
  assert.equal(spot.paidFishing?.privateWater,true,spot.id);
  assert.equal(spot.stocking,undefined,spot.id);
  assert.ok(filterSpots([spot],filters,{}).some(s=>s.id===spot.id));
  assert.ok(filterSpots([spot],{...filters,payment:'paid'},{}).some(s=>s.id===spot.id));
  assert.equal(filterSpots([spot],{...filters,payment:'unpaid'},{}).length,0);
  assert.equal(stockingSummary(spot.stocking,DEFAULT_STOCKING,'2026-02-01').qualifies,false);
 }
 const publicPaid=spots.find(s=>s.id==='silver-lake-resort-docks')!;
 assert.equal(publicPaid.paidFishing?.privateWater,undefined);
 assert.equal(stockingSummary(publicPaid.stocking,DEFAULT_STOCKING,'2026-02-01').qualifies,true);
 const candidates=[...privateSpots,publicPaid];
 const due=reviewBacklog({spots:candidates,records:{},proposals:[],today:publicPaid.stocking!.nextReviewAt,kinds:['stocking']}).due;
 assert.ok(due.some(item=>item.spotId===publicPaid.id));
 assert.ok(privateSpots.every(s=>!due.some(item=>item.spotId===s.id)));
});

test('public Turner Lake retains its independent stocking record',()=>{
 const publicTurner=spots.find(s=>s.id==='or-turner-bank')!;
 assert.ok(publicTurner.stocking?.events.some(event=>event.date==='2026-11-09'&&event.status==='confirmed'));
 assert.equal(stockingSummary(publicTurner.stocking,DEFAULT_STOCKING,'2026-12-01').qualifies,true);
 const due=reviewBacklog({spots:[publicTurner],records:{},proposals:[],today:publicTurner.stocking!.nextReviewAt,kinds:['stocking']}).due;
 assert.ok(due.some(item=>item.spotId===publicTurner.id));
});
