import type {Spot} from '../lib/model';
import {pacificDate} from '../lib/seasonality';
import {stockingDisplay,stockingWaterContext,stockingSourceLinks,stockingWrapText,ASSUMED_MARKER,LAST_CATCHABLE_LABEL,NONE_ANNOUNCED_TEXT,NONE_CONFIRMED_TEXT,NO_SCHEDULE_TEXT,type StockingDisplayDelivery,type StockingDisplayPlan,type StockingDisplayRow} from '../lib/stocking-display';
import styles from './StockingDetails.module.css';

function Rows({rows}:{rows:StockingDisplayRow[]}){
 return <ul className={styles.rows}>{rows.flatMap((row,i)=>{
  const item=<li key={i}><span>{row.label}</span><span>{stockingWrapText(row.detail)}</span></li>;
  return row.office&&row.office!==rows[i-1]?.office?[<li key={'office-'+i} className={styles.office}>{row.office}</li>,item]:[item];
 })}</ul>;
}
function When({window}:{window:StockingDisplayDelivery|StockingDisplayPlan}){
 const delivery='assumed' in window?window:null;
 const note=[delivery?.ageText,delivery?.assumed?ASSUMED_MARKER:''].filter(Boolean).join(' \u00b7 ');
 return <div className={styles.when}><b>{window.dateText}</b>{note&&<span>{note}</span>}</div>;
}
function Windows({title,windows}:{title:string;windows:(StockingDisplayDelivery|StockingDisplayPlan)[]}){
 if(!windows.length)return null;
 return <details><summary>{title}</summary><ul className={styles.windows}>{windows.map((window,i)=><li key={i}><When window={window}/><Rows rows={window.rows}/></li>)}</ul></details>;
}

export default function StockingDetails({spot,spots}:{spot:Spot;spots:Spot[]}){
 const review=spot.stocking;
 if(!review)return null;
 const display=stockingDisplay(review,pacificDate(),stockingWaterContext(spots,spot));
 const sources=stockingSourceLinks(review,spot.sources);
 const last=display.lastCatchable, planned=display.planned;
 const colon=(display.youngLine?.indexOf(':')??-1)+1;
 const checked=new Date(review.checkedAt+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
 return <section className={styles.stocking} aria-label="Stocking">
  <div className={styles.head}><h3>Stocking</h3><span>Checked {checked}</span></div>
  {display.heading&&<div className={styles.statusline}>{display.heading}</div>}
  {display.cards&&<>
   {last!==null&&<div className={styles.group}>
    <div className={styles.label+' '+styles.confirmed}>{LAST_CATCHABLE_LABEL}</div>
    {last==='none-confirmed'?<div className={styles.empty}>{NONE_CONFIRMED_TEXT}</div>:<><When window={last}/><Rows rows={last.rows}/></>}
   </div>}
   {display.youngLine&&<p className={styles.young}><b>{display.youngLine.slice(0,colon)}</b>{stockingWrapText(display.youngLine.slice(colon))}</p>}
   {planned!==null&&<div className={styles.group}>
    <div className={styles.label+' '+styles.planned}>Next planned</div>
    {typeof planned==='string'?<div className={styles.empty}>{planned==='none-announced'?NONE_ANNOUNCED_TEXT:NO_SCHEDULE_TEXT}</div>:<><When window={planned}/><Rows rows={planned.rows}/></>}
   </div>}
   <Windows title="Later plans" windows={display.laterPlans}/>
   <Windows title="Earlier deliveries" windows={display.earlierDeliveries}/>
  </>}
  <details><summary>Stocking sources</summary><ul className={styles.sources}>{sources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ul></details>
 </section>;
}
