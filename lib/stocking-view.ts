import type {StockingEvent,StockingReview} from './stocking.ts';
import {ASSUMED_MARKER,eventEnd,stockingAssumedPlans,stockingDelivery,stockingOfficeRows,stockingPlanCancelled} from './stocking-display.ts';

export type StockingSize='catchable'|'young'|'unknown';
export type StockingOptions={days:number;sizes:StockingSize[];species:string[];sort:string};
export const DEFAULT_STOCKING:StockingOptions={days:0,sizes:['catchable'],species:[],sort:'recent'};
export const STOCKING_DAYS=[0,7,14,30,60,90,180,365];
export const STOCKING_SIZES:StockingSize[]=['catchable','young','unknown'];
export function normalizeStocking(input:unknown):StockingOptions{
 const x=(input&&typeof input==='object'?input:{}) as Partial<StockingOptions>;
 return {days:STOCKING_DAYS.includes(x.days??-1)?x.days!:0,sizes:Array.isArray(x.sizes)?[...new Set(x.sizes.filter(s=>STOCKING_SIZES.includes(s)))]:['catchable'],species:Array.isArray(x.species)?[...new Set(x.species.filter(s=>typeof s==='string'&&s.length<=80))].slice(0,40):[],sort:typeof x.sort==='string'&&['recent','overall','drive','name','rating'].includes(x.sort)?x.sort:'recent'};
}
/** Calendar-day arithmetic avoids daylight-saving shifts in Pacific dates. */
export function stockingDaysAgo(date:string,today:string):number|null{
 const valid=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!valid(date)||!valid(today))return null;
 const days=Math.round((Date.parse(today)-Date.parse(date))/86400000);
 return days>=0?days:null;
}
const speciesCache=new Map<string,string>();
export function stockingSpecies(species:string):string{
 const cached=speciesCache.get(species);
 if(cached!==undefined)return cached;
 const value=species.trim().toLowerCase();
 const result=['rainbow','brown','cutthroat','brook','tiger'].includes(value)?value+' trout':value;
 if(speciesCache.size<512&&species.length<=80)speciesCache.set(species,result);
 return result;
}
/** True when the words beside a weight say it is per fish: "1.5 lb each", "1.5 lb apiece", "1.5 lb per fish", "1.5 lb/fish", "1.5 lb average", "1.5 lb avg", or "average weight 1.5 lb". */
function markedPerFish(before:string,after:string):boolean{
 if(/^\s*total/.test(after))return false;
 return /^\s*(?:each|apiece|per fish|\/\s*fish|(?:average|avg)(?!\.?\s+(?:weight\s+)?(?:of\s+)?\d))\b/.test(after)||/\b(?:average|averaging|avg\.?)(?: weight)?(?: of| about)?:?\s*$/.test(before);
}
/**
 * A stated weight per fish of 1 lb or more, such as "1 lbs", "1.5 lb", "2-pound", or "at least 1 lb".
 * A figure over 20 lb is read as a total, not a fish, and a decimal such as "0.1 lb" is never read as "1 lb".
 */
function statedWeight(text:string):boolean{
 // Text that mentions a total may give the weight of a whole load, so only a figure marked per fish counts there.
 const hasTotal=/\btotal/.test(text);
 for(const match of text.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?)[ -](?:lbs?|pounds?)\b\.?/g)){
  const pounds=Number(match[1]);
  if(pounds>=1&&pounds<=20&&(!hasTotal||markedPerFish(text.slice(0,match.index),text.slice(match.index+match[0].length))))return true;
 }
 return false;
}
const sizeCache=new WeakMap<StockingEvent,{lifeStage:unknown;size:unknown;fishPerPound:unknown;value:StockingSize}>();
// The size class comes from words in lifeStage and size. An event with none of them is 'unknown', which the default Catchable filter hides. See docs/DATA-MODEL.md#stocking.
export function stockingSize(event:StockingEvent):StockingSize{
 const cached=sizeCache.get(event);
 if(cached&&cached.lifeStage===event.lifeStage&&cached.size===event.size&&cached.fishPerPound===event.fishPerPound)return cached.value;
 const text=`${event.lifeStage??''} ${event.size??''}`.toLowerCase();
 let value:StockingSize='unknown';
 if(/fry|fingerling|smolt|juvenile|put,? grow,? (and|&) take/.test(text))value='young';
 // A fish at 3 per pound or fewer (a third of a pound or more) is catchable, even when the record calls it a yearling.
 else if(event.fishPerPound&&event.fishPerPound<=3)value='catchable';
 else if(/legal|catchable|jumbo|brood|adult|trophy|\bone-pound\b/.test(text)||statedWeight(text))value='catchable';
 else if(/yearling/.test(text))value='young';
 sizeCache.set(event,{lifeStage:event.lifeStage,size:event.size,fishPerPound:event.fishPerPound,value});
 return value;
}
function matchesEvent(event:StockingEvent,options:StockingOptions):boolean{
 return (!options.sizes.length||options.sizes.includes(stockingSize(event)))&&(!options.species.length||options.species.includes(stockingSpecies(event.species)));
}
/** Days since a confirmed window's last day. A window that has started and not ended counts as today, as in the panel. */
function confirmedAge(event:StockingEvent,today:string):number|null{
 if(stockingDaysAgo(event.date,today)===null||eventEnd(event)<event.date)return null;
 return stockingDaysAgo(eventEnd(event),today)??0;
}


