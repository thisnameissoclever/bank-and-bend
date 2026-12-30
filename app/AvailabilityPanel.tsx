'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {interactiveAvailabilitySchema} from '../lib/availability';
import {
 availabilitySourceLabels,
 formatActiveSeasonalSummary,
 formatRecurringClosureWindow,
 formatTimedReopenSummary,
 previewRecurringClosureYears,
 type Availability,
 type CalendarAnchor,
 type DayOfWeek,
 type RecurringClosure,
} from '../lib/model';
import {
 MONTH_SHORT_LABELS,
 WEEKDAY_SHORT_LABELS,
 pacificDate,
 pacificInstant,
 pacificParts,
 shortDate,
 type WeekdayOccurrence,
} from '../lib/seasonality';

type StatusMode='available'|'timed'|'indefinite';
type BoundaryKind='fixed'|'anchor';
type ScheduleDraft={
 id:string;
 startKind:BoundaryKind;
 startMonthDay:string;
 startAnchor:CalendarAnchor;
 throughKind:BoundaryKind;
 throughMonthDay:string;
 throughAnchor:CalendarAnchor;
 wrapsYear?:boolean;
 daysOfWeek:DayOfWeek[];
 reason:string;
 internalNote:string;
 sourcesText:string;
 checkedAt:string;
 sourceIds?:string[];
};

const DEFAULT_START_ANCHOR:CalendarAnchor={month:4,weekday:6,occurrence:4,offsetDays:-1};
const DEFAULT_END_ANCHOR:CalendarAnchor={month:5,weekday:1,occurrence:'last',offsetDays:-3};
const ANCHOR_PRESETS:Array<{label:string;anchor:CalendarAnchor}>=[
 {label:'Fri before Memorial Day',anchor:{month:5,weekday:1,occurrence:'last',offsetDays:-3}},
 {label:'Thu before Memorial Day',anchor:{month:5,weekday:1,occurrence:'last',offsetDays:-4}},
 {label:'Day before Apr 4th Sat',anchor:{month:4,weekday:6,occurrence:4,offsetDays:-1}},
 {label:'2nd Wed in April',anchor:{month:4,weekday:3,occurrence:2}},
 {label:'Labor Day (1st Mon Sep)',anchor:{month:9,weekday:1,occurrence:1}},
 {label:'Thanksgiving (4th Thu)',anchor:{month:11,weekday:4,occurrence:4}},
];
const OCCURRENCE_OPTIONS:Array<{value:WeekdayOccurrence;label:string}>=[
 {value:1,label:'1st'},
 {value:2,label:'2nd'},
 {value:3,label:'3rd'},
 {value:4,label:'4th'},
 {value:'last',label:'Last'},
];

function nextDayIso(day:string):string{
 return new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);
}

function defaultModeFor(editableStatus:Availability):StatusMode{
 if(editableStatus.reactivateAt)return 'timed';
 if(editableStatus.active&&!editableStatus.inactiveFrom)return 'available';
 return 'indefinite';
}

function toScheduleDraft(period:RecurringClosure,index:number):ScheduleDraft{
 return {
  id:`sched-${index}-${period.checkedAt}`,
  startKind:period.startAnchor?'anchor':'fixed',
  startMonthDay:period.startMonthDay??'11-01',
  startAnchor:period.startAnchor?{...period.startAnchor}:{...DEFAULT_START_ANCHOR},
  throughKind:period.throughAnchor?'anchor':'fixed',
  throughMonthDay:period.throughMonthDay??'03-31',
  throughAnchor:period.throughAnchor?{...period.throughAnchor}:{...DEFAULT_END_ANCHOR},
  wrapsYear:period.wrapsYear,
  daysOfWeek:period.daysOfWeek?[...period.daysOfWeek]:[],
  reason:period.reason,
  internalNote:period.internalNote??'',
  sourcesText:(period.sourceUrls??[]).join('\n'),
  checkedAt:period.checkedAt,
  sourceIds:period.sourceIds?[...period.sourceIds]:undefined,
 };
}

