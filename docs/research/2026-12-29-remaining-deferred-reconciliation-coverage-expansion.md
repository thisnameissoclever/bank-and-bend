---
title: Remaining deferred Oregon audit backlog reconciliation
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json
---

# Remaining deferred Oregon audit backlog reconciliation, December 29, 2026

This report records the revisit and reconciliation of all 33 remaining deferred entries in `data/coverage-audit.json` across 12 Oregon coverage groups inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `247c2f9` (`740` locations: `265` Washington and `475` Oregon), this pass adds `2` inactive Oregon listings with unresolved access audits, matches `27` deferred rows directly to existing catalog records, unpacks `3` bundled rows (`952`, `969`, and `990`) into `5` individual rows (`1` added, `2` existing, and `2` off-map unresolved), moves `2` Oregon Fishing Club login-gated summary rows (`838` and `960`) to unresolved, and refreshes `2` sibling summary rows (`1274` and `1285`). The catalog grows to `742` locations (`265` Washington and `477` Oregon), and `data/coverage-audit.json` grows from `1,805` to `1,810` rows with deferred entries falling from `33` to `0`. All `740` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations and advisories](#regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Reconciled deferred rows and road screening](#reconciled-deferred-rows-and-road-screening)
- [Matched existing audit rows](#matched-existing-audit-rows)
- [Sibling summary updates](#sibling-summary-updates)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)
- [Sources](#sources)

Supporting structured data is in [data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json](../../data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

Both added listings carry `scores.seasonalProspects: null`, `driveMinutes: null`, `history.visited: false`, `history.notes: ""`, and an ADR 0028 `availability.internalNote` explaining why each spot is inactive, the governing source citation, and where future reviewers should recheck. Road-screening figures stay strictly inside this dated report and ledger. North Nehalem Fish Hatchery sits `0.209` miles west of `north-fork-nehalem-county-park-bank` downstream of the Highway 53 bridge. Lewis and Clark River Boat Ramp sits `1.473` miles southeast (upstream) of `lewis-clark-river-north-netul-bank`.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `north-fork-nehalem-hatchery-bank` | North Fork Nehalem River, North Nehalem Hatchery bank and platform | Clatsop | Inactive, unresolved | Unset (visitor stalls) | Unset (canopy and weir) |
| `lewis-clark-river-county-ramp-bank` | Lewis and Clark River, Clatsop County boat ramp bank | Clatsop | Inactive, unresolved | Unset (upland title) | Unset (ramp lane and mud) |

## Aerial inspection and pin verification

Imagery checks inspected centered Esri World Imagery exports and Oregon Statewide Imagery Program (OSIP) 2024 exports on December 29, 2026:

- **North Nehalem Fish Hatchery (Vantor Vivid, 0.34-meter resolution, captured July 23, 2025):** Wide (`bbox=-123.779000,45.809900,-123.770000,45.815500`) and close (`bbox=-123.778240,45.811920,-123.774240,45.814720`) exports show the hatchery raceways, paved yard, fish weir across the channel, and Highway 53 bridge upstream to the east, with dense riparian canopy obscuring the bank openings, posted deadline markers, and disability-permit platform.
- **Lewis and Clark River Boat Ramp (Vantor Vivid, 0.34-meter resolution, captured July 7, 2025):** Centered export (`bbox=-123.855920,46.100780,-123.850920,46.104380`) shows Netel Bridge, Logan Road curving along the west bank, a gravel pullout and launch bend, a narrow grassy verge to the south, and brushy shoreline north of the launch surrounded by rural residential and pasture parcels.
- **Condor Bridge and Jackson's Drift (Esri plus OSIP 2024):** Condor Bridge (April 17, 2024 Esri and OSIP 2024) and Jackson's Drift (October 29, 2019 Esri and OSIP 2024), along with the wider Hebo corridor OSIP 2024 export, show active dairy pasture surrounding the Highway 101 bridge and the Three Rivers confluence bend with no signed public day-use lot outside private farmland and highway right-of-way.

## Regulations and advisories

- **North Fork Nehalem River (North Nehalem Hatchery):** Mouth to the Highway 53 bridge stays open all year for hatchery steelhead, with permanent Northwest Zone Chinook rules superseded December 1 through December 31, 2026 by a temporary Oregon Department of Fish and Wildlife closure on Chinook angling and retention. Angling from the dedicated hatchery platform requires a Disabled Veteran Angling License, Oregon Disabilities Hunting and Fishing Permit, Wheelchair License, or Blind Angler's License. Oregon Health Authority lists statewide bass advice (2 meals per month for vulnerable groups, 6 for everyone else) and zero active cyanobacteria advisories for this river.
- **Lewis and Clark River (Clatsop County boat ramp):** Alternate Highway 101 bridge to 200 feet below Warrenton Reservoir Dam stays open all year for hatchery steelhead and hatchery Chinook salmon with bait allowed; a Columbia River Basin Endorsement is required for salmon and steelhead. River stocking parity matches `lewis-clark-river-north-netul-bank` (`no-record`, zero catchable trout plants). Oregon Health Authority lists zero active cyanobacteria advisories and no reach-specific salmon or steelhead consumption limit for this river; regional Columbia tributary Pacific lamprey advice (2 and 4) and statewide bass advice (2 and 6) apply.
- **Active advisories noted on matched existing listings:** Oregon Health Authority harmful algae bloom ArcGIS service returned 64 records on December 29, 2026, with active Precautions continuing on North Fork Santiam River (`OBJECTID 131`, matched to rows `812` and `940`) and Devils Lake (`OBJECTID 119`, matched to rows `820` and `928`).

## Boat-launch checklist

Eighteen launch-related facilities were verified across both ramp sides in `data/coverage-expansion-2026-12-29-remaining-deferred-reconciliation.json`: Buena Vista, Green's Bridge, Fishermen's Bend, Cheadle Lake, Sandpoint Park, Knappa Docks, Mugg Park (adjoining private Nestucca Sporting Goods ramp `OBJECTID 100`), Cape Meares Lake ramp, Hyak Park, Knight Park, Farmer Creek, Fishers Point, Woods Bridge, Corvallis North Riverfront Park (confirmed as Michael's Landing `OBJECTID 1027`), Lake Lytle 12th Avenue, and Memaloose Point matched existing catalog listings; Lewis and Clark River Boat Ramp (`OBJECTID 1401`) and Nehalem Fish Hatchery (`OBJECTID 327`) were added as inactive unresolved Oregon records.

## Reconciled deferred rows and road screening

All 33 remaining deferred rows plus 5 unpacked individual rows (`1805` through `1809`) are reconciled below using non-live Open Source Routing Machine road durations from Vancouver, Washington city center (`45.6387, -122.6615`). Existing listing `nestucca-woods-county-campground-bank` (`979`) routed at `151.0` minutes and stays on the map without removal.

| Audit index | Name | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- | --- |
| 809 | Buena Vista County Park boat ramp and bank | 44.76836, -123.14795 | 102.3 | 73.9 | existing | `willamette-buena-vista-park-bank` |
| 811 | Green's Bridge | 44.70780, -122.97205 | 96.6 | 73.9 | existing | `north-santiam-greens-bridge-angler-access` |
| 812 | Fishermen's Bend fishing overlook | 44.75738, -122.51957 | 108.2 | 83.8 | existing | `north-santiam-fishermens-bend-overlook` |
| 819 | Cheadle Lake Regional Park | 44.51970, -122.89177 | 118.2 | 92.4 | existing | `cheadle-lake-main-park-fishing-access` |
| 820 | Sandpoint Park lake beach | 44.98706, -123.98632 | 142.9 | 94.8 | existing | `devils-lake-sandpoint-park-bank` |
| 821 | Knappa Docks and alternative banks | 46.18756, -123.58889 | 101.5 | 75.2 | existing | `columbia-knappa-docks-bank` |
| 824 | Trask River Hospital Hole paid bank | 45.46030, -123.86108 | 116.1 | 82.2 | existing | `trask-river-hospital-hole-paid-bank` |
| 830 | Mugg County Park casting deck | 45.20630, -123.96037 | 149.7 | 97.0 | existing | `nestucca-mugg-county-park-fishing-deck` |
| 832 | Cape Meares Loop boat ramp and roadside bank | 45.50448, -123.94852 | 124.2 | 88.2 | existing | `cape-meares-lake-bayocean-roadside-bank` |
| 836 | Wilson River Footbridge trail access | 45.56175, -123.58658 | 85.6 | 61.5 | existing | `wilson-river-footbridge-day-use-bank` |
| 837 | Gnat Creek campground and walk-in bank | 46.17725, -123.50131 | 93.4 | 70.1 | existing | `gnat-creek-campground-bank` |
| 838 | Oregon Fishing Club member properties | login-gated | n/a | n/a | unresolved | Oregon Fishing Club member properties |
| 922 | Green's Bridge | 44.70780, -122.97205 | 96.6 | 73.9 | existing | `north-santiam-greens-bridge-angler-access` |
| 927 | Cheadle Lake main ramp and River Road route | 44.51970, -122.89177 | 118.2 | 92.4 | existing | `cheadle-lake-main-park-fishing-access` |
| 928 | Sandpoint Park beach and hand entry | 44.98706, -123.98632 | 142.9 | 94.8 | existing | `devils-lake-sandpoint-park-bank` |
| 933 | Hyak Park ramp margins | 44.63824, -123.16020 | 107.4 | 81.5 | existing | `willamette-hyak-park-bank` |
| 940 | Fishermen's Bend accessible fishing overlook | 44.75738, -122.51957 | 108.2 | 83.8 | existing | `north-santiam-fishermens-bend-overlook` |
| 941 | Knappa Docks and tidal beach | 46.18756, -123.58889 | 101.5 | 75.2 | existing | `columbia-knappa-docks-bank` |
| 945 | Lewis and Clark River County ramp | 46.10258, -123.85342 | 136.0 | 94.7 | added | `lewis-clark-river-county-ramp-bank` |
| 951 | Wilson River Footbridge Day Use shoreline | 45.56175, -123.58658 | 85.6 | 61.5 | existing | `wilson-river-footbridge-day-use-bank` |
| 952 | Gnat Creek Campground and hatchery river edges | 46.17725, -123.50131 | 93.4 | 70.1 | duplicate | Unpacked across `837` and `1805` |
| 960 | Club properties absent from the public sitemap | login-gated | n/a | n/a | unresolved | Club properties absent from the public sitemap |
| 968 | Three Rivers public fishing hole below Cedar Creek Hatchery | 45.21428, -123.84710 | 139.4 | 92.8 | existing | `three-rivers-cedar-creek-hatchery-public-bank` |
| 969 | Condor Bridge and Jackson's Drift near Hebo | 45.24140, -123.86260 | 139.5 | 99.4 | duplicate | Unpacked into `1808` and `1809` |
| 973 | Knight Park Salmon River bank fishing boundary recheck | 45.04069, -123.99366 | 144.0 | 94.5 | existing | `salmon-river-knight-park-bank` |
| 977 | Farmer Creek public ramp margins | 45.25143, -123.84751 | 137.9 | 98.2 | existing | `nestucca-farmer-creek-vicinity-bank` |
| 978 | Fishers Point county drift-boat access and Fisher Tract alias | 45.19323, -123.95505 | 147.1 | 95.9 | existing | `nestucca-fishers-point-bank` |
| 979 | Woods County Campground riverside access | 45.21128, -123.95447 | 151.0 | 97.4 | existing | `nestucca-woods-county-campground-bank` |
| 980 | Nedonna Pond public walk-in and parking | 45.64348, -123.94027 | 135.5 | 99.3 | existing | `nedonna-pond-west-side-bank` |
| 981 | Corvallis North Riverfront Park boat and shore margins | 44.56975, -123.25588 | 117.5 | 88.6 | existing | `willamette-michaels-landing-bank` |
| 989 | Lake Lytle 12th Avenue launch and north banks | 45.62720, -123.93882 | 139.0 | 100.3 | existing | `lake-lytle-12th-avenue-north-shore` |
| 990 | North Fork Nehalem county bank and state hatchery platform | 45.81270, -123.77450 | 110.6 | 81.6 | duplicate | Unpacked into `1806` and `1807` |
| 991 | Memaloose Point Tillamook Bay launch-side banks | 45.47118, -123.89109 | 118.8 | 84.2 | existing | `tillamook-bay-memaloose-point-bank` |
| 1805 | Gnat Creek Hatchery river bank | 46.16905, -123.48782 | 91.2 | 69.0 | existing | `gnat-creek-hatchery-bank` |
| 1806 | North Fork Nehalem County Park bank | 45.81173, -123.77256 | 110.2 | 81.5 | existing | `north-fork-nehalem-county-park-bank` |
| 1807 | North Nehalem Fish Hatchery bank and accessible platform | 45.81332, -123.77624 | 110.6 | 81.6 | added | `north-fork-nehalem-hatchery-bank` |
| 1808 | Condor Bridge (Nestucca River at US 101 north of Hebo) | 45.24140, -123.86260 | 139.5 | 99.4 | unresolved | Off-map unresolved |
| 1809 | Jackson's Drift (Nestucca River above Three Rivers confluence) | 45.23436, -123.87469 | 144.1 | 101.2 | unresolved | Off-map unresolved |

## Matched existing audit rows

Twenty-seven deferred rows and two unpacked individual rows (`1805` and `1806`) match existing `data/spots.json` entries with zero baseline spot records modified and all prior `sourceUrls` preserved:

| Audit index | Row name | Matched spot identifier |
| --- | --- | --- |
| 809 | Buena Vista County Park boat ramp and bank | `willamette-buena-vista-park-bank` |
| 811 | Green's Bridge | `north-santiam-greens-bridge-angler-access` |
| 812 | Fishermen's Bend fishing overlook | `north-santiam-fishermens-bend-overlook` |
| 819 | Cheadle Lake Regional Park | `cheadle-lake-main-park-fishing-access` |
| 820 | Sandpoint Park lake beach | `devils-lake-sandpoint-park-bank` |
| 821 | Knappa Docks and alternative banks | `columbia-knappa-docks-bank` |
| 824 | Trask River Hospital Hole paid bank | `trask-river-hospital-hole-paid-bank` |
| 830 | Mugg County Park casting deck | `nestucca-mugg-county-park-fishing-deck` |
| 832 | Cape Meares Loop boat ramp and roadside bank | `cape-meares-lake-bayocean-roadside-bank` |
| 836 | Wilson River Footbridge trail access | `wilson-river-footbridge-day-use-bank` |
| 837 | Gnat Creek campground and walk-in bank | `gnat-creek-campground-bank` |
| 922 | Green's Bridge | `north-santiam-greens-bridge-angler-access` |
| 927 | Cheadle Lake main ramp and River Road route | `cheadle-lake-main-park-fishing-access` |
| 928 | Sandpoint Park beach and hand entry | `devils-lake-sandpoint-park-bank` |
| 933 | Hyak Park ramp margins | `willamette-hyak-park-bank` |
| 940 | Fishermen's Bend accessible fishing overlook | `north-santiam-fishermens-bend-overlook` |
| 941 | Knappa Docks and tidal beach | `columbia-knappa-docks-bank` |
| 951 | Wilson River Footbridge Day Use shoreline | `wilson-river-footbridge-day-use-bank` |
| 968 | Three Rivers public fishing hole below Cedar Creek Hatchery | `three-rivers-cedar-creek-hatchery-public-bank` |
| 973 | Knight Park Salmon River bank fishing boundary recheck | `salmon-river-knight-park-bank` |
| 977 | Farmer Creek public ramp margins | `nestucca-farmer-creek-vicinity-bank` |
| 978 | Fishers Point county drift-boat access and Fisher Tract alias | `nestucca-fishers-point-bank` |
| 979 | Woods County Campground riverside access | `nestucca-woods-county-campground-bank` |
| 980 | Nedonna Pond public walk-in and parking | `nedonna-pond-west-side-bank` |
| 981 | Corvallis North Riverfront Park boat and shore margins | `willamette-michaels-landing-bank` |
| 989 | Lake Lytle 12th Avenue launch and north banks | `lake-lytle-12th-avenue-north-shore` |
| 991 | Memaloose Point Tillamook Bay launch-side banks | `tillamook-bay-memaloose-point-bank` |
| 1805 | Gnat Creek Hatchery river bank | `gnat-creek-hatchery-bank` |
| 1806 | North Fork Nehalem County Park bank | `north-fork-nehalem-county-park-bank` |

## Sibling summary updates

Two legacy summary rows were refreshed in place (`checkedAt: "2026-12-29"`) without dropping prior `sourceUrls`:

- **Row 1274 (Mid-Willamette prior open leads):** Updated to record that Goose Lake is mapped as `goose-lake-willamette-mission-bank`, Corvallis North Riverfront Park matches active `willamette-michaels-landing-bank` on row `981`, and unmapped Oregon Fishing Club properties stay tracked on rows `838` and `960` as a member-login coverage question.
- **Row 1285 (North Coast duplicate bundled row):** Appended a December 29, 2026 update recording that Condor Bridge and Jackson's Drift are now individually unpacked from row `969` as off-map unresolved entries (`1808` and `1809`).

## Two-pass search reconciliation

- **Pass 1 (agency and geographic inventories):** Routed all 33 deferred rows and 5 unpacked entries against the non-live Open Source Routing Machine service; queried Oregon State Marine Board Boating Access Sites, Oregon Shoreline Access Inventory, and Oregon Parklands layers; verified live Oregon Department of Fish and Wildlife Northwest Zone rules, Regulation Updates, North Nehalem Hatchery Visitors' Guide, Easy Angling Northwest Zone, and trout stocking schedule; and verified Oregon Health Authority fish consumption advisories and the harmful algae bloom ArcGIS service (64 records).
- **Pass 2 (manager documents, headless browser checks, and aerial imagery):** Read the live Clatsop County Recreational Lands Master Plan PDF (Table 21, pages 71, 96, and 110), Tillamook County Boat Launches page, and Tillamook Estuaries Partnership Nestucca Water Guide Book PDF; checked `property-sitemap.xml` (31 URLs: 29 mapped as `ofc-*` listings and 2 excluded on rows `958` and `959`) and opened the HTTP-403-blocked Oregon Fishing Club `/map/`, `/fishing/`, and `/faqs/` pages in headless Playwright; and inspected centered Esri World Imagery and OSIP 2024 exports.

## Source limitations

- Automated requests to `oregonfishingclub.com/map/`, `/fishing/`, and `/faqs/` returned HTTP 403; all three pages were verified live in a headless Playwright browser session on December 29, 2026, confirming member sign-in gates hide unlisted property locations and access rules.
- Clatsop County's older master plan URL (`/media/11356`) returned HTTP 404; the live document was read at `/DocumentCenter/View/982/County-Parks-and-Recreational-Lands`.
- Clatsop County GIS (`gis.co.clatsop.or.us`) failed DNS lookup, `maps.co.clatsop.or.us` returned HTML instead of JSON, and Tillamook County GIS (`gisweb.co.tillamook.or.us`) timed out; ownership relied on Oregon Parklands, Oregon State Marine Board, Oregon Shoreline Access Inventory, and the Clatsop County Recreational Lands Master Plan.
- Oregon Health Authority harmful algae bloom ArcGIS service returned 64 records on December 29, 2026, with active Precautions continuing on North Fork Santiam River (`OBJECTID 131`) and Devils Lake (`OBJECTID 119`).

## Sources

- [Clatsop County Recreational Lands Master Plan: County Parks and Recreational Lands](https://www.clatsopcounty.gov/DocumentCenter/View/982/County-Parks-and-Recreational-Lands)
- [Clatsop County Parks](https://www.clatsopcounty.gov/561/Parks)
- [Oregon Department of Fish and Wildlife: North Nehalem Hatchery Visitors' Guide](https://myodfw.com/north-nehalem-hatchery-visitors-guide)
- [Oregon Department of Fish and Wildlife: Easy angling in the Northwest Zone](https://myodfw.com/articles/easy-angling-northwest-zone)
- [Oregon Department of Fish and Wildlife: Northwest Zone regulations](https://www.eregulations.com/oregon/fishing/northwest-zone)
- [Oregon Department of Fish and Wildlife: Regulation updates](https://myodfw.com/articles/regulation-updates)
- [Oregon Department of Fish and Wildlife: Trout stocking schedule](https://myodfw.com/fishing/species/trout/stocking-schedule)
- [City of Corvallis: North Riverfront Park improvement project](https://www.corvallisoregon.gov/parksrec/page/north-riverfront-park-non-motorized-boat-launch-improvement-project)
- [Tillamook County Boat Launches](https://www.tillamookcounty.gov/1500/Boat-Launches)
- [Tillamook Estuaries Partnership: Nestucca and Sand Lake Water Guide Book](https://www.tbnep.org/wp-content/uploads/2023/05/water-guide-book-nestucca-and-sandlake.pdf)
- [Oregon Fishing Club property sitemap](https://oregonfishingclub.com/property-sitemap.xml)
- [Oregon Fishing Club map](https://oregonfishingclub.com/map/)
- [Oregon Fishing Club fishing](https://oregonfishingclub.com/fishing/)
- [Oregon Fishing Club FAQs](https://oregonfishingclub.com/faqs/)
- [Oregon Health Authority: Fish consumption advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [Oregon Health Authority: Harmful algae bloom advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/harmfulalgaeblooms/pages/blue-greenalgaeadvisories.aspx)
- [Oregon Health Authority: Harmful algae bloom points service](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/HABs_Advisories_(Points)/FeatureServer/0)
- [Oregon State Marine Board: Boating Access Sites](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0)
- [Oregon Shoreline Access Inventory](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Shoreline_Access_Inventory/FeatureServer/0)
- [Oregon Parklands Ownership Layer](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0)
