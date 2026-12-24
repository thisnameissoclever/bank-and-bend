import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pendingPreferencesKey, personalWriteState, postPersonal} from '../lib/personal-session.ts';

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
