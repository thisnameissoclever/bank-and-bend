import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');

test('profile route enforces identity, origin, input limits, and conflicts',async()=>{
 let user:string|null='verified-user';let savedUser='';
 const mocks:Record<string,unknown>={
  '../../../../lib/auth/server':{getUserId:async()=>user},
  '../../../../lib/database':{getDatabase:()=>({})},
  '../../../../lib/account-profile':{
   normalizeUsername:(value:unknown)=>{if(typeof value!=='string'||value.length<3)throw Error();return value;},
   createAccountProfileStore:()=>({getOrCreate:async(id:string)=>{savedUser=id;return {username:'Quiet Cedar'};},update:async(id:string,name:string)=>{savedUser=id;return name==='Taken'?{conflict:true}:{username:name};}}),
  },
 };
 const source=readFileSync(new URL('../app/api/account/profile/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)((name:string)=>mocks[name],module,module.exports);
 const route=module.exports as {GET:(req:Request)=>Promise<Response>;POST:(req:Request)=>Promise<Response>};
 const request=(body:string,origin='https://site.test')=>new Request('https://site.test/api/account/profile',{method:'POST',headers:{origin,'content-type':'application/json'},body});
 const get=await route.GET(new Request('https://site.test/api/account/profile'));assert.deepEqual(await get.json(),{username:'Quiet Cedar'});assert.equal(get.headers.get('cache-control'),'private, no-store');
 assert.equal((await route.POST(request('{"username":"River Walk","userId":"other"}'))).status,200);assert.equal(savedUser,'verified-user');
 assert.equal((await route.POST(request('{"username":"Taken"}'))).status,409);
 assert.equal((await route.POST(request('{"username":"ab"}'))).status,400);
 assert.equal((await route.POST(request('x'.repeat(1025)))).status,413);
 assert.equal((await route.POST(request('{"username":"River Walk"}','https://evil.test'))).status,403);
 user=null;assert.equal((await route.GET(new Request('https://site.test/api/account/profile'))).status,401);
 assert.equal((await route.POST(request('{"username":"River Walk"}'))).status,401);
});
