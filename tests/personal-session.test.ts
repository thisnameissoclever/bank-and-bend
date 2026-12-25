import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PreferenceOutbox, mergeNormalizedPreferences, preserveUnconfirmedTabPreferences, saveRecoveredTabPreferences, saveUnconfirmedTabPreferences, tabRecoveredPreferences, clearTabRecoveredPreferences, supersedeTabRecoveredPreferences, clearDeletedAccountPending, receiveAccountDeletion, preferenceLocks, preferenceSyncError, pendingGenerationPrefix, pendingOutboxPrefix, pendingPreferencesKey, personalWriteState, postPersonal, recoverLegacyPreferences, saveDevicePreferences, visiblePreferences, supersedeDevicePreferences, DEVICE_PREFERENCES_KEY} from '../lib/personal-session.ts';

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
 return {data, get length(){return data.size}, key(index:number){return [...data.keys()][index]??null}, getItem(key:string) {return data.get(key) ?? null;}, setItem(key:string,value:string) {data.set(key,value);}, removeItem(key:string) {data.delete(key);}};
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


test('two tabs retain independent edits across failure, reload, and a successful flush', async () => {
 const store=storage({[pendingPreferencesKey('A')]:JSON.stringify({sort:'old'})});
 const a=new PreferenceOutbox(store,'A'), b=new PreferenceOutbox(store,'A');
 a.add({sort:'new'});b.add({mapLayer:'satellite'});
 await assert.rejects(a.flush(async()=>{throw new Error('offline')}));
 const reloaded=new PreferenceOutbox(store,'A');
 assert.deepEqual(reloaded.patch(),{sort:'new',mapLayer:'satellite'});
 let sent:Record<string,unknown>={};await reloaded.flush(async patch=>{sent=patch});
 assert.deepEqual(sent,{sort:'new',mapLayer:'satellite'});
 let again=false;await b.flush(async()=>{again=true});assert.equal(again,false);
});

test('an edit during a send survives and a queued flush reads after acquiring its lock', async () => {
 const store=storage(), a=new PreferenceOutbox(store,'A'), b=new PreferenceOutbox(store,'A');
 let release!:()=>void, started!:()=>void;
 const waiting=new Promise<void>(resolve=>{release=resolve}), posting=new Promise<void>(resolve=>{started=resolve});
 let last=Promise.resolve();
 const locks={request:(_name:string, callback:()=>Promise<unknown>)=>{const next=last.then(callback);last=next.then(()=>{},()=>{});return next}} as unknown as Pick<LockManager,'request'>;
 a.add({sort:'name'});
 const sends:Record<string,unknown>[]=[];
 const first=a.flush(async patch=>{sends.push(patch);started();await waiting},locks);
 await posting;b.add({mapLayer:'satellite'});
 const second=b.flush(async patch=>{sends.push(patch)},locks);
 release();await Promise.all([first,second]);
 assert.deepEqual(sends,[{sort:'name'},{mapLayer:'satellite'}]);assert.deepEqual(a.patch(),{});
});

test('deletion removes only the selected account queue and invalidates open instances', () => {
 const store=storage({[DEVICE_PREFERENCES_KEY]:'device','bank-bend-pending-v1':'guest'});
 const a=new PreferenceOutbox(store,'A'), b=new PreferenceOutbox(store,'B');
 a.add({sort:'name'});b.add({sort:'drive'});store.setItem(pendingPreferencesKey('A'),'{}');
 clearDeletedAccountPending(store,'A');
 assert.equal([...store.data.keys()].some(key=>key.startsWith(pendingGenerationPrefix('A'))),false);
 assert.equal([...store.data.keys()].some(key=>key.startsWith(pendingOutboxPrefix('A'))),false);
 assert.equal(store.getItem(pendingPreferencesKey('A')),null);
 assert.equal(a.add({sort:'overall'}),false);
 assert.deepEqual(b.patch(),{sort:'drive'});
 assert.equal(store.getItem(DEVICE_PREFERENCES_KEY),'device');assert.equal(store.getItem('bank-bend-pending-v1'),'guest');
});

test('unavailable storage retains edits in the current tab', async () => {
 const store=storage();const unavailable={...store,getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}};
 const a=new PreferenceOutbox(unavailable,'A');a.add({sort:'name'});assert.deepEqual(a.patch(),{sort:'name'});
 let sent:Record<string,unknown>={};await a.flush(async patch=>{sent=patch});assert.deepEqual(sent,{sort:'name'});assert.deepEqual(a.patch(),{});
});


