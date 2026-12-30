import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {PGlite} from '@electric-sql/pglite';
import type {Database,Statement,DatabaseResult} from '../lib/database.ts';
import type {Spot} from '../lib/model.ts';
import {CORPUS_DATE} from '../lib/corpus-date.ts';
import {encodeSnapshot,decodeSnapshot,readPublishedSnapshot} from '../lib/research-snapshot.ts';
import type {ResearchSnapshot,ResearchRow} from '../lib/research-snapshot.ts';

const read=(name:string)=>JSON.parse(readFileSync(new URL(`../data/${name}.json`,import.meta.url),'utf8'));
const snapshot:ResearchSnapshot={spots:read('spots') as Spot[],coverageAudit:read('coverage-audit'),accessAuditSummary:read('access-audit'),checkedAt:CORPUS_DATE};
const commit='a'.repeat(40);
const row=(value:ResearchSnapshot,revision=1):ResearchRow=>({id:1,revision,source_commit:commit,...encodeSnapshot(value)});
const rawRow=(value:unknown):ResearchRow=>{const bytes=Buffer.from(JSON.stringify(value));return {id:1,revision:1,source_commit:commit,digest:createHash('sha256').update(bytes).digest('hex'),payload:gzipSync(bytes).toString('base64')};};

test('raw corpus survives encoding and rejects tampering and malformed shape',()=>{
 const original=row(snapshot);
 assert.deepEqual(decodeSnapshot(original),snapshot);
 assert.throws(()=>decodeSnapshot({...original,digest:'0'.repeat(64)}),/digest/);
 assert.throws(()=>decodeSnapshot({...original,payload:'!!!!'}),/encoding/);
 assert.throws(()=>decodeSnapshot(rawRow({...snapshot,checkedAt:'2026-02-30'})),/date/);
 assert.throws(()=>decodeSnapshot(rawRow({...snapshot,spots:[snapshot.spots[0],snapshot.spots[0]]})),/duplicate/);
 assert.throws(()=>decodeSnapshot(rawRow({...snapshot,spots:[{id:'incomplete',name:'Incomplete'}]})),/spot shape/);
 assert.throws(()=>decodeSnapshot(rawRow({...snapshot,coverageAudit:[]})),/shape/);
 assert.throws(()=>decodeSnapshot({...original,payload:gzipSync(Buffer.alloc(65*1024*1024)).toString('base64')}));
});

async function database(){
 const pg=new PGlite();
 await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
 await pg.exec(readFileSync(new URL('../db/005-research-catalog.sql',import.meta.url),'utf8'));
 await pg.exec(readFileSync(new URL('../db/005-research-catalog.sql',import.meta.url),'utf8'));
 let lastPayload:unknown;
 class Query implements Statement {
  values:unknown[]=[];
  sql:string;
  constructor(sql:string){this.sql=sql;}
  bind(...values:unknown[]){this.values=values;return this;}
  async run():Promise<DatabaseResult>{const result=await pg.query<Record<string,unknown>>(this.sql,this.values);lastPayload=result.rows[0]?.payload;return {results:result.rows,meta:{changes:result.affectedRows??0},success:true};}
  async all<T>(){return {results:(await this.run()).results as T[]};}
  async first<T>(){return (await this.all<T>()).results[0]??null;}
 }
 const db:Database={prepare(sql){return new Query(sql);},async batch(){throw new Error('Unexpected batch');}};
 return {pg,db,lastPayload:()=>lastPayload};
}

test('migration locks access and enforces singleton row constraints',async()=>{
 const {pg}=await database();
 try{
  const privileges=await pg.query<{role:string;can_read:boolean;can_write:boolean}>("SELECT r AS role, has_table_privilege(r,'public.research_catalog','SELECT') AS can_read, has_table_privilege(r,'public.research_catalog','INSERT') AS can_write FROM unnest(ARRAY['anon','authenticated','service_role']) r");
  assert.deepEqual(privileges.rows.map(x=>[x.role,x.can_read,x.can_write]),[['anon',false,false],['authenticated',false,false],['service_role',true,true]]);
  const enabled=await pg.query<{relrowsecurity:boolean}>("SELECT relrowsecurity FROM pg_class WHERE oid='public.research_catalog'::regclass");assert.equal(enabled.rows[0].relrowsecurity,true);
  const valid=row(snapshot);
  for(const invalid of [{...valid,id:2},{...valid,revision:0},{...valid,source_commit:'A'.repeat(40)},{...valid,digest:'z'.repeat(64)},{...valid,payload:'!'}])await assert.rejects(pg.query('INSERT INTO public.research_catalog VALUES($1,$2,$3,$4,$5)',Object.values(invalid)));
  await pg.query('INSERT INTO public.research_catalog VALUES($1,$2,$3,$4,$5)',Object.values(valid));
  await assert.rejects(pg.query('INSERT INTO public.research_catalog VALUES($1,$2,$3,$4,$5)',Object.values(valid)));
 }finally{await pg.close();}
});

