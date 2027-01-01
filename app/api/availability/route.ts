import {env} from '../../../lib/runtime';
import {getAccountIdentity,getUserId} from '../../../lib/auth/server';
import {accessIsSupported} from '../../../lib/model';
import {getResearch} from '../../../lib/corpus';
import {interactiveAvailabilityWriteSchema,canEditAvailability,AvailabilityPermissionError} from '../../../lib/availability';
import {createAvailabilityStore} from '../../../lib/availability-store';
import {publicVisitorAvailability} from '../../../lib/public-research';
import {notificationRoutes} from '../notifications/deps';
const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const internalNotes=(spots:Awaited<ReturnType<typeof getResearch>>['spots'])=>Object.fromEntries(spots.flatMap(spot=>{
 const internalNote=spot.availability?.internalNote;
 const scheduleNotes=spot.availability?.closureSchedules?.some(period=>period.internalNote)
  ?spot.availability.closureSchedules.map(period=>period.internalNote)
  :undefined;
 return internalNote||scheduleNotes?[[spot.id,{...(internalNote?{internalNote}:{}),...(scheduleNotes?{scheduleNotes}:{})}]] :[];
}));
export async function GET(req:Request){
 try{
  const data=await createAvailabilityStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
  const canEdit=canEditAvailability(await getUserId(req),env.AVAILABILITY_EDITOR_ID);
  const records=canEdit?data.records:Object.fromEntries(Object.entries(data.records).map(([id,record])=>[id,publicVisitorAvailability(record)]));
  const baseInternalNotes=canEdit?internalNotes((await getResearch()).spots):undefined;
  return response({...data,records,canEdit,...(canEdit?{baseInternalNotes}:{})});
 }catch{return response({error:'Location availability could not be loaded.'},503);}
}
export async function POST(req:Request){
 const identity=await getAccountIdentity(req);
 if(!identity)return response({error:'Sign in to change location availability.'},401);
 const user=identity.storageId;
 if(!canEditAvailability(user,env.AVAILABILITY_EDITOR_ID))return response({error:'Only the site owner can change location availability.'},403);
 const confirmed=req.headers.get('x-confirmed-account');
 if(confirmed!==null&&confirmed!==identity.authId)return response({error:'Account changed. Reload the page to continue.',code:'account-changed'},412);
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return response({error:'Origin not allowed.'},403);
 try{
  const raw=await req.text();
  if(raw.length>48000)return response({error:'Request too large.'},413);
  const command=interactiveAvailabilityWriteSchema.parse(JSON.parse(raw));
  const {spots}=await getResearch();
  const spot=spots.find(spot=>spot.id===command.spotId);
  if(!spot)return response({error:'Unknown fishing location.'},400);
  if((command.availability.active||Boolean(command.availability.reactivateAt))&&!accessIsSupported(spot))return response({error:'The parking-to-bank access review must be corrected before this location can become active or scheduled to reopen.'},400);
  const result=await createAvailabilityStore(env.DB,env.AVAILABILITY_EDITOR_ID).save(user,command.spotId,command.availability,command.expectedRevision);
  if(result.conflict)return response({error:'Availability changed. Reload the location before saving again.',conflict:true},409);
  try{const job=await notificationRoutes().executeJob();if(job.status==='busy')console.warn('Notification run busy after availability save; next run will deliver pending updates.');}catch{console.warn('Notification run after availability save failed.');}
  return response(result);
 }catch(error){
  if(error instanceof AvailabilityPermissionError)return response({error:error.message},403);
  if((error as {name?:string;issues?:Array<{message?:string}>}).name==='ZodError'){
   const first=(error as {issues?:Array<{message?:string}>}).issues?.[0]?.message;
   return response({error:first||'Check the reason, dates, internal reviewer note, and source links.'},400);
  }
  if(error instanceof SyntaxError)return response({error:'Check the reason, dates, internal reviewer note, and source links.'},400);
  return response({error:'Availability could not be saved. Try again.'},503);
 }
}
