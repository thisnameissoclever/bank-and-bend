---
title: Unresolved audit revisit and coastal municipal and port shore-access gaps
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json
---

# Unresolved audit revisit and coastal municipal and port shore-access gaps, December 29, 2026

This report records the revisit of 15 unresolved entries in `data/coverage-audit.json` (all 13 pre-December-28 dated unresolved rows, Mill City `7th Street Ramp` on row `1685`, and `Jackson's Drift` on row `1809`) alongside a full-envelope sweep of Oregon county, municipal, and port facilities and Washington Department of Fish and Wildlife water access layers inside the maintained bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `2759f63` (`742` locations: `265` Washington and `477` Oregon), this pass reconciles `11` stale unresolved rows out of unresolved (`9` matched to existing catalog listings, `1` bundled duplicate on row `804` referencing rows `179` and `180`, and `1` moved to outside-range on row `1007`), refreshes `4` unresolved rows in place with 2025 and 2026 primary evidence (`788`, `1001`, `1685`, and `1809`), and appends `14` newly screened gap rows (`5` added as inactive unresolved Oregon listings, `1` paired existing municipal dock on row `1815`, `2` excluded under live port ordinance and state fishery closures, `2` off-map unresolved coastal launches, and `4` outside-range outer county and state accesses). The catalog grows to `747` locations (`265` Washington and `482` Oregon), `data/coverage-audit.json` grows from `1,810` to `1,824` rows, unresolved rows drop from `93` to `84`, and deferred entries stay at `0`. All `742` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Port ordinances, regulations, and advisories](#port-ordinances-regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Revisited unresolved audit rows](#revisited-unresolved-audit-rows)
- [Newly screened county, municipal, port, and state gaps](#newly-screened-county-municipal-port-and-state-gaps)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)
- [Sources](#sources)

Supporting structured data is in [data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json](../../data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

All five newly added Oregon listings carry `scores.seasonalProspects: null`, `driveMinutes: null`, `history.visited: false`, `history.notes: ""`, and an ADR 0028 `availability.internalNote` explaining why each listing stays inactive, citing the governing sources, and naming where future reviewers should start. Three additions carry pixel-verified public parking pins (`parkingVerified: true`, `fishing: null`, and `pinGaps.fishing` only) matching sibling Tillamook County listings `nestucca-bixby-boat-launch-bank` and `nehalem-roy-creek-boat-launch-bank`.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `nestucca-three-rivers-boat-launch-bank` | Nestucca River, Three Rivers Boat Launch bank | Tillamook | Inactive, unresolved | `45.23402, -123.87502` | Unset (canopy and launch lane) |
| `nehalem-bay-county-ramp-bank` | Nehalem Bay, Tillamook County Boat Launch bank | Tillamook | Inactive, unresolved | `45.70705, -123.88718` | Unset (dock rules and tides) |
| `nehalem-bay-wheeler-waterfront-park` | Nehalem Bay, Wheeler Waterfront Park bank | Tillamook | Inactive, unresolved | Unset (city rules pending) | Unset (city dock rules pending) |
| `nehalem-river-city-docks` | Nehalem River, City of Nehalem H Street and Tohls Street docks | Tillamook | Inactive, unresolved | Unset (city rules pending) | Unset (city dock rules pending) |
| `columbia-astoria-east-basin-ramp-bank` | Columbia River, Port of Astoria East Basin ramp bank | Clatsop | Inactive, unresolved | `46.19425, -123.80150` | Unset (causeway removed and ramp rules) |

## Aerial inspection and pin verification

Imagery checks inspected centered 2024 Oregon Statewide Imagery Program (OSIP) and 2024 through 2025 Esri World Imagery exports on December 29, 2026, plotting coordinate markers on verification overlays for every verified parking pin:

- **Three Rivers Boat Launch (OSIP 2024 plus October 29, 2019 Esri):** Centered exports (`bbox=-123.877800,45.231900,-123.872200,45.235900`) confirm the Hanson Road gravel turnaround lot (`45.23402, -123.87502`) inside Tillamook County's `Oregon Parklands OBJECTID 9825` parcel, the northeast launch path through riparian trees to the Nestucca River immediately below the Three Rivers mouth, and surrounding private dairy pastures.
- **Nehalem Bay County Boat Launch (September 8, 2025 Esri):** Centered export (`bbox=-123.889200,45.705000,-123.884000,45.708800`) confirms the paved Tillamook County bayfront lot (`45.70705, -123.88718`) west of Tideland Road, overflow loop lot east of Tideland Road, concrete ramp, boarding docks, and adjoining south tidal beach.
- **Wheeler Waterfront Park (July 20, 2024 Esri):** Centered export (`bbox=-123.884600,45.688650,-123.879800,45.692050`) confirms the waterfront lot immediately west of Highway 101, open grass park, L-shaped public dock, and private marina slips north of the park.
- **City of Nehalem H Street and Tohls Street docks (September 8, 2025 Esri):** Centered export (`bbox=-123.895900,45.715500,-123.891100,45.718900`) confirms both municipal floating docks roughly 360 feet apart along the west riverfront off Highway 101 and adjoining paved downtown lots.
- **Port of Astoria East Basin Boat Ramp (July 7, 2025 Esri close and wide):** Centered exports (`bbox=-123.805400,46.192600,-123.799400,46.196800` and wide basin frame) confirm the Port's gravel launch lot east of 36th Street (`46.19425, -123.80150`), the 2-lane boat ramp and central pier, Riverwalk rail tracks along the riprap bank, and the open-water gap confirming early 2025 removal of the offshore breakwater causeway.
- **Whalen Island Boat Launch and Mill City 7th Street Ramp:** March 15, 2024 Esri imagery of Whalen Island shows broad shallow tidal mudflats across Sand Lake Estuary around the causeway bridge; July 24, 2025 Esri imagery of Mill City 7th Street Ramp shows a narrow residential cul-de-sac and wooded north bank opposite active `north-santiam-kimmel-park-bank` with no visible off-street public lot.

## Port ordinances, regulations, and advisories

- **Port of Garibaldi Ordinance No. 15 (amended March 11, 2026):** Visual inspection of Part XIII Section 24 (page 39) confirms that no person may fish or crab from Port walkways, wharves, docks, barges, or piers; the ordinance opens Pier's End on Bay Lane, the 613 Commercial Street dock, and the Cargo Dock (restricted to commercial vessel support by permission under Part IV Section 2(C)(1)) strictly for crabbing. Port of Garibaldi piers, marina, and boat ramp are therefore recorded as `excluded` on row `1816`.
- **Port of Astoria East Mooring Basin:** Live Port of Astoria pages confirm `$10.00` vehicle and `$20.00` vehicle-with-trailer 24-hour self-serve kiosk parking passes, early 2025 dismantling of the deteriorated East Basin causeway (severing pedestrian access to the offshore breakwater referenced in Ordinance No. 02-01), and December 9, 2026 completion of nine new replacement boarding docks funded by U.S. Fish and Wildlife Service Sport Fish Restoration and Oregon State Marine Board grants. Lower Columbia Buoy 10 to Rocky Point-Tongue Point rules and regional white sturgeon (`4` and `6` meals per month), Pacific lamprey (`2` and `4`), and statewide bass (`2` and `6`) consumption limits match `columbia-astoria-sixth-street-riverwalk-bank`.
- **Port of Kalama Parks and Recreation Rules (July 2025 revision):** Headless Playwright verification of `portofkalama.com/recreation/` and direct reading of `Parks-and-Recreation-Rules-July-2025.pdf` (page 4) confirm that daylight-only admittance to North Port recreational areas requires obtaining a Right of Entry Permit from the Port Office or a Port Security Agent, while free public parks (`kalama-marine-rasmussen-beach` and `haydu-park`) stay separately mapped.
- **Oregon coastal regulations and advisories:** Live Oregon Department of Fish and Wildlife Northwest Zone rules close Netarts Bay and its tributaries to salmon, steelhead, and trout angling (`excluded` on row `1817`), open Nestucca River below First Bridge and Nehalem River and Bay up to Foss Road Bridge all year for hatchery steelhead and seasonally for Chinook (with December 1 through December 31, 2026 Chinook closures on the Nestucca River and Bay upstream to First Bridge near Beaver under Oregon Administrative Rule 635-014-0500(7), Nehalem River, and Three Rivers), and list zero catchable trout stocking plants on these coastal reaches. Live Oregon Health Authority harmful algae bloom points (`64` records on December 29, 2026) and fish consumption tables list zero active cyanobacteria alerts for these waters.

## Boat-launch checklist

Ten launch-related facilities were verified across both ramp sides in `data/coverage-expansion-2026-12-29-unresolved-revisit-coastal-port-gaps.json`: Three Rivers Boat Launch (`OBJECTID 1306`), Nehalem Bay County Ramp (`OBJECTID 1282`), Wheeler Waterfront Park (`OBJECTID 1214`), City of Nehalem H Street and Tohls Street Docks (`OBJECTIDs 322` and `1307`), and Port of Astoria East Basin Boat Ramp (`OBJECTID 1621`) were added as five inactive unresolved Oregon listings; Port of Garibaldi (`OBJECTIDs 68, 378, and 545`) and Netarts Landing (`OBJECTID 334`) were excluded; and Whalen Island (`OBJECTID 348`), Youngs Bay Yacht Club (`OBJECTID 1041`), and Mill City 7th Street Ramp (`OBJECTID 1232`) remain off the map as unresolved.

## Revisited unresolved audit rows

All 13 pre-December-28 dated unresolved rows plus rows `1685` and `1809` were rechecked in place with every prior `sourceUrls` entry preserved verbatim:

| Audit index | Name | State | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- | --- |
| 787 | Chehalis River at Oakville | WA | 117.5 | 99.6 | existing | `chehalis-oakville-downstream-bank` |
| 788 | Tradewinds Road, Port of Kalama | WA | 65.0 | 48.1 | unresolved | Refreshed (July 2025 permit rules) |
| 800 | Julia Butler Hansen Refuge Columbia wildlife drive bank | WA | 99.0 | 70.2 | existing | `columbia-julia-butler-hansen-whitetail-bank` |
| 801 | Julia Butler Hansen Refuge Brooks Slough pump pond and slough bank | WA | 93.5 | 70.1 | existing | `brooks-slough-refuge-pump-pond` |
| 804 | Wind River and Drano county launch banks | WA | 73.7 | 51.3 | duplicate | Covered on rows `179` and `180` |
| 806 | Fort Cascades public Columbia frontage | WA | 63.9 | 44.7 | existing | `hamilton-island-launch-bank` |
| 807 | Avery Park launch-side land access | WA | 122.9 | 93.6 | existing | `columbia-avery-park-bank` |
| 863 | Fort Cascades frontage | WA | 63.9 | 44.7 | existing | `hamilton-island-launch-bank` |
| 1001 | Nellie Corser Unit Duncan Creek loop | WA | 47.4 | 34.3 | unresolved | Refreshed (WDFW and WAC check) |
| 1004 | Corvallis Willamette Park Goodnight Avenue bank | OR | 125.1 | 94.9 | existing | `willamette-park-goodnight-avenue-bank` |
| 1005 | Corvallis Willamette Boat Landing at Crystal Lake Sports Fields | OR | 122.4 | 93.8 | existing | `willamette-crystal-lake-boat-landing-bank` |
| 1007 | Cook Creek Put-in | OR | 155.3 | 88.0 | outside-range | Exceeds 150-minute screen |
| 1008 | Packsaddle Park launch margins | OR | 114.7 | 90.8 | existing | `north-santiam-packsaddle-park-bank` |
| 1685 | 7th Street Ramp (Mill City, North Santiam River) | OR | 107.7 | 85.5 | unresolved | Refreshed (July 2025 imagery) |
| 1809 | Jackson's Drift (Nestucca River above Three Rivers confluence) | OR | 144.1 | 101.2 | unresolved | Clarified separately from row `1810` |

## Newly screened county, municipal, port, and state gaps

Fourteen newly screened county, municipal, port, and state leads were appended to `data/coverage-audit.json` (`1810` through `1823`):

| Audit index | Name | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- | --- |
| 1810 | Three Rivers Boat Launch (Hanson Road, Nestucca River) | 45.23436, -123.87469 | 143.8 | 101.1 | added | `nestucca-three-rivers-boat-launch-bank` |
| 1811 | Nehalem Bay County Boat Launch (Tideland Road) | 45.70724, -123.88721 | 126.6 | 93.2 | added | `nehalem-bay-county-ramp-bank` |
| 1812 | Wheeler Waterfront Park (Nehalem Bay) | 45.69033, -123.88200 | 127.1 | 93.5 | added | `nehalem-bay-wheeler-waterfront-park` |
| 1813 | City of Nehalem H Street Dock (Nehalem River) | 45.71767, -123.89316 | 128.0 | 92.6 | added | `nehalem-river-city-docks` |
| 1814 | Port of Astoria East Basin Boat Ramp (36th Street) | 46.19467, -123.80238 | 117.0 | 86.6 | added | `columbia-astoria-east-basin-ramp-bank` |
| 1815 | City of Nehalem Tohls Street Dock (Nehalem River) | 45.71671, -123.89374 | 128.0 | 94.1 | existing | `nehalem-river-city-docks` |
| 1816 | Port of Garibaldi Marina, Boat Ramp, and Public Piers | 45.55441, -123.91434 | 130.3 | 90.9 | excluded | Ordinance No. 15 bans pier fishing |
| 1817 | Netarts Landing Boat Launch (Netarts Bay) | 45.43047, -123.94618 | 124.1 | 87.7 | excluded | Closed to salmon, steelhead, and trout |
| 1818 | Whalen Island Boat Launch (Sand Lake Estuary) | 45.27315, -123.94767 | 142.3 | 100.1 | unresolved | Off-map unresolved |
| 1819 | Youngs Bay Yacht Club Boat Ramp (Astoria Yacht Club Park) | 46.17076, -123.83660 | 125.3 | 89.6 | unresolved | Off-map unresolved |
| 1820 | Pacific City Landing (Tillamook County, Nestucca River) | 45.19714, -123.96534 | 152.3 | 97.4 | outside-range | Exceeds 150-minute screen |
| 1821 | Maupin City Park (City of Maupin, Lower Deschutes River) | 45.17347, -121.07374 | 162.9 | 129.1 | outside-range | Exceeds 150-minute screen |
| 1822 | South Fork Willapa WDFW Access (Pacific County) | 46.65018, -123.72136 | 161.8 | 127.4 | outside-range | Exceeds 150-minute screen |
| 1823 | South Bend WDFW Access (Pacific County) | 46.67160, -123.81606 | 168.9 | 132.9 | outside-range | Exceeds 150-minute screen |

## Two-pass search reconciliation

- **Pass 1 (agency and geographic inventories):** Paginated the complete Oregon State Marine Board Boating Access Sites inventory (`1,074` features inside bounds) and Washington Department of Fish and Wildlife `LocatorsWM` layer 10 (`696` features) against all `742` mapped spots and `1,810` audit rows, routed all `15` revisited unresolved rows and `14` newly screened gap leads on non-live Open Source Routing Machine, queried Oregon Shoreline Access Inventory and Oregon Parklands ownership layers, and checked live state fishing regulations, stocking schedules, and health advisories.
- **Pass 2 (primary port ordinances, headless browser checks, and aerial imagery):** Visually inspected scanned Port of Garibaldi Ordinance No. 15 (amended March 11, 2026) and Port of Astoria Ordinance No. 02-01 (2002), read live Port of Astoria project and parking pages, parsed Tillamook Estuaries Partnership Nehalem and Nestucca water guide books, verified Port of Kalama recreation pages in headless Playwright alongside the July 2025 Parks and Recreation Rules PDF, and inspected centered 2024 OSIP and 2024 through 2025 Esri World Imagery exports with coordinate-verified parking overlays.

## Source limitations

- Automated fetches to `ci.wheeler.or.us` (`cityofwheeleror.gov`), `nehalem.gov`, and `ci.mill-city.or.us` returned HTTP 403, and headless Playwright encountered Cloudflare anti-bot verification challenges on all three municipal sites on December 29, 2026; challenges were not bypassed, leaving Wheeler Waterfront Park, City of Nehalem docks, and Mill City 7th Street Ramp pending municipal rule confirmation.
- Direct automated requests to `portofkalama.com` closed without a response; live recreation and marina pages were read in headless Playwright and the July 2025 Parks and Recreation Rules PDF was read directly.
- Port of Garibaldi Ordinance No. 15 (2026) and Port of Astoria Ordinance No. 02-01 (2002) are scanned image PDFs without embedded text; governing sections were verified by direct visual page inspection.

## Sources

- [Tillamook County Parks: Boat Launches](https://www.tillamookcounty.gov/1500/Boat-Launches)
- [Tillamook County Parks: Day Use Access Parking Pass](https://www.tillamookcounty.gov/1497/Day-Use-Access-Parking-Pass)
- [Port of Garibaldi: Ordinance 15 Rules and Regulations](https://www.portofgaribaldi.org/ordinance-15-rules-and-regulations)
- [Port of Garibaldi: Ordinance No. 15 (amended March 2026)](https://www.portofgaribaldi.org/files/7f0da20d3/Ordinance%2315%2C+2026.pdf)
- [Port of Astoria: East Mooring Basin](https://www.portofastoria.com/east-mooring-basin)
- [Port of Astoria: Parking Information](https://www.portofastoria.com/parking-information)
- [Port of Astoria: East Basin Causeway Removal](https://www.portofastoria.com/east-basin-causeway-removal)
- [Port of Astoria: East Mooring Basin Dock Replacement Project Advances](https://www.portofastoria.com/east-mooring-basin-dock-replacement-project-advances)
- [Port of Astoria: Ordinance No. 02-01 (East Mooring Basin Breakwater and Causeway)](https://www.portofastoria.com/files/dfbe0d5e0/ORDINANCE+NO+2002-01+-+Rules+for+Public+Use+of+the+East+Moorning+Basin+Breakwater+and+Causeway.pdf)
- [Port of Kalama: Recreation](https://portofkalama.com/recreation/)
- [Port of Kalama: Parks and Recreation Rules (July 2025)](https://portofkalama.com/wp-content/uploads/2025/08/Parks-and-Recreation-Rules-July-2025.pdf)
- [Washington Department of Fish and Wildlife: Nellie Corser Wildlife Area Unit](https://wdfw.wa.gov/places-to-go/wildlife-areas/nellie-corser-wildlife-area-unit)
- [Washington Administrative Code 220-312-030 (Southwest freshwater rules)](https://app.leg.wa.gov/WAC/default.aspx?cite=220-312-030)
- [Tillamook Estuaries Partnership: Nehalem River Water Guide Book](https://tillamookcoast.com/wp-content/uploads/2024/07/water-guide-book-nehalem.pdf)
- [Tillamook Estuaries Partnership: Nestucca and Sand Lake Water Guide Book](https://www.tbnep.org/wp-content/uploads/2023/05/water-guide-book-nestucca-and-sandlake.pdf)
- [Oregon Department of Fish and Wildlife: Northwest Zone regulations](https://www.eregulations.com/oregon/fishing/northwest-zone)
- [Oregon Department of Fish and Wildlife: Columbia River Zone regulations](https://www.eregulations.com/oregon/fishing/columbia-river-zone)
- [Oregon Department of Fish and Wildlife: Willamette Zone regulations](https://www.eregulations.com/oregon/fishing/willamette-zone)
- [Oregon Department of Fish and Wildlife: Regulation updates](https://myodfw.com/articles/regulation-updates)
- [Oregon Administrative Rule 635-014-0500(7), North Coast District](https://secure.sos.state.or.us/oard/viewSingleRule.action?ruleVrsnRsn=337254)
- [Oregon Department of Fish and Wildlife: Easy angling in the Northwest Zone](https://myodfw.com/articles/easy-angling-northwest-zone)
- [Oregon Department of Fish and Wildlife: Trout stocking schedule](https://myodfw.com/fishing/species/trout/stocking-schedule)
- [Oregon Health Authority: Fish consumption advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [Oregon Health Authority: Harmful algae bloom points service](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/HABs_Advisories_(Points)/FeatureServer/0)
- [Oregon State Marine Board: Boating Access Sites](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0)
- [Oregon Shoreline Access Inventory](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Shoreline_Access_Inventory/FeatureServer/0)
- [Oregon Parklands Ownership Layer](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0)
- [Washington Department of Fish and Wildlife: LocatorsWM Water Access Sites](https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/10)
