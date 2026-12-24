import {test} from 'node:test';
import assert from 'node:assert/strict';
import {saveFavorite} from '../lib/favorite-store.ts';
import {favoriteActionsDisabled,attemptFavoriteMigration,applyDeviceFavorites,readDeviceFavorites,refreshJournalDraft,claimFavoriteMigration,finishFavoriteMigration,clearFavoriteMigration,DEVICE_FAVORITES_KEY,FAVORITE_MIGRATION_KEY} from '../lib/favorites.ts';
import type {JournalRecord,Spot} from '../lib/model.ts';

const record:JournalRecord={visited:true,rating:9,notes:'Quiet bank. No bites.',lastVisited:'2026-10-25',favorite:false,revision:3};
const spot={id:'river',history:{visited:true}} as Spot;
test('device favorites survive serialization and preserve unrelated journal fields',()=>{
 const choices=readDeviceFavorites(JSON.stringify({river:true,missing:true,bad:'true'}),[spot,{...spot,id:'bad'}]);
 assert.deepEqual(choices,{river:true});
 const journal={river:record};
 assert.deepEqual(applyDeviceFavorites(journal,[spot],choices).river,{...record,favorite:true});
 assert.equal(journal.river.favorite,false);
 assert.equal(applyDeviceFavorites({},[spot],choices).river.visited,true);
 assert.equal(applyDeviceFavorites({},[spot],{river:false}).river.favorite,false);
 for(const value of ['null','[]','broken',null])assert.deepEqual(readDeviceFavorites(value,[spot]),{});
});

test('changing favorites preserves an unfinished comment and permits its later save',()=>{
 const draft={...record,notes:'An unfinished new comment',rating:8};
 const current={...record,favorite:true,revision:4};
 assert.deepEqual(refreshJournalDraft(draft,record,current),{...draft,favorite:true,revision:4});
 assert.deepEqual(refreshJournalDraft(record,record,current),current);
});

test('other simultaneous journal changes keep the old revision to prevent an overwrite',()=>{
 const draft={...record,notes:'My unsaved comment'};
 const current={...record,notes:'A comment from another device',favorite:true,revision:5};
 assert.deepEqual(refreshJournalDraft(draft,record,current),draft);
});


function memoryStorage(initial:Record<string,string>={}) {
 const values=new Map(Object.entries(initial));
 return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)},removeItem:(key:string)=>{values.delete(key)}};
}
const locks={request:async (_name:string,callback:()=>unknown)=>callback()} as unknown as Pick<LockManager,'request'>;

test('legacy migration claims positive known choices once for the first account',async()=>{
 const other={...spot,id:'other'};
 const storage=memoryStorage({[DEVICE_FAVORITES_KEY]:JSON.stringify({river:true,other:false,unknown:true})});
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot,other],locks),['river']);
 assert.equal(storage.getItem(DEVICE_FAVORITES_KEY),null);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-b',[spot,other],locks),[]);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot,other],locks),['river']);
 await finishFavoriteMigration(storage,'owner-b','river',locks);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot,other],locks),['river']);
 await finishFavoriteMigration(storage,'owner-a','river',locks);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot,other],locks),[]);
});

test('migration keeps the claimed queue across failed writes and retries',async()=>{
 const storage=memoryStorage({[DEVICE_FAVORITES_KEY]:JSON.stringify({river:true})});
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot],locks),['river']);
 const failing={...storage,setItem:()=>{throw new Error('storage failed')}};
 await assert.rejects(finishFavoriteMigration(failing,'owner-a','river',locks));
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-b',[spot],locks),[]);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot],locks),['river']);
 clearFavoriteMigration(storage,'owner-b');
 assert.ok(storage.getItem(FAVORITE_MIGRATION_KEY));
 clearFavoriteMigration(storage,'owner-a');
 assert.equal(storage.getItem(FAVORITE_MIGRATION_KEY),null);
});

test('a failed claim keeps unowned favorites and an unavailable lock fails closed',async()=>{
 const storage=memoryStorage({[DEVICE_FAVORITES_KEY]:JSON.stringify({river:true})});
 const failing={...storage,setItem:()=>{throw new Error('storage failed')}};
 await assert.rejects(claimFavoriteMigration(failing,'owner-a',[spot],locks));
 assert.ok(storage.getItem(DEVICE_FAVORITES_KEY));
 await assert.rejects(claimFavoriteMigration(storage,'owner-a',[spot]));
 assert.ok(storage.getItem(DEVICE_FAVORITES_KEY));
});


test('a journal revision conflict keeps the pending favorite; an explicit local removal clears it',async()=>{
 const storage=memoryStorage({[DEVICE_FAVORITES_KEY]:JSON.stringify({river:true})});
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot],locks),['river']);
 const changedJournal={...record,notes:'Edited on another device',revision:4};
 const conflict=await attemptFavoriteMigration(record,async()=>changedJournal);
 assert.equal(conflict.saved,false);
 assert.equal(conflict.record.notes,'Edited on another device');
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot],locks),['river']);
 const retried=await attemptFavoriteMigration(conflict.record,async()=>({...changedJournal,favorite:true,revision:5}));
 assert.equal(retried.saved,true);
 await finishFavoriteMigration(storage,'owner-a','river',locks);
 assert.deepEqual(await claimFavoriteMigration(storage,'owner-a',[spot],locks),[]);

 const second=memoryStorage({[DEVICE_FAVORITES_KEY]:JSON.stringify({river:true})});
 await claimFavoriteMigration(second,'owner-a',[spot],locks);
 await finishFavoriteMigration(second,'owner-a','river',locks);
 assert.deepEqual(await claimFavoriteMigration(second,'owner-a',[spot],locks),[]);
 let calls=0;
 const alreadySaved=await attemptFavoriteMigration({...record,favorite:true},async()=>{calls++;return record});
 assert.equal(alreadySaved.saved,true);
 assert.equal(calls,0);
});


test('favorite actions require a settled and valid account state',()=>{
 const cases:[string,boolean,boolean,string,boolean,boolean][]=[
  ['initial unknown',false,true,'unconfirmed',false,true],
  ['initial request failed',true,false,'unconfirmed',false,true],
  ['confirmed guest',true,false,'guest',false,false],
  ['confirmed account',true,false,'account-a',false,false],
  ['invalidated session',true,false,'account-a',true,true],
  ['invalid owner',true,false,'invalid',false,true],
  ['refresh in progress',true,true,'account-a',false,true],
  ['successful retry',true,false,'account-a',false,false],
 ];
 for(const [label,hydrated,refreshing,owner,invalid,expected] of cases)
  assert.equal(favoriteActionsDisabled(hydrated,refreshing,owner,invalid),expected,label);
});
