import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {guardAccountWrite} from '../lib/database.ts';
import type {Database,Statement,DatabaseResult} from '../lib/database.ts';
import {accountDeletionHandler,deleteAccount} from '../lib/account-deletion.ts';
import {createMemoryPhotoStorage} from '../lib/comment-photo-storage.ts';

const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const absent='33333333-3333-4333-8333-333333333333';

async function database(){
 const pg=new PGlite();
 await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);');
 await pg.exec(readFileSync(new URL('../db/001-initial.sql',import.meta.url),'utf8'));
 await pg.exec(readFileSync(new URL('../db/002-comments.sql',import.meta.url),'utf8'));
 await pg.exec(readFileSync(new URL('../db/003-notifications.sql',import.meta.url),'utf8'));
 class Query implements Statement {
  values:unknown[]=[];
  sql:string; constructor(sql:string){this.sql=sql;}
  bind(...values:unknown[]){this.values=values;return this;}
  async run():Promise<DatabaseResult>{const result=await pg.query<Record<string,unknown>>(this.sql,this.values);return {results:result.rows,meta:{changes:result.affectedRows??0},success:true};}
  async all<T>(){return {results:(await this.run()).results as T[]};}
  async first<T>(){return (await this.all<T>()).results[0]??null;}
 }
 const db:Database={prepare(sql){return new Query(sql);},async batch(statements){return pg.transaction(async tx=>{const results:DatabaseResult[]=[];for(const statement of statements){const q=statement as Query;const result=await tx.query<Record<string,unknown>>(q.sql,q.values);results.push({results:result.rows,meta:{changes:result.affectedRows??0},success:true});}return results;});}};
 return {db,pg};
}
async function addPersonal(pg:PGlite,id:string,name:string){
 await pg.query("INSERT INTO personal_records VALUES($1,'spot','{}',1,'2026-01-01')",[id]);
 await pg.query("INSERT INTO preferences VALUES($1,'{}','2026-01-01')",[id]);
 await pg.query('INSERT INTO account_profiles VALUES($1,$2)',[id,name]);
}
async function personalCount(pg:PGlite,id:string){
 const result=await pg.query<{count:number}>(`SELECT ((SELECT count(*) FROM personal_records WHERE user_id=$1)+(SELECT count(*) FROM preferences WHERE user_id=$1)+(SELECT count(*) FROM account_profiles WHERE user_id=$1))::int AS count`,[id]);
 return result.rows[0].count;
}

test('deleting a migrated account removes its legacy and current personal data only',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await pg.query("INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,'legacy-owner'),($2,'legacy-other')",[owner,other]);
  await addPersonal(pg,owner,'Owner One');await addPersonal(pg,'legacy-owner','Owner Two');await addPersonal(pg,'legacy-other','Other One');
  await pg.query("INSERT INTO scoring_settings VALUES('site','{}',1,'2026-01-01','owner')");
  assert.equal(await deleteAccount(db,owner),true);
  assert.equal(await personalCount(pg,owner),0);assert.equal(await personalCount(pg,'legacy-owner'),0);
  assert.equal(await personalCount(pg,'legacy-other'),3);
  assert.equal((await pg.query('SELECT * FROM auth.users')).rows.length,1);
  assert.equal((await pg.query('SELECT * FROM account_links')).rows.length,1);
  assert.equal((await pg.query('SELECT * FROM scoring_settings')).rows.length,1);
 }finally{await pg.close();}
});

test('account guards refuse deleted or changed identities before writing',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1)',[owner]);
  await pg.query("INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,'legacy-owner')",[owner]);
  let writes=0;
  await guardAccountWrite(db,{authId:owner,storageId:'legacy-owner'},async()=>{writes++;});
  await assert.rejects(guardAccountWrite(db,{authId:owner,storageId:owner},async()=>{writes++;}),/identity changed/);
  await pg.query('DELETE FROM account_links WHERE auth_user_id=$1',[owner]);
  await assert.rejects(guardAccountWrite(db,{authId:owner,storageId:'legacy-owner'},async()=>{writes++;}),/identity changed/);
  await pg.query("INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,'legacy-owner')",[owner]);
  assert.equal(await deleteAccount(db,owner),true);
  for(const storageId of [owner,'legacy-owner'])await assert.rejects(guardAccountWrite(db,{authId:owner,storageId},async()=>{writes++;}),/no longer available/);
  assert.equal(writes,1);
 }finally{await pg.close();}
});

