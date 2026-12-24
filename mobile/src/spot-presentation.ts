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

// Translate known audit wording at display time. Preserve the original evidence in the catalog.
const sourceWording = new Map<string, string>([
  ['Search fetch of this exact detail URL was inaccessible; browser rendering succeeded.', ''],
  ['Search-tool retrieval failed, but direct retrieval succeeded.', ''],
  ['Direct page retrieval returned HTTP403.', 'The full page was unavailable.'],
  ['Direct retrieval was restricted; indexed agency text was available.', 'Based on a search excerpt.'],
  ['Direct page retrieval was restricted.', 'The full page was unavailable.'],
  ['Direct page retrieval succeeds.', ''],
  ['The two publishers share an underlying source.', ''],
  ['ODFW independently describes the upstream bank; manager page blocks direct automated retrieval.', 'ODFW describes the upstream bank. The manager’s page was unavailable.'],
  ['The 2026 rate-sheet DOCX was unreadable through web extraction and direct retrieval returned403; a separate charge for bank-only visitors was not established.', 'The 2026 rate sheet was unavailable. A separate fee for bank fishing remains unconfirmed.'],
  ['November 6 retrieval of the visible health-news index found no current South County/Wallace Pond advisory.', 'The health news page listed no South County/Wallace Pond advisory on November 6.'],
  ['November 13 retrieval of the visible health-news index found no current South County/Wallace Pond advisory.', 'The health news page listed no South County/Wallace Pond advisory on November 13.'],
  ['November 6 retrieval explicitly reports no current advisory for this lake.', 'The agency reported no advisory for this lake on November 6.'],
  ['November 13 retrieval explicitly reports no current advisory for this lake.', 'The agency reported no advisory for this lake on November 13.'],
  ['Direct State Parks alert-index retrieval returned HTTP403, so that full live index could not be inspected.', 'The full list of current State Parks alerts was unavailable.'],
  ['Manager URL found but automated retrieval blocked; public fishing and bank directions independently supported by ODFW inventory.', 'The ODFW inventory confirms public fishing and bank directions. The manager’s page was unavailable.'],
  ['Indexed excerpt was available; direct old and new document URLs failed to retrieve.', 'Only a search excerpt was available.'],
  ['This supports open public-recreation exposure; linked image files could not be retrieved separately.', 'This supports exposure to other visitors. The linked images were unavailable.'],
  ['Direct page retrieval failed.', 'The full page was unavailable.'],
  ['Direct Linn County Parks webpage (linncountyor.gov) returned HTTP 403 Cloudflare block on 2026-12-23; verify any posted seasonal flood gate or fee notice directly when accessible.', 'The Linn County Parks page was unavailable on 2026-12-23. Check posted notices for seasonal flood gates and fees.'],
  ['Coordinates read from map right-click menus; imagery capture date not shown.', 'Imagery date unknown.'],
  ['Direct page retrieval returned 403; indexed text was retrieved October 27.', 'Based on an excerpt checked October 27.'],
  ['The current indexed WDFW table was read October 31; a separate direct page open returned HTTP 403.', 'Checked a search excerpt from the WDFW table on October 31.'],
  ['Direct public retrieval succeeded after web extraction returned HTTP 403.', ''],
  ['Direct county news, health and facility requests returned 403; the alternative public hostname returned 503.', 'The county pages were unavailable during this check.'],
  ['Direct web retrieval of the index returned HTTP 403; the current permanent rule was read in full.', 'The current permanent rule was available. The emergency index could not be verified directly.'],
  ['Direct page retrieval returned 403; used only for the trail connection.', 'This source supports the trail connection only.'],
  ['Its URL returned HTTP 404 on November 19, so it is retained as historical evidence and not used as a current stocking result.', 'Historical record only. The page was unavailable on November 19.'],
  ['The former what-we-do URL returned 404; this replacement page was found and read.', ''],
  ['Fresh retrieval failed HTTP 502; home page timed out.', 'The marina map and home page were unavailable.'],
  ['No current bank-access conclusion is drawn from the failed retrieval.', 'Current bank access remains unconfirmed.'],
  ['Oregon Hikers text and feature coordinate were available in indexed search; direct page fetch returned 403.', 'An Oregon Hikers excerpt included coordinates for the island.'],
  ['Direct meeting-page retrieval returned HTTP 403; no acquisition or reopening conclusion is drawn from it.', 'This source does not confirm a purchase or reopening.'],
  ['This former producer-list URL returned HTTP 404 on November 19.', 'The former producer list was unavailable on November 19.'],
  ['The linked PDF returned HTTP 503 during this review, so no new batch-level delivery record was available.', 'The linked report was unavailable, so individual deliveries could not be verified.'],
  ['Current ODFW licensing guidance and the indexed 2026 operator listing were checked as alternatives after the older propagation page and direct operator PDF returned 503.', 'Based on current ODFW licensing guidance and an excerpt from the 2026 operator list.'],
  ['The research notes record the original link, which returned 404 on December 14.', 'The original link was unavailable on December 14.'],
  ['Direct PDF endpoint returned 404 during this check; official Recreation.gov confirms the trailhead.', 'Recreation.gov confirms the trailhead.'],
  ['Direct PDF retrieval returned 404; the indexed text supplies historical use context, not current access confirmation.', 'The excerpt describes past use. Current access remains unconfirmed.'],
  ['Direct retrieval returned 403; useful for visitor-use context, not a present-day count.', 'This source describes visitor use. Current visitor numbers are unknown.'],
  ['Direct page retrieval returned 403; indexed route text was available.', 'Based on an excerpt of the route description.'],
  ['Attempted November 6; HTTP 503 prevented confirmation of current hours, fees or appointments.', 'Hours, fees, and appointment requirements were unconfirmed on November 6.'],
]);

