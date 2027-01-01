import type {StockingEvent,StockingReview} from './stocking.ts';
import type {Source,Spot} from './model.ts';
import {stockingSize,stockingDaysAgo,stockingSpecies,type StockingSize} from './stocking-view.ts';

/**
 * One fish line: the count and species on the left, size words and notes on the right.
 * office labels the agency office list the row came from when several offices list the same window, as "Listed by ODFW Clackamas".
 * Each office's list shows under its own label, and lists from different offices are never summed. Rows of one office are adjacent.
 */
export type StockingDisplayRow={label:string;detail:string;count:number|null;sizeClass:StockingSize;office:string|null};
type WindowBase={dateText:string;start:string;end:string;rows:StockingDisplayRow[]};
/**
 * A delivery. An assumed one is a past plan with no contrary evidence, marked "scheduled". Its age counts from the window's last day,
 * but it ranks against recorded deliveries from its first day, so a recorded delivery on or after that day comes ahead of it.
 */
export type StockingDisplayDelivery=WindowBase&{ageText:string;assumed:boolean};
export type StockingDisplayPlan=WindowBase&{inProgress:boolean};
export type StockingDisplay={
 /** Status line for statuses that are not a delivery record. */
 heading:string|null;
 /** False for private-managed and unavailable spots: only the heading shows. */
 cards:boolean;
 /** null drops the box: a no-record heading already says no catchable delivery was found. */
 lastCatchable:StockingDisplayDelivery|'none-confirmed'|null;
 /**
  * Young fish, shown on its own line below the catchable box: "Young fish: 203,950 kokanee fry on May 18 and 20,250 on Oct 14, 2026".
  * It lists every young delivery from the headline delivery on, or the newest young delivery when no catchable delivery exists.
  * It shows only when that newest young delivery ended within YOUNG_LINE_YEARS before today; otherwise those deliveries stay in Other deliveries.
  */
 youngLine:string|null;
 /** null drops the card (discontinued, private-managed, unavailable). 'none-announced' when a plan source for this water exists, 'no-schedule' when none does. */
 planned:StockingDisplayPlan|'none-announced'|'no-schedule'|null;
 /** Every delivery outside the headline box and the Young fish line. An entry can be newer than the headline: an unknown size, or a passed plan ranked by its first day. */
 otherDeliveries:StockingDisplayDelivery[];
 /** “Past deliveries” when no delivery is shown above the list, so there is nothing for them to be other than. */
 otherLabel:string;
 laterPlans:StockingDisplayPlan[];
};
/** planSource: whether any access on this water cites a plan source or stores a plan. Without it, only this review's stored plans count. */
export type StockingDisplayContext={state?:string;planSource?:boolean};
export const NONE_CONFIRMED_TEXT='None confirmed';
export const NONE_ANNOUNCED_TEXT='None announced';
export const NO_SCHEDULE_TEXT='No schedule published';
export const YOUNG_FISH_LABEL='Young fish';
export const LAST_CATCHABLE_LABEL='Last catchable fish stocked';
export const ASSUMED_MARKER='scheduled';
export const PRIVATE_HEADING='Privately stocked \u00b7 no public dates';
export const OTHER_DELIVERIES_LABEL='Other deliveries';
export const PAST_DELIVERIES_LABEL='Past deliveries';
/** The Young fish line shows only when its newest delivery ended within this many years before today. */
export const YOUNG_LINE_YEARS=3;

const AGENCY:Record<string,string>={WA:'WDFW',OR:'ODFW'};
const withAgency=(text:string,state?:string)=>state&&AGENCY[state]?`${text} \u00b7 ${AGENCY[state]}`:text;

