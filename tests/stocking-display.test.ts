import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {StockingEvent,StockingReview} from '../lib/stocking.ts';
import type {Source,Spot} from '../lib/model.ts';
import {DEFAULT_STOCKING,stockingSize,stockingSummary} from '../lib/stocking-view.ts';
import {ASSUMED_MARKER,NONE_CONFIRMED_TEXT,NONE_ANNOUNCED_TEXT,NO_SCHEDULE_TEXT,eventEnd,stockingDisplay,stockingAgeText,stockingAgeRangeText,stockingDateText,stockingSizeWords,stockingSourceLinks,stockingWaterContext,stockingPlanCancelled,stockingIsPlanSource,stockingOfficeLabel,PRIVATE_HEADING,YOUNG_LINE_YEARS,stockingWrapText,stockingAssumedPlans,stockingMonthAgeText,type StockingDisplay,type StockingDisplayRow} from '../lib/stocking-display.ts';

const spots=(JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[]).filter(spot=>spot.stocking);
const TODAYS=['2026-12-21','2026-06-15','2027-03-10'];
const event=(patch:Partial<StockingEvent>={}):StockingEvent=>({date:'2026-10-27',status:'confirmed',species:'rainbow trout',quantity:1000,size:'Legals',sourceIds:['agency'],...patch});
const review=(events:StockingEvent[],status:StockingReview['status']='confirmed-record'):StockingReview=>({waterbody:'Test lake',status,summary:'Test',checkedAt:'2026-12-12',nextReviewAt:'2026-12-19',sourceIds:['agency'],events});
const head=(d:StockingDisplay)=>{assert.ok(d.lastCatchable&&d.lastCatchable!=='none-confirmed');return d.lastCatchable as Exclude<StockingDisplay['lastCatchable'],'none-confirmed'|null>;};
const plannedOf=(d:StockingDisplay)=>{assert.ok(d.planned&&typeof d.planned==='object');return d.planned as Exclude<StockingDisplay['planned'],string|null>;};
const contextOf=(spot:Spot)=>stockingWaterContext(spots,spot);
const smolt=(patch:Partial<StockingEvent>={})=>event({species:'steelhead',quantity:25500,size:null,fishPerPound:6,lifeStage:'Smolt',...patch});
const fry=(patch:Partial<StockingEvent>={})=>event({species:'kokanee',quantity:100000,size:null,fishPerPound:300,lifeStage:'Fry',...patch});

function undefinedPaths(value:unknown,path='display'):string[]{
 if(value===undefined)return [path];
 if(value&&typeof value==='object')return Object.entries(value).flatMap(([key,child])=>undefinedPaths(child,path+'.'+key));
 return [];
}
const dayPattern=/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/;

function checkRows(rows:StockingDisplayRow[],where:string){
 assert.ok(rows.length>0,where+': no rows');
 for(const row of rows){
  assert.ok(row.label.trim(),where+': empty label');
  assert.ok(row.detail.trim(),where+': empty detail');
  assert.equal(/^\d/.test(row.label),row.count!==null,where+': count shown does not match the stored count: '+row.label);
  assert.doesNotMatch(row.detail,/about 0\.0[0-4] lb/,where+': weight under 0.05 lb: '+row.detail);
  assert.doesNotMatch(row.detail,/\bnull\b|undefined|NaN|weekly table|not specified|schedule row|;|\bone of\b|\bor\b/,where+': '+row.detail);
  assert.doesNotMatch(row.detail,/\b\d{4,}\b/,where+': number without a thousands separator: '+row.detail);
  assert.equal(row.detail,row.detail.toLowerCase(),where+': size words not lowercase: '+row.detail);
 }
}
function checkPrecision(window:{dateText:string;start:string;end:string},events:StockingEvent[],where:string){
 const stored=events.filter(e=>e.date===window.start&&eventEnd(e)===window.end);
 assert.ok(stored.length>0,where+': window has no stored event');
 if(stored.some(e=>e.datePrecision==='month'))assert.doesNotMatch(window.dateText,dayPattern,where+': month-precision event shown with a day: '+window.dateText);
 if(stored.some(e=>e.through&&e.through!==e.date)&&dayPattern.test(window.dateText))assert.match(window.dateText,/ to /,where+': range shown as one day: '+window.dateText);
}

for(const today of TODAYS){
 test(`every stocking review shows true, filled slots on ${today}`,()=>{
  let checked=0;
  for(const spot of spots){
   const r=spot.stocking!, where=`${spot.id} @ ${today}`;
   const d=stockingDisplay(r,today,contextOf(spot));
   assert.deepEqual(undefinedPaths(d),[],where+': undefined value');
   if(!d.cards){
    assert.ok(d.heading,where+': status without a heading');
    assert.equal(d.lastCatchable,'none-confirmed');assert.equal(d.planned,null);assert.equal(d.youngLine,null);assert.equal(d.otherDeliveries.length+d.laterPlans.length,0);
    checked++;continue;
   }
   if(d.lastCatchable===null)assert.equal(r.status,'no-record',where+': headline box dropped outside no-record');
   if(d.lastCatchable&&d.lastCatchable!=='none-confirmed'){
    const w=d.lastCatchable;
    assert.ok(w.dateText&&w.ageText,where+': empty headline');
    checkRows(w.rows,where+' headline');checkPrecision(w,r.events,where+' headline');
    assert.ok(w.rows.some(row=>row.sizeClass==='catchable'),where+': headline without catchable fish');
    assert.ok(w.rows.every(row=>row.sizeClass!=='young'),where+': young fish in the headline');
    assert.ok(w.start<=today,where+': future delivery');
    if(w.assumed)assert.ok(w.end<today,where+': assumed delivery not past');
   }
   if(d.youngLine!==null)assert.match(d.youngLine,/^Young fish: .+,[ \u00a0].+$/,where);
   assert.equal(d.planned===null,r.status==='discontinued',where+': Next planned shows for every status but discontinued');
   if(d.planned&&typeof d.planned==='object'){
    checkRows(d.planned.rows,where+' planned');
    assert.ok(d.planned.end>=today,where+': past window shown as planned');
    if(d.planned.inProgress)assert.match(d.planned.dateText,/^Now through /);else checkPrecision(d.planned,r.events,where+' planned');
   }
   for(const w of d.otherDeliveries){checkRows(w.rows,where+' earlier');checkPrecision(w,r.events,where+' earlier');assert.ok(w.ageText,where+': earlier delivery without an age');}
   for(const w of d.laterPlans){checkRows(w.rows,where+' later');assert.ok(w.end>=today,where+': past window shown as a later plan');assert.equal(w.inProgress,w.start<=today,where+': later plan start');if(w.inProgress)assert.match(w.dateText,/^Now through /);else checkPrecision(w,r.events,where+' later');}
   assert.doesNotMatch(JSON.stringify(d),/no delivery reported|missed|planned date|Also:|young fish only/i,where);
   checked++;
  }
  assert.equal(checked,spots.length);
 });
}

