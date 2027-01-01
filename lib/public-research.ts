import type {Availability,RecurringClosure,ScheduledClosure,Spot} from './model.ts';

function stripInternalNoteFromRecurring(period:RecurringClosure):RecurringClosure{
 const {internalNote:_internalNote,...rest}=period;
 void _internalNote;
 return rest;
}
function stripInternalNoteFromScheduled(period:ScheduledClosure):ScheduledClosure{
 const {internalNote:_internalNote,...rest}=period;
 void _internalNote;
 return rest;
}
/** Removes internalNote from an availability record before sending it to unauthenticated visitors or offline catalogs. */
export function publicVisitorAvailability<T extends Availability>(availability:T):T{
 const {internalNote:_internalNote,...rest}=availability;
 void _internalNote;
 return {
  ...rest,
  ...(rest.closureSchedules?{closureSchedules:rest.closureSchedules.map(stripInternalNoteFromRecurring)}:{}),
 } as T;
}
/** Removes internalNote from every availability and closure field on a spot for public visitor responses and catalogs. */
export function publicVisitorSpot(spot:Spot):Spot{
 return {
  ...spot,
  ...(spot.availability?{availability:publicVisitorAvailability(spot.availability)}:{}),
  ...(spot.scheduledClosures?{scheduledClosures:spot.scheduledClosures.map(stripInternalNoteFromScheduled)}:{}),
  ...(spot.recurringClosures?{recurringClosures:spot.recurringClosures.map(stripInternalNoteFromRecurring)}:{}),
 };
}

// Historical research stays on the server. Public responses omit the original
// owner's travel origin and visit history, while retaining anonymous evidence.
type RedactionPatterns={possessive?:RegExp;name?:RegExp;origin?:RegExp};
const patternCache=new Map<string,RedactionPatterns>();
function patternsFor(privateName:string,privateOrigin:string):RedactionPatterns{
 const cacheKey=privateName+'\0'+privateOrigin;
 let entry=patternCache.get(cacheKey);
 if(entry)return entry;
 const escape=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 entry={};
 if(privateName){
  const names=[privateName,privateName.split(' ')[0]].map(escape).join('|');
  entry.possessive=new RegExp(`\\b(?:${names})[’']s\\b`,'g');
  entry.name=new RegExp(`\\b(?:${names})\\b`,'g');
 }
 if(privateOrigin)entry.origin=new RegExp(`\\b${escape(privateOrigin)}\\b`,'gi');
 if(patternCache.size>16)patternCache.clear();
 patternCache.set(cacheKey,entry);
 return entry;
}
export function publicText(text:string,privateName=process.env.RESEARCH_PRIVATE_NAME??'',privateOrigin=process.env.RESEARCH_PRIVATE_ORIGIN??''):string{
 if(!privateName&&!privateOrigin)return text;
 if(/^https?:\/\//.test(text)){
  if(privateOrigin&&text.includes('/maps/dir/')&&text.toLowerCase().includes(privateOrigin.toLowerCase()))return 'https://www.google.com/maps';
  return text;
 }
 const patterns=patternsFor(privateName,privateOrigin);
 let prose=text;
 if(patterns.possessive&&patterns.name)prose=prose.replace(patterns.possessive,"an angler's").replace(patterns.name,'an angler');
 if(patterns.origin)prose=prose.replace(patterns.origin,'the former travel origin');
 return prose;
}
function scrubResearch<T>(input:T,key:string,privateName:string,privateOrigin:string):T{
 if(typeof input==='string'){
  if(!privateName&&!privateOrigin)return input;
  if(key==='id'||key==='spotId'||key==='sourceIds')return input;
  return publicText(input,privateName,privateOrigin) as T;
 }
 if(Array.isArray(input)){
  let changed=false;
  const next:unknown[]=new Array(input.length);
  let length=0;
  for(let i=0;i<input.length;i++){
   const original=input[i];
   const value=scrubResearch(original,key,privateName,privateOrigin);
   if(value!==original)changed=true;
   if(value===''){changed=true;continue;}
   next[length++]=value;
  }
  if(!changed)return input;
  next.length=length;
  return next as T;
 }
 if(input&&typeof input==='object'){
  if(!privateName&&!privateOrigin){
   const obj=input as Record<string,unknown>;
   let changed=false;
   const out:Record<string,unknown>={};
   for(const k in obj){
    if(!Object.hasOwn(obj,k))continue;
    const original=obj[k];
    const value=scrubResearch(original,k,privateName,privateOrigin);
    if(value!==original)changed=true;
    out[k]=value;
   }
   return changed?out as T:input;
  }
  return Object.fromEntries(Object.entries(input).map(([k,v])=>[k,scrubResearch(v,k,privateName,privateOrigin)])) as T;
 }
 return input;
}
export function publicResearch<T>(input:T,key=''):T{
 return scrubResearch(input,key,process.env.RESEARCH_PRIVATE_NAME??'',process.env.RESEARCH_PRIVATE_ORIGIN??'');
}
export function publicSpot(raw:Spot):Spot{
 const {driveTimeBasis:_driveTimeBasis,...spot}=publicResearch(raw) as Spot&{driveTimeBasis?:string};
 void _driveTimeBasis;
 return {...spot,driveMinutes:null,history:{visited:false,notes:''},
  researchLog:spot.researchLog.filter(line=>!/(?:drive|travel).*(?:estimate|range|minute)|(?:estimate|range).*drive|timeline|location history/i.test(line)),
  sources:spot.sources.map(source=>source.kind==='user'?{...source,title:'Angler field observation',url:''}:source),
 };
}