const activeStockedCache=new WeakMap<StockingReview,{status:unknown;events:unknown;len:number;entries:Map<string,boolean>}>();
/** A historical delivery alone never qualifies a discontinued stocking program. */
export function activelyStocked(review:StockingReview|undefined,today:string):boolean{
 if(!review||review.status==='discontinued')return false;
 let cache=activeStockedCache.get(review);
 if(!cache||cache.status!==review.status||cache.events!==review.events||cache.len!==review.events.length){
  cache={status:review.status,events:review.events,len:review.events.length,entries:new Map()};
  activeStockedCache.set(review,cache);
 }
 const cached=cache.entries.get(today);
 if(cached!==undefined)return cached;
 const result=stockingAssumedPlans(review,today).some(plan=>{const days=stockingDaysAgo(eventEnd(plan),today);return days!==null&&days<=365;})
  ||review.events.some(event=>{
   if(event.quantity===0)return false;
   if(event.status==='confirmed'){const days=confirmedAge(event,today);return days!==null&&days<=365;}
   return !stockingPlanCancelled(event.notes)&&eventEnd(event)>=today&&event.date<=`${Number(today.slice(0,4))+1}${today.slice(4)}`;
  });
 if(cache.entries.size>=4)cache.entries.clear();
 cache.entries.set(today,result);
 return result;
}
type StockingSummaryResult={
 delivery:ReturnType<typeof stockingDelivery>|null;
 latest:StockingEvent[];
 assumed:boolean;
 plans:StockingEvent[];
 previous:StockingEvent|null;
 previousRows:ReturnType<typeof stockingOfficeRows>|null;
 nextRows:ReturnType<typeof stockingOfficeRows>|null;
 qualifies:boolean;
};
const summaryCache=new WeakMap<StockingReview,{status:unknown;events:unknown;len:number;entries:Map<string,StockingSummaryResult>}>();
export function stockingSummary(review:StockingReview|undefined,options:StockingOptions,today:string,state?:string):StockingSummaryResult{
 const key=`${today}\0${options.days}\0${options.sizes.join(',')}\0${options.species.join('\x01')}\0${state??''}`;
 if(review){
  let cache=summaryCache.get(review);
  if(!cache||cache.status!==review.status||cache.events!==review.events||cache.len!==review.events.length){
   cache={status:review.status,events:review.events,len:review.events.length,entries:new Map()};
   summaryCache.set(review,cache);
  }
  const hit=cache.entries.get(key);
  if(hit)return hit;
  const result=computeStockingSummary(review,options,today,state);
  if(cache.entries.size>=8)cache.entries.clear();
  cache.entries.set(key,result);
  return result;
 }
 return computeStockingSummary(review,options,today,state);
}
function computeStockingSummary(review:StockingReview|undefined,options:StockingOptions,today:string,state?:string):StockingSummaryResult{
 const events=(review?.events??[]).filter(e=>e.quantity!==0&&matchesEvent(e,options));
 // Passed plans are judged against every record, so a size or species filter never turns a covered plan into a delivery.
 const assumedPlans=new Set(review?stockingAssumedPlans(review,today):[]);
 // As in the panel, a passed plan ranks by its first day, so a recorded delivery on or after that day comes ahead of it.
 const rank=(event:StockingEvent)=>event.status==='scheduled'?event.date:eventEnd(event);
 const ranked=events.filter(event=>event.status==='confirmed'||assumedPlans.has(event))
  .flatMap(event=>{
   const age=event.status==='confirmed'?confirmedAge(event,today):stockingDaysAgo(eventEnd(event),today);
   return age===null?[]:[{event,age}];
  })
  .sort((a,b)=>rank(b.event).localeCompare(rank(a.event))||Number(a.event.status==='scheduled')-Number(b.event.status==='scheduled')
   ||a.age-b.age||b.event.date.localeCompare(a.event.date));
 // With a day filter, only a delivery inside it leads, so the card never shows one older than the filter.
 const start=options.days?ranked.findIndex(({age})=>age<=options.days):0;
 const deliveries=start<0?[]:ranked.slice(start);
 // A month-only delivery and an exact delivery on its first possible day are distinct records.
 const first=deliveries[0]?.event;
 const assumed=first?.status==='scheduled';
 const inWindow=(e:StockingEvent,reference:StockingEvent)=>e.status===reference.status&&e.date===reference.date&&e.datePrecision===reference.datePrecision
  &&eventEnd(e)===eventEnd(reference);
 const sameWindow=(e:StockingEvent)=>!!first&&inWindow(e,first);
 const latest=deliveries.filter(({event,age})=>sameWindow(event)&&(!options.days||age<=options.days)).map(({event})=>event);
 const plans=events.filter(e=>e.status==='scheduled'&&!stockingPlanCancelled(e.notes)&&eventEnd(e)>=today).sort((a,b)=>a.date.localeCompare(b.date));
 // The latest delivery's dates, age and rows, built as the panel builds its headline.
 const windowEvents=(reference:StockingEvent)=> (review?.events??[]).filter(e=>e.quantity!==0&&inWindow(e,reference)&&
  (e.status==='confirmed'||assumedPlans.has(e)||eventEnd(e)>=today&&!stockingPlanCancelled(e.notes)));
 const delivery=first?stockingDelivery(latest,today,assumed,state,windowEvents(first)):null;
 const previous=deliveries.find(({event})=>!sameWindow(event))?.event??null;
 const previousRows=previous?stockingOfficeRows(deliveries.map(({event})=>event).filter(e=>inWindow(e,previous)),windowEvents(previous),state):null;
 const nextRows=plans[0]?stockingOfficeRows(plans.filter(e=>inWindow(e,plans[0])),windowEvents(plans[0]),state):null;
 const hasDelivery=ranked.some(({age})=>age<=(options.days||365));
 const qualifies=activelyStocked(review,today)&&(hasDelivery||(options.days===0&&plans.length>0));
 return {delivery,latest,assumed,plans,previous,previousRows,nextRows,qualifies};
}
export function stockingRecency({delivery}:ReturnType<typeof stockingSummary>):string{
 return delivery?.ageText??'No confirmed date';
}
/** An age short enough for a map flag: "11d", "8mo", "2y", "10-14d". */
const shortAge=(age:string)=>age.replace(/^this month$/,'this mo').replace(/^this month to (?:last month|(\d+) months ago)$/,(_,n)=>`0-${n??1}mo`)
 .replace(/^this month to (\d+) years ago$/,'0mo-$1y')
 .replace(/^last month\b/,'1mo').replace(/^Today to /,'0 to ').replace(/ ago$/,'').replace(/ days?\b/g,'d').replace(/ months?\b/g,'mo').replace(/ years?\b/g,'y').replace(/ to /g,'-');
