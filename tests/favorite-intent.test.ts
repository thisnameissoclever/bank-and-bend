import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserClient} from '@supabase/ssr';
import {createFavoriteCookieObserver} from '../lib/auth/client.ts';
import {clearFavoriteIntentForOwner,completeFavoriteCallback,confirmFavoritePassword,cookieValue,discardFavoriteIntent,discardPendingFavoriteIntent,enterFavoriteSignIn,favoriteDestination,finishFavoriteIntent,prepareFavoriteCallback,startFavoriteSignIn,takeFavoriteIntents,verifierCookieName,verifierDigest} from '../lib/favorite-intent.ts';

class MemoryStorage {
 private values=new Map<string,string>();
 get length(){return this.values.size;}
 key(index:number){return [...this.values.keys()][index]??null;}
 getItem(key:string){return this.values.get(key)??null;}
 setItem(key:string,value:string){this.values.set(key,String(value));}
 removeItem(key:string){this.values.delete(key);}
}
function browser(){
 const local=new MemoryStorage(), session=new MemoryStorage();
 let cookies='', destination='';
 Object.defineProperty(globalThis,'localStorage',{value:local,configurable:true});
 Object.defineProperty(globalThis,'sessionStorage',{value:session,configurable:true});
 Object.defineProperty(globalThis,'document',{value:{get cookie(){return cookies;},set cookie(value:string){if(value.includes('Max-Age=0')) cookies='';else cookies=value;}},configurable:true});
 Object.defineProperty(globalThis,'window',{value:{location:{pathname:'/',search:'?filters=trout',hash:'#spot=river',assign(value:string){destination=value;}}},configurable:true});
 return {local,session,get destination(){return destination;},cookie(value:string){cookies=value;}};
}
function begin(spot='river'){
 startFavoriteSignIn(spot,'signup');
 const nonce=enterFavoriteSignIn();
 assert.ok(nonce);
 return nonce;
}

test('password sign-in binds the explicit choice and preserves the destination',async()=>{
 const b=browser(), nonce=begin();
 assert.match(b.destination,/mode=signup/);
 assert.equal(favoriteDestination(nonce),'/?filters=trout#spot=river');
 assert.equal(enterFavoriteSignIn(),null);
 confirmFavoritePassword(nonce,'account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 finishFavoriteIntent('account-a','other');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 finishFavoriteIntent('account-a','river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
});

test('callback resumes in another tab only with a matching verifier proof',async()=>{
 const b=browser(), nonce=begin(), name=verifierCookieName('https://project.supabase.co');
 const verifier='base64-test-verifier-cookie';
 b.cookie(`${name}=${verifier}`);
 await prepareFavoriteCallback(nonce,await verifierDigest(verifier));
 Object.defineProperty(globalThis,'sessionStorage',{value:new MemoryStorage(),configurable:true});
 const reference='11111111-1111-4111-8111-111111111111';
 const proof=(digest:string,owner='account-a')=>`bank-bend-favorite-proof-${digest}=${encodeURIComponent(JSON.stringify({digest,owner,reference,expires:Date.now()+30000}))}`;
 b.cookie(proof('a'.repeat(64)));
 assert.equal(completeFavoriteCallback(reference),null);
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 b.cookie(proof(await verifierDigest(verifier)));
 assert.equal(completeFavoriteCallback(reference),'/?filters=trout#spot=river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 assert.equal(completeFavoriteCallback(reference),null);
 finishFavoriteIntent('account-a','river');
 b.cookie(proof(await verifierDigest(verifier)));
 assert.equal(completeFavoriteCallback(reference),null);
});

test('overlapping callback proofs preserve each destination and account',async()=>{
 browser();
 const first=begin('river');
 await prepareFavoriteCallback(first,'a'.repeat(64));
 window.location.hash='#spot=lake';
 const second=begin('lake');
 await prepareFavoriteCallback(second,'b'.repeat(64));
 const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 const cookies=new Map<string,string>();
 for(const [digest,reference,owner] of [['a'.repeat(64),a,'account-a'],['b'.repeat(64),b,'account-b']]){
  cookies.set('bank-bend-favorite-proof-'+digest,encodeURIComponent(JSON.stringify({digest,reference,owner,expires:Date.now()+30000})));
 }
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  get cookie(){return [...cookies].map(([key,value])=>`${key}=${value}`).join('; ');},
  set cookie(value:string){cookies.delete(value.slice(0,value.indexOf('=')));},
 }});
 assert.equal(completeFavoriteCallback(b),'/?filters=trout#spot=lake');
 assert.equal(cookies.size,1);
 assert.deepEqual(await takeFavoriteIntents('account-b'),['lake']);
 assert.equal(completeFavoriteCallback(a),'/?filters=trout#spot=river');
 assert.equal(cookies.size,0);
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 assert.equal(completeFavoriteCallback(a),null);
});

