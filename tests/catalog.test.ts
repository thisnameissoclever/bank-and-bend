import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicSpot,publicVisitorSpot} from '../lib/public-research.ts';
import {WEIGHTS,WEIGHTS_REVISION,scoresFor,overall,filterSpots,clearedFilters,availabilityFor} from '../lib/model.ts';
import type {Spot} from '../lib/model.ts';
import {createCatalogFiles,createCatalogShards,sha256} from '../lib/catalog-files.ts';
import {reconstructCatalog,catalogShard} from '../lib/catalog.ts';
import type {CatalogInput,CatalogList} from '../lib/catalog.ts';
const spots=(JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[]).map(publicSpot);
const input:CatalogInput={spots,availabilityRecords:{[spots[0].id]:{active:false,reason:'Temporary closure',checkedAt:'2026-12-22',sourceUrls:[],revision:2},orphan:{active:false,reason:'Removed',checkedAt:'2026-12-22',sourceUrls:[],revision:1}},availabilityRevision:2,weights:WEIGHTS,weightsRevision:WEIGHTS_REVISION,checkedAt:'2026-12-22'};
const parse=(body:string)=>JSON.parse(body) as CatalogList;
test('round trip preserves public data, scores, filters and live overrides',async()=>{
 const files=createCatalogFiles(input), list=parse(files.list.body);
 // Keep CATALOG_VERSION = 1 compatible with installed mobile apps per ADR 0003 until a v2 schema shards stocking.
 // Four million bytes stays below Vercel's 4.5 MB uncompressed response limit and matches the detail-shard ceiling below.
 assert.ok(Buffer.byteLength(files.list.body)<4_000_000);
 for(const spot of list.spots){
  for(const key of ['accessAudit','privacyReview','waterQuality']) assert.equal(Object.hasOwn(spot,key),false,`${key} must be stored in a detail part`);
  assert.equal(Object.hasOwn(spot,'visualVerification'),true);
 }
 for(const shard of files.shards)assert.ok(Buffer.byteLength(shard.body)<4_000_000);
 const result=await reconstructCatalog(list,files.shards.map(s=>s.body),sha256);
 assert.deepEqual(result.spots,spots.map(publicVisitorSpot));
 assert.ok(result.spots.every(spot=>!spot.availability||!('internalNote' in spot.availability)));
 assert.equal(list.availabilityRecords.orphan,undefined);
 assert.equal(result.effectiveSpots[0].availability?.reason,'Temporary closure');
 assert.deepEqual(availabilityFor(result.effectiveSpots[0]),availabilityFor({...spots[0],availability:input.availabilityRecords[spots[0].id]}));
 for(let i=0;i<spots.length;i++){assert.deepEqual(scoresFor(result.spots[i]),scoresFor(spots[i]));assert.equal(overall(result.spots[i]),overall(spots[i]));assert.equal(result.spots[i].history.visited,false);assert.equal(result.spots[i].history.notes,'');assert.equal(result.spots[i].driveMinutes,null);}
 for(const query of ['', 'river', 'trout']) assert.deepEqual(filterSpots(result.spots,{...clearedFilters(),query},{}).map(s=>s.id),filterSpots(spots,{...clearedFilters(),query},{}).map(s=>s.id));
});
test('parts are paired and missing, altered or duplicate data is rejected',async()=>{
 const files=createCatalogFiles(input), list=parse(files.list.body), bodies=files.shards.map(s=>s.body);
 await assert.rejects(reconstructCatalog(list,bodies.slice(1),sha256));
 const altered=[...bodies]; altered[0]+=' '; await assert.rejects(reconstructCatalog(list,altered,sha256));
 const index=catalogShard(spots[0].id), part=JSON.parse(bodies[index]);part.entries.push(part.entries[0]);const duplicate=[...bodies];duplicate[index]=JSON.stringify(part);const tags=[...list.detailTags];tags[index]=sha256(duplicate[index]);
 await assert.rejects(reconstructCatalog({...list,detailTags:tags},duplicate,sha256));
 await assert.rejects(reconstructCatalog({...list,version:2 as 1},bodies,sha256));
});
test('rejects incomplete or malformed detail even when its hash matches',async()=>{
 const files=createCatalogFiles(input), index=catalogShard(spots[0].id);
 const mutations:((entry:any)=>void)[]=[
  entry=>{for(const key of Object.keys(entry))if(key!=='id')delete entry[key];},
  entry=>{entry.accessNotes=3;}, entry=>{entry.sources=[{id:'source'}];},
  entry=>{entry.unknowns=[null];}, entry=>{entry.researchLog={};},
  entry=>{delete entry.scoreReasons.seclusion;}, entry=>{entry.accessAudit={findings:null};},
  entry=>{entry.privacyReview={limitations:[]};}, entry=>{entry.waterQuality={sourceIds:[]};},
 ];
 for(const mutate of mutations){
  const list=parse(files.list.body), bodies=files.shards.map(s=>s.body), part=JSON.parse(bodies[index]);
  mutate(part.entries.find((entry:{id:string})=>entry.id===spots[0].id));
  bodies[index]=JSON.stringify(part);list.detailTags[index]=sha256(bodies[index]);
  await assert.rejects(reconstructCatalog(list,bodies,sha256),/Invalid catalog detail fields/);
 }
});
test('accepts absent optional detail fields',async()=>{
 const clean={...spots[0]};
 for(const key of ['fishingBackground','overallReason','ratingBasis','updateProtocol','accessAudit','privacyReview','waterQuality'] as const)delete clean[key];
 const files=createCatalogFiles({...input,spots:[clean]});
 assert.deepEqual((await reconstructCatalog(parse(files.list.body),files.shards.map(s=>s.body),sha256)).spots,[publicVisitorSpot(clean)]);
});
test('accepts validated legacy detail fields stored in summaries',async()=>{
 const files=createCatalogFiles({...input,spots:[spots[0]]}), list=parse(files.list.body);
 const index=catalogShard(spots[0].id), bodies=files.shards.map(s=>s.body), part=JSON.parse(bodies[index]);
 for(const key of ['accessAudit','privacyReview','waterQuality']){
  if(Object.hasOwn(part.entries[0],key)){(list.spots[0] as any)[key]=part.entries[0][key];delete part.entries[0][key];}
 }
 bodies[index]=JSON.stringify(part);list.detailTags[index]=sha256(bodies[index]);
 assert.deepEqual((await reconstructCatalog(list,bodies,sha256)).spots,[publicVisitorSpot(spots[0])]);
 (list.spots[0] as any).accessAudit={status:'supported'};
 await assert.rejects(reconstructCatalog(list,bodies,sha256),/Invalid catalog detail fields/);
});
test('static detail tags change only for the affected shard',()=>{
 const original=createCatalogShards(spots), changed=[...spots];changed[0]={...spots[0],description:spots[0].description+' update'};
 const updated=createCatalogShards(changed);
 for(let i=0;i<original.length;i++)assert.equal(original[i].tag===updated[i].tag,i!==catalogShard(spots[0].id));
 const live=createCatalogFiles({...input,availabilityRevision:3},original);assert.deepEqual(live.shards,original);assert.notEqual(live.list.tag,createCatalogFiles(input,original).list.tag);
});
test('verifiedShards cache reuses unchanged part bodies and rejects corrupted bodies with the same tag',async()=>{
 const files=createCatalogFiles(input), list=parse(files.list.body), bodies=files.shards.map(s=>s.body);
 const verifiedShards=new Map<string,{shard:number;body:string;entries:any[]}>();
 let hashCalls=0;
 const countingHash=(body:string)=>{hashCalls++;return sha256(body);};
 await reconstructCatalog(list,bodies,countingHash,verifiedShards);
 assert.equal(hashCalls,32);
 hashCalls=0;
 await reconstructCatalog(list,bodies,countingHash,verifiedShards);
 assert.equal(hashCalls,0);
 const corrupted=[...bodies];
 corrupted[0]=corrupted[0]+' ';
 await assert.rejects(reconstructCatalog(list,corrupted,countingHash,verifiedShards),/Catalog part tag mismatch/);
 assert.equal(hashCalls,1);
});
