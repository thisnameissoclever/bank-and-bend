import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare, publish, verify} from '../scripts/publish-research.ts';
import {encodeSnapshot} from '../lib/research-snapshot.ts';
import type {ResearchRow, ResearchSnapshot} from '../lib/research-snapshot.ts';

const main = 'a'.repeat(40), old = 'b'.repeat(40);
const env = {NEXT_PUBLIC_SUPABASE_URL:'https://project123.supabase.co',SUPABASE_PROJECT_REF:'project123',SUPABASE_SECRET_KEY:'sb_secret_test'};
const paths = ['data/spots.json','data/coverage-audit.json','data/access-audit.json','lib/corpus-date.ts'];
const blobs = Object.fromEntries(paths.map(path => [path,readFileSync(path,'utf8')]));
function mockGit(options: {remote?:string; fetched?:string; network?:string; dirty?:boolean; changed?:string; ancestor?:boolean; date?:string} = {}) {
 return (args:string[]) => {
  if (args[0] === 'rev-parse') return options.fetched ?? main;
  if (args[0] === 'status') return options.dirty ? ' M data/spots.json' : '';
  if (args[0] === 'remote') return options.remote ?? 'https://github.com/thisnameissoclever/bank-and-bend';
  if (args[0] === 'ls-remote') return `${options.network ?? main}\trefs/heads/main\n`;
  if (args[0] === 'merge-base') {if (options.ancestor === false) throw new Error('not ancestor'); return '';}
  if (args[0] === 'show') {
   const [revision,path] = args[1].split(':');
   if (revision === 'HEAD' && options.changed === path) return 'different';
   return path === 'lib/corpus-date.ts' && options.date !== undefined ? options.date : blobs[path];
  }
  throw new Error('Unexpected Git operation');
 };
}
function store(initial:ResearchRow | null, conflict = false) {
 let row = initial;
 const calls: {method:string; url:URL; headers:Headers; redirect:RequestRedirect | undefined}[] = [];
 const fetcher: typeof fetch = async (input,init) => {
  const url = new URL(String(input)), method = init?.method ?? 'GET';
  calls.push({method,url,headers:new Headers(init?.headers),redirect:init?.redirect});
  if (method === 'GET') return Response.json(row ? [row] : []);
  if (conflict) return Response.json([]);
  if (method === 'POST' && row) return new Response(null,{status:409});
  if (method === 'PATCH' && (!row || url.searchParams.get('revision') !== `eq.${row.revision}` || url.searchParams.get('digest') !== `eq.${row.digest}`)) return Response.json([]);
  row = JSON.parse(String(init?.body)) as ResearchRow;
  return Response.json([row]);
 };
 return {fetcher,calls,getRow:()=>row};
}
const prepared = () => prepare(mockGit());

test('prepares exact committed inputs and rejects dirty, mismatched, or invalid inputs',async()=>{
 const candidate = await prepared();
 assert.equal(candidate.source,main);
 assert.ok(candidate.snapshot.spots.length > 0);
 await assert.rejects(prepare(mockGit({dirty:true})),/uncommitted/);
 await assert.rejects(prepare(mockGit({changed:'data/spots.json'})),/differ/);
 await assert.rejects(prepare(mockGit({date:"export const CORPUS_DATE='2026-02-30';"})),/date/);
 await assert.rejects(prepare(mockGit({date:"export const CORPUS_DATE='2026-01-01';\nexport const CORPUS_DATE='2026-01-02';"})),/date/);
});

test('inserts and rereads, using the project-bound secret only as apikey',async()=>{
 const candidate = await prepared(), api = store(null);
 const result = await publish(candidate,env,mockGit(),api.fetcher);
 assert.equal(result.action,'inserted'); assert.equal(result.revision,1);
 assert.equal(api.getRow()?.digest,candidate.digest);
 assert.deepEqual(api.calls.map(call=>call.method),['GET','POST','GET']);
 for (const call of api.calls) {
  assert.equal(call.headers.get('apikey'),env.SUPABASE_SECRET_KEY);
  assert.equal(call.headers.get('authorization'),null);
  assert.equal(call.redirect,'error');
 }
});

test('legacy service-role tokens must match the project and are sent as both apikey and bearer',async()=>{
 const candidate = await prepared();
 const token = (role:string,ref:string) => ['header',Buffer.from(JSON.stringify({role,ref})).toString('base64url'),'signature'].join('.');
 const legacy = token('service_role','project123');
 const api = store(null);
 await publish(candidate,{...env,SUPABASE_SECRET_KEY:legacy},mockGit(),api.fetcher);
 for (const call of api.calls) {
  assert.equal(call.headers.get('apikey'),legacy);
  assert.equal(call.headers.get('authorization'),`Bearer ${legacy}`);
 }
 for (const invalid of [token('anon','project123'),token('service_role','otherproject'),'invalid.token.value']) {
  const blocked = store(null);
  await assert.rejects(publish(candidate,{...env,SUPABASE_SECRET_KEY:invalid},mockGit(),blocked.fetcher),/Invalid Supabase project or secret key configuration/);
  assert.equal(blocked.calls.length,0);
 }
});

