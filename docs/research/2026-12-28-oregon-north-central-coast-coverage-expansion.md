---
title: Oregon North Coast coverage expansion
type: report
created: 2026-12-28
updated: 2026-12-28
sources:
  - file: data/spots.json
  - file: data/coverage-audit.json
  - file: data/coverage-expansion-2026-12-28-oregon-north-central-coast.json
---

# Oregon North Coast coverage expansion

This expansion reviewed Clatsop and Tillamook counties inside the existing `43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west bounds and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center. It adds 10 Oregon listings (1 active and 9 inactive), bringing the catalog from 673 to 683 locations (246 Washington and 437 Oregon). Zero existing baseline records were edited.

## Contents

- [Scope and ownership](#scope-and-ownership)
- [Added locations](#added-locations)
- [Excluded, unresolved, and existing candidates](#excluded-unresolved-and-existing-candidates)
- [Live sources and regulatory context](#live-sources-and-regulatory-context)
- [Aerial inspection and county verification](#aerial-inspection-and-county-verification)

## Scope and ownership

The first pass screened 181 Oregon State Marine Board (OSMB) and Oregon Parks and Recreation Department rows across Clatsop, Tillamook, and Lincoln counties, identifying 19 unmapped freshwater river and slough candidates within 150 minutes by road. The second independent pass reconciled those leads against the live Tillamook County Parks Boat Launches and Day Use Areas pages, the City of Tillamook parks site, the City of Seaside parks site, the Oregon Department of Forestry (ODF) live recreation status list (70 items), and Oregon Department of Fish and Wildlife (ODFW) Northwest Zone angling guides and rules. Upper Cowlitz and Eastern Columbia Gorge corridors were excluded from this branch to avoid overlapping parallel coverage work.

## Added locations

| Spot ID | County | Status | Key finding |
| --- | --- | --- | --- |
| `little-nestucca-county-ramp-bank` | Tillamook | Active (`supported`) | Public Tillamook County launch off Meda Loop Road ($10 single-day or $55 annual pass) with wide gravel lot and flat grassy east bank clear of the ramp lane. |
| `trask-steiner-boat-launch-bank` | Tillamook | Inactive (`unresolved`) | Verified county gravel lot off Long Prairie Road; riparian brush separates the lot from the northeast gravel bar. |
| `nehalem-roy-creek-boat-launch-bank` | Tillamook | Inactive (`unresolved`) | Verified county gravel lot off Foss Road; alder trees hide the slope down to the southwest gravel bar. |
| `tillamook-burton-fraser-launch-bank` | Tillamook | Inactive (`unresolved`) | Reconciles OSMB Burtons Bridge with Tillamook County Burton Fraser Boat Launch; gravel lot verified, shrubby river edge needs footing check. |
| `kilchis-parks-landing-bank` | Tillamook | Inactive (`unresolved`) | Verified county gravel lot off Idaville Loop Road; dense trees obscure both banks beside the concrete ramp. |
| `nestucca-bixby-boat-launch-bank` | Tillamook | Inactive (`unresolved`) | Verified county gravel turnaround at Bixby Road end; private farm structures and shrubs obscure shoreline boundaries. |
| `hoquarten-sue-h-elmore-park-bank` | Tillamook | Inactive (`unresolved`) | City of Tillamook 1.03-acre park verified in a live browser; Hoquarten Slough open-water rule status and non-dock footing need confirmation. |
| `wilson-siskeyville-slide-bank` | Tillamook | Inactive (`unresolved`) | Re-screened from old 90-minute `outside-range` (102.3 minutes); named in ODFW Easy Angling Northwest Zone for bank access; canopy hides pullout limits and slide descent. |
| `nehalem-morrison-eddy-campground-bank` | Tillamook | Inactive (closed for season) | ODF live recreation status item 40 reports `Closed for season` (modified October 5, 2026); canopy hides day-use parking and the riverbar trail. |
| `trask-upper-peninsula-bank` | Tillamook | Inactive (`unresolved`) | ODF live recreation status item 47 reports `Open` (modified December 11, 2025); heavy conifer canopy hides parking pad boundaries and bank footing. |

## Excluded, unresolved, and existing candidates

- **Excluded (1):** `Broadway Park` on Neawanna Creek in Seaside (1300 Broadway, latitude `45.9937`) sits upstream of the 12th Avenue Bridge (latitude `46.0015`). ODFW Northwest Zone regulations close Neawanna Creek above the 12th Avenue Bridge to fishing. Nearby Quatat Park is already mapped as `necanicum-quatat-fishing-dock`.
- **Re-screened prior `outside-range` entries (3):** `Siskeyville Slide` (102.3 minutes) moved to `added`. `Pope-Meeker Drift Boat Access` (87.4 minutes, Clatsop County) and `Vanderzanden Slide` (100.5 minutes, Tillamook County) moved from old 90-minute `outside-range` records to individual `unresolved` entries pending bank-fishing designation and safe footing confirmation.
- **Other boat-slide and crossing leads kept `unresolved` (6):** `Fourth Bridge` (absent from the live Tillamook County Boat Launches page; narrow crossing bordered by pasture), `SEF Johnson Tract` (literal OSMB site name; Highway 101 corridor without verified off-highway parking), `Nip's Landing Slide`, `Peninsula Boat Slide`, `Beaver Slide`, and `Borba Boat Slide` (steep drift-boat slides lacking confirmed non-slide bank footing).
- **Second-pass `existing` matches (3):** `Tillamook Tidewater Handicap Fishing Access` matched `tillamook-brad-dawson-tidewater-fishing-platform`, `Mugg Park` matched `nestucca-mugg-county-park-fishing-deck`, and `Cape Meares Boat Launch` matched the existing Cape Meares Lake records.
- **Prior bundled entry unpacked:** The December 22 bundled North Coast `unresolved` row in `data/coverage-audit.json` is marked `duplicate` (superseded) and points to the individual December 28 records; `Condor Bridge and Jackson's Drift` stays `deferred` and `Smith Lake (Tillamook County, near Barview)` stays `unresolved`.

