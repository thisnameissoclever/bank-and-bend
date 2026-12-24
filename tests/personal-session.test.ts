import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pendingPreferencesKey, personalWriteState, postPersonal, recoverLegacyPreferences, saveDevicePreferences, visiblePreferences, supersedeDevicePreferences, DEVICE_PREFERENCES_KEY} from '../lib/personal-session.ts';

test('personal writes bind every operation to the captured identity', async () => {
 const original = globalThis.fetch;
 try {
  const sent: Array<{owner:string|null;kind:string;keepalive:boolean|undefined}> = [];
  globalThis.fetch = async (_url, init) => {
   sent.push({owner:new Headers(init?.headers).get('X-Confirmed-Account'),kind:JSON.parse(String(init?.body)).kind,keepalive:init?.keepalive});
   return Response.json({});
  };
  for (const kind of ['favorite','record','preferences']) {
   await postPersonal('account-A',{kind},(response, owner)=>assert.equal(personalWriteState(response.status,owner,'account-A',false),'current'),kind==='preferences');
  }
  assert.deepEqual(sent.map(x=>[x.owner,x.kind]),[['account-A','favorite'],['account-A','record'],['account-A','preferences']]);
  assert.equal(sent[2].keepalive,true);
 } finally { globalThis.fetch=original; }
});

test('unauthorized, replaced, and late writes cannot be accepted', async () => {
 for (const status of [401,412]) assert.equal(personalWriteState(status,'A','A',false),'invalidate');
 assert.equal(personalWriteState(200,'A','B',false),'stale');
 assert.equal(personalWriteState(200,'A','A',true),'stale');
 assert.notEqual(pendingPreferencesKey('A'),pendingPreferencesKey('B'));
 assert.notEqual(pendingPreferencesKey('A'),'bank-bend-pending-v1');
});

function storage(initial: Record<string,string> = {}) {
 const data = new Map(Object.entries(initial));
 return {data, getItem(key:string) {return data.get(key) ?? null;}, setItem(key:string,value:string) {data.set(key,value);}, removeItem(key:string) {data.delete(key);}};
}
test('ownerless legacy queue is normalized and recovered only to device preferences', () => {
 const store = storage({[DEVICE_PREFERENCES_KEY]:JSON.stringify({mapLayer:'map'}),'bank-bend-pending-v1':JSON.stringify({mapLayer:'satellite',sort:'score:travelFit',filters:{waterType:'all'}})});
 const recovered = recoverLegacyPreferences(store);
 assert.equal(recovered.mapLayer,'satellite'); assert.equal(recovered.sort,'drive');
 assert.deepEqual((recovered.filters as {waterType:string[]}).waterType,[]);
 assert.equal(store.data.has('bank-bend-pending-v1'),false);
 const remote = {mapLayer:'map',sort:'name'};
 assert.deepEqual(visiblePreferences(remote,{},{}),remote);
});
test('recovery saves before removing the old key and does not replay a stale queue', () => {
 const store = storage({'bank-bend-pending-v1':JSON.stringify({sort:'drive'})});
 const blocked = {...store,setItem() {throw new Error('full');}};
 assert.throws(()=>recoverLegacyPreferences(blocked));
 assert.equal(store.data.has('bank-bend-pending-v1'),true);
 const noRemove = {...store,removeItem() {throw new Error('blocked');}};
 assert.equal(recoverLegacyPreferences(noRemove).sort,'drive');
 saveDevicePreferences(store,{sort:'name'});
 assert.equal(recoverLegacyPreferences(store).sort,'name');
});
test('unconfirmed edits stay visible through refresh without entering either account queue', () => {
 const accountA = {sort:'name',mapLayer:'map'}, accountB = {sort:'overall',mapLayer:'map'};
 let overlay: Partial<typeof accountA> = {sort:'drive'};
 const pendingA: Partial<typeof accountA> = {mapLayer:'satellite'};
 assert.deepEqual(visiblePreferences(accountA,pendingA,overlay),{sort:'drive',mapLayer:'satellite'});
 assert.deepEqual(pendingA,{mapLayer:'satellite'});
 assert.deepEqual(visiblePreferences(accountA,{},overlay),{sort:'drive',mapLayer:'map'});
 overlay = supersedeDevicePreferences(overlay,{sort:'overall'});
 assert.deepEqual(visiblePreferences(accountA,{sort:'overall'},overlay),{sort:'overall',mapLayer:'map'});
 assert.deepEqual(visiblePreferences(accountB,{},{}),accountB);
});
