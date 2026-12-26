import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import postgres from 'postgres';
import type {Database,Statement,DatabaseResult} from '../lib/database.ts';
import {saveFavorite} from '../lib/favorite-store.ts';
import {createScoringStore} from '../lib/scoring-settings.ts';
import {createAvailabilityStore} from '../lib/availability-store.ts';
import {guardedPreferenceWriteSql,preferenceWriteSql} from '../lib/preference-storage.ts';
import {RETIRE_SPECIES_PREFERENCES} from '../lib/retired-score-storage.ts';
import {WEIGHTS,WEIGHTS_REVISION,FIT_KEYS,clearedFilters,overall} from '../lib/model.ts';
import type {ScoreWeights,Spot} from '../lib/model.ts';
import {resolvePersonalScoring,savePersonalScoring} from '../lib/personal-scoring.ts';
import {safeReturnPath} from '../lib/auth/return-path.ts';
import {createAccountProfileStore} from '../lib/account-profile.ts';

import {publicSpot} from '../lib/public-research.ts';
import {createCatalogVersions} from '../lib/catalog-server.ts';
import {catalogResponse} from '../lib/catalog-http.ts';
import {sha256} from '../lib/catalog-files.ts';
import {liveSeed} from '../scripts/build-mobile-seed.ts';
import {createCatalogCache} from '../mobile/src/catalog-cache.ts';

async function database(){
 const pg=new PGlite();
 await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
 await pg.exec(readFileSync(new URL('../db/001-initial.sql',import.meta.url),'utf8'));
 let rejectAudit=false;
 class Query implements Statement {
  values:unknown[]=[];sql:string;
  constructor(sql:string){this.sql=sql;}
  bind(...values:unknown[]){this.values=values;return this;}
  async run():Promise<DatabaseResult>{const r=await pg.query<Record<string,unknown>>(this.sql,this.values);return {results:r.rows,meta:{changes:r.affectedRows??0},success:true};}
  async all<T>(){return {results:(await this.run()).results as T[]};}
  async first<T>(){return (await this.all<T>()).results[0]??null;}
 }
 const db:Database={prepare(sql){return new Query(sql);},async batch(statements){return pg.transaction(async tx=>{const results:DatabaseResult[]=[];for(const s of statements){const q=s as Query;if(rejectAudit&&q.sql.startsWith('INSERT INTO availability_audit'))throw new Error('Audit unavailable');const r=await tx.query<Record<string,unknown>>(q.sql,q.values);results.push({results:r.rows,meta:{changes:r.affectedRows??0},success:true});}return results;});}};
 return {db,pg,rejectAudit(){rejectAudit=true;}};
}
/** PGlite's client passes a string bound to jsonb through unchanged, but the production driver JSON-encodes it.
 This database applies postgres.js's serializer for each server-reported parameter type before PGlite sees the value. */