test('a passed plan counts as delivered, its age from the window\'s last day, marked scheduled',()=>{
 const d=stockingDisplay(review([event({date:'2026-12-07',through:'2026-12-11',status:'scheduled',quantity:900,size:'900 legal-size'})],'schedule-only'),'2026-12-21');
 const w=head(d);
 assert.equal(w.assumed,true);
 assert.equal(w.dateText,'Dec 7 to 11, 2026');
 assert.equal(w.ageText,'10 days ago');
 assert.equal(w.rows[0].detail,'legal-size');
 assert.equal(ASSUMED_MARKER,'scheduled');
});

test('coverage needs the same species inside the window',()=>{
 const plan=event({date:'2026-11-02',through:'2026-11-27',status:'scheduled',quantity:null,size:'catchable rainbow'});
 const trout=stockingDisplay(review([event({date:'2026-11-19',species:'rainbow'}),plan]),'2026-12-21');
 assert.equal(head(trout).assumed,false);
 assert.equal(trout.otherDeliveries.length,0,'a covered plan is not also an assumed delivery');
 const catfish=stockingDisplay(review([event({date:'2026-11-19',species:'channel catfish',size:'adult'}),plan]),'2026-12-21');
 // A catfish release does not cover a trout plan, so the plan still counts as delivered. The catfish, recorded after the window opened, leads.
 assert.equal(head(catfish).assumed,false);
 assert.deepEqual(catfish.otherDeliveries.map(w=>[w.dateText,w.assumed]),[['Nov 2 to 27, 2026',true]]);
});

test('a cancelled or diverted plan never counts as delivered, but a negated note does not cancel',()=>{
 assert.equal(stockingPlanCancelled('ODFW cancelled this stocking.'),true);
 assert.equal(stockingPlanCancelled('Fish diverted to another lake.'),true);
 for(const notes of ['The stocking was not cancelled.','Fish were never diverted.','Not cancelled; delivered on schedule.',undefined])assert.equal(stockingPlanCancelled(notes),false,String(notes));
 const kept=stockingDisplay(review([event({date:'2026-12-07',through:'2026-12-11',status:'scheduled',notes:'The stocking was not cancelled.'})],'schedule-only'),'2026-12-21');
 assert.equal(head(kept).assumed,true);
 for(const notes of ['ODFW cancelled this stocking.','Fish were diverted to Henry Hagg Lake.']){
  const d=stockingDisplay(review([event({date:'2026-12-07',through:'2026-12-11',status:'scheduled',notes})],'schedule-only'),'2026-12-21');
  assert.equal(d.lastCatchable,'none-confirmed',notes);
  assert.equal(d.otherDeliveries.length,0,notes);
 }
});

test('cancelled and diverted current and future plans are excluded from the display',()=>{
 const make=(date:string,notes:string)=>event({status:'scheduled',date,through:date==='2026-11-01'?'2026-11-30':date,notes});
 const cancelled=make('2026-11-01','Stocking cancelled.');
 const diverted=make('2026-11-10','Fish diverted to another lake.');
 const negated=make('2026-11-12','Stocking was not cancelled.');
 const other=make('2026-11-20','Stocking scheduled.');
 const delivery=event({date:'2026-10-27'});
 const d=stockingDisplay(review([cancelled,diverted,negated,other,delivery]),'2026-11-03');
 assert.equal(plannedOf(d).start,negated.date);
 assert.deepEqual(d.laterPlans.map(plan=>plan.start),[other.date]);
 assert.equal(head(d).start,delivery.date);
 assert.equal(stockingDisplay(review([cancelled,diverted]),'2026-11-03').planned,'none-announced');
});


test('a negation before cancelled or diverted, with hasn\'t, hadn\'t, didn\'t, or wasn\'t, does not cancel the plan',()=>{
 for(const notes of ["The stocking hasn't been cancelled.","Fish hadn't been diverted.","WDFW didn't cancel this week.","The plant wasn't diverted.","WDFW didn\u2019t cancel this week."])assert.equal(stockingPlanCancelled(notes),false,notes);
 for(const notes of ["The stocking has been cancelled.","WDFW did cancel this week."])assert.equal(stockingPlanCancelled(notes),true,notes);
});

test('the second of two overlapping plan windows says it is running once it starts',()=>{
 const stored=review([event({date:'2026-04-01',through:'2026-06-30',status:'scheduled',size:'catchable rainbow'}),event({date:'2026-06-01',through:'2026-06-30',status:'scheduled',quantity:200,size:'jumbo rainbow'})],'schedule-only');
 const both=stockingDisplay(stored,'2026-06-15');
 assert.deepEqual([plannedOf(both).dateText,plannedOf(both).inProgress],['Now through Jun 30',true]);
 assert.deepEqual(both.laterPlans.map(w=>[w.start,w.dateText,w.inProgress]),[['2026-06-01','Now through Jun 30',true]]);
 const before=stockingDisplay(stored,'2026-05-31');
 assert.equal(plannedOf(before).inProgress,true);
 assert.deepEqual(before.laterPlans.map(w=>[w.start,w.inProgress]),[['2026-06-01',false]]);
 assert.doesNotMatch(before.laterPlans[0].dateText,/^Now through/);
});

test('a running window stays in Next planned even when a same-species delivery falls inside it',()=>{
 const window=(size:string)=>event({date:'2026-11-01',through:'2026-12-31',status:'scheduled',quantity:null,size});
 const d=stockingDisplay(review([event({date:'2026-11-23'}),window('catchable rainbow'),window('jumbo rainbow, at least 1 lb')]),'2026-12-21');
 const plan=plannedOf(d);
 assert.equal(plan.inProgress,true);
 assert.equal(plan.dateText,'Now through Dec 31');
 assert.deepEqual(plan.rows.map(row=>[row.label,row.detail]),[['Rainbow trout','catchable, plus jumbo (at least 1 lb)']]);
 assert.equal(head(d).dateText,'Nov 23, 2026');
 const spot=spots.find(s=>s.id==='klineline-pond')!;
 const klineline=plannedOf(stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot)));
 assert.equal(klineline.dateText,'Now through Dec 31');
});

test('the headline is the last catchable delivery; a newer unknown-size delivery yields to it',()=>{
 const d=stockingDisplay(review([event({date:'2026-05-15'}),event({date:'2026-06-01',species:'trout',size:null,lifeStage:undefined,quantity:null})]),'2026-12-21');
 assert.equal(head(d).dateText,'May 15, 2026');
 assert.deepEqual(d.otherDeliveries.map(w=>w.dateText),['Jun 1, 2026']);
 assert.equal(d.otherDeliveries[0].rows[0].detail,'size not stated \u00b7 count not reported');
});