## Live sources and regulatory context

- **Fishing regulations:** ODFW Northwest Zone eRegulations and the December 28 Northwest Zone fishing report confirm North Coast rivers and bays (Nestucca, Tillamook, Kilchis, Trask, Wilson, Nehalem, and Necanicum) closed to Chinook salmon targeting and retention on December 1, 2026 for the remainder of the year. Hatchery steelhead stay open year-round on the mainstem Little Nestucca (Highway 101 to Dolph), mainstem Trask, mainstem Wilson (Highway 101 to South Fork), lower Kilchis, lower Nehalem (up to Foss Road Bridge at river mile 15.1), and upper Nehalem between Foss Road Bridge and Highway 26 at Elsie (which stays closed all year to all salmon angling).
- **Health advisories:** The live Oregon Health Authority (OHA) harmful algal blooms layer returned 64 statewide features with zero active recreational advisories in Clatsop or Tillamook counties (`Cullaby Lake` is listed as lifted). The OHA fish consumption advisory page listed no advisory for the added reaches.
- **Municipal site access:** `tillamookor.gov/parks` returned a browser challenge to direct scripts, so the City of Tillamook parks listing and the Sue H. Elmore Park page were read in Playwright and the tab was closed afterward. `tillamookcounty.gov/1500/Boat-Launches` replaced the older CivicEngage URL and returned live launch fees ($10 single-day, $55 annual hang tag).

## Aerial inspection and county verification

Centered Esri World Imagery exports (0.00072-degree half-width at 600 by 600 pixels, World Geodetic System 1984) were visually inspected on December 28, 2026 for every placed pin: both parking and east-bank pins at Little Nestucca Boat Launch, plus county or city parking pins at Steiner, Roy Creek, Burton Fraser, Parks Landing, Bixby, and Sue H. Elmore Park. The returned ArcGIS extent, coordinate system, width, and height for all eight exports are recorded in `pinImageryMetadata` inside `data/coverage-expansion-2026-12-28-oregon-north-central-coast.json`; Esri World Imagery omits image capture dates. Overview and tight imagery (0.00090 to 0.00140 degrees) were also inspected for all remaining candidates. Every one of the 19 primary candidates matched its Federal Communications Commission Census county boundary (3 Clatsop, 16 Tillamook).
