---
title: Lane County, McKenzie River, Eugene, Springfield, and Harrisburg coverage revisit
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-lane-mckenzie-eugene-revisit.json
---

# Lane County, McKenzie River, Eugene, Springfield, and Harrisburg coverage revisit, December 29, 2026

This report records an Oregon coverage revisit and gap sweep covering Lane County, the McKenzie River, Dexter, Lookout Point, and Fall Creek Reservoirs, and all legacy unresolved and deferred entries across Eugene, Springfield, Harrisburg, and southern Oregon inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `4ac9a44` (`719` locations: `255` Washington and `464` Oregon), this pass adds `6` Oregon listings (`1` active supported and `5` inactive unresolved), updates `49` existing audit rows in place without dropping prior source URLs, and appends `13` new audit rows, bringing the catalog to `725` locations (`255` Washington and `470` Oregon). Existing bounds, drive filters, and all `719` baseline spot records stay unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, stocking, and advisories](#regulations-stocking-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Reconciled audit rows and road screening](#reconciled-audit-rows-and-road-screening)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-29-lane-mckenzie-eugene-revisit.json](../../data/coverage-expansion-2026-12-29-lane-mckenzie-eugene-revisit.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

Every added listing carries `scores.seasonalProspects: null` and `driveMinutes: null`, and keeps road-screening figures strictly in this dated ledger and report. Downtown Riverfront Park (`0.283` miles from `or-alton-baker-canal-day-island-bank`) sits on the opposite south-west bank of the mainstem Willamette River from the north-bank Alton Baker Canoe Canal listing. The other five additions sit between `0.332` and `3.075` miles from every baseline record.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `alton-baker-midpoint-pond-bank` | Alton Baker Canoe Canal, Midpoint Pond south bank | Lane | Active, supported | Verified | Verified |
| `alton-baker-canal-eastgate-woodlands-bank` | Alton Baker Canoe Canal, Eastgate Woodlands east end | Lane | Inactive, unresolved | Unset (boundary) | Unset (canopy) |
| `willamette-downtown-riverfront-park-bank` | Willamette River, Downtown Riverfront Park | Lane | Inactive, unresolved | Unset (shared lots) | Unset (overlooks) |
| `willamette-valley-river-greenway-bank` | Willamette River, Valley River greenway launch | Lane | Inactive, unresolved | Unset (mall boundary) | Unset (cove width) |
| `mckenzie-deadmonds-ferry-landing-bank` | McKenzie River, Deadmonds Ferry Landing | Lane | Inactive, unresolved | Unset (canopy) | Unset (canopy, homes) |
| `long-tom-monroe-city-park-bank` | Long Tom River, Monroe City Park | Benton | Inactive, unresolved | Unset (unlisted) | Unset (drop structure) |

## Aerial inspection and pin verification

Every placed pin and unresolved reference image used centered Esri World Imagery exports inspected December 29, 2026:

- **Alton Baker Midpoint Pond (Vantor Vivid Advanced, 34-centimeter resolution, captured August 31, 2025):** Centered parking export at `44.05482, -123.06615` confirms the paved City of Eugene park lot south of Leo Harris Parkway and west of the bicycle track (taxlot `1703332200100`). Centered fishing export at `44.05141, -123.06355` confirms the wide, dry, level south shoreline path along the midpoint pond (taxlot `1703332200400`).
- **Eastgate Woodlands canal east end (Vantor Vivid Advanced, captured August 31, 2025):** Dense woodland canopy covers the upper canal channel east of Interstate 5 toward Aspen Street, keeping both pins unset.
- **Downtown Riverfront Park (Vantor Vivid Advanced, captured September 19, 2025):** Shows completed walkways, overlooks, and restored riparian edges adjacent to utility office and redevelopment parcels, keeping both pins unset pending dedicated parking and ground-level casting confirmation.
- **Valley River greenway launch (Vantor Vivid Advanced, captured September 19, 2025):** Reveals one bare-dirt launch cove inside the narrow 6.01-acre City of Eugene greenway strip immediately behind private Valley River Center mall lots, keeping both pins unset.
- **Deadmonds Ferry Landing (Vantor Vivid Advanced, captured August 31, 2025):** Riparian canopy hides the 0.1-acre county right-of-way gravel pad and boat skid wedged between private residences, keeping both pins unset.
- **Monroe City Park (Vantor Vivid, 50-centimeter resolution, captured April 30, 2025):** Confirms the concrete low-head Monroe drop structure, wooded east banks, and town ballfield alongside contiguous City of Monroe parcels `145330000200` (25.61 acres at 24811 Highway 99W, covering the drop-structure coordinate, south east bank, and ballfield) and `145330000100` (16.02 acres covering the north east bank), keeping both pins unset.
- **Reference inspections and reconfirmations:** Roehr Park and Foothills Park (Nearmap Metro, captured March 22, 2026), Glen Avon Bridge (Vantor Vivid, captured June 8, 2025), Butte Creek Falls (captured May 13, 2024), Butte Creek River Mile 27 and River Mile 34 (captured July 24, 2025), and Highway 99E west bank at Harrisburg (captured April 30, 2025) were inspected directly.

## Regulations, stocking, and advisories

- **Alton Baker Park Canoe Canal (Midpoint Pond and Eastgate Woodlands):** Oregon Department of Fish and Wildlife Willamette Zone exception allows year-round angling for trout, hatchery steelhead, and wild steelhead over 24 inches (five trout per day, with no minimum length for hatchery trout, bait allowed, and Two-Rod Validation permitted). Both canal additions copy all `66` scheduled 2026 and 2027 rainbow trout entries programmatically from `or-alton-baker-canal-day-island-bank` (62,800 fish total across 66 scheduled weekly releases in 2026 and 2027).
- **Mainstem Willamette River (Downtown Riverfront Park and Valley River):** Mouth of McKenzie River to Coast Fork stays open all year for trout (two wild trout per day, 8-inch minimum length; five hatchery trout per day, no minimum length), hatchery Chinook salmon, hatchery steelhead, and wild steelhead over 24 inches, with coho open October 1 through December 31 and bait allowed. The 2026 Two-Rod Validation extension runs through December 31, 2026.
- **Lower McKenzie River (Deadmonds Ferry Landing):** Mouth to Hayden Bridge stays open all year for hatchery trout (five per day, no minimum length; wild trout including brook trout must be released), hatchery Chinook salmon, hatchery steelhead, and wild steelhead over 24 inches, with coho open October 1 through December 31 and artificial flies and lures only all year.
- **Long Tom River (Monroe City Park):** Open all year for trout (harvest May 22 through October 31, two per day with an 8-inch minimum length; catch-and-release November 1 through May 21; bait allowed). U.S. Geological Survey records `296915` (2009) and `296918` (2013) establish white crappie between Fern Ridge Dam and the Willamette River.
- **Water quality and fish consumption advisories:** Live check of `64` statewide Oregon Health Authority cyanobacteria records on December 29, 2026 found zero active bloom advisories for Alton Baker, Willamette River in Eugene, McKenzie River, or Long Tom River (earlier Fern Ridge Lake and Dexter Reservoir notices are lifted). Mainstem Willamette and Alton Baker listings carry Oregon Health Authority resident-fish mercury meal limits; McKenzie and Long Tom carry `none-found` status with statewide bass mercury advice noted.

## Boat-launch checklist

Reviewed launches across both banks include Oregon State Marine Board `OBJECTID 1512` (Canoe Launch, covered by `alton-baker-midpoint-pond-bank`), `OBJECTID 775` (Valley River, added unresolved), `OBJECTID 215` (Deadmonds Ferry Landing, added unresolved), `OBJECTID 655` (Monroe City Park Launch, added unresolved), `OBJECTID 656` (High Pass Road Launch, excluded), and Roehr Park and Foothills Park docks (dock fishing barred under Lake Oswego Park Rules Section V.1.a; both parks kept unresolved pending confirmation of off-dock, off-pathway ground-level bank access).

## Reconciled audit rows and road screening

All `62` screened entries (`27` inside 150 minutes and `35` outside 150 minutes) were queried directly against the non-live Open Source Routing Machine route API from Vancouver, Washington city center (`45.6387, -122.6615`) on December 29, 2026.

### Inside 150 minutes (`27` entries)

| Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- |
| `foothills-park` | 45.42021, -122.65638 | 30.0 | 17.1 | unresolved | Foothills Park |
| `roehr-park` | 45.41583, -122.65801 | 30.1 | 16.9 | unresolved | Roehr Park |
| `snuffin-road-eagle-creek` | 45.34900, -122.39300 | 56.7 | 34.5 | unresolved | Snuffin Road / Eagle Creek take-out |
| `glen-avon-bridge` | 45.07750, -122.48502 | 80.1 | 49.7 | excluded | Glen Avon Bridge |
| `turner-bridge-molalla` | 44.97762, -122.48233 | 97.9 | 58.0 | existing | molalla-turner-bridge-blm-bank |
| `butte-creek-rm-27` | 44.91800, -122.50000 | 104.8 | 61.0 | unresolved | Butte Creek Access RM 27 |
| `butte-creek-falls-upper` | 44.91880, -122.51770 | 118.0 | 62.6 | unresolved | Butte Creek Falls upper access |
| `harrisburg-99e-west-bank` | 44.26950, -123.17650 | 136.0 | 106.1 | unresolved | West bank of Willamette River at Hwy 99E bridge (Harrisburg) |
| `eagle-park-lower-ponds` | 44.25350, -123.17150 | 140.5 | 107.2 | unresolved | Eagle Park lower ponds (former gravel-mine ponds) |
| `snag-boat-bend-unit` | 44.43160, -123.22660 | 142.2 | 103.3 | unresolved | Snag Boat Bend Unit (William L. Finley National Wildlife Refuge) |
| `butte-creek-rm-34` | 44.91220, -122.45300 | 143.9 | 62.1 | unresolved | Butte Creek Access RM 34 |
| `deadmonds-ferry-landing` | 44.09062, -123.02452 | 144.1 | 116.4 | added | mckenzie-deadmonds-ferry-landing-bank |
| `ayers-pond-eugene` | 44.09380, -123.09500 | 144.6 | 117.7 | excluded | Ayers Pond |
| `sorrel-pond` | 44.06390, -123.07150 | 145.1 | 118.0 | unresolved | Sorrel Pond |
| `browns-landing` | 44.19817, -123.16422 | 146.1 | 111.8 | existing | willamette-browns-landing-bank |
| `high-pass-road-launch` | 44.21531, -123.26889 | 146.2 | 113.2 | excluded | High Pass Road Launch |
| `monroe-city-park-launch` | 44.31550, -123.29585 | 146.2 | 110.1 | added | long-tom-monroe-city-park-bank |
| `christensens-landing` | 44.18825, -123.14390 | 146.5 | 112.9 | existing | willamette-christensens-landing-bank |
| `alton-baker-eastgate-woodlands` | 44.04930, -123.04920 | 146.6 | 119.8 | added | alton-baker-canal-eastgate-woodlands-bank |
| `ruth-bascom-path` | 44.05620, -123.09060 | 146.6 | 118.6 | excluded | Ruth Bascom Riverbank Path System |
| `downtown-riverfront-park` | 44.05440, -123.08460 | 146.7 | 118.5 | added | willamette-downtown-riverfront-park-bank |
| `franklin-park-eugene` | 44.04519, -123.05724 | 146.8 | 119.7 | excluded | Franklin Park |
| `alton-baker-midpoint-pond` | 44.05482, -123.06615 | 147.5 | 119.2 | added | alton-baker-midpoint-pond-bank |
| `willamalane-canoe-launch` | 44.05592, -123.06896 | 147.6 | 119.2 | existing | alton-baker-midpoint-pond-bank |
| `alton-baker-east-autzen` | 44.05750, -123.06690 | 148.2 | 119.3 | existing | alton-baker-midpoint-pond-bank |
| `valley-river-launch` | 44.06628, -123.10758 | 148.4 | 119.5 | added | willamette-valley-river-greenway-bank |
| `empire-pond` | 44.08551, -123.15593 | 149.7 | 121.6 | unresolved | Empire Pond |

### Outside 150 minutes (`35` entries)

| Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- |
| `walnut-grove-park-pond` | 44.08580, -123.14450 | 150.3 | 120.7 | outside-range | Walnut Grove Park pond |
| `dorris-ranch` | 44.02658, -123.02052 | 151.1 | 120.4 | outside-range | Dorris Ranch |
| `maurie-jacobs-park` | 44.06582, -123.11463 | 151.1 | 121.4 | outside-range | Maurie Jacobs Park |
| `coast-middle-fork-confluence` | 44.02330, -123.02250 | 151.2 | 120.6 | outside-range | Coast Fork and Middle Fork confluence |
| `golden-gardens-park-ponds` | 44.09140, -123.17820 | 152.1 | 122.5 | outside-range | Golden Gardens Park ponds |
| `dilley-landing` | 43.98089, -122.96668 | 153.2 | 124.3 | outside-range | Dilley Landing |
| `vickery-park` | 44.06651, -122.89426 | 156.7 | 125.3 | outside-range | Vickery Park |
| `fern-ridge-dam-face` | 44.12050, -123.29800 | 158.2 | 122.0 | outside-range | Fern Ridge dam face |
| `kirk-pond-west-kirk` | 44.12088, -123.29995 | 158.3 | 121.9 | outside-range | Kirk Pond / West Kirk Park |
| `below-the-dam-long-tom` | 44.12300, -123.30000 | 159.2 | 122.1 | outside-range | Below the Dam Access, Long Tom River |
| `shore-lane-park` | 44.09982, -123.27215 | 159.3 | 127.1 | outside-range | Shore Lane Park |
| `richardson-park` | 44.12187, -123.31413 | 161.0 | 122.0 | outside-range | Richardson Park |
| `fern-ridge-long-tom-trail` | 44.08500, -123.24900 | 162.5 | 126.6 | outside-range | Fern Ridge Wildlife Area canoe access / Long Tom River Nature Trail |
| `walterville-landing` | 44.07686, -122.76486 | 164.9 | 131.9 | outside-range | Walterville landing |
| `emmerich-landing-slide` | 44.07059, -122.77178 | 165.9 | 131.9 | outside-range | Emmerich Landing Slide |
| `taylor-landing` | 44.07607, -122.74293 | 167.0 | 133.5 | outside-range | Taylor Landing |
| `dexter-causeway-picnic` | 43.90953, -122.77934 | 168.1 | 135.0 | outside-range | Dexter causeway picnic bank |
| `jeans-park` | 44.07485, -123.30572 | 169.8 | 133.7 | outside-range | Jeans Park |
| `dexter-hand-launch-south-shore` | 43.92362, -122.80803 | 170.8 | 133.7 | outside-range | Dexter hand launch / South Shore Park |
| `dexter-orchard-park` | 43.91472, -122.77154 | 170.9 | 136.1 | outside-range | Dexter Lake Orchard Park |
| `leaburg-landing` | 44.10446, -122.68090 | 171.4 | 136.5 | outside-range | Leaburg Landing |
| `middle-fork-launch-below-dexter` | 43.92535, -122.81143 | 173.7 | 137.4 | outside-range | Middle Fork boat launch below Dexter Dam |
| `tufti-park` | 43.94528, -122.76383 | 174.4 | 138.2 | outside-range | Tufti Park |
| `fall-creek-free-meadow` | 43.95650, -122.73950 | 177.5 | 140.5 | outside-range | Fall Creek Free Meadow |
| `lloyd-knox-park` | 44.13860, -122.61131 | 178.2 | 140.9 | outside-range | Lloyd Knox Park |
| `fall-creek-lakeside-1` | 43.95700, -122.72200 | 178.8 | 141.4 | outside-range | Fall Creek Lakeside 1 |
| `triangle-lake-landing` | 44.17392, -123.58096 | 178.8 | 136.4 | outside-range | Triangle Lake Landing |
| `fall-creek-lakeside-2` | 43.95900, -122.70700 | 179.9 | 142.2 | outside-range | Fall Creek Lakeside 2 |
| `goodpasture-boat-ramp` | 44.14499, -122.58991 | 180.3 | 142.3 | outside-range | Goodpasture Boat Ramp |
| `fall-creek-fishermans-point` | 43.96300, -122.69500 | 180.8 | 142.9 | outside-range | Fall Creek Fisherman's Point |
| `landax-park` | 43.89635, -122.70073 | 181.8 | 140.6 | outside-range | Landax Park |
| `hult-reservoir` | 44.24118, -123.49525 | 185.6 | 136.9 | outside-range | Hult Reservoir |
| `signal-point-boat-ramp` | 43.88380, -122.68859 | 185.8 | 142.1 | outside-range | Signal Point Boat Ramp |
| `cascara-campground` | 43.97076, -122.66855 | 186.1 | 145.8 | outside-range | Cascara Campground |
| `saddle-dam-boat-ramp` | 44.17542, -122.28183 | 207.1 | 161.4 | outside-range | Saddle Dam Boat Ramp |

## Two-pass search reconciliation

Pass 1 swept statewide Oregon State Marine Board Boating Access Sites (`158` rows at or north of `43.8` degrees north; `122` more than `0.25` miles from existing records), Oregon Parks and Recreation Department Oregon Parklands (`115` water-access polygons), U.S. Army Corps of Engineers recreation areas (`37` Willamette Valley polygons), Oregon Department of Fish and Wildlife Disabled Angler Access Points (`7` regional rows), Lane County fishing guides, regulations, stocking schedules, Oregon Health Authority cyanobacteria and fish consumption advisories, and U.S. Geological Survey Nonindigenous Aquatic Species records. Pass 2 checked City of Eugene pages in a hidden background browser session, City of Eugene Public Owned Properties, Willamalane Park and Recreation District rules and greenways, Lane County Parks rules and `DeadmondsFerry.pdf`, Benton County taxlots, Oregon Department of Forestry Santiam State Forest recovery status, Bureau of Land Management land status, U.S. Fish and Wildlife Service Finley National Wildlife Refuge rules, Lake Oswego Park Rules, centered Esri World Imagery, and non-live Open Source Routing Machine road durations. Reconciliation updated `49` existing audit rows in place without dropping prior source URLs (clearing all `6` legacy deferred Oregon south coverage rows and reclassifying `26` outer Eugene and Springfield rows to `outside-range`), appended `13` new audit rows (`1,789` to `1,802` total: `625` added, `176` existing, `449` excluded, `142` deferred, `294` outside-range, `78` unresolved, and `38` duplicate), and added `6` Oregon listings.

## Source limitations

- City of Eugene CivicPlus pages and City of Lake Oswego park pages require a browser session; all referenced Eugene and Lake Oswego pages were read in a hidden background incognito tab.
- Oregon State Marine Board `OBJECTID` checks and U.S. Army Corps of Engineers `usace_recreation_areas` queries reflect live attributes retrieved December 29, 2026; `usace_recreation_areas` stores site names in `RECPROJECTSITEAREANAME` while leaving `FEATURENAME` null.
- Parking-lot routing for `alton-baker-midpoint-pond-bank` screens to the Leo Harris Parkway lot (`44.05482, -123.06615`, `147.5` minutes, `119.2` miles, snap `43` meters); the south pond fishing pin (`44.05141, -123.06355`) routes with a `340`-meter snap (`148.0` minutes, `118.1` miles).
- Willamalane Park and Recreation District marks Harvest Landing temporarily closed while Lane County marks Rodakowski Landing open year-round; baseline record `or-rodakowski-landing-mckenzie-bank` stays unchanged.
- City of Monroe publishes no park map or parking rules online; bank footing beside the concrete low-head drop structure needs field confirmation.