test('young deliveries from the headline on list each date with its own count, and leave Other deliveries',()=>{
 const d=stockingDisplay(review([
  event({date:'2026-05-15',fishPerPound:2.5,lifeStage:'Legals'}),
  fry({date:'2026-05-18',quantity:124200}),
  fry({date:'2026-10-14',quantity:100000}),
  fry({date:'2026-03-01',quantity:5000}),
 ]),'2026-12-21');
 assert.equal(head(d).dateText,'May 15, 2026');
 assert.equal(d.youngLine,'Young fish: 124,200\u00a0kokanee\u00a0fry\u00a0on\u00a0May\u00a018 and 100,000\u00a0on\u00a0Oct\u00a014,\u00a02026','each count stays with its date');
 const three=stockingDisplay(review([event({date:'2026-05-15'}),fry({date:'2026-05-18',quantity:3}),fry({date:'2026-06-18',quantity:2}),fry({date:'2026-07-18',quantity:1}),smolt({date:'2026-07-18',quantity:9})]),'2026-12-21');
 assert.equal(three.youngLine?.replace(/\u00a0/g,' '),'Young fish: 3 kokanee fry on May 18, 2 on Jun 18, and 1 on Jul 18, 2026; 9 steelhead smolts, Jul 18, 2026');
 const summit=spots.find(s=>s.id==='summit-lake-thurston-wdfw-bank')!;
 assert.equal(stockingDisplay(summit.stocking!,'2026-12-21',contextOf(summit)).youngLine,'Young fish: 203,950\u00a0kokanee\u00a0fry\u00a0on\u00a0May\u00a018 and 20,250\u00a0on\u00a0Oct\u00a014,\u00a02026');
 const pgt=stockingDisplay(review([event({date:'2026-05-15'}),event({date:'2026-10-14',quantity:10000,size:'put, grow and take',lifeStage:undefined})]),'2026-12-21');
 assert.equal(pgt.youngLine,'Young fish: 10,000 rainbow trout (put, grow and take), Oct 14, 2026','put, grow and take shows in parentheses');
 assert.deepEqual(d.otherDeliveries.map(w=>w.dateText),['Mar 1, 2026'],'only the young delivery before the headline stays listed');
 const sameDay=stockingDisplay(review([event({date:'2026-05-15',quantity:900}),event({date:'2026-05-15',species:'cutthroat',quantity:4000,size:null,fishPerPound:300,lifeStage:'Fry'})]),'2026-12-21');
 assert.deepEqual(head(sameDay).rows.map(row=>row.label),['900 rainbow trout']);
 assert.equal(sameDay.youngLine,'Young fish: 4,000 cutthroat fry, May 15, 2026');
 assert.equal(sameDay.otherDeliveries.length,0);
});

test('with no catchable delivery the young-fish line shows the newest only, and a no-record spot drops the empty box',()=>{
 const d=stockingDisplay(review([smolt({date:'2025-05-07'}),smolt({date:'2024-05-01',quantity:20000})],'no-record'),'2026-12-21',{state:'WA'});
 assert.equal(d.lastCatchable,null);
 assert.equal(d.youngLine,'Young fish: 25,500 steelhead smolts, May 7, 2025');
 assert.deepEqual(d.otherDeliveries.map(w=>w.dateText),['May 1, 2024']);
 assert.equal(d.heading,'No 2026 stocking found \u00b7 WDFW');
 assert.equal(d.planned,'no-schedule');
 assert.equal(stockingDisplay(review([smolt({date:'2014-05-07'})]),'2026-12-21').lastCatchable,'none-confirmed','other statuses keep the box');
 const twoKinds=stockingDisplay(review([smolt({date:'2026-11-09',species:'steelhead',quantity:28900,lifeStage:'Yearling',fishPerPound:9}),smolt({date:'2026-11-09',quantity:11960,lifeStage:'Fingerling',fishPerPound:90})],'confirmed-record'),'2026-12-21');
 assert.equal(twoKinds.youngLine,'Young fish: 28,900 steelhead yearlings and 11,960 steelhead fingerlings, Nov 9, 2026');
 const single=stockingDisplay(review([smolt({date:'2025-05-07'})],'no-record'),'2026-12-21',{state:'WA'});
 assert.equal(single.otherDeliveries.length,0,'the one young delivery is not listed twice');
});

test('a yearling at catchable weight is catchable; light yearlings stay young',()=>{
 assert.equal(stockingSize(event({size:null,fishPerPound:1.6,lifeStage:'Yearling'})),'catchable');
 assert.equal(stockingSize(event({size:null,fishPerPound:3,lifeStage:'Yearling'})),'catchable');
 assert.equal(stockingSize(event({size:null,fishPerPound:17,lifeStage:'Yearling'})),'young');
 assert.equal(stockingSize(event({size:null,fishPerPound:2,lifeStage:'Smolt'})),'young');
 for(const size of ['400 one-pound trout','1-pound trout','About 1 lb each','1 lbs','1.5 lb','2-pound trout','at least 1 lb'])assert.equal(stockingSize(event({size,lifeStage:undefined})),'catchable',size);
 for(const size of ['about 0.1 lb each','0.9 lb','21 lb','2,500 lb total','1,015 lb total','3,005 lb'])assert.equal(stockingSize(event({size,lifeStage:undefined})),'unknown',size);
 const spot=spots.find(s=>s.id==='mt-hood-pond-north-bank')!;
 assert.equal(head(stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot))).dateText,'Nov 16 to 20, 2026');
});

test('put, grow and take fish are young',()=>{
 for(const size of ['put, grow and take','Put, Grow & Take','put grow and take'])assert.equal(stockingSize(event({size,lifeStage:undefined})),'young',size);
 for(const id of ['offut-lake-resort','offutt-lake-wdfw-public-ramp-bank']){
  const spot=spots.find(s=>s.id===id)!;
  const october=stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot)).otherDeliveries.find(w=>w.dateText==='October 2026')!;
  assert.deepEqual(october.rows.map(row=>[row.label,row.detail,row.sizeClass]),[['10,000 rainbow trout','put, grow and take','young']],id);
 }
});

test('a total weight is not a weight per fish',()=>{
 for(const size of ['15 lb total','1,015 lb total','2 pounds total','15-lb total','Total 2 pounds','15 lbs. total','total weight 15 lb','0.5 lb average 15 lb total','total 15 lb average 0.5 lb','0.5 lb avg 15 lb total','15 lb total/40 fish'])assert.equal(stockingSize(event({size,lifeStage:undefined})),'unknown',size);
 for(const size of ['15 lb','1.5 lb each, 300 lb total','1.5 lb each, 15 lb total','15 lb total, 1.5 lb each','1.5 lb. apiece, 15 lb total','total 15 lb, 1.5 lb per fish','15 lb total, average weight 1.5 lb','1.5 lb average, 15 lb total','1.5 lb/fish, 15 lb total','1.5 lb / fish, 15 lb total','1.5 lb avg, 15 lb total','1.5 lb avg., 15 lb total','15 lb total, avg 1.5 lb'])assert.equal(stockingSize(event({size,lifeStage:undefined})),'catchable',size);
});