const utc=(date:string)=>new Date(date+'T12:00:00Z');
const format=(date:string,options:Intl.DateTimeFormatOptions)=>utc(date).toLocaleDateString('en-US',{...options,timeZone:'UTC'});
const monthEnd=(date:string)=>{const next=utc(date.slice(0,7)+'-01');next.setUTCMonth(next.getUTCMonth()+1);next.setUTCDate(0);return next.toISOString().slice(0,10);};
const eventEndCache=new WeakMap<StockingEvent,{date:string;through:string|undefined;precision:string|undefined;value:string}>();
/** The last day an event covers: its through date, the month's last day for a month-precision event, or its date. */
export const eventEnd=(event:StockingEvent)=>{
 const cached=eventEndCache.get(event);
 if(cached&&cached.date===event.date&&cached.through===event.through&&cached.precision===event.datePrecision)return cached.value;
 const value=event.through??(event.datePrecision==='month'?monthEnd(event.date):event.date);
 eventEndCache.set(event,{date:event.date,through:event.through,precision:event.datePrecision,value});
 return value;
};
const capitalize=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1);
const thousands=(text:string)=>text.replace(/\b\d{4,}\b/g,digits=>Number(digits).toLocaleString('en-US'));
const listJoin=(items:string[])=>items.length<3?items.join(' and '):items.slice(0,-1).join(', ')+', and '+items[items.length-1];

/** A month-precision event, or a plan window from the 1st to a month's last day, reads as months. */
export function stockingMonthWindow(event:StockingEvent):boolean{
 if(event.datePrecision==='month')return true;
 return event.status==='scheduled'&&!!event.through&&event.date.slice(8)==='01'&&monthEnd(event.through)===event.through;
}

/** The date at the stored precision: a month, a range, or a day. The year appears when asked or outside today's year. */
export function stockingDateText(event:StockingEvent,today:string,withYear=false):string{
 const last=eventEnd(event), year=withYear||last.slice(0,4)!==today.slice(0,4);
 if(stockingMonthWindow(event)){
  const first=format(event.date,{month:'long'}), final=format(last,{month:'long'});
  const sameYear=event.date.slice(0,4)===last.slice(0,4);
  if(!sameYear)return format(event.date,{month:'long',year:'numeric'})+' to '+format(last,{month:'long',year:'numeric'});
  return (first===final?first:first+' to '+final)+(year?' '+last.slice(0,4):'');
 }
 const day=(date:string,y:boolean)=>format(date,{month:'short',day:'numeric',...(y?{year:'numeric' as const}:{})});
 if(last===event.date)return day(event.date,year);
 const sameMonth=event.date.slice(0,7)===last.slice(0,7), sameYear=event.date.slice(0,4)===last.slice(0,4);
 const tail=sameMonth?format(last,{day:'numeric'})+(year?', '+last.slice(0,4):''):day(last,year);
 return day(event.date,year&&!sameYear)+' to '+tail;
}

type Age={n:number;unit:'day'|'month'|'year'};
function age(date:string,today:string):Age|null{
 const days=stockingDaysAgo(date,today);
 if(days===null)return null;
 if(days<45)return {n:days,unit:'day'};
 const [y,m,d]=date.split('-').map(Number), [ty,tm,td]=today.split('-').map(Number);
 const months=(ty-y)*12+(tm-m)-(td<d?1:0);
 return months<=24?{n:months,unit:'month'}:{n:Math.floor(months/12),unit:'year'};
}
const ageWords=(a:Age)=>a.unit==='day'&&a.n===0?'Today':`${a.n} ${a.unit}${a.n===1?'':'s'} ago`;

/** Days under 45, whole calendar months elapsed (rounded down) through 24 months, then whole years. */
export function stockingAgeText(date:string,today:string):string{
 const a=age(date,today);
 return a?ageWords(a):'';
}

/** Calendar months between a month and today's month: "this month", "last month", "N months ago", then years after 24 months. */
function monthAge(date:string,today:string):string{
 const months=(Number(today.slice(0,4))-Number(date.slice(0,4)))*12+Number(today.slice(5,7))-Number(date.slice(5,7));
 if(months<=0)return 'this month';
 if(months===1)return 'last month';
 return months<=24?`${months} months ago`:`${Math.floor(months/12)} years ago`;
}
/** The age of a window given only as months: whole calendar months, never days, with a range when its first and last months differ. */
export function stockingMonthAgeText(start:string,end:string,today:string):string{
 const newest=monthAge(end>today?today:end,today), oldest=monthAge(start,today);
 if(newest===oldest)return newest;
 // Newest first, as every range reads: "this month to last month" or "this month to 3 months ago".
 if(newest==='this month')return `this month to ${oldest}`;
 const n=(text:string)=>text==='this month'?0:text==='last month'?1:Number(/^\d+/.exec(text)?.[0]);
 if(/years/.test(oldest)||/years/.test(newest))return `${newest.replace(/ ago$/,'')} to ${oldest}`;
 return `${n(newest)} to ${n(oldest)} months ago`;
}

