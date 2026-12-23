import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifiedIdentity} from '../lib/auth/verified-identity.ts';
import {safeReturnPath} from '../lib/auth/return-path.ts';
import {requestVerification} from '../lib/auth/request-identity.ts';
import {readFileSync} from 'node:fs';

test('unverified and expired accounts never trigger a private ownership lookup',async()=>{
 let queries=0;
 const lookup=async()=>{queries++;return 'legacy-owner';};
 for(const error of [{name:'AuthSessionMissingError'},{name:'AuthApiError',status:401},{name:'AuthApiError',status:403}]){
  assert.equal(await verifiedIdentity(async()=>({data:{user:{id:'untrusted'}},error}),lookup),null);
 }
 assert.equal(await verifiedIdentity(async()=>({data:{user:null},error:null}),lookup),null);
 assert.equal(queries,0);
});
test('authentication outages cannot fall back to an unverified identity',async()=>{
 await assert.rejects(verifiedIdentity(async()=>({data:{user:{id:'untrusted'}},error:{name:'AuthRetryableFetchError',status:503}}),async()=>{assert.fail('No database lookup permitted');}),/verify/);
});
test('only the verified account is used to resolve a migrated journal',async()=>{
 const verify=async()=>({data:{user:{id:'verified-account'}},error:null});
 assert.equal(await verifiedIdentity(verify,async id=>{assert.equal(id,'verified-account');return 'legacy-owner';}),'legacy-owner');
 assert.equal(await verifiedIdentity(verify,async()=>null),'verified-account');
});
test('OAuth return destinations stay within the map and cannot loop through auth',()=>{
 for(const value of ['//outside.example','https://outside.example','/\\outside.example','/auth/callback','/auth/complete','/auth/sign-in','\n//outside.example'])assert.equal(safeReturnPath(value),'/');
 assert.equal(safeReturnPath('/?filters=lake#spot=example'),'/?filters=lake#spot=example');
});

test('bearer credentials select the verified account and its migrated identity',async()=>{
 const cookie=async()=>{assert.fail('Bearer requests must not use cookies');};
 const token=async(value:string)=>({data:{user:{id:value==='native.token'?'native-account':'other-account'}},error:null});
 const lookup=async(id:string)=>id==='native-account'?'legacy-native':null;
 const identity=(value:string)=>verifiedIdentity(()=>requestVerification(new Request('https://example.test',{headers:{authorization:`Bearer ${value}`}}),cookie,token),lookup);
 assert.equal(await identity('native.token'),'legacy-native');
 assert.equal(await identity('other.token'),'other-account');
});

test('invalid and mixed authorization never falls back to cookies or resolves ownership',async()=>{
 const cookie=async()=>{assert.fail('Explicit authorization must not use cookies');};
 const verify=async()=>({data:{user:{id:'untrusted'}},error:{name:'AuthApiError',status:401}});
 const lookup=async()=>{assert.fail('Unverified identity must not reach ownership lookup');};
 for(const authorization of ['', 'Bearer', 'Bearer ', 'Basic abc', 'Bearer abc, Bearer def', 'Bearer abc def', 'Bearer abc,def']){
  const request=new Request('https://example.test',{headers:{authorization}});
  assert.equal(await verifiedIdentity(()=>requestVerification(request,cookie,verify),lookup),null,authorization);
 }
 assert.equal(await verifiedIdentity(()=>requestVerification(new Request('https://example.test',{headers:{authorization:'Bearer rejected'}}),cookie,verify),lookup),null);
});

test('missing authorization uses only the cookie session',async()=>{
 const verifyCookie=async()=>({data:{user:{id:'cookie-account'}},error:null});
 const verifyToken=async()=>{assert.fail('A missing token must not be verified');};
 for(const request of [undefined,new Request('https://example.test')]){
  assert.equal(await verifiedIdentity(()=>requestVerification(request,verifyCookie,verifyToken),async()=>null),'cookie-account');
 }
});

test('both handlers pass their requests to authentication on each supported API',()=>{
 for(const name of ['me','availability','scoring']){
  const source=readFileSync(new URL(`../app/api/${name}/route.ts`,import.meta.url),'utf8');
  assert.equal((source.match(/getUserId\(req\)/g)??[]).length,2,name);
  assert.doesNotMatch(source,/getUserId\(\)/,name);
 }
});
