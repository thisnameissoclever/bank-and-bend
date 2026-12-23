import type {Database} from './database';

/** Delete Auth and personal rows in one PostgreSQL statement. */
export async function deleteAccount(db:Database,authUserId:string):Promise<boolean>{
 const result=await db.prepare(`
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
  )
  SELECT EXISTS(SELECT 1 FROM deleted_auth) AS deleted
 `).bind(authUserId).first<{deleted:boolean}>();
 return result?.deleted===true;
}


const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

/** Authenticate and delete only the account represented by this request. */
export function accountDeletionHandler(verify:(req:Request)=>Promise<string|null>,remove:(id:string)=>Promise<boolean>){
 return async(req:Request)=>{
  const origin=req.headers.get('origin');
  if(origin?origin!==new URL(req.url).origin:!/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??''))return response({error:'Origin not allowed.'},403);
  if(req.body!==null)return response({error:'Invalid request.'},400);
  try{
   const user=await verify(req);
   if(!user)return response({error:'Sign in to delete your account.'},401);
   if(!await remove(user))return response({error:'Could not delete your account. Please contact support.'},409);
   return response({deleted:true});
  }catch{return response({error:'Could not delete your account. Please try again.'},503);}
 };
}
