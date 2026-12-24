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
    const response=NextResponse.redirect(new URL(redirectType==='recovery'?'/auth/sign-in?recovery=1':'/auth/complete',url.origin),{headers:{'Cache-Control':'private, no-store'}});
    try{
     response.cookies.delete(FAVORITE_PROOF_COOKIE);
     if(redirectType!=='recovery'&&verifier&&data.user?.id){
      response.cookies.set(FAVORITE_PROOF_COOKIE,JSON.stringify({digest:await verifierDigest(verifier),owner:data.user.id,expires:Date.now()+60000}),{httpOnly:false,secure:url.protocol==='https:',sameSite:'lax',path:'/',maxAge:60});
     }
    }catch{}
    return response;
   }
  }catch{}
 }
 return NextResponse.redirect(new URL('/auth/sign-in?error=oauth',url.origin),{headers:{'Cache-Control':'private, no-store'}});
}