test('identical snapshot is idempotent and an update compares the prior revision and digest',async()=>{
 const candidate = await prepared();
 const compressed = Buffer.from(candidate.payload,'base64'); compressed[9] = compressed[9] === 3 ? 255 : 3;
 const identical:ResearchRow = {id:1,revision:4,source_commit:old,digest:candidate.digest,payload:compressed.toString('base64')};
 const unchanged = store(identical);
 assert.equal((await publish(candidate,env,mockGit(),unchanged.fetcher)).action,'unchanged');
 assert.deepEqual(unchanged.calls.map(call=>call.method),['GET']);
 const previousSnapshot:ResearchSnapshot = {...candidate.snapshot,checkedAt:'2026-01-01'};
 const previous:ResearchRow = {id:1,revision:4,source_commit:old,...encodeSnapshot(previousSnapshot)};
 const api = store(previous);
 assert.equal((await publish(candidate,env,mockGit(),api.fetcher)).revision,5);
 const patch = api.calls.find(call=>call.method === 'PATCH')!;
 assert.equal(patch.url.searchParams.get('revision'),'eq.4');
 assert.equal(patch.url.searchParams.get('digest'),`eq.${previous.digest}`);
});

test('verifies both live endpoints against the prepared digest, revision, date, and IDs',async()=>{
 const candidate = await prepared();
 const calls:RequestInit[] = [];
 const response = (changes:{digest?:string;revision?:string;date?:string;ids?:string[]} = {}):typeof fetch => async (_input,init) => {
  calls.push(init ?? {});
  return Response.json({checkedAt:changes.date ?? candidate.snapshot.checkedAt,spots:(changes.ids ?? candidate.snapshot.spots.map(s=>s.id)).map(id=>({id}))},
   {headers:{'X-Research-Digest':changes.digest ?? candidate.digest,'X-Research-Revision':changes.revision ?? '7'}});
 };
 assert.deepEqual(await verify(candidate,mockGit(),response()),{revision:7,digest:candidate.digest,count:candidate.snapshot.spots.length});
 assert.equal(calls.length,2);
 for (const call of calls) {assert.equal(call.redirect,'error'); assert.equal(call.headers,undefined); assert.ok(call.signal);}
 await assert.rejects(verify(candidate,mockGit(),response({digest:'bad'})),/digest/);
 await assert.rejects(verify(candidate,mockGit(),response({revision:'0'})),/revision/);
 await assert.rejects(verify(candidate,mockGit(),response({date:'2026-01-01'})),/date/);
 await assert.rejects(verify(candidate,mockGit(),response({ids:['wrong']})),/IDs/);
 let reads = 0;
 const mixed:typeof fetch = async (input,init) => response({revision:++reads === 1 ? '7' : '8'})(input,init);
 await assert.rejects(verify(candidate,mockGit(),mixed),/revision/);
});

test('rejects unexpected origin, stale main, project mismatch, and unrelated saved source',async()=>{
 const candidate = await prepared(), api = store(null);
 await assert.rejects(publish(candidate,env,mockGit({remote:'https://evil.example/repo'}),api.fetcher),/canonical/);
 await assert.rejects(publish(candidate,env,mockGit({network:old}),api.fetcher),/Fetch/);
 await assert.rejects(publish(candidate,{...env,NEXT_PUBLIC_SUPABASE_URL:'https://evil.example'},mockGit(),api.fetcher),/project/);
 assert.equal(api.calls.length,0);
 const prior = store({id:1,revision:1,source_commit:old,digest:candidate.digest,payload:candidate.payload});
 await assert.rejects(publish(candidate,env,mockGit({ancestor:false}),prior.fetcher),/ancestor/);
 assert.deepEqual(prior.calls.map(call=>call.method),['GET']);
});

test('a concurrent update or insert conflict fails without a retry',async()=>{
 const candidate = await prepared();
 const previous:ResearchRow = {id:1,revision:2,source_commit:old,...encodeSnapshot({...candidate.snapshot,checkedAt:'2026-01-01'})};
 const api = store(previous,true);
 await assert.rejects(publish(candidate,env,mockGit(),api.fetcher),/conflict/);
 assert.deepEqual(api.calls.map(call=>call.method),['GET','PATCH']);
 const insert = store(null,true);
 await assert.rejects(publish(candidate,env,mockGit(),insert.fetcher),/conflict/);
 assert.deepEqual(insert.calls.map(call=>call.method),['GET','POST']);
});