test('one marker per owner bounds storage across many open outboxes', () => {
 const store=storage();
 const outboxes=Array.from({length:100},()=>new PreferenceOutbox(store,'A'));
 assert.equal([...store.data.keys()].filter(key=>key.startsWith(pendingGenerationPrefix('A'))).length,1);
 for(const outbox of outboxes) assert.equal(outbox.add({sort:'name'}),true);
 clearDeletedAccountPending(store,'A');
 assert.equal(store.data.size,0);
 for(const outbox of outboxes) assert.equal(outbox.add({sort:'drive'}),false);
});

test('successive edits retain their order when the clock is unchanged', () => {
 const store=storage(), queue=new PreferenceOutbox(store,'A',()=>1000);
 queue.add({sort:'name'});queue.add({sort:'drive'});queue.add({sort:'overall'});
 assert.deepEqual(queue.patch(),{sort:'overall'});
 assert.deepEqual(queue.read().map(entry=>entry.patch.sort),['name','drive','overall']);
});

test('malformed legacy pending data does not prevent newer edits from syncing', async () => {
 const legacyKey=pendingPreferencesKey('A'), store=storage({[legacyKey]:'{invalid'});
 const queue=new PreferenceOutbox(store,'A');queue.add({sort:'drive'});
 let sent:Record<string,unknown>={};await queue.flush(async patch=>{sent=patch});
 assert.deepEqual(sent,{sort:'drive'});assert.equal(store.getItem(legacyKey),'{invalid');
});


test('deletion event clears a queue recreated by a delayed account response', () => {
 const store=storage(), deleted=new Set<string>();
 const other=new PreferenceOutbox(store,'B');other.add({sort:'drive'});
 clearDeletedAccountPending(store,'A');
 const stale=new PreferenceOutbox(store,'A');stale.add({sort:'name'});
 assert.equal(receiveAccountDeletion(store,deleted,'A','A'),true);
 assert.equal(stale.add({sort:'overall'}),false);
 assert.equal([...store.data.keys()].some(key=>key.startsWith(pendingOutboxPrefix('A'))||key.startsWith(pendingGenerationPrefix('A'))),false);
 assert.deepEqual(other.patch(),{sort:'drive'});
 assert.equal(receiveAccountDeletion(store,deleted,'C',undefined),false);
 assert.equal(deleted.has('C'),true);
 assert.deepEqual(other.patch(),{sort:'drive'});
});

test('failed sends identify changes held only in memory', async () => {
 const store=storage();
 const limited={...store,setItem(key:string,value:string){if(key.startsWith(pendingOutboxPrefix('A')))throw new Error('quota');store.setItem(key,value)}};
 const queue=new PreferenceOutbox(limited,'A');queue.add({sort:'name'});
 const networkError=new Error('Network unavailable');
 await assert.rejects(queue.flush(async()=>{throw networkError}));
 assert.equal(queue.hasUnsavedMemory(),true);
 assert.equal(preferenceSyncError(queue,networkError),'Changes are only in this tab. Keep it open until they sync.');
 await queue.flush(async()=>{});assert.equal(queue.hasUnsavedMemory(),false);
 const persisted=new PreferenceOutbox(store,'B');persisted.add({sort:'drive'});
 assert.equal(preferenceSyncError(persisted,networkError),'Network unavailable');
});

test('inaccessible Web Locks falls back without throwing', () => {
 const blocked={get locks():LockManager {throw new Error('denied')}};
 assert.equal(preferenceLocks(blocked),undefined);
});

test('a stale failed acknowledgment preserves entries added during another send', async () => {
 const store=storage(), a=new PreferenceOutbox(store,'A'), b=new PreferenceOutbox(store,'A');
 let rejectStale!:()=>void, started!:()=>void;
 const waiting=new Promise<void>(resolve=>{rejectStale=resolve}), posting=new Promise<void>(resolve=>{started=resolve});
 a.add({sort:'name'});
 const stale=a.flush(async()=>{started();await waiting;throw new Error('conflict')});
 await posting;b.add({mapLayer:'satellite'});
 await b.flush(async()=>{});a.add({sort:'drive'});
 rejectStale();await assert.rejects(stale,/conflict/);
 assert.deepEqual(a.patch(),{sort:'drive'});
});

