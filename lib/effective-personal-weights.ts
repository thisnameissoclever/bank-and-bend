import {FIT_KEYS, type ScoreWeights} from './model.ts';

export type PersonalWeightSelection = {owner: string; weights: ScoreWeights};
export function verifiedPersonalWeights(owner:string, custom:unknown, weights:unknown):PersonalWeightSelection|null {
 if (custom !== true || !weights || typeof weights !== 'object' || Array.isArray(weights)) return null;
 const values=weights as Record<string,unknown>;
 if (!FIT_KEYS.every(key=>typeof values[key]==='number' && Number.isInteger(values[key]) && (values[key] as number)>=0 && (values[key] as number)<=100)) return null;
 return {owner,weights:Object.fromEntries(FIT_KEYS.map(key=>[key,values[key]])) as ScoreWeights};
}
export function effectiveWeights(defaults:ScoreWeights,owner:string|null|undefined,personal:PersonalWeightSelection|null):ScoreWeights {
 return owner && personal?.owner===owner ? personal.weights : defaults;
}
