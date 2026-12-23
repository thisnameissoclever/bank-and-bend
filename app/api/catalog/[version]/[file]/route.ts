import {spots} from '../../../../../lib/corpus';
import {CORPUS_DATE} from '@bank-and-bend/core/corpus-date';
import {env} from '../../../../../lib/runtime';
import {createScoringStore} from '../../../../../lib/scoring-settings';
import {createAvailabilityStore} from '../../../../../lib/availability-store';
import {createCatalogFiles,createCatalogShards} from '../../../../../lib/catalog-files';
import {catalogResponse} from '../../../../../lib/catalog-http';

export const dynamic='force-dynamic';
const shards=createCatalogShards(spots);
const versions=new Map([['v1',{
 shards,
 async list(){
  const scoring=await createScoringStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
  const availability=await createAvailabilityStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
  return createCatalogFiles({spots,availabilityRecords:availability.records,availabilityRevision:availability.revision,weights:scoring.weights,weightsRevision:scoring.revision,checkedAt:CORPUS_DATE},shards).list;
 },
}]]);
export async function GET(request:Request,{params}:{params:Promise<{version:string;file:string}>}){
 const {version,file}=await params;
 return catalogResponse(request,version,file,versions);
}