test('office lists show each office on its own rows, never summed and never as alternatives',()=>{
 const plan=(quantity:number,size:string,notes:string)=>event({date:'2027-05-17',through:'2027-05-21',status:'scheduled',quantity,size,notes});
 const d=stockingDisplay(review([
  plan(2100,'2,100 legal-size','Clackamas office row. Combined planned quantity for this week is unknown.'),
  plan(550,'550 trophy','Clackamas office row. Combined planned quantity for this week is unknown.'),
  plan(1400,'1,400 trophy','ODFW leaves the office blank. Combined planned quantity for this week is unknown.'),
 ],'schedule-only'),'2026-12-21',{state:'OR'});
 const rows=plannedOf(d).rows;
 assert.deepEqual(rows.map(row=>[row.label,row.detail]),[
  ['2,100 rainbow trout','legal-size'],
  ['550 rainbow trout','trophy'],
  ['1,400 rainbow trout','trophy'],
 ]);
 assert.deepEqual(rows.map(row=>row.office),['Listed by ODFW Clackamas','Listed by ODFW Clackamas','Listed by ODFW']);
 assert.equal(stockingOfficeLabel('','OR'),'Listed by ODFW');
 assert.equal(stockingOfficeLabel('N Willamette Watershed District','OR'),'Listed by ODFW N Willamette Watershed District');
 const overlap=stockingDisplay(review([
  plan(2100,'legal-size','ODFW office: Clackamas. ODFW’s schedule has two entries for this week, and they may overlap.'),
  plan(1400,'trophy','ODFW gives no office for this row. ODFW’s schedule has two entries for this week, and they may overlap.'),
 ],'schedule-only'),'2026-12-21',{state:'OR'});
 assert.deepEqual(plannedOf(overlap).rows.map(row=>row.office),['Listed by ODFW Clackamas','Listed by ODFW']);
 const hagg=spots.find(s=>s.id==='hagg-lake-sain-creek')!;
 const labels=stockingDisplay(hagg.stocking!,'2026-12-21',contextOf(hagg)).otherDeliveries.flatMap(w=>w.rows.map(row=>row.office)).filter(Boolean);
 assert.deepEqual([...new Set(labels)],['Listed by ODFW N Willamette Watershed District','Listed by ODFW Clackamas']);
 assert.doesNotMatch(JSON.stringify(d),/one of|\bor\b|4,050/i);
 const one=stockingDisplay(review([plan(2100,'legal-size','Clackamas office row.'),plan(550,'trophy','Clackamas office row.')],'schedule-only'),'2026-12-21');
 assert.ok(plannedOf(one).rows.every(row=>row.office===null),'one office needs no office label');
});

test('overlapping young-fish office lists stay in delivery rows instead of a summed summary',()=>{
 const young=(quantity:number,notes:string)=>fry({date:'2026-11-09',through:'2026-11-13',status:'scheduled',quantity,notes});
 const entries=[
  young(2100,'Clackamas office row. Combined planned quantity for this week is unknown.'),
  young(550,'Clackamas office row. Combined planned quantity for this week is unknown.'),
  young(1400,'ODFW leaves the office blank. Combined planned quantity for this week is unknown.'),
 ];
 const d=stockingDisplay(review([event({date:'2026-10-01'}),...entries],'schedule-only'),'2026-12-21',{state:'OR'});
 assert.equal(d.youngLine,null);
 assert.equal(d.otherDeliveries.length,1);
 assert.equal(d.otherDeliveries[0].assumed,true);
 assert.deepEqual(d.otherDeliveries[0].rows.map(row=>[row.label,row.office]),[
  ['2,100 kokanee','Listed by ODFW Clackamas'],
  ['550 kokanee','Listed by ODFW Clackamas'],
  ['1,400 kokanee','Listed by ODFW'],
 ]);
 const mixed=stockingDisplay(review([event({date:'2026-11-09',through:'2026-11-13',status:'scheduled'}),...entries],'schedule-only'),'2026-12-21',{state:'OR'});
 assert.equal(mixed.youngLine,null);
 assert.deepEqual(mixed.otherDeliveries[0].rows.map(row=>row.office),['Listed by ODFW Clackamas','Listed by ODFW Clackamas','Listed by ODFW']);
});

test('mixed-size overlapping office lists retain labels in the headline and history',()=>{
 const window={date:'2026-11-09',through:'2026-11-13',status:'scheduled' as const};
 const d=stockingDisplay(review([
  event({...window,quantity:2100,size:'legal-size',notes:'ODFW office: Clackamas. The entries may overlap.'}),
  fry({...window,quantity:1400,notes:'ODFW office: Newport. The entries may overlap.'}),
 ],'schedule-only'),'2026-12-21',{state:'OR'});
 const headline=head(d);
 assert.equal(headline.assumed,true);
 assert.deepEqual(headline.rows.map(row=>[row.label,row.count,row.office]),[
  ['2,100 rainbow trout',2100,'Listed by ODFW Clackamas'],
 ]);
 assert.equal(d.youngLine,null);
 assert.equal(d.otherDeliveries.length,1);
 assert.equal(d.otherDeliveries[0].assumed,true);
 assert.deepEqual(d.otherDeliveries[0].rows.map(row=>[row.label,row.count,row.office]),[
  ['1,400 kokanee',1400,'Listed by ODFW Newport'],
 ]);
 assert.doesNotMatch(JSON.stringify(d),/3,500/);
});

test('private-managed and unavailable spots show only the status line',()=>{
 for(const status of ['private-managed','unavailable'] as const){
  const d=stockingDisplay(review([event()],status),'2026-12-21',{state:'OR'});
  assert.equal(d.cards,false);
  assert.equal(d.heading,status==='private-managed'?'Privately stocked \u00b7 no public dates':'Stocking records unavailable');
  assert.equal(d.planned,null);
  assert.equal(d.youngLine,null);
  assert.equal(d.otherDeliveries.length,0);
 }
});

test('Next planned reads None announced with a plan source and No schedule published without one',()=>{
 assert.equal(stockingDisplay(review([event()]),'2026-12-21',{planSource:false}).planned,'no-schedule');
 assert.equal(stockingDisplay(review([event()]),'2026-12-21',{planSource:true}).planned,'none-announced');
 assert.equal(NO_SCHEDULE_TEXT,'No schedule published');
 assert.equal(stockingDisplay(review([],'discontinued'),'2026-12-21',{state:'OR'}).heading,'Stocking ended \u00b7 ODFW');
 assert.equal(stockingDisplay(review([],'discontinued'),'2026-12-21',{state:'OR'}).planned,null);
});

