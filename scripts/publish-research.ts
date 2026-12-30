import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createCatalogFiles, sha256} from '../lib/catalog-files.ts';
import {reconstructCatalog} from '../lib/catalog.ts';
import {WEIGHTS} from '../lib/model.ts';
import type {Spot} from '../lib/model.ts';
import {publicSpot, publicVisitorSpot} from '../lib/public-research.ts';
import {decodeSnapshot, encodeSnapshot} from '../lib/research-snapshot.ts';
import type {ResearchRow, ResearchSnapshot} from '../lib/research-snapshot.ts';

const paths = ['data/spots.json', 'data/coverage-audit.json', 'data/access-audit.json', 'lib/corpus-date.ts'] as const;
const commitPattern = /^[0-9a-f]{40}$/;
const canonicalRemote = /^(?:https:\/\/github\.com\/thisnameissoclever\/bank-and-bend(?:\.git)?|git@github\.com:thisnameissoclever\/bank-and-bend(?:\.git)?)$/;
type Git = (args: string[]) => string;
type Environment = {NEXT_PUBLIC_SUPABASE_URL?: string; SUPABASE_PROJECT_REF?: string; SUPABASE_SECRET_KEY?: string};

const git: Git = args => {
 try {return execFileSync('git', args, {encoding:'utf8', windowsHide:true, timeout:30000, maxBuffer:32 * 1024 * 1024, stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});}
 catch {throw new Error('Git verification failed');}
};

function commit(value: string): string {
 const result = value.trim();
 if (!commitPattern.test(result)) throw new Error('Invalid Git commit');
 return result;
}

function mainHead(run: Git): string {
 if (!canonicalRemote.test(run(['remote','get-url','origin']).trim())) throw new Error('Origin is not the canonical repository');
 const local = commit(run(['rev-parse','--verify','origin/main^{commit}']));
 const remote = run(['ls-remote','--refs','origin','refs/heads/main']).trim();
 if (remote !== `${local}\trefs/heads/main`) throw new Error('Fetch origin/main before publishing');
 return local;
}

