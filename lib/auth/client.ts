'use client';
import {createBrowserClient,parseCookieHeader,serializeCookieHeader,type CookieOptions} from '@supabase/ssr';
import {authConfiguration} from './configuration.ts';
import {verifierCookieName,verifierDigest} from '../favorite-intent.ts';

export function createFavoriteCookieObserver(authUrl:string){
 let capture:((value:string)=>void)|null=null;
 const name=verifierCookieName(authUrl);
 const cookies={
  getAll:()=>parseCookieHeader(document.cookie),
  setAll:(items:{name:string;value:string;options:CookieOptions}[])=>{
   for(const item of items){
    if(item.name===name && item.value && capture)capture(item.value);
    document.cookie=serializeCookieHeader(item.name,item.value,item.options);
   }
  },
 };
 async function observe<T>(operation:()=>Promise<T>):Promise<{result:T;digest:string|null}>{
  if(capture)throw new Error('Sign-in already in progress');
  let digest:Promise<string>|null=null, writes=0;
  capture=value=>{writes++;digest=verifierDigest(value);};
  try{
   const result=await operation();
   if(writes>1)throw new Error('Sign-in verifier changed');
   return {result,digest:digest?await digest:null};
  }finally{capture=null;}
 }
 return {cookies,observe};
}
let observer:ReturnType<typeof createFavoriteCookieObserver>|null=null;
/** Let Supabase maintain one browser client with persistent, refreshed sessions. */
export function getBrowserAuth(){
 const config=authConfiguration();
 observer??=createFavoriteCookieObserver(config.url);
 return createBrowserClient(config.url,config.publishableKey,{cookies:observer.cookies});
}
export async function observeFavoriteVerifier<T>(operation:()=>Promise<T>){
 getBrowserAuth();
 return observer!.observe(operation);
}