/** What a map marker shows: the flag, the words that end its title, and whether the delivery is an assumed one. */
export function stockingMarker(review:StockingReview|undefined,options:StockingOptions,today:string){
 const s=stockingSummary(review,options,today);
 return {flag:s.delivery?shortAge(s.delivery.ageText):'Planned',label:stockingRecency(s)+(s.assumed?' \u00b7 '+ASSUMED_MARKER:''),assumed:s.assumed};
}
export function stockingFlag(review:StockingReview|undefined,options:StockingOptions,today:string):string{
 return stockingMarker(review,options,today).flag;
}
export function stockingFilterCount(options:StockingOptions):number{return Number(options.days>0)+Number(options.sizes.length>0)+Number(options.species.length>0);}
export function recentStockingFirst<T extends {name:string;stocking?:StockingReview}>(spots:T[],options:StockingOptions,today:string):T[]{
 return spots.map(spot=>{
  const [delivery]=stockingSummary(spot.stocking,options,today).latest;
  const lastPossibleDate=delivery?eventEnd(delivery):'';
  return {spot,lastPossibleDate};
 }).sort((a,b)=>b.lastPossibleDate.localeCompare(a.lastPossibleDate)||a.spot.name.localeCompare(b.spot.name)).map(({spot})=>spot);
}
