import type {Spot} from './model.ts';
import type {Database} from './database.ts';
import {CORPUS_DATE} from './corpus-date.ts';
import {createScoringStore} from './scoring-settings.ts';
import {createAvailabilityStore} from './availability-store.ts';
import {createCatalogFiles,createCatalogShards} from './catalog-files.ts';

export function createCatalogVersions(spots:Spot[],db:()=>Database|undefined,editorId?:string,checkedAt=CORPUS_DATE){
 const shards=createCatalogShards(spots);
 return new Map([['v1',{
  shards,
  async list(){
   const scoring=await createScoringStore(db(),editorId).get();
   const availability=await createAvailabilityStore(db(),editorId).get('catalog');
   return createCatalogFiles({spots,availabilityRecords:availability.records,availabilityRevision:availability.revision,weights:scoring.weights,weightsRevision:scoring.revision,checkedAt},shards).list;
  },
 }]]);
}