async function driverDatabase(){
 const {db,pg}=await database();
 // postgres.js connects only when a query runs, so reading its serializers opens no socket.
 const client=postgres({host:'127.0.0.1',max:1});
 const {serializers}=client.options;
 await client.end();
 class Query implements Statement {
  values:unknown[]=[];sql:string;
  constructor(sql:string){this.sql=sql;}
  bind(...values:unknown[]){this.values=values;return this;}
  async encoded(){
   const {queryParams}=await pg.describeQuery(this.sql);
   return db.prepare(this.sql).bind(...this.values.map((value,i)=>value===null?null:serializers[queryParams[i].dataTypeID](value)));
  }
  async run(){return (await this.encoded()).run();}
  async all<T>(){return (await this.encoded()).all<T>();}
  async first<T>(){return (await this.encoded()).first<T>();}
 }
 // Describe every statement before the transaction opens: describing inside it would wait on PGlite's own lock.
 const driver:Database={prepare(sql){return new Query(sql);},async batch(statements){const encoded:Statement[]=[];for(const s of statements)encoded.push(await (s as Query).encoded());return db.batch(encoded);}};
 return {db:driver,pg};
}
test('mobile refresh receives live database availability through the catalog handler',async()=>{
 const {db,pg}=await database();
 try{
  const spot=publicSpot((JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[])[0]);
  const versions=createCatalogVersions([spot],()=>db,'owner');
  const paths:string[]=[],statuses:number[]=[];
  const fetcher:typeof fetch=async(input,init)=>{
   const request=new Request(input,init),parts=new URL(request.url).pathname.split('/');
   const file=parts.at(-1)!;paths.push(file);
   const response=await catalogResponse(request,parts.at(-2)!,file,versions);
   statuses.push(response.status);return response;
  };
  const seed=await liveSeed(fetcher);
  let saved=0;
  const cache=await createCatalogCache({seed,hash:sha256,fetch:fetcher,save:async()=>{saved++;}});
  await db.prepare('INSERT INTO personal_records VALUES($1,$2,$3,1,$4)').bind('private-owner',spot.id,JSON.stringify({notes:'private-note'}),'2026-11-02').run();
  await createAvailabilityStore(db,'owner').save('owner',spot.id,{active:false,reason:'The access road is closed.',checkedAt:'2026-11-02',nextReviewAt:'2026-11-09',sourceUrls:['https://example.gov/park']},0);
  paths.length=0;statuses.length=0;
  const updated=await cache.refresh();
  assert.equal(cache.status,'updated');assert.deepEqual(paths,['list']);assert.deepEqual(statuses,[200]);
  assert.equal(updated.list.availabilityRecords[spot.id].active,false);
  assert.equal(saved,1);assert.ok(!JSON.stringify(updated.files).includes('private-note'));assert.ok(!JSON.stringify(updated.files).includes('private-owner'));
  paths.length=0;statuses.length=0;
  await cache.refresh();assert.equal(cache.status,'unchanged');assert.deepEqual(paths,['list']);assert.deepEqual(statuses,[304]);assert.equal(saved,1);
 }finally{await pg.close();}
});
test('PostgreSQL favorites preserve comments and visits and isolate accounts',async()=>{
 const {db,pg}=await database();
 try{
 const initial={visited:true,rating:9,notes:'An existing comment',lastVisited:'2026-10-24',favorite:false};
 await db.prepare('INSERT INTO personal_records VALUES($1,$2,$3,3,$4)').bind('owner','lake',JSON.stringify(initial),'2026-10-24').run();
 assert.deepEqual((await saveFavorite(db,'owner','lake',true)).record,{...initial,favorite:true,revision:4});
 await saveFavorite(db,'other','lake',false);
 assert.equal((await db.prepare('SELECT COUNT(*)::int AS count FROM personal_records').first<{count:number}>())?.count,2);
 const stale=await db.prepare('UPDATE personal_records SET payload=$1 WHERE user_id=$2 AND spot_id=$3 AND revision=$4').bind('{}','owner','lake',3).run();assert.equal(stale.meta.changes,0);
 assert.deepEqual((await saveFavorite(db,'owner','lake',true)).record,{...initial,favorite:true,revision:4});
 assert.deepEqual((await saveFavorite(db,'owner','lake',false)).record,{...initial,favorite:false,revision:5});
 assert.deepEqual((await saveFavorite(db,'owner','lake',true,false,4)).record,{...initial,favorite:false,revision:5});
 assert.deepEqual((await saveFavorite(db,'owner','lake',true,false,0)).record,{...initial,favorite:false,revision:5});
 assert.deepEqual((await saveFavorite(db,'owner','lake',true,false,5)).record,{...initial,favorite:true,revision:6});
 assert.deepEqual((await saveFavorite(db,'owner','lake',true,false,6)).record,{...initial,favorite:true,revision:6});
 const added=await saveFavorite(db,'owner','new',true,true,0);
 assert.deepEqual(added.record,{visited:true,rating:null,notes:'',lastVisited:'',favorite:true,revision:1});
 assert.deepEqual((await saveFavorite(db,'owner','new',true,false,0)).record,added.record);
 await assert.rejects(saveFavorite(db,'owner','missing',true,false,2),{name:'FavoriteRevisionConflict'});
 assert.equal(await db.prepare('SELECT payload FROM personal_records WHERE user_id=$1 AND spot_id=$2').bind('owner','missing').first(),null);
 await assert.rejects(saveFavorite(db,'','lake',true),/Sign in/);
 }finally{await pg.close();}
});
test('favorite writes store booleans under the production driver encoding',async()=>{
 const {db,pg}=await driverDatabase();
 try{
 const initial={visited:true,rating:9,notes:'An existing comment',lastVisited:'2026-10-24',favorite:false};
 await db.prepare('INSERT INTO personal_records VALUES($1,$2,$3,3,$4)').bind('owner','lake',JSON.stringify(initial),'2026-10-24').run();
 const storedType=async(spot:string)=>(await pg.query<{type:string}>("SELECT jsonb_typeof(payload::jsonb->'favorite') AS type FROM personal_records WHERE user_id='owner' AND spot_id=$1",[spot])).rows[0].type;
 assert.deepEqual((await saveFavorite(db,'owner','lake',true,false,3)).record,{...initial,favorite:true,revision:4});
 assert.equal(await storedType('lake'),'boolean');
 assert.deepEqual((await saveFavorite(db,'owner','lake',false,false,4)).record,{...initial,favorite:false,revision:5});
 assert.equal(await storedType('lake'),'boolean');
 assert.deepEqual((await saveFavorite(db,'owner','lake',false,false,5)).record,{...initial,favorite:false,revision:5});
 assert.deepEqual((await saveFavorite(db,'owner','lake',true)).record,{...initial,favorite:true,revision:6});
 assert.equal(await storedType('lake'),'boolean');
 const added={visited:false,rating:null,notes:'',lastVisited:''};
 assert.deepEqual((await saveFavorite(db,'owner','unversioned',true)).record,{...added,favorite:true,revision:1});
 assert.equal(await storedType('unversioned'),'boolean');
 assert.deepEqual((await saveFavorite(db,'owner','new',false,false,0)).record,{...added,favorite:false,revision:1});
 assert.equal(await storedType('new'),'boolean');
 }finally{await pg.close();}
});
test('the string favorite repair restores booleans without changing revisions',async()=>{
 const {db,pg}=await database();
 try{
 const repair=readFileSync(new URL('../db/004-repair-string-favorites.sql',import.meta.url),'utf8');
 for(const [spot,favorite] of [['string-true','true'],['string-false','false'],['boolean-true',true],['boolean-false',false]] as const)
  await db.prepare('INSERT INTO personal_records VALUES($1,$2,$3,3,$4)').bind('owner',spot,JSON.stringify({notes:spot,favorite}),'2026-10-24').run();
 const read=async()=>(await pg.query<{spot_id:string;payload:string;revision:number;updated_at:string}>('SELECT spot_id,payload,revision,updated_at FROM personal_records ORDER BY spot_id')).rows;
 await pg.exec(repair);
 const repaired=await read();
 assert.deepEqual(repaired.map(row=>({...row,payload:JSON.parse(row.payload)})),[['boolean-false',false],['boolean-true',true],['string-false',false],['string-true',true]].map(([spot,favorite])=>({spot_id:spot,payload:{notes:spot,favorite},revision:3,updated_at:'2026-10-24'})));
 await pg.exec(repair);
 assert.deepEqual(await read(),repaired);
 }finally{await pg.close();}
});
test('PostgreSQL preference patches replace nested filters and retain other settings',async()=>{
 const {db,pg}=await database();try{
 const write=(user:string,patch:object)=>db.prepare(preferenceWriteSql(Object.keys(patch))).bind(user,JSON.stringify(patch)).run();
 await write('owner',{filters:{...clearedFilters(),query:'lake',minScores:{seclusion:9}},sort:'drive',mapLayer:'satellite'});
 await write('owner',{filters:clearedFilters()});await write('other',{sort:'name'});
 const row=await db.prepare('SELECT payload FROM preferences WHERE user_id=$1').bind('owner').first<{payload:string}>();
 assert.deepEqual(JSON.parse(row!.payload),{filters:clearedFilters(),sort:'drive',mapLayer:'satellite'});
 }finally{await pg.close();}
});
test('PostgreSQL guarded preference writes reject stale snapshots',async()=>{
 const {db,pg}=await database();try{
 const read=()=>db.prepare('SELECT payload,updated_at FROM preferences WHERE user_id=$1').bind('owner').first<{payload:string;updated_at:string}>();
 const guarded=(patch:object,version:string|null)=>{const statement=db.prepare(guardedPreferenceWriteSql(version));return (version===null?statement.bind('owner',JSON.stringify(patch)):statement.bind('owner',JSON.stringify(patch),version)).run()};
 assert.equal(await read(),null);
 assert.equal((await guarded({sort:'name'},null)).meta.changes,1);
 const original=(await read())!.updated_at;
 assert.equal((await guarded({mapLayer:'satellite'},original)).meta.changes,1);
 const newer=await read();assert.notEqual(newer!.updated_at,original);
 assert.equal((await guarded({sort:'drive'},original)).meta.changes,0);
 assert.equal((await guarded({sort:'drive'},null)).meta.changes,0);
 assert.deepEqual(JSON.parse((await read())!.payload),{sort:'name',mapLayer:'satellite'});
 assert.equal((await guarded({sort:'drive'},newer!.updated_at)).meta.changes,1);
 assert.notEqual((await read())!.updated_at,newer!.updated_at);
 }finally{await pg.close();}
});
test('guarded preference updates merge objects under the production driver encoding',async()=>{
 const {db,pg}=await driverDatabase();try{
 const read=()=>db.prepare('SELECT payload,updated_at FROM preferences WHERE user_id=$1').bind('owner').first<{payload:string;updated_at:string}>();
 await db.prepare(guardedPreferenceWriteSql(null)).bind('owner',JSON.stringify({sort:'name'})).run();
 const original=(await read())!.updated_at;
 assert.equal((await db.prepare(guardedPreferenceWriteSql(original)).bind('owner',JSON.stringify({mapLayer:'satellite'}),original).run()).meta.changes,1);
 assert.deepEqual(JSON.parse((await read())!.payload),{sort:'name',mapLayer:'satellite'});
 // Saving and resetting personal weights use both forms of the guarded update.
 assert.deepEqual(await savePersonalScoring(db,'owner',{weights:WEIGHTS,expectedPreferenceVersion:(await read())!.updated_at}),{ok:true});
 assert.deepEqual(JSON.parse((await read())!.payload),{sort:'name',mapLayer:'satellite',weights:WEIGHTS,weightsRevision:WEIGHTS_REVISION});
 assert.deepEqual(await savePersonalScoring(db,'owner',{weights:null,expectedPreferenceVersion:(await read())!.updated_at}),{ok:true});
 assert.deepEqual(JSON.parse((await read())!.payload),{sort:'name',mapLayer:'satellite'});
 }finally{await pg.close();}
});
test('personal scoring isolates accounts and preserves defaults and other preferences',async()=>{
 const {db,pg}=await database();try{
 const store=createScoringStore(db,'synthetic-owner');
 const defaults={...WEIGHTS,seclusion:63,scenery:41};
 await store.save('synthetic-owner',{weights:defaults,expectedRevision:0});
 const siteBefore=await store.get();assert.deepEqual(siteBefore.weights,defaults);
 const privacy=Object.fromEntries(FIT_KEYS.map(k=>[k,k==='seclusion'?100:0])) as ScoreWeights;
 const scenery=Object.fromEntries(FIT_KEYS.map(k=>[k,k==='scenery'?100:0])) as ScoreWeights;
 const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 const spot={...spots[0],seasonality:undefined,seasonalOverride:undefined,privacyReview:undefined,scores:{seclusion:8,bankQuantity:7,bankQuality:7,accessEase:7,waterManageability:8,scenery:5,evidence:7,seasonalProspects:7}} as Spot;
 const defaultScores=spots.map(s=>overall(s,defaults));
 const read=(user:string)=>db.prepare('SELECT payload,updated_at FROM preferences WHERE user_id=$1').bind(user).first<{payload:string;updated_at:string}>();
 const saved=async(user:string)=>{const row=await read(user);return row?JSON.parse(row.payload):null;};
 const initial={sort:'drive',mapLayer:'satellite',filters:clearedFilters()};
 await db.prepare(preferenceWriteSql(Object.keys(initial))).bind('first',JSON.stringify(initial)).run();
 const firstVersion=(await read('first'))!.updated_at;
 assert.deepEqual(await savePersonalScoring(db,'first',{weights:privacy,expectedPreferenceVersion:firstVersion}),{ok:true});
 assert.deepEqual(await savePersonalScoring(db,'second',{weights:scenery,expectedPreferenceVersion:null}),{ok:true});
 const first=resolvePersonalScoring(await saved('first'),defaults),second=resolvePersonalScoring(await saved('second'),defaults);
 assert.deepEqual(first,{weights:privacy,custom:true});assert.deepEqual(second,{weights:scenery,custom:true});
 assert.notEqual(overall(spot,first.weights),overall(spot,second.weights));
 assert.deepEqual(resolvePersonalScoring(null,defaults),{weights:defaults,custom:false});
 assert.deepEqual(resolvePersonalScoring(await saved('first'),defaults).weights,privacy);
 const detached=resolvePersonalScoring(await saved('first'),defaults);detached.weights.scenery=73;
 assert.deepEqual(resolvePersonalScoring(await saved('first'),defaults),first);
 const detachedGuest=resolvePersonalScoring(null,defaults);detachedGuest.weights.scenery=73;
 const siteAfterWrites=await store.get();assert.deepEqual(siteAfterWrites,siteBefore);
 assert.deepEqual(spots.map(s=>overall(s,siteAfterWrites.weights)),defaultScores);
 const modifiedDefaults={...defaults,scenery:100};
 await store.save('synthetic-owner',{weights:modifiedDefaults,expectedRevision:siteBefore.revision});
 const siteChanged=await store.get(),currentDefaults=siteChanged.weights;assert.deepEqual(currentDefaults,modifiedDefaults);
 const changedScores=spots.map(s=>overall(s,currentDefaults));
 assert.deepEqual(resolvePersonalScoring(null,currentDefaults),{weights:modifiedDefaults,custom:false});
 assert.deepEqual(resolvePersonalScoring(await saved('second'),currentDefaults),second);
 const newer=(await read('first'))!.updated_at;
 assert.deepEqual(await savePersonalScoring(db,'first',{weights:scenery,expectedPreferenceVersion:firstVersion}),{conflict:true});
 assert.deepEqual(await savePersonalScoring(db,'first',{weights:null,expectedPreferenceVersion:firstVersion}),{conflict:true});
 assert.deepEqual(await savePersonalScoring(db,'first',{weights:scenery,expectedPreferenceVersion:null}),{conflict:true});
 assert.deepEqual(await savePersonalScoring(db,'absent',{weights:null,expectedPreferenceVersion:null}),{ok:true});
 assert.deepEqual(await savePersonalScoring(db,'absent',{weights:null,expectedPreferenceVersion:null}),{conflict:true});
 assert.deepEqual(await savePersonalScoring(db,'absent',{weights:null,expectedPreferenceVersion:'stale'}),{conflict:true});
 assert.deepEqual(resolvePersonalScoring(await saved('absent'),currentDefaults),{weights:modifiedDefaults,custom:false});
 assert.deepEqual(resolvePersonalScoring(await saved('first'),defaults),first);
 assert.deepEqual(await savePersonalScoring(db,'first',{weights:null,expectedPreferenceVersion:newer}),{ok:true});
 const reset=await saved('first');
 for(const [key,value] of Object.entries(initial))assert.deepEqual(reset[key],value);
 assert.deepEqual(resolvePersonalScoring(reset,modifiedDefaults),{weights:modifiedDefaults,custom:false});
 assert.deepEqual(resolvePersonalScoring(await saved('second'),modifiedDefaults),second);
 assert.deepEqual(defaults,siteBefore.weights);
 const siteAfterReset=await store.get();assert.deepEqual(siteAfterReset,siteChanged);
 assert.deepEqual(spots.map(s=>overall(s,siteAfterReset.weights)),changedScores);
 }finally{await pg.close();}
});
test('personal scoring validates commands and retains existing zero weights',async()=>{
 const {db,pg}=await database();try{
 const existing={...WEIGHTS,seclusion:0,scenery:91};
 assert.deepEqual(resolvePersonalScoring({weights:existing},WEIGHTS),{weights:existing,custom:true});
 const defaults={...WEIGHTS,bankQuantity:76,scenery:33};
 assert.deepEqual(resolvePersonalScoring({weights:{seclusion:80,scenery:0}},defaults),{weights:{...defaults,seclusion:80,scenery:0},custom:true});
 const zero=Object.fromEntries(FIT_KEYS.map(k=>[k,0])) as ScoreWeights;
 const onlyPrivacy={...zero,seclusion:80};
 const sparseZero=resolvePersonalScoring({weights:{seclusion:0}},onlyPrivacy);
 assert.deepEqual(sparseZero,{weights:zero,custom:true});
 const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 assert.ok(spots.length>0);assert.equal(overall(spots[0],sparseZero.weights),null);
 assert.deepEqual(resolvePersonalScoring({weights:zero},defaults),{weights:defaults,custom:false});
 assert.deepEqual(resolvePersonalScoring({weights:{...WEIGHTS,scenery:101}},defaults),{weights:defaults,custom:false});
 const historical=[
  {fishProspects:30,seclusion:15,quietness:10,bankQuantity:4,bankQuality:8,accessEase:3,waterManageability:15,scenery:10,evidence:0,seasonalProspects:0,travelFit:3,speciesFit:2},
  {fishProspects:20,seclusion:12,quietness:7,bankQuantity:16,bankQuality:1,accessEase:2,waterManageability:10,scenery:7,evidence:0,seasonalProspects:20,travelFit:3,speciesFit:2},
 ];
 for(const [index,weights] of historical.entries()){
  const user=`legacy-${index}`;
  await db.prepare('INSERT INTO preferences VALUES($1,$2,$3)').bind(user,JSON.stringify({weights,weightsRevision:1,sort:'drive'}),'2026-11-02').run();
  const read=async()=>JSON.parse((await db.prepare('SELECT payload FROM preferences WHERE user_id=$1').bind(user).first<{payload:string}>())!.payload);
  assert.deepEqual(resolvePersonalScoring(await read(),defaults),{weights:defaults,custom:false});
  assert.equal((await db.prepare(RETIRE_SPECIES_PREFERENCES).bind(user).run()).meta.changes,1);
  const cleaned=await read();assert.equal('speciesFit' in cleaned.weights,false);assert.equal(cleaned.sort,'drive');
  assert.deepEqual(resolvePersonalScoring(cleaned,defaults),{weights:defaults,custom:false});
  const active=Object.fromEntries(FIT_KEYS.map(k=>[k,weights[k]])) as ScoreWeights;
  assert.deepEqual(resolvePersonalScoring({...cleaned,weights:{...cleaned.weights,scenery:99}},defaults),{weights:{...active,scenery:99},custom:true});
  assert.deepEqual(resolvePersonalScoring({...cleaned,weightsRevision:WEIGHTS_REVISION},defaults),{weights:active,custom:true});
 }
 for(const command of [
  {weights:zero,expectedPreferenceVersion:null},
  {weights:{...WEIGHTS,scenery:101},expectedPreferenceVersion:null},
  {weights:{...WEIGHTS,scenery:-1},expectedPreferenceVersion:null},
  {weights:{...WEIGHTS,unexpected:1},expectedPreferenceVersion:null},
  {weights:WEIGHTS,expectedPreferenceVersion:null,unexpected:true},
  {weights:WEIGHTS},
  {weights:null},
 ])await assert.rejects(savePersonalScoring(db,'first',command));
 assert.equal(await db.prepare('SELECT payload FROM preferences WHERE user_id=$1').bind('first').first(),null);
 }finally{await pg.close();}
});
test('PostgreSQL retired preference keys are removed without changing other choices',async()=>{
 const {db,pg}=await database();try{
 const saved={weights:{seclusion:80,speciesFit:100},filters:{...clearedFilters(),minScores:{seclusion:7,speciesFit:8}},sort:'score:speciesFit'};
 await db.prepare('INSERT INTO preferences VALUES($1,$2,$3)').bind('owner',JSON.stringify(saved),'2026-11-02').run();
 assert.equal((await db.prepare(RETIRE_SPECIES_PREFERENCES).bind('owner').run()).meta.changes,1);
 const row=await db.prepare('SELECT payload FROM preferences WHERE user_id=$1').bind('owner').first<{payload:string}>();
 assert.deepEqual(JSON.parse(row!.payload),{...saved,weights:{seclusion:80},filters:{...saved.filters,minScores:{seclusion:7}},sort:'overall'});
 assert.equal((await db.prepare(RETIRE_SPECIES_PREFERENCES).bind('owner').run()).meta.changes,0);
 }finally{await pg.close();}
});
test('PostgreSQL shared weights enforce owner access and compare revisions',async()=>{
 const {db,pg}=await database();try{
 const store=createScoringStore(db,'owner');assert.deepEqual((await store.get()).weights,WEIGHTS);
 await assert.rejects(store.save('visitor',{weights:WEIGHTS,expectedRevision:0}),/owner/);
 const weights={...WEIGHTS,seclusion:100,seasonalProspects:80};await store.save('owner',{weights,expectedRevision:0});
 assert.deepEqual(await store.save('owner',{weights:WEIGHTS,expectedRevision:0}),{conflict:true});
 assert.deepEqual((await createScoringStore(db,'owner').get()).weights,weights);
 await db.prepare("UPDATE scoring_settings SET payload=$1,revision=89 WHERE id='site'").bind(JSON.stringify({...weights,speciesFit:100})).run();
 assert.equal((await store.get()).revision,90);assert.equal((await store.get()).revision,90);assert.deepEqual((await store.get()).weights,weights);
 }finally{await pg.close();}
});
test('PostgreSQL availability writes retain audit history and roll back together',async()=>{
 const {db,pg,rejectAudit}=await database();try{
 const store=createAvailabilityStore(db,'owner');
 const closed={active:false,reason:'The access road is closed.',checkedAt:'2026-11-02',nextReviewAt:'2026-11-09',sourceUrls:['https://example.gov/park']};
 await store.save('owner','lake',{...closed,inactiveFrom:'2026-11-03'},0);
 await assert.rejects(store.save('visitor','lake',closed,1),/owner/);
 assert.deepEqual(await store.save('owner','lake',closed,0),{conflict:true});
 await store.save('owner','lake',{...closed,active:true,reason:'The park reopened.'},1);
 const result=await store.get();assert.equal(result.revision,2);assert.equal(result.records.lake.revision,2);assert.equal(result.records.lake.inactiveFrom,undefined);
 const audits=await db.prepare('SELECT revision,actor_id FROM availability_audit ORDER BY id').all<{revision:number;actor_id:string}>();assert.deepEqual(audits.results,[{revision:1,actor_id:'owner'},{revision:2,actor_id:'owner'}]);
 rejectAudit();await assert.rejects(store.save('owner','lake',closed,2),/Audit/);assert.deepEqual(await store.get(),result);
 }finally{await pg.close();}
});
test('PostgreSQL availability reads records and audit revision in one statement',async()=>{
 const {db,pg}=await database();
 const previousName=process.env.RESEARCH_PRIVATE_NAME;
 let prepared=0,batches=0;
 const counted:Database={prepare(sql){prepared++;return db.prepare(sql);},batch(statements){batches++;return db.batch(statements);}};
 const store=createAvailabilityStore(counted,'owner');
 const read=async()=>{prepared=0;batches=0;const result=await store.get();assert.equal(prepared,1);assert.equal(batches,0);return result;};
 try{
  process.env.RESEARCH_PRIVATE_NAME='Example Person';
  assert.deepEqual(await read(),{records:{},revision:0});
  const closed={active:false,reason:'Example Person found the road closed.',checkedAt:'2026-11-02',nextReviewAt:'2026-11-09',sourceUrls:['https://example.gov/park']};
  await store.save('owner','lake',closed,0);
  await store.save('owner','lake',closed,1);
  await store.save('owner','river',closed,0);
  const populated=await read();
  assert.equal(populated.revision,3);
  assert.equal(populated.records.lake.revision,2);
  assert.equal(populated.records.river.revision,1);
  assert.equal(populated.records.lake.reason,'an angler found the road closed.');
  await db.prepare('DELETE FROM availability_overrides').run();
  assert.deepEqual(await read(),{records:{},revision:3});
 }finally{
  if(previousName===undefined)delete process.env.RESEARCH_PRIVATE_NAME;else process.env.RESEARCH_PRIVATE_NAME=previousName;
  await pg.close();
 }
});
test('catalog availability revision advances when audit IDs commit out of order',async()=>{
 const {db,pg}=await database();
 let prepared=0;
 const counted:Database={prepare(sql){prepared++;return db.prepare(sql);},batch(statements){return db.batch(statements);}};
 const store=createAvailabilityStore(counted,'owner');
 const read=async(mode:'website'|'catalog')=>{prepared=0;const result=await store.get(mode);assert.equal(prepared,1);return result;};
 try{
  assert.deepEqual(await read('catalog'),{records:{},revision:0});
  const payload=JSON.stringify({active:false,reason:'The access road is closed.',checkedAt:'2026-11-02',nextReviewAt:'2026-11-09',sourceUrls:['https://example.gov/park']});
  const commit=async(id:number,spot:string)=>pg.transaction(async tx=>{
   await tx.query('INSERT INTO availability_overrides(spot_id,payload,revision,updated_at,updated_by,change_id) VALUES($1,$2,1,$3,$4,$5)',[spot,payload,'2026-11-02','owner',spot]);
   await tx.query('INSERT INTO availability_audit(id,spot_id,payload,revision,actor_id,changed_at,change_id) VALUES($1,$2,$3,1,$4,$5,$6)',[id,spot,payload,'owner','2026-11-02',spot]);
  });
  await commit(2,'lake');
  assert.equal((await read('catalog')).revision,1);
  assert.equal((await store.get()).revision,2);
  const list=await createCatalogVersions([],()=>db,'owner').get('v1')!.list();
  assert.equal(JSON.parse(list.body).availabilityRevision,1);
  await commit(1,'river');
  const catalog=await read('catalog');
  assert.equal(catalog.revision,2);
  assert.equal(catalog.records.lake.revision,1);
  assert.equal(catalog.records.river.revision,1);
  assert.equal((await store.get()).revision,2);
  await db.prepare('DELETE FROM availability_overrides').run();
  assert.deepEqual(await read('catalog'),{records:{},revision:2});
 }finally{await pg.close();}
});
test('new tables deny direct public reads unless the server role is used',async()=>{
 const {pg}=await database();try{
 const grants=await pg.query<{tablename:string;anon_read:boolean;authenticated_read:boolean}>("SELECT tablename,has_table_privilege('anon','public.'||tablename,'SELECT') AS anon_read,has_table_privilege('authenticated','public.'||tablename,'SELECT') AS authenticated_read FROM pg_tables WHERE schemaname='public'");
 assert.equal(grants.rows.length,7);
 assert.ok(grants.rows.every(row=>!row.anon_read&&!row.authenticated_read));
 await pg.exec('CREATE ROLE anonymous');
 await pg.exec('GRANT USAGE ON SCHEMA public TO anonymous; GRANT SELECT ON ALL TABLES IN SCHEMA public TO anonymous;');
 await pg.query('INSERT INTO preferences VALUES($1,$2,$3)',['owner','{}','2026-11-02']);
 await pg.exec('SET ROLE anonymous');
 assert.equal((await pg.query('SELECT * FROM preferences')).rows.length,0);
 await pg.exec('RESET ROLE');
 }finally{await pg.close();}
});
test('PostgreSQL account profiles enforce unique public names and isolate users',async()=>{
 const {db,pg}=await database();try{
 await pg.exec(readFileSync(new URL('../db/001-initial.sql',import.meta.url),'utf8'));
 const store=createAccountProfileStore(db,()=> 'amber river pine');
 assert.deepEqual(await store.update('first','  River   Walker  '),{username:'River Walker'});
 assert.deepEqual(await store.getOrCreate('first'),{username:'River Walker'});
 assert.deepEqual(await store.update('second','river walker'),{conflict:true});
 assert.deepEqual(await store.update('second','Lake Friend'),{username:'Lake Friend'});
 assert.deepEqual(await store.update('second','RIVER WALKER'),{conflict:true});
 assert.deepEqual(await store.getOrCreate('second'),{username:'Lake Friend'});
 await assert.rejects(store.update('second','name@example.com'),/Invalid username/);
 assert.deepEqual(await store.getOrCreate('second'),{username:'Lake Friend'});
 await assert.rejects(pg.query('INSERT INTO account_profiles VALUES($1,$2)',['third','river walker']));
 await assert.rejects(pg.query('INSERT INTO account_profiles VALUES($1,$2)',['third',' email@example.com']));
 }finally{await pg.close();}
});
test('PostgreSQL account profiles handle concurrent creation and generated collisions',async()=>{
 const {db,pg}=await database();try{
 await createAccountProfileStore(db).update('reserved','amber river pine');
 let index=0;
 const generated=['amber river pine','blue lake oak','green creek fern','gold shore moss'];
 const store=createAccountProfileStore(db,()=>generated[index++]??'willow brook dawn');
 const [one,same,other]=await Promise.all([store.getOrCreate('one'),store.getOrCreate('one'),store.getOrCreate('other')]);
 assert.deepEqual(one,same);
 assert.notEqual(one.username.toLowerCase(),other.username.toLowerCase());
 assert.deepEqual(Object.keys(one),['username']);
 assert.deepEqual(Object.keys(other),['username']);
 assert.equal((await pg.query('SELECT * FROM account_profiles WHERE user_id=$1',['one'])).rows.length,1);
 }finally{await pg.close();}
});
test('sign-in return paths reject external and recursive destinations',()=>{
 for(const value of ['https://evil.example','//evil.example','/\\evil.example','/auth/sign-in',null])assert.equal(safeReturnPath(value),'/');
 assert.equal(safeReturnPath('/?spot=lake#overview'),'/?spot=lake#overview');
});