/** One age when both ends of a window give the same value, otherwise the range, newest end first. */
export function stockingAgeRangeText(start:string,end:string,today:string):string{
 const newest=end>today?today:end;
 const a=age(newest,today), b=age(start,today);
 if(!a||!b)return '';
 if(ageWords(a)===ageWords(b))return ageWords(a);
 if(a.n===0&&a.unit==='day')return 'Today to '+ageWords(b);
 if(a.unit===b.unit)return `${a.n} to ${b.n} ${a.unit}s ago`;
 return `${ageWords(a).replace(/ ago$/,'')} to ${ageWords(b)}`;
}

/** Weight from fish per pound, shown only when the unrounded weight is 0.05 lb or more. */
function weightText(event:StockingEvent):string|null{
 if(!event.fishPerPound)return null;
 const pounds=1/event.fishPerPound;
 return pounds>=0.05?`about ${pounds.toFixed(2)} lb each`:null;
}

export const SIZE_NOT_STATED='size not stated';
/**
 * Size fields that hold a research note instead of a size.
 * "Size not stated in the weekly table" and "Hatchery trout; delivery count not specified in the report" become "size not stated".
 * "trophy, separate schedule row" keeps its size word: "trophy".
 */
export function stockingSizeWords(raw:string):string{
 const text=raw.trim();
 if(/\bnot (stated|specified)\b/i.test(text))return SIZE_NOT_STATED;
 return text.replace(/,\s*separate schedule row$/i,'');
}

/**
 * The source's size words, lowercase, with thousands separators and without the species the row label already names.
 * "Legals" reads "legal-size", a leading count that repeats the event's quantity is dropped, and "jumbo rainbow, at least 1 lb" reads "jumbo (at least 1 lb)".
 */