function isSameMonthDistinctAnchor(item:ScheduleDraft):boolean{
 const startNominal=item.startKind==='anchor'?item.startAnchor.month:Number(item.startMonthDay.slice(0,2));
 const endNominal=item.throughKind==='anchor'?item.throughAnchor.month:Number(item.throughMonthDay.slice(0,2));
 return (item.startKind==='anchor'||item.throughKind==='anchor')&&startNominal===endNominal&&!(
  item.startKind==='anchor'&&item.throughKind==='anchor'&&
  item.startAnchor.month===item.throughAnchor.month&&
  item.startAnchor.weekday===item.throughAnchor.weekday&&
  item.startAnchor.occurrence===item.throughAnchor.occurrence&&
  (item.startAnchor.offsetDays??0)===(item.throughAnchor.offsetDays??0)
 );
}

function scheduleDraftToRecord(draft:ScheduleDraft,fallbackCheckedAt:string):RecurringClosure{
 const start=draft.startKind==='anchor'
  ?{startAnchor:{month:draft.startAnchor.month,weekday:draft.startAnchor.weekday,occurrence:draft.startAnchor.occurrence,...(draft.startAnchor.offsetDays?{offsetDays:draft.startAnchor.offsetDays}:{})}}
  :{startMonthDay:draft.startMonthDay.trim()};
 const end=draft.throughKind==='anchor'
  ?{throughAnchor:{month:draft.throughAnchor.month,weekday:draft.throughAnchor.weekday,occurrence:draft.throughAnchor.occurrence,...(draft.throughAnchor.offsetDays?{offsetDays:draft.throughAnchor.offsetDays}:{})}}
  :{throughMonthDay:draft.throughMonthDay.trim()};
 const sourceUrls=draft.sourcesText.split('\n').map(line=>line.trim()).filter(Boolean);
 return {
  ...start,
  ...end,
  ...(isSameMonthDistinctAnchor(draft)?{wrapsYear:Boolean(draft.wrapsYear)}:{}),
  ...(draft.daysOfWeek.length?{daysOfWeek:draft.daysOfWeek}:{}),
  reason:draft.reason.trim(),
  checkedAt:draft.checkedAt||fallbackCheckedAt,
  ...(draft.internalNote.trim()?{internalNote:draft.internalNote.trim()}:{}),
  ...(draft.sourceIds?.length?{sourceIds:draft.sourceIds}:{}),
  ...(sourceUrls.length?{sourceUrls}:{}),
 };
}

function resizeTextarea(el:HTMLTextAreaElement|null){
 if(!el)return;
 el.style.height='auto';
 el.style.height=`${el.scrollHeight+4}px`;
}

