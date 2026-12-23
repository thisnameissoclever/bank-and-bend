import {getAccountIdentity} from '../../../../lib/auth/server';
import {getDatabase} from '../../../../lib/database';
import {createAccountProfileStore,normalizeUsername,usernameConflict} from '../../../../lib/account-profile';

const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
function matchesConfirmation(req:Request,authId:string):boolean{
 const confirmed=req.headers.get('x-confirmed-account');
 const bearer=/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??'');
 return (bearer||confirmed!==null)&&(confirmed===null||confirmed===authId);
}

export async function GET(req:Request){
 try{
  const identity=await getAccountIdentity(req);
  if(!identity)return response({error:'Sign in to view your account.'},401);
  if(!matchesConfirmation(req,identity.authId))return response({error:'Account changed. Please confirm again.'},412);
  return response(await getDatabase().withAccountWrite(identity,db=>createAccountProfileStore(db).getOrCreate(identity.storageId)));
 }catch{return response({error:'Could not load your account. Please try again.'},503);}
}

export async function POST(req:Request){
 const origin=req.headers.get('origin');
 if(origin?origin!==new URL(req.url).origin:!/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??''))return response({error:'Origin not allowed.'},403);
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return response({error:'Invalid request.'},415);
 try{
  const identity=await getAccountIdentity(req);
  if(!identity)return response({error:'Sign in to change your username.'},401);
  if(!matchesConfirmation(req,identity.authId))return response({error:'Account changed. Please confirm again.'},412);
  const reader=req.body?.getReader();
  if(!reader)return response({error:'Invalid request.'},400);
  const chunks:Uint8Array[]=[];let length=0;
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1024){await reader.cancel();return response({error:'Request too large.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  let username:string;
  try{const data=JSON.parse(new TextDecoder().decode(bytes));username=normalizeUsername(data?.username);}catch{return response({error:'Enter a valid username.'},400);}
  const result=await getDatabase().withAccountWrite(identity,db=>createAccountProfileStore(db).update(identity.storageId,username));
  if('conflict' in result)return response({error:'That username is taken. Try a different one.'},409);
  return response(result);
 }catch(error){
  if(usernameConflict(error))return response({error:'That username is taken. Try a different one.'},409);
  return response({error:'Could not save your username. Please try again.'},503);
 }
}