test('source links keep one link per page, preferring a title that names the water and else the first',()=>{
 const source=(id:string,title:string,url:string):Source=>({id,kind:'agency',title,url,checkedAt:'2026-12-01',supports:''});
 const r={...review([]),sourceIds:['a','b','c','d']};
 const links=stockingSourceLinks(r,[source('a','WDFW Fish Plants cross-check','https://x/1'),source('b','WDFW Fish Plants: Silver Lake','https://x/1'),source('c','WDFW Fish Plants','https://x/1'),source('d','Fish plants regional query','https://x/2')]);
 assert.deepEqual(links,[{url:'https://x/1',title:'WDFW Fish Plants: Silver Lake',bookkeepingOnly:false},{url:'https://x/2',title:'Fish plants regional query',bookkeepingOnly:true}]);
 const water={...review([]),waterbody:'Mill Pond',sourceIds:['a','b']};
 assert.deepEqual(stockingSourceLinks(water,[source('a','ODFW schedule','https://x/s?view=water'),source('b','ODFW schedule for Mill Pond','https://x/s?view=printable')]).map(link=>link.url),['https://x/s?view=printable']);
});

test('one access citing the schedule and its printable copy shows only the first',()=>{
 const source=(id:string,title:string,url:string):Source=>({id,kind:'agency',title,url,checkedAt:'2026-12-01',supports:''});
 const r={...review([]),sourceIds:['a','b','c']};
 const links=stockingSourceLinks(r,[source('a','ODFW trout stocking schedule','https://x/1'),source('b','ODFW trout stocking schedule (printable)','https://x/2'),source('c','ODFW recreation reports','https://x/3')]);
 assert.deepEqual(links.map(link=>link.title),['ODFW trout stocking schedule','ODFW recreation reports']);
});

test('schedule pagination and zone filters retain distinct pages even when their titles match',()=>{
 const source=(id:string,url:string):Source=>({id,kind:'agency',title:'Agency stocking schedule',url,checkedAt:'2026-12-01',supports:''});
 const r={...review([]),sourceIds:['print','a','b','c','d']};
 const links=stockingSourceLinks(r,[
  source('print','https://x/printable'),
  source('a','https://x/schedule?zone=central&page=0'),
  source('b','https://x/schedule?page=0&zone=central&view=printable'),
  source('c','https://x/schedule?zone=central&page=2'),
  source('d','https://x/schedule?zone=north&page=0'),
 ]);
 assert.deepEqual(links.map(link=>link.url),['https://x/schedule?zone=central&page=0','https://x/schedule?zone=central&page=2','https://x/schedule?zone=north&page=0']);
 const filtered=stockingSourceLinks({...r,sourceIds:['a','b']},[
  source('a','https://x/schedule?field_waterbody_name_value_1=LAKE&field_zone_value=1'),
  source('b','https://x/schedule?field_waterbody_name_value_1=LAKE&field_zone_value=2'),
 ]);
 assert.equal(filtered.length,2);
 const bikini=spots.find(spot=>spot.id==='bikini-pond-mayer-state-park-bank')!;
 const urls=stockingSourceLinks(bikini.stocking!,bikini.sources).map(link=>link.url);
 for(const page of [0,2])assert.ok(urls.includes(`https://myodfw.com/fishing/species/trout/stocking-schedule?field_zone_value=1&page=${page}`));
});

test('a general link to the same page or dataset as a water-specific link does not show',()=>{
 const source=(id:string,title:string,url:string):Source=>({id,kind:'agency',title,url,checkedAt:'2026-12-01',supports:''});
 const r={...review([]),waterbody:'Mill Pond (east)',sourceIds:['a','b','c']};
 const links=stockingSourceLinks(r,[source('a','Fish plants: Mill Pond','https://data.example/plants.json?where=MILL'),source('b','Fish plant records','https://data.example/plants.json?where=REGION'),source('c','Annual plan','https://data.example/plan.pdf')]);
 assert.deepEqual(links.map(link=>link.title),['Fish plants: Mill Pond','Annual plan']);
 const klineline=spots.find(s=>s.id==='klineline-pond')!;
 assert.deepEqual(stockingSourceLinks(klineline.stocking!,klineline.sources).map(link=>link.title),[
  'WDFW Fish Plants: Klineline Pond (main pond)','WDFW catchable-trout table: Klineline Pond (main pond)','WDFW 2026 annual trout and kokanee stocking plan'],'links that name the water come first');
 for(const spot of spots){
  const water=spot.stocking!.waterbody.split('(')[0].trim().toLowerCase();
  const named=stockingSourceLinks(spot.stocking!,spot.sources).map(link=>link.title.toLowerCase().includes(water));
  assert.ok(named.every((value,index)=>index===0||value<=named[index-1]),spot.id+': a general link lists before a water-specific one');
 }
});

test('source links checked against the raw cited titles and URLs',()=>{
 const plain=(title:string)=>title.replace(/\s*\(printable\)$/i,'').trim().toLowerCase();
 const path=(url:string)=>{const u=new URL(url);return u.host+u.pathname;};
 const syntheticSources:Source[]=[
  {id:'a',kind:'agency',title:'Two zones',url:'https://example.org/zones?field_waterbody_name_value_1=lake&zone=1',checkedAt:'2026-12-01',supports:''},
  {id:'b',kind:'agency',title:'Two zones',url:'https://example.org/zones?field_waterbody_name_value_1=lake&zone=2',checkedAt:'2026-12-01',supports:''},
  {id:'c',kind:'agency',title:'Other dataset',url:'https://example.org/other?field_waterbody_name_value_1=lake&zone=All',checkedAt:'2026-12-01',supports:''},
  {id:'d',kind:'agency',title:'Other dataset',url:'https://example.org/other?field_waterbody_name_value_1=lake&zone=1',checkedAt:'2026-12-01',supports:''},
 ];
 const synthetic={...spots[0],id:'synthetic-zones',sources:syntheticSources,stocking:{...review([]),sourceIds:syntheticSources.map(source=>source.id)}};
 assert.deepEqual(stockingSourceLinks(synthetic.stocking,syntheticSources).map(link=>link.url),syntheticSources.slice(0,3).map(source=>source.url));
 for(const spot of [...spots,synthetic]){
  const cited=spot.stocking!.sourceIds.map(id=>spot.sources.find(source=>source.id===id)).filter((source):source is Source=>!!source);
  const zones=new Map<string,Set<string>>();
  for(const source of cited){
   const url=new URL(source.url),zone=url.searchParams.get('field_zone_value')??url.searchParams.get('zone');
   if(zone&&!/^all$/i.test(zone)){const key=path(source.url),values=zones.get(key)??new Set<string>();values.add(zone);zones.set(key,values);}
  }
  const page=(url:string)=>{const u=new URL(url),dataset=u.searchParams.has('field_waterbody_name_value_1'),multipleZones=(zones.get(path(url))?.size??0)>1;const filters=[...u.searchParams.entries()].filter(([key,value])=>/^(page|zone|field_zone_value)$/i.test(key)&&(!/zone/i.test(key)||((!dataset||multipleZones)&&!/^all$/i.test(value)))).sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv));return u.host+u.pathname+'|'+JSON.stringify(filters);};
  const distinct=(a:string,b:string)=>path(a)===path(b)&&page(a)!==page(b);
  const water=spot.stocking!.waterbody.split('(')[0].trim().toLowerCase();
  const names=(title:string)=>title.toLowerCase().includes(water);
  const links=stockingSourceLinks(spot.stocking!,spot.sources);
  const shown=links.map(link=>plain(link.title));
  for(let i=0;i<links.length;i++)for(let j=0;j<i;j++)assert.ok(shown[i]!==shown[j]||distinct(links[i].url,links[j].url)||(links.some(other=>distinct(links[i].url,other.url))&&links.some(other=>distinct(links[j].url,other.url))),spot.id+': a title shows twice: '+shown[i]);
  assert.equal(new Set(links.map(link=>page(link.url))).size,links.length,spot.id+': one page links twice');
  for(const link of links)assert.ok(cited.some(source=>source.url===link.url&&source.title===link.title),spot.id+': a link that no cited source has: '+link.title);
  // Every cited page keeps a link, unless another link carries the same title.
  for(const source of cited)assert.ok(links.some(link=>page(link.url)===page(source.url)||(plain(link.title)===plain(source.title)&&!distinct(link.url,source.url))),spot.id+': lost '+source.title);
  // A page cited under a title that names the water shows that kind of title.
  for(const source of cited.filter(source=>names(source.title))){
   const link=links.find(link=>page(link.url)===page(source.url));
   if(link)assert.ok(names(link.title),spot.id+': '+source.url+' shows the general title '+link.title);
  }
 }
});

