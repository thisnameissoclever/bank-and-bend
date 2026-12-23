import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {StockingEvent,StockingReview} from '../lib/stocking.ts';
import {DEFAULT_STOCKING,stockingDaysAgo,stockingSummary,stockingRecency,stockingSize,stockingFlag,stockingMarker,recentStockingFirst,activelyStocked,normalizeStocking} from '../lib/stocking-view.ts';
import {preferencePatch} from '../lib/preferences.ts';
import {readSharedView,shareLink} from '../lib/share-links.ts';
const today='2026-11-03';
const event=(patch:Partial<StockingEvent>={}):StockingEvent=>({date:'2026-10-27',status:'confirmed',species:'Rainbow',quantity:1080,size:'Legals',sourceIds:['agency'],...patch});
const review=(events:StockingEvent[],status:StockingReview['status']='confirmed-record'):StockingReview=>({waterbody:'Test lake',status,summary:'Test',checkedAt:today,nextReviewAt:'2026-11-05',sourceIds:['agency'],events});
test('stocking ages use calendar days across DST and reject invalid or future dates',()=>{
 assert.equal(stockingDaysAgo('2026-10-27',today),7);assert.equal(stockingDaysAgo('2026-10-31','2026-11-02'),2);
 assert.equal(stockingDaysAgo('2026-11-04',today),null);assert.equal(stockingDaysAgo('2026-02-30',today),null);
});
test('confirmed windows keep their range in cards and maps, and yearlings count as young fish',()=>{
 const r=review([event({date:'2026-04-13',through:'2026-04-17'})]);
 const summary=stockingSummary(r,DEFAULT_STOCKING,today);
 assert.equal(summary.delivery?.dateText,'Apr 13 to 17, 2026');
 assert.equal(stockingRecency(summary),'6 months ago');
 assert.equal(stockingFlag(r,DEFAULT_STOCKING,today),'6mo');
 assert.equal(stockingSummary(r,DEFAULT_STOCKING,'2026-04-14').latest.length,1,'a range that has started is a delivery');
 assert.equal(stockingSummary(r,DEFAULT_STOCKING,'2026-04-12').latest.length,0);
 assert.equal(stockingSize(event({lifeStage:'Yearling',size:'17 fish per pound'})),'young');
 assert.equal(stockingSize(event({lifeStage:'Yearling',size:'Legals'})),'catchable');
 for(const through of [undefined,'2026-04-01']){
  const monthly=review([event({date:'2026-04-01',through,datePrecision:'month'})]);
  const summary=stockingSummary(monthly,DEFAULT_STOCKING,today);
  assert.equal(summary.delivery?.dateText,'April 2026');
  assert.equal(stockingRecency(summary),'7 months ago');
 }
});
test('confirmed windows count from their first day and at the inclusive 30-day and 365-day cutoffs',()=>{
 const r=review([event({date:'2026-11-09',through:'2026-11-13'})]);
 const recent={...DEFAULT_STOCKING,days:30};
 assert.equal(stockingSummary(r,recent,'2026-11-08').qualifies,false);
 assert.equal(stockingSummary(r,recent,'2026-11-09').qualifies,true);
 assert.equal(stockingSummary(r,recent,'2026-11-13').qualifies,true);
 assert.equal(stockingSummary(r,recent,'2026-12-13').qualifies,true);
 assert.equal(stockingSummary(r,recent,'2026-12-14').qualifies,false);
 assert.equal(activelyStocked(r,'2027-11-13'),true);
 assert.equal(stockingSummary(r,DEFAULT_STOCKING,'2027-11-13').qualifies,true);
 assert.equal(stockingSummary(r,{...DEFAULT_STOCKING,days:365},'2027-11-13').qualifies,true);
 assert.equal(activelyStocked(r,'2027-11-14'),false);
 assert.equal(stockingSummary(r,DEFAULT_STOCKING,'2027-11-14').qualifies,false);
});
test('the December 12 Stocking view includes Turner and Walter Wirth within 30 days',()=>{
 const turner={id:'or-turner-bank',name:'Turner Lake',stocking:review([
  event({date:'2026-11-09',through:'2026-11-13'}),
 ])};
 const walter={id:'or-walter-bank',name:'Walter Wirth Lake',stocking:review([
  event({date:'2026-11-23',through:'2026-11-25'}),
  event({date:'2026-12-21',through:'2026-12-25',status:'scheduled'}),
 ])};
 const asOf='2026-12-12';
 const recent={...DEFAULT_STOCKING,days:30};
 const turnerSummary=stockingSummary(turner.stocking,recent,asOf);
 assert.equal(turnerSummary.qualifies,true);
 assert.equal(turnerSummary.delivery?.dateText,'Nov 9 to 13, 2026');
 assert.equal(stockingRecency(turnerSummary),'29 to 33 days ago');
 assert.equal(stockingFlag(turner.stocking,recent,asOf),'29-33d');
 const walterSummary=stockingSummary(walter.stocking,recent,asOf);
 assert.equal(walterSummary.qualifies,true);
 assert.equal(walterSummary.delivery?.dateText,'Nov 23 to 25, 2026');
 assert.equal(walterSummary.plans[0]?.status,'scheduled');
 assert.deepEqual(recentStockingFirst([turner,walter],recent,asOf).map(spot=>spot.id),[walter.id,turner.id]);
});
test('month-precision windows use the recorded end for recency and keep their month label',()=>{
 const monthly=review([event({date:'2026-11-01',through:'2026-11-26',datePrecision:'month'})]);
 const recent={...DEFAULT_STOCKING,days:30};
 const atCutoff=stockingSummary(monthly,recent,'2026-12-26');
 assert.equal(atCutoff.qualifies,true);
 assert.equal(atCutoff.delivery?.dateText,'November 2026');
 assert.equal(stockingRecency(atCutoff),'last month');
 assert.equal(stockingSummary(monthly,recent,'2026-12-27').qualifies,false);
});
test('matching deliveries use the latest end across overlapping ranges and exact dates',()=>{
 const range=event({date:'2026-10-01',through:'2026-11-02'});
 const point=event({date:'2026-10-25'});
 const shorter=event({date:'2026-10-26',through:'2026-10-27'});
 const young=event({date:today,lifeStage:'fry',size:'200/lb'});
 const scheduled=event({date:'2026-11-05',status:'scheduled'});
 const r=review([point,young,range,shorter,scheduled]);
 const recent={...DEFAULT_STOCKING,days:7};
 const s=stockingSummary(r,recent,today);
 assert.equal(s.qualifies,true);
 assert.deepEqual(s.latest,[range]);
 assert.equal(s.previous,shorter);
 assert.deepEqual(s.plans,[scheduled]);
 const spots=[{name:'Earlier point',stocking:review([event({date:'2026-10-31'})])},
  {name:'Mixed dates',stocking:r},{name:'Today',stocking:review([event({date:today})])}];
 assert.deepEqual(recentStockingFirst(spots,recent,today).map(s=>s.name),['Today','Mixed dates','Earlier point']);
 const otherSpecies=review([event({...range,species:'Brown'}),point]);
 assert.equal(stockingSummary(otherSpecies,recent,today).qualifies,true);
 assert.equal(stockingSummary(otherSpecies,{...recent,species:['rainbow trout']},today).qualifies,false);
});
test('with a day filter, the card, map tag, and sort use only deliveries within those days',()=>{
 // The confirmed delivery ranks first, 31 days back. The assumed window started earlier and ended 30 days back.
 const confirmed=event({date:'2026-10-03',species:'Brown'});
 const passed=event({status:'scheduled',date:'2026-10-02',through:'2026-10-04'});
 const r=review([confirmed,passed]);
 const month={...DEFAULT_STOCKING,days:30};
 const filtered=stockingSummary(r,month,today);
 assert.equal(filtered.qualifies,true);assert.equal(filtered.assumed,true);assert.deepEqual(filtered.latest,[passed]);
 assert.equal(stockingRecency(filtered),'30 days ago');assert.equal(stockingFlag(r,month,today),'30d');
 assert.equal(filtered.previous,null,'a delivery older than the filter that ranks ahead is not the previous one');
 // Without a day filter the card matches the detail panel, which leads with the confirmed delivery.
 for(const days of [0,60]){
  const all=stockingSummary(r,{...DEFAULT_STOCKING,days},today);
  assert.deepEqual(all.latest,[confirmed],`${days} days`);assert.equal(all.previous,passed);
 }
 const spots=[{name:'Assumed within',stocking:r},{name:'Confirmed between',stocking:review([event({date:'2026-10-03'})])}];
 assert.deepEqual(recentStockingFirst(spots,DEFAULT_STOCKING,today).map(s=>s.name),['Assumed within','Confirmed between']);
 assert.deepEqual(recentStockingFirst(spots,month,today).map(s=>s.name),['Assumed within','Confirmed between']);
});
test('a confirmed range that has started counts as today, and a month window without an end runs to its month end',()=>{
 const running=event({date:'2026-11-01',through:'2026-11-07'});
 const r=review([running]);
 const s=stockingSummary(r,{...DEFAULT_STOCKING,days:7},today);
 assert.equal(s.qualifies,true);assert.deepEqual(s.latest,[running]);
 assert.equal(activelyStocked(r,today),true);
 assert.deepEqual(stockingSummary(r,DEFAULT_STOCKING,'2026-10-31').latest,[],'a range not yet started is not a delivery');
 const month=event({date:'2026-11-01',datePrecision:'month'});
 const monthly=stockingSummary(review([month]),{...DEFAULT_STOCKING,days:7},today);
 assert.equal(monthly.qualifies,true);assert.deepEqual(monthly.latest,[month]);
 const planned=event({status:'scheduled',date:'2026-10-01',datePrecision:'month'});
 assert.deepEqual(stockingSummary(review([planned],'schedule-only'),DEFAULT_STOCKING,'2026-10-15').plans,[planned]);
 assert.equal(activelyStocked(review([planned],'schedule-only'),'2026-10-15'),true);
 const spots=[{name:'Ended',stocking:review([event({date:'2026-11-02'})])},{name:'Running',stocking:r}];
 assert.deepEqual(recentStockingFirst(spots,DEFAULT_STOCKING,today).map(s=>s.name),['Running','Ended']);
});
test('a plan does not count as a delivery while its window is still open',()=>{
 const r=review([event({status:'scheduled',date:'2026-11-01',through:'2026-11-30'})],'schedule-only');
 const s=stockingSummary(r,DEFAULT_STOCKING,today);assert.equal(s.qualifies,true);assert.equal(s.delivery,null);assert.equal(s.latest.length,0);assert.equal(stockingFlag(r,DEFAULT_STOCKING,today),'Planned');
 assert.equal(stockingSummary(r,{...DEFAULT_STOCKING,days:7},today).qualifies,false);
 assert.equal(activelyStocked(r,'2026-12-01'),true);
});
test('cancelled and diverted current and future plans cannot qualify or appear in plans',()=>{
 const make=(date:string,notes:string)=>event({status:'scheduled',date,through:date==='2026-11-01'?'2026-11-30':date,notes});
 const cancelled=make('2026-11-01','Stocking cancelled.');
 const diverted=make('2026-11-10','Fish diverted to another lake.');
 const negated=make('2026-11-12','Stocking was not cancelled.');
 const other=make('2026-11-20','Stocking scheduled.');
 for(const plan of [cancelled,diverted]){
  const r=review([plan],'schedule-only');
  assert.equal(activelyStocked(r,today),false);
  assert.equal(stockingSummary(r,DEFAULT_STOCKING,today).qualifies,false);
  assert.deepEqual(stockingSummary(r,DEFAULT_STOCKING,today).plans,[]);
 }
 const mixed=review([cancelled,diverted,negated,other]);
 assert.equal(activelyStocked(mixed,today),true);
 assert.equal(stockingSummary(mixed,DEFAULT_STOCKING,today).qualifies,true);
 assert.deepEqual(stockingSummary(mixed,DEFAULT_STOCKING,today).plans,[negated,other]);
 const confirmed=event();
 assert.equal(stockingSummary(review([cancelled,confirmed]),DEFAULT_STOCKING,today).qualifies,true);
});
test('a passed plan counts as a delivery dated by the last day of its window',()=>{
 const plan=event({status:'scheduled',date:'2026-10-19',through:'2026-10-23'});
 const r=review([plan],'schedule-only');
 const week={...DEFAULT_STOCKING,days:14};
 const s=stockingSummary(r,week,today);
 assert.equal(s.qualifies,true);assert.equal(s.assumed,true);assert.equal(s.delivery?.dateText,'Oct 19 to 23, 2026');assert.deepEqual(s.latest,[plan]);assert.deepEqual(s.plans,[]);
 assert.equal(stockingRecency(s),'11 days ago');assert.equal(stockingFlag(r,week,today),'11d');
 assert.equal(stockingSummary(r,{...DEFAULT_STOCKING,days:7},today).qualifies,false);
 assert.equal(activelyStocked(r,'2027-10-23'),true);assert.equal(activelyStocked(r,'2027-10-24'),false);
 const spots=[{name:'Confirmed earlier',stocking:review([event({date:'2026-10-20'})])},{name:'Passed plan',stocking:r}];
 assert.deepEqual(recentStockingFirst(spots,DEFAULT_STOCKING,today).map(spot=>spot.name),['Passed plan','Confirmed earlier']);
});
test('a passed month plan reads as its month, as in the panel',()=>{
 const r=review([event({status:'scheduled',date:'2026-10-01',through:'2026-10-31'})],'schedule-only');
 const s=stockingSummary(r,{...DEFAULT_STOCKING,days:7},today);
 assert.equal(s.qualifies,true);assert.equal(s.delivery?.dateText,'October 2026');
 assert.equal(stockingRecency(s),'last month');assert.equal(stockingFlag(r,DEFAULT_STOCKING,today),'1mo');
});
test('a covered or cancelled passed plan is not a delivery, and a recorded delivery in the window comes first',()=>{
 const plan=event({status:'scheduled',date:'2026-10-19',through:'2026-10-23'});
 const recorded=event({date:'2026-10-20'});
 const covered=stockingSummary(review([plan,recorded]),DEFAULT_STOCKING,today);
 assert.equal(covered.assumed,false);assert.deepEqual(covered.latest,[recorded]);assert.equal(covered.previous,null);
 for(const notes of ['Cancelled for low water.','Fish diverted to another lake.']){
  const s=stockingSummary(review([{...plan,notes}],'schedule-only'),DEFAULT_STOCKING,today);
  assert.equal(s.latest.length,0);assert.equal(s.qualifies,false);
 }
 const brown=event({date:'2026-10-21',species:'Brown'});
 const both=stockingSummary(review([plan,brown]),DEFAULT_STOCKING,today);
 assert.deepEqual(both.latest,[brown]);assert.equal(both.assumed,false);assert.equal(both.previous,plan);
 // The covering record hidden by a species filter still covers the plan.
 assert.equal(stockingSummary(review([plan,event({date:'2026-10-20',lifeStage:'fry',size:'200/lb'})]),DEFAULT_STOCKING,today).latest.length,0);
});
test('same-day species remain separate, size and species use OR within each group',()=>{
 const r=review([event(),event({species:'Brown',quantity:500}),event({date:today,lifeStage:'fry',size:'200/lb'}),event({date:'2026-10-26'})]);
 const s=stockingSummary(r,DEFAULT_STOCKING,today);assert.equal(stockingRecency(s),'7 days ago');assert.equal(s.latest.length,2);assert.equal(s.previous?.date,'2026-10-26');
 const both=stockingSummary(r,{...DEFAULT_STOCKING,sizes:['catchable','young'],species:['rainbow trout','brown trout']},today);assert.equal(stockingRecency(both),'Today');
 assert.equal(stockingSummary(r,{...DEFAULT_STOCKING,species:['kokanee']},today).qualifies,false);
});
test('passed office plans keep individual fish rows on the card and the scheduled marker',()=>{
 const plan=(quantity:number,size:string,notes:string)=>event({date:'2026-10-19',through:'2026-10-23',status:'scheduled',quantity,size,notes});
 const r=review([
  plan(2100,'legal-size','ODFW office: Clackamas. ODFW’s schedule has two entries for this week, and they may overlap.'),
  plan(550,'trophy','ODFW office: Clackamas. ODFW’s schedule has two entries for this week, and they may overlap.'),
  plan(1400,'trophy','ODFW gives no office for this row. ODFW’s schedule has two entries for this week, and they may overlap.'),
 ],'schedule-only');
 const s=stockingSummary(r,DEFAULT_STOCKING,today,'OR');
 assert.equal(s.delivery?.assumed,true);
 assert.deepEqual(s.delivery?.rows.map(row=>[row.label,row.office]),[
  ['2,100 Rainbow','Listed by ODFW Clackamas'],
  ['550 Rainbow','Listed by ODFW Clackamas'],
  ['1,400 Rainbow','Listed by ODFW'],
 ]);
 assert.deepEqual(stockingMarker(r,DEFAULT_STOCKING,today),{flag:'11d',label:'11 days ago \u00b7 scheduled',assumed:true});
});
test('next and previous overlapping office lists retain their labels through filters',()=>{
 const notes=(office:string)=>`${office?`ODFW office: ${office}.`:'ODFW gives no office for this row.'} ODFW’s schedule has two entries for this week, and they may overlap.`;
 const officePlan=(date:string,through:string,office:string,quantity:number,species:string,size:string)=>
  event({status:'scheduled',date,through,quantity,species,size,notes:notes(office)});
 const previous=[officePlan('2026-10-12','2026-10-16','Clackamas',2100,'Rainbow','Legals'),officePlan('2026-10-12','2026-10-16','',1400,'Rainbow','trophy')];
 const next=[officePlan('2026-11-09','2026-11-13','Clackamas',1200,'Rainbow','Legals'),officePlan('2026-11-09','2026-11-13','',800,'Brown','fry')];
 const latest=event({date:'2026-10-27',species:'Brown'});
 const r=review([...previous,latest,...next]);
 const all=stockingSummary(r,{...DEFAULT_STOCKING,sizes:[]},today,'OR');
 assert.equal(all.previous,previous[0]);
 assert.deepEqual(all.previousRows?.map(row=>[row.label,row.office]),[['2,100 Rainbow','Listed by ODFW Clackamas'],['1,400 Rainbow','Listed by ODFW']]);
 assert.deepEqual(all.nextRows?.map(row=>[row.label,row.office]),[['1,200 Rainbow','Listed by ODFW Clackamas'],['800 Brown','Listed by ODFW']]);
 const catchable=stockingSummary(r,DEFAULT_STOCKING,today,'OR');
 assert.deepEqual(catchable.nextRows?.map(row=>[row.label,row.office]),[['1,200 Rainbow','Listed by ODFW Clackamas']]);
 const brown=stockingSummary(r,{...DEFAULT_STOCKING,sizes:[],species:['brown trout']},today,'OR');
 assert.deepEqual(brown.nextRows?.map(row=>[row.label,row.office]),[['800 Brown','Listed by ODFW']]);
 assert.equal(brown.previous,null);
 const single=stockingSummary(review([latest,next[0],previous[0]]),DEFAULT_STOCKING,today,'OR');
 assert.equal(single.nextRows,null);assert.equal(single.previousRows,null);
});
test('discontinued programs and old or zero deliveries do not qualify',()=>{
 assert.equal(activelyStocked(review([event()],'discontinued'),today),false);
 assert.equal(activelyStocked(review([event({date:'2024-01-01'})]),today),false);
 assert.equal(activelyStocked(review([event({quantity:0})]),today),false);
 assert.equal(stockingSummary(review([event({size:null})]),DEFAULT_STOCKING,today).qualifies,false);
 assert.equal(stockingSummary(review([event({size:null})]),{...DEFAULT_STOCKING,sizes:[]},today).qualifies,true);
});
test('map markers use one short age format and mark an assumed delivery as scheduled',()=>{
 const marker=(patch:Partial<StockingEvent>,on=today)=>stockingMarker(review([event(patch)]),DEFAULT_STOCKING,on);
 assert.deepEqual(marker({status:'scheduled',date:'2026-10-19',through:'2026-10-23'}),{flag:'11d',label:'11 days ago \u00b7 scheduled',assumed:true});
 assert.deepEqual(marker({}),{flag:'7d',label:'7 days ago',assumed:false});
 assert.equal(marker({date:today}).flag,'Today');
 assert.equal(marker({date:'2026-10-28',through:'2026-11-03'}).flag,'0-6d');
 assert.equal(marker({date:'2024-01-10'},'2027-01-03').flag,'2y');
 assert.equal(marker({date:'2026-11-01',datePrecision:'month'}).flag,'this mo');
 assert.equal(marker({date:'2026-09-01',through:'2026-11-03',datePrecision:'month'}).flag,'0-2mo');
 assert.equal(marker({date:'2026-10-01',through:'2026-11-03',datePrecision:'month'}).flag,'0-1mo');
 assert.equal(marker({date:'2023-10-01',through:'2026-11-03',datePrecision:'month'}).flag,'0mo-3y');
 assert.deepEqual(marker({status:'scheduled',date:'2026-11-09'}),{flag:'Planned',label:'No confirmed date',assumed:false});
});
test('recent sorting puts confirmed dates first and never mutates the input',()=>{
 const spots=[{name:'Planned',stocking:review([event({status:'scheduled',date:'2026-11-08'})])},{name:'Older',stocking:review([event()])},{name:'Newer',stocking:review([event({date:today})])}];
 assert.deepEqual(recentStockingFirst(spots,DEFAULT_STOCKING,today).map(s=>s.name),['Newer','Older','Planned']);assert.equal(spots[0].name,'Planned');
});
test('stocking preferences sync and share independently of Explore sorting',()=>{
 const stocking={...DEFAULT_STOCKING,days:14,sizes:['catchable','young'] as const,species:['rainbow trout'],sort:'recent'};
 const parsed=preferencePatch.parse({sort:'drive',stocking});assert.equal(parsed.sort,'drive');assert.equal(parsed.stocking?.sort,'recent');
 const shared=readSharedView(new URL(shareLink('https://bankandbend.com/',{view:'stocking',stocking:{...stocking,sizes:[...stocking.sizes]}})).hash);
 assert.deepEqual(shared,{view:'stocking',stocking});assert.deepEqual(readSharedView('#view=stocking&stocking=broken'),{view:'stocking'});
 assert.deepEqual(normalizeStocking(undefined),DEFAULT_STOCKING);
});
