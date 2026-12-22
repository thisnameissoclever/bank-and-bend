import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stockingEventLabel,stockingEventText,sortedStockingEvents,splitStockingEvents,stockingDateLabel,stockingRowText,specificStockingNote,GENERIC_STOCKING_SENTENCES} from '../lib/stocking.ts';
import type {StockingEvent} from '../lib/stocking.ts';
import type {Spot} from '../lib/model.ts';
import {validSeasonDate} from '../lib/seasonality.ts';

const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
const plan:StockingEvent={date:'2026-10-19',through:'2026-10-23',status:'scheduled',species:'rainbow trout',quantity:1000,size:'Trophy',sourceIds:['schedule']};

test('the November 2026 Turner and Walter Wirth delivery records retain their confirmed windows',()=>{
 for(const [id,start,end] of [
  ['or-turner-bank','2026-11-09','2026-11-13'],
  ['or-walter-bank','2026-11-23','2026-11-25'],
 ]){
  const events=spots.find(spot=>spot.id===id)?.stocking?.events;
  assert.ok(events?.some(event=>event.status==='confirmed'&&event.date===start&&event.through===end),id);
 }
});

test('past scheduled dates never become confirmed deliveries',()=>{
 assert.equal(stockingEventLabel(plan),'Scheduled');
 assert.equal(stockingEventLabel({...plan,status:'confirmed'}),'Confirmed delivery');
 assert.equal(stockingEventText(plan),'1,000 rainbow trout · Trophy');
 const unknown=stockingEventText({...plan,quantity:null,size:null});
 assert.ok(unknown.includes('Quantity not reported'));
 assert.ok(!unknown.includes('0 rainbow'));
});

test('event order retains status and the original array',()=>{
 const future={...plan,date:'2026-11-02',through:'2026-11-06'};
 const recent={...plan,date:'2026-10-27',through:undefined,status:'confirmed' as const};
 const original=[plan,recent,future];
 assert.deepEqual(sortedStockingEvents(original,'2026-11-01'),[future,recent,plan]);
 assert.deepEqual(original,[plan,recent,future]);
});

test('every stillwater has a dated stocking review with traceable events',()=>{
 const statuses=['confirmed-record','schedule-only','no-record','discontinued','private-managed','unavailable'];
 for(const spot of spots.filter(s=>['lake','pond','reservoir'].includes(s.waterType))){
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

test('upcoming and last-60-day events stay visible and older ones move to the past list',()=>{
 const on=(date:string,extra:Partial<StockingEvent>={}):StockingEvent=>({...plan,date,through:undefined,...extra});
 const today='2026-12-22';
 const upcoming=on('2027-03-08',{through:'2027-03-12'}),edge=on('2026-10-23',{status:'confirmed'}),ranged=on('2026-10-01',{through:'2026-10-23'}),old=on('2026-10-22');
 assert.deepEqual(splitStockingEvents([upcoming,edge,ranged,old],today),{shown:[upcoming,edge,ranged],past:[old]});
 const month=on('2026-10-01',{datePrecision:'month',status:'confirmed'}),oldMonth=on('2026-09-01',{datePrecision:'month',status:'confirmed'});
 assert.deepEqual(splitStockingEvents([month,oldMonth],today),{shown:[month],past:[oldMonth]});
 const older=on('2026-04-13');
 assert.deepEqual(splitStockingEvents([old,older],today),{shown:[old],past:[older]});
 assert.deepEqual(splitStockingEvents([older,old],today),{shown:[old],past:[older]});
 assert.deepEqual(splitStockingEvents([],today),{shown:[],past:[]});
});

test('stocking row dates read as words',()=>{
 const label=(date:string,through?:string,datePrecision?:'month')=>stockingDateLabel({...plan,date,through,datePrecision});
 assert.equal(label('2027-03-08','2027-03-12'),'March 8 to 12, 2027');
 assert.equal(label('2027-03-29','2027-04-02'),'March 29 to April 2, 2027');
 assert.equal(label('2026-12-28','2027-01-02'),'December 28, 2026 to January 2, 2027');
 assert.equal(label('2026-11-23'),'November 23, 2026');
 assert.equal(label('2026-11-23','2026-11-23'),'November 23, 2026');
 assert.equal(label('2026-05-01','2026-05-31','month'),'May 2026');
});

test('a size that only repeats the count is merged into one phrase',()=>{
 const row=(quantity:number|null,size:string|null)=>stockingRowText({...plan,quantity,size});
 assert.equal(row(500,'500 legal-size'),'500 legal-size rainbow trout');
 assert.equal(row(1000,'1,000 trophy'),'1,000 trophy rainbow trout');
 assert.equal(row(2244,'2,000 legal-size, 244 trophy'),'2,244 rainbow trout · 2,000 legal-size, 244 trophy');
 assert.equal(row(500,'400 legal-size'),'500 rainbow trout · 400 legal-size');
 assert.equal(row(1000,'Trophy'),'1,000 rainbow trout · Trophy');
 assert.equal(row(null,null),'Rainbow trout · Quantity not reported');
});

test('generic sentences are removed from stocking notes and the rest is unchanged',()=>{
 const text='Alpha has 0.4 lb fish. Zebra boilerplate. Omega stays.';
 GENERIC_STOCKING_SENTENCES.push(/^Zebra boilerplate\.$/);
 try{
  assert.equal(specificStockingNote(text),'Alpha has 0.4 lb fish. Omega stays.');
  assert.equal(specificStockingNote('Zebra boilerplate.'),'');
  assert.equal(specificStockingNote('Omega stays.'),'Omega stays.');
  assert.equal(specificStockingNote(''),'');
 }finally{GENERIC_STOCKING_SENTENCES.pop()}
});
test('stocking notes drop the sentences every record shares and keep the specific ones',()=>{
 assert.equal(specificStockingNote('ODFW publishes planned weeks, and plants can move or be canceled. These plants apply to the west pond only. Completed release records give no count of fish remaining.'),'These plants apply to the west pond only.');
 assert.equal(specificStockingNote('ODFW water-specific schedule. ODFW office: Clackamas. Dates and amounts may change. The combined quantity for this week is unknown.'),'The combined quantity for this week is unknown.');
 assert.equal(specificStockingNote('Nothing shows whether any of them reached this bank.'),'Nothing shows whether any of them reached this bank.');
});