test('stocking source titles carry no bookkeeping words or check dates',()=>{
 const BOOKKEEPING_WORDS=/\b(query|alias|review|re-?check(ed)?|checked|cross-check|cutoff|onward)\b|\bthrough (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* \d|\bsince \d{4}\b/i;
 const bad=new Set<string>();
 for(const spot of spots)for(const id of spot.stocking!.sourceIds){
  const source=spot.sources.find(item=>item.id===id);
  if(source&&BOOKKEEPING_WORDS.test(source.title))bad.add(source.title);
 }
 assert.deepEqual([...bad],[]);
});

test('the Young fish line shows only for young fish delivered within the last three years',()=>{
 assert.equal(YOUNG_LINE_YEARS,3);
 const old=stockingDisplay(review([smolt({date:'2014-05-07'})],'no-record'),'2026-12-21');
 assert.equal(old.youngLine,null);
 assert.deepEqual(old.otherDeliveries.map(w=>w.dateText),['May 7, 2014'],'old young fish stay in Other deliveries');
 const edge=stockingDisplay(review([smolt({date:'2023-12-21'})],'no-record'),'2026-12-21');
 assert.match(edge.youngLine??'',/^Young fish: 25,500 steelhead smolts, Dec 21, 2023$/);
 for(const id of ['drano-lake-hatchery-road-bank','drano-county-launch-shore']){
  const spot=spots.find(s=>s.id===id)!;
  const d=stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot));
  assert.equal(d.youngLine,null,id);
  assert.ok(d.otherDeliveries.some(w=>w.dateText==='May 7, 2014'),id+': the 2014 smolts move to Other deliveries');
 }
});

test('size words are lowercase, ordered, separated, and do not repeat the species',()=>{
 const row=(e:StockingEvent)=>head(stockingDisplay(review([e]),'2026-12-21')).rows[0];
 assert.equal(row(event({fishPerPound:2.5,lifeStage:'Legals'})).detail,'legal-size \u00b7 about 0.40 lb each');
 assert.equal(row(event({fishPerPound:20,lifeStage:'Legals'})).detail,'legal-size \u00b7 about 0.05 lb each');
 assert.equal(row(event({fishPerPound:20.5,lifeStage:'Legals'})).detail,'legal-size','0.0488 lb rounds to 0.05 but is under the threshold');
 assert.equal(row(event({size:'800 trophy',quantity:800})).detail,'trophy');
 assert.equal(row(event({size:'190 brood trout',quantity:190})).detail,'brood');
 assert.equal(row(event({size:'1800 legal-size, 1000 trophy',quantity:2800})).detail,'1,800 legal-size, 1,000 trophy');
 assert.equal(row(event({size:'3,000 legal-size; 1,100 trophy',quantity:4100})).detail,'3,000 legal-size, 1,100 trophy');
 assert.equal(row(event({size:'Legal-size and trophy',quantity:null})).detail,'legal-size and trophy \u00b7 count not reported');
 assert.equal(row(event({species:'trout',quantity:null,size:'legal-size'})).label,'Trout');
});

test('research notes in the size field read as size not stated',()=>{
 assert.equal(stockingSizeWords('Size not stated in the weekly table'),'size not stated');
 assert.equal(stockingSizeWords('Hatchery trout; delivery count not specified in the report'),'size not stated');
 assert.equal(stockingSizeWords('trophy, separate schedule row'),'trophy');
 assert.equal(stockingSizeWords('legal-size'),'legal-size');
});

test('ages count days under 45, whole months elapsed, and years after 24 months',()=>{
 assert.equal(stockingAgeText('2026-12-21','2026-12-21'),'Today');
 assert.equal(stockingAgeText('2026-12-20','2026-12-21'),'1 day ago');
 assert.equal(stockingAgeText('2026-11-07','2026-12-21'),'44 days ago');
 assert.equal(stockingAgeText('2026-11-06','2026-12-21'),'1 month ago');
 assert.equal(stockingAgeText('2026-05-15','2026-12-21'),'7 months ago');
 assert.equal(stockingAgeText('2026-05-22','2026-12-21'),'6 months ago');
 assert.equal(stockingAgeText('2024-12-21','2026-12-21'),'24 months ago');
 assert.equal(stockingAgeText('2015-05-26','2026-12-21'),'11 years ago');
});

test('a range or month shows one age only when both ends agree',()=>{
 assert.equal(stockingAgeRangeText('2026-09-01','2026-09-30','2026-12-21'),'2 to 3 months ago');
 assert.equal(stockingAgeRangeText('2026-12-07','2026-12-11','2026-12-21'),'10 to 14 days ago');
 assert.equal(stockingAgeRangeText('2026-05-04','2026-05-08','2026-12-21'),'7 months ago');
 assert.equal(stockingAgeRangeText('2026-10-26','2026-11-30','2026-12-21'),'21 days to 1 month ago');
 assert.equal(stockingAgeRangeText('2026-12-14','2026-12-31','2026-12-21'),'Today to 7 days ago');
 const month=head(stockingDisplay(review([event({date:'2026-09-01',datePrecision:'month'})]),'2026-12-21'));
 assert.equal(month.dateText,'September 2026');
 assert.equal(month.ageText,'3 months ago','a month-only delivery counts whole calendar months');
});

