import type {Spot,WaterQuality} from '../lib/model';
import {isStale} from '../lib/model';
import {pacificDate,shortDate} from '../lib/seasonality';

const labels:Record<WaterQuality['status'],string>={
 'none-reported':'No active advisory reported',
 'none-found':'No active advisory found',
 caution:'Water quality caution',
 active:'Active water advisory',
 unavailable:'Advisory status unavailable'
};

function labelFor(review:WaterQuality){
 if(review.category==='fish-consumption'&&review.status==='active')return 'Fish consumption limits';
 if(review.category==='cyanobacteria'&&review.status==='caution')return 'Algae caution';
 return labels[review.status];
}

export function WaterQualityBadge({review}:{review:WaterQuality}){
 return <div className={'water-review-badge '+(['active','caution'].includes(review.status)?'caution':'')}>{labelFor(review)} · {shortDate(review.checkedAt,pacificDate())}</div>;
}

export default function WaterQualityDetails({spot}:{spot:Spot}){
 const review=spot.waterQuality;
 if(!review)return null;
 const today=pacificDate();
 const sources=spot.sources.filter(source=>review.sourceIds.includes(source.id));
 return <section className={'water-review '+(['active','caution'].includes(review.status)?'caution':'')} aria-label="Water advisory review">
  <span className="water-review-label">Water advisory review</span>
  <h3>{labelFor(review)}</h3>
  <p>{review.summary}</p>
  {review.limitation&&<p className="water-review-limit">{review.limitation}</p>}
  <div className="water-review-dates">
   <span>Checked {shortDate(review.checkedAt,today)}{isStale(review.checkedAt)?' · Review is over 14 days old':''}</span>
   {review.sourceUpdatedAt&&<span>Source updated {shortDate(review.sourceUpdatedAt,today)}</span>}
   {review.lastSampleDate&&<span>Latest published sample {shortDate(review.lastSampleDate,today)}</span>}
   <span title={review.nextReviewAction}>Next review due {shortDate(review.nextReviewAt,today)}</span>
  </div>
  <details className="research-details"><summary>Sources for this finding ({sources.length})</summary>
   <ul>{sources.map(source=><li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>
  </details>
 </section>;
}
