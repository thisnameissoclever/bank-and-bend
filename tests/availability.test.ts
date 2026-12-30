import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availabilitySchema,availabilityWriteSchema,calendarAnchorSchema,interactiveAvailabilitySchema,interactiveAvailabilityWriteSchema,canEditAvailability,AvailabilityPermissionError} from '../lib/availability.ts';
import {createAvailabilityStore} from '../lib/availability-store.ts';

const input={active:false,reason:'Access road is closed.',checkedAt:'2026-10-24',nextReviewAt:'2026-10-31',sourceUrls:['https://example.gov/closures']};
test('availability editing requires the configured owner, including before storage access',async()=>{
 assert.equal(canEditAvailability('owner','owner'),true);
 for(const [user,owner] of [[null,'owner'],['visitor','owner'],['owner',undefined],['owner',''],[' ',' ']] as const){
  assert.equal(canEditAvailability(user,owner),false);
  await assert.rejects(createAvailabilityStore(undefined,owner).save(user,'lake',input,0),AvailabilityPermissionError);
 }
});

test('availability validates dates, public source URLs and the complete write shape',()=>{
 assert.deepEqual(availabilitySchema.parse({...input,inactiveFrom:'2026-11-01'}),{...input,inactiveFrom:'2026-11-01'});
 const {nextReviewAt:_cleared,...withoutReview}=input;
 void _cleared;
 assert.deepEqual(availabilitySchema.parse({...input,reactivateAt:null,nextReviewAt:'',activeReason:'   ',internalNote:''}),withoutReview);
 const schedule={startMonthDay:'10-01',throughMonthDay:'04-15',daysOfWeek:[3,0,3],reason:'Closed seasonally.',checkedAt:'2026-12-29',internalNote:'Check annual regs each September at example.gov/regs.',sourceUrls:['https://example.gov/regs']};
 const parsed=availabilitySchema.parse({...input,activeReason:'Park open daily.',reactivateAt:'2027-04-16T08:00-07:00',closureSchedules:[schedule],internalNote:'Closed for dock maintenance. Recheck example.gov/status.'});
 assert.equal(parsed.reactivateAt,'2027-04-16T08:00-07:00');
 assert.equal(parsed.activeReason,'Park open daily.');
 assert.equal(parsed.internalNote,'Closed for dock maintenance. Recheck example.gov/status.');
 assert.deepEqual(parsed.closureSchedules?.[0].daysOfWeek,[0,3]);
 for(const invalid of [
  {...input,checkedAt:'2026-02-31'},
  {...input,nextReviewAt:'2026-10-01'},
  {...input,sourceUrls:['javascript:alert(1)']},
  {...input,sourceUrls:['not a URL']},
  {...input,sourceUrls:['https://secret:password@example.gov/']},
  {...input,active:'false'},
  {...input,reason:' '},
  {...input,revision:4},
  {...input,inactiveFrom:'tomorrow'},
  {...input,inactiveFrom:'2026-11-01T00:00:00Z'},
  {...input,reactivateAt:'2027-02-29'},
  {...input,reactivateAt:'2027-04-16T08:00:00'},
  {...input,activeReason:'ok'},
  {...input,internalNote:'no'},
  {...input,closureSchedules:[{...schedule,startMonthDay:'02-30'}]},
  {...input,closureSchedules:[{...schedule,daysOfWeek:[]}]},
  {...input,closureSchedules:[{...schedule,daysOfWeek:[7]}]},
  {...input,closureSchedules:[{...schedule,opens:'06:00',closes:'20:00'}]},
  {...input,closureSchedules:[{...schedule,startTime:'20:00'}]},
 ])assert.equal(availabilitySchema.safeParse(invalid).success,false,JSON.stringify(invalid));
 assert.equal(availabilityWriteSchema.safeParse({spotId:'lake',expectedRevision:-1,availability:input}).success,false);
 assert.equal(availabilityWriteSchema.safeParse({spotId:'lake',expectedRevision:0,availability:input,actorId:'owner'}).success,false);
});