test('account guard locks Auth before checking the link and running the write',async()=>{
 const calls:string[]=[];
 const db={prepare(sql:string){calls.push(sql);return {bind(){return this;},async first(){return sql.includes('auth.users')?{id:owner}:{legacy_user_id:'legacy-owner'};}};}} as unknown as Database;
 await guardAccountWrite(db,{authId:owner,storageId:'legacy-owner'},async()=>{calls.push('write');});
 assert.match(calls[0],/FOR KEY SHARE/);
 assert.match(calls[1],/account_links/);
 assert.equal(calls[2],'write');
});

test('deletion locks the Auth row before the deletion statement in one batch',async()=>{
 const statements:{sql:string;values:unknown[]}[]=[];
 const db={
  prepare(sql:string){const statement={sql,values:[] as unknown[],bind(...values:unknown[]){this.values=values;return this;}};statements.push(statement);return statement;},
  async batch(items:unknown[]){assert.equal(items.length,2);assert.match(statements[0].sql,/FOR UPDATE/);assert.match(statements[1].sql,/DELETE FROM auth.users/);return [{results:[{id:owner}]},{results:[{deleted:true}]}];},
 } as unknown as Database;
 assert.equal(await deleteAccount(db,owner),true);
 assert.deepEqual(statements.map(s=>s.values),[[owner],[owner]]);
});

test('unlinked accounts delete their own data and absent identities change nothing',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await addPersonal(pg,owner,'Owner One');await addPersonal(pg,other,'Other One');
  assert.equal(await deleteAccount(db,absent),false);
  assert.equal(await personalCount(pg,owner),3);
  assert.equal(await deleteAccount(db,owner),true);
  assert.equal(await personalCount(pg,owner),0);assert.equal(await personalCount(pg,other),3);
 }finally{await pg.close();}
});

test('an identity linked to another account blocks deletion',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await pg.query('INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,$2)',[other,owner]);
  await addPersonal(pg,owner,'Other One');
  assert.equal(await deleteAccount(db,owner),false);
  assert.equal((await pg.query('SELECT * FROM auth.users WHERE id=$1',[owner])).rows.length,1);
  assert.equal(await personalCount(pg,owner),3);
  assert.equal((await pg.query('SELECT * FROM account_links WHERE auth_user_id=$1',[other])).rows.length,1);
 }finally{await pg.close();}
});

test('a failed personal-data delete rolls back the Auth deletion and link',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1)',[owner]);
  await pg.query("INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,'legacy-owner')",[owner]);
  await addPersonal(pg,'legacy-owner','Owner One');
  await pg.exec("CREATE TABLE hold_profile(user_id text REFERENCES account_profiles(user_id)); INSERT INTO hold_profile VALUES('legacy-owner');");
  await assert.rejects(deleteAccount(db,owner));
  assert.equal((await pg.query('SELECT * FROM auth.users WHERE id=$1',[owner])).rows.length,1);
  assert.equal((await pg.query('SELECT * FROM account_links WHERE auth_user_id=$1',[owner])).rows.length,1);
  assert.equal(await personalCount(pg,'legacy-owner'),3);
 }finally{await pg.close();}
});



test('deletion request requires a same-origin cookie or a verified bearer and no body',async()=>{
 let verified=0;const removed:string[]=[];
 const handler=accountDeletionHandler(async req=>{verified++;return req.headers.get('authorization')==='Bearer valid'||req.headers.get('cookie')==='session=valid'?owner:null;},async id=>{removed.push(id);return true;});
 const request=(headers:Record<string,string>,body?:string)=>new Request('https://example.test/api/account',{method:'DELETE',headers,body});
 for(const req of [request({cookie:'session=valid'}),request({cookie:'session=valid',origin:'https://evil.test'}),request({authorization:'Bearer valid',origin:'https://evil.test'})])assert.equal((await handler(req)).status,403);
 assert.equal((await handler(request({origin:'https://example.test',cookie:'session=valid'},'{"id":"other"}'))).status,400);
 assert.equal(verified,0);
 assert.equal((await handler(request({origin:'https://example.test'}))).status,401);
 assert.equal((await handler(request({authorization:'Bearer rejected'}))).status,401);
 assert.equal((await handler(request({origin:'https://example.test',cookie:'session=valid'}))).status,412);
 assert.equal((await handler(request({origin:'https://example.test',cookie:'session=valid','x-confirmed-account':other}))).status,412);
 assert.equal((await handler(request({authorization:'Bearer valid','x-confirmed-account':other}))).status,412);
 assert.deepEqual(removed,[]);
 const cookie=await handler(request({origin:'https://example.test',cookie:'session=valid','x-confirmed-account':owner}));
 assert.deepEqual(await cookie.json(),{deleted:true});assert.match(cookie.headers.get('cache-control')??'',/no-store/);
 const bearer=await handler(request({authorization:'Bearer valid'}));
 assert.deepEqual(await bearer.json(),{deleted:true});assert.deepEqual(removed,[owner,owner]);
});

