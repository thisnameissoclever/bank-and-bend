import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WEIGHTS} from '../lib/model.ts';
import {readWeights,saveWeights} from '../lib/personal-weights-client.ts';

const base={weights:{...WEIGHTS},defaults:{...WEIGHTS},custom:false,version:'v1'};
const changed={...WEIGHTS,seclusion:55};
function read(snapshot=base,account='account-a') {return Response.json({preferences:{weights:snapshot.weights},defaultWeights:snapshot.defaults,customWeights:snapshot.custom,preferenceVersion:snapshot.version},{headers:{'X-Confirmed-Account':account}});}
test('refuses a read from another verified account',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>read(base,'account-b');
 try{await assert.rejects(readWeights('account-a'),{name:'Error'});}finally{globalThis.fetch=original;}
});
test('reconciles an uncertain save already applied',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async(_url,init)=>{calls++;if(init?.method==='POST')throw new Error('network');return calls===1?read():read({...base,weights:changed,custom:true,version:'v2'});};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'saved');assert.equal(calls,3);}finally{globalThis.fetch=original;}
});
test('never posts an edit after a concurrent preference change',async()=>{
 const original=globalThis.fetch;let posts=0;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST')posts++;return read({...base,weights:{...WEIGHTS,scenery:33},custom:true,version:'v2'});};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'conflict');assert.equal(posts,0);}finally{globalThis.fetch=original;}
});
test('retries an uncertain write only after the original version is confirmed',async()=>{
 const original=globalThis.fetch;let posts=0;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST'){posts++;if(posts===1)throw new Error('network');return Response.json({ok:true});}return posts<2?read():read({...base,weights:changed,custom:true,version:'v2'});};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'saved');assert.equal(posts,2);}finally{globalThis.fetch=original;}
});
test('reset sends null with the preference version',async()=>{
 const original=globalThis.fetch;const custom={...base,weights:changed,custom:true};let command:unknown;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST'){command=JSON.parse(String(init.body));return Response.json({ok:true});}return command?read({...base,version:'v2'}):read(custom);};
 try{assert.equal((await saveWeights('account-a',custom,null)).kind,'saved');assert.deepEqual(command,{kind:'scoring',command:{weights:null,expectedPreferenceVersion:'v1'}});}finally{globalThis.fetch=original;}
});
test('an explicit server rejection is reconciled without another post',async()=>{
 const original=globalThis.fetch;let posts=0;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST'){posts++;return Response.json({error:'unavailable'},{status:503});}return read();};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'failed');assert.equal(posts,1);}finally{globalThis.fetch=original;}
});
test('a non-weight preference change advances the save version',async()=>{
 const original=globalThis.fetch;let command:any;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST'){command=JSON.parse(String(init.body));return Response.json({ok:true});}return command?read({...base,weights:changed,custom:true,version:'v3'}):read({...base,version:'v2'});};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'saved');assert.equal(command.command.expectedPreferenceVersion,'v2');}finally{globalThis.fetch=original;}
});
test('explicit resubmit guards a second weights change',async()=>{
 const original=globalThis.fetch;let posts=0;
 const seen={...base,weights:{...WEIGHTS,scenery:33},custom:true,version:'v2'};
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST')posts++;return read({...seen,weights:{...seen.weights,scenery:44},version:'v3'});};
 try{assert.equal((await saveWeights('account-a',seen,changed)).kind,'conflict');assert.equal(posts,0);}finally{globalThis.fetch=original;}
});
test('a version conflict caused only by another preference can retry safely',async()=>{
 const original=globalThis.fetch;let posts=0,reads=0,version:string|null=null;
 globalThis.fetch=async(_url,init)=>{if(init?.method==='POST'){posts++;version=JSON.parse(String(init.body)).command.expectedPreferenceVersion;return posts===1?Response.json({error:'conflict'},{status:409}):Response.json({ok:true});}reads++;return reads===1?read():reads===2?read({...base,version:'v2'}):read({...base,weights:changed,custom:true,version:'v3'});};
 try{assert.equal((await saveWeights('account-a',base,changed)).kind,'saved');assert.equal(posts,2);assert.equal(version,'v2');}finally{globalThis.fetch=original;}
});
