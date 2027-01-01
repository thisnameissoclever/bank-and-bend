import {createHash} from 'node:crypto';
import {CATALOG_SHARDS,CATALOG_VERSION,DETAIL_KEYS,catalogShard} from './catalog.ts';
import type {CatalogDetail,CatalogFile,CatalogFiles,CatalogInput,CatalogList,CatalogPart,CatalogSpot} from './catalog.ts';
import type {Spot} from './model.ts';
import {publicVisitorAvailability,publicVisitorSpot} from './public-research.ts';

export function sha256(body:string):string{return createHash('sha256').update(body,'utf8').digest('hex');}
function file(value:unknown):CatalogFile{const body=JSON.stringify(value);return {body,tag:sha256(body)};}
function split(spot:Spot):{compact:CatalogSpot; detail:CatalogDetail}{
 const compact={...publicVisitorSpot(spot)} as unknown as Record<string,unknown>;
 const detail:Record<string,unknown>={id:spot.id};
 for(const key of DETAIL_KEYS){if(Object.hasOwn(compact,key)){detail[key]=compact[key];delete compact[key];}}
 return {compact:compact as CatalogSpot,detail:detail as CatalogDetail};
}
export function createCatalogShards(spots:Spot[]):CatalogFile[]{
 const parts:CatalogPart[]=Array.from({length:CATALOG_SHARDS},(_,shard)=>({version:CATALOG_VERSION,shard,entries:[]}));
 const ids=new Set<string>();
 for(const spot of spots){if(ids.has(spot.id))throw new Error('Duplicate catalog spot');ids.add(spot.id);parts[catalogShard(spot.id)].entries.push(split(spot).detail);}
 return parts.map(file);
}
export function createCatalogFiles(input:CatalogInput,shards:CatalogFile[]=createCatalogShards(input.spots)):CatalogFiles{
 if(shards.length!==CATALOG_SHARDS)throw new Error('Invalid catalog shard count');
 const ids=new Set(input.spots.map(spot=>spot.id));
 const availabilityRecords=Object.fromEntries(Object.entries(input.availabilityRecords).filter(([id])=>ids.has(id)).map(([id,record])=>[id,publicVisitorAvailability(record)]));
 const list:CatalogList={version:CATALOG_VERSION,spots:input.spots.map(spot=>split(spot).compact),availabilityRecords,availabilityRevision:input.availabilityRevision,weights:input.weights,weightsRevision:input.weightsRevision,checkedAt:input.checkedAt,detailTags:shards.map(shard=>shard.tag)};
 return {list:file(list),shards};
}
