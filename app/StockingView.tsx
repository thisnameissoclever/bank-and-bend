'use client';
import {memo} from 'react';
import {CheckCircle2,Clock,CalendarDays,MapPin} from 'lucide-react';
import type {Spot,JournalRecord} from '../lib/model';
import {overall,color,scoreInk,formatScore,availabilityFor,type ScoreWeights} from '../lib/model';
import {stockingSummary,stockingRecency,stockingSpecies,type StockingOptions,type StockingSize} from '../lib/stocking-view';
import {ASSUMED_MARKER,stockingDateText,stockingPlanDateText,stockingWrapText,type StockingDisplayRow} from '../lib/stocking-display';
import FavoriteButton from './FavoriteButton';

function StockingChoices({label,value,options,onChange}:{label:string;value:string[];options:{value:string;label:string}[];onChange:(values:string[])=>void}){
 const selected=options.filter(o=>value.includes(o.value));
 return <details className="stocking-choice"><summary>{selected.length===1?selected[0].label:selected.length?`${label}: ${selected.length}`:`${label}: Any`}</summary><fieldset><legend>{label}</legend><button onClick={()=>onChange([])}>Any</button>{options.map(o=><label key={o.value}><input type="checkbox" checked={value.includes(o.value)} onChange={()=>onChange(value.includes(o.value)?value.filter(v=>v!==o.value):[...value,o.value])}/>{o.label}</label>)}</fieldset></details>;
}
export function StockingControls({value,onChange,species}:{value:StockingOptions;onChange:(patch:Partial<StockingOptions>)=>void;species:string[]}){
 return <div className="stocking-controls"><label>Stocked within<select aria-label="Stocked within" value={value.days} onChange={e=>onChange({days:Number(e.target.value)})}>{[0,7,14,30,60,90,180,365].map(n=><option key={n} value={n}>{n?`${n} days`:'Any time'}</option>)}</select></label><StockingChoices label="Fish size" value={value.sizes} options={[{value:'catchable',label:'Catchable fish'},{value:'young',label:'Young fish'},{value:'unknown',label:'Size not reported'}]} onChange={sizes=>onChange({sizes:sizes as StockingSize[]})}/><StockingChoices label="Stocked species" value={value.species} options={species.map(s=>({value:s,label:s[0].toUpperCase()+s.slice(1)}))} onChange={species=>onChange({species})}/></div>;
}
function OfficeRows({rows}:{rows:StockingDisplayRow[]}){
 return <>{rows.map((row,i)=><div key={i} className="stocking-delivery">{row.office&&row.office!==rows[i-1]?.office&&<small>{row.office}</small>}<strong>{row.label}</strong><span>{stockingWrapText(row.detail)}</span></div>)}</>;
}
type StockingCardProps={spot:Spot;options:StockingOptions;today:string;nowMs?:number;weights:ScoreWeights;record:JournalRecord;selected:boolean;onSelect:(id:string)=>void;onHistory:(id:string)=>void;onFavorite:(spot:Spot)=>void;busy:boolean;disabled:boolean;travel:string};
export const StockingCard=memo(function StockingCard({spot,options,today,nowMs,weights,record,selected,onSelect,onHistory,onFavorite,busy,disabled,travel}:StockingCardProps){
 const s=stockingSummary(spot.stocking,options,today,spot.state),score=overall(spot,weights,today),status=availabilityFor(spot,nowMs);
 const latest=s.delivery,plan=s.plans[0];
 return <article className={'location-card stocking-card '+(selected?'selected':'')+(!status.active?' inactive-location':'')}>
  <button className="card-open" aria-label={'View details for '+spot.name} onClick={()=>onSelect(spot.id)}><div className="card-main"><span className="score-badge" style={{background:color(score),color:scoreInk(score)}}>{formatScore(score)}</span><div><h2>{spot.name}</h2><div className="card-location">{spot.state} · {spot.waterType}{record.visited?' · Visited':''}</div></div></div><div className="stocking-card-body"><div className="stocking-recency"><b>{stockingRecency(s)}</b>{latest&&<time dateTime={latest.start}>{latest.dateText}{latest.assumed?' · '+ASSUMED_MARKER:''}</time>}{latest&&!latest.assumed&&<span className="delivery-confirmed"><CheckCircle2 size={14}/>Confirmed</span>}</div>{latest&&<OfficeRows rows={latest.rows}/>} {s.previous&&(s.previousRows?<><small>Previous: {stockingDateText(s.previous,today,true)}{s.previous.status==='scheduled'?' · '+ASSUMED_MARKER:''}</small><OfficeRows rows={s.previousRows}/></>:<small>Previous: {s.previous.quantity===null?stockingSpecies(s.previous.species)+', count not reported':s.previous.quantity.toLocaleString('en-US')+' '+stockingSpecies(s.previous.species)} · {stockingDateText(s.previous,today,true)}{s.previous.status==='scheduled'?' · '+ASSUMED_MARKER:''}</small>)}{plan&&<><div className="stocking-plan"><b><CalendarDays size={14}/>{s.nextRows||plan.quantity===null?'Next planned':'Planned: '+plan.quantity.toLocaleString('en-US')+' '+stockingSpecies(plan.species)}</b><span>{stockingPlanDateText(plan,today)}</span></div>{s.nextRows&&<OfficeRows rows={s.nextRows}/>}</>}<small className="stocking-travel">{travel}</small>{!status.active&&<p className="card-caution">Unavailable · {status.reason}</p>}</div></button>
  <div className="stocking-card-actions"><button onClick={()=>onHistory(spot.id)}><Clock size={14}/>Stocking history</button><button onClick={()=>onSelect(spot.id)}><MapPin size={14}/>View spot</button></div><FavoriteButton compact name={spot.name} favorite={record.favorite} busy={busy} disabled={disabled} onClick={()=>onFavorite(spot)}/>
 </article>;
});
