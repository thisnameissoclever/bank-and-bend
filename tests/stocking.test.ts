import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {Spot} from '../lib/model.ts';
import {validSeasonDate} from '../lib/seasonality.ts';

const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];

test('the November 2026 Turner and Walter Wirth delivery records retain their confirmed windows',()=>{
 for(const [id,start,end] of [
  ['or-turner-bank','2026-11-09','2026-11-13'],
  ['or-walter-bank','2026-11-23','2026-11-25'],
 ]){
  const events=spots.find(spot=>spot.id===id)?.stocking?.events;
  assert.ok(events?.some(event=>event.status==='confirmed'&&event.date===start&&event.through===end),id);
 }
});

function checkStillwaterReviews(candidates:Spot[]){
 const statuses=['confirmed-record','schedule-only','no-record','discontinued','private-managed','unavailable'];
 for(const spot of candidates.filter(s=>['lake','pond','reservoir'].includes(s.waterType))){
  if(spot.paidFishing?.privateWater === true){
   assert.ok(spot.paidFishing.summary && spot.paidFishing.sourceIds.length,spot.id+' needs paid fishing evidence');
   assert.equal(spot.stocking,undefined,spot.id+' private water must not have a stocking review');
   continue;
  }
  const review=spot.stocking;
  assert.ok(review,spot.id+' needs a stocking review');
  assert.ok(statuses.includes(review.status),spot.id);
  assert.ok(review.waterbody&&review.summary,spot.id);
  assert.ok(validSeasonDate(review.checkedAt)&&validSeasonDate(review.nextReviewAt),spot.id);
  assert.ok(review.nextReviewAt>review.checkedAt,spot.id);
  assert.ok(review.sourceIds.length>0,spot.id);
  const sourceIds=new Set(spot.sources.map(s=>s.id));
  for(const id of review.sourceIds)assert.ok(sourceIds.has(id),spot.id+' missing '+id);
  for(const event of review.events){
   assert.ok(['confirmed','scheduled'].includes(event.status),spot.id);
   assert.ok(validSeasonDate(event.date),spot.id+' invalid event date');
   if(event.through)assert.ok(validSeasonDate(event.through)&&event.through>=event.date,spot.id);
   if(event.status==='confirmed')assert.ok((event.through??event.date)<=review.checkedAt,spot.id+' future delivery');
   assert.ok(event.quantity===null||Number.isInteger(event.quantity)&&event.quantity>=0,spot.id);
   assert.ok(event.species&&event.sourceIds.length,spot.id);
   for(const id of event.sourceIds)assert.ok(sourceIds.has(id),spot.id+' missing event source '+id);
  }
 }
}

test('stillwater stocking reviews and private-water exclusions retain their evidence',()=>{
 checkStillwaterReviews(spots);
 const privateSpot=spots.find(s=>s.paidFishing?.privateWater && ['lake','pond','reservoir'].includes(s.waterType));
 assert.ok(privateSpot);
 assert.throws(()=>checkStillwaterReviews([{...privateSpot,paidFishing:{...privateSpot.paidFishing!,privateWater:false}}]),/needs a stocking review/);
});

test('distinct neighboring ponds retain separate stocking evidence',()=>{
 const byId=(id:string)=>spots.find(s=>s.id===id)!.stocking!;
 assert.notDeepEqual(byId('east-pond-klineline').events,byId('klineline-pond').events);
 assert.notDeepEqual(byId('east-salish-pond-north-bank').events,byId('west-salish-pond-northwest-platform').events);
});

test('Battle Ground keeps the jumbo allocation separate from pending and delivered counts',()=>{
 const events=spots.find(s=>s.id==='battle-ground-lake')!.stocking!.events;
 const pending=events.find(e=>e.date==='2026-11-01'&&e.through==='2026-12-31'&&e.status==='scheduled'&&e.size?.startsWith('jumbo'))!;
 assert.equal(pending.quantity,null);
 assert.match(pending.notes??'',/2,100 jumbo rainbow trout across November and December/);
 const delivery=events.find(e=>e.date==='2026-11-20'&&e.status==='confirmed'&&e.quantity===2000)!;
 assert.equal(delivery.species,'rainbow trout');
 assert.equal(delivery.fishPerPound,0.8);
 assert.ok(delivery.sourceIds.includes('wdfw-fish-plants-data-20261126'));
});
