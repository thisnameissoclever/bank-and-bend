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

/** A passed schedule date remains a plan until a source confirms delivery. */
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

/** Keep upcoming plans and the last 60 days in view. With neither, keep the newest past row. Input order is preserved. */
export function splitStockingEvents(events:StockingEvent[],today:string):{shown:StockingEvent[];past:StockingEvent[]}{
 const cutoff=new Date(Date.parse(today+'T12:00:00Z')-60*86400000).toISOString().slice(0,10);
 const end=(e:StockingEvent)=>e.through??(e.datePrecision==='month'?new Date(Date.UTC(Number(e.date.slice(0,4)),Number(e.date.slice(5,7)),0)).toISOString().slice(0,10):e.date);
 const shown=events.filter(e=>end(e)>=cutoff),past=events.filter(e=>end(e)<cutoff);
 if(!shown.length&&past.length){
  const newest=past.reduce((a,b)=>b.date>a.date?b:a);
  return {shown:[newest],past:past.filter(e=>e!==newest)};
 }
 return {shown,past};
}

/** Readable dates for the stocking rows, such as "March 29 to April 2, 2027". */
export function stockingDateLabel(event:StockingEvent):string{
 const month=stockingMonthLabel(event);
 if(month)return month;
 const through=event.through??event.date;
 const format=(d:string,options:Intl.DateTimeFormatOptions)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{...options,timeZone:'UTC'});
 const full=(d:string)=>format(d,{month:'long',day:'numeric',year:'numeric'});
 if(through===event.date)return full(event.date);
 if(event.date.slice(0,4)!==through.slice(0,4))return full(event.date)+' to '+full(through);
 const start=format(event.date,{month:'long',day:'numeric'});
 return event.date.slice(0,7)===through.slice(0,7)?start+' to '+Number(through.slice(8,10))+', '+through.slice(0,4):start+' to '+full(through);
}

/** Say the count once when the size text only repeats it, as in "500 legal-size rainbow trout". */
export function stockingRowText(event:StockingEvent):string{
 const prefix=event.quantity===null?null:event.quantity.toLocaleString('en-US')+' ';
 return prefix&&event.size?.startsWith(prefix)&&/^[a-z]+(-[a-z]+)*$/i.test(event.size.slice(prefix.length))?event.size+' '+event.species:stockingEventText(event);
}

/** Sentences that apply to every stocking record and add nothing to one. */
export const GENERIC_STOCKING_SENTENCES:RegExp[]=[
 // Plans can change
 /^ODFW publishes (planned )?(stocking )?weeks\b.*$/,
 /^ODFW schedule weeks can move or be canceled\.$/,
 /^(A past schedule(d week| date)|A week in progress or a passed date)\b.*\bconfirm.*$/,
 /^(The (listed weeks and|dated) quantities are plans|Schedules are plans, including dates in the past)\.$/,
 /^(Dates and amounts may change|Delivery is unconfirmed|Delivery dates have not been announced)\.$/,
 /^(A completed delivery needs separate confirmation|No exact date is available for future annual-plan windows|Published month windows give no delivery day)\.$/,
 // A delivery is not a count of fish left
 /^(Completed release records give no count of|Release records do not count|Released fish are not a count of) fish remaining\.$/,
 /^(The latest recorded delivery is not an estimate of|The release (count|records) gives? no estimate of) (remaining fish|fish remaining).*$/,
 /^(Stocking descriptions are not proof of|(Delivery|Confirmed delivery|Stocking|Delivery records) do(es)? not establish) .*$/,
 /^(Plant counts measure the fish released|Small fish do not establish near-term keeper opportunity)\.$/,
 // Research bookkeeping
 /^(This is a search result, not proof that fish have never been stocked|No (matching ODFW )?stocking (row|entry) does not (prove|establish) .*)\.$/,
 /^(Resident fish and older stocking|Existing (resident-fish evidence|access and advisory restrictions|consumption and algae findings)) remains? separate( evidence)?\.$/,
 /^(Release counts cover one lake and must be counted once|The reservoir totals apply once across the listings|Check each access separately|Resident fish and catch at each access require separate evidence)\.$/,
 /^(ODFW water-specific schedule|ODFW lists this stocking week|Clackamas office row|ODFW leaves the office blank|ODFW gives no office for this row)\.$/,
 /^ODFW office: .*\.$/,
 /^ODFW planned stocking week; completion was not confirmed\b.*$/,
 /^Regional table entry retained as a plan\b.*$/
];

export function specificStockingNote(text:string):string{
 return text.split(/(?<=[.!?])(?=\s)/).filter(sentence=>!GENERIC_STOCKING_SENTENCES.some(pattern=>pattern.test(sentence.trim()))).join('').trim();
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
