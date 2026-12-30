import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {availabilitySourceLabels,availabilityFor,editableAvailabilityFor,formatActiveSeasonalSummary,formatCalendarAnchor,formatRecurringClosureWindow,formatTimedReopenSummary,matchesRecurringClosure,nextAvailabilityTransitionMs,nextRecurringReopenDate,previewRecurringClosureYears,resolveRecurringClosureWindow,visuallyInspected,missingPinReason,mapsArea,navigationFor,pinIsApproximate,supportedPin,filterSpots,DEFAULT_FILTERS} from '../lib/model.ts';
import type {RecurringClosure,Spot} from '../lib/model.ts';
import {formatPacificReactivateAt,pacificInstant,pacificParts,validCalendarAnchor,validMonthDay,validOffsetTimestamp,validSeasonDate} from '../lib/seasonality.ts';

const records=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
const pin={lat:45.7,lng:-122.6,label:'Public bank',confidence:'Approximate supported access point',notes:'Bank visible on park map.',sourceIds:['park']};
const sample:Spot={...records[0],id:'access-test',parking:{...pin,label:'Public parking'},fishing:pin,availability:{active:true,checkedAt:'2026-10-28',reason:'Open',sourceUrls:[]},accessAudit:{status:'supported',checkedAt:'2026-10-28',summary:'Public parking connects to the park bank.',parkingVerified:true,fishingVerified:true,routeVerified:true,sourceIds:['park'],findings:['Manager map shows the public path.']}};

