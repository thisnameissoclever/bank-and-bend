import {getUserId} from '../../../../lib/auth/server';
import {getDatabase} from '../../../../lib/database';
import {createAccountProfileStore,normalizeUsername} from '../../../../lib/account-profile';

const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(req:Request){
 try{
  const user=await getUserId(req);
  if(!user)return response({error:'Sign in to view your account.'},401);
  return response(await createAccountProfileStore(getDatabase()).getOrCreate(user));
 }catch{return response({error:'Could not load your account. Please try again.'},503);}
}

export async function POST(req:Request){
 const origin=req.headers.get('origin');
 if(origin?origin!==new URL(req.url).origin:!/^Bearer\s+\S+$/i.test(req.headers.get('authorization')??''))return response({error:'Origin not allowed.'},403);
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return response({error:'Invalid request.'},415);
 try{
  const user=await getUserId(req);
  if(!user)return response({error:'Sign in to change your username.'},401);
  const reader=req.body?.getReader();
  if(!reader)return response({error:'Invalid request.'},400);
  const chunks:Uint8Array[]=[];let length=0;
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1024){await reader.cancel();return response({error:'Request too large.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  let username:string;
  try{const data=JSON.parse(new TextDecoder().decode(bytes));username=normalizeUsername(data?.username);}catch{return response({error:'Enter a valid username.'},400);}
  const result=await createAccountProfileStore(getDatabase()).update(user,username);
  if('conflict' in result)return response({error:'That username is taken. Try a different one.'},409);
  return response(result);
 }catch{return response({error:'Could not save your username. Please try again.'},503);}
}
