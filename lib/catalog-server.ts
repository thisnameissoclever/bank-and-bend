import type {Spot} from './model.ts';
import type {Database} from './database.ts';
import {CORPUS_DATE} from './corpus-date.ts';
import {createScoringStore} from './scoring-settings.ts';
import {createAvailabilityStore} from './availability-store.ts';
import {createCatalogFiles,createCatalogShards} from './catalog-files.ts';

export function createCatalogVersions(spots:Spot[],db:()=>Database|undefined,editorId?:string,checkedAt=CORPUS_DATE){
 const shards=createCatalogShards(spots);
 let cachedKey='';
 let cachedList:ReturnType<typeof createCatalogFiles>['list']|null=null;
 return new Map([['v1',{
  shards,
  async list(){
   const scoring=await createScoringStore(db(),editorId).get();
   const availability=await createAvailabilityStore(db(),editorId).get('catalog');
   const key=`${availability.revision}:${scoring.revision}`;
   if(cachedList&&cachedKey===key)return cachedList;
   const next=createCatalogFiles({spots,availabilityRecords:availability.records,availabilityRevision:availability.revision,weights:scoring.weights,weightsRevision:scoring.revision,checkedAt},shards).list;
   cachedKey=key;
   cachedList=next;
   return next;
  },
 }]]);
}
