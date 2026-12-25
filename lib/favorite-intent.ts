import {safeReturnPath} from './auth/return-path.ts';

const PREFIX = 'bank-bend-favorite-intent-v2:';
const ENTRY = 'bank-bend-favorite-entry-v1';
const ACTIVE = 'bank-bend-favorite-active-v1';
export const FAVORITE_PROOF_COOKIE = 'bank-bend-favorite-proof-';
const LIFETIME = 30 * 60 * 1000;
const PENDING_LIFETIME = 24 * 60 * 60 * 1000;
type Intent = {nonce:string; spotId:string; destination:string; expires:number; stage:'chosen'|'pending'|'ready'; digest?:string; owner?:string};

function read(nonce:string|null):Intent|null {
 try {
  if(!nonce)return null;
  const key=PREFIX+nonce;
  const raw=localStorage.getItem(key); if(!raw)return null;
  const value = JSON.parse(raw) as Intent|null;
  if (!value || value.nonce !== nonce || typeof value.spotId !== 'string' || !value.spotId || typeof value.destination !== 'string' || typeof value.expires !== 'number' || (value.stage!=='ready' && (value.expires <= Date.now() || value.expires > Date.now() + PENDING_LIFETIME)) || !['chosen','pending','ready'].includes(value.stage) || (value.stage==='ready' && (typeof value.owner!=='string' || !value.owner))) {localStorage.removeItem(key);return null;}
  return value;
 } catch { try { if(nonce)localStorage.removeItem(PREFIX+nonce); } catch {} return null; }
}
function all():Intent[] {
 const keys:string[]=[];
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(PREFIX))keys.push(key);}
 return keys.map(key=>read(key.slice(PREFIX.length))).filter((intent):intent is Intent=>intent!==null);
}
function save(value:Intent) { localStorage.setItem(PREFIX+value.nonce, JSON.stringify(value)); }
export function cookieValue(header:string, name:string):string|null {
 for (const part of header.split(';')) {
  const index=part.indexOf('=');
  if (index < 0 || part.slice(0,index).trim() !== name) continue;
  try { return decodeURIComponent(part.slice(index+1).trim()); } catch { return null; }
 }
 return null;
}
export function verifierCookieName(authUrl:string) { return `sb-${new URL(authUrl).hostname.split('.')[0]}-auth-token-code-verifier`; }
export async function verifierDigest(value:string) {
 const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
}

/** Start only from the map after an explicit favorite choice. */
export function startFavoriteSignIn(spotId:string, mode:'login'|'signup'):void {
 if (!spotId || !['login','signup'].includes(mode) || window.location.pathname !== '/') throw new Error('Invalid favorite selection');
 const destination = safeReturnPath(window.location.pathname + window.location.search + window.location.hash);
 const nonce = crypto.randomUUID();
 const intent:Intent = {nonce,spotId,destination,expires:Date.now()+LIFETIME,stage:'chosen'};
 save(intent);
 try {
  sessionStorage.setItem(ENTRY,nonce);
  const params = new URLSearchParams({return_to:destination,mode});
  window.location.assign('/auth/sign-in?' + params.toString());
 } catch (error) { localStorage.removeItem(PREFIX+nonce); sessionStorage.removeItem(ENTRY); throw error; }
}

/** The entry marker is consumed as the sign-in page opens. */
export function enterFavoriteSignIn():string|null {
 try {
  const marker=sessionStorage.getItem(ENTRY);
  sessionStorage.removeItem(ENTRY);
  const intent=read(marker);
  if(intent?.stage === 'chosen' && marker === intent.nonce){sessionStorage.setItem(ACTIVE,marker);return marker;}
  return null;
 } catch { return null; }
}
export function favoriteDestination(nonce:string|null):string|null {
 const intent=read(nonce);
 return nonce && intent?.nonce === nonce ? safeReturnPath(intent.destination) : null;
}
export function discardFavoriteIntent(nonce?:string|null) {
 const intent=read(nonce??null);
 try { if (nonce && intent?.nonce === nonce) localStorage.removeItem(PREFIX+nonce); } catch {}
}
export function discardPendingFavoriteIntent() {
 try { const nonce=sessionStorage.getItem(ACTIVE);if (nonce && read(nonce)?.stage === 'pending') localStorage.removeItem(PREFIX+nonce);sessionStorage.removeItem(ACTIVE); } catch {}
}
export async function prepareFavoriteCallback(nonce:string|null, digest:string|null) {
 if (!nonce) return;
 const intent=read(nonce);
 if (!intent || intent.stage === 'ready' || intent.nonce !== nonce) throw new Error('Favorite selection expired');
 if (!digest || !/^[0-9a-f]{64}$/.test(digest)) throw new Error('Sign-in verifier unavailable');
 if (read(nonce)?.nonce !== nonce) throw new Error('Favorite selection changed');
 save({...intent,stage:'pending',digest,expires:Date.now()+PENDING_LIFETIME});
}
export function confirmFavoritePassword(nonce:string|null, owner:string) {
 const intent=read(nonce);
 if (nonce && owner && intent?.nonce === nonce && intent.stage !== 'ready') save({...intent,stage:'ready',owner});
}
/** A callback proof is issued only after the server exchanges the matching verifier. */
export function completeFavoriteCallback(reference:string):string|null {
 try {
  if(!/^[0-9a-f-]{36}$/i.test(reference))return null;
  const header=document.cookie;
  if(header.length>65536)return null;
  for(const part of header.split(';').slice(0,256)){
   const index=part.indexOf('='); if(index<0)continue;
   const name=part.slice(0,index).trim(), digest=name.slice(FAVORITE_PROOF_COOKIE.length);
   if(!name.startsWith(FAVORITE_PROOF_COOKIE)||!/^[0-9a-f]{64}$/.test(digest))continue;
   const raw=cookieValue(part,name); if(!raw||raw.length>1024)continue;
   let proof:{digest?:string;owner?:string;expires?:number;reference?:string};
   try{proof=JSON.parse(raw);if(!proof||typeof proof!=='object')continue;}catch{continue;}
   if(proof.reference!==reference||proof.digest!==digest||typeof proof.owner!=='string'||!proof.owner||proof.owner.length>256||typeof proof.expires!=='number'||proof.expires<=Date.now()||proof.expires>Date.now()+60000)continue;
   const matches=all().filter(intent=>intent.stage==='pending' && intent.digest===digest);
   if(matches.length!==1)return null;
   save({...matches[0],stage:'ready',owner:proof.owner});
   document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
   return safeReturnPath(matches[0].destination);
  }
  return null;
 } catch { return null; }
}
export async function takeFavoriteIntents(owner:string):Promise<string[]> {
 return [...new Set(all().filter(intent=>intent.stage==='ready' && intent.owner===owner).map(intent=>intent.spotId))];
}
export function finishFavoriteIntent(owner:string, spotId:string):void {
 for(const intent of all())if(intent.stage==='ready' && intent.owner===owner && intent.spotId===spotId)localStorage.removeItem(PREFIX+intent.nonce);
}
export function clearFavoriteIntentForOwner(owner:string):void {
 for(const intent of all())if(intent.owner===owner)localStorage.removeItem(PREFIX+intent.nonce);
}
