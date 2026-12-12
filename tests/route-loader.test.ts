import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRouteLoader} from '../lib/route-loader.ts';
import type {Spot} from '../lib/model.ts';

const sample=(JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[])[0];
const spots=Array.from({length:200},(_,i)=>({...sample,id:String(i)}));
const origin={lat:45,lng:-122};
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve}}
function response(count:number){return new Response(JSON.stringify({code:'Ok',durations:[Array(count).fill(600)],distances:[Array(count).fill(1609)],sources:[{distance:0}],destinations:Array(count).fill({distance:0})}),{status:200})}
async function until(check:()=>boolean){for(let i=0;i<100&&!check();i++)await new Promise(r=>setTimeout(r,2));assert.ok(check(),'request did not start')}

test('publishes each successful batch before the next response and continues after failure',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,0);
 const delivered:string[][]=[];
 const work=load(origin,spots,new AbortController().signal,(batch)=>delivered.push(batch.map(s=>s.id)));
 await until(()=>pending.length===1);pending[0].resolve(response(99));
 await until(()=>pending.length===2);assert.equal(delivered.length,1);assert.equal(delivered[0].length,99);
 pending[1].resolve(new Response('',{status:503}));await until(()=>pending.length===3);
 pending[2].resolve(response(2));await work;
 assert.deepEqual(delivered.map(batch=>batch.length),[99,2]);
});

test('a failed run can recover and cancelled work cannot publish a late response',async()=>{
 const pending:ReturnType<typeof deferred<Response>>[]=[];
 const load=createRouteLoader((()=>{const d=deferred<Response>();pending.push(d);return d.promise}) as typeof fetch,0);
 const old=new AbortController(),delivered:string[]=[];
 const stale=load(origin,spots.slice(0,1),old.signal,()=>delivered.push('old'));
 await until(()=>pending.length===1);old.abort();
 const next=load({lat:46,lng:-122},spots.slice(0,1),new AbortController().signal,()=>delivered.push('new'));
 await until(()=>pending.length===2);pending[1].resolve(new Response('',{status:503}));await next;
 const retry=load({lat:46,lng:-122},spots.slice(0,1),new AbortController().signal,()=>delivered.push('retry'));
 await until(()=>pending.length===3);pending[2].resolve(response(1));await retry;
 pending[0].resolve(response(1));await stale;
 assert.deepEqual(delivered,['retry']);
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
