import postgres from 'postgres';
import {SUPABASE_DATABASE_CA} from './database-ca.ts';
import {databaseConnectionUrl} from './database-configuration.ts';

export type DatabaseResult={results:Record<string,unknown>[];meta:{changes:number};success:boolean};
export interface Statement {
 bind(...values:unknown[]):Statement;
 first<T>():Promise<T|null>;
 all<T>():Promise<{results:T[]}>;
 run():Promise<DatabaseResult>;
}
export interface Database {
 prepare(sql:string):Statement;
 batch(statements:Statement[]):Promise<DatabaseResult[]>;
}
export type AccountIdentity={authId:string;storageId:string};
export interface AccountDatabase extends Database {
 withAccountWrite<T>(identity:AccountIdentity,work:(db:Database)=>Promise<T>):Promise<T>;
 close?():Promise<void>;
}

/** Called inside a transaction to serialize account writes with account deletion. */
export async function guardAccountWrite<T>(db:Database,identity:AccountIdentity,work:(db:Database)=>Promise<T>):Promise<T>{
 const account=await db.prepare('SELECT id FROM auth.users WHERE id=$1::uuid FOR KEY SHARE').bind(identity.authId).first<{id:string}>();
 if(!account)throw new Error('Account is no longer available.');
 const link=await db.prepare('SELECT legacy_user_id FROM account_links WHERE auth_user_id=$1').bind(identity.authId).first<{legacy_user_id:string}>();
 if((link?.legacy_user_id??identity.authId)!==identity.storageId)throw new Error('Account identity changed.');
 return work(db);
}

/** Run parameterized PostgreSQL statements and preserve transaction boundaries. */
export function createDatabase(url:string):AccountDatabase {
 const client=postgres(databaseConnectionUrl(url),{prepare:false,max:5,idle_timeout:20,connect_timeout:10,ssl:{ca:SUPABASE_DATABASE_CA,rejectUnauthorized:true}});
 function bindConnection(connection:typeof client,transactional:boolean):Database {
  class Query implements Statement {
   values:unknown[]=[];
   sql:string;
   constructor(sql:string){this.sql=sql;}
   bind(...values:unknown[]){this.values=values;return this;}
   async first<T>(){return (await this.all<T>()).results[0]??null;}
   async all<T>(){return {results:(await this.run()).results as T[]};}
   async run(){const result=await connection.unsafe(this.sql,this.values as never[]);return {results:Array.from(result),meta:{changes:result.count??0},success:true};}
  }
  return {
   prepare(sql){return new Query(sql);},
   async batch(statements){
    const queries=statements.map(s=>{if(!(s instanceof Query))throw new Error('Statement belongs to another database.');return s;});
    const run=async(db:Database)=>{const results:DatabaseResult[]=[];for(const q of queries)results.push(await db.prepare(q.sql).bind(...q.values).run());return results;};
    if(transactional)return run(bindConnection(connection,true));
    return client.begin(async tx=>run(bindConnection(tx as unknown as typeof client,true))) as Promise<DatabaseResult[]>;
   },
  };
 }
 const db=bindConnection(client,false);
 return {...db,async withAccountWrite<T>(identity:AccountIdentity,work:(db:Database)=>Promise<T>){
  return client.begin(async tx=>guardAccountWrite(bindConnection(tx as unknown as typeof client,true),identity,work)) as unknown as Promise<T>;
 },async close(){await client.end({timeout:5});}};
}
let database:AccountDatabase|undefined;
export function getDatabase():AccountDatabase {
 const url=process.env.SUPABASE_DATABASE_URL;
 if(!url)throw new Error('Database is not configured.');
 return database??=createDatabase(url);
}
