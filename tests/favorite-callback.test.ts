import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {cookieValue,FAVORITE_PROOF_COOKIE,verifierDigest} from '../lib/favorite-intent.ts';

const require=createRequire(import.meta.url);
const ts=require('typescript');
const source=readFileSync(new URL('../app/auth/callback/route.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
type ExchangeResult={data:{user:{id:string}|null;redirectType:string|null};error:unknown};
function callback(result:ExchangeResult){
 const set:Array<{name:string;value:string}>=[];
 const mocks:Record<string,unknown>={
  'next/server':{NextResponse:{redirect:(url:URL)=>({url:url.href,cookies:{delete:()=>{},set:(name:string,value:string)=>set.push({name,value})}})}},
  '../../../lib/auth/server':{getAuth:async()=>({auth:{exchangeCodeForSession:async()=>result}})},
  '../../../lib/auth/configuration':{authConfiguration:()=>({url:'https://project.supabase.co'})},
  '../../../lib/favorite-intent':{cookieValue,FAVORITE_PROOF_COOKIE,verifierCookieName:()=> 'sb-project-auth-token-code-verifier',verifierDigest},
 };
 const module={exports:{}};
 new Function('require','module','exports',compiled)((name:string)=>mocks[name]??require(name),module,module.exports);
 return {get:(module.exports as {GET:(request:Request)=>Promise<{url:string}>}).GET,set};
}

test('the callback issues a verifier-bound proof only for a successful non-recovery exchange',async()=>{
 const value='base64-verifier', request=new Request('https://bank.test/auth/callback?code=one',{headers:{cookie:`sb-project-auth-token-code-verifier=${value}`}});
 const success=callback({data:{user:{id:'account-a'},redirectType:null},error:null});
 const redirect=new URL((await success.get(request)).url);
 assert.equal(redirect.origin+redirect.pathname,'https://bank.test/auth/complete');
 assert.equal(success.set.length,1);
 const proof=JSON.parse(success.set[0].value);
 assert.equal(proof.digest,await verifierDigest(value));
 assert.equal(success.set[0].name,FAVORITE_PROOF_COOKIE+proof.digest);
 assert.equal(redirect.hash.slice(1),proof.reference);
 assert.equal(proof.owner,'account-a');
 assert.ok(proof.expires>Date.now());
 const recovery=callback({data:{user:{id:'account-a'},redirectType:'recovery'},error:null});
 assert.match((await recovery.get(request)).url,/recovery=1/);
 assert.equal(recovery.set.length,0);
 const failed=callback({data:{user:null,redirectType:null},error:{message:'invalid'}});
 assert.match((await failed.get(request)).url,/error=oauth/);
 assert.equal(failed.set.length,0);
 const absent=callback({data:{user:{id:'account-a'},redirectType:null},error:null});
 await absent.get(new Request('https://bank.test/auth/callback?code=one'));
 assert.equal(absent.set.length,0);
});
