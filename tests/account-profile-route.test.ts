import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');

test('profile route enforces identity, origin, input limits, and conflicts',async()=>{
 let identity:{authId:string;storageId:string}|null={authId:'verified-user',storageId:'legacy-user'};let savedUser='';let writes=0;let transactionError:unknown=null;
 const mocks:Record<string,unknown>={
  '../../../../lib/auth/server':{getAccountIdentity:async()=>identity},
  '../../../../lib/database':{getDatabase:()=>({withAccountWrite:async(_identity:unknown,work:(db:unknown)=>Promise<unknown>)=>{const result=await work({});if(transactionError)throw transactionError;return result;}})},
  '../../../../lib/account-profile':{
   normalizeUsername:(value:unknown)=>{if(typeof value!=='string'||value.length<3)throw Error();return value;},
   usernameConflict:(error:unknown)=>{const e=error as {code?:string;constraint_name?:string};return e?.code==='23505'&&e?.constraint_name==='account_profiles_username_unique';},
   createAccountProfileStore:()=>({getOrCreate:async(id:string)=>{writes++;savedUser=id;return {username:'Quiet Cedar'};},update:async(id:string,name:string)=>{writes++;savedUser=id;return name==='Taken'?{conflict:true}:{username:name};}}),
  },
 };
 const source=readFileSync(new URL('../app/api/account/profile/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)((name:string)=>mocks[name],module,module.exports);
 const route=module.exports as {GET:(req:Request)=>Promise<Response>;POST:(req:Request)=>Promise<Response>};
 const request=(body:string,origin='https://site.test',confirmed='verified-user')=>new Request('https://site.test/api/account/profile',{method:'POST',headers:{origin,'content-type':'application/json','x-confirmed-account':confirmed},body});
 const getRequest=(headers:Record<string,string>={})=>new Request('https://site.test/api/account/profile',{headers});
 assert.equal((await route.GET(getRequest())).status,412);
 assert.equal((await route.GET(getRequest({'x-confirmed-account':'other'}))).status,412);
 assert.equal((await route.POST(new Request('https://site.test/api/account/profile',{method:'POST',headers:{origin:'https://site.test','content-type':'application/json'},body:'{"username":"River Walk"}'}))).status,412);
 assert.equal((await route.POST(request('{"username":"River Walk"}','https://site.test','other'))).status,412);
 assert.equal(writes,0);
 const get=await route.GET(getRequest({'x-confirmed-account':'verified-user'}));assert.deepEqual(await get.json(),{username:'Quiet Cedar'});assert.equal(get.headers.get('cache-control'),'private, no-store');assert.equal(savedUser,'legacy-user');
 assert.equal((await route.POST(request('{"username":"River Walk","userId":"other"}'))).status,200);assert.equal(savedUser,'legacy-user');
 assert.equal((await route.POST(request('{"username":"Taken"}'))).status,409);
 transactionError={code:'23505',constraint_name:'account_profiles_username_unique'};
 assert.equal((await route.POST(request('{"username":"Taken"}'))).status,409);
 transactionError={code:'23505',constraint_name:'another_constraint'};
 assert.equal((await route.POST(request('{"username":"Taken"}'))).status,503);
 transactionError=new Error('Database unavailable');
 assert.equal((await route.POST(request('{"username":"River Walk"}'))).status,503);
 transactionError=null;
 assert.equal((await route.POST(request('{"username":"ab"}'))).status,400);
 assert.equal((await route.POST(request('x'.repeat(1025)))).status,413);
 assert.equal((await route.POST(request('{"username":"River Walk"}','https://evil.test'))).status,403);
 identity={authId:'other',storageId:'other-storage'};const previousWrites=writes;
 assert.equal((await route.GET(getRequest({'x-confirmed-account':'verified-user'}))).status,412);
 assert.equal((await route.POST(request('{"username":"River Walk"}'))).status,412);
 assert.equal(writes,previousWrites);
 assert.equal((await route.GET(getRequest({authorization:'Bearer valid'}))).status,200);
 assert.equal(savedUser,'other-storage');
 assert.equal((await route.GET(getRequest({authorization:'Bearer valid','x-confirmed-account':'verified-user'}))).status,412);
 identity=null;assert.equal((await route.GET(getRequest())).status,401);
 assert.equal((await route.POST(request('{"username":"River Walk"}'))).status,401);
});
