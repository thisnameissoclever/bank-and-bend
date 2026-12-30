import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import type {Database} from './database.ts';
import type {Spot} from './model.ts';

export type ResearchSnapshot={spots:Spot[];coverageAudit:Record<string,unknown>;accessAuditSummary:Record<string,unknown>;checkedAt:string};
export type ResearchRow={id:1;revision:number;source_commit:string;digest:string;payload:string};
type PublishedSnapshot=ResearchSnapshot & {revision:number;digest:string;source_commit:string};
const maxBytes=64*1024*1024;
const cache=new WeakMap<Database,PublishedSnapshot>();
const isObject=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

// Decoded JSON contains only plain objects and arrays. Freeze each node once so
// every reader can safely share the cached catalog without copying it.
function freezeJson(value:object):void {
 const pending:object[]=[value];
 while(pending.length){
  const current=pending.pop()!;
  if(Object.isFrozen(current))continue;
  for(const child of Object.values(current)){
   if(child!==null&&typeof child==='object'&&!Object.isFrozen(child))pending.push(child);
  }
  Object.freeze(current);
 }
}

function validateSnapshot(value:unknown):asserts value is ResearchSnapshot {
 if(!isObject(value)||!Array.isArray(value.spots)||!value.spots.length||
    !isObject(value.coverageAudit)||!isObject(value.accessAuditSummary)||
    typeof value.checkedAt!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.checkedAt)||
    Number.isNaN(Date.parse(value.checkedAt))||new Date(value.checkedAt).toISOString().slice(0,10)!==value.checkedAt){
  throw new Error('Invalid research snapshot shape or date.');
 }
 const ids=new Set<string>();
 for(const spot of value.spots){
  if(!isObject(spot)||typeof spot.id!=='string'||!spot.id.trim()||ids.has(spot.id)||
     typeof spot.name!=='string'||!spot.name.trim())throw new Error('Invalid or duplicate research spot.');
  if(!['WA','OR'].includes(String(spot.state))||typeof spot.waterType!=='string'||
     typeof spot.region!=='string'||typeof spot.lat!=='number'||!Number.isFinite(spot.lat)||
     typeof spot.lng!=='number'||!Number.isFinite(spot.lng)||typeof spot.description!=='string'||
     !['waterSpeed','species','sources','unknowns','researchLog'].every(key=>Array.isArray(spot[key]))||
     !['scores','scoreReasons','visualVerification','walk','currentStatus','history'].every(key=>isObject(spot[key]))||
     !['accessNotes','retentionNotes','seasonNotes','crowdNotes'].every(key=>typeof spot[key]==='string')){
   throw new Error('Invalid research spot shape.');
  }
  ids.add(spot.id);
 }
}

export function encodeSnapshot(snapshot:ResearchSnapshot):{digest:string;payload:string}{
 validateSnapshot(snapshot);
 const json=Buffer.from(JSON.stringify(snapshot),'utf8');
 if(json.length>maxBytes)throw new Error('Research snapshot exceeds the size limit.');
 return {digest:hash(json),payload:gzipSync(json).toString('base64')};
}

function validateMetadata(row:Omit<ResearchRow,'payload'>){
 if(row.id!==1||!Number.isSafeInteger(row.revision)||row.revision<1||
    !/^[0-9a-f]{40}$/.test(row.source_commit)||!/^[0-9a-f]{64}$/.test(row.digest)){
  throw new Error('Invalid research catalog row.');
 }
}

export function decodeSnapshot(row:ResearchRow):ResearchSnapshot {
 validateMetadata(row);
 if(typeof row.payload!=='string'||!row.payload.length||row.payload.length>maxBytes*2){
  throw new Error('Invalid research catalog encoding.');
 }
 const compressed=Buffer.from(row.payload,'base64');
 if(compressed.toString('base64')!==row.payload)throw new Error('Invalid research catalog encoding.');
 const json=gunzipSync(compressed,{maxOutputLength:maxBytes});
 if(hash(json)!==row.digest)throw new Error('Research catalog digest mismatch.');
 const snapshot:unknown=JSON.parse(json.toString('utf8'));
 validateSnapshot(snapshot);
 return snapshot;
}

export async function readPublishedSnapshot(db:Database):Promise<PublishedSnapshot>{
 const before=cache.get(db);
 const row=await db.prepare(`SELECT id, revision, source_commit, digest,
  CASE WHEN digest = $1 THEN NULL ELSE payload END AS payload
  FROM public.research_catalog WHERE id = 1`)
  .bind(before?.digest??null).first<Omit<ResearchRow,'payload'> & {payload:string|null}>();
 if(!row)throw new Error('Published research catalog is missing.');
 validateMetadata(row);
 if(before&&row.revision<before.revision)throw new Error('Research catalog revision regressed.');
 if(before&&row.revision===before.revision&&(row.digest!==before.digest||row.source_commit!==before.source_commit))throw new Error('Research catalog revision changed contents.');
 const current=cache.get(db);
 if(current&&current.revision>row.revision)return current;
 if(current&&current.revision===row.revision&&(current.digest!==row.digest||current.source_commit!==row.source_commit))throw new Error('Research catalog revision changed contents.');
 if(current&&current.revision===row.revision)return current;
 const snapshot=row.payload===null?(before?.digest===row.digest?before:undefined):decodeSnapshot({...row,payload:row.payload});
 if(!snapshot)throw new Error('Research catalog payload is missing.');
 const published={
  spots:snapshot.spots,coverageAudit:snapshot.coverageAudit,accessAuditSummary:snapshot.accessAuditSummary,
  checkedAt:snapshot.checkedAt,revision:row.revision,digest:row.digest,source_commit:row.source_commit,
 };
 freezeJson(published);
 cache.set(db,published);
 return published;
}
