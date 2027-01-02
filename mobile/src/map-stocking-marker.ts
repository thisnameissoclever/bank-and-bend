import {stockingDaysAgo, stockingMarker, stockingSummary, type StockingOptions} from '@bank-and-bend/core/stocking-view';
import type {StockingReview} from '@bank-and-bend/core/stocking';

/** Keep mixed day and month ranges in one unit on the mobile map. */
export function mapStockingMarker(review: StockingReview | undefined, options: StockingOptions, today: string) {
  const marker = stockingMarker(review, options, today);
  if (marker.assumed || !(/^\d+d-\d+mo$/.test(marker.flag) || /^0-\d+mo$/.test(marker.flag) && marker.label.startsWith('Today to '))) return marker;
  const delivery = stockingSummary(review, options, today).delivery;
  if (!delivery) return marker;
  const newest = stockingDaysAgo(delivery.end > today ? today : delivery.end, today);
  const oldest = stockingDaysAgo(delivery.start, today);
  if (newest === null || oldest === null) return marker;
  return {...marker, flag: `${newest}-${oldest}d`, label: `${newest} to ${oldest} days ago`};
}
