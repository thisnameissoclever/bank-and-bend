import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyRouteBatch,createRouteLoader,estimatesFor} from '../lib/route-loader.ts';
import type {Spot} from '../lib/model.ts';

const sample=(JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[])[0];
const origin={lat:45,lng:-122};
const spots:Spot[]=Array.from({length:416},(_,i)=>({...sample,id:String(i),lat:45+i/1000,lng:-122,accessAudit:undefined,parking:null}));
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve}}
function response(count:number){return new Response(JSON.stringify({code:'Ok',durations:[Array(count).fill(600)],distances:[Array(count).fill(1609)],sources:[{distance:0}],destinations:Array(count).fill({distance:0})}),{status:200})}
function count(url:RequestInfo|URL){return new URL(String(url)).searchParams.get('destinations')!.split(';').length}
async function until(check:()=>boolean){for(let i=0;i<100&&!check();i++)await new Promise(r=>setTimeout(r,2));assert.ok(check(),'request did not start')}

test('partial updates retain earlier estimates only for the same origin and destination',()=>{
 const first={...sample,id:'first',lat:45,lng:-122,accessAudit:undefined};
 const second={...first,id:'second',lng:-123};
 const pair=[first,second],key=JSON.stringify(origin);
 const short={minutes:15,miles:8,approximate:true};
 const long={minutes:90,miles:60,approximate:true};
 const initial=applyRouteBatch({origin:key,routes:{}},key,[first],{first:short});
 const complete=applyRouteBatch(initial,key,[second],{second:long});
 assert.deepEqual(estimatesFor(complete,key,pair),{first:short,second:long});
 const missing={minutes:null,miles:null,approximate:true};
 const partial=applyRouteBatch(complete,key,pair,{first:missing,second:short});
 assert.deepEqual(estimatesFor(partial,key,pair),{first:short,second:short});
 const changed={...first,lat:46};
 const changedResult=applyRouteBatch(partial,key,[changed],{first:missing});
 assert.deepEqual(estimatesFor(changedResult,key,[changed]),{first:missing});
 const retry=applyRouteBatch(complete,key,[first],{first:long});
 assert.deepEqual(estimatesFor(retry,key,pair),{first:long,second:long});
 assert.deepEqual(estimatesFor(retry,key,[{...first,lat:46},second]),{second:long});
 const moved=JSON.stringify({...origin,lat:46});
 assert.deepEqual(estimatesFor(retry,moved,pair),{});
 assert.equal(applyRouteBatch(retry,moved,[first],{first:short}),retry);
});

test('dispatches 416 in sequential groups, prioritizing selected, visible, and nearest',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[],sizes:number[]=[],batches:string[][]=[];
 let active=0,maximum=0;
 const load=createRouteLoader(((url:RequestInfo|URL)=>{sizes.push(count(url));active++;maximum=Math.max(maximum,active);const d=deferred<Response>();pending.push(d);return d.promise.finally(()=>active--)}) as typeof fetch,0);
 const work=load(origin,spots,new AbortController().signal,b=>batches.push(b.map(s=>s.id)),()=>['415','414','413']);
 await until(()=>pending.length===1);
 assert.deepEqual(sizes,[220]);
 pending[0].resolve(response(220));
 await until(()=>pending.length===2);
 assert.equal(batches.length,1);
 pending[1].resolve(response(196));await work;
 assert.deepEqual(sizes,[220,196]);
 assert.equal(maximum,1);
 assert.deepEqual(batches[0].slice(0,6),['415','414','413','0','1','2']);
 assert.equal(new Set(batches.flat()).size,416);
});

test('rechecks priorities at dispatch after the preceding response',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[],batches:string[][]=[];let priority=['415'];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,0);
 const work=load(origin,spots,new AbortController().signal,b=>batches.push(b.map(s=>s.id)),()=>priority);
 await until(()=>pending.length===1);priority=['414'];pending[0].resolve(response(220));
 await until(()=>pending.length===2);pending[1].resolve(response(196));await work;
 assert.equal(batches[0][0],'415');assert.equal(batches[1][0],'414');
 assert.equal(new Set(batches.flat()).size,416);
});

test('smaller requests honor new priorities and preserve every destination after a size rejection',async()=>{
 for(const failure of [()=>new Response('',{status:414}),()=>new Response(JSON.stringify({code:'TooBig'}),{status:400}),()=>new Response(JSON.stringify({code:'NoSegment'}),{status:400})]){
  const sizes:number[]=[],delivered:string[]=[];
  const load=createRouteLoader(async url=>{sizes.push(count(url));return sizes.length===1?failure():response(count(url))},0);
  await load(origin,spots,new AbortController().signal,b=>delivered.push(...b.map(s=>s.id)),()=>sizes.length?['415']:[]);
  assert.deepEqual(sizes,[220,99,99,99,99,20]);
  assert.equal(delivered[0],'415');
  assert.equal(delivered.length,416);assert.equal(new Set(delivered).size,416);
 }
});

