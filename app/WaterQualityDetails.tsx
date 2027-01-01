import type {Spot,WaterQuality} from '../lib/model';
import {isStale} from '../lib/model';
import {advisoryEndLabel,advisoryExpired,pacificDate,shortDate,waterQualityCardVisible,waterQualityLabel} from '../lib/seasonality';

export function WaterQualityBadge({review,today=pacificDate()}:{review:WaterQuality;today?:string}){
 if(!waterQualityCardVisible(review,today))return null;
 return <div className={'water-review-badge '+(['active','caution'].includes(review.status)?'caution':'')}>{waterQualityLabel(review,today)} · {shortDate(review.checkedAt,today)}</div>;
}

export default function WaterQualityDetails({spot}:{spot:Spot}){
 const review=spot.waterQuality;
 if(!review)return null;
 const today=pacificDate();
 const sources=spot.sources.filter(source=>review.sourceIds.includes(source.id));
 const expired=advisoryExpired(review,today),endLabel=advisoryEndLabel(review,today);
 return <section className={'water-review '+(['active','caution'].includes(review.status)&&!expired?'caution':'')} aria-label="Water advisory">
  <span className="water-review-label">Water advisory</span>
  <h3>{waterQualityLabel(review,today)}</h3>
  <p>{review.summary}</p>
  {review.limitation&&<p className="water-review-limit">{review.limitation}</p>}
  <div className="water-review-dates">
   {endLabel&&<span>{endLabel}</span>}
   <span>Checked {shortDate(review.checkedAt,today)}{isStale(review.checkedAt)?' · This check is more than 14 days old':''}</span>
   {review.sourceUpdatedAt&&<span>Source updated {shortDate(review.sourceUpdatedAt,today)}</span>}
   {review.lastSampleDate&&<span>Latest published sample {shortDate(review.lastSampleDate,today)}</span>}
  </div>
  <details className="research-details"><summary>Sources</summary>
   <ul>{sources.map(source=><li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>
  </details>
 </section>;
}
