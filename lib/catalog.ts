import type {Spot, ScoreWeights} from './model.ts';
import type {AvailabilityRecords} from './availability.ts';
import {validCatalogMetadata,validDetail,validSummary} from './catalog-validation.ts';

export const CATALOG_VERSION = 1 as const;
export const CATALOG_SHARDS = 32;
export const DETAIL_KEYS = ['sources','researchLog','scoreReasons','description','fishingBackground','accessNotes','retentionNotes','seasonNotes','crowdNotes','unknowns','overallReason','ratingBasis','updateProtocol','accessAudit','privacyReview','waterQuality'] as const;
type DetailKey = typeof DETAIL_KEYS[number];
export type CatalogSpot = Omit<Spot, DetailKey>;
export type CatalogDetail = Pick<Spot, DetailKey> & {id:string};
export type CatalogPart = {version:1; shard:number; entries:CatalogDetail[]};
export type CatalogList = {version:1; spots:CatalogSpot[]; availabilityRecords:AvailabilityRecords; availabilityRevision:number; weights:ScoreWeights; weightsRevision:number; checkedAt:string; detailTags:string[]};
export type CatalogFile = {body:string; tag:string};
export type CatalogFiles = {list:CatalogFile; shards:CatalogFile[]};
export type CatalogInput = {spots:Spot[]; availabilityRecords:AvailabilityRecords; availabilityRevision:number; weights:ScoreWeights; weightsRevision:number; checkedAt:string};

// Return the digest from a single strong or weak HTTP entity tag.
export function parseCatalogETag(value:string|null):string|null {
 if (value === null) return null;
 const match = /^(?:W\/)?"([a-f0-9]{64})"$/.exec(value);
 return match && match[0] === value ? match[1] : null;
}

// FNV-1a over UTF-16 code units is identical in JavaScript runtimes.
export function catalogShard(id:string):number { let hash=2166136261; for(let i=0;i<id.length;i++) hash=Math.imul(hash^id.charCodeAt(i),16777619); return (hash>>>0)%CATALOG_SHARDS; }

export async function reconstructCatalog(list:CatalogList, bodies:string[], hash:(body:string)=>string|Promise<string>, verifiedShards?:Map<string,{shard:number;body:string;entries:CatalogDetail[]}>):Promise<{spots:Spot[]; effectiveSpots:Spot[]}> {
 if(list.version!==CATALOG_VERSION || !Array.isArray(list.spots) || !Array.isArray(list.detailTags) || list.detailTags.length!==CATALOG_SHARDS || bodies.length!==CATALOG_SHARDS) throw new Error('Invalid catalog version or part count');
 if(!validCatalogMetadata(list)) throw new Error('Invalid catalog metadata');
 const base=new Map<string,CatalogSpot>();
 // Early version 1 lists stored these three fields in summaries. Validate them
 // after joining so existing offline snapshots remain usable.
 const legacyKeys=['accessAudit','privacyReview','waterQuality'];
 for(const spot of list.spots){
  if(!validSummary(spot) || base.has(spot.id) || DETAIL_KEYS.some(key=>!legacyKeys.includes(key)&&Object.hasOwn(spot,key))) throw new Error('Invalid or duplicate catalog spot');
  base.set(spot.id,spot);
 }
 const details=new Map<string,CatalogDetail>();
 for(let index=0;index<CATALOG_SHARDS;index++){
  const tag=list.detailTags[index];
  if(!/^[a-f0-9]{64}$/.test(tag)) throw new Error('Catalog part tag mismatch');
  const body=bodies[index];
  const cached=verifiedShards?.get(tag);
  let entries=cached&&cached.shard===index&&cached.body===body?cached.entries:undefined;
  if(!entries){
   if(await hash(body)!==tag) throw new Error('Catalog part tag mismatch');
   const part=JSON.parse(body) as CatalogPart;
   if(part.version!==CATALOG_VERSION || part.shard!==index || !Array.isArray(part.entries)) throw new Error('Invalid catalog part');
   entries=part.entries;
   for(const entry of entries){
    if(!entry || typeof entry.id!=='string' || catalogShard(entry.id)!==index) throw new Error('Invalid or duplicate catalog detail');
    if(Object.keys(entry).some(key=>key!=='id' && !(DETAIL_KEYS as readonly string[]).includes(key))) throw new Error('Unexpected catalog detail field');
    if(!validDetail(entry)) throw new Error('Invalid catalog detail fields');
   }
   if(verifiedShards&&verifiedShards.size>=64)verifiedShards.clear();
   verifiedShards?.set(tag,{shard:index,body,entries});
  }
  for(const entry of entries){
   if(!entry || typeof entry.id!=='string' || !base.has(entry.id) || details.has(entry.id) || catalogShard(entry.id)!==index) throw new Error('Invalid or duplicate catalog detail');
   const summary=base.get(entry.id)!;
   if(legacyKeys.some(key=>Object.hasOwn(summary,key)&&Object.hasOwn(entry,key)) || !validDetail({...summary,...entry})) throw new Error('Invalid catalog detail fields');
   details.set(entry.id,entry);
  }
 }
 if(details.size!==base.size) throw new Error('Missing catalog detail');
 const spots=list.spots.map(spot=>({...spot,...details.get(spot.id)} as Spot));
 const effectiveSpots=spots.map(spot=>Object.hasOwn(list.availabilityRecords,spot.id)?{...spot,availability:list.availabilityRecords[spot.id]}:spot);
 return {spots,effectiveSpots};
}