function dateFromSource(source: string): string {
 const declarations = [...source.matchAll(/^\s*export\s+const\s+CORPUS_DATE\s*=\s*(['"])(\d{4}-\d{2}-\d{2})\1\s*;\s*$/gm)];
 if (declarations.length !== 1 || (source.match(/\bCORPUS_DATE\b/g) ?? []).length !== 1) throw new Error('Invalid corpus date declaration');
 const date = declarations[0][2];
 if (Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0,10) !== date) throw new Error('Invalid corpus date');
 return date;
}

function object(value: unknown): Record<string, unknown> {
 if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid research audit');
 return value as Record<string, unknown>;
}

export async function prepare(run: Git = git): Promise<{source: string; snapshot: ResearchSnapshot; digest: string; payload: string}> {
 // Dry runs use the last fetched main and never contact a remote.
 const source = commit(run(['rev-parse','--verify','origin/main^{commit}']));
 if (run(['status','--porcelain','--',...paths]).trim()) throw new Error('Research inputs have uncommitted changes');
 const blobs = paths.map(path => {
  const main = run(['show',`${source}:${path}`]);
  if (run(['show',`HEAD:${path}`]) !== main) throw new Error('Checkout research inputs differ from origin/main');
  return main;
 });
 let spots: Spot[], coverageAudit: Record<string,unknown>, accessAuditSummary: Record<string,unknown>;
 try {
  const parsed: unknown = JSON.parse(blobs[0]);
  if (!Array.isArray(parsed)) throw new Error();
  spots = parsed as Spot[];
  coverageAudit = object(JSON.parse(blobs[1]));
  accessAuditSummary = object(JSON.parse(blobs[2]));
 } catch {throw new Error('Invalid research JSON');}
 const snapshot: ResearchSnapshot = {spots, coverageAudit, accessAuditSummary, checkedAt:dateFromSource(blobs[3])};
 const files = createCatalogFiles({spots:spots.map(publicSpot), availabilityRecords:{}, availabilityRevision:0, weights:WEIGHTS, weightsRevision:0, checkedAt:snapshot.checkedAt});
 if (sha256(files.list.body) !== files.list.tag || files.shards.some(file => sha256(file.body) !== file.tag)) throw new Error('Mobile catalog digest mismatch');
 const restored = await reconstructCatalog(JSON.parse(files.list.body), files.shards.map(file => file.body), sha256);
 if (!isDeepStrictEqual(restored.spots, spots.map(spot => publicVisitorSpot(publicSpot(spot))))) throw new Error('Mobile catalog round trip failed');
 const encoded = encodeSnapshot(snapshot);
 const decoded = decodeSnapshot({id:1,revision:1,source_commit:source,...encoded});
 if (!isDeepStrictEqual(decoded, snapshot)) throw new Error('Research snapshot round trip failed');
 return {source,snapshot,...encoded};
}

function endpoint(env: Environment): {url: string; key: string; legacy: boolean} {
 const ref = env.SUPABASE_PROJECT_REF;
 const key = env.SUPABASE_SECRET_KEY;
 if (!ref || !/^[a-z0-9]+$/.test(ref) || !key) throw new Error('Invalid Supabase project or secret key configuration');
 let legacy = false;
 if (!key.startsWith('sb_secret_')) {
  try {
   const parts = key.split('.');
   if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part)) || key.length > 8192) throw new Error();
   const claims: unknown = JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
   if (!claims || typeof claims !== 'object' || !('role' in claims) || claims.role !== 'service_role' || !('ref' in claims) || claims.ref !== ref) throw new Error();
   legacy = true;
  } catch {throw new Error('Invalid Supabase project or secret key configuration');}
 }
 let url: URL;
 try {url = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '');} catch {throw new Error('Invalid Supabase URL configuration');}
 if (url.origin !== `https://${ref}.supabase.co` || url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) throw new Error('Supabase URL does not match the project');
 return {url:`${url.origin}/rest/v1/research_catalog`, key, legacy};
}

export async function publish(prepared: Awaited<ReturnType<typeof prepare>>, env: Environment, run: Git = git, fetcher: typeof fetch = fetch): Promise<{revision:number; source:string; digest:string; count:number; action:string}> {
 const {url,key,legacy} = endpoint(env);
 if (mainHead(run) !== prepared.source) throw new Error('Main changed after preparation');
 async function request(method: string, query: URLSearchParams, body?: unknown): Promise<unknown> {
  let response: Response;
  try {response = await fetcher(`${url}?${query}`, {method, headers:{apikey:key,...(legacy ? {Authorization:`Bearer ${key}`} : {}),'Content-Type':'application/json',Prefer:'return=representation'}, body:body === undefined ? undefined : JSON.stringify(body), redirect:'error', signal:AbortSignal.timeout(30000)});}
  catch {throw new Error('Research database request failed');}
  if (!response.ok) throw new Error(`Research database request failed (${response.status})`);
  try {return await response.json();} catch {throw new Error('Invalid research database response');}
 }
 async function read(): Promise<ResearchRow | null> {
  const rows = await request('GET',new URLSearchParams({select:'id,revision,source_commit,digest,payload',id:'eq.1'}));
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Invalid research database row count');
  if (!rows.length) return null;
  const row = rows[0] as ResearchRow;
  if (row.id !== 1 || !Number.isSafeInteger(row.revision) || row.revision < 1 || !commitPattern.test(row.source_commit)) throw new Error('Invalid research database row');
  try {decodeSnapshot(row);} catch {throw new Error('Invalid saved research snapshot');}
  return row;
 }
 const current = await read();
 if (current) {
  try {run(['merge-base','--is-ancestor',current.source_commit,prepared.source]);} catch {throw new Error('Saved research source is not an ancestor of main');}
 }
 if (current && current.digest === prepared.digest) return {revision:current.revision,source:current.source_commit,digest:current.digest,count:prepared.snapshot.spots.length,action:'unchanged'};
 if (mainHead(run) !== prepared.source) throw new Error('Main changed before publication');
 const next: ResearchRow = {id:1,revision:(current?.revision ?? 0)+1,source_commit:prepared.source,digest:prepared.digest,payload:prepared.payload};
 const query = current ? new URLSearchParams({id:'eq.1',revision:`eq.${current.revision}`,digest:`eq.${current.digest}`}) : new URLSearchParams();
 const result = await request(current ? 'PATCH' : 'POST',query,next);
 if (!Array.isArray(result) || result.length !== 1 || !isDeepStrictEqual(result[0],next)) throw new Error('Research publication conflict or unexpected write result');
 const saved = await read();
 if (!isDeepStrictEqual(saved,next)) throw new Error('Research publication readback mismatch');
 return {revision:next.revision,source:next.source_commit,digest:next.digest,count:prepared.snapshot.spots.length,action:current ? 'updated' : 'inserted'};
}

