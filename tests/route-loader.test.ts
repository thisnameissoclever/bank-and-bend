import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyRouteBatch,createRouteLoader,estimatesFor} from '../lib/route-loader.ts';
import type {Spot} from '../lib/model.ts';

const sample=(JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[])[0];
const spots=Array.from({length:200},(_,i)=>({...sample,id:String(i)}));
const origin={lat:45,lng:-122};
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
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve}}
function response(count:number){return new Response(JSON.stringify({code:'Ok',durations:[Array(count).fill(600)],distances:[Array(count).fill(1609)],sources:[{distance:0}],destinations:Array(count).fill({distance:0})}),{status:200})}
function responseFor(url:RequestInfo|URL){return response(new URL(String(url)).searchParams.get('destinations')!.split(';').length)}
test('road times work without AbortSignal.any and a location change still cancels fetch',async t=>{
 t.mock.method(AbortSignal,'any',()=>{throw new TypeError('AbortSignal.any is unavailable')});
 const controller=new AbortController();
 let delivered=0,cancelled=false,calls=0;
 const published=deferred<void>();
 const load=createRouteLoader(async (_url,init)=>{
  if(++calls===1)return response(12);
  await published.promise;
  const signal=init!.signal!;
  controller.abort();
  cancelled=signal.aborted;
  throw new Error('Request aborted');
 },0);
 await load(origin,spots,controller.signal,batch=>{delivered+=batch.length;published.resolve()});
 assert.equal(delivered,12);
 assert.equal(cancelled,true);
});
test('a response body that stalls times out and the next batch can succeed',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const reading=deferred<void>();
 let calls=0,delivered=0;
 const load=createRouteLoader(async (url,init)=>{
  if(++calls>1)return responseFor(url);
  const stream=new ReadableStream<Uint8Array>({
   start(body){
    init!.signal!.addEventListener('abort',()=>body.error(new Error('Timed out')),{once:true});
    reading.resolve();
   }
  });
  return new Response(stream);
 },0);
 const work=load(origin,spots.slice(0,100),new AbortController().signal,batch=>{delivered+=batch.length});
 await reading.promise;
 t.mock.timers.tick(20_000);
 await work;
 assert.equal(calls,3);
 assert.equal(delivered,100);
});
async function until(check:()=>boolean){for(let i=0;i<100&&!check();i++)await new Promise(r=>setTimeout(r,2));assert.ok(check(),'request did not start')}

test('prioritizes selected and visible locations, then nearest remaining locations',async()=>{
 const items=Array.from({length:30},(_,i)=>({...sample,id:String(i),lat:origin.lat+(30-i)/100,lng:origin.lng,accessAudit:undefined,parking:undefined}));
 const batches:string[][]=[];
 const load=createRouteLoader(async url=>responseFor(url),0);
 await load(origin,items,new AbortController().signal,batch=>batches.push(batch.map(s=>s.id)),()=>['29','27','28']);
 assert.deepEqual(batches[0].slice(0,5),['29','27','28','26','25']);
 assert.deepEqual(batches.map(batch=>batch.length),[12,18]);
 assert.equal(new Set(batches.flat()).size,30);
});

test('rechecks visible priorities when a queued request starts',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[];
 const batches:string[][]=[];let priority=['199'];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,30);
 const work=load(origin,spots,new AbortController().signal,batch=>batches.push(batch.map(s=>s.id)),()=>priority);
 await until(()=>pending.length===1);priority=['198'];
 await until(()=>pending.length===2);
 pending[0].resolve(response(12));pending[1].resolve(response(99));
 await until(()=>pending.length===3);pending[2].resolve(response(89));await work;
 assert.equal(batches[0][0],'199');
 assert.equal(batches[1][0],'198');
 assert.equal(new Set(batches.flat()).size,200);
});

test('limits concurrent requests to two and keeps every initial destination',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[],delivered:string[]=[];
 let active=0,maximum=0;
 const load=createRouteLoader((()=>{active++;maximum=Math.max(maximum,active);const d=deferred<Response>();pending.push(d);return d.promise.finally(()=>active--)}) as typeof fetch,0);
 const work=load(origin,spots,new AbortController().signal,batch=>delivered.push(...batch.map(s=>s.id)));
 await until(()=>pending.length===2);assert.equal(maximum,2);
 pending[1].resolve(response(99));await until(()=>pending.length===3);
 assert.equal(maximum,2);pending[2].resolve(response(89));pending[0].resolve(response(12));await work;
 assert.equal(delivered.length,200);assert.equal(new Set(delivered).size,200);
});

