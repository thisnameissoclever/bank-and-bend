import {safeReturnPath} from './auth/return-path.ts';

const KEY = 'bank-bend-favorite-intent-v1';
const ENTRY = 'bank-bend-favorite-entry-v1';
export const FAVORITE_PROOF_COOKIE = 'bank-bend-favorite-proof';
const LIFETIME = 30 * 60 * 1000;
const PENDING_LIFETIME = 24 * 60 * 60 * 1000;
type Intent = {nonce:string; spotId:string; destination:string; expires:number; stage:'chosen'|'pending'|'ready'; digest?:string; owner?:string};

function read():Intent|null {
 try {
  const value = JSON.parse(localStorage.getItem(KEY) || 'null') as Intent|null;
  if (!value || typeof value.nonce !== 'string' || typeof value.spotId !== 'string' || !value.spotId || typeof value.destination !== 'string' || typeof value.expires !== 'number' || value.expires <= Date.now() || value.expires > Date.now() + PENDING_LIFETIME || !['chosen','pending','ready'].includes(value.stage)) return null;
  return value;
 } catch { return null; }
}
function save(value:Intent) { localStorage.setItem(KEY, JSON.stringify(value)); }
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
function clearProof() { document.cookie = `${FAVORITE_PROOF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`; }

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
 } catch (error) { localStorage.removeItem(KEY); sessionStorage.removeItem(ENTRY); throw error; }
}

/** The entry marker is consumed as the sign-in page opens. */
export function enterFavoriteSignIn():string|null {
 try {
  const marker=sessionStorage.getItem(ENTRY);
  sessionStorage.removeItem(ENTRY);
  const intent=read();
  return intent?.stage === 'chosen' && marker === intent.nonce ? marker : null;
 } catch { return null; }
}
export function favoriteDestination(nonce:string|null):string|null {
 const intent=read();
 return nonce && intent?.nonce === nonce ? safeReturnPath(intent.destination) : null;
}
export function discardFavoriteIntent(nonce?:string|null) {
 const intent=read();
 try { if (nonce && intent?.nonce === nonce) localStorage.removeItem(KEY); } catch {}
}
export function discardPendingFavoriteIntent() {
 try { if (read()?.stage === 'pending') localStorage.removeItem(KEY); } catch {}
}
export async function prepareFavoriteCallback(nonce:string|null, digest:string|null) {
 if (!nonce) return;
 const intent=read();
 if (!intent || intent.stage === 'ready' || intent.nonce !== nonce) throw new Error('Favorite selection expired');
 if (!digest || !/^[0-9a-f]{64}$/.test(digest)) throw new Error('Sign-in verifier unavailable');
 if (read()?.nonce !== nonce) throw new Error('Favorite selection changed');
 save({...intent,stage:'pending',digest,expires:Date.now()+PENDING_LIFETIME});
}
export function confirmFavoritePassword(nonce:string|null, owner:string) {
 const intent=read();
 if (nonce && owner && intent?.nonce === nonce && intent.stage !== 'ready') save({...intent,stage:'ready',owner});
}
/** A callback proof is issued only after the server exchanges the matching verifier. */
export function completeFavoriteCallback():string|null {
 try {
  const raw=cookieValue(document.cookie,FAVORITE_PROOF_COOKIE);
  clearProof();
  if (!raw) return null;
  const proof=JSON.parse(raw) as {digest?:string;owner?:string;expires?:number};
  const intent=read();
  if (!intent || intent.stage !== 'pending' || !intent.digest || intent.digest !== proof.digest || typeof proof.owner !== 'string' || !proof.owner || typeof proof.expires !== 'number' || proof.expires <= Date.now() || proof.expires > Date.now()+LIFETIME) return null;
  save({...intent,stage:'ready',owner:proof.owner});
  return safeReturnPath(intent.destination);
 } catch { return null; }
}
export async function takeFavoriteIntent(owner:string):Promise<string|null> {
 const intent=read();
 if (intent?.stage === 'ready' && intent.owner !== owner) { localStorage.removeItem(KEY); return null; }
 return intent?.stage === 'ready' && intent.owner === owner ? intent.spotId : null;
}
export function finishFavoriteIntent(owner:string, spotId:string):void {
 const intent=read();
 if (intent?.stage === 'ready' && intent.owner === owner && intent.spotId === spotId) localStorage.removeItem(KEY);
}
export function clearFavoriteIntentForOwner(owner:string):void {
 const intent=read();
 if (intent?.owner === owner) localStorage.removeItem(KEY);
}
