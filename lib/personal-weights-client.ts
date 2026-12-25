import type {ScoreWeights} from './model.ts';
import {FIT_KEYS} from './model.ts';

export type WeightSnapshot = {weights: ScoreWeights; defaults: ScoreWeights; custom: boolean; version: string | null};
export class AccountChanged extends Error {}
export function equalWeights(a: ScoreWeights, b: ScoreWeights) { return FIT_KEYS.every(key => a[key] === b[key]); }
const temporary = (response:Response) => [500,502,503,504].includes(response.status) && !response.headers.has('Retry-After');
export async function readWeights(account: string): Promise<WeightSnapshot> {
 let response:Response;
 try { response=await fetch('/api/me', {cache:'no-store'}); }
 catch { response=await fetch('/api/me', {cache:'no-store'}); return parseWeights(response,account); }
 if (temporary(response)) response=await fetch('/api/me', {cache:'no-store'});
 return parseWeights(response,account);
}
async function parseWeights(response:Response, account:string):Promise<WeightSnapshot> {
 if (response.status === 401 || response.status === 412 || (response.ok && response.headers.get('X-Confirmed-Account') !== account)) throw new AccountChanged();
 if (!response.ok) throw new Error('read');
 const data = await response.json();
 if (!data || typeof data !== 'object') throw new Error('response');
 const valid = (weights: unknown): weights is ScoreWeights => !!weights && typeof weights === 'object' && FIT_KEYS.every(key => Number.isInteger((weights as ScoreWeights)[key]) && (weights as ScoreWeights)[key] >= 0 && (weights as ScoreWeights)[key] <= 100);
 if (!valid(data.preferences?.weights) || !valid(data.defaultWeights) || typeof data.customWeights !== 'boolean' || !(data.preferenceVersion === null || typeof data.preferenceVersion === 'string')) throw new Error('response');
 return {weights:data.preferences.weights, defaults:data.defaultWeights, custom:data.customWeights, version:data.preferenceVersion};
}
export type SaveResult = {kind:'saved'; snapshot:WeightSnapshot} | {kind:'conflict'; snapshot:WeightSnapshot} | {kind:'failed'} | {kind:'account'};
export async function saveWeights(account: string, initial: WeightSnapshot, weights: ScoreWeights | null): Promise<SaveResult> {
 const matches = (snapshot: WeightSnapshot) => weights === null ? !snapshot.custom : snapshot.custom && equalWeights(snapshot.weights, weights);
 let expected=initial.version;
 const unchanged = (snapshot:WeightSnapshot) => snapshot.custom===initial.custom && equalWeights(snapshot.weights,initial.weights);
 try {
  const current = await readWeights(account);
  if (matches(current)) return {kind:'saved', snapshot:current};
  if (current.version !== initial.version && !unchanged(current)) return {kind:'conflict', snapshot:current};
  expected=current.version;
 } catch (error) { return error instanceof AccountChanged ? {kind:'account'} : {kind:'failed'}; }
 const post = async () => fetch('/api/me', {method:'POST',headers:{'Content-Type':'application/json','X-Confirmed-Account':account},body:JSON.stringify({kind:'scoring',command:{weights,expectedPreferenceVersion:expected}})});
 for (let attempt=0; attempt<2; attempt++) {
  let response: Response | null = null;
  try { response = await post(); } catch { /* Reconcile an uncertain write before any retry. */ }
  if (response?.status === 401 || response?.status === 412) return {kind:'account'};
  if (response && !response.ok && response.status !== 409 && response.status < 500) return {kind:'failed'};
  try {
   const snapshot = await readWeights(account);
   if (matches(snapshot)) return {kind:'saved', snapshot};
   if (!unchanged(snapshot)) return {kind:'conflict', snapshot};
   if (snapshot.version !== expected || response?.status === 409) {
    if (attempt === 0 && response?.status === 409 && !response.headers.has('Retry-After')) { expected=snapshot.version; continue; }
    return {kind:'conflict', snapshot};
   }
   if (response?.ok) return {kind:'conflict', snapshot};
   if (response && !response.ok && !temporary(response)) return {kind:'failed'};
  } catch (error) { return error instanceof AccountChanged ? {kind:'account'} : {kind:'failed'}; }
 }
 return {kind:'failed'};
}