function sizeWords(event:StockingEvent):string{
 let words=stockingSizeWords(event.fishPerPound?event.lifeStage??'':event.size??event.lifeStage??'');
 if(words===SIZE_NOT_STATED)return words;
 if(event.quantity!==null){
  const lead=/^([\d,]+)\s+/.exec(words);
  if(lead&&Number(lead[1].replace(/,/g,''))===event.quantity)words=words.slice(lead[0].length);
 }
 words=words.toLowerCase().replace(/\blegals\b/g,'legal-size').replace(/\s*;\s*/g,', ');
 for(const token of new Set([...event.species.toLowerCase().split(/\s+/),'trout']))words=words.replace(new RegExp(`\\b${token}\\b`,'g'),'');
 words=words.replace(/\s+/g,' ').replace(/\s+,/g,',').replace(/,\s*(at least [^,]+)/g,' ($1)').replace(/^[\s,]+|[\s,]+$/g,'').replace(/\(\s+/g,'(');
 return thousands(words)||SIZE_NOT_STATED;
}
const SIZE_ORDER=[/legal|catchable/,/trophy/,/jumbo/,/brood/];
const sizeRank=(text:string)=>{const index=SIZE_ORDER.findIndex(pattern=>pattern.test(text));return index<0?SIZE_ORDER.length:index;};
const sizeAndWeight=(event:StockingEvent)=>[sizeWords(event),weightText(event)].filter((part):part is string=>!!part).join(' \u00b7 ');
/** "catchable, plus jumbo (at least 1 lb)": a plain "and" would read a later size's minimum weight as covering both sizes. */
const joinSizes=(sizes:string[])=>sizes.slice(1).some(size=>size.includes('(at least'))?sizes.slice(0,-1).join(', ')+', plus '+sizes[sizes.length-1]:sizes.join(' and ');

function rowFor(events:StockingEvent[],office:string|null):StockingDisplayRow{
 const first=events[0];
 const parts=[joinSizes([...new Set(events.map(sizeAndWeight))].sort((a,b)=>sizeRank(a)-sizeRank(b)))];
 if(events.some(event=>event.status==='confirmed'&&event.quantity===null))parts.push('count not reported');
 const classes=events.map(stockingSize);
 return {
  label:first.quantity===null?capitalize(first.species):`${first.quantity.toLocaleString('en-US')} ${first.species}`,
  detail:parts.join(' \u00b7 '),
  count:first.quantity,
  sizeClass:classes.includes('catchable')?'catchable':classes.includes('young')?'young':'unknown',
  office,
 };
}

/** Rows of one window, largest count first. Rows without counts that share a species merge into one. */
function rows(events:StockingEvent[],office:string|null=null):StockingDisplayRow[]{
 const sorted=[...events].sort((a,b)=>(b.quantity??-1)-(a.quantity??-1));
 const merged=new Map<string,StockingEvent[]>();
 sorted.forEach((event,index)=>{
  const key=event.quantity===null?'species:'+stockingSpecies(event.species):'row:'+index;
  merged.set(key,[...(merged.get(key)??[]),event]);
 });
 return [...merged.values()].map(group=>rowFor(group,office));
}

/** A stored note says the offices' entries cannot be added together: the combined quantity is unknown, or the entries may overlap. */
const MAY_OVERLAP=/combined (planned )?quantity[^.]*unknown|\bmay overlap\b/i;
/** The office a schedule row came from, read from its stored note. An empty string when the list names no office. */
function office(event:StockingEvent):string{
 const notes=event.notes??'';
 return /office: ([^.]+)\./.exec(notes)?.[1]??/^(.+?) office row/.exec(notes)?.[1]??'';
}
/** "Listed by ODFW Clackamas": the stored office name after the agency that published the list. A blank office reads "Listed by ODFW". */
export function stockingOfficeLabel(name:string,state?:string):string{
 return ['Listed by',state&&AGENCY[state],name].filter(Boolean).join(' ');
}
/** A plan note that says the stocking was cancelled or diverted. Negated mentions such as "not cancelled", "hasn't been diverted", or "didn't cancel" do not count. */
export function stockingPlanCancelled(notes:string|undefined):boolean{
 for(const match of (notes??'').matchAll(/\b(cancel|divert)\w*/gi)){
  const before=(notes??'').slice(0,match.index).toLowerCase();
  if(!/\b(not|never|no|(?:was|were|is|are|has|have|had|did|does|do)n['\u2019]t)\s+(been\s+|yet\s+)?$/.test(before))return true;
 }
 return false;
}
const windowKey=(event:StockingEvent)=>`${event.date}|${eventEnd(event)}|${event.datePrecision??''}`;
function groups(events:StockingEvent[]):StockingEvent[][]{
 const map=new Map<string,StockingEvent[]>();
 for(const event of events){const key=windowKey(event);map.set(key,[...(map.get(key)??[]),event]);}
 return [...map.values()];
}
const total=(group:StockingEvent[])=>group.reduce((sum,event)=>sum+(event.quantity??0),0);
const separateOffices=(group:StockingEvent[])=>new Set(group.map(office)).size>1&&group.some(event=>MAY_OVERLAP.test(event.notes??''));
/** Keep office labels when filters hide some of the overlapping lists. */
export function stockingOfficeRows(group:StockingEvent[],windowEvents:StockingEvent[],state?:string):StockingDisplayRow[]|null{
 if(!separateOffices(windowEvents))return null;
 const offices=new Map<string,StockingEvent[]>();
 for(const event of group)offices.set(office(event),[...(offices.get(office(event))??[]),event]);
 return [...offices.entries()].sort((a,b)=>total(b[1])-total(a[1])).flatMap(([name,events])=>rows(events,stockingOfficeLabel(name,state)));
}
/**
 * A window's rows. When separate office lists share the window and a stored note says the combined quantity is unknown or the entries may overlap,
 * each office's rows carry the office name and are never summed with another office's.
 */
function base(group:StockingEvent[],today:string,withYear:boolean,state?:string,windowEvents:StockingEvent[]=group):WindowBase{
 return {dateText:stockingDateText(group[0],today,withYear),start:group[0].date,end:eventEnd(group[0]),
  rows:stockingOfficeRows(group,windowEvents,state)??rows(group)};
}
/** One delivery window as the panel shows it. The Stocking list and map use it too, so their dates, ages and rows match. */
export function stockingDelivery(group:StockingEvent[],today:string,assumed:boolean,state?:string,allEvents:StockingEvent[]=group):StockingDisplayDelivery{
 const deliveryWindow=base(group,today,true,state,allEvents);
 // A window given only as months reads its age in months. An assumed delivery dates from the window's last month.
 const ageText=stockingMonthWindow(group[0])?stockingMonthAgeText(assumed?deliveryWindow.end:deliveryWindow.start,deliveryWindow.end,today)
  :assumed?stockingAgeText(deliveryWindow.end,today):stockingAgeRangeText(deliveryWindow.start,deliveryWindow.end,today);
 return {...deliveryWindow,assumed,ageText};
}

/** A confirmed delivery of the same species inside a passed plan's window covers that plan. A running window is never covered: it stays in Next planned. */
export function stockingPlanCovered(plan:StockingEvent,confirmed:StockingEvent[]):boolean{
 const species=stockingSpecies(plan.species), last=eventEnd(plan);
 return confirmed.some(event=>stockingSpecies(event.species)===species&&event.date<=last&&eventEnd(event)>=plan.date);
}

/** A plan's date as the panel and the Stocking list show it: a running window reads "Now through Dec 31". */
export function stockingPlanDateText(plan:StockingEvent,today:string):string{
 const end=eventEnd(plan);
 if(plan.date>today)return stockingDateText(plan,today,true);
 return 'Now through '+format(end,{month:'short',day:'numeric',...(end.slice(0,4)!==today.slice(0,4)?{year:'numeric' as const}:{})});
}

const ACTIVE_STATUSES:StockingReview['status'][]=['confirmed-record','schedule-only'];
const assumedCache=new WeakMap<StockingReview,Map<string,StockingEvent[]>>();
/**
 * Passed plans that count as deliveries: no confirmed delivery of the same species covers the window, and no note cancels or diverts it.
 * Only a review with an active status has any. The stocking panel and the Stocking list both use this rule. Results are kept per review and day.
 */
export function stockingAssumedPlans(review:StockingReview,today:string):StockingEvent[]{
 const byDay=assumedCache.get(review)??new Map<string,StockingEvent[]>();
 assumedCache.set(review,byDay);
 let plans=byDay.get(today);
 if(!plans){
  const confirmed=review.events.filter(event=>event.status==='confirmed'&&event.quantity!==0&&event.date<=today);
  plans=ACTIVE_STATUSES.includes(review.status)?review.events.filter(plan=>plan.status==='scheduled'&&plan.quantity!==0&&eventEnd(plan)<today&&!stockingPlanCovered(plan,confirmed)&&!stockingPlanCancelled(plan.notes)):[];
  byDay.set(today,plans);
 }
 return plans;
}

/** Keeps a date, a weight, and "on" with the word after it when a line wraps. */
export const stockingWrapText=(text:string)=>text.replace(/ on (?=[A-Z])/g,' on\u00a0').replace(/(\d) lb\b/g,'$1\u00a0lb').replace(/\b([A-Z][a-z]{2}) (\d{1,2})\b/g,'$1\u00a0$2').replace(/, (\d{4})\b/g,',\u00a0$1');

const PLAN_SOURCE=/\bplan(ned)?\b|\bschedul|\bweekly\b/i;
const NOT_A_PLAN=/management plan|method/i;
/** A source that publishes stocking plans: its kind, or else its title, names a plan, a schedule, planned stocking, or a weekly listing. Management plans and method pages are not. */
export function stockingIsPlanSource(source:Source):boolean{
 if(NOT_A_PLAN.test(source.title)||NOT_A_PLAN.test(source.kind))return false;
 return PLAN_SOURCE.test(source.kind)||PLAN_SOURCE.test(source.title);
}
/** True when the review stores a plan or cites a plan source. */
export function stockingPublishesPlans(review:StockingReview,sources:Source[]=[]):boolean{
 if(review.events.some(event=>event.status==='scheduled'))return true;
 return review.sourceIds.some(id=>{const source=sources.find(item=>item.id===id);return !!source&&stockingIsPlanSource(source);});
}
const waterKey=(spot:Spot)=>spot.state+'|'+(spot.stocking?.waterbody??'').trim().toLowerCase();
/** Check all accesses on the same water for evidence of a plan feed. Each access shows its own upcoming plans. */
export function stockingWaterContext(spots:Spot[],spot:Spot):StockingDisplayContext{
 const key=waterKey(spot);
 const planSource=spots.some(other=>other.stocking&&waterKey(other)===key&&stockingPublishesPlans(other.stocking,other.sources));
 return {state:spot.state,planSource};
}

const BOOKKEEPING=/cross-check|regional query|\bchecked\b[^,;]*\d/i;
export type StockingSourceLink={url:string;title:string;bookkeepingOnly:boolean};
/**
 * One link per page or dataset. Pagination and zone filters distinguish pages; other query parameters group a dataset.
 * Of the sources cited for one page, the first that names this water wins,
 * then the first that is not bookkeeping; bookkeepingOnly marks a page with no other title.
 * Matching titles collapse unless needed to keep distinct schedule pages.
 * Links that name this water list first.
 */
export function stockingSourceLinks(review:StockingReview,sources:Source[]):StockingSourceLink[]{
 const cited=review.sourceIds.map(id=>sources.find(item=>item.id===id)).filter((source):source is Source=>!!source);
 const preserveDatasetZones=new Set(cited.filter(a=>cited.some(b=>distinctDatasetZones(a.url,b.url))).map(source=>pageParts(source.url).path));
 const pages=new Map<string,Source[]>();
 for(const source of cited){
  const key=pageKey(source.url,preserveDatasetZones);
  pages.set(key,[...(pages.get(key)??[]),source]);
 }
 return [...pages.values()].map(cited=>{
  const clean=cited.filter(source=>!BOOKKEEPING.test(source.title));
  const pick=clean.find(source=>namesWater(source.title,review.waterbody))??clean[0]??cited[0];
  return {url:pick.url,title:pick.title,bookkeepingOnly:!clean.length};
 }).filter((link,index,links)=>{
  const hasPages=(item:StockingSourceLink)=>links.some(other=>distinctPages(item.url,other.url,preserveDatasetZones));
  return !links.some((other,otherIndex)=>{
   if(otherIndex===index||!sameTitle(other.title,link.title)||distinctPages(other.url,link.url,preserveDatasetZones))return false;
   if(hasPages(link))return false;
   return hasPages(other)||otherIndex<index;
  });
 })
  // Links that name this water come first, then general ones such as plans and statewide records, each in cited order.
  .sort((a,b)=>Number(namesWater(b.title,review.waterbody))-Number(namesWater(a.title,review.waterbody)));
}
const pageParts=(url:string,preserveDatasetZones=new Set<string>())=>{
 try{
  const parsed=new URL(url);
  const dataset=parsed.searchParams.has('field_waterbody_name_value_1');
  const filters=[...parsed.searchParams.entries()].filter(([key,value])=>/^(page|zone|field_zone_value)$/i.test(key)&&(!/zone/i.test(key)||((!dataset||preserveDatasetZones.has(parsed.host+parsed.pathname))&&!/^all$/i.test(value)))).sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv));
  return {path:parsed.host+parsed.pathname,filters:JSON.stringify(filters)};
 }catch{return {path:url,filters:'[]'};}
};
const pageKey=(url:string,preserveDatasetZones:Set<string>)=>{const page=pageParts(url,preserveDatasetZones);return page.path+'|'+page.filters;};
const distinctPages=(a:string,b:string,preserveDatasetZones:Set<string>)=>{const first=pageParts(a,preserveDatasetZones),second=pageParts(b,preserveDatasetZones);return first.path===second.path&&first.filters!==second.filters;};
const distinctDatasetZones=(a:string,b:string)=>{try{const x=new URL(a),y=new URL(b),zone=(u:URL)=>u.searchParams.get('field_zone_value')??u.searchParams.get('zone');const first=zone(x),second=zone(y);return x.host+x.pathname===y.host+y.pathname&&!!first&&!!second&&!/^all$/i.test(first)&&!/^all$/i.test(second)&&first!==second;}catch{return false;}};
/** A title that names this water, by the waterbody name before any parenthesis. */
const namesWater=(title:string,waterbody:string)=>{const name=waterbody.split('(')[0].trim().toLowerCase();return !!name&&title.toLowerCase().includes(name);};
const sameTitle=(a:string,b:string)=>{const plain=(text:string)=>text.replace(/\s*\(printable\)$/i,'').trim().toLowerCase();return plain(a)===plain(b);};

const PUT_GROW_TAKE=/put,? grow,? (and|&) take/i;
const keepTogether=(text:string)=>text.replace(/ /g,'\u00a0');
const stage=(event:StockingEvent)=>{
 const words=(event.lifeStage??sizeWords(event)).toLowerCase();
 return /fry$|s$|take$/.test(words)?words:words+'s';
};
type Entry={group:StockingEvent[];assumed:boolean};
/** Young fish by species and stage. One date shows the count before the fish; several dates each carry their own count. */
function youngText(entries:Entry[],today:string):string{
 const bySpecies=new Map<string,{events:StockingEvent[];dates:{event:StockingEvent;assumed:boolean}[]}>();
 for(const entry of [...entries].reverse()){
  const young=entry.group.filter(event=>stockingSize(event)==='young').sort((a,b)=>(b.quantity??-1)-(a.quantity??-1));
  for(const event of young){
   const key=stockingSpecies(event.species)+'|'+stage(event);
   const item=bySpecies.get(key)??{events:[],dates:[]};
   item.events.push(event);
   if(!item.dates.some(date=>windowKey(date.event)===windowKey(event)))item.dates.push({event,assumed:entry.assumed});
   bySpecies.set(key,item);
  }
 }
 const parts=[...bySpecies.values()].map(({events,dates})=>{
  const counted=events.every(event=>event.quantity!==null);
  const countOn=(date:StockingEvent)=>events.filter(event=>windowKey(event)===windowKey(date)).reduce((sum,event)=>sum+(event.quantity??0),0).toLocaleString('en-US');
  const lastEnd=eventEnd(dates[dates.length-1].event);
  const dateTexts=dates.map((date,index)=>stockingDateText(date.event,index===dates.length-1?today:lastEnd,index===dates.length-1)+(date.assumed?` (${ASSUMED_MARKER})`:''));
  // Put, grow and take is a stocking program. It shows in parentheses: "10,000 rainbow trout (put, grow and take)".
  const fish=PUT_GROW_TAKE.test(stage(events[0]))?`${events[0].species} (put, grow and take)`:`${events[0].species} ${stage(events[0])}`;
  // More than one date: each date carries its own count. "203,950 kokanee fry on May 18 and 20,250 on Oct 14, 2026".
  // Each count and its date stay together when the line wraps: their spaces are non-breaking.
  if(dates.length>1&&counted)return {fish:'',dates:'',each:listJoin(dates.map((date,index)=>keepTogether((index?countOn(date.event):countOn(date.event)+' '+fish)+' on '+dateTexts[index])))};
  const total=counted?events.reduce((sum,event)=>sum+(event.quantity??0),0).toLocaleString('en-US')+' ':'';
  return {fish:total+fish,dates:listJoin(dateTexts),each:null as string|null};
 });
 if(parts.some(part=>part.each))return parts.map(part=>part.each??`${part.fish}, ${part.dates}`).join('; ');
 // Fish delivered on the same dates share one date list: "28,900 steelhead yearlings and 11,960 steelhead fingerlings, Nov 9, 2026".
 if(parts.every(part=>part.dates===parts[0].dates))return `${listJoin(parts.map(part=>part.fish))}, ${parts[0].dates}`;
 return parts.map(part=>`${part.fish}, ${part.dates}`).join('; ');
}

export function stockingDisplay(review:StockingReview,today:string,context:StockingDisplayContext={}):StockingDisplay{
 if(review.status==='private-managed'||review.status==='unavailable'){
  return {heading:review.status==='private-managed'?PRIVATE_HEADING:'Stocking records unavailable',cards:false,
   lastCatchable:'none-confirmed',youngLine:null,planned:null,otherDeliveries:[],otherLabel:OTHER_DELIVERIES_LABEL,laterPlans:[]};
 }
 const year=review.checkedAt.slice(0,4);
 const heading=review.status==='no-record'?withAgency(`No ${year} stocking found`,context.state):review.status==='discontinued'?withAgency('Stocking ended',context.state):null;
 const confirmed=review.events.filter(event=>event.status==='confirmed'&&event.quantity!==0&&event.date<=today);
 const plans=review.events.filter(event=>event.status==='scheduled'&&event.quantity!==0&&!stockingPlanCancelled(event.notes));
 const assumed=stockingAssumedPlans(review,today);
 // Newest first. An assumed plan ranks by its first day, so a recorded delivery dated on or after that day comes ahead of it.
 const rank=(entry:Entry)=>entry.assumed?entry.group[0].date:eventEnd(entry.group[0]);
 const entries:Entry[]=[...groups(confirmed).map(group=>({group,assumed:false})),...groups(assumed).map(group=>({group,assumed:true}))]
  .sort((a,b)=>rank(b).localeCompare(rank(a))||Number(a.assumed)-Number(b.assumed)||eventEnd(b.group[0]).localeCompare(eventEnd(a.group[0]))||b.group[0].date.localeCompare(a.group[0].date));
 const hasYoung=(entry:Entry)=>entry.group.some(event=>stockingSize(event)==='young');
 const onlyYoung=(entry:Entry)=>entry.group.every(event=>stockingSize(event)==='young');

 const headIndex=entries.findIndex(entry=>entry.group.some(event=>stockingSize(event)==='catchable'));
 const head=entries[headIndex];
 const state=context.state;
 const lastCatchable=head?stockingDelivery(head.group.filter(event=>stockingSize(event)!=='young'),today,head.assumed,state,head.group):review.status==='no-record'?null:'none-confirmed';
 const candidates=head?entries.slice(0,headIndex+1).filter(hasYoung):entries.filter(hasYoung).slice(0,1);
 // Older young fish do not get the line: they stay in Other deliveries.
 const cutoff=String(Number(today.slice(0,4))-YOUNG_LINE_YEARS)+today.slice(4);
 const summarizable=candidates.filter(entry=>!separateOffices(entry.group));
 const youngEntries=summarizable.length&&eventEnd(summarizable[0].group[0])>=cutoff?summarizable:[];
 const youngLine=youngEntries.length?`${YOUNG_FISH_LABEL}: ${youngText(youngEntries,today)}`:null;
 const otherDeliveries=entries.flatMap((entry,index)=>{
  if(index===headIndex){
   // The headline shows only catchable rows. Its young rows go to the line, or here when the line does not show.
   const young=entry.group.filter(event=>stockingSize(event)==='young');
   return youngEntries.includes(entry)||!young.length?[]:[stockingDelivery(young,today,entry.assumed,state,entry.group)];
  }
  return youngEntries.includes(entry)&&onlyYoung(entry)?[]:[stockingDelivery(entry.group,today,entry.assumed,state)];
 });

 const upcoming=groups(plans.filter(plan=>eventEnd(plan)>=today)
  .sort((a,b)=>a.date.localeCompare(b.date)||eventEnd(a).localeCompare(eventEnd(b))));
 const planSource=context.planSource??review.events.some(event=>event.status==='scheduled');
 let planned:StockingDisplay['planned']=review.status==='discontinued'?null:planSource?'none-announced':'no-schedule';
 if(upcoming[0]&&review.status!=='discontinued'){
  const sample=upcoming[0][0], deliveryWindow=base(upcoming[0],today,true,state);
  planned={...deliveryWindow,dateText:stockingPlanDateText(sample,today),inProgress:deliveryWindow.start<=today};
 }
 return {
  heading,cards:true,lastCatchable,youngLine,planned,otherDeliveries,otherLabel:typeof lastCatchable==='object'&&lastCatchable||youngLine?OTHER_DELIVERIES_LABEL:PAST_DELIVERIES_LABEL,
  laterPlans:review.status==='discontinued'?[]:upcoming.slice(1).map(group=>{
   // Two plans can overlap, so a later plan may also have started.
   const deliveryWindow=base(group,today,true,state), inProgress=deliveryWindow.start<=today;
   return inProgress?{...deliveryWindow,dateText:stockingPlanDateText(group[0],today),inProgress}:{...base(group,today,false,state),inProgress};
  }),
 };
}