test('a flush reads the queue after a delayed version snapshot', async () => {
 const store=storage(), slow=new PreferenceOutbox(store,'A'), fast=new PreferenceOutbox(store,'A');
 let release!:()=>void;
 const snapshot=new Promise<void>(resolve=>{release=resolve});
 slow.add({sort:'name'});
 let sent=false;
 const delayed=(async()=>{await snapshot;await slow.flush(async()=>{sent=true})})();
 await fast.flush(async()=>{});
 release();await delayed;
 assert.equal(sent,false);
});


test('fresh ownerless recovery stays visible after account confirmation without entering the outbox', () => {
 const store=storage({[DEVICE_PREFERENCES_KEY]:JSON.stringify({mapLayer:'satellite',stocking:{view:'old'}}),'bank-bend-pending-v1':JSON.stringify({sort:'score:travelFit'})});
 let overlay:Record<string,unknown>={filters:{waterType:['river']}};
 recoverLegacyPreferences(store,patch=>{overlay={...patch,...overlay}});
 const queue=new PreferenceOutbox(store,'A');
 assert.deepEqual(overlay,{sort:'drive',filters:{waterType:['river']}});
 assert.deepEqual(visiblePreferences<Record<string,unknown>>({sort:'name',mapLayer:'map',filters:{}},queue.patch(),overlay),{sort:'drive',mapLayer:'map',filters:{waterType:['river']}});
 assert.deepEqual(queue.patch(),{});
 overlay=supersedeDevicePreferences(overlay,{sort:'overall'});
 assert.deepEqual(visiblePreferences<Record<string,unknown>>({sort:'name'}, {sort:'overall'},overlay).sort,'overall');
});

test('recovery callback runs once even if the legacy key cannot be removed', () => {
 const store=storage({'bank-bend-pending-v1':JSON.stringify({sort:'drive'})});
 const noRemove={...store,removeItem(){throw new Error('blocked')}};
 const recovered:Record<string,unknown>[]=[];
 recoverLegacyPreferences(noRemove,patch=>recovered.push(patch));
 recoverLegacyPreferences(noRemove,patch=>recovered.push(patch));
 assert.deepEqual(recovered,[{sort:'drive'}]);
 assert.equal(store.getItem('bank-bend-pending-v1'),JSON.stringify({sort:'drive'}));
});

test('failed device storage leaves the legacy queue intact without reporting recovery', () => {
 const raw=JSON.stringify({sort:'name'});
 const store=storage({'bank-bend-pending-v1':raw});
 const noSave={...store,setItem(){throw new Error('full')}};
 const recovered:Record<string,unknown>[]=[];
 assert.throws(()=>recoverLegacyPreferences(noSave,patch=>recovered.push(patch)),/full/);
 assert.deepEqual(recovered,[]);
 assert.equal(store.getItem('bank-bend-pending-v1'),raw);
});


test('an existing current-tab edit takes priority over recovered legacy data', () => {
 const store=storage({'bank-bend-pending-v1':JSON.stringify({sort:'name',mapLayer:'satellite'})});
 let overlay:Record<string,unknown>={sort:'drive'};
 recoverLegacyPreferences(store,patch=>{overlay={...patch,...overlay}});
 assert.deepEqual(overlay,{sort:'drive',mapLayer:'satellite'});
});


test('recovered ownerless preferences survive same-tab remount and remain outside the account outbox', () => {
 const tab=storage(), persistent=storage(), queue=new PreferenceOutbox(persistent,'A');
 saveRecoveredTabPreferences(tab,{sort:'drive',mapLayer:'satellite'});
 assert.deepEqual(tabRecoveredPreferences(tab,undefined),{sort:'drive',mapLayer:'satellite'});
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{sort:'drive',mapLayer:'satellite'});
 assert.deepEqual(queue.patch(),{});
 assert.deepEqual(tabRecoveredPreferences(tab,undefined),{});
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{sort:'drive',mapLayer:'satellite'});
 supersedeTabRecoveredPreferences(tab,{sort:'overall'});
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{mapLayer:'satellite'});
 assert.deepEqual(tabRecoveredPreferences(tab,'B'),{});
 assert.equal(tabRecoveredPreferences(tab,'A'),null);
});

