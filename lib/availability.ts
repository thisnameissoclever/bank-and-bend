import {z} from 'zod';
import {pacificStartOfDayMs,parseReactivateAtMs,resolveCalendarAnchor,resolveMonthDayInYear,toPacificDay,validMonthDay,validOffsetTimestamp,validSeasonDate} from './seasonality.ts';
import type {DayOfWeek} from './model.ts';

const emptyToUndefined=(value:unknown)=>value===null||(typeof value==='string'&&value.trim()==='')?undefined:value;
function stripUndefined<T extends Record<string,unknown>>(value:T):T{
 return Object.fromEntries(Object.entries(value).filter(([,entry])=>entry!==undefined)) as T;
}
const calendarDate=z.string().refine(validSeasonDate,'Use a valid date in YYYY-MM-DD format.');
const dateValue=z.string().refine(value=>validSeasonDate(value)||validOffsetTimestamp(value),'Use a valid date or timestamp with timezone offset.');
const sourceUrl=z.string().url().max(2000).refine(value=>{
 try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
},'Use a public HTTP or HTTPS source URL.');
const monthDay=z.string().refine(validMonthDay,'Use a valid recurring date in MM-DD format.');
const monthNumber=z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5),z.literal(6),z.literal(7),z.literal(8),z.literal(9),z.literal(10),z.literal(11),z.literal(12)]);
const dayOfWeek=z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5),z.literal(6)]);
export const calendarAnchorSchema=z.object({
 month:monthNumber,
 weekday:dayOfWeek,
 occurrence:z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal('last')]),
 offsetDays:z.number().int().min(-7).max(7).optional(),
}).strict().transform(stripUndefined);
function anchorsEqual(a:z.infer<typeof calendarAnchorSchema>,b:z.infer<typeof calendarAnchorSchema>){
 return a.month===b.month&&a.weekday===b.weekday&&a.occurrence===b.occurrence&&(a.offsetDays??0)===(b.offsetDays??0);
}
export const recurringClosureSchema=z.object({
 startMonthDay:monthDay.optional(),
 startAnchor:calendarAnchorSchema.optional(),
 throughMonthDay:monthDay.optional(),
 throughAnchor:calendarAnchorSchema.optional(),
 wrapsYear:z.boolean().optional(),
 daysOfWeek:z.array(dayOfWeek).min(1).max(7).transform(days=>[...new Set(days)].sort((a,b)=>a-b) as DayOfWeek[]).optional(),
 reason:z.string().trim().min(3).max(1600),
 checkedAt:dateValue,
 internalNote:z.preprocess(emptyToUndefined,z.string().trim().min(3).max(2000).optional()),
 sourceIds:z.array(z.string().trim().min(1).max(160)).max(20).optional(),
 sourceUrls:z.array(sourceUrl).max(20).optional(),
}).strict().superRefine((value,ctx)=>{
 const hasStartMd=value.startMonthDay!==undefined,hasStartAnchor=value.startAnchor!==undefined;
 const hasThroughMd=value.throughMonthDay!==undefined,hasThroughAnchor=value.throughAnchor!==undefined;
 if(hasStartMd===hasStartAnchor){
  ctx.addIssue({code:'custom',message:'Provide either startMonthDay or startAnchor (not both).',path:['startMonthDay']});
 }
 if(hasThroughMd===hasThroughAnchor){
  ctx.addIssue({code:'custom',message:'Provide either throughMonthDay or throughAnchor (not both).',path:['throughMonthDay']});
 }
 if(hasStartMd!==hasStartAnchor&&hasThroughMd!==hasThroughAnchor){
  const startMonth=value.startAnchor?value.startAnchor.month:Number(value.startMonthDay!.slice(0,2));
  const throughMonth=value.throughAnchor?value.throughAnchor.month:Number(value.throughMonthDay!.slice(0,2));
  const sameSingleAnchor=Boolean(value.startAnchor&&value.throughAnchor&&anchorsEqual(value.startAnchor,value.throughAnchor));
  if((hasStartAnchor||hasThroughAnchor)&&startMonth===throughMonth&&value.wrapsYear===undefined&&!sameSingleAnchor){
   ctx.addIssue({code:'custom',message:'Set wrapsYear when a same-month recurring closure uses a floating weekday anchor.',path:['wrapsYear']});
  }
  if(sameSingleAnchor&&value.daysOfWeek?.length){
   const resolvedDow=((value.startAnchor!.weekday+(value.startAnchor!.offsetDays??0))%7+7)%7;
   if(!value.daysOfWeek.includes(resolvedDow as DayOfWeek)){
    ctx.addIssue({code:'custom',message:'daysOfWeek excludes the weekday resolved by this single-day anchor.',path:['daysOfWeek']});
   }
  }
  const boundariesValid=(!value.startMonthDay||validMonthDay(value.startMonthDay))&&(!value.throughMonthDay||validMonthDay(value.throughMonthDay));
  if(boundariesValid){
   const wraps=typeof value.wrapsYear==='boolean'
    ?value.wrapsYear
    :(value.startMonthDay&&value.throughMonthDay?value.startMonthDay>value.throughMonthDay:startMonth>throughMonth);
   const sampleYears=[2026,2027,2028,2029];
   const hasValidWindow=sampleYears.some(year=>{
    const from=value.startAnchor?resolveCalendarAnchor(value.startAnchor,year):resolveMonthDayInYear(value.startMonthDay!,year,'start');
    const endYear=wraps?year+1:year;
    const through=value.throughAnchor?resolveCalendarAnchor(value.throughAnchor,endYear):resolveMonthDayInYear(value.throughMonthDay!,endYear,'through');
    return from<=through;
   });
   if(!hasValidWindow){
    ctx.addIssue({code:'custom',message:'The recurring closure start date falls after its end date; enable year wrap-around or correct the dates.',path:['throughMonthDay']});
   }
  }
 }
}).transform(stripUndefined);
export const availabilitySchema=z.object({
 active:z.boolean(),
 reason:z.string().trim().min(3).max(1600),
 activeReason:z.preprocess(emptyToUndefined,z.string().trim().min(3).max(1600).optional()),
 checkedAt:dateValue,
 nextReviewAt:z.preprocess(emptyToUndefined,dateValue.optional()),
 inactiveFrom:z.preprocess(emptyToUndefined,calendarDate.optional()),
 reactivateAt:z.preprocess(emptyToUndefined,dateValue.optional()),
 closureSchedules:z.array(recurringClosureSchema).max(24).optional(),
 internalNote:z.preprocess(emptyToUndefined,z.string().trim().min(3).max(2000).optional()),
 sourceUrls:z.array(sourceUrl).max(20),
}).strict().superRefine((value,ctx)=>{
 if(value.nextReviewAt){
  const checkedDay=toPacificDay(value.checkedAt),nextDay=toPacificDay(value.nextReviewAt);
  const sameDayTimestamps=checkedDay===nextDay&&!validSeasonDate(value.checkedAt)&&!validSeasonDate(value.nextReviewAt);
  if(nextDay<checkedDay||(sameDayTimestamps&&Date.parse(value.nextReviewAt)<Date.parse(value.checkedAt))){
   ctx.addIssue({code:'custom',message:'The next review must be on or after the checked date.',path:['nextReviewAt']});
  }
 }
 if(value.active&&value.reactivateAt!==undefined){
  ctx.addIssue({code:'custom',message:'Clear reactivateAt when setting a spot to available.',path:['reactivateAt']});
 }
 if(value.inactiveFrom!==undefined&&value.reactivateAt!==undefined){
  const reactivateMs=parseReactivateAtMs(value.reactivateAt);
  if(reactivateMs!==null&&reactivateMs<=pacificStartOfDayMs(value.inactiveFrom)){
   ctx.addIssue({code:'custom',message:'reactivateAt must be after inactiveFrom.',path:['reactivateAt']});
  }
 }
}).transform(stripUndefined);
export const interactiveAvailabilitySchema=availabilitySchema.superRefine((value,ctx)=>{
 if(!value.active||value.reactivateAt!==undefined||value.inactiveFrom!==undefined){
  if(!value.internalNote||value.internalNote.trim().length<10){
   ctx.addIssue({code:'custom',message:'Add an internal reviewer note (at least 10 characters) explaining why closed, the source or rule, and where to recheck.',path:['internalNote']});
  }
 }
 if(value.reactivateAt!==undefined){
  const checkedMs=validSeasonDate(value.checkedAt)?pacificStartOfDayMs(value.checkedAt):Date.parse(value.checkedAt);
  const reactivateMs=parseReactivateAtMs(value.reactivateAt);
  if(reactivateMs===null||reactivateMs<=checkedMs){
   ctx.addIssue({code:'custom',message:'reactivateAt must be after the checked date and time.',path:['reactivateAt']});
  }
 }
 (value.closureSchedules??[]).forEach((schedule,index)=>{
  if(!schedule.internalNote||schedule.internalNote.trim().length<10){
   ctx.addIssue({code:'custom',message:'Each recurring closure requires an internal reviewer note (at least 10 characters).',path:['closureSchedules',index,'internalNote']});
  }
 });
});
export type AvailabilityInput=z.infer<typeof availabilitySchema>;
export type Availability=AvailabilityInput&{revision:number};
export type AvailabilityRecords=Record<string,Availability>;
export const availabilityWriteSchema=z.object({spotId:z.string().min(1).max(160),expectedRevision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER-1),availability:availabilitySchema}).strict();
export const interactiveAvailabilityWriteSchema=z.object({spotId:z.string().min(1).max(160),expectedRevision:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER-1),availability:interactiveAvailabilitySchema}).strict();
export function canEditAvailability(userId:string|null|undefined,editorId:string|null|undefined):boolean{
 return !!userId&&!!editorId?.trim()&&userId===editorId;
}
export class AvailabilityPermissionError extends Error{
 constructor(){super('Only the site owner can change location availability.');this.name='AvailabilityPermissionError';}
}
export function requireAvailabilityEditor(userId:string|null|undefined,editorId:string|null|undefined):asserts userId is string{
 if(!canEditAvailability(userId,editorId))throw new AvailabilityPermissionError();
}