test('uses a single small request and absorbs a suitable remainder into the first batch',async()=>{
 for(const [count,expected] of [[24,[24]],[111,[12,99]],[120,[21,99]],[123,[24,99]],[124,[12,99,13]]] as const){
  const sizes:number[]=[];
  await createRouteLoader(async url=>responseFor(url),0)(origin,spots.slice(0,count),new AbortController().signal,batch=>sizes.push(batch.length));
  assert.deepEqual(sizes,[...expected]);
 }
});

test('publishes each successful batch before the next response and continues after failure',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,0);
 const delivered:string[][]=[];
 const work=load(origin,spots,new AbortController().signal,(batch)=>delivered.push(batch.map(s=>s.id)));
 await until(()=>pending.length===2);
 pending[1].resolve(new Response('',{status:503}));await until(()=>pending.length===3);
 pending[2].resolve(response(89));await until(()=>delivered.length===1);
 assert.equal(delivered[0].length,89);
 assert.equal(pending.length,3);
 pending[0].resolve(response(12));await until(()=>pending.length===4);
 pending[3].resolve(response(99));await work;
 assert.deepEqual(delivered.map(batch=>batch.length),[89,12,99]);
 assert.equal(new Set(delivered.flat()).size,200);
});

test('a failed run can recover and cancelled work cannot publish a late response',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,0);
 const old=new AbortController(),delivered:string[]=[];
 const stale=load(origin,spots.slice(0,1),old.signal,()=>delivered.push('old'));
 await until(()=>pending.length===1);old.abort();
 const next=load({lat:46,lng:-122},spots.slice(0,1),new AbortController().signal,()=>delivered.push('new'));
 await until(()=>pending.length===2);pending[1].resolve(new Response('',{status:400}));await next;
 const retry=load({lat:46,lng:-122},spots.slice(0,1),new AbortController().signal,()=>delivered.push('retry'));
 await until(()=>pending.length===3);pending[2].resolve(response(1));await retry;
 pending[0].resolve(response(1));await stale;
 assert.deepEqual(delivered,['retry']);
});

test('retries transport failures and HTTP 408 after every initial batch',async()=>{
 const calls:number[]=[];const delivered:string[]=[];
 const load=createRouteLoader(async url=>{
  calls.push(calls.length);
  if(calls.length===1)throw new TypeError('Network error');
  if(calls.length===2)return new Response('',{status:408});
  return responseFor(url);
 },0);
 await load(origin,spots,new AbortController().signal,batch=>delivered.push(batch[0].id));
 assert.equal(calls.length,5);
 assert.deepEqual(delivered,['111','0','12']);
});

test('does not retry permanent HTTP or malformed routing responses',async()=>{
 for(const failed of [new Response('',{status:400}),new Response('{'),new Response(JSON.stringify({code:'NoRoute'}))]){
  let calls=0,delivered=0;
  const load=createRouteLoader(async()=>{calls++;return failed},0);
  await load(origin,spots.slice(0,1),new AbortController().signal,()=>delivered++);
  assert.equal(calls,1);
  assert.equal(delivered,0);
 }
});

test('rate limiting delays remaining traffic and the failed batch receives a second turn',async()=>{
 const starts:number[]=[],delivered:string[]=[];
 const load=createRouteLoader(async url=>{
  starts.push(Date.now());
  if(starts.length===1)return new Response('',{status:429,headers:{'Retry-After':'1'}});
  return responseFor(url);
 },0);
 await load(origin,spots.slice(0,100),new AbortController().signal,batch=>delivered.push(batch[0].id));
 assert.ok(starts[1]-starts[0]>=1000);
 assert.deepEqual(delivered,['12','0']);
});

test('a repeatedly unavailable batch receives only one retry',async()=>{
 let calls=0,delivered=0;
 const load=createRouteLoader(async()=>{calls++;return new Response('',{status:503})},0);
 await load(origin,spots.slice(0,1),new AbortController().signal,()=>delivered++);
 assert.equal(calls,2);
 assert.equal(delivered,0);
});

test('cancellation discards retries queued by earlier batches',async()=>{
 const controller=new AbortController();let calls=0,delivered=0;
 const load=createRouteLoader(async()=>{
  if(++calls===1)return new Response('',{status:503});
  controller.abort();
  throw new Error('Cancelled');
 },0);
 await load(origin,spots.slice(0,100),controller.signal,()=>delivered++);
 assert.equal(calls,2);
 assert.equal(delivered,0);
});

test('overlapping runs space request starts even when the first run is cancelled',async()=>{
 const starts:number[]=[],pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{starts.push(Date.now());const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,30);
 const first=new AbortController();const a=load(origin,spots.slice(0,1),first.signal,()=>{});
 await until(()=>starts.length===1);first.abort();
 const b=load(origin,spots.slice(0,1),new AbortController().signal,()=>{});
 await until(()=>starts.length===2);assert.ok(starts[1]-starts[0]>=30);
 pending[0].resolve(response(1));pending[1].resolve(response(1));await Promise.all([a,b]);
});
