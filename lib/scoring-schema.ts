import {z} from 'zod';
import {SCORE_LABELS,normalizeWeights} from './model.ts';
import type {ScoreWeights} from './model.ts';

export type ScoringSettings={weights:ScoreWeights;revision:number;updatedAt:string|null};
export const scoringWeightsSchema=z.object(Object.fromEntries([...Object.keys(SCORE_LABELS).map(k=>[k,z.number().int().min(0).max(100)]),...['fishProspects','quietness','speciesFit'].map(k=>[k,z.number().int().min(0).max(100).optional()])])).strict().refine(w=>Object.keys(SCORE_LABELS).some(k=>(w[k]??0)>0),'Set at least one importance above zero.').transform(normalizeWeights);
export const scoringWriteSchema=z.object({weights:scoringWeightsSchema,expectedRevision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER-1)}).strict();
