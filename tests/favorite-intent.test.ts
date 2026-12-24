import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserClient} from '@supabase/ssr';
import {createFavoriteCookieObserver} from '../lib/auth/client.ts';
import {clearFavoriteIntentForOwner,completeFavoriteCallback,confirmFavoritePassword,cookieValue,discardFavoriteIntent,discardPendingFavoriteIntent,enterFavoriteSignIn,favoriteDestination,finishFavoriteIntent,prepareFavoriteCallback,startFavoriteSignIn,takeFavoriteIntent,verifierCookieName,verifierDigest} from '../lib/favorite-intent.ts';

class MemoryStorage {
 private values=new Map<string,string>();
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
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 finishFavoriteIntent('account-a','other');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 finishFavoriteIntent('account-a','river');
 assert.equal(await takeFavoriteIntent('account-a'),null);
});

test('callback resumes in another tab only with a matching verifier proof',async()=>{
 const b=browser(), nonce=begin(), name=verifierCookieName('https://project.supabase.co');
 const verifier='base64-test-verifier-cookie';
 b.cookie(`${name}=${verifier}`);
 await prepareFavoriteCallback(nonce,await verifierDigest(verifier));
 Object.defineProperty(globalThis,'sessionStorage',{value:new MemoryStorage(),configurable:true});
 const proof=(digest:string,owner='account-a')=>`${'bank-bend-favorite-proof'}=${encodeURIComponent(JSON.stringify({digest,owner,expires:Date.now()+30000}))}`;
 b.cookie(proof('forged'));
 assert.equal(completeFavoriteCallback(),null);
 assert.equal(await takeFavoriteIntent('account-a'),null);
 b.cookie(proof(await verifierDigest(verifier)));
 assert.equal(completeFavoriteCallback(),'/?filters=trout#spot=river');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 assert.equal(completeFavoriteCallback(),null);
 finishFavoriteIntent('account-a','river');
 b.cookie(proof(await verifierDigest(verifier)));
 assert.equal(completeFavoriteCallback(),null);
});

test('guest, recovery, unrelated sign-in, account changes, and deletion cannot transfer a selection',async()=>{
 browser();
 let nonce=begin();
 discardFavoriteIntent(nonce);
 confirmFavoritePassword(nonce,'account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 nonce=begin();
 confirmFavoritePassword('unrelated','account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 confirmFavoritePassword(nonce,'account-a');
 assert.equal(await takeFavoriteIntent('account-b'),null);
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 finishFavoriteIntent('account-a','river');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 nonce=begin();
 confirmFavoritePassword(nonce,'account-a');
 clearFavoriteIntentForOwner('account-b');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 clearFavoriteIntentForOwner('account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 nonce=begin();
 Object.defineProperty(globalThis,'document',{value:{cookie:`${verifierCookieName('https://project.supabase.co')}=verifier`},configurable:true});
 await prepareFavoriteCallback(nonce,await verifierDigest('verifier'));
 discardPendingFavoriteIntent();
 assert.equal(await takeFavoriteIntent('account-a'),null);
});

test('missing verifier, stale selections, and URL-only visits cannot authorize a save',async()=>{
 const b=browser();
 assert.equal(enterFavoriteSignIn(),null);
 assert.equal(await takeFavoriteIntent('account-a'),null);
 const nonce=begin();
 await assert.rejects(prepareFavoriteCallback(nonce,null));
 const key='bank-bend-favorite-intent-v1';
 const expired=JSON.parse(b.local.getItem(key)!); expired.expires=Date.now()-1;
 b.local.setItem(key,JSON.stringify(expired));
 confirmFavoritePassword(nonce,'account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 assert.equal(cookieValue('other=1; name=a%3Db','name'),'a=b');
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
 const proof=(digest:string,owner:string)=>`bank-bend-favorite-proof=${encodeURIComponent(JSON.stringify({digest,owner,expires:Date.now()+30000}))}`;
 Object.defineProperty(globalThis,'document',{value:{get cookie(){return cookie;},set cookie(_value:string){cookie='';}},configurable:true});
 let cookie=proof(completedB.digest!,'account-b');
 assert.equal(completeFavoriteCallback(),null);
 assert.equal(await takeFavoriteIntent('account-b'),null);
 cookie=proof(completedA.digest!,'account-a');
 assert.equal(completeFavoriteCallback(),'/?filters=trout#spot=river');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 await a.auth.dispose(); await c.auth.dispose();
});