test('dates keep their stored precision',()=>{
 assert.equal(stockingDateText(event({date:'2026-07-01',through:'2026-07-17',datePrecision:'month'}),'2026-12-21',true),'July 2026');
 assert.equal(stockingDateText(event({date:'2026-09-01',datePrecision:'month'}),'2026-12-21',true),'September 2026');
 assert.equal(stockingDateText(event({date:'2026-03-30',through:'2026-04-03'}),'2026-12-21',true),'Mar 30 to Apr 3, 2026');
 assert.equal(stockingDateText(event({date:'2026-12-01',through:'2026-12-31',status:'scheduled'}),'2026-12-21',true),'December 2026');
 assert.equal(stockingDateText(event({date:'2026-05-15'}),'2026-12-21'),'May 15');
 assert.equal(stockingDateText(event({date:'2010-04-20'}),'2026-12-21'),'Apr 20, 2010');
});

test('a running window that ends next year shows the year',()=>{
 const d=stockingDisplay(review([event({date:'2026-12-01',through:'2027-01-31',status:'scheduled',quantity:900,size:'legal-size'})],'schedule-only'),'2026-12-21');
 assert.equal(plannedOf(d).dateText,'Now through Jan 31, 2027');
});

test('an empty slot has its own visible words',()=>{
 assert.equal(NONE_CONFIRMED_TEXT,'None confirmed');
 assert.equal(NONE_ANNOUNCED_TEXT,'None announced');
});

// Independent of stockingIsPlanSource: these phrases and kinds were listed by hand from the source records.
const HAND_PLAN_KINDS=['stocking plan','stocking schedule','state stocking plan'];
const HAND_PLAN_TITLES=['stocking plan','stocking schedule','weekly','planned trout stocking'];
const handPlanSource=(source:Source)=>!/management plan|method/i.test(source.title)
 &&(HAND_PLAN_KINDS.includes(source.kind)||HAND_PLAN_TITLES.some(phrase=>source.title.toLowerCase().includes(phrase)));
const waterOf=(spot:Spot)=>spot.state+'|'+spot.stocking!.waterbody.trim().toLowerCase();

test('None announced appears only on waters with a hand-listed plan source or a stored plan',()=>{
 const planned=new Set<string>();
 for(const spot of spots){
  const cited=spot.stocking!.sourceIds.map(id=>spot.sources.find(source=>source.id===id)).filter((source):source is Source=>!!source);
  if(cited.some(handPlanSource)||spot.stocking!.events.some(e=>e.status==='scheduled'))planned.add(waterOf(spot));
 }
 let announced=0, unpublished=0;
 for(const spot of spots){
  const d=stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot));
  if(d.planned==='none-announced'){announced++;assert.ok(planned.has(waterOf(spot)),spot.id+': None announced without a plan source');}
  if(d.planned==='no-schedule'){unpublished++;assert.ok(!planned.has(waterOf(spot)),spot.id+': No schedule published despite a plan source');}
 }
 assert.ok(announced>0&&unpublished>0);
 const longs=spots.find(s=>s.id==='longs-pond-woodland-fishing-dock')!;
 // Long's Pond now stores its 2026 annual plan rows, all passed.
 assert.equal(stockingDisplay(longs.stocking!,'2026-12-21',contextOf(longs)).planned,'none-announced');
 // Drano cites the WDFW 2026 annual stocking plan, which lists no Drano row.
 const drano=spots.find(s=>s.id==='drano-lake-hatchery-road-bank')!;
 assert.equal(stockingDisplay(drano.stocking!,'2026-12-21',contextOf(drano)).planned,'none-announced');
});

test('every access on one water gets the same stocking display',()=>{
 const byWater=new Map<string,Map<string,string[]>>();
 for(const spot of spots){
  const card=JSON.stringify(stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot)));
  const cards=byWater.get(waterOf(spot))??new Map<string,string[]>();
  cards.set(card,[...(cards.get(card)??[]),spot.id]);
  byWater.set(waterOf(spot),cards);
 }
 let compared=0;
 for(const [water,cards] of byWater){
  if([...cards.values()].flat().length<2)continue;
  compared++;
  assert.equal(cards.size,1,water+': '+[...cards.entries()].map(([card,ids])=>ids.join(', ')+' = '+card).join(' | '));
 }
 assert.ok(compared>10);
});

test('a window given only as months shows its age in months, never days',()=>{
 assert.equal(stockingMonthAgeText('2026-11-01','2026-11-30','2026-12-21'),'last month');
 assert.equal(stockingMonthAgeText('2026-12-01','2026-12-31','2026-12-21'),'this month');
 assert.equal(stockingMonthAgeText('2026-03-01','2026-05-31','2026-12-21'),'7 to 9 months ago');
 assert.equal(stockingMonthAgeText('2026-10-01','2026-10-31','2026-12-21'),'2 months ago');
 const assumed=head(stockingDisplay(review([event({date:'2026-11-01',through:'2026-11-30',status:'scheduled',size:'catchable rainbow'})],'schedule-only'),'2026-12-21'));
 assert.equal(assumed.ageText,'last month','an assumed month window dates from its last month');
 const monthly=head(stockingDisplay(review([event({date:'2026-09-01',datePrecision:'month'})]),'2026-12-21'));
 assert.equal(monthly.ageText,'3 months ago');
 const dayDated=head(stockingDisplay(review([event({date:'2026-12-07',through:'2026-12-11',status:'scheduled'})],'schedule-only'),'2026-12-21'));
 assert.equal(dayDated.ageText,'10 days ago','day-dated windows keep day counts');
});

test('a recorded catchable delivery on or after a passed plan window starts takes the headline from the assumed plan',()=>{
 const d=stockingDisplay(review([event({date:'2026-11-24',quantity:713}),event({date:'2026-11-01',through:'2026-11-30',status:'scheduled',species:'coastal cutthroat trout',quantity:700,size:'jumbo, at least 1 lb'})]),'2026-12-21');
 assert.equal(head(d).dateText,'Nov 24, 2026');
 assert.equal(head(d).assumed,false);
 assert.equal(d.otherDeliveries[0].dateText,'November 2026');
 assert.equal(d.otherDeliveries[0].assumed,true);
 const before=stockingDisplay(review([event({date:'2026-10-30',quantity:713}),event({date:'2026-11-01',through:'2026-11-30',status:'scheduled',quantity:700,size:'jumbo, at least 1 lb'})]),'2026-12-21');
 assert.equal(head(before).assumed,true,'a delivery before the window starts does not outrank it');
 for(const id of ['saint-clair-lake-wdfw-bank','saint-clair-lake-wdfw-east-bank']){
  const spot=spots.find(s=>s.id===id)!;
  const st=stockingDisplay(spot.stocking!,'2026-12-21',contextOf(spot));
  assert.equal(head(st).dateText,'Nov 24, 2026',id);
  assert.deepEqual(head(st).rows.map(row=>row.label),['713 rainbow trout'],id);
  const cutthroat=st.otherDeliveries.find(w=>w.dateText==='November 2026')!;
  assert.equal(cutthroat.assumed,true,id);
  assert.equal(cutthroat.ageText,'last month',id);
  assert.deepEqual(cutthroat.rows.map(row=>[row.label,row.detail]),[['700 coastal cutthroat trout','jumbo (at least 1 lb)']],id);
 }
});

