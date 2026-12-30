---
title: Oregon Willamette Valley, South, and West-Central unresolved audit revisit and shore-access gaps
type: research
created: 2026-12-30
updated: 2026-12-30
sources:
  - data/coverage-expansion-2026-12-30-or-willamette-south-unresolved-gaps.json
---

# Oregon Willamette Valley, South, and West-Central unresolved audit revisit and shore-access gaps, December 30, 2026

This report records the revisit and reconciliation of all 20 Oregon Willamette Valley, South, and West-Central unresolved rows in `data/coverage-audit.json`, the reconciliation of eight legacy Yamhill 90-minute and Salem 20-mile outside-range rows inside the 150-minute envelope, and a municipal, county, state, and federal shore-access gap sweep across Linn, Benton, Polk, Yamhill, Marion, and inner Lane counties inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `01d56f8` (`756` locations: `274` Washington and `482` Oregon), this pass adds `7` inactive Oregon listings with unresolved access audits, updates all `20` targeted unresolved rows (`2` added and `18` refreshed unresolved), reconciles `8` legacy outside-range rows (`1` added, `1` existing match, `5` excluded, and `1` unresolved), and appends `14` newly screened gap rows (`4` added, `7` excluded, and `3` unresolved). The catalog grows to `763` locations (`274` Washington and `489` Oregon), `data/coverage-audit.json` grows from `1,835` to `1,849` rows, unresolved entries move from `83` to `85`, outside-range entries drop from `297` to `289`, and deferred entries stay at `0`. All `756` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, stocking, and water-quality advisories](#regulations-stocking-and-water-quality-advisories)
- [Revisited unresolved and reconciled legacy outside-range rows](#revisited-unresolved-and-reconciled-legacy-outside-range-rows)
- [Boat-launch checklist](#boat-launch-checklist)
- [Off-map unresolved and excluded leads](#off-map-unresolved-and-excluded-leads)
- [Limitations](#limitations)
- [Sources](#sources)

## Summary of additions

All seven additions enter `data/spots.json` as inactive (`availability.active: false`) with `accessAudit.status: "unresolved"`, `driveMinutes: null`, `scores.seasonalProspects: null`, empty personal `history`, and complete Architecture Decision Record (ADR) 0028 `availability.internalNote` guidance. Counties were confirmed through U.S. Census Topologically Integrated Geographic Encoding and Referencing (TIGER) boundaries.

| Spot ID | County | OSRM from Vancouver | Waterbody | Status and primary reason |
| --- | --- | --- | --- | --- |
| `beaver-creek-hudson-parcher-park-bank` | Columbia | 54.4 min (43.6 mi) | Beaver Creek | Paved loop verified; closed November 1 through May 21; conifer canopy obscures creek footing |
| `north-santiam-big-cliff-lower-bank` | Marion | 120.1 min (94.6 mi) | North Fork Santiam River | Federal ownership outside 400-foot dam closure; shoulder parking and steep descent need check |
| `little-luckiamute-michael-harding-park-bank` | Polk | 114.0 min (80.1 mi) | Little Luckiamute River | Parry Road gravel lot verified; closed harvest through May 21; falls rock footing needs check |
| `little-luckiamute-fay-wilson-park-bank` | Polk | 113.7 min (80.0 mi) | Little Luckiamute River | Closed harvest through May 21; zero off-street spaces; street parking and bank footing need check |
| `willamette-parrett-mountain-access-bank` | Yamhill | 51.1 min (34.1 mi) | Willamette River | Paved 11-space state lot verified; gate status and wooded north-bank footing need check |
| `willamette-french-prairie-access-bank` | Clackamas | 43.1 min (30.4 mi) | Willamette River | Gravel drive and clearing verified; gate status and wooded south-bank footing need check |
| `willamette-orleans-natural-area-bank` | Linn | 116.3 min (92.0 mi) | Willamette River | No formal parking area; Susan B. Wilkins Path walk-in staging and east-bank footing need check |

## Aerial inspection and pin verification

Twenty-eight centered `960x720` Esri World Imagery exports (`16` initial wide views and `12` close-up coordinate-grid pin checks) were inspected visually. Every verified parking pin sits on a cleared public lot inside the returned park polygon and image extent. No waterbody center is used as a standing position.

- **Hudson-Parcher Park** (June 10, 2025): Paved day-use parking loop verified at `46.09270, -122.99695` inside Oregon Parklands record `2627`; dense Douglas fir canopy hides Beaver Creek immediately south, keeping `fishing` null.
- **Big Cliff lower put-in** (September 15, 2023): Wide unmarked Highway 22 shoulder sits roughly `1,857 feet` downstream of Big Cliff Dam above a steep vegetated canyon slope; both `parking` and `fishing` stay null pending parking legality and footing checks.
- **Michael Harding Memorial Park** (July 9, 2024): Gravel lot off Parry Road verified at `44.86655, -123.43845` inside record `4800`, just south of Falls City Falls; riparian trees and basalt ledges leave `fishing` null.
- **Fay Wilson Memorial Park** (July 9, 2024): Municipal park lawn fronts the south bank east of the South Main Street bridge with zero off-street spaces; both `parking` and `fishing` stay null.
- **Parrett Mountain Access** (September 15, 2025): Paved state greenway parking lot verified at `45.25965, -122.89120` inside record `21783` off Northeast Wilsonville Road; dense riparian canopy leaves `fishing` null.
- **French Prairie Access** (March 22, 2026): Gravel entrance lane and wooded clearing verified at `45.28045, -122.81480` inside record `21786` off Northeast Butteville Road; riparian cottonwoods leave `fishing` null.
- **Orleans Natural Area** (September 4, 2025): Open leased agricultural field and wooded east riverbank between Van Buren Bridge and Highway 34 bypass with zero formal parking lot; both `parking` and `fishing` stay null.
- **Off-map visual checks**: Maples Rest Area (`July 24, 2025`) is separated from the North Santiam River by a local road and private riverside lots. Hess Creek Landing (`July 16, 2024`) and River Jetty Landing (`September 4, 2025`) are bordered strictly by private vineyards or farmland with zero public road or lot. Coalca Landing (`March 22, 2026`) sits between Highway 99E, railroad tracks, and the river without open public parking. Awbrey Park (`September 19, 2025`) holds no river or fishable pond. Boulder Creek Access (`September 14, 2023`) lands in burned forest timber with no visible road crossing or pullout. Marys River Natural Area (`September 4, 2025`), Thornton Lake Natural Area (`March 24, 2025`), and Ritner Creek Park (`February 11, 2025`) show dense woody cover or private-shore fringes leaving bank footing unresolved.

## Regulations, stocking, and water-quality advisories

This pass checked primary rules and advisory records from the Oregon Department of Fish and Wildlife (ODFW), Oregon Health Authority (OHA), Oregon Parks and Recreation Department (OPRD), Oregon State Marine Board (OSMB), Bureau of Land Management (BLM), and U.S. Army Corps of Engineers (USACE).

- **Northwest Zone (Beaver Creek above Beaver Falls)**: Geocoding confirmed Beaver Falls (`46.1046, -123.1243`) lies roughly `6.1 miles` downstream of Hudson-Parcher Park (`46.09156, -122.99697`). The park therefore sits under general stream trout rules (`May 22` through `October 31`, `2` trout per day, `8-inch` minimum length, artificial flies and lures `May 22` through `August 31`). Both `scheduledClosures` and `recurringClosures` (`11-01` through `05-21`, `wrapsYear: true`) carry ADR 0028 `internalNote` text.
- **Willamette Zone (Little Luckiamute River)**: Trout fishing is open all year with harvest `May 22` through `October 31` (`2` trout per day, `8-inch` minimum, artificial flies and lures only) and catch-and-release `November 1` through `May 21`. Both Falls City listings carry `scheduledClosures` and `recurringClosures` (`11-01` through `05-21`, `wrapsYear: true`) with ADR 0028 `internalNote` text. Daily sunrise-to-sundown city park hours stay in `accessNotes` only per ADR 0028.
- **Willamette Zone (North Fork Santiam River, Minto Dam to Big Cliff Dam)**: `BLM_OR_Ownership` (`OBJECTID 121533`) confirms federal USACE land at OSMB record `1425`, `1,857 feet` downstream of Big Cliff Dam and outside the `400-foot` below-dam closure. The active July 2, 2026 OHA cyanobacteria precaution (`0.3 micrograms per liter` microcystin) from Bennett Dam to Big Cliff Reservoir matches sibling North Fork Santiam listings.
- **Mainstem Willamette River rules and advisories**: Year-round smallmouth bass, crappie, coho, hatchery Chinook, and hatchery steelhead rules apply at Parrett Mountain Access and French Prairie Access, while the Highway 20 to Highway 99 mainstem reach at Orleans Natural Area is open all year for smallmouth bass, warmwater fish, and trout (2 trout per day, 8-inch minimum length, bait allowed), and salmon, steelhead, or sturgeon angling across the Willamette Basin requires a valid Columbia River Basin Endorsement under the 2027 Oregon Sport Fishing Regulations (pages 42 and 48). All three carry the OHA resident-fish mercury advisory (one meal per month for sensitive groups and four per month for others). Parrett Mountain Access and French Prairie Access lie downstream of Salem and carry the December 20, 2026 City of Salem sewage leak water-contact advice (`FlashAlert` December 21 notice with no lifting release posted by December 30, 2026) alongside the October 7, 2026 lifted Portland cyanobacteria precaution; Orleans Natural Area lies upstream of Salem and carries only the mercury advisory.
- **ODFW 2026 Willamette Zone stocking schedule**: Headless Playwright queries returned `427` stocking rows across `57` unique waters. Every stocked water inside the six-county 150-minute envelope is already mapped. Zero 2026 releases were found for Sorrel Pond, Empire Pond, Eagle Park lower ponds, Snag Boat Bend, Bruce Starker Arts Park, Aaron Mercer Reservoir, and Thornton Lake.
- **Live ODFW regulation updates (December 18, 2026) and state forest closures**: The only Willamette Zone update extends two-rod angling above Willamette Falls (`August 1` through `December 31, 2026`). Live Oregon Department of Forestry Santiam State Forest pages still list partial 2020 wildfire closures, and Willamette Zone rules provide no harvest exception for Stout Creek at Shellburg Falls Recreation Area.

## Revisited unresolved and reconciled legacy outside-range rows

All `20` targeted Oregon unresolved rows were rechecked with `checkedAt: "2026-12-30"`, preserving every prior `sourceUrls` prefix verbatim:

- **Promoted to `added` (`2`)**: `455` (`beaver-creek-hudson-parcher-park-bank`) and `1686` (`north-santiam-big-cliff-lower-bank`).
- **Refreshed `unresolved` (`18`)**: `451`, `452`, `454`, `456`, `544`, `545`, `550`, `561`, `604`, `605`, `838`, `960`, `1129`, `1341`, `1342`, `1390`, `1391`, and `1396`. Oregon Fishing Club `property-sitemap.xml` still returned `31` URLs (`29` mapped and `2` excluded). Harrisburg Highway 99E west bank (`1396`) sits on private land (`BLM_OR_Ownership` `OBJECTID 18993`). Boulder Creek Access (`1129`) sits on Willamette National Forest land, with a coarse coordinate landing in burned timber.

Eight legacy Yamhill 90-minute and Salem 20-mile `outside-range` rows were reconciled inside the 150-minute envelope:

- **Promoted to `added` (`1`)**: `1487` (`little-luckiamute-fay-wilson-park-bank`, `113.7 min / 80.0 mi`).
- **Matched `existing` (`1`)**: `1489` (`Simpson Lakes Access`, `98.9 min / 77.3 mi`, intersecting `simpson-park-pond-albany` polygon `OBJECTID 14466`, separate from Talking Water Gardens treatment wetlands where fishing is prohibited).
- **Moved to `excluded` (`5`)**: `384`, `385`, `386`, and `424` (private OSMB fee entries on Willamina Creek and South Yamhill River) plus `1500` (`Riverview Heights Park, Albany`, 1-acre dry neighborhood playground).
- **Moved to `unresolved` (`1`)**: `1493` (`Aaron Mercer Reservoir`, `129.4 min / 79.2 mi`, boat ban under Dallas City Code `5.430`, November-only vehicles, corporate timberland surrounds, and zero 2026 ODFW stocking).

## Boat-launch checklist

See `boatLaunchChecklist` in `data/coverage-expansion-2026-12-30-or-willamette-south-unresolved-gaps.json` for all seven launch and greenway evaluations (`Big Cliff - Lower put-in`, `Parrett Mountain Access`, `French Prairie Access`, `Hess Creek Landing`, `River Jetty Landing`, `Coalca Landing`, and `Roehr and Foothills Park` boat docks).

## Off-map unresolved and excluded leads

- **Excluded (`7`, rows `1839` through `1845`)**: Maples Rest Area (`113.2 min`), Hess Creek Landing (`64.5 min`), River Jetty Landing (`125.9 min`), Coalca Landing (`44.9 min`), Awbrey Park (`148.4 min`), Bruce Starker Arts Park (`123.6 min`), and Shellburg Falls Recreation Area (`109.7 min`).
- **Unresolved (`3`, rows `1846` through `1848`)**: Marys River Natural Area (`122.8 min`), Thornton Lake Natural Area (`105.1 min`), and Ritner Creek Park (`132.2 min`).

## Limitations

- Direct requests to `linncountyor.gov` and `eugene-or.gov` returned Cloudflare challenges on December 30, 2026; challenges were not bypassed.
- Direct Polk County park URLs returned HTTP 404 on December 30, 2026, leaving Ritner Creek Park rules and parking pin pending confirmation.
- Oregon Fishing Club `/map/` sits behind a member login gate; `property-sitemap.xml` still lists `31` URLs (`29` mapped and `2` excluded).

## Sources

- [Oregon Parklands GIS](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0)
- [Oregon Parks and Recreation Department Access Points GIS](https://gis.prd.state.or.us/arcgis/rest/services/Land_Ownership/LO_OPRD_Access_Points/FeatureServer/0)
- [Oregon State Marine Board Boating Access Sites GIS](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0)
- [Bureau of Land Management Oregon Land Ownership GIS](https://gis.blm.gov/orarcgis/rest/services/Land_Status/BLM_OR_Ownership/MapServer/0)
- [U.S. Forest Service Basic Ownership GIS](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_01/MapServer/0)
- [Oregon Department of Fish and Wildlife, Willamette Zone Fishing Regulations](https://www.eregulations.com/oregon/fishing/willamette-zone)
- [Oregon Department of Fish and Wildlife, Northwest Zone Fishing Regulations](https://www.eregulations.com/oregon/fishing/northwest-zone)
- [Oregon Department of Fish and Wildlife, 2027 Oregon Sport Fishing Regulations](https://myodfw.com/sites/default/files/2026-11/27_Fish_regs.pdf)
- [Oregon Department of Fish and Wildlife, Trout Stocking Schedule](https://myodfw.com/fishing/species/trout/stocking-schedule-print)
- [Oregon Department of Fish and Wildlife, Regulation Updates](https://myodfw.com/articles/regulation-updates)
- [Oregon Health Authority, Fish Consumption Advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [Oregon Health Authority, Harmful Algal Bloom Advisories GIS](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/HABs_Advisories_(Points)/FeatureServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json)
- [City of Salem FlashAlert](https://www.flashalert.net/id/CityofSalem)
- [Columbia County Parks, Hudson-Parcher Park](https://www.columbiacountyor.gov/departments/ParksForestsRecreation/hudson-parcher-park)
- [City of Falls City, Parks Directory](https://www.fallscityoregon.gov/parks)
- [City of Corvallis, Orleans Natural Area](https://www.corvallisoregon.gov/parksrec/page/orleans-natural-area)
- [City of Corvallis, Marys River Natural Area](https://www.corvallisoregon.gov/parksrec/page/marys-river-natural-area)
- [City of Dallas, Rickreall Watershed and Invasive Species](https://www.dallasor.gov/441/Rickreall-Watershed-and-Invasive-Species)
- [Oregon Department of Forestry, Santiam State Forest](https://www.oregon.gov/odf/recreation/pages/santiam-state-forest.aspx)
- [Oregon Department of Forestry, Camping and Closures](https://www.oregon.gov/odf/recreation/pages/camp.aspx)
- [U.S. Fish and Wildlife Service, William L. Finley National Wildlife Refuge Fishing](https://www.fws.gov/refuge/william-l-finley/visit-us/activities/fishing)
- [City of Harrisburg, Parks and Recreation](https://www.ci.harrisburg.or.us/parksrec)
- [Oregon Fishing Club Property Sitemap](https://oregonfishingclub.com/property-sitemap.xml)
