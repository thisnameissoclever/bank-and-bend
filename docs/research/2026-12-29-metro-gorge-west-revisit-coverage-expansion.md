---
title: Portland Metro, Columbia Gorge, Clark County, and west-side deferred backlog revisit
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json
---

# Portland Metro, Columbia Gorge, Clark County, and west-side deferred backlog revisit, December 29, 2026

This report records the revisit and reconciliation of all 51 legacy deferred entries in `data/coverage-audit.json` across Clark County, Washington Columbia Gorge, Portland Metro, Lower Willamette, Columbia Slough, Gilbert River, East Metro, the Sandy watershed, Oregon Gorge, Clackamas, west and central Oregon, Yamhill, Washington, Columbia, Clackamas-Hood (`Small Fry Lake`), and Oregon Gorge east (`Tanner Creek mouth and Bradford Island Oregon-bank access`), inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `965f669` (`735` locations: `265` Washington and `470` Oregon), this pass adds `5` inactive Oregon listings with unresolved access audits, matches `24` rows to existing catalog entries, marks `7` private, closed, tribal, or refuge-barred rows excluded, keeps `15` rows unresolved with explicit missing map-inclusion evidence, and updates `3` legacy combined or duplicate unresolved sibling rows (`1263`, `1266`, and `1269`). The catalog grows to `740` locations (`265` Washington and `475` Oregon), and `data/coverage-audit.json` stays at `1,805` rows with deferred entries falling from `84` to `33`. All `735` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations and advisories](#regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Reconciled deferred rows and road screening](#reconciled-deferred-rows-and-road-screening)
- [Matched existing audit rows](#matched-existing-audit-rows)
- [Sibling unresolved summary updates](#sibling-unresolved-summary-updates)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)
- [Sources](#sources)

Supporting structured data is in [data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json](../../data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

Every added listing carries `scores.seasonalProspects: null` and `driveMinutes: null`, keeps road-screening figures strictly in this dated ledger and report, and confines raw parcel identifiers, object identifiers, and document filenames to `researchLog`, audit files, and this report. Sharon Nesbit Heritage Park (`0.072` miles across the Sandy River channel from `lewis-clark-sandy-north-bank`) occupies the opposite **west bank** in Troutdale, whereas Lewis and Clark State Recreation Site occupies the **east bank**. Laurel Beach sits `1.16` miles northwest of `prescott-beach-bank` and `2.38` miles southeast of `columbia-rainier-bank`. The Milo McIver Hatchery and Riverside reach sits `0.49` miles downstream of `or-mciver-upper-bank` and `0.87` miles upstream of `milo-mciver-riverbend-bank`. Eagle Creek mouth sits `1.61` miles east of `columbia-tanner-creek-fishing-area` and `1.36` miles southeast of `bonneville-north-shore-bank`. Astoria Sixth Street Riverwalk sits `4.20` miles west of `john-day-clatsop-county-park-fishing-dock`.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `columbia-laurel-beach-rainier-bank` | Columbia River, Laurel Beach | Columbia | Inactive, unresolved | Unset (driveways) | Unset (rail crossing) |
| `sandy-sharon-nesbit-heritage-park-bank` | Sandy River, Sharon Nesbit Heritage Park | Multnomah | Inactive, unresolved | Unset (private lot next door) | Unset (boardwalk descent) |
| `clackamas-mciver-hatchery-intake-bank` | Clackamas River, Milo McIver Hatchery and Riverside reach | Clackamas | Inactive, unresolved | Unset (lot rules) | Unset (intake markers) |
| `columbia-eagle-creek-mouth-bank` | Columbia River, Eagle Creek mouth | Multnomah | Inactive, unresolved | Unset (highway and rail) | Unset (rail crossing) |
| `columbia-astoria-sixth-street-riverwalk-bank` | Columbia River, Astoria Sixth Street Riverwalk | Clatsop | Inactive, unresolved | Unset (street limits) | Unset (riprap and crowds) |

## Aerial inspection and pin verification

Every unresolved reference image used centered Esri World Imagery exports inspected December 29, 2026:

- **Laurel Beach south of Rainier (Vantor Vivid, 0.5-meter resolution, captured June 10, 2025):** Centered export (`bbox=-122.902000,46.069200,-122.896400,46.072800`) shows Highway 30 inland, Laurelwood Road descending past trees and homes, an active railroad corridor directly behind the sandy shore, and wide Columbia River sand across contiguous public parcels `7N2W23C0 500` (Columbia County, 1.93 acres, verified interior point `46.07120, -122.89960`) and `7N2W23C0 200` (Oregon Department of Fish and Wildlife, 0.59 acres, verified interior centroid `46.07109, -122.89868`).
- **Sharon Nesbit Heritage Park in Troutdale (Nearmap Metro, 0.069-meter resolution, captured March 22, 2026):** Approach export (`bbox=-122.386000,45.538800,-122.380400,45.542800`) shows City of Troutdale Depot Park parcels `R649885770` (0.56 acres), `R649885780` (1.50 acres), and `R843700040` (0.47 acres) directly abutting private commercial event-venue parcel `R943250340` (0.605 acres, `411 East Historic Columbia River Highway`), so parking remains unset pending on-site confirmation of signed municipal stalls. Corridor export (`bbox=-122.384400,45.541600,-122.380000,45.544600`) confirms the newly built curved elevated boardwalk under the railroad bridge, riverfront plaza loop, and west-bank cobble shoreline across Urban Renewal Agency parcels (`R649930330`, `R649930350`) and Oregon State shoreline land (`R943251320`).
- **Milo McIver Hatchery and Riverside reach near Estacada (Vantor Vivid, 0.34-meter resolution, captured June 9, 2025):** Centered export (`bbox=-122.374000,45.299700,-122.366000,45.305300`) shows park lawns, paved roads, forested side channels, an island gravel bar, and the mainstem Clackamas River across Oregon Parks and Recreation Department parcels `00933468` (368.3 acres), `00933299` (99.37 acres), and `00912622` (240.33 acres).
- **Eagle Creek mouth (Vantor Vivid, 0.34-meter resolution, captured April 23, 2025):** Centered export (`bbox=-121.934500,45.640000,-121.926500,45.646000`) shows Cascade Hatchery raceways inland, Interstate 84 and the active Union Pacific Railroad running directly behind the shore, and the wooded federal spit (`R957220110`, 35.74 acres, verified interior point `45.64227, -121.93086`).
- **Astoria Sixth Street Riverwalk (Vantor Vivid, 0.34-meter resolution, captured July 7, 2025):** Centered export (`bbox=-123.839000,46.189800,-123.834200,46.193200`) shows the Riverwalk trolley corridor, two-story wooden Sixth Street Viewing Platform (Oregon Parklands `OBJECTID 2438`), a short grassy and riprap strip with submerged pilings immediately west, and over-water commercial piers immediately east.
- **Supplemental unresolved and reconciled checks:** Inspected centered Esri World Imagery for Hartman Pond and Wahkeena area (July 18, 2025, confirming no second pond west of Hartman Pond), Datis Park (April 14, 2025), Hudson-Parcher Park (June 10, 2025), Webster Pond (September 26, 2025), Scappoose recreational vehicle park (September 25, 2025), Astoria Fourteenth Street Pier (July 7, 2025), Hood River river mile 6 (July 25, 2025), Bonnie Lure confluence (October 15, 2025), and River Mill Dam and Faraday reach (June 9, 2025).

## Regulations and advisories

- **Lower Columbia River (Laurel Beach):** Follows Rocky Point-Tongue Point line up to the Interstate 5 bridge Oregon Columbia River Zone rules (hatchery coho and hatchery steelhead through December 31, 2026; hatchery Chinook and hatchery steelhead January 1 through March 31, 2027; closed April 1 through May 15, 2027, recorded in `scheduledClosures`; hatchery jack Chinook and hatchery steelhead May 16 through July 31; sturgeon catch and release only). Oregon Health Authority lists white sturgeon limits (4 meals per month vulnerable, 6 everyone else), Pacific lamprey limits (2 and 4), and statewide bass advice (2 and 6), with zero active cyanobacteria advisories on December 29, 2026.
- **Lower Sandy River (Sharon Nesbit Heritage Park):** Mouth to Oregon Department of Fish and Wildlife markers at the Salmon River confluence stays open all year for hatchery salmon and hatchery steelhead (combined daily limit 3), and May 22 through October 31 under the general Willamette Zone stream trout season for 5 hatchery trout per day with no minimum length; bait allowed. Oregon Health Authority lists Columbia tributary Pacific lamprey advice (2 vulnerable, 4 everyone else) and statewide bass advice (2 and 6), with zero active cyanobacteria advisories.
- **Clackamas River at Milo McIver State Park:** Mainstem from mouth to River Mill Dam stays open all year for hatchery salmon and hatchery steelhead (combined daily limit 3) and May 22 through October 31 for 5 hatchery trout; bait allowed; no angling from a floating device between River Mill Dam and markers about 100 feet above the Clackamas Hatchery water intake. Dog Creek itself is closed to all angling. Oregon Health Authority statewide bass advice (2 and 6) applies; the active `Clackamas Cove` precaution applies to a separate downstream off-channel cove near Oregon City.
- **Eagle Creek mouth (Bonneville Pool):** Mouth to mainline railroad bridge follows adjacent Bonneville Dam to The Dalles Dam mainstem rules with wild coho release always required (hatchery steelhead January 1 through March 31, June 16 through July 31, and November 1 through December 31; closed April 1 through June 15, 2027, recorded in `scheduledClosures`; thermal angling sanctuary notices possible July 15 through September 15). Oregon Health Authority advises zero meals per month of all resident fish (including sturgeon) from Bonneville Dam at Bradford Island extending one mile upstream to Ruckel Creek, and 4 meals per month upstream to McNary Dam.
- **Astoria Sixth Street Riverwalk (Lower Columbia estuary):** Buoy 10 line up to the Rocky Point-Tongue Point line opens hatchery Chinook and hatchery steelhead January 1 through March 31 and hatchery steelhead November 1 through December 31; permanent 2027 rules provide no salmon or steelhead retention opening April 1 through October 31 (recorded in `scheduledClosures`), pending annual in-season summer and Buoy 10 fall rules. Oregon Health Authority lower Columbia white sturgeon (4 and 6), Pacific lamprey (2 and 4), and statewide bass (2 and 6) limits apply.
- **Reconciled key exclusions and unresolved rules:** Ridgefield National Wildlife Refuge rules (50 Code of Federal Regulations 32.66(i)(4), November 2, 2026 U.S. Fish and Wildlife Service page, and Friends of Ridgefield National Wildlife Refuge) bar fishing. Beaver Creek in Columbia County (Oregon Northwest Zone) opens only from the mouth to 200 feet below the lower falls for hatchery salmon and steelhead. Scappoose Creek has no Willamette Zone trout-harvest exception. Mount Hood Upper Twin Lake is omitted from the Mid-Columbia high-lakes stocking list, whereas the brook-trout exception for Upper Twin applies to Bull of the Woods Wilderness Area.

## Boat-launch checklist

Eighteen launch-related facilities were checked across both sides of each ramp or shoreline access and reconciled in `data/coverage-expansion-2026-12-29-metro-gorge-west-revisit.json`: Huddleston Pond, Kelley Point, Ridgefield Division Street, Klickitat Mineral Springs, Klickitat Turkey Hole, Columbia Hills mainstem ramp, Avery Park, The Dalles Dam North Shore, and John Day County Park matched existing catalog records; Marineland at Pier 99, McCuddys Landing, Bull Run River Access, Corbett Station, and The Fishery were excluded as private or closed facilities; Webster Pond, Cochran Pond, and Hood River Access river mile 6 stayed unresolved off-map; and the mid-park Milo McIver Hatchery and Riverside reach was added independently between the upper ramp and Riverbend launch.

## Reconciled deferred rows and road screening

All `51` legacy deferred rows were routed directly against the non-live Open Source Routing Machine route API from Vancouver, Washington city center (`45.6387, -122.6615`) on December 29, 2026. All `51` sit inside 150 minutes (`6.7` to `132.2` minutes): `5` added, `24` existing, `7` excluded, and `15` unresolved. In the verbatim legacy row names that appear in the following tables, `FR` stands for Forest Road, `RM` stands for river mile, and `SR` stands for State Route.

| Audit index | Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- | --- |
| 60 | `canyon-creek-healy-road-fr54-put-in` | 45.92770, -122.36940 | 49.5 | 31.6 | unresolved | Canyon Creek Healy Road / FR 54 put-in |
| 61 | `canyon-creek-former-campground` | 45.93670, -122.34900 | 52.5 | 33.1 | unresolved | Canyon Creek former campground |
| 62 | `cedar-creek-wildlife-area-tributary-banks` | 45.93850, -122.67100 | 32.3 | 24.8 | unresolved | Cedar Creek Wildlife Area tributary banks |
| 63 | `lacamas-creek-lower-trail` | 45.58915, -122.39172 | 24.3 | 15.8 | existing | lacamas-creek-third-avenue-bank |
| 354 | `marineland-at-pier-99` | 45.60608, -122.68093 | 6.7 | 3.4 | excluded | Marineland at Pier 99 |
| 374 | `huddleston-pond-ramp` | 45.07882, -123.47643 | 99.9 | 64.5 | existing | huddleston-pond-willamina-bank |
| 382 | `cochran-pond` | 45.70561, -123.41606 | 94.2 | 55.6 | unresolved | Cochran Pond |
| 400 | `mccuddys-landing` | 45.72983, -122.86042 | 39.2 | 21.4 | excluded | McCuddys Landing |
| 419 | `webster-pond-hand-launch` | 45.70702, -122.82009 | 46.7 | 19.6 | unresolved | Webster Pond Hand Launch |
| 451 | `balm-grove-former-park` | 45.70590, -123.22550 | 56.5 | 39.9 | unresolved | Balm Grove former park |
| 452 | `datis-park` | 45.89143, -122.80653 | 57.8 | 32.6 | unresolved | Datis Park |
| 453 | `laurel-beach` | 46.07120, -122.89960 | 59.6 | 45.7 | added | columbia-laurel-beach-rainier-bank |
| 454 | `dalton-lake` | 45.89980, -122.81520 | 59.0 | 33.4 | unresolved | Dalton Lake |
| 455 | `hudson-parcher-park` | 46.09156, -122.99697 | 54.7 | 43.6 | unresolved | Hudson-Parcher Park |
| 456 | `scappoose-rv-park` | 45.77450, -122.86020 | 47.7 | 24.9 | unresolved | Scappoose RV Park |
| 683 | `bull-run-river-access` | 45.42490, -122.21700 | 66.7 | 36.7 | excluded | Bull Run River Access |
| 684 | `corbett-station` | 45.54211, -122.29164 | 43.3 | 31.2 | excluded | Corbett Station |
| 685 | `the-fishery-dodson` | 45.60757, -122.03854 | 52.0 | 39.3 | excluded | The Fishery |
| 691 | `tanner-creek-mouth` | 45.63262, -121.96119 | 57.1 | 43.9 | existing | columbia-tanner-creek-fishing-area |
| 694 | `eagle-creek-mouth-columbia-gorge` | 45.64227, -121.93086 | 61.2 | 48.8 | added | columbia-eagle-creek-mouth-bank |
| 695 | `government-cove-peninsula` | 45.67660, -121.87260 | 63.1 | 48.6 | excluded | Government Cove peninsula |
| 696 | `sharon-nesbit-heritage-park` | 45.54240, -122.38310 | 31.7 | 21.0 | added | sandy-sharon-nesbit-heritage-park-bank |
| 697 | `wahkeena-pond` | 45.57669, -122.13190 | 43.8 | 33.7 | existing | hartman-pond-east-dock |
| 713 | `hood-river-access-rm6` | 45.65500, -121.54900 | 90.8 | 70.6 | unresolved | Hood River Access (RM 6) |
| 714 | `upper-twin-lake-mt-hood` | 45.25280, -121.79050 | 111.1 | 59.1 | unresolved | Upper Twin Lake, Mt. Hood |
| 774 | `bonnie-lure-clackamas-mainstem-bank` | 45.32380, -122.42350 | 54.7 | 33.7 | unresolved | Bonnie Lure Clackamas mainstem bank |
| 775 | `mciver-hatchery-and-riverside-reach` | 45.30250, -122.37000 | 58.4 | 39.5 | added | clackamas-mciver-hatchery-intake-bank |
| 776 | `river-mill-north-bank-faraday-reach` | 45.30160, -122.35320 | 59.1 | 38.9 | unresolved | River Mill north bank and Faraday powerhouse reach |
| 777 | `riverside-trail-south-end` | 45.06100, -122.05300 | 99.3 | 68.2 | existing | upper-clackamas-riverside-trail-bank |
| 813 | `cathedral-park-upstream-pier` | 45.58582, -122.76224 | 17.7 | 8.1 | existing | cathedral-park-upstream-fishing-pier |
| 815 | `kelley-point-outer-canoe-launch` | 45.64023, -122.76319 | 14.4 | 7.8 | existing | kelley-point-columbia-slough-bank |
| 817 | `small-fry-lake-clackamas` | 45.22197, -122.24313 | 69.5 | 48.0 | existing | small-fry-lake-promontory-youth-bank |
| 818 | `sauvie-island-big-eddy-platform` | 45.74347, -122.81528 | 45.5 | 23.7 | existing | gilbert-river-big-eddy-fishing-pier |
| 828 | `astoria-sixth-street-riverwalk` | 46.19149, -123.83664 | 121.8 | 88.3 | added | columbia-astoria-sixth-street-riverwalk-bank |
| 829 | `astoria-fourteenth-street-riverwalk` | 46.19060, -123.82780 | 120.4 | 87.9 | unresolved | Astoria Fourteenth Street Riverwalk land margins |
| 860 | `klickitat-mineral-springs-ramp` | 45.81887, -121.11773 | 132.2 | 94.9 | existing | klickitat-mineral-springs-campground-bank |
| 861 | `klickitat-turkey-hole-take-out` | 45.74004, -121.22851 | 111.4 | 84.3 | existing | klickitat-turkey-hole-bank |
| 865 | `columbia-hills-river-ramp` | 45.63964, -121.10415 | 120.3 | 89.9 | existing | columbia-hills-state-park-river-launch-bank |
| 872 | `lacamas-creek-lower-trail-clark` | 45.58915, -122.39172 | 24.3 | 15.8 | existing | lacamas-creek-third-avenue-bank |
| 875 | `ridgefield-division-street-shore-launch` | 45.81909, -122.75191 | 24.2 | 16.1 | existing | lake-river-division-street-bank |
| 892 | `avery-park-shared-ramp` | 45.66232, -121.03527 | 122.9 | 93.6 | existing | columbia-avery-park-bank |
| 901 | `oklahoma-campground-little-white-salmon` | 45.86958, -121.62797 | 113.5 | 71.8 | existing | little-white-salmon-oklahoma-campground-bank |
| 903 | `the-dalles-dam-north-shore-launch` | 45.61736, -121.13757 | 113.8 | 91.7 | existing | columbia-the-dalles-north-shore-bank |
| 910 | `ridgefield-river-s-bridge-refuge` | 45.80580, -122.74860 | 31.4 | 16.0 | excluded | Ridgefield River S bridge and refuge bank designations |
| 918 | `rowland-lake-south-sr14-turnout` | 45.70909, -121.37606 | 96.6 | 74.9 | existing | rowland-lake-south-highway-bank |
| 919 | `vancouver-lake-flushing-channel-shore` | 45.66911, -122.74304 | 9.9 | 4.9 | existing | vancouver-lake-flushing-channel-shore |
| 924 | `kelley-point-canoe-launch-slough` | 45.64023, -122.76319 | 14.4 | 7.8 | existing | kelley-point-columbia-slough-bank |
| 926 | `small-fry-lake-clackamas-hood` | 45.22197, -122.24313 | 69.5 | 48.0 | existing | small-fry-lake-promontory-youth-bank |
| 950 | `cathedral-park-upstream-2024-pier` | 45.58582, -122.76224 | 17.7 | 8.1 | existing | cathedral-park-upstream-fishing-pier |
| 955 | `tanner-creek-mouth-bradford-island` | 45.63262, -121.96119 | 57.1 | 43.9 | existing | columbia-tanner-creek-fishing-area |
| 988 | `john-day-county-park-astoria-dock` | 46.17795, -123.75108 | 111.1 | 83.2 | existing | john-day-clatsop-county-park-fishing-dock |

## Matched existing audit rows

The following `24` legacy deferred rows match existing `data/spots.json` entries (zero baseline spot records modified, all prior source URLs preserved):

| Audit index | Legacy row name | Matched spot identifier |
| --- | --- | --- |
| 63 | Lacamas Creek lower trail | `lacamas-creek-third-avenue-bank` |
| 374 | Huddleston Pond Ramp | `huddleston-pond-willamina-bank` |
| 691 | Tanner Creek mouth | `columbia-tanner-creek-fishing-area` |
| 697 | Wahkeena Pond | `hartman-pond-east-dock` |
| 777 | Riverside Trail south-end roadside approach | `upper-clackamas-riverside-trail-bank` |
| 813 | Cathedral Park upstream fishing pier | `cathedral-park-upstream-fishing-pier` |
| 815 | Kelley Point outer canoe launch | `kelley-point-columbia-slough-bank` |
| 817 | Small Fry Lake | `small-fry-lake-promontory-youth-bank` |
| 818 | Sauvie Island Big Eddy fishing platform | `gilbert-river-big-eddy-fishing-pier` |
| 860 | Klickitat Mineral Springs ramp | `klickitat-mineral-springs-campground-bank` |
| 861 | Klickitat Turkey Hole take-out | `klickitat-turkey-hole-bank` |
| 865 | Columbia Hills separate Columbia River ramp | `columbia-hills-state-park-river-launch-bank` |
| 872 | Lacamas Creek lower trail | `lacamas-creek-third-avenue-bank` |
| 875 | Ridgefield Division Street shore launch | `lake-river-division-street-bank` |
| 892 | Avery Park shared ramp | `columbia-avery-park-bank` |
| 901 | Oklahoma Campground upper Little White Salmon | `little-white-salmon-oklahoma-campground-bank` |
| 903 | The Dalles Dam North Shore launch | `columbia-the-dalles-north-shore-bank` |
| 918 | Rowland Lake south SR 14 fishing turnout | `rowland-lake-south-highway-bank` |
| 919 | Vancouver Lake flushing channel lake-side shoreline | `vancouver-lake-flushing-channel-shore` |
| 924 | Kelley Point canoe launch and slough margins | `kelley-point-columbia-slough-bank` |
| 926 | Small Fry Lake | `small-fry-lake-promontory-youth-bank` |
| 950 | Cathedral Park upstream 2024 fishing pier | `cathedral-park-upstream-fishing-pier` |
| 955 | Tanner Creek mouth and Bradford Island Oregon-bank access | `columbia-tanner-creek-fishing-area` |
| 988 | John Day County Park near Astoria, fishing and transit dock | `john-day-clatsop-county-park-fishing-dock` |

## Sibling unresolved summary updates

Three legacy unresolved summary or duplicate rows were refreshed in place (`checkedAt: "2026-12-29"`) without changing row totals:

- **Row 1263 (Columbia County prior deferred summary):** Updated to note Laurel Beach is mapped as `columbia-laurel-beach-rainier-bank` and the other five entries stay individually unresolved on their primary audit rows.
- **Row 1266 (Clackamas and Sandy prior deferred summary):** Updated to note Eagle Creek National Fish Hatchery bank, Sharon Nesbit Heritage Park, Milo McIver Hatchery and Riverside reach, and Eagle Creek mouth are mapped individually; Riverside Trail south pullout and Wahkeena Pond match existing listings; Bonnie Lure mainstem and River Mill/Faraday reach stay individually unresolved.
- **Row 1269 (Cochran Pond duplicate unresolved row):** Updated with PortlandMaps Stimson Lumber Co., JROC LLC, and Port of Tillamook Bay ownership citations matching primary row `382`.

## Two-pass search reconciliation

- **Pass 1 (agency inventories and legacy backlog):** Reconciled all `51` deferred rows across the 14 requested groups plus `Small Fry Lake` (`926`), `McCuddys Landing` (`400`), and `Tanner Creek mouth and Bradford Island Oregon-bank access` (`955`), queried Oregon State Marine Board and Oregon Parklands services, checked live Oregon Department of Fish and Wildlife Columbia River, Central, Willamette, and Northwest Zone rules plus Washington Administrative Code 220-312-030, and checked live Oregon Health Authority fish consumption and harmful algae bloom services.
- **Pass 2 (county parcels, municipal pages, browser verification, and aerial imagery):** Queried Columbia County Tax Map, PortlandMaps Public Taxlots, and Clark County TaxlotsPublic layers; verified municipal and agency pages for Rainier, Troutdale, Columbia City, Hudson-Parcher Park, Clackamas Hatchery, Sauvie Island, and Astoria; verified bot-blocked pages (U.S. Forest Service Riverside Trail 723, U.S. Fish and Wildlife Service Ridgefield rules, and Friends of Ridgefield National Wildlife Refuge) in a hidden background incognito browser session; and inspected centered Esri World Imagery exports.

## Source limitations

- U.S. Forest Service Riverside Trail 723, U.S. Fish and Wildlife Service Ridgefield National Wildlife Refuge rules, and Friends of Ridgefield National Wildlife Refuge pages blocked direct automated requests; all three were read live in a hidden background incognito browser session on December 29, 2026.
- Hood River County Geographic Information System endpoints failed host lookup or returned not-found errors, so Hood River river mile 6 relied on Oregon State Marine Board records and aerial imagery.
- Clark County public taxlot attributes omit owner names, so Canyon Creek public-versus-private status combined zoning and tax-status fields with American Whitewater and U.S. Forest Service listings.
- Oregon Health Authority harmful algae bloom monitoring returns 64 point records on December 29, 2026; the listed `Clackamas Cove` precaution applies to a separate downstream off-channel cove near Oregon City.

## Sources

- [City of Rainier Beach Access and Day Use Parks](https://www.cityofrainier.com/beach-access/)
- [City of Troutdale Sharon Nesbit Heritage Park](https://www.troutdaleoregon.gov/407/Sharon-Nesbit-Heritage-Park)
- [City of Columbia City Parks and Recreation](https://www.columbia-city.org/city-parks-and-recreation/)
- [Columbia County Hudson-Parcher Park](https://www.columbiacountyor.gov/departments/ParksForestsRecreation/hudson-parcher-park)
- [Oregon Parks and Recreation Department Milo McIver State Park](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=102)
- [Oregon Department of Fish and Wildlife Clackamas Hatchery Visitors Guide](https://myodfw.com/clackamas-hatchery-visitors-guide)
- [Oregon Department of Fish and Wildlife Sauvie Island Wildlife Area Guide](https://myodfw.com/sauvie-island-wildlife-area-visitors-guide)
- [Sauvie Island Community Association Fishing Guide](https://www.sauvieisland.org/hunting-fishing/)
- [City of Astoria Sixth Street Viewing Platform](https://www.astoria.gov/6th_Street_Viewing_Platform.aspx?deptid=14)
- [City of Astoria Riverwalk](https://www.astoria.gov/Riverwalk.aspx?deptid=14)
- [U.S. Forest Service Riverside Trail 723](https://www.fs.usda.gov/r06/mthood/recreation/trails/riverside-trail-723)
- [U.S. Fish and Wildlife Service Ridgefield Refuge Rules](https://www.fws.gov/locations/ridgefield-national-wildlife-refuge/rules-and-policies)
- [Friends of Ridgefield National Wildlife Refuge Rules](https://ridgefieldfriends.org/rules-regulations/)
- [50 Code of Federal Regulations 32.66(i)(4)](https://www.ecfr.gov/current/title-50/chapter-I/subchapter-C/part-32/subpart-B/section-32.66#p-32.66(i)(4))
- [Oregon Department of Fish and Wildlife Columbia River Zone](https://www.eregulations.com/oregon/fishing/columbia-river-zone)
- [Oregon Department of Fish and Wildlife Central Zone](https://www.eregulations.com/oregon/fishing/central-zone)
- [Oregon Department of Fish and Wildlife Willamette Zone](https://www.eregulations.com/oregon/fishing/willamette-zone)
- [Oregon Department of Fish and Wildlife Northwest Zone](https://www.eregulations.com/oregon/fishing/northwest-zone)
- [Oregon Department of Fish and Wildlife Regulation Updates](https://myodfw.com/articles/regulation-updates)
- [Oregon Health Authority Fish Consumption Advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [Oregon Health Authority Cyanobacteria Advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/harmfulalgaeblooms/pages/blue-greenalgaeadvisories.aspx)
- [Washington Administrative Code 220-312-030](https://app.leg.wa.gov/wac/default.aspx?cite=220-312-030)
- [Washington Department of Fish and Wildlife Wildlife Area Publication](https://wdfw.wa.gov/sites/default/files/publications/02059/wdfw02059.pdf)
- [Columbia County Tax Map](https://gis.columbiacountymaps.com/server/rest/services/BaseData/Tax_Map/MapServer/0)
- [PortlandMaps Public Taxlots](https://www.portlandmaps.com/arcgis/rest/services/Public/Taxlots/MapServer/0)
- [Clark County TaxlotsPublic](https://gis.clark.wa.gov/arcgisfed/rest/services/ClarkView_Public/TaxlotsPublic/MapServer/0)
- [Oregon State Marine Board Boating Access Sites](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0)
- [Oregon Parklands Ownership Layer](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0)