test('Lake Sacajawea keeps the November plan and shows the December 18 confirmed delivery',()=>{
 const spot=spots.find(s=>s.id==='lake-sacajawea-longview')!;
 const before=head(stockingDisplay(spot.stocking!,'2026-12-17',contextOf(spot)));
 assert.equal(before.dateText,'November 2026');
 assert.equal(before.ageText,'last month');
 assert.equal(before.assumed,true);
 for(const id of ['lake-sacajawea-longview','lake-sacajawea-south-hemlock-bank']){
  const access=spots.find(s=>s.id===id)!;
  const after=head(stockingDisplay(access.stocking!,'2026-12-24',contextOf(access)));
  assert.equal(after.dateText,'Dec 18, 2026',id);
  assert.equal(after.assumed,false,id);
  assert.deepEqual(after.rows.map(row=>row.label),['2,500 rainbow trout'],id);
 }
});

test('plan sources name a plan, a schedule, planned stocking, or a weekly listing; a management plan or method page does not count',()=>{
 const source=(title:string,kind='agency'):Source=>({id:'x',title,url:'https://example.org',checkedAt:'2026-12-21',kind,supports:''});
 assert.equal(stockingIsPlanSource(source('ODFW planned trout stocking weeks')),true);
 assert.equal(stockingIsPlanSource(source('ODFW trout stocking schedule: Cheadle Lake')),true);
 assert.equal(stockingIsPlanSource(source('WDFW fish plant records')),false);
 assert.equal(stockingIsPlanSource(source('Lake management plan')),false);
 assert.equal(stockingIsPlanSource(source('Stocking method notes')),false);
 assert.equal(stockingIsPlanSource(source('WDFW 2026 annual trout and kokanee stocking plan')),true);
 assert.equal(stockingIsPlanSource(source('Agency page','stocking schedule')),true);
 for(const id of ['mt-hood-pond-north-bank','or-silverton-bank','st-louis-ponds']){
  const spot=spots.find(s=>s.id===id)!;
  const report=spot.sources.find(s=>s.title==='ODFW Willamette Zone fishing report')!;
  assert.equal(stockingIsPlanSource(report),true,id+': the Willamette report stays a plan source through its kind');
 }
});
test('wrapping keeps a date, a weight, and "on" with the word after them',()=>{
 assert.equal(stockingWrapText('20 kokanee on May 18, 2026, 1 lb'),'20 kokanee on\u00a0May\u00a018,\u00a02026, 1\u00a0lb');
});
test('a planned size stored on a confirmed delivery reads as the scheduled size',()=>{
 assert.equal(stockingSizeWords('legal-size, as scheduled'),'legal-size, as scheduled');
 const w=head(stockingDisplay(review([event({size:'legal-size, as scheduled'})]),'2026-12-21'));
 assert.equal(w.rows[0].detail,'legal-size, as scheduled');
 assert.equal(w.rows[0].sizeClass,'catchable');
});

test('a range of months that reaches the current month never reads "0 to"',()=>{
 assert.equal(stockingMonthAgeText('2026-11-01','2026-12-31','2026-12-21'),'this month to last month');
 assert.equal(stockingMonthAgeText('2026-09-01','2026-12-31','2026-12-21'),'this month to 3 months ago');
 for(const today of ['2026-04-20','2026-11-15','2026-12-21','2027-06-01'])for(const spot of spots){
  const d=stockingDisplay(spot.stocking!,today,contextOf(spot));
  assert.doesNotMatch(JSON.stringify(d),/\b0 to 1 months/,spot.id+' @ '+today);
 }
});

test('only an active status counts a passed plan as delivered',()=>{
 const plan=event({date:'2026-12-07',through:'2026-12-11',status:'scheduled'});
 for(const status of ['confirmed-record','schedule-only'] as const)assert.deepEqual(stockingAssumedPlans(review([plan],status),'2026-12-21'),[plan],status);
 for(const status of ['discontinued','no-record','private-managed','unavailable'] as const)assert.deepEqual(stockingAssumedPlans(review([plan],status),'2026-12-21'),[],status);
 const ended=stockingDisplay(review([plan],'discontinued'),'2026-12-21');
 assert.equal(ended.lastCatchable,'none-confirmed');
 assert.equal(stockingSummary(review([plan],'discontinued'),DEFAULT_STOCKING,'2026-12-21').latest.length,0);
});

test('assumed plans are computed once per review and day',()=>{
 const r=review([event({date:'2026-12-07',through:'2026-12-11',status:'scheduled'})],'schedule-only');
 const first=stockingAssumedPlans(r,'2026-12-21');
 assert.equal(stockingAssumedPlans(r,'2026-12-21'),first);
 assert.deepEqual(stockingAssumedPlans(r,'2026-12-08'),[],'another day is computed on its own');
});

test('the panel headline and the Stocking list latest delivery agree for every stocked access',()=>{
 const pick=(w:{dateText:string;ageText:string;assumed:boolean;start:string;end:string;rows:StockingDisplayRow[]}|null)=>w&&[w.start,w.end,w.dateText,w.ageText,w.assumed,w.rows];
 for(const today of ['2026-04-20','2026-06-15','2026-11-15','2026-12-21','2027-03-10','2027-06-01']){
  let compared=0;
  for(const spot of spots){
   const r=spot.stocking!, d=stockingDisplay(r,today,contextOf(spot));
   // These spots show a status line and no delivery in the panel.
   if(!d.cards)continue;
   const headline=d.lastCatchable&&d.lastCatchable!=='none-confirmed'?d.lastCatchable:null;
   const list=stockingSummary(r,DEFAULT_STOCKING,today,spot.state).delivery;
   assert.deepEqual(pick(list),pick(headline),spot.id+' @ '+today);
   if(headline)compared++;
  }
  assert.ok(compared>50,today);
 }
});

test('the list reads “Past deliveries” when no delivery is shown above it',()=>{
 const label=(events:StockingEvent[],status?:StockingReview['status'])=>stockingDisplay(review(events,status),'2026-12-21').otherLabel;
 assert.equal(label([event(),event({date:'2026-05-02'})]),'Other deliveries');
 const drano=spots.find(s=>s.id==='drano-lake-hatchery-road-bank')!,shown=stockingDisplay(drano.stocking!,'2026-12-23');
 assert.ok(shown.otherDeliveries.length&&!shown.youngLine&&typeof shown.lastCatchable!=='object'||shown.lastCatchable===null);
 assert.equal(shown.otherLabel,'Past deliveries');
});