test('sign-out, deletion, and another account are isolated in tab recovery', () => {
 const tab=storage();
 saveRecoveredTabPreferences(tab,{sort:'name'});tabRecoveredPreferences(tab,'A');
 clearTabRecoveredPreferences(tab,'B');assert.deepEqual(tabRecoveredPreferences(tab,'A'),{sort:'name'});
 clearTabRecoveredPreferences(tab,'A');assert.equal(tabRecoveredPreferences(tab,'A'),null);
 saveRecoveredTabPreferences(tab,{sort:'drive'});tabRecoveredPreferences(tab,'A');
 assert.deepEqual(tabRecoveredPreferences(tab,null),{});assert.equal(tabRecoveredPreferences(tab,'A'),null);
});

test('malformed or unavailable tab storage is harmless', () => {
 const tab=storage({'bank-bend-recovered-pending-tab-v1':'{bad'});
 assert.equal(tabRecoveredPreferences(tab,'A'),null);
 const blocked={getItem(){throw Error('denied')},setItem(){throw Error('denied')},removeItem(){throw Error('denied')}};
 assert.equal(tabRecoveredPreferences(blocked,'A'),null);
 assert.doesNotThrow(()=>saveRecoveredTabPreferences(blocked,{sort:'name'}));
 assert.doesNotThrow(()=>supersedeTabRecoveredPreferences(blocked,{sort:'drive'}));
 assert.doesNotThrow(()=>clearTabRecoveredPreferences(blocked));
});


test('guest edits survive remount alongside recovered fields without uploading', () => {
 const tab=storage(), persistent=storage();
 saveRecoveredTabPreferences(tab,{sort:'name',filters:{query:'kress'}});
 saveUnconfirmedTabPreferences(tab,{filters:{query:'blue'}});
 assert.deepEqual(tabRecoveredPreferences(tab,undefined),{sort:'name',filters:{query:'blue'}});
 const queue=new PreferenceOutbox(persistent,'A');
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{sort:'name',filters:{query:'blue'}});
 assert.deepEqual(queue.patch(),{});
 supersedeTabRecoveredPreferences(tab,{filters:{query:'new'}});
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{sort:'name'});
});

test('unconfirmed edits never rebind a prior account overlay to another account', () => {
 const tab=storage();saveRecoveredTabPreferences(tab,{sort:'name'});
 tabRecoveredPreferences(tab,'A');
 saveUnconfirmedTabPreferences(tab,{filters:{query:'blue'}});
 assert.deepEqual(tabRecoveredPreferences(tab,undefined),{filters:{query:'blue'}});
 assert.deepEqual(tabRecoveredPreferences(tab,'B'),{filters:{query:'blue'}});
 assert.deepEqual(tabRecoveredPreferences(tab,'A'),{});
 const same=storage();saveRecoveredTabPreferences(same,{sort:'name'});tabRecoveredPreferences(same,'A');
 saveUnconfirmedTabPreferences(same,{filters:{query:'blue'}});
 assert.deepEqual(tabRecoveredPreferences(same,'A'),{sort:'name',filters:{query:'blue'}});
});


test('startup and confirmed preference merges apply the tab overlay before normalization', () => {
 const defaults={sort:'overall',filters:{},stocking:{},weights:{},weightsRevision:0};
 const scenarios=[
  {baseline:{},overlay:{sort:'name',filters:{query:'lacamas'}},sort:'name',query:'lacamas'},
  {baseline:{sort:'rating',filters:{query:'other'}},overlay:{sort:'drive',filters:{query:'kress'}},sort:'drive',query:'kress'},
  {baseline:{sort:'name'},overlay:{},sort:'name',query:''},
 ];
 for(const scenario of scenarios){
  const result=mergeNormalizedPreferences(defaults,scenario.baseline,{},scenario.overlay);
  assert.equal(result.sort,scenario.sort);
  assert.equal((result.filters as {query:string}).query,scenario.query);
 }
});

test('guest sign-in reload preserves only ownerless choices while normal invalidation clears them', () => {
 const guest=storage();saveUnconfirmedTabPreferences(guest,{sort:'name'});
 preserveUnconfirmedTabPreferences(guest);
 assert.deepEqual(tabRecoveredPreferences(guest,'A'),{sort:'name'});
 const bound=storage();saveRecoveredTabPreferences(bound,{sort:'rating'});tabRecoveredPreferences(bound,'A');
 saveUnconfirmedTabPreferences(bound,{filters:{query:'kress'}});
 preserveUnconfirmedTabPreferences(bound);
 assert.deepEqual(tabRecoveredPreferences(bound,'B'),{filters:{query:'kress'}});
 clearTabRecoveredPreferences(bound);
 assert.equal(tabRecoveredPreferences(bound,'B'),null);
});
