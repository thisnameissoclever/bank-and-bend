import {NextResponse} from 'next/server';
import {getAuth} from '../../../lib/auth/server';
import {authConfiguration} from '../../../lib/auth/configuration';
import {cookieValue,FAVORITE_PROOF_COOKIE,verifierCookieName,verifierDigest} from '../../../lib/favorite-intent';

export const dynamic='force-dynamic';
/** Exchange the single-use OAuth code with the PKCE verifier in this browser. */
export async function GET(request:Request){
 const url=new URL(request.url);
 const code=url.searchParams.get('code');
 if(code&&!url.searchParams.has('error')){
  try{
   let verifier:string|null=null;
   try{verifier=cookieValue(request.headers.get('cookie')??'',verifierCookieName(authConfiguration().url));}catch{}
   const client=await getAuth();
   const {data,error}=await client.auth.exchangeCodeForSession(code);
   const redirectType=(data as typeof data & {redirectType?:string|null}).redirectType;
   if(!error){
    try{
     if(redirectType!=='recovery'&&verifier&&verifier.length<=2048&&data.user?.id&&data.user.id.length<=256){
      const digest=await verifierDigest(verifier),reference=crypto.randomUUID();
      const destination=new URL('/auth/complete',url.origin);destination.hash=reference;
      const response=NextResponse.redirect(destination,{headers:{'Cache-Control':'private, no-store'}});
      response.cookies.set(FAVORITE_PROOF_COOKIE+digest,JSON.stringify({digest,reference,owner:data.user.id,expires:Date.now()+60000}),{httpOnly:false,secure:url.protocol==='https:',sameSite:'lax',path:'/',maxAge:60});
      return response;
     }
    }catch{}
    return NextResponse.redirect(new URL(redirectType==='recovery'?'/auth/sign-in?recovery=1':'/auth/complete',url.origin),{headers:{'Cache-Control':'private, no-store'}});
   }
  }catch{}
 }
 return NextResponse.redirect(new URL('/auth/sign-in?error=oauth',url.origin),{headers:{'Cache-Control':'private, no-store'}});
}