test('a stale confirmation cannot delete the account now in the cookie session',async()=>{
 let current=owner;
 const removed:string[]=[];
 const handler=accountDeletionHandler(async()=>current,async id=>{removed.push(id);return true;});
 const request=(confirmed:string)=>new Request('https://example.test/api/account',{method:'DELETE',headers:{origin:'https://example.test',cookie:'session=valid','x-confirmed-account':confirmed}});
 current=other;
 assert.equal((await handler(request(owner))).status,412);
 assert.deepEqual(removed,[]);
 assert.equal((await handler(request(other))).status,200);
 assert.deepEqual(removed,[other]);
});

test('deletion failures return a generic response',async()=>{
 const handler=accountDeletionHandler(async()=>owner,async()=>{throw new Error('private database detail');});
 const result=await handler(new Request('https://example.test/api/account',{method:'DELETE',headers:{authorization:'Bearer valid'}}));
 assert.equal(result.status,503);assert.doesNotMatch(await result.text(),/private database detail/);
});


test('a legacy identity that is another Auth account blocks deletion',async()=>{
 const {db,pg}=await database();try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await pg.query('INSERT INTO account_links(auth_user_id,legacy_user_id) VALUES($1,$2)',[owner,other]);
  await addPersonal(pg,other,'Other One');
  assert.equal(await deleteAccount(db,owner),false);
  assert.equal((await pg.query('SELECT * FROM auth.users')).rows.length,2);
  assert.equal(await personalCount(pg,other),3);
 }finally{await pg.close();}
});

test('deletion accepts a completed empty body stream',async()=>{
 let removals=0;
 const handler=accountDeletionHandler(async()=>owner,async()=>{removals++;return true;});
 const body=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new Uint8Array(0));controller.close();}});
 const request=new Request('https://example.test/api/account',{method:'DELETE',headers:{authorization:'Bearer valid'},body,duplex:'half'} as RequestInit & {duplex:'half'});
 assert.notEqual(request.body,null);
 assert.equal((await handler(request)).status,200);
 assert.equal(removals,1);
});

test('deletion rejects nonempty and failed body streams before authentication',async()=>{
 let verified=0;let cancelled=false;
 const handler=accountDeletionHandler(async()=>{verified++;return owner;},async()=>true);
 const nonempty=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new Uint8Array([1]));},cancel(){cancelled=true;}});
 const failed=new ReadableStream<Uint8Array>({start(controller){controller.error(new Error('read failed'));}});
 for(const body of [nonempty,failed]){
  const request=new Request('https://example.test/api/account',{method:'DELETE',headers:{authorization:'Bearer valid'},body,duplex:'half'} as RequestInit & {duplex:'half'});
  assert.equal((await handler(request)).status,400);
 }
 assert.equal(cancelled,true);assert.equal(verified,0);
});

