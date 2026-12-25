import type {Database} from './database.ts';
import {z} from 'zod';
import {FIT_KEYS,isLegacyDefaultWeights,normalizeSavedWeights,normalizeWeights,WEIGHTS_REVISION} from './model.ts';
import type {ScoreWeights} from './model.ts';
import {weightsSchema} from './preferences.ts';
import {guardedPreferenceWriteSql} from './preference-storage.ts';

const savedWeightsSchema=z.object(Object.fromEntries(
 [...FIT_KEYS,'travelFit','fishProspects','quietness','speciesFit'].map(key=>[key,z.number().int().min(0).max(100).optional()])
)).strict();

export function resolvePersonalScoring(saved:unknown,defaults:ScoreWeights):{weights:ScoreWeights;custom:boolean}{
 const preference=saved && typeof saved==='object' && !Array.isArray(saved) ? saved as Record<string,unknown> : null;
 const savedWeights=savedWeightsSchema.safeParse(preference?.weights);
 if(savedWeights.success && isLegacyDefaultWeights(savedWeights.data,preference?.weightsRevision))return {weights:{...defaults},custom:false};
 const full=weightsSchema.safeParse(preference?.weights);
 if(full.success)return {weights:normalizeSavedWeights(full.data,preference?.weightsRevision),custom:true};
 const partial=savedWeights;
 if(partial.success && FIT_KEYS.some(key=>partial.data[key]!==undefined) && FIT_KEYS.some(key=>partial.data[key]===undefined)){
  const weights={...defaults};
  for(const key of FIT_KEYS){
   const value=partial.data[key];
   if(value!==undefined)weights[key]=value;
  }
  return {weights,custom:true};
 }
 return {weights:{...defaults},custom:false};
}

const commandSchema=z.object({weights:weightsSchema.nullable(),expectedPreferenceVersion:z.string().min(1).max(128).nullable()}).strict();
export async function savePersonalScoring(db:Database,user:string,input:unknown):Promise<{ok:true}|{conflict:true}>{
 const command=commandSchema.parse(input);
 const patch=command.weights===null?{}:{weights:normalizeWeights(command.weights),weightsRevision:WEIGHTS_REVISION};
 const statement=db.prepare(guardedPreferenceWriteSql(command.expectedPreferenceVersion,command.weights===null));
 const result=await (command.expectedPreferenceVersion===null
  ? statement.bind(user,JSON.stringify(patch))
  : statement.bind(user,JSON.stringify(patch),command.expectedPreferenceVersion)).run();
 return result.meta.changes?{ok:true}:{conflict:true};
}