test('does not split or retry ordinary errors, small rejections, or valid nulls',async()=>{
 for(const failure of [()=>new Response('',{status:400}),()=>new Response(JSON.stringify({code:'InvalidQuery'}),{status:400}),()=>new Response('{'),()=>new Response(JSON.stringify({code:'NoRoute'}))]){
  let calls=0;
  await createRouteLoader(async()=>{calls++;return failure()},0)(origin,spots.slice(0,220),new AbortController().signal,()=>{});
  assert.equal(calls,1);
 }
 for(const status of [400,414]){
  let calls=0;
  await createRouteLoader(async()=>{calls++;return new Response(JSON.stringify({code:'NoSegment'}),{status})},0)(origin,spots.slice(0,99),new AbortController().signal,()=>{});
  assert.equal(calls,1);
 }
 let calls=0,delivered=0;
 const nulls=new Response(JSON.stringify({code:'Ok',durations:[Array(220).fill(null)],distances:[Array(220).fill(null)],sources:[{distance:0}],destinations:Array(220).fill({distance:0})}));
 await createRouteLoader(async()=>{calls++;return nulls},0)(origin,spots.slice(0,220),new AbortController().signal,b=>delivered+=b.length);
 assert.equal(calls,1);assert.equal(delivered,220);
});

test('retries transient failures once after initial batches',async()=>{
 const sizes:number[]=[],delivered:number[]=[];
 const load=createRouteLoader(async url=>{sizes.push(count(url));if(sizes.length===1)throw new TypeError('Network error');if(sizes.length===2)return new Response('',{status:408});return response(count(url))},0);
 await load(origin,spots,new AbortController().signal,b=>delivered.push(b.length));
 assert.deepEqual(sizes,[220,196,220,196]);assert.deepEqual(delivered,[220,196]);
 let calls=0;
 await createRouteLoader(async()=>{calls++;return new Response('',{status:503})},0)(origin,spots.slice(0,1),new AbortController().signal,()=>{});
 assert.equal(calls,2);
});

test('a smaller request gets its own retry after a larger retry was rejected',async()=>{
 const sizes:number[]=[],delivered:string[]=[];
 const load=createRouteLoader(async url=>{
  sizes.push(count(url));
  if(sizes.length===1||sizes.length===3)return new Response('',{status:503});
  if(sizes.length===2)return new Response('',{status:414});
  return response(count(url));
 },0);
 await load(origin,spots.slice(0,220),new AbortController().signal,b=>delivered.push(...b.map(s=>s.id)));
 assert.deepEqual(sizes,[220,220,99,99,22,99]);
 assert.equal(delivered.length,220);assert.equal(new Set(delivered).size,220);
});

test('honors Retry-After before continuing',async()=>{
 const starts:number[]=[];
 await createRouteLoader(async url=>{starts.push(Date.now());return starts.length===1?new Response('',{status:429,headers:{'Retry-After':'1'}}):response(count(url))},0)(origin,spots.slice(0,221),new AbortController().signal,()=>{});
 assert.equal(starts.length,3);assert.ok(starts[1]-starts[0]>=1000);
});

test('abort prevents retries and late responses from publishing',async()=>{
 const pending=deferred<Response>(),controller=new AbortController();let calls=0,delivered=0;
 const work=createRouteLoader(async()=>{calls++;return pending.promise},0)(origin,spots,controller.signal,()=>delivered++);
 await until(()=>calls===1);controller.abort();pending.resolve(response(220));await work;
 assert.equal(calls,1);assert.equal(delivered,0);
});

test('cancellation discards queued retries and does not need AbortSignal.any',async t=>{
 t.mock.method(AbortSignal,'any',()=>{throw new TypeError('AbortSignal.any is unavailable')});
 const controller=new AbortController();let calls=0,delivered=0;
 const load=createRouteLoader(async()=>{
  if(++calls===1)return new Response('',{status:503});
  controller.abort();throw new Error('Cancelled');
 },0);
 await load(origin,spots,controller.signal,()=>delivered++);
 assert.equal(calls,2);assert.equal(delivered,0);
});

test('a subsequent run can recover after a failed or cancelled run',async()=>{
 let calls=0,delivered=0;
 const load=createRouteLoader(async url=>{calls++;return calls===1?new Response('',{status:400}):response(count(url))},0);
 await load(origin,spots.slice(0,1),new AbortController().signal,()=>delivered++);
 await load(origin,spots.slice(0,1),new AbortController().signal,()=>delivered++);
 assert.equal(calls,2);assert.equal(delivered,1);
});

test('a stalled body times out and retries',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const reading=deferred<void>();let calls=0,delivered=0;
 const load=createRouteLoader(async (url,init)=>{
  if(++calls>1)return response(count(url));
  return new Response(new ReadableStream<Uint8Array>({start(body){init!.signal!.addEventListener('abort',()=>body.error(new Error('Timed out')),{once:true});reading.resolve()}}));
 },0);
 const work=load(origin,spots.slice(0,100),new AbortController().signal,b=>delivered+=b.length);
 await reading.promise;t.mock.timers.tick(20_000);await work;
 assert.equal(calls,2);assert.equal(delivered,100);
});

test('spaces starts across cancelled runs',async()=>{
 const starts:number[]=[],pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{starts.push(Date.now());const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,30);
 const first=new AbortController(),a=load(origin,spots.slice(0,1),first.signal,()=>{});
 await until(()=>starts.length===1);first.abort();
 const b=load(origin,spots.slice(0,1),new AbortController().signal,()=>{});
 await until(()=>starts.length===2);assert.ok(starts[1]-starts[0]>=30);
 pending[0].resolve(response(1));pending[1].resolve(response(1));await Promise.all([a,b]);
});
