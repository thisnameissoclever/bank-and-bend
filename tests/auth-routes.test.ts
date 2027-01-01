import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Load application modules with only their external boundaries replaced.
const require=createRequire(import.meta.url);
const ts=require('typescript');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
let cookieUser:string|null='cookie-user';
const writes:string[]=[];
const favoriteWrites:unknown[][]=[];
const preferenceVersions:unknown[]=[];
const scoringWrites:unknown[][]=[];
const accountWrites:unknown[]=[];
const transactionDb={transaction:'account-write'};
const owner=(user:string|null,editor:string)=>!!user&&user===editor;
const mocks:Record<string,unknown>={
 '@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>({data:{user:cookieUser?{id:cookieUser}:null},error:null})}})},
 'next/headers':{cookies:async()=>({getAll:()=>[],set:()=>{}})},
 'lib/database':{getDatabase:()=>({prepare:()=>({bind:(id:string)=>({first:async()=>id==='native-owner'?{legacy_user_id:'owner'}:null})}),withAccountWrite:async(identity:unknown,work:(db:unknown)=>Promise<unknown>)=>{accountWrites.push(identity);return work(transactionDb);}})},
 'lib/runtime':{env:{DB:{},AVAILABILITY_EDITOR_ID:'owner'}},
 'lib/corpus':{getResearch:async()=>({spots:[{id:'spot'}]})},
 'lib/model':{accessIsSupported:()=>true},
 'lib/store':{getPersonal:async(user:string)=>({user,records:{}}),patchPreferences:async(user:string,_patch:unknown,_db:unknown,version:unknown)=>{writes.push(user);preferenceVersions.push(version);return version==='stale'?{conflict:true}:{user};},saveRecord:async()=>({}),preferencePatch:{parse:(value:unknown)=>value},recordSchema:{parse:(value:unknown)=>value}},
 'lib/favorite-store':{saveFavorite:async(...args:unknown[])=>{favoriteWrites.push(args);if(args[5]===999){const error=new Error('conflict');error.name='FavoriteRevisionConflict';throw error;}return {record:{favorite:false,revision:5}};}},
 'lib/personal-scoring':{savePersonalScoring:async(...args:unknown[])=>{scoringWrites.push(args);return (args[2] as {expectedPreferenceVersion:unknown}).expectedPreferenceVersion==='stale'?{conflict:true}:{ok:true};}},
 'lib/availability':{canEditAvailability:owner,availabilityWriteSchema:{parse:(value:unknown)=>value},interactiveAvailabilityWriteSchema:{parse:(value:unknown)=>value},AvailabilityPermissionError:class extends Error{}},
 'lib/availability-store':{createAvailabilityStore:()=>({get:async()=>({records:{}}),save:async(user:string)=>{writes.push(user);return {saved:true};}})},
 'lib/scoring-settings':{canEditScoring:owner,ScoringPermissionError:class extends Error{},createScoringStore:()=>({get:async()=>({weights:{}}),save:async(user:string)=>{writes.push(user);return {settings:{saved:true}};}})},
};
const cache=new Map<string,any>();
function load(path:string):any{
 const full=resolve(root,path.endsWith('.ts')?path:`${path}.ts`);
 if(cache.has(full))return cache.get(full);
 const module={exports:{}};cache.set(full,module.exports);
 const code=ts.transpileModule(readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const localRequire=(name:string)=>{
  if(!name.startsWith('.'))return mocks[name]??require(name);
  const target=resolve(dirname(full),name);
  const relative=target.slice(root.length+1).replaceAll('\\','/').replace(/\.ts$/,'');
  return mocks[relative]??load(relative);
 };
 new Function('require','module','exports',code)(localRequire,module,module.exports);
 cache.set(full,module.exports);return module.exports;
}

test('API handlers verify bearer tokens and enforce account ownership',async()=>{
 const oldFetch=globalThis.fetch,oldUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,oldKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://auth.example.test';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='public-test-key';
 const calls:string[]=[];
 globalThis.fetch=async(input,init)=>{
  const request=new Request(input,init);assert.equal(new URL(request.url).origin,'https://auth.example.test');
  const auth=request.headers.get('authorization')??'';calls.push(auth);
  if(auth==='Bearer owner-token')return Response.json({id:'native-owner',aud:'authenticated'});
  if(auth==='Bearer other-token')return Response.json({id:'native-other',aud:'authenticated'});
  return Response.json({message:'invalid token'}, {status:401});
 };
 try{
  const routes=Object.fromEntries(['me','availability','scoring'].map(name=>[name,load(`app/api/${name}/route`)]));
  const req=(method:string,token?:string,body?:unknown,origin?:string)=>new Request('https://site.test/api/test',{method,headers:{...(token!==undefined?{authorization:token}:{}),...(origin?{origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
  for(const name of ['availability','scoring']){
   assert.equal((await (await routes[name].GET(req('GET','Bearer owner-token'))).json()).canEdit,true,name);
   assert.equal((await (await routes[name].GET(req('GET','Bearer other-token'))).json()).canEdit,false,name);
   assert.equal((await (await routes[name].GET(req('GET','Bearer invalid'))).json()).canEdit,false,name);
   const body=name==='availability'?{spotId:'spot',availability:{active:true},expectedRevision:0}:{weights:{}};
   assert.equal((await routes[name].POST(req('POST','Bearer owner-token',body))).status,200,name);
   assert.equal((await routes[name].POST(req('POST','Bearer other-token',body))).status,403,name);
   assert.equal((await routes[name].POST(req('POST','Bearer invalid',body))).status,401,name);
   assert.equal((await routes[name].POST(req('POST','Bearer owner-token',body,'https://other.test'))).status,403,name);
   cookieUser='owner';
   assert.equal((await (await routes[name].GET(req('GET'))).json()).canEdit,true,name);
   assert.equal((await routes[name].POST(req('POST',undefined,body))).status,200,name);
   cookieUser=null;
   assert.equal((await (await routes[name].GET(req('GET'))).json()).canEdit,false,name);
   assert.equal((await routes[name].POST(req('POST',undefined,body))).status,401,name);
   cookieUser='cookie-user';
  }
  const migrated=await routes.me.GET(req('GET','Bearer owner-token'));
  assert.equal(migrated.headers.get('x-confirmed-account'),'native-owner');
  assert.match(migrated.headers.get('cache-control')??'',/no-store/);
  assert.equal((await migrated.json()).user,'owner');
  assert.equal((await (await routes.me.GET(req('GET'))).json()).user,'cookie-user');
  assert.equal((await routes.me.GET(req('GET','Bearer invalid'))).status,401);
  assert.equal((await routes.me.GET(req('GET','Bearer a, Bearer b'))).status,401);
  const personal=(token:string|undefined,confirmed:string|undefined)=>new Request('https://site.test/api/me',{method:'POST',headers:{...(token?{authorization:token}:{}),...(confirmed!==undefined?{'x-confirmed-account':confirmed}:{})},body:JSON.stringify({kind:'preferences',patch:{}})});
  const before=writes.length;
  assert.equal((await routes.me.POST(personal(undefined,undefined))).status,412);
  assert.equal((await routes.me.POST(personal(undefined,'another-account'))).status,412);
  assert.equal(writes.length,before);
  assert.equal((await routes.me.POST(personal(undefined,'cookie-user'))).status,200);
  assert.equal(writes.at(-1),'cookie-user');
  assert.equal((await routes.me.POST(personal('Bearer owner-token','owner'))).status,412);
  assert.equal((await routes.me.POST(personal('Bearer owner-token','native-owner'))).status,200);
  assert.equal(writes.at(-1),'owner');
  assert.equal((await routes.me.POST(req('POST','Bearer other-token',{kind:'preferences',patch:{}}))).status,200);
  assert.equal(writes.at(-1),'native-other');
  assert.equal((await routes.me.POST(req('POST','Bearer invalid',{kind:'preferences',patch:{}}))).status,401);
  assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{kind:'preferences',patch:{}},'https://other.test'))).status,403);
  for(const expectedPreferenceVersion of [42,true,'',{},'x'.repeat(129)])assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{kind:'preferences',patch:{},expectedPreferenceVersion}))).status,400);
  assert.equal((await routes.me.POST(req('POST','Bearer invalid',{kind:'preferences',patch:{},expectedPreferenceVersion:null}))).status,401);
  assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{kind:'preferences',patch:{},expectedPreferenceVersion:null}))).status,200);
  assert.equal(preferenceVersions.at(-1),null);
  assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{kind:'preferences',patch:{},expectedPreferenceVersion:'stale'}))).status,409);

  const command={weights:null,expectedPreferenceVersion:null};
  const scoringRequest=(token?:string,confirmed?:string,origin?:string,bodyCommand:unknown=command)=>new Request('https://site.test/api/me',{method:'POST',headers:{...(token?{authorization:token}:{}),...(confirmed!==undefined?{'x-confirmed-account':confirmed}:{}),...(origin?{origin}:{})},body:JSON.stringify({kind:'scoring',command:bodyCommand})});
  const beforeScoring=scoringWrites.length,beforeTransactions=accountWrites.length;
  assert.equal((await routes.me.POST(scoringRequest())).status,412);
  assert.equal((await routes.me.POST(scoringRequest(undefined,'another-account'))).status,412);
  assert.equal((await routes.me.POST(scoringRequest('Bearer owner-token','owner'))).status,412);
  assert.equal((await routes.me.POST(scoringRequest('Bearer owner-token',undefined,'https://other.test'))).status,403);
  assert.equal((await routes.me.POST(scoringRequest('Bearer invalid'))).status,401);
  assert.equal(scoringWrites.length,beforeScoring);assert.equal(accountWrites.length,beforeTransactions);
  const cookieScoring=await routes.me.POST(scoringRequest(undefined,'cookie-user'));
  assert.equal(cookieScoring.status,200);assert.deepEqual(await cookieScoring.json(),{ok:true});
  assert.deepEqual(scoringWrites.at(-1),[transactionDb,'cookie-user',command]);
  const migratedScoring=await routes.me.POST(scoringRequest('Bearer owner-token'));
  assert.equal(migratedScoring.status,200);assert.deepEqual(await migratedScoring.json(),{ok:true});
  assert.deepEqual(scoringWrites.at(-1),[transactionDb,'owner',command]);
  assert.deepEqual(accountWrites.at(-1),{authId:'native-owner',storageId:'owner'});
  const staleCommand={weights:null,expectedPreferenceVersion:'stale'};
  const scoringConflict=await routes.me.POST(scoringRequest('Bearer owner-token',undefined,undefined,staleCommand));
  assert.equal(scoringConflict.status,409);assert.deepEqual(await scoringConflict.json(),{error:'Preference conflict'});
  assert.deepEqual(scoringWrites.at(-1),[transactionDb,'owner',staleCommand]);

  const favorite={kind:'favorite',spotId:'spot',favorite:true};
  const automatic=await routes.me.POST(req('POST','Bearer owner-token',{...favorite,expectedRevision:4}));
  assert.equal(automatic.status,200);assert.deepEqual(await automatic.json(),{record:{favorite:false,revision:5}});
  assert.deepEqual(favoriteWrites.at(-1)?.slice(1),['owner','spot',true,false,4]);
  assert.equal((await routes.me.POST(req('POST','Bearer owner-token',favorite))).status,200);
  assert.equal(favoriteWrites.at(-1)?.[5],undefined);
  assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{...favorite,expectedRevision:0}))).status,200);
  const beforeInvalid=favoriteWrites.length;
  for(const expectedRevision of [-1,1.5,Number.MAX_SAFE_INTEGER+1,null,'1'])assert.equal((await routes.me.POST(req('POST','Bearer owner-token',{...favorite,expectedRevision}))).status,400);
  assert.equal(favoriteWrites.length,beforeInvalid);
  const conflict=await routes.me.POST(req('POST','Bearer owner-token',{...favorite,expectedRevision:999}));
  assert.equal(conflict.status,409);assert.deepEqual(await conflict.json(),{error:'Favorite revision conflict'});
  assert.ok(calls.includes('Bearer owner-token'));
 }finally{
  globalThis.fetch=oldFetch;
  if(oldUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=oldUrl;
  if(oldKey===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=oldKey;
 }
});
