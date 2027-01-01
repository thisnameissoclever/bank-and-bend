import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicResearch,publicSpot,publicText,publicVisitorAvailability,publicVisitorSpot} from '../lib/public-research.ts';
import {recordFor,filterSpots,clearedFilters} from '../lib/model.ts';
import type {Spot,Journal} from '../lib/model.ts';
const raw=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
test('public locations have no owner visit history or travel baseline',()=>{
 const published=raw.map(publicSpot);
 for(const spot of published){
  assert.deepEqual(spot.history,{visited:false,notes:''});
  assert.equal(spot.driveMinutes,null);
  assert.equal('driveTimeBasis' in spot,false);
  assert.equal(recordFor(spot,{}).visited,false);
  assert.equal(spot.id,raw.find(s=>s.id===spot.id)!.id);
 }
 assert.equal(filterSpots(published,{...clearedFilters(),drive:15},{}).length,published.length);
 assert.ok(raw.every(s=>!s.history.visited),'Public source contains no visit history');
});
test('configured private names are removed without changing source URLs',()=>{
 assert.equal(publicText("Alex's visit: Alex found no bites.",'Alex Example','HomeTown'),"an angler's visit: an angler found no bites.");
 assert.equal(publicText("Alexandria Lake",'Alex Example','HomeTown'),"Alexandria Lake");
 assert.equal(publicText('https://example.org/hometown-moorage','Alex Example','HomeTown'),'https://example.org/hometown-moorage');
 assert.equal(publicText('https://www.google.com/maps/dir/HomeTown/pond','Alex Example','HomeTown'),'https://www.google.com/maps');
});
test('the download and /api/corpus keep the research log',()=>{
 const spot=raw.find(s=>s.researchLog.length)!;
 assert.ok(publicSpot(spot).researchLog.length);
});
test('publicResearch scrubs private names and origins inside internalNote fields',()=>{
 const prevName=process.env.RESEARCH_PRIVATE_NAME,prevOrigin=process.env.RESEARCH_PRIVATE_ORIGIN;
 process.env.RESEARCH_PRIVATE_NAME='Alex Example';
 process.env.RESEARCH_PRIVATE_ORIGIN='HomeTown';
 try{
  const scrubbed=publicResearch({internalNote:"Alex's check from HomeTown: recheck county page."});
  assert.equal(scrubbed.internalNote,"an angler's check from the former travel origin: recheck county page.");
 }finally{
  if(prevName===undefined)delete process.env.RESEARCH_PRIVATE_NAME;else process.env.RESEARCH_PRIVATE_NAME=prevName;
  if(prevOrigin===undefined)delete process.env.RESEARCH_PRIVATE_ORIGIN;else process.env.RESEARCH_PRIVATE_ORIGIN=prevOrigin;
 }
});

test('publicVisitorAvailability and publicVisitorSpot strip internalNote while publicSpot preserves scrubbed notes',()=>{
 const prevName=process.env.RESEARCH_PRIVATE_NAME;
 process.env.RESEARCH_PRIVATE_NAME='Alex Example';
 try{
  const base=raw[0];
  const withNotes:Spot={
   ...base,
   availability:{
    active:false,
    reason:'Closed for dock maintenance.',
    checkedAt:'2026-12-29',
    internalNote:"Alex's note: recheck park alerts.",
    closureSchedules:[{
     startMonthDay:'11-01',
     throughMonthDay:'03-31',
     reason:'Winter closure.',
     checkedAt:'2026-12-29',
     internalNote:'Schedule reviewer note.',
    }],
    sourceUrls:['https://example.gov/park'],
   },
   scheduledClosures:[{from:'2026-12-20',through:'2027-01-01',checkedAt:'2026-12-29',reason:'Holiday closure.',internalNote:'Fixed note.',sourceIds:[]}],
   recurringClosures:[{startMonthDay:'10-01',throughMonthDay:'04-15',checkedAt:'2026-12-29',reason:'Seasonal closure.',internalNote:'Recurring note.'}],
  };
  const adminCopy=publicSpot(withNotes);
  assert.equal(adminCopy.availability?.internalNote,"an angler's note: recheck park alerts.");
  assert.equal(adminCopy.availability?.closureSchedules?.[0].internalNote,'Schedule reviewer note.');
  assert.equal(adminCopy.scheduledClosures?.[0].internalNote,'Fixed note.');
  assert.equal(adminCopy.recurringClosures?.[0].internalNote,'Recurring note.');

  const visitorAvail=publicVisitorAvailability(withNotes.availability!);
  assert.equal('internalNote' in visitorAvail,false);
  assert.equal('internalNote' in visitorAvail.closureSchedules![0],false);

  const visitorSpot=publicVisitorSpot(adminCopy);
  assert.equal('internalNote' in visitorSpot.availability!,false);
  assert.equal('internalNote' in visitorSpot.availability!.closureSchedules![0],false);
  assert.equal('internalNote' in visitorSpot.scheduledClosures![0],false);
  assert.equal('internalNote' in visitorSpot.recurringClosures![0],false);
 }finally{
  if(prevName===undefined)delete process.env.RESEARCH_PRIVATE_NAME;else process.env.RESEARCH_PRIVATE_NAME=prevName;
 }
});

test('publicSpot removes driveTimeBasis without mutating frozen input when redaction env vars are unset',()=>{
 const prevName=process.env.RESEARCH_PRIVATE_NAME,prevOrigin=process.env.RESEARCH_PRIVATE_ORIGIN;
 delete process.env.RESEARCH_PRIVATE_NAME;
 delete process.env.RESEARCH_PRIVATE_ORIGIN;
 try{
  const frozen=Object.freeze({...raw[0],driveTimeBasis:'legacy'}) as Spot&{driveTimeBasis?:string};
  const result=publicSpot(frozen);
  assert.equal('driveTimeBasis' in result,false);
  assert.equal(frozen.driveTimeBasis,'legacy');
 }finally{
  if(prevName===undefined)delete process.env.RESEARCH_PRIVATE_NAME;else process.env.RESEARCH_PRIVATE_NAME=prevName;
  if(prevOrigin===undefined)delete process.env.RESEARCH_PRIVATE_ORIGIN;else process.env.RESEARCH_PRIVATE_ORIGIN=prevOrigin;
 }
});
