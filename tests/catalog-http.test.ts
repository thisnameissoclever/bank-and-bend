import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogResponse} from '../lib/catalog-http.ts';
import type {CatalogVersionHandler} from '../lib/catalog-http.ts';

const request=(tag?:string)=>new Request('https://example.test/api/catalog/v1/list',{headers:tag?{'If-None-Match':tag}:{}});
const list={body:'{"list":true}',tag:'abc'};
const shards=Array.from({length:32},(_,i)=>({body:`{"shard":${i}}`,tag:`tag${i}`}));
test('dispatches only known versions and files without calling list for shards',async()=>{
 let calls=0;
 const v1:CatalogVersionHandler={shards,list:async()=>{calls++;return list;}};
 const versions=new Map([['v1',v1],['v2',{shards:[],list:async()=>({body:'v2',tag:'v2'})}]]);
 for(const file of ['0','31'])assert.equal((await catalogResponse(request(),'v1',file,versions)).status,200);
 assert.equal(calls,0);
 for(const [version,file] of [['','list'],['v3','list'],['v1','32'],['v1','01'],['v1','-1'],['v1','constructor'],['v1','__proto__']])assert.equal((await catalogResponse(request(),version,file,versions)).status,404);
 assert.equal(await (await catalogResponse(request(),'v2','list',versions)).text(),'v2');
 assert.equal(await (await catalogResponse(request(),'v1','list',versions)).text(),list.body);
 assert.equal(calls,1);
});
test('compares conditional tags and returns an empty 304',async()=>{
 const versions=new Map([['v1',{shards,list:async()=>list}]]);
 for(const tag of ['"abc"','W/"abc"','"other", W/"abc"','*']){
  const response=await catalogResponse(request(tag),'v1','list',versions);
  assert.equal(response.status,304);assert.equal(await response.text(),'');assert.equal(response.headers.get('etag'),'"abc"');
 }
 const response=await catalogResponse(request('"other"'),'v1','list',versions);
 assert.equal(response.status,200);assert.equal(response.headers.get('etag'),'"abc"');
});
test('returns uncached failures and checks live list on every request',async()=>{
 let calls=0;
 const versions=new Map([['v1',{shards,list:async()=>{calls++;if(calls===1)throw Error('private detail');return list;}}]]);
 const failure=await catalogResponse(request(),'v1','list',versions);
 assert.equal(failure.status,503);assert.equal(failure.headers.get('cache-control'),'no-store');assert.equal(await failure.text(),'');
 assert.equal((await catalogResponse(request(),'v1','list',versions)).status,200);
 assert.equal(calls,2);
});
