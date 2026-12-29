# Follow-up research refresh, December 29, 2026

This report records the targeted December 29, 2026 follow-up refresh across every pre-December 28 freshness gap in the 683-spot catalog (starting from baseline commit `d801e73` on `origin/main` and live production availability revision `822`, with 173 saved shared overrides). Direct HTTP requests and headless Chromium swept all 136 older availability records (including 13 shared overrides), all 162 older water-quality records, 16 older stocking records, and 30 older seasonality records. The per-ID disposition ledger is in [data/research-refresh-2026-12-29.json](../../data/research-refresh-2026-12-29.json), and the 11 refreshed shared availability overrides sit in [data/availability-proposals-2026-12-31.json](../../data/availability-proposals-2026-12-31.json). The proposal file uses `2026-12-31` because `data/availability-proposals-2026-12-30.json` is already applied and `scripts/check-review-backlog.ts` sorts proposal filenames lexicographically.

## Contents

- [Catalog freshness before and after](#catalog-freshness-before-and-after)
- [Headless browser verification and URL replacements](#headless-browser-verification-and-url-replacements)
- [Availability, snow, and fee updates](#availability-snow-and-fee-updates)
- [Water-quality sweep findings](#water-quality-sweep-findings)
- [Retained gated, login-walled, and offline records](#retained-gated-login-walled-and-offline-records)
- [Required review questions for shared updates](#required-review-questions-for-shared-updates)

## Catalog freshness before and after

Counts reflect all 683 published spots on `d801e73` (using `inactiveFrom <= 2026-12-29` so `swift-forest-camp-day-use-bank` is counted as inactive rather than active). The "After" column assumes `data/availability-proposals-2026-12-31.json` is applied post-merge.

| Category | Total in scope | December 28 or newer before | December 28 or newer after | Retained earlier dates |
| --- | ---: | ---: | ---: | ---: |
| Availability | 683 | 547 | 680 | 3 |
| Water quality | 683 | 521 | 683 | 0 |
| Status summaries (effectively active spots) | 365 | 329 | 365 | 0 |
| Stocking | 250 | 234 | 234 | 16 |
| Seasonality | 683 | 653 | 653 | 30 |

In total, 133 of the 136 older availability records moved to December 29 (11 shared overrides and 122 file-only records), all 162 older water-quality records moved to December 29, and 41 status summaries moved to December 29 (37 effectively active spots - 36 moving from pre-December 28 dates plus `lost-lake-clatsop-east-inlet-bank` moving from December 28 - plus `swift-forest-camp-day-use-bank` and the 3 updated Mt. Hood snow records: `frog-lake-west-bank`, `mirror-lake-loop-bank`, and `lower-twin-lake-shore`).

No access audit date moved because no route, parking coordinate, or fishing pin changed. No spot changed active or inactive status solely from modeled water levels, following Architecture Decision Record (ADR) 0012.

## Headless browser verification and URL replacements

The automated direct sweep checked 15 statewide and snow feeds plus 351 unique governing and water-quality URLs, returning 274 HTTP 200 responses and 77 errors or challenges. Headless Chromium verified the blocked government and manager domains:

- **Washington agencies:** Washington Department of Fish and Wildlife emergency rules and 12 species, location, and news pages; Washington Department of Health fish consumption advisories, mercury advisories, and publications pages; City of Washougal Sandy Swimming Hole Park; and City of Camas home, parks directory, dam-gate trail closure notice, and 2026 cyanotoxin news.
- **Oregon agencies and municipalities:** Linn County Parks (10 pages including park rules, FAQ, Lewis Creek, McKercher, Stayton Bridge, Buell Miller, John Neal Memorial, Roaring River, Sunnyside, and McCartney), City of Eugene Parks (4 pages), City of Independence (5 pages including the December 18 park-reopening announcement and closure FAQ), City of Aumsville (3 pages), Mill City public works and home, City of Gladstone (Cross Park and parks directory), Lincoln County (Knight Park), Marion County code (Chapter 12.05) and ArcGIS Hub (Spong's Landing, Aumsville Ponds, and Eola Bend), Clatsop County Parks and its January 1, 2027 fee alert, U.S. Fish and Wildlife Service Nestucca Bay National Wildlife Refuge, Willamalane Park and Recreation District (Harvest Landing, alerts, and rules), Build Lebanon Trails, and City of Salem (Willamette River page and home).
- **Oregon Fishing Club and U.S. Forest Service:** All 29 individual `oregonfishingclub.com/property/...` pages returned HTTP 200 directly (the older `/ponds/` path returns HTTP 404). All four U.S. Forest Service alert pages (Mt. Hood, Gifford Pinchot, Willamette, and Columbia River Gorge) and the relevant recreation pages also returned HTTP 200 directly.

On 13 records, dead pre-migration links inside `availability.sourceUrls` were replaced with live pages published by the same land managers (including Marion County's ArcGIS Hub) while keeping all historical `sources[]` entries intact:

| Old URL | Live replacement URL |
| --- | --- |
| `tillamookcounty.gov/parks/page/boat-launches` and `memaloose_documents.pdf` | `https://tillamookcounty.gov/1500/Boat-Launches` |
| `tillamookcounty.gov/parks/page/day-use-areas` and `parking_management_plan_2019-10-30.pdf` | `https://tillamookcounty.gov/1496/Day-Use-Areas` |
| `tillamookcounty.gov/.../day_use_access_fees_qa.pdf` | `https://tillamookcounty.gov/1739/Annual-Day-Use-Access-Parking-Pass` |
| `tillamookcounty.gov/.../2025-01_woods_map_for_website.pdf` | `https://tillamookcounty.gov/1502/Woods-County-Campground` |
| `clatsopcounty.gov/media/11356` and `media/30996` | `https://www.clatsopcounty.gov/561/Parks` |
| `fws.gov/refuge/nestucca-bay/visit-us/trails` | `https://www.fws.gov/locations/nestucca-bay-national-wildlife-refuge` |
| `willamalane.org/park-rules` | `https://willamalane.org/about/rules` |
| `co.marion.or.us/PW/Parks/descriptions/Pages/eolabend.aspx` | `https://park-marioncounty.hub.arcgis.com/pages/eolabend` |

## Availability, snow, and fee updates

- **Mt. Hood snow readings (ADR 0027):** Live Natural Resources Conservation Service snow stations (December 28, 2026) and National Weather Service snow analysis estimates (valid December 29, 2026 at 06:00 Coordinated Universal Time) updated three shared-override listings while keeping earlier April 15, 2027 review dates. Trillium Lake and Kingsley Reservoir values are shown below for context only.

| Spot ID | Nearby snow station (measured December 28) | Measured depth / water equivalent | Estimated shore depth / water equivalent (December 29) |
| --- | --- | ---: | ---: |
| `frog-lake-west-bank` | Clear Lake (`401:OR:SNTL`, about 3 miles away) | 26 in / 5.3 in | 33 in (0.84 m) / 219 mm (8.6 in) |
| `mirror-lake-loop-bank` | Mud Ridge (`655:OR:SNTL`, about 4 miles away) | 36 in / 9.3 in | 42 in (1.06 m) / 290 mm (11.4 in) |
| `lower-twin-lake-shore` | Mud Ridge (`655:OR:SNTL`, about 3 miles away) | 36 in / 9.3 in | 40 in (1.01 m) / 276 mm (10.9 in) |
| `trillium-lake-dam-bank` (context) | None cited | Not cited | 37 in (0.95 m) / 263 mm (10.4 in) |
| `kingsley-reservoir-day-bank` (unchanged Dec 28) | Greenpoint (`504:OR:SNTL`, measured Dec 27) | 15 in / 5.0 in | 9 in (0.23 m) / 64 mm (2.5 in) |

- **Foster Reservoir (Sunnyside):** The live Oregon State Marine Board boating-access page confirmed Gedney Creek, Lewis Creek, and Calkins remain closed for low water (reservoir at 22 percent storage), while Sunnyside County Park remains open with about 6 feet of water over the ramp. `foster-reservoir-sunnyside-bank` stays active.
- **Clatsop County fee increase:** Clatsop County Parks' October 27, 2026 alert raises day-use parking from $5 to $10 per vehicle and annual passes from $30 to $50 starting January 1, 2027 at Carnahan, Klootchy Creek, Westport, John Day, and Cullaby Lake county parks. Existing fee-alert source entries (`clatsop-fee-increase-20261216`) were reconfirmed, and dated research-log notes were added to the two affected older-availability records: `necanicum-klootchy-creek-park-bank` and `john-day-clatsop-county-park-fishing-dock`.
- **Earlier review dates preserved and routine dates moved:** `willamette-independence-riverview-bank` keeps its grant-expiry review date `nextReviewAt: "2027-01-01"` (following the city's December 18 reopening notice while the August closure FAQ still names December 31), and `lost-lake-clatsop-east-inlet-bank` keeps its earlier winter road-and-gate review date `nextReviewAt: "2027-01-08"`. Twenty-three routine review dates moved to `2027-01-12` (14 days out): 16 from `2027-01-10` (11 active and 5 inactive) and 7 inactive unresolved records from `2027-01-08` (`town-lake-tillamook-fishing-dock`, `cape-meares-lake-bayocean-fishing-dock`, `small-fry-lake-promontory-youth-bank`, `north-santiam-fishermens-bend-overlook`, `john-day-clatsop-county-park-fishing-dock`, `north-fork-nehalem-county-park-bank`, and `nestucca-mugg-county-park-fishing-deck`).

## Water-quality sweep findings

All 162 older water-quality records moved to `checkedAt: "2026-12-29"` and `nextReviewAt: "2027-01-12"` after live checks found no new advisory affecting them:

- **Oregon Health Authority harmful algal blooms ArcGIS layer:** Returned 64 features (27 non-lifted) with no edits newer than December 21 (Penland Lake lifted December 21; Detroit Lake precaution edited December 19). Cross-checking non-lifted features against all 97 older Oregon water-quality records found zero missed advisories.
- **Clark County ArcGIS water alerts:** All regional, E. coli, and harmful algal bloom records report no current advisory.
- **Washington State Toxic Algae and Department of Health:** Both `nwtoxicalgae.org` (direct HTTP 200) and the three Washington Department of Health fish-advisory pages (headless Chromium HTTP 200) loaded cleanly with statewide mercury guidance unchanged.
- **City of Salem sewage leak:** All 26 Willamette River listings carrying the Salem sewage-leak water-contact notice already held December 28 water-quality checks. The City of Salem FlashAlert feed still displays the December 21 release stating testing is underway with no lift notice posted yet.
- **Archival water-quality PDFs:** Two static historical PDFs failed automated retrieval (the October 2022 Oregon Health Authority PDF returned a TLS certificate chain error, and the March 2023 Washington Department of Health press release returned HTTP 403). Live governing state advisory pages and ArcGIS layers superseded both archives for the December 29 sweep.

## Retained gated, login-walled, and offline records

- **Availability (3 of 136 retained at earlier dates):**
  - `round-lake-west-bank` (shared override revision 5, kept at `2026-12-21`): `https://www.cityofcamas.us/parksrec/page/round-lake-dam-trail-closure-122126` returned an HTTP 403 Drupal login page in headless Chromium. The city's public November 30 dam-gate notice did not confirm whether the December 21 closure was lifted or extended.
  - `or-elk-rock-bank` (shared override revision 5, kept at `2026-12-27`): `https://www.portland.gov/parks/elk-rock-island` returned HTTP 403 access denied and the City of Milwaukie master-plan PDF returned HTTP 404 in headless Chromium.
  - `salmon-river-knight-park-bank` (file-only, kept at `2026-12-14`): `https://secure.sos.state.or.us/oard/viewSingleRule.action?ruleVrsnRsn=289348` presented an interactive Oregon Secretary of State CAPTCHA challenge, which was not bypassed. Because the governing state rule could not be re-read, earlier dates were retained.
- **Stocking (16 of 250 retained) and seasonality (30 of 683 retained):**
  - Twenty-nine `ofc-*` records (15 stillwater stocking-tracked and 14 river or creek club records): public property pages loaded HTTP 200 (refreshing availability dates), while club stocking schedules and fishing reports require member login.
  - `indian-springs-trout-farm`: availability refreshed from live Oregon Department of Fish and Wildlife licensed-operator PDF, directory listing, and 2027 regulations, confirming closed/appointment-only status. Its website (`indianspringstroutfarm.com`) failed domain resolution (`ERR_NAME_NOT_RESOLVED`) in both direct requests and headless Chromium, so its stocking (`2026-12-24`) and seasonality (`2026-11-06`) dates stay retained.

## Required review questions for shared updates

1. **Verified project connection and saved revisions:** Read-only queries through the `bank-bend-supabase` project connector confirmed 173 saved overrides, 822 audit rows, and `audit_max_id = 822`, matching live `/api/availability`. All 11 proposed records in [data/availability-proposals-2026-12-31.json](../../data/availability-proposals-2026-12-31.json) passed the proposal validator `validateAvailabilityProposal` and dry-run helper `processAvailabilityProposal(..., false)` in `scripts/availability-maintenance.ts` against that snapshot with `11` `would-write` results and `0` conflicts. No production write has run yet from this branch; transactional application, audit-row readback, notification run, and live-map verification occur after merge and deployment.
2. **High-water inactive banks (ADR 0012):** Zero spots in `data/availability-proposals-2026-12-31.json` were deactivated or held inactive solely on modeled water levels. `tualatin-rood-bridge` stays inactive because the Oregon State Marine Board lists the boating access closed and no separate winter bank route is confirmed; `lewis-goerig-hayes-bridge-bank` stays active with high-flow bank context.
3. **Deep snow (ADR 0027):** Three inactive records in `data/availability-proposals-2026-12-31.json` use snow access reasoning (`frog-lake-west-bank`, `mirror-lake-loop-bank`, and `lower-twin-lake-shore`). Each reason explicitly separates measured December 28 snow station depths (Clear Lake 26 inches and 5.3 inches water equivalent; Mud Ridge 36 inches and 9.3 inches water equivalent, 3 to 4 miles away) from estimated December 29 National Weather Service shore depths (33, 42, and 40 inches), notes that depth directly along the forest roads or trails has not been measured, and explains why access is likely impractical.
4. **Review backlog check and status:** The pre-edit backlog check exited `0` across all 683 spots. Because the 11 shared-override updates in `data/availability-proposals-2026-12-31.json` are not yet applied to production, and because 3 availability records, 16 stocking records, and 30 seasonality records retain earlier dates due to login gates, HTTP 403/404 responses, a CAPTCHA challenge, or an offline domain, this update is **unfinished** on the live site until the proposal is applied post-merge and `node --experimental-strip-types scripts/check-review-backlog.ts` exits `0`.
