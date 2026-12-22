import {stockingWindowLabel,type StockingEvent,type StockingReview} from './stocking.ts';
import {eventEnd,stockingAssumedPlans,stockingDateText,stockingMonthWindow} from './stocking-display.ts';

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
export function stockingSpecies(species:string):string{
 const value=species.trim().toLowerCase();
 return ['rainbow','brown','cutthroat','brook','tiger'].includes(value)?value+' trout':value;
}
/**
 * A stated weight per fish of 1 lb or more, such as "1 lbs", "1.5 lb", "2-pound", or "at least 1 lb".
 * A figure over 20 lb is read as a total, not a fish, and a decimal such as "0.1 lb" is never read as "1 lb".
 */
function statedWeight(text:string):boolean{
 for(const match of text.matchAll(/(?<![\d.,])(\d+(?:\.\d+)?)[ -](?:lbs?|pounds?)\b/g)){
  const pounds=Number(match[1]);
  if(pounds>=1&&pounds<=20)return true;
 }
 return false;
}
// The size class comes from words in lifeStage and size. An event with none of them is 'unknown', which the default Catchable filter hides. See docs/DATA-MODEL.md#stocking.
export function stockingSize(event:StockingEvent):StockingSize{
 const text=`${event.lifeStage??''} ${event.size??''}`.toLowerCase();
 if(/fry|fingerling|smolt|juvenile|put,? grow,? (and|&) take/.test(text))return 'young';
 // A fish at 3 per pound or fewer (a third of a pound or more) is catchable, even when the record calls it a yearling.
 if(event.fishPerPound&&event.fishPerPound<=3)return 'catchable';
 if(/legal|catchable|jumbo|brood|adult|trophy|\bone-pound\b/.test(text)||statedWeight(text))return 'catchable';
 if(/yearling/.test(text))return 'young';
 return 'unknown';
}
function matchesEvent(event:StockingEvent,options:StockingOptions):boolean{
 return (!options.sizes.length||options.sizes.includes(stockingSize(event)))&&(!options.species.length||options.species.includes(stockingSpecies(event.species)));
}
function confirmedAge(event:StockingEvent,today:string):number|null{
 const startAge=stockingDaysAgo(event.date,today);
 if(startAge===null||!event.through||event.through===event.date)return startAge;
 if(event.through<event.date)return null;
 return stockingDaysAgo(event.through,today);
}

/** The date a delivery counts from. A passed plan counts from the last day of its window. */
export const stockingDeliveryDate=(event:StockingEvent)=>event.status==='scheduled'?eventEnd(event):event.date;
/** The window text for a delivery, or null when its day is shown instead. A passed month plan reads as its months. */
export function stockingDeliveryWindow(event:StockingEvent,compact=false):string|null{
 if(event.status!=='scheduled'||!stockingMonthWindow(event))return stockingWindowLabel(event,compact);
 const end=eventEnd(event);
 if(!compact)return stockingDateText(event,end,true);
 const month=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'});
 return month(event.date)===month(end)?month(end):month(event.date)+'-'+month(end);
}

/** A historical delivery alone never qualifies a discontinued stocking program. */
export function activelyStocked(review:StockingReview|undefined,today:string):boolean{
 if(!review||review.status==='discontinued')return false;
 if(stockingAssumedPlans(review.events,today).some(plan=>{const days=stockingDaysAgo(eventEnd(plan),today);return days!==null&&days<=365;}))return true;
 return review.events.some(event=>{
  if(event.quantity===0)return false;
  if(event.status==='confirmed'){const days=confirmedAge(event,today);return days!==null&&days<=365;}
  return (event.through??event.date)>=today&&event.date<=`${Number(today.slice(0,4))+1}${today.slice(4)}`;
 });
}
export function stockingSummary(review:StockingReview|undefined,options:StockingOptions,today:string){
 const events=(review?.events??[]).filter(e=>e.quantity!==0&&matchesEvent(e,options));
 // Passed plans are judged against every record, so a size or species filter never turns a covered plan into a delivery.
 const assumedPlans=new Set(stockingAssumedPlans(review?.events??[],today));
 // As in the panel, a passed plan ranks by its first day, so a recorded delivery on or after that day comes ahead of it.
 const rank=(event:StockingEvent)=>event.status==='scheduled'?event.date:eventEnd(event);
 const deliveries=events.filter(event=>event.status==='confirmed'||assumedPlans.has(event))
  .flatMap(event=>{
   const age=event.status==='confirmed'?confirmedAge(event,today):stockingDaysAgo(eventEnd(event),today);
   return age===null?[]:[{event,age}];
  })
  .sort((a,b)=>rank(b.event).localeCompare(rank(a.event))||Number(a.event.status==='scheduled')-Number(b.event.status==='scheduled')
   ||a.age-b.age||b.event.date.localeCompare(a.event.date));
 // A month-only delivery and an exact delivery on its first possible day are distinct records.
 const first=deliveries[0]?.event;
 const date=first?stockingDeliveryDate(first):null;
 const assumed=first?.status==='scheduled';
 const sameWindow=(e:StockingEvent)=>e.status===first?.status&&e.date===first.date&&e.datePrecision===first.datePrecision
  &&(e.through??e.date)===(first.through??first.date);
 const latest=deliveries.filter(({event})=>sameWindow(event)).map(({event})=>event);
 const plans=events.filter(e=>e.status==='scheduled'&&(e.through??e.date)>=today).sort((a,b)=>a.date.localeCompare(b.date));
 const imprecise=!!first&&(assumed?stockingMonthWindow(first):first.datePrecision==='month'||(!!first.through&&first.through!==first.date));
 const days=imprecise?null:deliveries[0]?.age??null;
 const hasDelivery=deliveries.some(({age})=>age<=(options.days||365));
 const qualifies=activelyStocked(review,today)&&(hasDelivery||(options.days===0&&plans.length>0));
 return {date,days,latest,assumed,plans,previous:deliveries.find(({event})=>!sameWindow(event))?.event??null,qualifies};
}
export function stockingRecency({days,latest}:ReturnType<typeof stockingSummary>):string{
 const window=latest[0]&&stockingDeliveryWindow(latest[0]);
 return window||(days===null?'No confirmed date':days===0?'Today':days===1?'1 day ago':`${days} days ago`);
}
export function stockingFlag(review:StockingReview|undefined,options:StockingOptions,today:string):string{
 const s=stockingSummary(review,options,today);
 const window=s.latest[0]&&stockingDeliveryWindow(s.latest[0],true);
 return window||(s.days===null?'Planned':s.days===0?'Today':`${s.days}d`);
}
export function stockingFilterCount(options:StockingOptions):number{return Number(options.days>0)+Number(options.sizes.length>0)+Number(options.species.length>0);}
export function recentStockingFirst<T extends {name:string;stocking?:StockingReview}>(spots:T[],options:StockingOptions,today:string):T[]{
 return spots.map(spot=>{
  const [delivery]=stockingSummary(spot.stocking,options,today).latest;
  const lastPossibleDate=!delivery?'':delivery.status==='scheduled'?eventEnd(delivery):delivery.through||delivery.date;
  return {spot,lastPossibleDate};
 }).sort((a,b)=>b.lastPossibleDate.localeCompare(a.lastPossibleDate)||a.spot.name.localeCompare(b.spot.name)).map(({spot})=>spot);
}
