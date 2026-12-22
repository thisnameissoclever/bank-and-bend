import type {Spot} from '../lib/model';
import {pacificDate} from '../lib/seasonality';
import {stockingEventLabel,stockingDateLabel,stockingRowText,sortedStockingEvents,splitStockingEvents,specificStockingNote} from '../lib/stocking';
import type {StockingEvent} from '../lib/stocking';
import styles from './StockingDetails.module.css';

export default function StockingDetails({spot,hideHeading=false}:{spot:Spot;hideHeading?:boolean}){
 const review=spot.stocking;
 if(!review)return null;
 const today=pacificDate();
 const events=sortedStockingEvents(review.events,today);
 const {shown,past}=splitStockingEvents(events,today);
 const limitation=specificStockingNote(review.limitation??'');
 const sources=spot.sources.filter(source=>review.sourceIds.includes(source.id));
 const eventRow=(event:StockingEvent,index:number)=>{const notes=specificStockingNote(event.notes??'');return <li key={`${event.status}-${event.date}-${event.species}-${index}`}>
  <div className={styles.eventHeader}>
   <b className={event.status==='confirmed'?styles.confirmed:styles.scheduled}>{event.status==='scheduled'&&(event.through??event.date)<today&&event.datePrecision!=='month'?'Planned date':stockingEventLabel(event)}</b>
   <span>{stockingDateLabel(event)}</span>
  </div>
  <p>{stockingRowText(event)}</p>
  {notes&&<p className={styles.muted}>{notes}</p>}
 </li>};
 return <section className={hideHeading?styles.panel+' '+styles.tabbed:styles.panel} aria-label="Latest stocking information">
  {!hideHeading&&<h3>Stocking</h3>}
  {events.length===0&&<p>{review.summary}</p>}
  {shown.length>0&&<ul className={styles.events}>{[...shown].sort((a,b)=>a.date.localeCompare(b.date)).map(eventRow)}</ul>}
  {limitation&&<p className={styles.muted}>{limitation}</p>}
  {past.length>0&&<details className={styles.more}><summary>Past stocking</summary><ul className={styles.events}>{past.map(eventRow)}</ul></details>}
  <details className={styles.more}><summary>Stocking sources</summary><ul>{sources.map(source=><li key={source.id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><p className={styles.muted}>{source.supports}</p></li>)}</ul></details>
  <div className={styles.dates}>Checked {review.checkedAt}</div>
 </section>;
}