test('database reader transfers payload only on change and propagates failures',async()=>{
 const {pg,db,lastPayload}=await database();
 try{
  await assert.rejects(readPublishedSnapshot(db),/missing/);
  const first=row(snapshot);
  await pg.query('INSERT INTO public.research_catalog VALUES($1,$2,$3,$4,$5)',Object.values(first));
  const initial=await readPublishedSnapshot(db);assert.deepEqual(initial.spots,snapshot.spots);assert.equal(typeof lastPayload(),'string');
  assert.ok(Object.isFrozen(initial));
  assert.ok(Object.isFrozen(initial.spots));
  assert.ok(Object.isFrozen(initial.spots[0].sources));
  assert.throws(()=>{initial.spots[0].name='modified';},TypeError);
  assert.equal(await readPublishedSnapshot(db),initial);assert.equal(lastPayload(),null);
  const next=row({...snapshot,checkedAt:'2026-12-29'},2);
  await pg.query('UPDATE public.research_catalog SET revision=$1,digest=$2,payload=$3 WHERE id=1',[next.revision,next.digest,next.payload]);
  const updated=await readPublishedSnapshot(db);
  assert.equal(updated.checkedAt,'2026-12-29');assert.notEqual(updated,initial);assert.equal(typeof lastPayload(),'string');
  assert.equal(await readPublishedSnapshot(db),updated);
  await pg.query('UPDATE public.research_catalog SET revision=1 WHERE id=1');
  await assert.rejects(readPublishedSnapshot(db),/regressed/);
  await pg.query('UPDATE public.research_catalog SET revision=3,digest=$1 WHERE id=1',['0'.repeat(64)]);
  await assert.rejects(readPublishedSnapshot(db),/digest/);
  await pg.exec('DROP TABLE public.research_catalog');
  await assert.rejects(readPublishedSnapshot(db));
 }finally{await pg.close();}
});

test('concurrent reads cannot replace a newer cached revision',async()=>{
 let resolveOld!:(value:ResearchRow)=>void;
 const old=new Promise<ResearchRow>(resolve=>{resolveOld=resolve;});
 const earlier=row(snapshot),later=row({...snapshot,checkedAt:'2026-12-29'},2);
 let calls=0;
 const db:Database={prepare(){const response=++calls===1?old:Promise.resolve(later);return {bind(){return this;},async first<T>(){return await response as T;},async all<T>(){throw new Error('Unexpected all');},async run(){throw new Error('Unexpected run');}};},async batch(){throw new Error('Unexpected batch');}};
 const pending=readPublishedSnapshot(db);
 const current=await readPublishedSnapshot(db);
 assert.equal(current.revision,2);
 resolveOld(earlier);
 assert.equal(await pending,current);
});

test('concurrent fills of the same revision share one frozen snapshot',async()=>{
 let resolveFirst!:(value:ResearchRow)=>void;
 const first=new Promise<ResearchRow>(resolve=>{resolveFirst=resolve;});
 const published=row(snapshot);
 let calls=0;
 const db:Database={prepare(){const response=++calls===1?first:Promise.resolve(published);return {bind(){return this;},async first<T>(){return await response as T;},async all<T>(){throw new Error('Unexpected all');},async run(){throw new Error('Unexpected run');}};},async batch(){throw new Error('Unexpected batch');}};
 const pending=readPublishedSnapshot(db);
 const current=await readPublishedSnapshot(db);
 resolveFirst(published);
 assert.equal(await pending,current);
 assert.ok(Object.isFrozen(current.spots[0]));
});
