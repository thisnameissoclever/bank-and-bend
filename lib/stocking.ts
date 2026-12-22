export type StockingEvent={
 date:string;
 through?:string;
 datePrecision?:'month';
 status:'confirmed'|'scheduled';
 species:string;
 quantity:number|null;
 size:string|null;
 fishPerPound?:number;
 lifeStage?:string;
 sourceIds:string[];
 notes?:string;
 /** Legacy: the releasing hatchery on some older WDFW records. The app does not read it. */
 hatchery?:string;
};
export type StockingReview={
 waterbody:string;
 status:'confirmed-record'|'schedule-only'|'no-record'|'discontinued'|'private-managed'|'unavailable';
 summary:string;
 limitation?:string;
 checkedAt:string;
 nextReviewAt:string;
 sourceIds:string[];
 events:StockingEvent[];
};

/**
 * The label for the stored status. A passed plan keeps its stored `scheduled` status, so it reads "Scheduled" here;
 * the stocking summary in lib/stocking-display.ts treats it as delivered on its window's last day.
 */
export function stockingEventLabel(event:StockingEvent):string{
 return event.status==='confirmed'?'Confirmed delivery':'Scheduled';
}

export function stockingQuantityText(event:StockingEvent,species=event.species):string{
 return event.quantity===null?species.charAt(0).toUpperCase()+species.slice(1)+' · Quantity not reported':event.quantity.toLocaleString('en-US')+' '+species;
}

export function stockingEventText(event:StockingEvent):string{
 return stockingQuantityText(event)+(event.size?' · '+event.size:'');
}

export function stockingMonthLabel(event:StockingEvent,month:'long'|'short'='long'):string|null{
 if(event.datePrecision!=='month')return null;
 return new Date(event.date+'T12:00:00Z').toLocaleDateString('en-US',{month,...(month==='long'?{year:'numeric' as const}:{}),timeZone:'UTC'});
}

/** Preserve the range reported for a confirmed delivery when its day is unknown. */
export function stockingWindowLabel(event:StockingEvent,compact=false):string|null{
 const month=stockingMonthLabel(event,compact?'short':'long');
 if(month||event.status!=='confirmed'||!event.through||event.through===event.date)return month;
 const start=new Date(event.date+'T12:00:00Z'), end=new Date(event.through+'T12:00:00Z');
 const format=(date:Date,options:Intl.DateTimeFormatOptions)=>date.toLocaleDateString('en-US',{...options,timeZone:'UTC'});
 const sameMonth=event.date.slice(0,7)===event.through.slice(0,7);
 const sameYear=event.date.slice(0,4)===event.through.slice(0,4);
 const startLabel=format(start,{month:compact?'numeric':'short',day:'numeric',...(!sameYear?{year:'numeric' as const}:{})});
 const endLabel=format(end,{...(!sameMonth?{month:compact?'numeric' as const:'short' as const}:{}),day:'numeric'});
 const year=compact&&sameYear?'':', '+event.through.slice(0,4);
 return startLabel+(compact?'-':' to ')+endLabel+year;
}

/** Show upcoming plans first, then recent delivered or past planned events. */
export function sortedStockingEvents(events:StockingEvent[],today:string):StockingEvent[]{
 return [...events].sort((a,b)=>{
  const upcoming=(event:StockingEvent)=>event.status==='scheduled'&&(event.through??event.date)>=today;
  const au=upcoming(a),bu=upcoming(b);
  if(au!==bu)return au?-1:1;
  return au?a.date.localeCompare(b.date):b.date.localeCompare(a.date);
 });
}