function AnchorEditor({
 value,
 onChange,
}:{
 value:CalendarAnchor;
 onChange:(next:CalendarAnchor)=>void;
}){
 const presetIndex=ANCHOR_PRESETS.findIndex(p=>
  p.anchor.month===value.month&&
  p.anchor.weekday===value.weekday&&
  p.anchor.occurrence===value.occurrence&&
  (p.anchor.offsetDays??0)===(value.offsetDays??0),
 );
 return (
  <div className="anchor-editor">
   <label className="field-label">
    <span>Quick-fill preset</span>
    <select
     aria-label="Quick-fill preset"
     value={presetIndex>=0?String(presetIndex):''}
     onChange={e=>{
      const picked=ANCHOR_PRESETS[Number(e.target.value)];
      if(picked)onChange({...picked.anchor});
     }}
    >
     <option value="">Custom weekday rule</option>
     {ANCHOR_PRESETS.map((preset,i)=><option key={preset.label} value={String(i)}>{preset.label}</option>)}
    </select>
   </label>
   <div className="anchor-grid">
    <label className="field-label">
     <span>Occurrence</span>
     <select
      value={String(value.occurrence)}
      onChange={e=>onChange({...value,occurrence:e.target.value==='last'?'last':Number(e.target.value) as 1|2|3|4})}
     >
      {OCCURRENCE_OPTIONS.map(opt=><option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
     </select>
    </label>
    <label className="field-label">
     <span>Weekday</span>
     <select
      value={String(value.weekday)}
      onChange={e=>onChange({...value,weekday:Number(e.target.value) as DayOfWeek})}
     >
      {WEEKDAY_SHORT_LABELS.map((day,idx)=><option key={day} value={String(idx)}>{day}</option>)}
     </select>
    </label>
    <label className="field-label">
     <span>Month</span>
     <select
      value={String(value.month)}
      onChange={e=>onChange({...value,month:Number(e.target.value) as CalendarAnchor['month']})}
     >
      {MONTH_SHORT_LABELS.map((month,idx)=><option key={month} value={String(idx+1)}>{month}</option>)}
     </select>
    </label>
    <label className="field-label">
     <span>Offset days</span>
     <input
      type="number"
      min={-7}
      max={7}
      step={1}
      value={value.offsetDays??0}
      onChange={e=>{
       const n=Number(e.target.value);
       onChange({...value,offsetDays:Number.isFinite(n)&&n!==0?Math.max(-7,Math.min(7,Math.trunc(n))):undefined});
      }}
     />
    </label>
   </div>
  </div>
 );
}

function sameScheduleRecord(a:RecurringClosure,b:RecurringClosure):boolean{
 return JSON.stringify(a)===JSON.stringify(b);
}

export default function AvailabilityPanel({
 status,
 editableStatus,
 canEdit,
 accessLocked=false,
 showInactiveReason=false,
 spotRecurringClosures=[],
 activeRecurringClosure=null,
 defaultActiveReason='',
 nowMs,
 editing:controlledEditing,
 onEditingChange,
 onSave,
}:{
 status:Availability;
 editableStatus:Availability;
 canEdit:boolean;
 accessLocked?:boolean;
 showInactiveReason?:boolean;
 spotRecurringClosures?:readonly RecurringClosure[];
 activeRecurringClosure?:RecurringClosure|null;
 defaultActiveReason?:string;
 nowMs?:number;
 editing?:boolean;
 onEditingChange?:(next:boolean)=>void;
 onSave:(status:Availability)=>Promise<Availability>;
}){
 const [localEditing,setLocalEditing]=useState(false);
 const editing=controlledEditing??localEditing;
 const setEditing=onEditingChange??setLocalEditing;
 const [mode,setMode]=useState<StatusMode>(()=>defaultModeFor(editableStatus));
 const [reactivateDate,setReactivateDate]=useState('');
 const [reactivateTime,setReactivateTime]=useState('08:00');
 const [inactiveFrom,setInactiveFrom]=useState('');
 const [reason,setReason]=useState(editableStatus.reason);
 const [activeReason,setActiveReason]=useState(editableStatus.activeReason??defaultActiveReason);
 const [internalNote,setInternalNote]=useState(editableStatus.internalNote??'');
 const [checkedAt,setCheckedAt]=useState(editableStatus.checkedAt);
 const [nextReviewAt,setNextReviewAt]=useState(editableStatus.nextReviewAt??'');
 const [sourcesText,setSourcesText]=useState(editableStatus.sourceUrls.join('\n'));
 const [schedules,setSchedules]=useState<ScheduleDraft[]>([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [isError,setIsError]=useState(false);
 const formRef=useRef<HTMLDivElement>(null);

 const currentMs=nowMs??Date.now();
 const today=pacificDate(new Date(currentMs));
 const currentYear=Number(today.slice(0,4))||2026;
 const previewYears=useMemo(()=>[currentYear,currentYear+1,currentYear+2],[currentYear]);

 useEffect(()=>{
  if(!editing)return;
  formRef.current?.querySelectorAll('textarea').forEach(el=>resizeTextarea(el));
 },[editing,mode,inactiveFrom,schedules.length]);

 function beginEdit(){
  const todayStr=pacificDate(new Date(nowMs??Date.now()));
  const nextMode:StatusMode=accessLocked&&!editableStatus.reactivateAt?'indefinite':defaultModeFor(editableStatus);
  const parts=pacificParts(editableStatus.reactivateAt);
  const isLegacyFutureOpen=Boolean(editableStatus.active&&editableStatus.inactiveFrom&&editableStatus.inactiveFrom>todayStr&&!editableStatus.activeReason);
  setMode(nextMode);
  setReactivateDate(parts?.date??nextDayIso(todayStr));
  setReactivateTime(parts?.time??'08:00');
  setInactiveFrom(editableStatus.inactiveFrom??'');
  setReason(isLegacyFutureOpen?'':editableStatus.reason);
  setActiveReason(editableStatus.activeReason??(editableStatus.active?editableStatus.reason:defaultActiveReason));
  setInternalNote(editableStatus.internalNote??'');
  setCheckedAt(todayStr);
  setNextReviewAt(editableStatus.nextReviewAt??'');
  setSourcesText(editableStatus.sourceUrls.join('\n'));
  setSchedules((editableStatus.closureSchedules??[]).map((period,i)=>toScheduleDraft(period,i)));
  setMessage('');
  setIsError(false);
  setEditing(true);
 }

 const nextEditRef=useRef(beginEdit);
 nextEditRef.current=beginEdit;
 const prevEditingRef=useRef(false);
 useEffect(()=>{
  if(controlledEditing&&!prevEditingRef.current)nextEditRef.current();
  prevEditingRef.current=Boolean(controlledEditing);
 },[controlledEditing]);

 function switchMode(nextMode:StatusMode){
  if(accessLocked&&nextMode!=='indefinite')return;
  setMode(nextMode);
  if(nextMode==='timed'){
   if(!reactivateDate)setReactivateDate(nextDayIso(today));
   if(!reactivateTime)setReactivateTime('08:00');
   if(!activeReason.trim()&&defaultActiveReason.trim())setActiveReason(defaultActiveReason);
  }
  setMessage('');
  setIsError(false);
 }

 const futureIndefiniteOpen=!accessLocked&&mode==='indefinite'&&inactiveFrom.trim()>today;
 const editorBannerOpen=mode==='available'||futureIndefiniteOpen;

 const candidate=useMemo(()=>{
  const sourceUrls=sourcesText.split('\n').map(line=>line.trim()).filter(Boolean);
  const closureSchedules=schedules.map(item=>scheduleDraftToRecord(item,checkedAt||today));
  let reactivateAt:string|undefined;
  if(mode==='timed'&&reactivateDate){
   try{
    reactivateAt=pacificInstant(reactivateDate,reactivateTime||'00:00');
   }catch{
    reactivateAt='invalid';
   }
  }
  const active=mode==='available'||futureIndefiniteOpen;
  const payload:Record<string,unknown>={
   active,
   reason:reason.trim(),
   checkedAt:checkedAt||today,
   sourceUrls,
  };
  if(nextReviewAt.trim())payload.nextReviewAt=nextReviewAt.trim();
  if(mode==='timed')payload.reactivateAt=reactivateAt??'';
  if(mode==='indefinite'&&inactiveFrom.trim())payload.inactiveFrom=inactiveFrom.trim();
  if((mode==='timed'||futureIndefiniteOpen)&&activeReason.trim())payload.activeReason=activeReason.trim();
  if(mode!=='available'&&internalNote.trim())payload.internalNote=internalNote.trim();
  if(closureSchedules.length>0)payload.closureSchedules=closureSchedules;
  return payload;
 },[activeReason,checkedAt,futureIndefiniteOpen,inactiveFrom,internalNote,mode,nextReviewAt,reactivateDate,reactivateTime,reason,schedules,sourcesText,today]);

 const validationError=useMemo(()=>{
  if(accessLocked&&mode!=='indefinite'){
   return 'A corrected parking-to-bank access review is required before this spot can become available or scheduled to reopen.';
  }
  if(accessLocked&&mode==='indefinite'&&inactiveFrom.trim()>today){
   return 'A corrected parking-to-bank access review is required before scheduling a future closure on an open spot.';
  }
  if(mode==='timed'&&!reactivateDate.trim()){
   return 'Choose a Pacific reactivation date.';
  }
  if(futureIndefiniteOpen&&activeReason.trim().length<3){
   return 'Add an open-access note (at least 3 characters) to show visitors before the closure start date.';
  }
  const parsed=interactiveAvailabilitySchema.safeParse(candidate);
  if(!parsed.success)return parsed.error.issues[0]?.message??'Check the fields below before saving.';
  return null;
 },[accessLocked,activeReason,candidate,futureIndefiniteOpen,inactiveFrom,mode,reactivateDate,today]);

 async function save(){
  if(validationError){
   setIsError(true);
   setMessage(validationError);
   return;
  }
  setBusy(true);
  setMessage('');
  setIsError(false);
  try{
   const parsed=interactiveAvailabilitySchema.parse(candidate);
   await onSave({...parsed,revision:editableStatus.revision});
   setEditing(false);
   setMessage('Availability saved.');
  }catch(e){
   setIsError(true);
   setMessage(e instanceof Error?e.message:'Could not save availability.');
  }finally{
   setBusy(false);
  }
 }

 const sourceLabels=availabilitySourceLabels(status.sourceUrls);
 const configuredRecurring=useMemo(()=>[
  ...(editableStatus.closureSchedules??[]),
  ...spotRecurringClosures,
 ],[editableStatus.closureSchedules,spotRecurringClosures]);
 const timedReopenText=!status.active&&!activeRecurringClosure
  ?formatTimedReopenSummary(status.reactivateAt,configuredRecurring,currentMs,today)
  :null;
 const nonActiveRecurring=useMemo(
  ()=>configuredRecurring.filter(period=>!activeRecurringClosure||!sameScheduleRecord(period,activeRecurringClosure)),
  [activeRecurringClosure,configuredRecurring],
 );

 function updateSchedule(id:string,patch:Partial<ScheduleDraft>){
  setSchedules(prev=>prev.map(item=>item.id===id?{...item,...patch}:item));
 }

 function toggleWeekday(id:string,day:DayOfWeek){
  setSchedules(prev=>prev.map(item=>{
   if(item.id!==id)return item;
   const exists=item.daysOfWeek.includes(day);
   const next=exists?item.daysOfWeek.filter(d=>d!==day):[...item.daysOfWeek,day].sort((a,b)=>a-b);
   return {...item,daysOfWeek:next};
  }));
 }

 function addSchedule(){
  setSchedules(prev=>[...prev,{
   id:`sched-new-${Date.now()}-${prev.length}`,
   startKind:'fixed',
   startMonthDay:'11-01',
   startAnchor:{...DEFAULT_START_ANCHOR},
   throughKind:'fixed',
   throughMonthDay:'03-31',
   throughAnchor:{...DEFAULT_END_ANCHOR},
   daysOfWeek:[],
   reason:'',
   internalNote:'',
   sourcesText:sourcesText.split('\n').map(x=>x.trim()).filter(Boolean)[0]??'',
   checkedAt:checkedAt||today,
  }]);
 }

 return (
  <div className="availability-wrap">
   <section className={'availability-panel '+((editing?editorBannerOpen:status.active)?'':'is-inactive')} aria-label="Location availability">
    <div className="availability-heading">
     <b>
      {editing
       ?(futureIndefiniteOpen?`Available until ${shortDate(inactiveFrom,today)}`:(mode==='available'?'Available':'Unavailable'))
       :(status.active?'Available':'Unavailable')}
     </b>
     {canEdit&&!editing&&!onEditingChange&&(
      <button type="button" className="availability-edit-btn" onClick={beginEdit}>Edit availability</button>
     )}
    </div>

    {!editing&&(
     <>
      {/* On Explore, an unavailable spot shows its reason once above the tabs; /admin opts in to show it inline. */}
      {(status.active||showInactiveReason)&&<p className="availability-reason">{status.reason}</p>}
      {activeRecurringClosure&&(
       <p className="availability-reopens">
        Seasonal closure: {formatActiveSeasonalSummary(activeRecurringClosure,today)}
       </p>
      )}
      {timedReopenText&&(
       <p className="availability-reopens">
        {timedReopenText.replace(' a.m. PT','\u00a0a.m.\u00a0PT').replace(' p.m. PT','\u00a0p.m.\u00a0PT')}
       </p>
      )}
      <small>
       Last checked {shortDate(status.checkedAt,today)}
       {status.active&&status.inactiveFrom&&status.inactiveFrom>today?' · Closes '+shortDate(status.inactiveFrom,today):''}
       {!status.active&&status.inactiveFrom&&status.inactiveFrom<=today?' · Unavailable from '+shortDate(status.inactiveFrom,today):''}
       {canEdit&&status.nextReviewAt?' · Review due '+shortDate(status.nextReviewAt,today):''}
      </small>
      {status.sourceUrls.length>0&&(
       <div className="availability-sources">
        {showInactiveReason&&<span className="availability-sources-label">Sources:</span>}
        {status.sourceUrls.map((url,i)=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{sourceLabels[i]}</a>)}
       </div>
      )}
      {canEdit&&status.internalNote&&(
       <div className="availability-internal-card">
        <h3>Internal reviewer note</h3>
        <p>{status.internalNote}</p>
       </div>
      )}
     </>
    )}

    {editing&&(
     <div ref={formRef} className="journal-form availability-form">
      <fieldset className="availability-mode-group">
       <legend>Status</legend>
       <div className="availability-radio-grid">
        {([
         ['available','Available outside scheduled closures'],
         ['timed','Deactivated until date & time'],
         ['indefinite','Deactivated indefinitely'],
        ] as const).map(([value,label])=>(
         <label
          key={value}
          className={'availability-radio-option '+(mode===value?'selected':'')+(accessLocked&&value!=='indefinite'?' is-disabled':'')}
         >
          <input
           type="radio"
           name="availability-status-mode"
           value={value}
           disabled={accessLocked&&value!=='indefinite'}
           checked={mode===value}
           onChange={()=>switchMode(value)}
          />
          <span>{label}</span>
         </label>
        ))}
       </div>
      </fieldset>
      {accessLocked&&<p className="field-help">A corrected parking-to-bank access review is required before this location can become available or scheduled to reopen.</p>}

      {mode==='timed'&&(
       <div className="availability-dates">
        <label className="field-label">
         Reactivate date (Pacific)
         <input type="date" value={reactivateDate} onChange={e=>setReactivateDate(e.target.value)}/>
        </label>
        <label className="field-label">
         Reactivate time (Pacific)
         <input type="time" value={reactivateTime} onChange={e=>setReactivateTime(e.target.value)}/>
        </label>
       </div>
      )}

      {mode==='indefinite'&&(
       <label className="field-label">
        Closure start date (optional, Pacific)
        <input type="date" value={inactiveFrom} onChange={e=>setInactiveFrom(e.target.value)}/>
        <span className="field-help">Leave blank if already closed, or pick a future Pacific date (12:00 a.m. PT) when the closure begins.</span>
       </label>
      )}

      {futureIndefiniteOpen&&(
       <label className="field-label">
        Open-access note before closure starts (shown to visitors)
        <textarea rows={3} maxLength={1600} value={activeReason} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>setActiveReason(e.target.value)} placeholder="Describe current open access before the closure date."/>
       </label>
      )}

      <label className="field-label">
       {mode==='available'
        ?'Open-access note (shown to visitors)'
        :futureIndefiniteOpen
         ?`Closure reason once closed (shown to visitors from ${shortDate(inactiveFrom,today)})`
         :'Closure reason (shown to visitors)'}
       <textarea rows={3} maxLength={1600} value={reason} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>setReason(e.target.value)} placeholder={mode==='available'?'What makes this bank open for access?':'What makes this bank unavailable?'}/>
      </label>

      {mode==='timed'&&(
       <label className="field-label">
        Open-access note once reopened (shown to visitors)
        <textarea rows={3} maxLength={1600} value={activeReason} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>setActiveReason(e.target.value)} placeholder="Note shown after reactivation so stale closure wording never appears."/>
       </label>
      )}

      {mode!=='available'&&(
       <label className="field-label">
        Internal reviewer note (required)
        <textarea className="tall-note" rows={4} maxLength={2000} value={internalNote} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>setInternalNote(e.target.value)} placeholder="Why closed, source or rule citation, and the exact page to recheck."/>
        <span className="field-help">Explain why this closure applies, name the source or rule, and say where to recheck.</span>
       </label>
      )}

      <div className="availability-subsection">
       <h3>Verification &amp; sources</h3>
       <div className="availability-dates">
        <label className="field-label">
         Checked date (Pacific)
         <input type="date" value={checkedAt} onChange={e=>setCheckedAt(e.target.value)}/>
        </label>
        <label className="field-label">
         Review due date (Pacific)
         <input type="date" value={nextReviewAt} onChange={e=>setNextReviewAt(e.target.value)}/>
        </label>
       </div>
       <label className="field-label">
        Sources (one URL per line)
        <textarea rows={3} value={sourcesText} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>setSourcesText(e.target.value)} placeholder="https://example.gov/park-alerts"/>
       </label>
      </div>

      <div className="availability-subsection">
       <div className="availability-schedules-header">
        <div>
         <h3>Recurring seasonal closures</h3>
         <p className="field-help">Full Pacific calendar days only; keep daily dusk or overnight park hours in the spot&apos;s general access notes.</p>
        </div>
        <button type="button" className="availability-secondary-btn" onClick={addSchedule}>Add recurring closure</button>
       </div>

       {schedules.map(item=>{
        const previewRecord=scheduleDraftToRecord(item,checkedAt||today);
        const sameMonthAnchor=isSameMonthDistinctAnchor(item);
        return (
         <div key={item.id} className="availability-schedule-card">
          <div className="availability-schedule-head">
           <strong>Seasonal closure</strong>
           <button type="button" className="availability-danger-btn" onClick={()=>setSchedules(prev=>prev.filter(x=>x.id!==item.id))}>Remove</button>
          </div>
          <div className="availability-dates">
           <div className="availability-boundary">
            <strong className="boundary-title">Start of closure</strong>
            <label className="field-label">
             Start type
             <select value={item.startKind} onChange={e=>updateSchedule(item.id,{startKind:e.target.value as BoundaryKind})}>
              <option value="fixed">Fixed date (MM-DD)</option>
              <option value="anchor">Floating weekday</option>
             </select>
            </label>
            {item.startKind==='fixed'?(
             <label className="field-label">
              Start (MM-DD, Pacific)
              <input type="text" inputMode="numeric" placeholder="11-01" value={item.startMonthDay} onChange={e=>updateSchedule(item.id,{startMonthDay:e.target.value})}/>
             </label>
            ):(
             <AnchorEditor value={item.startAnchor} onChange={startAnchor=>updateSchedule(item.id,{startAnchor})}/>
            )}
           </div>
           <div className="availability-boundary">
            <strong className="boundary-title">End of closure</strong>
            <label className="field-label">
             End type
             <select value={item.throughKind} onChange={e=>updateSchedule(item.id,{throughKind:e.target.value as BoundaryKind})}>
              <option value="fixed">Fixed date (MM-DD)</option>
              <option value="anchor">Floating weekday</option>
             </select>
            </label>
            {item.throughKind==='fixed'?(
             <label className="field-label">
              Through (MM-DD, Pacific)
              <input type="text" inputMode="numeric" placeholder="03-31" value={item.throughMonthDay} onChange={e=>updateSchedule(item.id,{throughMonthDay:e.target.value})}/>
             </label>
            ):(
             <AnchorEditor value={item.throughAnchor} onChange={throughAnchor=>updateSchedule(item.id,{throughAnchor})}/>
            )}
           </div>
          </div>

          {sameMonthAnchor&&(
           <label className="journal-toggle">
            <span>Wraps across New Year&apos;s Day</span>
            <input type="checkbox" checked={Boolean(item.wrapsYear)} onChange={e=>updateSchedule(item.id,{wrapsYear:e.target.checked})}/>
           </label>
          )}

          <p className="field-help availability-preview">
           Resolved dates: {previewRecurringClosureYears(previewRecord,previewYears)}
          </p>

          <div className="field-label">
           <span>Days of week (optional; leave unchecked for every day)</span>
           <div className="availability-weekday-row">
            {WEEKDAY_SHORT_LABELS.map((day,idx)=>(
             <label key={day} className="availability-weekday-chip">
              <input type="checkbox" checked={item.daysOfWeek.includes(idx as DayOfWeek)} onChange={()=>toggleWeekday(item.id,idx as DayOfWeek)}/>
              {day}
             </label>
            ))}
           </div>
          </div>

          <label className="field-label">
           Closure reason (shown to visitors)
           <textarea rows={3} maxLength={1600} value={item.reason} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>updateSchedule(item.id,{reason:e.target.value})}/>
          </label>
          <label className="field-label">
           Internal reviewer note (required)
           <textarea className="tall-note" rows={4} maxLength={2000} value={item.internalNote} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>updateSchedule(item.id,{internalNote:e.target.value})}/>
           <span className="field-help">Note where to confirm this annual schedule.</span>
          </label>
          <label className="field-label">
           Sources (one URL per line)
           <textarea rows={3} value={item.sourcesText} onInput={e=>resizeTextarea(e.currentTarget)} onChange={e=>updateSchedule(item.id,{sourcesText:e.target.value})}/>
          </label>
         </div>
        );
       })}
      </div>

      {validationError&&<p className="availability-validation-error" role="status">{validationError}</p>}

      <div className="availability-form-actions">
       <button type="button" className="primary-button" disabled={busy||Boolean(validationError)} onClick={()=>void save()}>{busy?'Saving…':'Save availability'}</button>
       <button type="button" className="availability-secondary-btn" disabled={busy} onClick={()=>{setEditing(false);setMessage('');setIsError(false)}}>Cancel</button>
      </div>
     </div>
    )}

    {message&&<p className={isError?'availability-validation-error':'availability-save-msg'} role="status">{message}</p>}
   </section>

   {canEdit&&!editing&&nonActiveRecurring.length>0&&(
    <section className="availability-internal-card availability-recurring-summary" aria-label="Recurring seasonal closures">
     <h3>Recurring seasonal closures</h3>
     {nonActiveRecurring.map((period,index)=>{
      const urls=period.sourceUrls??[];
      const labels=availabilitySourceLabels(urls);
      return (
       <div key={index} className="availability-recurring-item">
        <p><strong>Window:</strong> {formatRecurringClosureWindow(period)}</p>
        <p><strong>Resolved dates:</strong> {previewRecurringClosureYears(period,previewYears)}</p>
        <p><strong>Visitor text:</strong> {period.reason}</p>
        {period.internalNote&&<p><strong>Internal reviewer note:</strong> {period.internalNote}</p>}
        {urls.length>0&&(
         <div className="availability-sources">
          <span className="availability-sources-label">Closure sources:</span>
          {urls.map((url,i)=><a key={url} href={url} target="_blank" rel="noopener noreferrer">{labels[i]}</a>)}
         </div>
        )}
       </div>
      );
     })}
    </section>
   )}
  </div>
 );
}