test('deleting an account removes its comments, photo metadata, and stored photo objects',async()=>{
 const {db,pg}=await database();
 const storage=createMemoryPhotoStorage();
 try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await pg.query("INSERT INTO account_profiles VALUES($1,'Owner Angler'),($2,'Other Angler')",[owner,other]);
  await pg.query("INSERT INTO spot_comments (id,spot_id,author_kind,author_user_id,author_name,visibility,body,moderation_status) VALUES ('cmt_owner','kress-lake','account',$1,'Owner Angler','public','Nice shore','approved'),('cmt_other','kress-lake','account',$2,'Other Angler','public','Still here','approved')",[owner,other]);
  await storage.put('owner/pho_1.jpg',new Uint8Array([1,2,3]),'image/jpeg');
  await storage.put('other/pho_2.jpg',new Uint8Array([4,5,6]),'image/jpeg');
  await pg.query("INSERT INTO comment_photos (id,comment_id,uploader_user_id,storage_key,content_type,byte_length,width,height,position) VALUES ('pho_1','cmt_owner',$1,'owner/pho_1.jpg','image/jpeg',3,10,10,0),('pho_2','cmt_other',$2,'other/pho_2.jpg','image/jpeg',3,10,10,0)",[owner,other]);
  await pg.query("INSERT INTO comment_terms_acceptances (principal_key,principal_kind,user_id,terms_version) VALUES ($1,'account',$2,'2026-12-25')",[`account:${owner}`,owner]);
  await pg.query("INSERT INTO comment_user_blocks (blocker_key,blocker_user_id,blocked_user_id) VALUES ($1,$2,$3)",[`account:${owner}`,owner,other]);
  await pg.query("INSERT INTO comment_reports (comment_id,reporter_key,reporter_kind,reporter_user_id,reason) VALUES ('cmt_other',$1,'account',$2,'test')",[`account:${owner}`,owner]);
  assert.equal(await deleteAccount(db,owner,storage),true);
  assert.equal((await pg.query("SELECT id FROM spot_comments WHERE author_user_id=$1",[owner])).rows.length,0);
  assert.equal((await pg.query("SELECT id FROM comment_photos WHERE uploader_user_id=$1",[owner])).rows.length,0);
  assert.equal((await pg.query("SELECT principal_key FROM comment_terms_acceptances WHERE user_id=$1",[owner])).rows.length,0);
  assert.equal((await pg.query("SELECT blocked_user_id FROM comment_user_blocks WHERE blocker_user_id=$1 OR blocked_user_id=$1",[owner])).rows.length,0);
  assert.equal((await pg.query("SELECT id FROM comment_reports WHERE reporter_user_id=$1",[owner])).rows.length,0);
  assert.equal(await storage.get('owner/pho_1.jpg'),null);
  assert.notEqual(await storage.get('other/pho_2.jpg'),null);
  assert.equal((await pg.query("SELECT id FROM spot_comments WHERE author_user_id=$1",[other])).rows.length,1);
 }finally{await pg.close();}
});

test('deleting an account removes its notification settings and subscriptions while preserving unbound Expo tokens',async()=>{
 const {db,pg}=await database();
 try{
  await pg.query('INSERT INTO auth.users VALUES($1),($2)',[owner,other]);
  await pg.query('INSERT INTO notification_settings (user_id, enabled, prospects_threshold) VALUES ($1, true, 8), ($2, false, 9)',[owner,other]);
  await pg.query("INSERT INTO push_subscriptions (id, channel, user_id, endpoint, p256dh, auth_secret) VALUES ('sub_owner_web', 'web', $1, 'https://fcm.googleapis.com/fcm/send/owner', 'k', 'a'), ('sub_other_web', 'web', $2, 'https://fcm.googleapis.com/fcm/send/other', 'k', 'a'), ('sub_owner_expo', 'expo', $1, 'ExponentPushToken[ownerToken1234]', NULL, NULL), ('sub_guest_expo', 'expo', NULL, 'ExponentPushToken[guestToken1234]', NULL, NULL)",[owner,other]);
  assert.equal(await deleteAccount(db,owner),true);
  assert.equal((await pg.query('SELECT user_id FROM notification_settings WHERE user_id=$1',[owner])).rows.length,0);
  assert.equal((await pg.query('SELECT user_id FROM notification_settings WHERE user_id=$1',[other])).rows.length,1);
  assert.equal((await pg.query('SELECT id FROM push_subscriptions WHERE user_id=$1',[owner])).rows.length,0);
  assert.equal((await pg.query('SELECT id FROM push_subscriptions WHERE user_id=$1',[other])).rows.length,1);
  assert.equal((await pg.query("SELECT id FROM push_subscriptions WHERE id='sub_guest_expo' AND user_id IS NULL")).rows.length,1);
 }finally{await pg.close();}
});
