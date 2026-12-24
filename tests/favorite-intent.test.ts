import {test} from 'node:test';
import assert from 'node:assert/strict';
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
 await prepareFavoriteCallback(nonce,'https://project.supabase.co');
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
 assert.equal(await takeFavoriteIntent('account-a'),null);
 nonce=begin();
 confirmFavoritePassword(nonce,'account-a');
 clearFavoriteIntentForOwner('account-b');
 assert.equal(await takeFavoriteIntent('account-a'),'river');
 clearFavoriteIntentForOwner('account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 nonce=begin();
 Object.defineProperty(globalThis,'document',{value:{cookie:`${verifierCookieName('https://project.supabase.co')}=verifier`},configurable:true});
 await prepareFavoriteCallback(nonce,'https://project.supabase.co');
 discardPendingFavoriteIntent();
 assert.equal(await takeFavoriteIntent('account-a'),null);
});

test('missing verifier, stale selections, and URL-only visits cannot authorize a save',async()=>{
 const b=browser();
 assert.equal(enterFavoriteSignIn(),null);
 assert.equal(await takeFavoriteIntent('account-a'),null);
 const nonce=begin();
 await assert.rejects(prepareFavoriteCallback(nonce,'https://project.supabase.co'));
 const key='bank-bend-favorite-intent-v1';
 const expired=JSON.parse(b.local.getItem(key)!); expired.expires=Date.now()-1;
 b.local.setItem(key,JSON.stringify(expired));
 confirmFavoritePassword(nonce,'account-a');
 assert.equal(await takeFavoriteIntent('account-a'),null);
 assert.equal(cookieValue('other=1; name=a%3Db','name'),'a=b');
});
