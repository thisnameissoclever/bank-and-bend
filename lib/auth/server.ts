import {createServerClient} from '@supabase/ssr';
import {createClient} from '@supabase/supabase-js';
import {cookies} from 'next/headers';
import {getDatabase} from '../database';
import {authConfiguration} from './configuration';
import {verifiedIdentity} from './verified-identity';
import {requestVerification} from './request-identity';

/** Bind authentication to this request's cookies, never a shared server client. */
export async function getAuth(){
 const config=authConfiguration();
 const cookieStore=await cookies();
 return createServerClient(config.url,config.publishableKey,{
  cookies:{
   getAll(){return cookieStore.getAll();},
   setAll(values){
    // Server Components cannot write cookies. The proxy refreshes them first.
    try{for(const {name,value,options} of values)cookieStore.set(name,value,options);}catch{}
   },
  },
 });
}

/** Return the Auth subject only after verifying the request with Supabase. */
export async function getVerifiedAuthUserId(request?:Request):Promise<string|null>{
 return verifiedIdentity(()=>requestVerification(request,async()=>{
  const client=await getAuth();
  return client.auth.getUser();
 },async token=>{
  const config=authConfiguration();
  const client=createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  return client.auth.getUser(token);
 }),async()=>null);
}

async function resolveStorageId(id:string):Promise<string>{
 const link=await getDatabase().prepare('SELECT legacy_user_id FROM account_links WHERE auth_user_id=$1').bind(id).first<{legacy_user_id:string}>();
 return link?.legacy_user_id??id;
}

/** Verify once, then associate the Auth subject with its storage identity. */
export async function getAccountIdentity(request?:Request):Promise<{authId:string;storageId:string}|null>{
 const authId=await getVerifiedAuthUserId(request);
 if(!authId)return null;
 return {authId,storageId:await resolveStorageId(authId)};
}

/** Verify the account with Auth before resolving any migrated private records. */
export async function getUserId(request?:Request):Promise<string|null>{
 return (await getAccountIdentity(request))?.storageId??null;
}
