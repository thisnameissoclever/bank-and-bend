import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readMapState,mergeMapState,shouldCenterSelection,mapSelection,keepInspection,checkpointFrom,checkpointState,inspectionHistory,reloadCheckpoint} from '../lib/map-state.ts';
test('map view and open detail survive refresh without storing location fixes',()=>{
 const saved=mergeMapState(null,{center:[45.618,-122.255],zoom:16.5,spotId:'washougal-county-line-hand-launch',tab:'sources',detailHidden:false});
 assert.deepEqual(readMapState(JSON.stringify(saved)),saved);
 assert.deepEqual(mergeMapState(JSON.stringify(saved),{spotId:null}),{...saved,spotId:null});
 assert.deepEqual(mergeMapState(JSON.stringify(saved),{center:[46,-123],zoom:10}),{...saved,center:[46,-123],zoom:10});
 assert.deepEqual(readMapState(JSON.stringify({...saved,accuracy:12,origin:{lat:45,lng:-123},timestamp:123})),saved);
});
test('invalid storage cannot move the map outside supported bounds',()=>{
 for(const raw of ['bad','null','{"center":[999,999],"zoom":16}','{"center":[45,-122],"zoom":100}','{"center":["45",-122],"zoom":10}'])assert.deepEqual(readMapState(raw),{});
 assert.deepEqual(readMapState('{"spotId":"<bad>","tab":"unknown"}'),{});
});
test('restored and refreshed selections keep the viewport; new spot links center once',()=>{
 const saved={center:[45.6,-122.2] as [number,number],zoom:16,spotId:'saved-spot'};
 assert.equal(shouldCenterSelection('saved-spot',undefined,saved),false);
 assert.equal(shouldCenterSelection('new-spot',undefined,saved),true);
 assert.equal(shouldCenterSelection('saved-spot','saved-spot',saved),false);
 assert.equal(shouldCenterSelection('new-spot','saved-spot',saved),true);
 assert.equal(shouldCenterSelection(null,'saved-spot',saved),false);
 assert.equal(shouldCenterSelection('saved-spot',undefined,{}),true);
});

test('close Google views survive reload and selection updates',()=>{
 for(const zoom of [20,21,22,22.5]){
  const saved={center:[45.618,-122.255] as [number,number],zoom,spotId:'washougal-county-line-hand-launch'};
  const raw=JSON.stringify(saved);
  assert.deepEqual(readMapState(raw),saved);
  assert.deepEqual(mergeMapState(raw,{tab:'sources'}),{...saved,tab:'sources'});
  assert.equal(shouldCenterSelection(saved.spotId,undefined,readMapState(raw)),false);
 }
});
test('a filtered-out spot reaches the map only once Inspect parking & bank is pressed for it',()=>{
 const open={id:'a'},visible=[{id:'b'}];
 assert.equal(mapSelection(open,[open,...visible],null),open);
 assert.equal(mapSelection(open,visible,null),null);
 assert.equal(mapSelection(open,visible,'a'),open);
 assert.equal(mapSelection(open,visible,'b'),null);
 assert.equal(mapSelection(null,visible,'a'),null);
});
test('an inspected spot is forgotten when the selection or the filters change',()=>{
 const inspected={id:'a',filters:'washington'};
 assert.equal(keepInspection(inspected,'a','washington'),inspected);
 assert.equal(keepInspection(inspected,'b','washington'),null);
 assert.equal(keepInspection(inspected,null,'washington'),null);
 assert.equal(keepInspection(inspected,'a','oregon'),null);
 assert.equal(keepInspection(null,'a','washington'),null);
});

test('inspection checkpoints belong to one history entry and preserve other state',()=>{
 const checkpoint={id:'a',filters:'washington',url:'https://example.test/#spot=a',center:[45,-122] as [number,number],zoom:16};
 const state=checkpointState({next:{key:'value'}},checkpoint);
 assert.deepEqual(checkpointFrom(state,checkpoint.url),checkpoint);
 const next=checkpoint.url+'&sort=distance';
 const sorted=inspectionHistory(state,checkpoint.url,next,checkpoint,'a');
 assert.deepEqual(checkpointFrom(sorted,next),{...checkpoint,url:next});
 assert.deepEqual(inspectionHistory(state,checkpoint.url,checkpoint.url,checkpoint,'a'),state);
 assert.equal(checkpointFrom(inspectionHistory(state,checkpoint.url,next,checkpoint,'b'),next),null);
 assert.equal(checkpointFrom(inspectionHistory(state,checkpoint.url,next,null,'a'),next),null);
 const saved={spotId:'a',detailHidden:true,center:[46,-123] as [number,number],zoom:14};
 assert.deepEqual(reloadCheckpoint(state,checkpoint.url,'reload',saved,'a'),checkpoint);
 assert.equal(reloadCheckpoint(state,checkpoint.url,'navigate',saved,'a'),null);
 assert.equal(reloadCheckpoint(state,checkpoint.url,'reload',saved,'b'),null);
 const desktop=reloadCheckpoint(state,checkpoint.url,'reload',{...saved,detailHidden:false},'a');
 assert.deepEqual(desktop,checkpoint);
 assert.equal(mapSelection({id:'a'},[],desktop?.id??null)?.id,'a');
 assert.deepEqual(checkpointFrom(state,checkpoint.url)?.center,[45,-122]);
 assert.equal(checkpointFrom(state,'https://example.test/#spot=b'),null);
 assert.equal(keepInspection(checkpoint,'a','oregon'),null);
 assert.equal(mapSelection({id:'a'},[{id:'b'}],keepInspection(checkpoint,'a','washington')?.id??null)?.id,'a');
 assert.deepEqual(checkpointState(state,null),{next:{key:'value'}});
 assert.equal(checkpointFrom(checkpointState({}, {...checkpoint,center:[999,0]}),checkpoint.url),null);
});
