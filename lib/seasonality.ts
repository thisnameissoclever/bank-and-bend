import type {Source,WaterQuality} from './model.ts';

export type Seasonality={monthlyScores:(number|null)[];rationale:string;sourceIds:string[];reviewedAt:string};
export type SeasonalOverride={score:number|null;from:string;through:string;reason:string;sourceIds:string[];checkedAt:string;mealAdviceOnly?:true};
export type SeasonalSpotLike={
 seasonality?:Seasonality|null;
 seasonalOverride?:SeasonalOverride|null;
 seasonalCheckedAt?:string;
 waterQuality?:Pick<WaterQuality,'status'|'mealAdvice'|'checkedAt'|'sourceIds'|'category'|'advisoryKind'|'advisoryEnd'>|null;
 sources?:readonly Pick<Source,'id'|'title'|'url'>[];
 scores?:{seasonalProspects?:number|null};
 scoreReasons?:{seasonalProspects?:string};
};
export type SeasonDate=string|Date;
export type SeasonAssessment={
 score:number|null;
 basis:'advisory'|'recent'|'calendar'|'unknown';
 reason:string;
 asOf:string;
 reviewedAt:string|null;
 sourceIds:string[];
 from?:string;
 through?:string;
};
export const MONTH_LABELS=['January','February','March','April','May','June','July','August','September','October','November','December'] as const;
export const MONTH_SHORT_LABELS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] as const;
export const WEEKDAY_SHORT_LABELS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] as const;
export type WeekdayOccurrence=1|2|3|4|'last';
export type CalendarAnchor={month:1|2|3|4|5|6|7|8|9|10|11|12;weekday:0|1|2|3|4|5|6;occurrence:WeekdayOccurrence;offsetDays?:number};
export const LEGACY_SEASONAL_MAX_AGE_DAYS=14;
const DAY_MS=86400000;
const pacificFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
const pacificDateTimeFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const pacificDayCache:{day:string;startMs:number;endMs:number}[]=[];
let pacificDayCacheIndex=0;
type SeasonCacheEntry={
 asOf:string;
 wqRef:SeasonalSpotLike['waterQuality'];
 wqStatus:string|undefined;
 wqMealAdvice:string|undefined;
 wqCheckedAt:string|undefined;
 wqSourceIds:readonly string[]|undefined;
 ovRef:SeasonalSpotLike['seasonalOverride'];
 ovScore:number|null|undefined;
 ovFrom:string|undefined;
 ovThrough:string|undefined;
 ovCheckedAt:string|undefined;
 ovMealAdviceOnly:true|undefined;
 seasRef:SeasonalSpotLike['seasonality'];
 seasReviewedAt:string|undefined;
 sourcesRef:SeasonalSpotLike['sources'];
 seasonalCheckedAt:string|undefined;
 legacyScore:number|null|undefined;
 legacyReason:string|undefined;
 result:SeasonAssessment;
};
const seasonAssessmentCache=new WeakMap<SeasonalSpotLike,SeasonCacheEntry>();
const MONTH_MAX_DAYS=[31,29,31,30,31,30,31,31,30,31,30,31] as const;
const OFFSET_TIMESTAMP_RE=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|([+-])(\d{2}):(\d{2}))$/i;
const LOCAL_TIME_RE=/^(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function validSeasonDate(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const parsed=new Date(value+'T00:00:00Z');
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
export function validAdvisoryEnd(value:unknown):value is NonNullable<WaterQuality['advisoryEnd']>{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const end=value as Record<string,unknown>;
 return validSeasonDate(end.through)&&(end.basis==='published'||end.basis==='estimated')&&typeof end.reason==='string'&&end.reason.trim().length>0&&(end.includesMealAdvice===undefined||typeof end.includesMealAdvice==='boolean');
}
export function advisoryExpired(review:Pick<WaterQuality,'advisoryEnd'>,day:string):boolean{
 return validSeasonDate(day)&&validAdvisoryEnd(review.advisoryEnd)&&day>review.advisoryEnd.through;
}
function mealAdviceExpired(review:Pick<WaterQuality,'advisoryEnd'|'advisoryKind'|'category'>,day:string):boolean{
 const end=review.advisoryEnd;
 return validAdvisoryEnd(end)&&end.basis==='published'&&advisoryExpired(review,day)
  &&((review.advisoryKind??review.category)==='fish-consumption'||end.includesMealAdvice===true);
}
export function waterQualityCardVisible(review:WaterQuality,day:string):boolean{
 if(review.status==='unavailable')return true;
 if(review.status!=='active'&&review.status!=='caution')return false;
 if(advisoryExpired(review,day))return false;
 const kind=review.advisoryKind??review.category;
 return kind!=='fish-consumption'&&kind!=='general';
}
export function waterQualityLabel(review:WaterQuality,day:string):string{
 if((review.status==='active'||review.status==='caution')&&advisoryExpired(review,day)){
  const kind=review.advisoryKind??review.category;
  if(kind==='bacteria')return 'Previous bacteria warning';
  if(kind==='cyanobacteria')return 'Previous algae warning';
  if(kind==='fish-consumption')return mealAdviceExpired(review,day)?'Previous fish consumption limits':'Fish consumption limits';
  if(review.mealAdvice==='catch-and-release'&&!mealAdviceExpired(review,day))return 'Catch-and-release advice';
  return 'Previous water advisory';
 }
 if((review.advisoryKind??review.category)==='fish-consumption'&&review.status==='active')return 'Fish consumption limits';
 if((review.advisoryKind??review.category)==='cyanobacteria'&&review.status==='caution')return 'Algae caution';
 return {'none-reported':'No active advisory reported','none-found':'No active advisory found',caution:'Water quality caution',active:'Active water advisory',unavailable:'Advisory status unavailable'}[review.status];
}
export function advisoryEndLabel(review:WaterQuality,day:string):string|null{
 if(!validAdvisoryEnd(review.advisoryEnd))return null;
 const kind=review.advisoryKind??review.category;
 const coversMealAdvice=review.advisoryEnd.basis==='published'&&(kind==='fish-consumption'||review.advisoryEnd.includesMealAdvice===true);
 if(kind!=='bacteria'&&kind!=='cyanobacteria'&&!coversMealAdvice
  &&(kind==='fish-consumption'||review.mealAdvice==='catch-and-release'))return null;
 return (review.advisoryEnd.basis==='estimated'?'Expected through ':'Through ')+shortDate(review.advisoryEnd.through,day);
}
/** Accepts MM-DD with February 29 allowed so annual rules stay intact across leap years. */
export function validMonthDay(value:unknown):value is string{
 if(typeof value!=='string'||!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value))return false;
 const month=Number(value.slice(0,2));
 const day=Number(value.slice(3,5));
 return day>=1&&day<=MONTH_MAX_DAYS[month-1];
}
/** Validates a floating weekday anchor such as last Monday in May (-3 days) or 4th Saturday in April (-1 day). */
export function validCalendarAnchor(value:unknown):value is CalendarAnchor{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const anchor=value as Record<string,unknown>;
 const month=anchor.month,weekday=anchor.weekday,occurrence=anchor.occurrence,offsetDays=anchor.offsetDays;
 if(typeof month!=='number'||!Number.isInteger(month)||month<1||month>12)return false;
 if(typeof weekday!=='number'||!Number.isInteger(weekday)||weekday<0||weekday>6)return false;
 if(!(occurrence==='last'||(typeof occurrence==='number'&&Number.isInteger(occurrence)&&occurrence>=1&&occurrence<=4)))return false;
 if(offsetDays!==undefined&&(typeof offsetDays!=='number'||!Number.isInteger(offsetDays)||offsetDays<-7||offsetDays>7))return false;
 return true;
}
/** Resolves a floating weekday anchor for a nominal calendar year into YYYY-MM-DD. */
export function resolveCalendarAnchor(anchor:CalendarAnchor,year:number):string{
 if(!validCalendarAnchor(anchor)||!Number.isInteger(year)||year<1900||year>2200)throw new Error('Invalid calendar anchor or year');
 let targetMs:number;
 if(anchor.occurrence==='last'){
  const lastDay=new Date(Date.UTC(year,anchor.month,0));
  const delta=(lastDay.getUTCDay()-anchor.weekday+7)%7;
  targetMs=lastDay.getTime()-delta*DAY_MS;
 }else{
  const firstDay=new Date(Date.UTC(year,anchor.month-1,1));
  const delta=(anchor.weekday-firstDay.getUTCDay()+7)%7;
  const dayOfMonth=1+delta+(anchor.occurrence-1)*7;
  targetMs=Date.UTC(year,anchor.month-1,dayOfMonth);
 }
 targetMs+=(anchor.offsetDays??0)*DAY_MS;
 return new Date(targetMs).toISOString().slice(0,10);
}
/** Resolves MM-DD in a given year, clamping 02-29 in non-leap years (03-01 for start, 02-28 for through). */
export function resolveMonthDayInYear(monthDay:string,year:number,boundary:'start'|'through'):string{
 if(!validMonthDay(monthDay)||!Number.isInteger(year))throw new Error('Invalid month-day or year');
 const candidate=`${year}-${monthDay}`;
 if(validSeasonDate(candidate))return candidate;
 return boundary==='start'?`${year}-03-01`:`${year}-02-28`;
}
/** Converts a YYYY-MM-DD date or ISO-8601 offset timestamp into its Pacific calendar day (YYYY-MM-DD). */
export function toPacificDay(value:string):string{
 const trimmed=value.trim();
 if(validSeasonDate(trimmed))return trimmed;
 if(!validOffsetTimestamp(trimmed))return '';
 return pacificDate(new Date(Date.parse(trimmed)));
}
/** Validates an ISO-8601 timestamp carrying Z or an explicit +/-HH:MM offset. */
export function validOffsetTimestamp(value:unknown):value is string{
 if(typeof value!=='string')return false;
 const match=OFFSET_TIMESTAMP_RE.exec(value);
 if(!match||!validSeasonDate(match[1]))return false;
 const hour=Number(match[2]),minute=Number(match[3]),second=match[4]?Number(match[4]):0;
 if(hour>23||minute>59||second>59)return false;
 if(match[5].toUpperCase()!=='Z'){
  const offHour=Number(match[7]),offMinute=Number(match[8]);
  if(offHour>23||offMinute>59)return false;
 }
 return Number.isFinite(Date.parse(value));
}
function pacificWallClock(utcMs:number){
 const parts=pacificDateTimeFormatter.formatToParts(new Date(utcMs));
 const get=(type:string)=>Number(parts.find(value=>value.type===type)?.value??'0');
 const year=get('year'),month=get('month'),day=get('day'),rawHour=get('hour');
 return {year,month,day,hour:rawHour===24?0:rawHour,minute:get('minute'),second:get('second')};
}
function pacificOffsetMinutes(utcMs:number):number{
 const wall=pacificWallClock(utcMs);
 const asUtc=Date.UTC(wall.year,wall.month-1,wall.day,wall.hour,wall.minute,wall.second);
 const wholeSecondUtc=Math.floor(utcMs/1000)*1000;
 return Math.round((asUtc-wholeSecondUtc)/60000);
}
function pacificLocalToUtcMs(date:string,time='00:00'):number{
 if(!validSeasonDate(date))throw new Error('Invalid Pacific date');
 const match=LOCAL_TIME_RE.exec(time);
 if(!match)throw new Error('Invalid Pacific time');
 const hour=Number(match[1]),minute=Number(match[2]),second=match[3]?Number(match[3]):0;
 if(hour>23||minute>59||second>59)throw new Error('Invalid Pacific time');
 const naiveUtc=Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7))-1,Number(date.slice(8,10)),hour,minute,second);
 const firstOffset=pacificOffsetMinutes(naiveUtc);
 const guess=naiveUtc-firstOffset*60000;
 const guessOffset=pacificOffsetMinutes(guess);
 const refined=naiveUtc-guessOffset*60000;
 // During the skipped spring-forward hour, stay at guess (just after the jump) rather than stepping backwards before 2 a.m.
 return pacificOffsetMinutes(refined)===guessOffset?refined:guess;
}
/** UTC epoch milliseconds for 00:00:00 America/Los_Angeles on the given YYYY-MM-DD calendar day. */
export function pacificStartOfDayMs(day:string):number{
 return pacificLocalToUtcMs(day,'00:00');
}
/** Converts a Pacific YYYY-MM-DD date and HH:mm (or HH:mm:ss) time into an ISO-8601 timestamp with its exact Pacific offset. */
export function pacificInstant(date:string,time='00:00'):string{
 const utcMs=pacificLocalToUtcMs(date,time);
 const offsetMinutes=pacificOffsetMinutes(utcMs);
 const wall=pacificWallClock(utcMs);
 const pad=(n:number)=>String(n).padStart(2,'0');
 const sign=offsetMinutes<0?'-':'+';
 const abs=Math.abs(offsetMinutes);
 return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}T${pad(wall.hour)}:${pad(wall.minute)}:${pad(wall.second)}${sign}${pad(Math.floor(abs/60))}:${pad(abs%60)}`;
}
/** Extracts Pacific {date: YYYY-MM-DD, time: HH:mm, second: ss} from a valid calendar date or offset timestamp. */
export function pacificParts(value:string|null|undefined):{date:string;time:string;second:string}|null{
 if(typeof value!=='string')return null;
 const trimmed=value.trim();
 if(!trimmed)return null;
 if(validSeasonDate(trimmed))return {date:trimmed,time:'00:00',second:'00'};
 if(!validOffsetTimestamp(trimmed))return null;
 const utcMs=Date.parse(trimmed);
 const wall=pacificWallClock(utcMs);
 const pad=(n:number)=>String(n).padStart(2,'0');
 return {date:`${wall.year}-${pad(wall.month)}-${pad(wall.day)}`,time:`${pad(wall.hour)}:${pad(wall.minute)}`,second:pad(wall.second)};
}
/** Parses a reactivateAt value (calendar date at Pacific midnight or offset timestamp) to UTC epoch ms; blank/null/invalid returns null. */
export function parseReactivateAtMs(value:string|null|undefined):number|null{
 if(typeof value!=='string')return null;
 const trimmed=value.trim();
 if(!trimmed)return null;
 if(validSeasonDate(trimmed))return pacificStartOfDayMs(trimmed);
 if(validOffsetTimestamp(trimmed))return Date.parse(trimmed);
 return null;
}
/** Formats a reactivateAt date or timestamp in Pacific time for concise display. */
export function formatPacificReactivateAt(value:string,referenceDay?:string):string{
 const parts=pacificParts(value);
 if(!parts)return value;
 const dateLabel=shortDate(parts.date,referenceDay??pacificDate());
 if(parts.time==='00:00'&&parts.second==='00')return dateLabel;
 const rawHour=Number(parts.time.slice(0,2)),minute=parts.time.slice(3,5);
 const meridiem=rawHour<12?'a.m.':'p.m.';
 const hour12=rawHour%12||12;
 const timeText=parts.second!=='00'?`${hour12}:${minute}:${parts.second}`:`${hour12}:${minute}`;
 return `${dateLabel} at ${timeText} ${meridiem} PT`;
}
/** A checked date as "Dec 12", with the year when it differs from the reference date's year: "Dec 12, 2025". Text that is not a date shows as written. */
export function shortDate(value:SeasonDate|null|undefined,reference:SeasonDate):string{
 if(!validSeasonDate(value))return String(value??'');
 const sameYear=value.slice(0,4)===String(reference).slice(0,4);
 return new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',...(sameYear?{}:{year:'numeric' as const}),timeZone:'UTC'});
}
export function pacificDate(instant:Date=new Date()):string{
 if(!(instant instanceof Date))return '';
 const ms=instant.getTime();
 if(!Number.isFinite(ms))return '';
 for(let i=0;i<pacificDayCache.length;i++){
  const entry=pacificDayCache[i];
  if(ms>=entry.startMs&&ms<entry.endMs)return entry.day;
 }
 const parts=pacificFormatter.formatToParts(instant);
 const part=(type:string)=>parts.find(value=>value.type===type)?.value??'';
 const value=`${part('year')}-${part('month')}-${part('day')}`;
 if(!validSeasonDate(value))return '';
 const startMs=pacificStartOfDayMs(value);
 const nextDay=new Date(Date.parse(value+'T12:00:00Z')+DAY_MS).toISOString().slice(0,10);
 const endMs=pacificStartOfDayMs(nextDay);
 pacificDayCache[pacificDayCacheIndex]={day:value,startMs,endMs};
 pacificDayCacheIndex=(pacificDayCacheIndex+1)&3;
 return value;
}
function assessmentDate(value:SeasonDate):string{
 return value instanceof Date?pacificDate(value):validSeasonDate(value)?value:'';
}
function validScore(value:unknown):value is number|null{
 return value===null||typeof value==='number'&&Number.isFinite(value)&&value>=1&&value<=10;
}
function validSources(value:unknown):value is string[]{
 return Array.isArray(value)&&value.every(id=>typeof id==='string'&&id.trim().length>0);
}
function validText(value:unknown):value is string{return typeof value==='string'&&value.trim().length>0;}
export function validSeasonality(value:unknown):value is Seasonality{
 if(!value||typeof value!=='object')return false;
 const profile=value as Partial<Seasonality>;
 return Array.isArray(profile.monthlyScores)&&profile.monthlyScores.length===12&&Array.from(profile.monthlyScores).every(validScore)&&validText(profile.rationale)&&validSources(profile.sourceIds)&&validSeasonDate(profile.reviewedAt);
}
export function validSeasonalOverride(value:unknown):value is SeasonalOverride{
 if(!value||typeof value!=='object')return false;
 const override=value as Partial<SeasonalOverride>;
 return validScore(override.score)&&validSeasonDate(override.from)&&validSeasonDate(override.through)&&override.from<=override.through
  &&validSeasonDate(override.checkedAt)&&override.checkedAt<=override.through&&validText(override.reason)&&validSources(override.sourceIds)
  &&(override.mealAdviceOnly===undefined||override.mealAdviceOnly===true);
}
export function seasonalCalendar(spot:SeasonalSpotLike):(number|null)[]{
 return validSeasonality(spot.seasonality)?[...spot.seasonality.monthlyScores]:Array<number|null>(12).fill(null);
}
function dayNumber(date:string):number{return Date.parse(date+'T00:00:00Z')/DAY_MS;}
function dateAfter(date:string,days:number):string{return new Date((dayNumber(date)+days)*DAY_MS).toISOString().slice(0,10);}
function unknown(asOf:string,reason:string,reviewedAt:string|null=null):SeasonAssessment{
 return {score:null,basis:'unknown',reason,asOf,reviewedAt,sourceIds:[]};
}

export function seasonAssessment(spot:SeasonalSpotLike,date:SeasonDate=new Date()):SeasonAssessment{
 const asOf=assessmentDate(date);
 if(!asOf)return unknown('','The assessment date is invalid.');
 const wq=spot.waterQuality;
 const ov=spot.seasonalOverride;
 const seas=spot.seasonality;
 const cached=seasonAssessmentCache.get(spot);
 if(cached&&cached.asOf===asOf&&cached.wqRef===wq&&cached.wqStatus===wq?.status&&cached.wqMealAdvice===wq?.mealAdvice
  &&cached.wqCheckedAt===wq?.checkedAt&&cached.wqSourceIds===wq?.sourceIds
  &&cached.ovRef===ov&&cached.ovScore===ov?.score&&cached.ovFrom===ov?.from&&cached.ovThrough===ov?.through
  &&cached.ovCheckedAt===ov?.checkedAt&&cached.ovMealAdviceOnly===ov?.mealAdviceOnly
  &&cached.seasRef===seas&&cached.seasReviewedAt===seas?.reviewedAt
  &&cached.sourcesRef===spot.sources&&cached.seasonalCheckedAt===spot.seasonalCheckedAt
  &&cached.legacyScore===spot.scores?.seasonalProspects&&cached.legacyReason===spot.scoreReasons?.seasonalProspects){
  return cached.result;
 }
 const save=(result:SeasonAssessment):SeasonAssessment=>{
  seasonAssessmentCache.set(spot,{
   asOf,wqRef:wq,wqStatus:wq?.status,wqMealAdvice:wq?.mealAdvice,wqCheckedAt:wq?.checkedAt,wqSourceIds:wq?.sourceIds,
   ovRef:ov,ovScore:ov?.score,ovFrom:ov?.from,ovThrough:ov?.through,ovCheckedAt:ov?.checkedAt,ovMealAdviceOnly:ov?.mealAdviceOnly,
   seasRef:seas,seasReviewedAt:seas?.reviewedAt,sourcesRef:spot.sources,seasonalCheckedAt:spot.seasonalCheckedAt,
   legacyScore:spot.scores?.seasonalProspects,legacyReason:spot.scoreReasons?.seasonalProspects,result,
  });
  return result;
 };
 const advisory=wq;
 if(advisory?.status==='active'&&advisory.mealAdvice==='catch-and-release'
  &&!mealAdviceExpired(advisory,asOf)
  &&validSeasonDate(advisory.checkedAt)&&advisory.checkedAt<=asOf
  &&validSources(advisory.sourceIds)&&advisory.sourceIds.length>0
  &&advisory.sourceIds.every(id=>spot.sources?.some(source=>source.id===id))){
  return save({
   score:null,basis:'advisory',asOf,reviewedAt:advisory.checkedAt,sourceIds:[...advisory.sourceIds],
   reason:'The active water advisory recommends catch and release. Defer fishing for dinner until the issuing authority lifts that advice.',
  });
 }
 const override=ov;
 if(validSeasonalOverride(override)&&override.mealAdviceOnly!==true&&override.checkedAt<=asOf&&override.from<=asOf&&asOf<=override.through){
  return save({score:override.score,basis:'recent',reason:override.reason,asOf,reviewedAt:override.checkedAt,sourceIds:[...override.sourceIds],from:override.from,through:override.through});
 }
 if(seas!==undefined&&seas!==null){
  const profile=seas;
  if(!validSeasonality(profile))return save(unknown(asOf,'The monthly profile needs valid ratings and a review date.'));
  if(profile.reviewedAt>asOf)return save(unknown(asOf,'The monthly profile was reviewed after the selected date.',profile.reviewedAt));
  return save({score:profile.monthlyScores[Number(asOf.slice(5,7))-1],basis:'calendar',reason:profile.rationale,asOf,reviewedAt:profile.reviewedAt,sourceIds:[...profile.sourceIds]});
 }
 const checkedAt=spot.seasonalCheckedAt;
 const score=spot.scores?.seasonalProspects;
 if(!validSeasonDate(checkedAt))return save(unknown(asOf,'A monthly profile or dated seasonal assessment is needed.'));
 const age=dayNumber(asOf)-dayNumber(checkedAt);
 if(age<0)return save(unknown(asOf,'The seasonal assessment was checked after the selected date.',checkedAt));
 if(age>LEGACY_SEASONAL_MAX_AGE_DAYS)return save(unknown(asOf,'The dated seasonal assessment has expired. A monthly profile or fresh assessment is needed.',checkedAt));
 if(!validScore(score))return save(unknown(asOf,'The dated seasonal assessment has no valid rating.',checkedAt));
 return save({score,basis:'recent',reason:spot.scoreReasons?.seasonalProspects?.trim()||'A dated seasonal assessment is available for this period.',asOf,reviewedAt:checkedAt,sourceIds:[],from:checkedAt,through:dateAfter(checkedAt,LEGACY_SEASONAL_MAX_AGE_DAYS)});
}
