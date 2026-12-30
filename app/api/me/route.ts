import {getPersonal,patchPreferences,saveRecord,recordSchema,preferencePatch} from '../../../lib/store';
import {getResearch} from '../../../lib/corpus';
import {getDatabase} from '../../../lib/database';
import {getAccountIdentity} from '../../../lib/auth/server';
import {saveFavorite} from '../../../lib/favorite-store';
import {savePersonalScoring} from '../../../lib/personal-scoring';
const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){try{const identity=await getAccountIdentity(req);if(!identity)return response({error:'Sign in to sync your journal and preferences.'},401);return Response.json(await getPersonal(identity.storageId),{headers:{'Cache-Control':'private, no-store','X-Confirmed-Account':identity.authId}});}catch{return response({error:'Sync is unavailable. Your unsaved changes are still on this screen.'},503);}}
export async function POST(req:Request){
 const identity=await getAccountIdentity(req);
 if(!identity)return response({error:'Sign in to save changes.'},401);
 const confirmed=req.headers.get('x-confirmed-account');
 const bearer=/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??'');
 if((!bearer&&confirmed===null)||(confirmed!==null&&confirmed!==identity.authId))return response({error:'Account changed. Please confirm again.'},412);
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return response({error:'Origin not allowed'},403);
 try{
  const raw=await req.text();if(raw.length>16000)return response({error:'Request too large'},413);
  const b=JSON.parse(raw);const user=identity.storageId;
  if(b.kind==='favorite'&&typeof b.favorite==='boolean'){
   if(b.expectedRevision!==undefined&&(!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0))return response({error:'Invalid request'},400);
   const {spots}=await getResearch();
   const spot=spots.find(s=>s.id===b.spotId);if(!spot)return response({error:'Unknown fishing location.'},400);
   const visited=(await getPersonal(user)).records[spot.id]?.visited??false;
   return response(await getDatabase().withAccountWrite(identity,db=>saveFavorite(db,user,spot.id,b.favorite,visited,b.expectedRevision)));
  }
  if(b.kind==='scoring'){
   const result=await getDatabase().withAccountWrite(identity,db=>savePersonalScoring(db,user,b.command));
   return 'conflict' in result?response({error:'Preference conflict'},409):response(result);
  }
  if(b.kind==='preferences'){
   if(b.expectedPreferenceVersion!==undefined&&b.expectedPreferenceVersion!==null&&(typeof b.expectedPreferenceVersion!=='string'||b.expectedPreferenceVersion.length===0||b.expectedPreferenceVersion.length>128))return response({error:'Invalid request'},400);
   const patch=preferencePatch.parse(b.patch);
   const result=await getDatabase().withAccountWrite(identity,db=>patchPreferences(user,patch,db,b.expectedPreferenceVersion));
   return result.conflict?response({error:'Preference conflict'},409):response(result);
  }
  if(b.kind==='record'&&Number.isInteger(b.expectedRevision)&&b.expectedRevision>=0){
   const {spots}=await getResearch();
   if(!spots.some(s=>s.id===b.spotId))return response({error:'Invalid request'},400);
   const record=recordSchema.parse(b.record);
   const result=await getDatabase().withAccountWrite(identity,db=>saveRecord(user,b.spotId,record,b.expectedRevision,db));
   return result.conflict?response({error:'This entry changed on another device. Reload the saved entry before trying again.'},409):response(result);
  }
  return response({error:'Invalid request'},400);
 }catch(e){if((e as {name?:string}).name==='FavoriteRevisionConflict')return response({error:'Favorite revision conflict'},409);if(e instanceof SyntaxError||(e as {name?:string}).name==='ZodError')return response({error:'Check the form values and try again.'},400);return response({error:'Could not save. Your changes are still on this screen; please retry.'},503);}
}