test('floating anchors, DEF-01, DEF-04, and interactive reviewer-note rules validate strictly',()=>{
 assert.deepEqual(calendarAnchorSchema.parse({month:5,weekday:1,occurrence:'last',offsetDays:-3}),{month:5,weekday:1,occurrence:'last',offsetDays:-3});
 assert.equal(calendarAnchorSchema.safeParse({month:5,weekday:1,occurrence:5}).success,false);
 assert.equal(calendarAnchorSchema.safeParse({month:5,weekday:1,occurrence:1,offsetDays:-8}).success,false);
 assert.equal(calendarAnchorSchema.safeParse({month:5,weekday:1,occurrence:1,offsetDays:8}).success,false);

 const baseSchedule={
  reason:'Seasonal closure.',
  checkedAt:'2026-12-29',
  internalNote:'Check WDFW emergency regulations page before opening day.',
  sourceUrls:['https://example.gov/regs'],
 };
 // Valid floating anchors and explicit same-month wrapsYear.
 assert.equal(availabilitySchema.safeParse({
  ...input,
  closureSchedules:[{
   ...baseSchedule,
   startAnchor:{month:4,weekday:6,occurrence:4,offsetDays:-1},
   throughAnchor:{month:5,weekday:1,occurrence:'last',offsetDays:-3},
  }],
 }).success,true);
 assert.equal(availabilitySchema.safeParse({
  ...input,
  closureSchedules:[{
   ...baseSchedule,
   startAnchor:{month:4,weekday:1,occurrence:1},
   throughAnchor:{month:4,weekday:5,occurrence:4},
   wrapsYear:false,
  }],
 }).success,true);
 // Invalid XOR boundaries, missing wrapsYear on same-month anchors, mismatched single-day daysOfWeek.
 for(const badSchedule of [
  {...baseSchedule,startMonthDay:'04-01',startAnchor:{month:4,weekday:6,occurrence:4},throughMonthDay:'05-01'},
  {...baseSchedule,throughMonthDay:'05-01',throughAnchor:{month:5,weekday:1,occurrence:'last'},startMonthDay:'04-01'},
  {...baseSchedule,startMonthDay:'04-01'},
  {...baseSchedule,startAnchor:{month:4,weekday:1,occurrence:1},throughAnchor:{month:4,weekday:5,occurrence:4}},
  {...baseSchedule,startAnchor:{month:11,weekday:4,occurrence:4},throughAnchor:{month:11,weekday:4,occurrence:4},daysOfWeek:[3]},
  // REV-05: inverted fixed and same-month anchor ranges with wrapsYear:false never match any date.
  {...baseSchedule,startMonthDay:'05-01',throughMonthDay:'04-01',wrapsYear:false},
  {...baseSchedule,startAnchor:{month:4,weekday:5,occurrence:4},throughAnchor:{month:4,weekday:1,occurrence:1},wrapsYear:false},
 ]){
  assert.equal(availabilitySchema.safeParse({...input,closureSchedules:[badSchedule]}).success,false,JSON.stringify(badSchedule));
 }

 // DEF-04: compare nextReviewAt against checkedAt in Pacific calendar days across offsets.
 assert.equal(availabilitySchema.safeParse({...input,checkedAt:'2026-12-29T23:00-08:00',nextReviewAt:'2026-12-29'}).success,true);
 assert.equal(availabilitySchema.safeParse({...input,checkedAt:'2026-12-30T02:00Z',nextReviewAt:'2026-12-29'}).success,true);
 assert.equal(availabilitySchema.safeParse({...input,checkedAt:'2026-12-30T10:00Z',nextReviewAt:'2026-12-29'}).success,false);

 // DEF-01: reject active:true with reactivateAt, and reactivateAt <= inactiveFrom.
 assert.equal(availabilitySchema.safeParse({...input,active:true,reactivateAt:'2027-04-16T08:00-07:00'}).success,false);
 assert.equal(availabilitySchema.safeParse({...input,inactiveFrom:'2027-04-16',reactivateAt:'2027-04-16T00:00-07:00'}).success,false);
 assert.equal(availabilitySchema.safeParse({...input,inactiveFrom:'2027-04-16',reactivateAt:'2027-04-15T12:00-07:00'}).success,false);

 // Interactive writes require internalNote >= 10 chars on deactivations/schedules and reactivateAt > checkedAt.
 assert.equal(interactiveAvailabilitySchema.safeParse({...input,internalNote:'too short'}).success,false);
 assert.equal(interactiveAvailabilitySchema.safeParse({...input,internalNote:'Closed for maintenance. Check park alerts page.'}).success,true);
 assert.equal(interactiveAvailabilitySchema.safeParse({...input,checkedAt:'2026-12-29T12:00-08:00',reactivateAt:'2026-12-29T11:00-08:00',internalNote:'Closed for maintenance. Check park alerts page.'}).success,false);
 assert.equal(interactiveAvailabilitySchema.safeParse({...input,active:true,reason:'Open.',closureSchedules:[{...baseSchedule,internalNote:'short'}]}).success,false);
 assert.equal(interactiveAvailabilityWriteSchema.safeParse({spotId:'lake',expectedRevision:0,availability:{...input,internalNote:'Closed for maintenance. Check park alerts page.'}}).success,true);
 assert.equal(interactiveAvailabilityWriteSchema.safeParse({spotId:'lake',expectedRevision:0,availability:input}).success,false);
});