test('guest, recovery, unrelated sign-in, account changes, and deletion cannot transfer a selection',async()=>{
 browser();
 let nonce=begin();
 discardFavoriteIntent(nonce);
 confirmFavoritePassword(nonce,'account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 nonce=begin();
 confirmFavoritePassword('unrelated','account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 confirmFavoritePassword(nonce,'account-a');
 assert.deepEqual(await takeFavoriteIntents('account-b'),[]);
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 finishFavoriteIntent('account-a','river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 nonce=begin();
 confirmFavoritePassword(nonce,'account-a');
 clearFavoriteIntentForOwner('account-b');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 clearFavoriteIntentForOwner('account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 nonce=begin();
 Object.defineProperty(globalThis,'document',{value:{cookie:`${verifierCookieName('https://project.supabase.co')}=verifier`},configurable:true});
 await prepareFavoriteCallback(nonce,await verifierDigest('verifier'));
 discardPendingFavoriteIntent();
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
});

test('missing verifier, stale selections, and URL-only visits cannot authorize a save',async()=>{
 const b=browser();
 assert.equal(enterFavoriteSignIn(),null);
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 const nonce=begin();
 await assert.rejects(prepareFavoriteCallback(nonce,null));
 const key='bank-bend-favorite-intent-v2:'+nonce;
 const expired=JSON.parse(b.local.getItem(key)!); expired.expires=Date.now()-1;
 b.local.setItem(key,JSON.stringify(expired));
 confirmFavoritePassword(nonce,'account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
 assert.equal(b.local.getItem(key),null);
 assert.equal(cookieValue('other=1; name=a%3Db','name'),'a=b');
});

test('separate accounts and multiple choices retain their own pending saves',async()=>{
 browser();
 const first=begin('river'); confirmFavoritePassword(first,'account-a');
 const guest=begin('lake'); discardFavoriteIntent(guest);
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 const other=begin('pond'); confirmFavoritePassword(other,'account-b');
 const another=begin('creek'); confirmFavoritePassword(another,'account-a');
 const duplicate=begin('river'); confirmFavoritePassword(duplicate,'account-a');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river','creek']);
 assert.deepEqual(await takeFavoriteIntents('account-b'),['pond']);
 finishFavoriteIntent('account-b','pond');
 assert.deepEqual(await takeFavoriteIntents('account-b'),[]);
 finishFavoriteIntent('account-a','river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['creek']);
 finishFavoriteIntent('account-a','creek');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
});

test('a verified favorite survives a long outage while an unverified attempt expires',async()=>{
 const b=browser();
 const verified=begin('river'); confirmFavoritePassword(verified,'account-a');
 const abandoned=begin('pond');
 for(const nonce of [verified,abandoned]){
  const key='bank-bend-favorite-intent-v2:'+nonce;
  const value=JSON.parse(b.local.getItem(key)!); value.expires=Date.now()-1000;
  b.local.setItem(key,JSON.stringify(value));
 }
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 assert.equal(b.local.getItem('bank-bend-favorite-intent-v2:'+abandoned),null);
 finishFavoriteIntent('account-a','river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),[]);
});

test('overlapping SDK sign-ins bind the selection to the initiating verifier',async()=>{
 browser(); const nonce=begin();
 const jar=new Map<string,string>();
 const doc={get cookie(){return [...jar].map(([key,value])=>`${key}=${value}`).join('; ');},set cookie(line:string){
  const first=line.split(';')[0], index=first.indexOf('=');
  const key=first.slice(0,index), value=first.slice(index+1);
  if(/max-age=0/i.test(line))jar.delete(key);else jar.set(key,value);
 }};
 Object.defineProperty(globalThis,'document',{value:doc,configurable:true});
 Object.defineProperty(globalThis,'window',{value:{document:doc,location:{href:'https://bank.test/',origin:'https://bank.test'},addEventListener(){},removeEventListener(){}},configurable:true});
 const url='https://project.supabase.co';
 const first=createFavoriteCookieObserver(url),second=createFavoriteCookieObserver(url);
 const options=(cookies:typeof first.cookies)=>({cookies,isSingleton:false,auth:{autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async()=>{throw new Error('Unexpected network request');}}});
 const a=createBrowserClient(url,'public-key',options(first.cookies));
 const c=createBrowserClient(url,'public-key',options(second.cookies));
 let attemptB:Awaited<ReturnType<typeof second.observe>>|null=null;
 const completedA=await first.observe(async()=>{
  const result=await a.auth.signInWithOAuth({provider:'google',options:{skipBrowserRedirect:true}});
  attemptB=await second.observe(()=>c.auth.signInWithOAuth({provider:'apple',options:{skipBrowserRedirect:true}}));
  return result;
 });
 assert.ok(attemptB);
 const completedB=attemptB as {result:{error:unknown};digest:string|null};
 assert.equal(completedA.result.error,null);
 assert.equal(completedB.result.error,null);
 assert.ok(completedA.digest && completedB.digest);
 assert.notEqual(completedA.digest,completedB.digest);
 await prepareFavoriteCallback(nonce,completedA.digest);
 const reference='11111111-1111-4111-8111-111111111111';
 const proof=(digest:string,owner:string)=>`bank-bend-favorite-proof-${digest}=${encodeURIComponent(JSON.stringify({digest,owner,reference,expires:Date.now()+30000}))}`;
 Object.defineProperty(globalThis,'document',{value:{get cookie(){return cookie;},set cookie(_value:string){cookie='';}},configurable:true});
 let cookie=proof(completedB.digest!,'account-b');
 assert.equal(completeFavoriteCallback(reference),null);
 assert.deepEqual(await takeFavoriteIntents('account-b'),[]);
 cookie=proof(completedA.digest!,'account-a');
 assert.equal(completeFavoriteCallback(reference),'/?filters=trout#spot=river');
 assert.deepEqual(await takeFavoriteIntents('account-a'),['river']);
 await a.auth.dispose(); await c.auth.dispose();
});
