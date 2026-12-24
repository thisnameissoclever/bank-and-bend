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

import {eventEnd, stockingDisplay, stockingPlanCancelled, stockingWaterContext} from '@bank-and-bend/core/stocking-display';

export function stockingPresentation(spot: Spot, spots: Spot[], day: string) {
  return spot.stocking ? stockingDisplay(spot.stocking, day, stockingWaterContext(spots, spot)) : null;
}

export function stockingPlanningNotes(spot: Spot, day: string): string[] {
  const events = spot.stocking?.events ?? [];
  const notes = new Map<string, string>();
  for (const event of events) {
    if (event.status !== 'scheduled' || event.quantity === 0 || eventEnd(event) < day || stockingPlanCancelled(event.notes)) continue;
    for (const sentence of (event.notes ?? '').split(/(?<=[.!?])\s+/)) {
      const text = sentence.trim().replace(/\s+/g, ' ');
      if (!/\ballocat|\b(?:share|split)\b.*\bunspecified\b|\b(?:may|might|could)\s+overlap\b|\bpossible overlap\b|\b(?:combined|remaining)\b.*\bquantity\b.*\bunknown\b/i.test(text)) continue;
      const key = text.toLowerCase();
      if (!notes.has(key)) notes.set(key, text);
    }
  }
  return [...notes.values()];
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

export function sourceEvidence(value: string): string {
  return value.replace(
    'Coordinates read from map right-click menus; imagery capture date not shown.',
    'Imagery date unknown.',
  );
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
