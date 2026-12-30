---
title: Northwest Oregon, Portland Metro, and Columbia River unresolved audit revisit and shore-access gaps
type: research
created: 2026-12-30
updated: 2026-12-30
sources:
  - data/coverage-expansion-2026-12-30-nw-oregon-metro-columbia-gaps.json
verified_at: bef0ea7
---

# Northwest Oregon, Portland Metro, and Columbia River unresolved audit revisit and shore-access gaps, December 30, 2026

This report records the revisit and reconciliation of all 44 pre-December-30 and undated unresolved rows in `data/coverage-audit.json` plus a four-county municipal, county, port, Metro, state park, and state forest shore-access gap sweep across Columbia, Multnomah, Washington, and Clackamas counties inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from pull request #116 (`bef0ea7`, `763` locations: `274` Washington and `489` Oregon), this pass adds `5` Oregon listings (`1` active supported and `4` inactive unresolved), updates all `44` pre-December-30 and undated unresolved rows (`7` superseded summary and duplicate rows moved to `duplicate`, and `37` individual rows refreshed to `2026-12-30` with explicit `state` values), and appends `18` newly screened gap and unpacked rows (`5` added, `1` existing match, `10` excluded, and `2` unpacked Washington unresolved entries). The catalog grows to `768` locations (`274` Washington and `494` Oregon), `data/coverage-audit.json` grows from `1,849` to `1,867` rows, unresolved entries drop from `85` to `80` (all `80` dated `2026-12-30`), duplicate entries move from `42` to `49`, outside-range entries stay at `289`, and deferred entries stay at `0`. All `763` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Reconciliation of pre-December-30 and undated unresolved rows](#reconciliation-of-pre-december-30-and-undated-unresolved-rows)
- [Four-county gap sweep](#four-county-gap-sweep)
- [Regulatory, water-quality, and visual verification notes](#regulatory-water-quality-and-visual-verification-notes)
- [Limitations](#limitations)
- [Sources](#sources)

## Summary of additions

Counties were confirmed through U.S. Census Topologically Integrated Geographic Encoding and Referencing (TIGER) boundaries. All `4` inactive additions carry complete Architecture Decision Record (ADR) 0028 `availability.internalNote` guidance, `driveMinutes: null`, `scores.seasonalProspects: null`, and empty personal `history`. Every addition uses separate Oregon Health Authority (OHA) fish consumption and cyanobacteria sources.

| Spot ID | County | OSRM from Vancouver | Waterbody | Status and primary reason |
| --- | --- | --- | --- | --- |
| `columbia-trestle-beach-bank` | Columbia | 59.7 min (33.5 mi) | Columbia River | Active supported; Port of Columbia County gated beach verified; daily gate hours in `accessNotes` |
| `columbia-view-park-st-helens-bank` | Columbia | 56.4 min (31.2 mi) | Columbia River | Inactive unresolved; April 14, 2025 image predates June 2025 Riverwalk; St. Helens Municipal Code Chapter 8.28 blocked |
| `willamette-mccarthy-park-bank` | Multnomah | 13.5 min (7.6 mi) | Willamette River | Inactive unresolved; Port of Portland shoreline strip; adjacent lots are private and riprap footing needs check |
| `willamette-eco-park-canby-bank` | Clackamas | 54.6 min (35.7 mi) | Willamette River | Inactive unresolved; City of Canby riverfront parcel; utility-yard parking and bluff trail need check |
| `wilson-river-elk-creek-campground-bank` | Tillamook | 75.2 min (53.9 mi) | Wilson River | Inactive unresolved; north lot verified; off-season parking and Highway 6 crossing need check |

## Reconciliation of pre-December-30 and undated unresolved rows

Seven superseded summary or duplicate tracking rows moved from `unresolved` to `duplicate`, preserving every prior `sourceUrls` prefix verbatim:

- **Washington summary rows (`3`)**: `1217` (superseded by cataloged listings and primary Bear River row `1055`), `1218` (superseded nine-parcel Washington Department of Fish and Wildlife (WDFW) rollup unpacked across rows `1020`, `1021`, `1023`, `1060`, `1865`, and `1866`), and `1219` (superseded legacy twelve-row summary reconciled across 14 individual Washington rows in pull request #115, `01d56f8`).
- **Oregon summary and duplicate rows (`4`)**: `1263` (Columbia County and Sauvie Island rollup reflecting pull request #116 promotion of Hudson-Parcher Park on row `455`), `1266` (Clackamas, Sandy, and Gorge rollup), `1269` (duplicate Cochran Pond tracking row behind primary row `382`), and `1274` (Mid-Willamette rollup).

All `37` remaining individual pre-December-30 and undated unresolved rows (`25` Oregon and `12` Washington) received live December 30, 2026 verification notes, explicit `state` codes, and updated `checkedAt: "2026-12-30"`. The `2` remaining unpublished WDFW Geographic Information System (GIS) records from rollup `1218` (Fisher, object ID `626`, `24.8 min / 20.3 mi`, and Spencer, object ID `638`, `81.8 min / 67.8 mi`) were appended as individual unresolved rows `1865` and `1866`. Every single one of the `80` unresolved rows now left in `data/coverage-audit.json` is dated `2026-12-30`.

## Four-county gap sweep

Screening across Oregon State Marine Board (OSMB) Boating Access Sites (`269` four-county rows), Oregon Parks and Recreation Department (OPRD) Access Points (`82` rows), Oregon Parklands (`691` filtered rows), Oregon Shoreline Access Inventory (`30` rows), PortlandMaps Public Taxlots, and Columbia County Geographic Tax Map surfaced `16` distinct Oregon gap entries alongside the `2` unpacked WDFW records:

- **Port of Columbia County**: Trestle Beach (`1849`) enters as active supported `columbia-trestle-beach-bank`. Re-reading the live Scappoose Bay Marina Rules and Regulations PDF confirms that fishing, running, and swimming remain prohibited inside the Scappoose Bay Marine Park moorage area, launch ramp, docks, and leased port property (consistent with existing exclusion row `308`).
- **City of St. Helens**: Columbia View Park (`1850`) enters as inactive unresolved `columbia-view-park-st-helens-bank` `0.43 miles` south of active supported `columbia-grey-cliffs-bank`.
- **Port of Portland**: McCarthy Park (`1851`) enters as inactive unresolved `willamette-mccarthy-park-bank` `0.47 miles` south of active supported `swan-island-ramp-bank`. Troutdale Reynolds Industrial Park Waterfront (`1855`, `R843600070`) is excluded as an industrial levee and wetland floodplain without public parking or verified shore casting access.
- **City of Portland**: Live Portland Parks and Recreation fishing policy permits riverbank and dock fishing strictly at four designated parks and three designated structures; Poets Beach, Cottonwood Bay Park, and Willamette Moorage Park (`1856`) are excluded accordingly.
- **City of Canby, Wilsonville, and Molalla**: Eco Park (`1852`) enters as inactive unresolved `willamette-eco-park-canby-bank` `0.28 miles` across the Willamette River from active supported `or-hebb-bank`. Arrowhead Creek Park (`1857`) is excluded as an upland park beside active water-treatment construction without river trail access. Ivor Davies Nature Park and Shorty's Pond (`1858`) are excluded after live City of Molalla park listings omitted fishing, the February 20, 2025 Molalla Parks, Recreation, and Trails System Plan confirmed the park lacks a developed parking lot (recommendation P9.3) and schedules a Phase 3 feasibility study to rehabilitate Shorty's Pond for all-season use (recommendation P9.7), September 19, 2025 imagery showed no standing pond water, and the live Oregon Department of Fish and Wildlife (ODFW) 2027 trout stocking schedule omitted Shorty's Pond.
- **Clackamas County, OPRD, and Metro**: Ed Latourette County Park (`1859`), Clackamas Brodie (`1860`), Scappoose Landing (`1861`), Willamette Meridian Landing and Peach Cove Landing (`1862`), six non-shoreline or closed Metro regional parks (`1863`), and the inland Virginia Lake loop inside Wapato Access (`1864`) are excluded for lack of public road access, closed status, or absence of an accepted fishery.
- **Oregon Department of Forestry (ODF)**: Elk Creek Campground (`1853`) enters as inactive unresolved `wilson-river-elk-creek-campground-bank`. Gnat Creek Fish Hatchery and Gnat Creek Campground (`1854`) match existing catalog records (`gnat-creek-hatchery-bank`, inactive unresolved; `gnat-creek-campground-bank`, active supported).

## Regulatory, water-quality, and visual verification notes

- **Lower Columbia River rules and ADR 0028 gate hours**: Trestle Beach and Columbia View Park carry permanent 2027 April 1 through May 15 salmon and steelhead retention closures in `scheduledClosures` with ADR 0028 `internalNote` fields. Trestle Beach daily third-party gate hours (winter 8:00 a.m. to 5:00 p.m. weekdays and 9:30 a.m. to 5:00 p.m. weekends effective September 28, 2026; summer 8:00 a.m. to 7:00 p.m. weekdays and 9:30 a.m. to 7:00 p.m. weekends) stay in `accessNotes` only per ADR 0028.
- **Wilson River reach boundary**: Elk Creek enters the Wilson River near Oregon Route 6 milepost 28, upstream of Jordan Creek (river mile `21.9`), placing `wilson-river-elk-creek-campground-bank` under the August 1 through December 31 salmon closure while keeping hatchery steelhead open all year. Elk Creek itself is an unlisted tributary closed to angling. Coastal stream trout harvest is open May 22 through October 31 (2 trout per day, 8-inch minimum length, only 1 over 20 inches, rainbow trout over 16 inches counted as steelhead, bait allowed on the mainstem; 2027 Oregon Sport Fishing Regulations pages 26 and 31).
- **Washington Administrative Code (WAC) 220-312-030 and live OHA checks**: Live WAC 220-312-030 rules were checked for Grays River (Fossil Creek tributary, row `1021`), Tilton River (row `1583`), and Rainey Creek (row `1584`). Live OHA fish consumption tables and the `HABs_Advisories_(Points)` GIS layer returned zero active cyanobacteria advisories for Columbia, Multnomah, Clackamas, or Tillamook county waters added in this pass; each new listing cites both OHA sources separately. For same-day middle Willamette parity with upstream pull request #116 listings, `willamette-eco-park-canby-bank` also carries the December 20, 2026 City of Salem FlashAlert untreated sewage leak water-contact advisory alongside its Oregon Health Authority fish consumption and cyanobacteria sources.
- **Visual inspection**: Centered `960x720` Esri World Imagery exports (wide views and coordinate-grid close-ups) were inspected for every added pin and key off-map exclusions, placing Trestle Beach's casting pin on dry white sand (`45.90720, -122.81535`), leaving McCarthy Park's fishing pin null behind steep riprap, and using zero waterbody centers as standing positions.

## Limitations

- St. Helens Municipal Code Chapter 8.28 (`https://ecode360.com/ST4658`) presented an anti-bot challenge on December 30, 2026; the challenge was not bypassed.
- Ten WDFW LocatorsWM water-access map service records (`360`, `528`, `623`, `625`, `626`, `627`, `630`, `633`, `637`, and `638`) remain unpublished on the public web directory without public facility pages.

## Sources

- [Port of Columbia County, Recreation](https://www.portofcolumbiacounty.org/1192/Recreation)
- [Port of Columbia County, Trestle Beach](https://www.portofcolumbiacounty.org/1219/Trestle-Beach)
- [Port of Columbia County, Scappoose Bay Marine Park](https://www.portofcolumbiacounty.org/1220/Scappoose-Bay-Marine-Park)
- [Scappoose Bay Marina Rules and Regulations PDF](https://www.portofcolumbiacounty.org/DocumentCenter/View/538/Marina-Rules-and-Regulations)
- [City of St. Helens, Columbia View Park](https://www.sthelensoregon.gov/Facilities/Facility/Details/Columbia-View-Park-7)
- [City of St. Helens, Courthouse Docks](https://www.sthelensoregon.gov/1208/Courthouse-Docks)
- [Portland Parks and Recreation, Fishing in Portland Parks](https://www.portland.gov/parks/fishing-portland-parks)
- [Portland City Code 20.12.160](https://www.portland.gov/code/20/12/160)
- [City of Canby, Parks Directory](https://www.canbyoregon.gov/parksites)
- [City of Wilsonville, Arrowhead Creek Park](https://www.wilsonvilleparksandrec.com/Facilities/Facility/Details/Arrowhead-Creek-Park-1)
- [City of Molalla, Ivor Davies Nature Park](https://www.cityofmolalla.com/Departments/Parks-and-Trails-Division/Local-Parks/Ivor-Davies-Nature-Park)
- [City of Molalla, Parks, Recreation, and Trails System Plan 2025 PDF](https://www.cityofmolalla.com/files/sharedassets/public/v/1/20250220-molalla-parks-rec-trails-system-plan-pages.pdf)
- [City of Salem FlashAlert News Releases](https://www.flashalert.net/id/CityofSalem)
- [Clackamas County Parks](https://www.clackamas.us/parks)
- [Oregon Metro, Parks and Nature](https://www.oregonmetro.gov/parks-and-nature)
- [Oregon Department of Forestry, Recreation Overview](https://www.oregon.gov/odf/recreation/pages/default.aspx)
- [Oregon Department of Forestry, Tillamook State Forest Recreation Guide PDF](https://www.oregon.gov/odf/recreation/guides/tillamook-state-forest-recreation-guide.pdf)
- [Oregon Parklands GIS](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0)
- [OPRD Access Points GIS](https://gis.prd.state.or.us/arcgis/rest/services/Land_Ownership/LO_OPRD_Access_Points/FeatureServer/0)
- [OSMB Boating Access Sites GIS](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0)
- [Oregon Shoreline Access Inventory GIS](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Shoreline_Access_Inventory/FeatureServer/0)
- [PortlandMaps Public Taxlots GIS](https://www.portlandmaps.com/arcgis/rest/services/Public/Taxlots/MapServer/0)
- [Columbia County Geographic Tax Map GIS](https://gis.columbiacountymaps.com/server/rest/services/BaseData/Tax_Map/MapServer/0)
- [WDFW LocatorsWM Layer 10 GIS](https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/10)
- [ODFW Columbia River Zone Fishing Regulations](https://www.eregulations.com/oregon/fishing/columbia-river-zone)
- [ODFW Willamette Zone Fishing Regulations](https://www.eregulations.com/oregon/fishing/willamette-zone)
- [ODFW Northwest Zone Fishing Regulations](https://www.eregulations.com/oregon/fishing/northwest-zone)
- [ODFW 2027 Sport Fishing Regulations Booklet PDF](https://myodfw.com/sites/default/files/2026-11/27_Fish_regs.pdf)
- [ODFW Trout Stocking Schedule](https://myodfw.com/fishing/species/trout/stocking-schedule-print)
- [ODFW Regulation Updates](https://myodfw.com/articles/regulation-updates)
- [OHA Fish Consumption Advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [OHA Harmful Algal Bloom Advisories GIS](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/HABs_Advisories_(Points)/FeatureServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json)
- [Washington Administrative Code 220-312-030](https://app.leg.wa.gov/WAC/default.aspx?cite=220-312-030)
