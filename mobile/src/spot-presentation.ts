import {
  directionParagraphs,
  pinRows,
  statesFishingLicense,
  type Spot,
  type WaterQuality,
} from '@bank-and-bend/core/model';
import {
  seasonAssessment,
  seasonalCalendar,
  validSeasonDate,
  validSeasonality,
  type SeasonDate,
  type SeasonalSpotLike,
} from '@bank-and-bend/core/seasonality';

import type {StockingEvent} from '@bank-and-bend/core/stocking';
import {stockingDateText} from '@bank-and-bend/core/stocking-display';

export function stockingEventPresentation(event: StockingEvent): string {
  const fish = event.quantity === null
    ? `${event.species.charAt(0).toUpperCase()}${event.species.slice(1)} · Quantity not reported`
    : `${event.quantity.toLocaleString('en-US')} ${event.species}`;
  return [
    stockingDateText(event, event.date, true),
    fish,
    event.size,
    event.status === 'confirmed' ? 'Confirmed delivery' : 'Scheduled',
    event.notes,
  ].filter(Boolean).join(' · ');
}

export function externalSourceUrl(value: string, kind = ''): string | null {
  if (/\b(?:internal|observed|observation)\b/i.test(kind)) return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname ? url.href : null;
  } catch {
    return null;
  }
}

export function waterQualityLabel(review: WaterQuality): string {
  if (review.category === 'fish-consumption' && review.status === 'active')
    return 'Fish consumption limits';
  if (review.category === 'cyanobacteria' && review.status === 'caution') return 'Algae caution';
  return {
    'none-reported': 'No active advisory reported',
    'none-found': 'No active advisory found',
    caution: 'Water quality caution',
    active: 'Active water advisory',
    unavailable: 'Advisory status unavailable',
  }[review.status];
}

export function accessPresentation(spot: Spot) {
  const directions = directionParagraphs(spot.walk.description, spot.accessNotes).filter(Boolean);
  return {directions, pins: pinRows(spot, directions)};
}
export function fishingLicenseText(spot: Spot): string | null {
  if (spot.paidFishing?.licenseRequired === false)
    return "No state fishing license required for this private pond or lake. Follow the operator's fishing rules.";
  if (spot.paidFishing && spot.paidFishing.licenseRequired === undefined)
    return 'Confirm fishing-license requirements with the operator before visiting.';
  if (spot.state === 'OR' && !statesFishingLicense(spot))
    return 'Oregon fishing license and any applicable endorsements required.';
  return null;
}
export function seasonPresentation(spot: SeasonalSpotLike, date?: SeasonDate) {
  const assessment = seasonAssessment(spot, date);
  const profile = validSeasonality(spot.seasonality) ? spot.seasonality : null;
  return {
    assessment,
    profile,
    months: seasonalCalendar(spot),
    currentMonth: validSeasonDate(assessment.asOf) ? Number(assessment.asOf.slice(5, 7)) - 1 : -1,
  };
}
