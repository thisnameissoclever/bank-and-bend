import type {Database} from './database';
import type {CommentPhotoStorage} from './comment-photo-storage';

/** Delete Auth, personal rows, comments, and comment photo metadata in one PostgreSQL transaction, then delete stored photo objects. */
export async function deleteAccount(
 db:Database,
 authUserId:string,
 photoStorage?:CommentPhotoStorage|null,
):Promise<boolean>{
 const statements=[
 db.prepare('SELECT id FROM auth.users WHERE id=$1::uuid FOR UPDATE').bind(authUserId),
 db.prepare(`
  WITH owned_ids AS MATERIALIZED (
   SELECT ($1::uuid)::text AS user_id
   UNION SELECT legacy_user_id FROM account_links WHERE auth_user_id=($1::uuid)::text
  ), deleted_auth AS (
   DELETE FROM auth.users
   WHERE id=$1::uuid
   AND NOT EXISTS (
    SELECT 1 FROM owned_ids
    WHERE EXISTS (
     SELECT 1 FROM account_links other
     WHERE other.auth_user_id <> ($1::uuid)::text AND (other.auth_user_id=owned_ids.user_id OR other.legacy_user_id=owned_ids.user_id)
    ) OR EXISTS (
     SELECT 1 FROM auth.users other WHERE other.id::text=owned_ids.user_id AND other.id<>$1::uuid
    )
   )
   RETURNING id
  ), deleted_link AS (
   DELETE FROM account_links
   WHERE auth_user_id IN (SELECT id::text FROM deleted_auth)
   RETURNING legacy_user_id
  ), deleted_ids AS (
   SELECT id::text AS user_id FROM deleted_auth
   UNION SELECT legacy_user_id FROM deleted_link
  ), deleted_records AS (
   DELETE FROM personal_records WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING user_id
  ), deleted_preferences AS (
   DELETE FROM preferences WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING user_id
  ), deleted_profiles AS (
   DELETE FROM account_profiles WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING user_id
  ), deleted_photos AS (
   DELETE FROM comment_photos
   WHERE uploader_user_id IN (SELECT user_id FROM deleted_ids)
    OR comment_id IN (SELECT id FROM spot_comments WHERE author_user_id IN (SELECT user_id FROM deleted_ids))
   RETURNING storage_key
  ), deleted_comments AS (
   DELETE FROM spot_comments WHERE author_user_id IN (SELECT user_id FROM deleted_ids) RETURNING id
  ), deleted_terms AS (
   DELETE FROM comment_terms_acceptances WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING principal_key
  ), deleted_blocks AS (
   DELETE FROM comment_user_blocks
   WHERE blocker_user_id IN (SELECT user_id FROM deleted_ids)
    OR blocked_user_id IN (SELECT user_id FROM deleted_ids)
   RETURNING blocked_user_id
  ), deleted_reports AS (
   DELETE FROM comment_reports WHERE reporter_user_id IN (SELECT user_id FROM deleted_ids) RETURNING id
  ), deleted_moderation AS (
   DELETE FROM moderated_accounts WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING user_id
  ), deleted_notification_settings AS (
   DELETE FROM notification_settings WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING user_id
  ), deleted_push_subscriptions AS (
   DELETE FROM push_subscriptions WHERE user_id IN (SELECT user_id FROM deleted_ids) RETURNING id
  )
  SELECT
   EXISTS(SELECT 1 FROM deleted_auth) AS deleted,
   ARRAY(SELECT storage_key FROM deleted_photos) AS photo_keys
 `).bind(authUserId)];
 const result=await db.batch(statements);
 const row=result[1]?.results[0];
 const deleted=row?.deleted===true;
 const photoKeys=Array.isArray(row?.photo_keys)?row.photo_keys.filter((key):key is string=>typeof key==='string'&&key.length>0):[];
 if(deleted&&photoStorage&&photoKeys.length>0){
  try{
   await photoStorage.remove(photoKeys);
  }catch{
   // Retry once after DB commit so transient storage errors do not strand objects unnecessarily.
   await photoStorage.remove(photoKeys).catch(()=>{});
  }
 }
 return deleted;
}


const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

/** Accept only a completed empty body, with bounded reads and elapsed time. */
async function hasEmptyBody(request:Request):Promise<boolean>{
 if(request.body===null)return true;
 let reader:ReadableStreamDefaultReader<Uint8Array>;
 try{reader=request.body.getReader();}catch{return false;}
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const deadline=new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),5000);});
  for(let count=0;count<32;count++){
   const chunk=await Promise.race([reader.read(),deadline]);
   if(chunk===null)return false;
   if(chunk.done)return true;
   if(chunk.value.byteLength>0)return false;
  }
  return false;
 }catch{return false;}
 finally{
  if(timer!==undefined)clearTimeout(timer);
  void reader.cancel().catch(()=>{});
 }
}
/** Authenticate and delete only the account represented by this request. */
export function accountDeletionHandler(verify:(req:Request)=>Promise<string|null>,remove:(id:string)=>Promise<boolean>){
 return async(req:Request)=>{
  const origin=req.headers.get('origin');
  if(origin?origin!==new URL(req.url).origin:!/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??''))return response({error:'Origin not allowed.'},403);
  if(!await hasEmptyBody(req))return response({error:'Invalid request.'},400);
  try{
   const user=await verify(req);
   if(!user)return response({error:'Sign in to delete your account.'},401);
   const confirmed=req.headers.get('x-confirmed-account');
   const bearer=/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??'');
   if((!bearer&&confirmed!==user)||(confirmed!==null&&confirmed!==user))return response({error:'Account changed. Please confirm again.'},412);
   if(!await remove(user))return response({error:'Could not delete your account. Please contact support.'},409);
   return response({deleted:true});
  }catch{return response({error:'Could not delete your account. Please try again.'},503);}
 };
}
