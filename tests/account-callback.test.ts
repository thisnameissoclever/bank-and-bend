import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const ts=require('typescript');

test('callback redirects verified recovery exchanges to password reset',async()=>{
 let redirectType:string|null='recovery';
 let failed=false;
 const mocks:Record<string,unknown>={
  'next/server':{NextResponse:{redirect:(url:URL,options:{headers:HeadersInit})=>new Response(null,{status:307,headers:{...options.headers as Record<string,string>,location:url.href}})}},
  '../../../lib/auth/server':{getAuth:async()=>({auth:{exchangeCodeForSession:async()=>({data:{redirectType},error:failed?new Error('invalid'):null})}})},
 };
 const source=readFileSync(new URL('../app/auth/callback/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 new Function('require','module','exports',code)((name:string)=>mocks[name],module,module.exports);
 const route=module.exports as {GET:(req:Request)=>Promise<Response>};
 const request=(query:string)=>new Request('https://site.test/auth/callback?'+query);
 assert.equal((await route.GET(request('code=test'))).headers.get('location'),'https://site.test/auth/sign-in?recovery=1');
 redirectType=null;
 assert.equal((await route.GET(request('code=test&recovery=1'))).headers.get('location'),'https://site.test/auth/complete');
 failed=true;
 assert.equal((await route.GET(request('code=test'))).headers.get('location'),'https://site.test/auth/sign-in?error=oauth');
});