export function sourceEvidence(value: string): string {
  return value.split(/(?<=[.!?])\s+/).map((sentence) => {
    const sample = /^([A-Z][a-z]+ \d{1,2}) (?:direct retrieval still ends ([A-Z][a-z]+ \d{1,2}, \d{4})|retrieval still lists ([A-Z][a-z]+ \d{1,2}) as the latest sample): (anatoxin-a .+)$/.exec(sentence);
    if (sample) {
      const [, checked, historical, current, readings] = sample;
      return `As of ${checked}, the latest sample was from ${historical ?? current}. ${readings.replace(/^anatoxin-a/, 'Anatoxin-a')}`;
    }
    const wording = sourceWording.get(sentence);
    if (wording !== undefined) return wording;
    if (/^(?:Agency search (?:extracts were readable|excerpt retrieved)|Indexed (?:agency (?:text|content) was readable|official text checked|text was available)); direct (?:page retrieval|retrieval|page) returned (?:HTTP )?40[34]\.$/i.test(sentence)) return 'Based on a search excerpt.';
    if (/^(?:Direct (?:agency fetch|retrieval) returned 403; (?:indexed official text was available|the indexed page was available)|Retrieved through indexed official content after direct web retrieval returned 403|Official content was retrieved through web indexing after the direct HTTP request returned 503)\.$/.test(sentence)) return 'Based on a search excerpt.';
    if (/^Direct (?:reopen|page fetch|index) returned (?:HTTP )?403\.$/.test(sentence)) return '';
    return sentence
      .replace(' (URL returned HTTP 404)', '')
      .replace('; linncountyor.gov returned HTTP 403.', '. The Linn County website was unavailable.')
      .replace('its current page returned 404', 'its current page was unavailable')
      .replace('The main district recreation page returned HTTP 403.', 'The district recreation page was unavailable.')
      .replace('Direct related Joe Dancer Loop page returned HTTP 403.', 'The Joe Dancer Loop page was unavailable.')
      .replace('previous park URL returned HTTP 404', 'previous park page unavailable');
  }).filter(Boolean).join(' ');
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
