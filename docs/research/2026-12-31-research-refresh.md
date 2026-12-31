# Full research refresh, December 31, 2026

This report records the full manual Bank & Bend research refresh across all 774 Washington and Oregon listings (276 in Washington and 498 in Oregon), starting from commit `1c8b427` and live production availability revision `833` (173 saved shared overrides). The per-ID inventory is in [data/research-refresh-2026-12-31.json](../../data/research-refresh-2026-12-31.json). Supporting ledgers are [data/stocking-refresh-2026-12-31.json](../../data/stocking-refresh-2026-12-31.json), [data/coverage-omissions-2026-12-31.json](../../data/coverage-omissions-2026-12-31.json), and [data/availability-proposals-2027-01-01.json](../../data/availability-proposals-2027-01-01.json). The proposal file uses `2027-01-01` because `data/availability-proposals-2026-12-31.json` already holds the applied December 29 follow-up proposal, and `scripts/apply-availability.mjs` accepts only `availability-proposals-YYYY-MM-DD.json`.

## Contents

- [Inventory reconciliation](#inventory-reconciliation)
- [Stocking findings](#stocking-findings)
- [Seasonal prospects and fishing rules](#seasonal-prospects-and-fishing-rules)
- [Access notices, snow, and water quality](#access-notices-snow-and-water-quality)
- [Coverage check](#coverage-check)
- [Failed requests and retained earlier dates](#failed-requests-and-retained-earlier-dates)
- [Required review questions for shared updates](#required-review-questions-for-shared-updates)
- [Shared availability proposal](#shared-availability-proposal)

## Inventory reconciliation

| State | Verified unchanged | Changed | Confirmed inactive | Unresolved | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Washington | 127 | 2 | 145 | 2 | 276 |
| Oregon | 234 | 7 | 251 | 6 | 498 |
| Combined | 361 | 9 | 396 | 8 | 774 |

Availability review dates sit at December 31 on 766 listings. Water-quality review dates sit at December 31 on all 774 listings after live Oregon Health Authority, Washington Department of Health, and Tacoma-Pierce County Health Department advisory pages loaded. Stocking review dates sit at December 31 on 258 stocking-tracked listings. Seasonality review dates sit at December 31 on 740 listings. Eight listings keep earlier availability dates because a governing source could not be read. Sixteen stocking-tracked private or club records keep earlier stocking dates because club reports require member login or the Indian Springs Trout Farm website returned HTTP 500. Seasonality dates stay earlier on 34 records: 29 `ofc-*` records, `indian-springs-trout-farm`, and the four unresolved listings `columbia-grey-cliffs-bank`, `or-cedar-island-bank`, `or-elk-rock-bank`, and `columbia-aldrich-point-ramp-bank`.

The 9 changed records are `battle-ground-lake` and `icehouse-lake-roadside-bank` (December 28 Washington trout plants), `or-walter-bank` and `timber-linn-lake-north-bank` (Willamette Zone narrative says those lakes have been stocked recently), `waverly-lake-park-bank` and `or-junction-city-pond-bank` (week of December 21 table rows kept scheduled), `or-turner-bank` (ODFW reports recent stocking with no delivery day), and `or-mission-lake-bank` plus `willamette-filbert-grove-gravel-bar` (Willamette Mission flood closure no longer posted).

No access audit dates moved because this sweep found no route, parking, or pin change requiring new aerial inspection. No listing changed active or inactive status solely for water levels, following Architecture Decision Record (ADR) 0012.

`salmon-river-knight-park-bank` moved to a December 31 availability date after the Oregon Secretary of State rule page for Knight Park loaded without a CAPTCHA. The December 29 follow-up had retained December 14 because that page then presented a CAPTCHA.

## Stocking findings

The Washington Department of Fish and Wildlife (WDFW) open-data Fish Plants feed listed two December 28, 2026 legal-size rainbow plants from Vancouver Hatchery at 2.4 fish per pound:

| Waterbody | Access IDs | Date | Count |
| --- | --- | --- | ---: |
| Battle Ground Lake | `battle-ground-lake` | December 28, 2026 | 1,000 |
| Icehouse Lake | `icehouse-lake-roadside-bank` | December 28, 2026 | 2,000 |

The Oregon Department of Fish and Wildlife (ODFW) Willamette Zone recreation report table lists week of December 21 plants at Walter Wirth Lake (1,500), Timber Linn Lake (900), Waverly Lake (800), and Junction City Pond (1,300). The narrative says Timber Linn, Walter Wirth Lake, and Turner Lake have been stocked recently. Walter Wirth and Timber Linn events are stored as confirmed from that narrative. Waverly Lake and Junction City Pond stay scheduled because the narrative does not name them. Turner Lake keeps the undated recent-stocking note. Those Oregon records keep the week window and do not invent a delivery day.

Live ODFW schedule pages, the WDFW Fish Plants feed, and the Rainbow Trout Farm visit page loaded, so `fairview-lakeshore-platform`, `rainbow-trout-farm-sandy`, `east-pond-klineline`, `bikini-pond-mayer-state-park-bank`, and `brooks-slough-refuge-pump-pond` received December 31 stocking dates. Secondary or historical URLs on those records returned HTTP 404, HTTP 403, or a failed fetch and are listed in the stocking ledger.

Oregon Fishing Club public property pages loaded. Club stocking schedules still require member login, so the 15 stillwater `ofc-*` stocking dates stay at the prior review. Indian Springs Trout Farm remains on the live ODFW licensed-propagators list. Its website returned HTTP 500, so its stocking date stays at December 24.

## Seasonal prospects and fishing rules

Short-window seasonal overrides run through January 11, 2027 for Battle Ground Lake and Icehouse Lake (score 9) and through January 8, 2027 for Walter Wirth Lake, Timber Linn Lake, Waverly Lake, and Junction City Pond (score 9). Waverly Lake and Junction City Pond keep scheduled December 21 events; their override reasons treat the passed window as an assumed delivery marked scheduled. Turner Lake keeps its earlier expired override because the December 31 report gives no delivery day or count.

WDFW emergency rules and ODFW zone reports were rechecked with the catalog sweep. No new statewide emergency rule changed a mapped bank's keeper status beyond records already stored.

## Access notices, snow, and water quality

Live checks confirmed these access findings:

- **Willamette Mission State Park:** The December 31 park page and notice list no longer carry the December 20 through January 2 flood closure. `or-mission-lake-bank` and `willamette-filbert-grove-gravel-bar` have the dated closures cleared. High water remains fishing context only.
- **Tacoma Power parks:** The December 31 Mayfield, Mossyrock, Taidnapam, and Alder Lake park pages still list the December 20 through January 1 holiday closure. Those `scheduledClosures` rows now carry a December 31 checked date and an `internalNote`.
- **City of Independence:** Riverview Park remains open. The next availability review stays January 1, 2027.
- **Cheadle Lake:** The Lebanon improvements page still lists remaining Phase 2 work, and the Oregon State Marine Board December 22 report still lists the park closed for improvements. `cheadle-lake-main-park-fishing-access` stays inactive.
- **Snow stations:** Clear Lake (`401:OR:SNTL`) measured 24 inches of snow depth and 5.4 inches of water equivalent on December 31. Mud Ridge (`655:OR:SNTL`) measured 35 inches and 9.8 inches of water equivalent on December 31. Greenpoint (`504:OR:SNTL`) measured 12 inches and 5.2 inches of water equivalent on December 30; the December 31 snow-depth value was missing. Snow-deactivated banks stay inactive. Existing reasons still separate measured station depths from estimated shore depths.
- **Oregon Health Authority harmful algal bloom layer:** 64 features, 27 active or precaution, consistent with catalog notes.
- **City of Salem sewage leak:** The December 21 release remains posted with testing continuing and no lift notice.
- **Live advisory pages:** Oregon Health Authority fish-consumption advisories, Washington Department of Health fish advisories, and Tacoma-Pierce County surface-water advisories loaded on December 31. The October 2022 Oregon Health Authority sturgeon technical report also loaded.

## Coverage check

The dated coverage ledger is [data/coverage-omissions-2026-12-31.json](../../data/coverage-omissions-2026-12-31.json). The planned searches list the current Washington and Oregon catalog counties and corridors. Live queries covered 1,074 Oregon State Marine Board boating access sites, 696 WDFW access sites, and 731 WDFW shore fishing sites. Unmatched Oregon State Marine Board leads inside the 150-minute drive screen from Vancouver city center were compared with the catalog and coverage audit, then road-timed. Unmatched WDFW sites in the catalog counties were also road-timed. Those Washington sites screened outside 150 minutes, except the known Rowland, South coordinate typo. Park, port, utility, land-trust, and paid-operator inventories were reconciled against `data/coverage-audit.json` and the December 28 through 30 expansion ledgers. A second rematch against `data/spots.json` and `data/coverage-audit.json` found no new confirmed fishing access.

Twelve in-range unmatched Oregon State Marine Board leads stay off the map as unresolved. Each ledger row cites the Marine Board record that names the place, the December 12 aerial observation, whether bank-fishing permission is established, whether a legal route is established, and the missing fact for map inclusion:

- Jordan Creek (RM 8): forest road, access rights, legal parking, and a dry casting bank still need evidence.
- Trask River North Fork (RM 12): land ownership, approach parking, regulations, and a casting position still need evidence.
- Beaver Slide Rd: exact coordinates, a lawful manager path, and a casting bank still need evidence. This lead is distinct from the Lower Nehalem Beaver Slide boat slide.
- Salmonberry River North Fork Access (RM 4): rail and forest closures, the legal fishing reach, parking, and a casting bank still need evidence.
- Wilderness Trailhead put-in: the trailhead, a legal dry position, and a distinct shore fishery still need evidence.
- Salmonberry and Nehalem River Confluence: the rail and forest route, public bank permission, species rules, and a casting position still need evidence.
- Soapstone Lake: the Oregon Department of Forestry trailhead, legal day parking, a dry keeper bank, and a confirmed keeper fishery still need evidence.
- Mohler Sand & Gravel: operator permission, an independent public right-of-way, and a public casting bank still need evidence.
- Agency Creek put-in: a managing authority map, public fishing permission, legal parking, and a casting bank still need evidence.
- Olney Bridge: manager easement boundaries, a precise stance, and legal parking still need evidence.
- Klaskanine River: turnout ownership, south-side ownership, legal parking, and a dry casting bank still need evidence.
- French Creek (RM 4): a legal road entrance, the recreational creek reach, parking, and a casting bank still need evidence.

Those twelve leads are now unresolved rows in [data/coverage-audit.json](../../data/coverage-audit.json). No new in-scope bank fishing addition is warranted from this refresh.

## Failed requests and retained earlier dates

| Source URL or agency | Result | Affected listings retaining earlier dates |
| --- | --- | --- |
| `https://www.mytpu.org/wp-content/uploads/cowlitz-riffe-lake-level-fact-sheet-06-2017.pdf` | HTTP 404 | `riffe-lake-north-shore` |
| `https://www.cityofcamas.us/parksrec/page/round-lake-dam-trail-closure-122126` | HTTP 403 login page in Playwright | `round-lake-west-bank` |
| `https://www.sthelensoregon.gov/sites/default/files/fileattachments/recreation/page/10881/parks-trails-master-plan-attachment-a.pdf` | HTTP 404 | `columbia-grey-cliffs-bank` |
| `https://laurapiccard.com/blog/the-cedar-island-bridge-doesnt-follow-the-season-it-follows-the-river` | Loaded a realty homepage rather than the cited article | `or-cedar-island-bank` |
| `https://www.portland.gov/parks/elk-rock-island` and the Milwaukie master-plan PDF | HTTP 403 and HTTP 404 | `or-elk-rock-bank` |
| `https://www.expedia.ca/Pacific-City-Hotels-Raines-Resort.h83060121.Hotel-Information` | HTTP 429 | `nestucca-raines-resort-fishing-dock` |
| `https://www.clatsopcounty.gov/media/4481` | HTTP 404 | `columbia-aldrich-point-ramp-bank` |
| `https://www.fs.usda.gov/Internet/FSE_DOCUMENTS/stelprdb5421388.pdf` | HTTP 404 | `lost-lake-hood-river-usfs-shore` |
| `https://indianspringstroutfarm.com/` | HTTP 500 | `indian-springs-trout-farm` stocking and seasonality dates |
| Oregon Fishing Club member reports | Login required | 29 `ofc-*` stocking or seasonality dates |

## Required review questions for shared updates

1. **Verified project connection and saved revisions:** The read-only `bank-bend-supabase` project connection was verified via `execute_sql`, matching `/api/availability` at global revision `833` across all 173 saved overrides. The December 29 follow-up proposal in `data/availability-proposals-2026-12-31.json` is already applied: those 11 spots now show December 29 checked dates and incremented revisions. No production write has been applied from this unmerged branch. Transactional application, audit-row readback, and live-map direction checks happen after merge and deployment.
2. **High-water inactive banks (ADR 0012):** `round-lake-west-bank` stays inactive because Camas closed the trails to and across Round Lake Dam on December 21, 2026, because of high water, until further notice, and an open trail to a dry west-shore fishing spot has not been confirmed. The Camas notice URL returned a login page on December 31, so that listing keeps its December 21 availability date. `chehalis-oakville-downstream-bank` stays inactive because Washington Department of Fish and Wildlife keeps the Oakville launch closed because of flood erosion, and no alternate public approach to the downstream bank is documented. `smith-bybee-bank` stays inactive because the canoe launch path ends in flooded trees and brush, and no firm dry bank within casting distance has been found. `chehalis-river-porter-bridge-bank` stays inactive because a dry, reachable bank and clearance at high water still need confirmation. Willamette Mission flood closures were cleared only after the live park page listed the park open for day use year round and no longer posted the December 20 flood closure. High water remains fishing context. No spot in this proposal was deactivated or held inactive solely on modeled water levels.
3. **Deep snow (ADR 0027):** Snow-deactivated records keep reasons that separate measured station depths from estimated shore depths and state that trail or road depth is unmeasured. December 30 station readings remain deep enough that access is still likely impractical. Existing visitor-facing snow reasons stay in place because those earlier readings still support the hold.
4. **Deactivation notes and daily hours (ADR 0028):** This refresh created no new deactivation. Every availability record that is inactive, including `swift-forest-camp-day-use-bank` with `inactiveFrom` 2026-11-23, and every `scheduledClosures` row in `data/spots.json` now carries an `internalNote` that restates the reason, cites a source, and names where to recheck. The 78 inactive shared records in `data/availability-proposals-2027-01-01.json` carry the same kind of note. Daily park hours stay in access notes.
5. **Review backlog check and status:** Production still serves the prior catalog. Because the 170 shared-override updates in `data/availability-proposals-2027-01-01.json` are not yet applied, and because 8 availability records plus private stocking and seasonality records retain earlier dates, this update is unfinished on the live site until merge, publication, proposal application, and `node --experimental-strip-types scripts/check-review-backlog.ts` exits `0`.

## Shared availability proposal

[data/availability-proposals-2027-01-01.json](../../data/availability-proposals-2027-01-01.json) carries 170 shared-override records whose governing sources loaded on December 31, keyed to the live revisions from `/api/availability` (global revision `833`). Three shared overrides keep earlier dates and stay out of this proposal: `round-lake-west-bank`, `or-elk-rock-bank`, and `or-cedar-island-bank`.