export async function verify(prepared: Awaited<ReturnType<typeof prepare>>, run: Git = git, fetcher: typeof fetch = fetch): Promise<{revision:number; digest:string; count:number}> {
 if (mainHead(run) !== prepared.source) throw new Error('Main changed after preparation');
 const expectedIds = prepared.snapshot.spots.map(spot => spot.id).sort();
 let revision = '';
 for (const path of ['/api/catalog/v1/list','/api/corpus']) {
  let response: Response;
  try {response = await fetcher(`https://bankandbend.com${path}`,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});}
  catch {throw new Error('Live research verification request failed');}
  if (response.status !== 200) throw new Error(`Live research verification failed (${response.status})`);
  const digest = response.headers.get('x-research-digest');
  const currentRevision = response.headers.get('x-research-revision') ?? '';
  if (digest !== prepared.digest || !/^[1-9]\d*$/.test(currentRevision) || !Number.isSafeInteger(Number(currentRevision)) || (revision && currentRevision !== revision)) throw new Error('Live research digest or revision mismatch');
  revision = currentRevision;
  let body: {checkedAt?:unknown;spots?:unknown};
  try {body = await response.json() as typeof body;} catch {throw new Error('Invalid live research response');}
  if (!body || body.checkedAt !== prepared.snapshot.checkedAt || !Array.isArray(body.spots)) throw new Error('Live research date or spots mismatch');
  const ids = body.spots.map((spot:unknown) => spot && typeof spot === 'object' && 'id' in spot ? spot.id : null).sort();
  if (!isDeepStrictEqual(ids,expectedIds)) throw new Error('Live research spot IDs mismatch');
 }
 return {revision:Number(revision),digest:prepared.digest,count:expectedIds.length};
}

async function main(): Promise<void> {
 const args = process.argv.slice(2);
 if (args.length > 1 || (args.length === 1 && args[0] !== '--apply' && args[0] !== '--verify')) throw new Error('Use no arguments for a dry run, --apply to publish, or --verify to check live responses');
 const prepared = await prepare();
 if (!args.length) {console.log(`Dry run: source=${prepared.source} digest=${prepared.digest} count=${prepared.snapshot.spots.length}`); return;}
 if (args[0] === '--verify') {const result = await verify(prepared); console.log(`Verified: revision=${result.revision} source=${prepared.source} digest=${result.digest} count=${result.count}`); return;}
 const result = await publish(prepared,{NEXT_PUBLIC_SUPABASE_URL:process.env.NEXT_PUBLIC_SUPABASE_URL,SUPABASE_PROJECT_REF:process.env.SUPABASE_PROJECT_REF,SUPABASE_SECRET_KEY:process.env.SUPABASE_SECRET_KEY});
 console.log(`${result.action}: revision=${result.revision} source=${result.source} digest=${result.digest} count=${result.count}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
 try {await main();} catch (error) {console.error(error instanceof Error ? error.message : 'Research publication failed'); process.exitCode = 1;}
}