test('a coordinate alone cannot enable directions or an active recommendation',()=>{
 const unaudited={...sample,accessAudit:undefined};
 assert.equal(supportedPin(unaudited,'fishing'),null);
 assert.equal(navigationFor(unaudited,'parking').href,null);
 assert.equal(availabilityFor(unaudited).active,false);
});
test('failed public-route evidence blocks directions even after an active status override',()=>{
 const blocked={...sample,accessAudit:{...sample.accessAudit!,status:'unresolved' as const,routeVerified:false,summary:'The route crosses a residential parcel without a documented easement.'}};
 assert.equal(availabilityFor(blocked).active,false);
 assert.equal(navigationFor(blocked,'fishing').href,null);
 assert.equal(navigationFor(blocked,'parking').href,null);
 assert.equal(filterSpots([blocked],{...DEFAULT_FILTERS,drive:120},{}).length,0);
 assert.equal(filterSpots([blocked],{...DEFAULT_FILTERS,drive:120,availability:['inactive']},{}).length,1);
});
test('a missing or unsupported bank coordinate never falls back to a waterbody center',()=>{
 const missing={...sample,fishing:null};
 assert.equal(navigationFor(missing,'fishing').href,null);
 assert.ok(navigationFor(missing,'parking').href);
 const unchecked={...sample,accessAudit:{...sample.accessAudit!,fishingVerified:false}};
 assert.equal(navigationFor(unchecked,'fishing').href,null);
 assert.equal(supportedPin(unchecked,'fishing'),null);
});
test('supported coordinate links retain separate endpoints and identify approximate pins',()=>{
 const valid={...sample,parking:{...pin,lat:45.701,lng:-122.601}};
 assert.equal(new URL(navigationFor(valid,'parking').href!).searchParams.get('query'),'45.701,-122.601');
 assert.equal(new URL(navigationFor(valid,'fishing').href!).searchParams.get('query'),'45.7,-122.6');
 assert.equal(navigationFor(valid,'fishing').label,'Approx. point');
 assert.equal(pinIsApproximate({...pin,confidence:'approximate, imagery-supported'}),true);
 assert.equal(pinIsApproximate({...pin,confidence:'Documented parking lot'}),false);
});
test('inactive and date-closed locations retain research while directions are disabled',()=>{
 const closed={...sample,availability:{...sample.availability!,active:false,reason:'Access gate closed.'}};
 assert.equal(navigationFor(closed,'fishing').href,null);
 assert.equal(navigationFor(closed,'parking').reason,'Access gate closed.');
 const dated={...sample,availability:{...sample.availability!,inactiveFrom:'2000-01-01'}};
 assert.equal(navigationFor(dated,'fishing').href,null);
});
test('every published access has a dated individual audit and supported source references',()=>{
 for(const spot of records){
  for(const closure of spot.scheduledClosures??[]){
   assert.ok([closure.from,closure.through,closure.checkedAt].every(validSeasonDate)&&closure.from<=closure.through,spot.id+' closure dates');
   assert.ok(closure.reason.trim()&&closure.sourceIds.length&&closure.sourceIds.every(id=>spot.sources.some(source=>source.id===id&&source.url)),spot.id+' closure evidence');
  }
  const audit=spot.accessAudit;
  assert.ok(audit,spot.id+' access audit missing');
  if(spot.availability){assert.equal(typeof spot.availability.active,'boolean',spot.id+' explicit availability');assert.ok(spot.availability.reason&&spot.availability.checkedAt,spot.id+' availability details');}
  assert.ok(['supported','unresolved','blocked'].includes(audit.status),spot.id+' audit status');
  assert.match(audit.checkedAt,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(audit.summary.length>15,spot.id+' access summary');
  assert.ok(audit.findings.length>0,spot.id+' access findings');
  assert.ok(audit.sourceIds.length>0,spot.id+' access evidence');
  for(const id of audit.sourceIds)assert.ok(spot.sources.some(source=>source.id===id),spot.id+' missing access source '+id);
  if(audit.parkingVerified)assert.ok(spot.parking,spot.id+' parking evidence without coordinate');
  if(audit.fishingVerified)assert.ok(spot.fishing,spot.id+' bank evidence without coordinate');
  if(audit.status==='supported')assert.equal(audit.routeVerified,true,spot.id+' legal route');
  if(audit.status!=='supported'){
   assert.equal(availabilityFor(spot).active,false,spot.id+' unsupported access active');
   assert.equal(navigationFor(spot,'fishing').href,null,spot.id+' unsupported bank link');
  }
 }
});
test('manager closure dates suspend a supported route through the final Pacific day',t=>{
 const source={id:'park',url:'https://example.org/park',title:'Park calendar',checkedAt:'2026-12-12',kind:'agency',supports:'Holiday closure'};
 const closure={from:'2026-12-24',through:'2026-12-25',reason:'Closed for the holidays.',checkedAt:source.checkedAt,sourceIds:[source.id]};
 const spot={...sample,sources:[source],scheduledClosures:[closure]};
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-24T07:59:59Z')});
 assert.ok(navigationFor(spot,'fishing').href);
 for(const instant of ['2026-12-24T08:00:00Z','2026-12-26T07:59:59Z']){
  t.mock.timers.setTime(Date.parse(instant));
  assert.deepEqual(availabilityFor(spot).sourceUrls,[source.url]);
  assert.equal(navigationFor(spot,'parking').href,null);
  assert.equal(navigationFor(spot,'fishing').reason,closure.reason);
 }
 t.mock.timers.setTime(Date.parse('2026-12-26T08:00:00Z'));
 assert.ok(navigationFor(spot,'parking').href);
 assert.ok(navigationFor(spot,'fishing').href);
 const blocked={...spot,availability:{...sample.availability!,active:false,reason:'Gate under repair.'}};
 assert.equal(navigationFor(blocked,'fishing').reason,'Gate under repair.');
 for(const availability of [undefined,{...sample.availability!,revision:7}]){
  const beforeEdit={...spot,availability};
  assert.equal(availabilityFor(beforeEdit,'2026-12-25').active,false);
  const draft=editableAvailabilityFor(beforeEdit);
  assert.equal(draft.active,true);
  assert.equal(draft.revision??0,availability?.revision??0);
  const afterSave={...beforeEdit,availability:{...draft,revision:(draft.revision??0)+1}};
  assert.equal(availabilityFor(afterSave,'2026-12-25').active,false);
  assert.equal(availabilityFor(afterSave,'2026-12-26').active,true);
 }
});


test('fresh pause reviews remain visible without overriding a failed route audit',()=>{
 const audit={...sample.accessAudit!,status:'unresolved' as const,routeVerified:false,summary:'Older route uncertainty.'};
 const fresh={...sample,accessAudit:audit,availability:{...sample.availability!,active:false,checkedAt:'2026-10-30',reason:'Manager still closes the approach for construction.',sourceUrls:['https://example.com/current-closure']}};
 assert.deepEqual(availabilityFor(fresh),fresh.availability);
 assert.equal(navigationFor(fresh,'fishing').href,null);
 const prematureReopening={...fresh,availability:{...fresh.availability,active:true,reason:'Open'}};
 assert.equal(availabilityFor(prematureReopening).active,false);
 assert.equal(availabilityFor(prematureReopening).reason,audit.summary);
 const stalePause={...fresh,availability:{...fresh.availability,checkedAt:'2026-10-27'}};
 assert.equal(availabilityFor(stalePause).reason,audit.summary);
});

test('Mossyrock directions show the posted park closure before reverting to the swim beach pause',t=>{
 const spot=records.find(s=>s.id==='riffe-mossyrock-park-bank')!;
 const closure=spot.scheduledClosures![0];
 const shared={active:false,reason:'Tacoma Power has closed the swim beach used by this approach.',checkedAt:'2026-12-12',inactiveFrom:'2026-12-12',sourceUrls:[],revision:7};
 t.mock.timers.enable({apis:['Date']});
 for(const candidate of [spot,{...spot,availability:shared}]){
  const draft=editableAvailabilityFor(candidate);
  assert.match(draft.reason,/swim/i);
  for(const [date,closed] of [['2026-12-19',false],['2026-12-20',true],['2027-01-01',true],['2027-01-02',false]] as const){
   t.mock.timers.setTime(Date.parse(`${date}T12:00:00Z`));
   const reason=closed?closure.reason:draft.reason;
   assert.equal(availabilityFor(candidate).reason,reason);
   assert.equal(availabilityFor(candidate).nextReviewAt,closed?undefined:draft.nextReviewAt);
   assert.equal(availabilityFor(candidate).inactiveFrom,closed?undefined:draft.inactiveFrom);
   assert.equal(availabilityFor(candidate).revision,draft.revision);
   assert.deepEqual(editableAvailabilityFor(candidate),draft);
   for(const kind of ['parking','fishing'] as const){
    assert.equal(navigationFor(candidate,kind).href,null);
    assert.equal(navigationFor(candidate,kind).reason,reason);
   }
  }
 }
});

 test('every area link opens its own coordinate view without ambiguous place search',()=>{
  for(const spot of records){const url=new URL(mapsArea(spot));assert.equal(url.searchParams.get('map_action'),'map',spot.id);assert.equal(url.searchParams.get('center'),`${spot.lat},${spot.lng}`,spot.id);assert.equal(url.searchParams.has('query'),false,spot.id);}
  const county=records.find(s=>s.id==='washougal-county-line-hand-launch')!;assert.ok(mapsArea(county).includes('center=45.'));assert.equal(mapsArea({...county,generalAreaName:'Steamboat Landing Park'}),mapsArea(county));
 });

test('visual inspection is independent of missing coordinates and closure status',()=>{
 const inspected={...sample,parking:null,fishing:null,visualVerification:{status:'partial',method:'Aerial inspection',notes:'Trees cover parking.',sourceIds:['park']},sources:[{id:'park',title:'Manager aerial',url:'https://example.com/aerial',checkedAt:'2026-11-01',kind:'aerial',supports:'Reviewed'}],pinGaps:{parking:'Trees obscure the marked public lot.',fishing:'The bluff path endpoint has not been identified.'}};
 const filters={...DEFAULT_FILTERS,availability:[],drive:120,pinQuality:['visual']};
 assert.equal(visuallyInspected(inspected),true);assert.equal(filterSpots([inspected],filters,{}).length,1);
 assert.equal(filterSpots([inspected],{...filters,pinQuality:['both']},{}).length,0);
 assert.equal(filterSpots([inspected],{...filters,pinQuality:['both','visual']},{}).length,1);
 assert.equal(visuallyInspected({...inspected,visualVerification:{...inspected.visualVerification,status:'not available'}}),false);
 assert.equal(missingPinReason(inspected,'parking'),'Trees obscure the marked public lot.');
});

test('every listing records visual review and explains each absent parking or shore pin',()=>{
 for(const spot of records){
  assert.equal(visuallyInspected(spot),true,spot.id+' missing visual evidence');
  for(const kind of ['parking','fishing'] as const){
   if(!spot[kind])assert.ok((spot.pinGaps?.[kind]?.length??0)>20,spot.id+' missing '+kind+' explanation');
   if(spot[kind])assert.equal(spot.pinGaps?.[kind],undefined,spot.id+' obsolete '+kind+' gap');
  }
  assert.equal('speciesFit' in spot.scores,false,spot.id+' retired score');
  assert.equal('speciesFit' in spot.scoreReasons,false,spot.id+' retired explanation');
 }
});
test('a spot without a supported pin shows no button label, and an unavailable spot says so',()=>{
 assert.equal(navigationFor({...sample,fishing:null},'fishing').label,'');
 assert.equal(navigationFor({...sample,availability:{...sample.availability!,active:false,reason:'Closed for work.'}},'fishing').label,'Unavailable');
});
test('status source links are named by hostname and numbered only when a hostname repeats',()=>{
 assert.deepEqual(availabilitySourceLabels(['https://www.accesstrails.org/overview/spring-park/']),['accesstrails.org']);
 assert.deepEqual(availabilitySourceLabels(['https://www.clark.wa.gov/parks/a','https://clark.wa.gov/parks/b']),['clark.wa.gov 1','clark.wa.gov 2']);
 assert.deepEqual(availabilitySourceLabels(['https://wdfw.wa.gov/x','https://ncprd.org/y','https://wdfw.wa.gov/z']),['wdfw.wa.gov 1','ncprd.org','wdfw.wa.gov 2']);
 assert.deepEqual(availabilitySourceLabels(['not a url']),['Source']);
 assert.deepEqual(availabilitySourceLabels(['not a url','also bad']),['Source 1','Source 2']);
});
const REMOVED_PHRASES=['Active candidate','Public bank candidate','Available candidate','Pin unavailable','described bank fishery','footprint has not yet','Included as a candidate','candidate is paused','candidate stays paused','candidate position','Seasonal candidate;','remains a candidate','Exact coordinate links are provided'];
const VISITOR_FIELDS=['description','availability.reason','currentStatus.label','currentStatus.summary','pinGaps.parking','pinGaps.fishing','accessAudit.summary','accessNotes','walk.description','parking.notes','fishing.notes'];
test('retired candidate and pin wording stays out of the code and the visitor-facing research text',()=>{
 // The overview hides these two legacy status labels if one ever returns, so its guard list is the only allowed mention.
 const legacyLabelGuard="['Available candidate','Public bank candidate']";
 const files=[...readdirSync(new URL('../app/',import.meta.url)).filter(name=>name.endsWith('.tsx')).map(name=>'../app/'+name),'../lib/model.ts'];
 for(const file of files){
  const text=readFileSync(new URL(file,import.meta.url),'utf8').replaceAll(legacyLabelGuard,'');
  for(const phrase of REMOVED_PHRASES)assert.ok(!text.includes(phrase),file+' contains '+phrase);
 }
 for(const spot of records){
  const values=[...VISITOR_FIELDS.map(field=>[field,field.split('.').reduce<unknown>((o,k)=>o&&typeof o==='object'?(o as Record<string,unknown>)[k]:undefined,spot)] as const),...(spot.accessAudit?.findings??[]).map((finding,i)=>['accessAudit.findings['+i+']',finding] as const)];
  for(const [field,value] of values){
   if(typeof value!=='string')continue;
   for(const phrase of REMOVED_PHRASES)assert.ok(!value.includes(phrase),spot.id+' '+field+' contains '+phrase);
  }
 }
});
test('an unavailable spot lists only the pins that research has not mapped and verified',()=>{
 const elk=records.find(spot=>spot.id==='or-elk-rock-bank')!;
 assert.equal(availabilityFor(elk).active,false);
 const unmapped=(['parking','fishing'] as const).filter(kind=>!(elk[kind]&&elk.accessAudit?.[kind==='parking'?'parkingVerified':'fishingVerified']));
 assert.deepEqual(unmapped,['parking']);
});
test('timed reactivateAt reactivates automatically at Pacific boundaries and restores open wording',()=>{
 assert.equal(pacificInstant('2027-01-15','08:00'),'2027-01-15T08:00:00-08:00');
 assert.equal(pacificInstant('2027-04-16','08:00'),'2027-04-16T08:00:00-07:00');
 assert.equal(pacificInstant('2027-03-14','02:30'),'2027-03-14T03:30:00-07:00');
 assert.deepEqual(pacificParts('2027-04-16'),{date:'2027-04-16',time:'00:00',second:'00'});
 assert.deepEqual(pacificParts('2027-04-16T15:00:00Z'),{date:'2027-04-16',time:'08:00',second:'00'});
 assert.equal(formatPacificReactivateAt('2027-04-16T08:00:00-07:00','2027-01-01'),'Apr 16 at 8:00 a.m. PT');
 assert.equal(formatPacificReactivateAt('2027-04-16T00:00:30-07:00','2027-01-01'),'Apr 16 at 12:00:30 a.m. PT');
 assert.equal(formatPacificReactivateAt('2028-04-16T00:00:00-07:00','2027-01-01'),'Apr 16, 2028');
 const maintenance={...sample,availability:{active:false,reason:'Park closed for dock repair.',activeReason:'Park lot and north bank are open.',checkedAt:'2026-12-29',reactivateAt:'2027-04-16T08:00:00-07:00',internalNote:'Check county parks page for repair delay.',sourceUrls:['https://example.gov/park']}};
 assert.equal(availabilityFor(maintenance,'2027-04-16T07:59:59-07:00').active,false);
 assert.equal(availabilityFor(maintenance,'2027-04-16T07:59:59-07:00').reason,'Park closed for dock repair.');
 assert.equal(navigationFor(maintenance,'fishing','2027-04-16T07:59:59-07:00').href,null);
 const reopened=availabilityFor(maintenance,'2027-04-16T08:00:00-07:00');
 assert.equal(reopened.active,true);
 assert.equal(reopened.reason,'Park lot and north bank are open.');
 assert.equal(reopened.reactivateAt,undefined);
 assert.ok(navigationFor(maintenance,'fishing','2027-04-16T08:00:00-07:00').href);
 const dateOnly={...sample,availability:{active:false,reason:'Closed through Jan 14.',checkedAt:'2026-12-29',reactivateAt:'2027-01-15',sourceUrls:[]}};
 assert.equal(availabilityFor(dateOnly,'2027-01-15T07:59:59Z').active,false);
 const pstReopened=availabilityFor(dateOnly,'2027-01-15T08:00:00Z');
 assert.equal(pstReopened.active,true);
 assert.equal(pstReopened.reason,sample.accessAudit!.summary);
 const blank={...sample,availability:{active:false,reason:'Still closed indefinitely.',checkedAt:'2026-12-29',reactivateAt:null,sourceUrls:[]}};
 assert.equal(availabilityFor(blank,'2029-01-01').active,false);
 const unsupported={...maintenance,accessAudit:{...sample.accessAudit!,status:'unresolved' as const,routeVerified:false}};
 assert.equal(availabilityFor(unsupported,'2027-04-17T12:00:00-07:00').active,false);
});
test('recurring seasonal closures handle wrap-around, leap years, weekdays, and OR combinations with reactivateAt',()=>{
 const winter:RecurringClosure={startMonthDay:'10-01',throughMonthDay:'04-15',reason:'Winter seasonal closure.',checkedAt:'2026-12-29',internalNote:'Check annual regs each September.',sourceUrls:['https://example.gov/winter']};
 const summer:RecurringClosure={startMonthDay:'07-16',throughMonthDay:'09-15',reason:'Summer seasonal closure.',checkedAt:'2026-12-29',sourceUrls:['https://example.gov/summer']};
 const wednesdays:RecurringClosure={startMonthDay:'04-01',throughMonthDay:'06-30',daysOfWeek:[3],reason:'Closed Wednesdays.',checkedAt:'2026-12-29'};
 const leapDay:RecurringClosure={startMonthDay:'02-29',throughMonthDay:'02-29',reason:'Leap day closure.',checkedAt:'2026-12-29'};
 assert.equal(matchesRecurringClosure(winter,'2026-09-30'),false);
 assert.equal(matchesRecurringClosure(winter,'2026-10-01'),true);
 assert.equal(matchesRecurringClosure(winter,'2026-12-29'),true);
 assert.equal(matchesRecurringClosure(winter,'2027-01-01'),true);
 assert.equal(matchesRecurringClosure(winter,'2027-04-15'),true);
 assert.equal(matchesRecurringClosure(winter,'2027-04-16'),false);
 assert.equal(matchesRecurringClosure(summer,'2027-07-16'),true);
 assert.equal(matchesRecurringClosure(summer,'2027-09-16'),false);
 // 2027-04-14 is Wednesday; 2027-04-15 is Thursday.
 assert.equal(matchesRecurringClosure(wednesdays,'2027-04-14'),true);
 assert.equal(matchesRecurringClosure(wednesdays,'2027-04-15'),false);
 assert.equal(matchesRecurringClosure(leapDay,'2028-02-29'),true);
 assert.equal(matchesRecurringClosure(leapDay,'2027-02-28'),false);
 const combined={...sample,recurringClosures:[winter],availability:{active:true,reason:'Open in season.',checkedAt:'2026-12-29',reactivateAt:'2027-06-01T00:00:00-07:00',closureSchedules:[summer],sourceUrls:['https://example.gov/park']}};
 // 1. Both include now -> inactive.
 assert.equal(availabilityFor(combined,'2027-02-01T12:00:00-08:00').active,false);
 // 2. reactivateAt is in the future, no recurring closure includes now -> inactive.
 assert.equal(availabilityFor(combined,'2027-05-01T12:00:00-07:00').active,false);
 // 3. reactivateAt is in the past, recurring schedule DOES include now -> inactive.
 const summerClosed=availabilityFor(combined,'2027-08-01T12:00:00-07:00');
 assert.equal(summerClosed.active,false);
 assert.equal(summerClosed.reason,'Summer seasonal closure.');
 // 4. reactivateAt is in the past, NO schedule includes now -> active.
 const open=availabilityFor(combined,'2027-06-15T12:00:00-07:00');
 assert.equal(open.active,true);
 assert.equal(open.reason,'Open in season.');
 // Existing corpus validation also covers optional recurringClosures and reactivateAt.
 for(const spot of records){
  for(const c of spot.recurringClosures??[]){
   assert.ok((c.startMonthDay?validMonthDay(c.startMonthDay):validCalendarAnchor(c.startAnchor))&&(c.throughMonthDay?validMonthDay(c.throughMonthDay):validCalendarAnchor(c.throughAnchor))&&c.reason.trim(),spot.id+' recurring closure');
   assert.ok((c.sourceIds?.length??0)>0||(c.sourceUrls?.length??0)>0,spot.id+' recurring closure missing source citation');
   for(const id of c.sourceIds??[])assert.ok(spot.sources.some(s=>s.id===id&&s.url),spot.id+' recurring source '+id);
  }
  for(const c of spot.availability?.closureSchedules??[]){
   assert.ok((c.startMonthDay?validMonthDay(c.startMonthDay):validCalendarAnchor(c.startAnchor))&&(c.throughMonthDay?validMonthDay(c.throughMonthDay):validCalendarAnchor(c.throughAnchor))&&c.reason.trim(),spot.id+' closure schedule');
   for(const id of c.sourceIds??[])assert.ok(spot.sources.some(s=>s.id===id&&s.url),spot.id+' closure schedule source '+id);
  }
  if(spot.availability?.reactivateAt){
   assert.ok(validSeasonDate(spot.availability.reactivateAt)||validOffsetTimestamp(spot.availability.reactivateAt),spot.id+' reactivateAt');
  }
 }
});

test('floating weekday anchors cover WA/OR rules, year crossings, leap clamping, previews, transitions, and future inactiveFrom',()=>{
 const memorialRule:RecurringClosure={
  startAnchor:{month:4,weekday:6,occurrence:4,offsetDays:-1},
  throughAnchor:{month:5,weekday:1,occurrence:'last',offsetDays:-3},
  reason:'Closed from day before fourth Saturday in April until Memorial Day weekend.',
  checkedAt:'2026-12-29',
  sourceUrls:['https://example.gov/park'],
 };
 assert.deepEqual(resolveRecurringClosureWindow(memorialRule,2027),{from:'2027-04-23',through:'2027-05-28'});
 assert.deepEqual(resolveRecurringClosureWindow(memorialRule,2028),{from:'2028-04-21',through:'2028-05-26'});
 assert.equal(matchesRecurringClosure(memorialRule,'2027-04-22'),false);
 assert.equal(matchesRecurringClosure(memorialRule,'2027-04-23'),true);
 assert.equal(matchesRecurringClosure(memorialRule,'2027-05-28'),true);
 assert.equal(matchesRecurringClosure(memorialRule,'2027-05-29'),false);
 assert.equal(nextRecurringReopenDate(memorialRule,'2027-05-01'),'2027-05-29');
 assert.equal(previewRecurringClosureYears(memorialRule,[2027,2028]),'2027: Apr 23 through May 28 · 2028: Apr 21 through May 26');
 assert.equal(formatCalendarAnchor(memorialRule.startAnchor!),'day before 4th Sat in Apr');
 assert.equal(formatCalendarAnchor(memorialRule.throughAnchor!),'3 days before last Mon in May');
 assert.equal(formatRecurringClosureWindow(memorialRule),'day before 4th Sat in Apr through 3 days before last Mon in May annually');
 assert.equal(formatActiveSeasonalSummary(memorialRule,'2027-05-01'),'Apr 23 through May 28, 2027 · Reopens May 29, 2027');

 // REV-09: overlapping recurring closure defers timed reopen summary past the recurring window.
 const winterSchedule:RecurringClosure={startMonthDay:'11-01',throughMonthDay:'03-31',reason:'Winter closure.',checkedAt:'2026-12-29'};
 assert.equal(
  formatTimedReopenSummary('2027-01-15T08:00:00-08:00',[winterSchedule],Date.parse('2026-12-29T18:00:00-08:00'),'2026-12-29'),
  'Reopens Apr 1, 2027',
 );
 assert.equal(
  formatTimedReopenSummary('2027-04-16T08:00:00-07:00',[winterSchedule],Date.parse('2026-12-29T18:00:00-08:00'),'2026-12-29'),
  'Reopens Apr 16, 2027 at 8:00 a.m. PT',
 );

 // REV-01: future inactiveFrom with active:true stays open with activeReason until inactiveFrom arrives.
 const futureClosureSpot={
  ...sample,
  availability:{
   active:true,
   reason:'Bridge replacement closes park and bank.',
   activeReason:'Open until the bridge closure starts March 1.',
   checkedAt:'2026-12-29',
   inactiveFrom:'2027-03-01',
   sourceUrls:['https://example.gov/park'],
  },
 };
 assert.deepEqual(
  {active:availabilityFor(futureClosureSpot,'2027-02-28').active,reason:availabilityFor(futureClosureSpot,'2027-02-28').reason},
  {active:true,reason:'Open until the bridge closure starts March 1.'},
 );
 assert.deepEqual(
  {active:availabilityFor(futureClosureSpot,'2027-03-01').active,reason:availabilityFor(futureClosureSpot,'2027-03-01').reason},
  {active:false,reason:'Bridge replacement closes park and bank.'},
 );

 const dranoWednesdays:RecurringClosure={
  startAnchor:{month:4,weekday:3,occurrence:2},
  throughMonthDay:'06-30',
  daysOfWeek:[3],
  reason:'Closed Wednesdays.',
  checkedAt:'2026-12-29',
 };
 // 2027-04-14 is the 2nd Wednesday in April 2027.
 assert.equal(matchesRecurringClosure(dranoWednesdays,'2027-04-07'),false);
 assert.equal(matchesRecurringClosure(dranoWednesdays,'2027-04-14'),true);
 assert.equal(matchesRecurringClosure(dranoWednesdays,'2027-04-15'),false);
 assert.equal(nextRecurringReopenDate(dranoWednesdays,'2027-04-14'),'2027-04-15');

 const thanksgiving:RecurringClosure={
  startAnchor:{month:11,weekday:4,occurrence:4},
  throughAnchor:{month:11,weekday:4,occurrence:4},
  reason:'Closed Thanksgiving Day.',
  checkedAt:'2026-12-29',
 };
 assert.deepEqual(resolveRecurringClosureWindow(thanksgiving,2027),{from:'2027-11-25',through:'2027-11-25'});
 assert.equal(matchesRecurringClosure(thanksgiving,'2027-11-25'),true);
 assert.equal(matchesRecurringClosure(thanksgiving,'2027-11-26'),false);

 const pacifiCorpWrap:RecurringClosure={
  startAnchor:{month:9,weekday:1,occurrence:1},
  throughAnchor:{month:5,weekday:1,occurrence:'last',offsetDays:-4},
  reason:'Closed Labor Day through Thursday before Memorial Day.',
  checkedAt:'2026-12-29',
 };
 assert.deepEqual(resolveRecurringClosureWindow(pacifiCorpWrap,2026),{from:'2026-09-07',through:'2027-05-27'});
 assert.equal(matchesRecurringClosure(pacifiCorpWrap,'2027-05-27'),true);
 assert.equal(matchesRecurringClosure(pacifiCorpWrap,'2027-05-28'),false);

 // Negative offset from 1st Sunday in Jan pushes into Dec of the prior calendar year.
 const janOffset:RecurringClosure={
  startAnchor:{month:1,weekday:0,occurrence:1,offsetDays:-3},
  throughMonthDay:'01-15',
  wrapsYear:false,
  reason:'New Year offset closure.',
  checkedAt:'2026-12-29',
 };
 // 2027-01-03 is 1st Sun in Jan 2027; -3 days is 2026-12-31.
 assert.equal(matchesRecurringClosure(janOffset,'2026-12-31'),true);
 assert.equal(matchesRecurringClosure(janOffset,'2026-12-30'),false);

 // Positive offset from 4th Thu in Dec pushes into Jan of the next calendar year.
 const decOffset:RecurringClosure={
  startMonthDay:'12-20',
  throughAnchor:{month:12,weekday:4,occurrence:4,offsetDays:7},
  wrapsYear:false,
  reason:'Late December offset closure.',
  checkedAt:'2026-12-29',
 };
 // 2026-12-24 is 4th Thu in Dec 2026; +7 days is 2026-12-31; 2027-12-23 + 7 is 2027-12-30.
 // Use 2028: 4th Thu in Dec 2028 is 2028-12-28; +7 days is 2029-01-04.
 assert.equal(matchesRecurringClosure(decOffset,'2029-01-04'),true);
 assert.equal(matchesRecurringClosure(decOffset,'2029-01-05'),false);

 // 02-29 clamps to 03-01 as start and 02-28 as through in non-leap years.
 const leapSpan:RecurringClosure={startMonthDay:'02-29',throughMonthDay:'03-10',reason:'March start in non-leap years.',checkedAt:'2026-12-29'};
 const leapEnd:RecurringClosure={startMonthDay:'02-01',throughMonthDay:'02-29',reason:'Ends Feb 28 in non-leap years.',checkedAt:'2026-12-29'};
 assert.deepEqual(resolveRecurringClosureWindow(leapSpan,2027),{from:'2027-03-01',through:'2027-03-10'});
 assert.deepEqual(resolveRecurringClosureWindow(leapEnd,2027),{from:'2027-02-01',through:'2027-02-28'});
 assert.deepEqual(resolveRecurringClosureWindow(leapEnd,2028),{from:'2028-02-01',through:'2028-02-29'});

 // DEF-07: expired reactivateAt keeps a future inactiveFrom date intact until that date passes.
 const withFutureInactive={
  ...sample,
  availability:{
   active:false,
   reason:'Closed for dock work.',
   activeReason:'Open until the fall road project starts.',
   checkedAt:'2026-12-29',
   reactivateAt:'2027-04-01T08:00-07:00',
   inactiveFrom:'2027-09-01',
   sourceUrls:['https://example.gov/park'],
  },
 };
 const reopenedBeforeFall=availabilityFor(withFutureInactive,'2027-05-01T12:00-07:00');
 assert.equal(reopenedBeforeFall.active,true);
 assert.equal(reopenedBeforeFall.reason,'Open until the fall road project starts.');
 assert.equal(reopenedBeforeFall.inactiveFrom,'2027-09-01');
 const closedInFall=availabilityFor(withFutureInactive,'2027-09-01T12:00-07:00');
 assert.equal(closedInFall.active,false);

 // nextAvailabilityTransitionMs picks the earlier of reactivateAt and Pacific midnight.
 const beforeNoon=Date.parse('2027-04-01T07:30-07:00');
 assert.equal(nextAvailabilityTransitionMs([withFutureInactive],beforeNoon),Date.parse('2027-04-01T08:00-07:00'));
 const noTransition=nextAvailabilityTransitionMs([sample],beforeNoon);
 assert.equal(noTransition,null);
 const midnightSpot={...sample,recurringClosures:[memorialRule]};
 assert.equal(nextAvailabilityTransitionMs([midnightSpot],Date.parse('2027-04-22T15:00-07:00')),Date.parse('2027-04-23T00:00-07:00'));
});
