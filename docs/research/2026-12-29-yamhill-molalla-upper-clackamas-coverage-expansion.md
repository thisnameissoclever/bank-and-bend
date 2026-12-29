---
title: Yamhill, Molalla, Pudding River, and Upper Clackamas coverage expansion
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-yamhill-molalla-upper-clackamas.json
---

# Yamhill, Molalla, Pudding River, and Upper Clackamas coverage expansion, December 29, 2026

This report records an Oregon coverage expansion spanning the Yamhill River basin (Mill Creek, South Yamhill River, and Willamina Creek), the Molalla River recreation corridor, the Pudding River and Butte Creek crossings, and Upper Clackamas and Mount Hood west-slope lakes inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `6553e39` (`709` locations: `255` Washington and `454` Oregon), this expansion adds `10` Oregon listings (`0` active, `10` inactive: `2` supported winter-closed Timothy Lake accesses and `8` unresolved accesses), bringing the catalog to `719` locations (`255` Washington and `464` Oregon). Existing bounds, drive filters, and all `709` baseline spot records stay unchanged.

## Contents

- [Corridor selection](#corridor-selection)
- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, stocking, and advisories](#regulations-stocking-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Non-added candidates and road screening](#non-added-candidates-and-road-screening)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-29-yamhill-molalla-upper-clackamas.json](../../data/coverage-expansion-2026-12-29-yamhill-molalla-upper-clackamas.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Corridor selection

The Yamhill, Molalla, Pudding River, and Upper Clackamas and Mount Hood west-slope lakes corridor was selected over the McKenzie River, Dexter and Fall Creek Reservoirs, and outer Lane County at or north of `43.8` degrees north because Pass 1 inventory screening inside existing bounds and the 150-minute road limit yielded `180` unmapped Oregon State Marine Board and U.S. Forest Service leads in this corridor versus `4` in the McKenzie and outer Lane County corridor.

## Summary of additions

All `10` added Oregon listings sit at least `0.39` miles from every baseline spot record, carry `scores.seasonalProspects: null`, and keep road-screening durations strictly in this dated ledger and report.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `mill-creek-stuart-grenfell-park-bank` | Mill Creek, Stuart Grenfell Wayside Park | Yamhill | Inactive, unresolved | Verified | Unset (canopy) |
| `south-yamhill-morgan-street-park-bank` | South Yamhill River, Morgan Street Park | Yamhill | Inactive, unresolved | Unset (boundary) | Unset (canopy) |
| `willamina-creek-garden-spot-park-bank` | Willamina Creek, Garden Spot Park | Yamhill | Inactive, unresolved | Unset (rail grade) | Unset (canopy) |
| `south-yamhill-wallace-bridge-bank` | South Yamhill River, Wallace Bridge access | Polk | Inactive, unresolved | Verified | Unset (canopy) |
| `molalla-three-bears-blm-bank` | Molalla River, Three Bears Campground cobble bank | Clackamas | Inactive, unresolved | Unset (conifers, winter closure) | Unset (trail) |
| `molalla-cedar-grove-blm-bank` | Molalla River, Cedar Grove Campground bank | Clackamas | Inactive, unresolved | Unset (conifers, winter closure) | Unset (canopy) |
| `eagle-creek-hatchery-below-deadline-bank` | Eagle Creek, National Fish Hatchery access | Clackamas | Inactive, unresolved | Unset (hours and boundary) | Unset (canopy) |
| `timothy-lake-north-arm-bank` | Timothy Lake, North Arm Campground shore | Clackamas | Inactive, unresolved | Unset (winter closure, turnaround) | Unset (launch margin) |
| `timothy-lake-oak-fork-bank` | Timothy Lake, Oak Fork Campground shore | Clackamas | Inactive, supported (winter closure) | Verified | Verified |
| `timothy-lake-stone-creek-bank` | Timothy Lake, Stone Creek Campground shore | Clackamas | Inactive, supported (winter closure) | Verified | Verified |

## Aerial inspection and pin verification

Every placed pin and unresolved reference image used centered Esri World Imagery exports (provider Vantor Vivid):

- **Stuart Grenfell Wayside Park (captured June 5, 2025):** Centered export at `45.07843, -123.43718` confirms the wide open gravel-and-paved county parking lot south of Highway 18 with parked vehicles. Deciduous riparian canopy hides the path down to Mill Creek, so the fishing pin stays unset.
- **Morgan Street Park (captured June 5, 2025):** Centered export shows an unmarked curved paved turnaround south of the park lawn while Sheridan's August 17, 2026 Adopted Parks Master Plan prioritizes future parking improvements. Riparian trees conceal the South Fork Yamhill bank edge.
- **Garden Spot Park (captured June 5, 2025):** Centered export shows open municipal lawn and curving creek-access path south of a gravel lot and railroad grade. Dense deciduous canopy conceals Willamina Creek banks.
- **Wallace Bridge (captured June 5, 2025):** Centered export at `45.05603, -123.49342` confirms the marked paved angled-stall Oregon Department of Transportation parking lot directly west of the old bridge span. Dense riparian trees conceal the slope to the river.
- **Three Bears Campground and Cedar Grove Campground (captured June 8, 2025):** Three Bears shows a broad open west-bank cobble beach while tall conifer canopy conceals the central parking lot and walk-in path. Cedar Grove is continuously covered by conifer canopy.
- **Eagle Creek National Fish Hatchery (captured July 18, 2025):** Hatchery buildings and raceways are visible while dense forest canopy conceals Eagle Creek downstream of the 200-foot ladder outlet deadline.
- **Timothy Lake North Arm, Oak Fork, and Stone Creek (captured August 29, 2025):** North Arm shows a small conifer-shaded turnaround pad beside the dock and ramp, keeping both pins unset. Oak Fork confirms both the single-vehicle passenger-car parking row along the paved entry road (`45.11422, -121.77140`, south of the separate north boat-trailer pull-through bay) and broad sunlit sand-and-gravel beach east of the west-tip ramp (`45.11597, -121.77148`). Stone Creek confirms both the large paved striped day-use lot (`45.10855, -121.78475`) and open sunlit sandy bank north of the east turnaround loop and roughly 100 feet west of the small non-motorized dock (`45.10902, -121.78405`).

## Regulations, stocking, and advisories

- **Yamhill River tributaries (Mill Creek, South Fork Yamhill River, and Willamina Creek):** Oregon Department of Fish and Wildlife Willamette Zone rules keep trout harvest open May 22 through October 31 (two per day, 8-inch minimum length), catch-and-release November 1 through May 21, and artificial flies and lures only. South Fork Yamhill River (mouth to Rock Creek near Grand Ronde) adds coho salmon August 1 through October 31.
- **Molalla River below Turner Creek Bridge:** Open all year for hatchery Chinook salmon, hatchery steelhead, and coho salmon (any steelhead July 1 through August 31; bait allowed May 15 through July 15). Upstream of Turner Creek Bridge is catch-and-release trout only. Bureau of Land Management warns of a logjam blocking river boat travel.
- **Eagle Creek:** Mouth to markers 200 feet below the hatchery ladder outlet stays open all year for hatchery salmon and hatchery steelhead (combined daily limit of three; bait allowed; 18-to-36-inch anti-snagging leaders August 1 through December 31). General statewide regulations bar angling within 200 feet of a fishway, weir, or trap.
- **Timothy Lake stocking and rules parity:** All three Timothy Lake additions copy all `22` stocking events programmatically from `timothy-lake-cove-day-use-bank` (May 2026 archived confirmation plus 2026 and 2027 planning weeks, with Oregon Department of Fish and Wildlife office notes preserved). Lake rules allow 25 kokanee per day (no size limit), five trout per day (no minimum length on hatchery trout), and unlimited brook trout.
- **Water quality and fish consumption advisories:** Oregon Health Authority live cyanobacteria records (`64` features checked December 29, 2026) confirm the Timothy Lake precaution (`OBJECTID 94`) was lifted July 21, 2026, and the Yamhill River precaution (`OBJECTID 147`) was lifted September 2, 2026. No active bloom advisory lists any added waterbody on December 29, 2026. Molalla River listings carry Oregon Health Authority statewide bass and Columbia tributary Pacific lamprey meal limits.

## Boat-launch checklist

The structured ledger evaluates each reviewed launch across both sides of the ramp, including Stuart Grenfell Park (`OBJECTID 773`), Morgan Street Park (`OBJECTID 782`), Willamina Access (`OBJECTID 780`), West Valley Community Campus (`OBJECTID 779`, duplicate), Wallace Bridge (`OBJECTID 778`), Eagle Creek Fish Hatchery (`OBJECTID 167`), Timothy Lake North Arm (`OBJECTID 600`), Oak Fork (`OBJECTID 1112`), Stone Creek (`OBJECTID 1660`), Gone Creek (`OBJECTID 978`, registered campers only), Hoodview (`OBJECTID 1087`, registered campers only), Estacada Lakeshore Access (`OBJECTID 1671`, unbuilt), Snuffin Road (`OBJECTID 443`, unresolved bridge pullout), and Silver Falls (`OBJECTID 652`, duplicate of `silver-creek-silver-falls-bank`).

## Non-added candidates and road screening

All `39` screened entries (`32` inside 150 minutes and `7` outside 150 minutes) were queried directly against the non-live Open Source Routing Machine route API from Vancouver, Washington city center (`45.6387, -122.6615`) on December 29, 2026.

### Inside 150 minutes (`32` entries)

| Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- |
| `pudding-river-hwy-99e` | 45.23890, -122.74290 | 47.5 | 32.6 | unresolved | Pudding River Highway 99E and Highway 211 public bridge corridors |
| `estacada-lakeshore-access` | 45.28458, -122.33594 | 60.0 | 40.0 | excluded | Estacada Lakeshore Access |
| `snuffin-road-eagle-creek` | 45.31566, -122.28151 | 64.4 | 40.7 | unresolved | Snuffin Road / Eagle Creek take-out |
| `metzler-park-clear-creek` | 45.22986, -122.36781 | 70.2 | 46.2 | excluded | Metzler Park / Clear Creek |
| `carter-bridge-paddle-launch` | 45.16644, -122.15597 | 81.9 | 55.8 | excluded | Carter Bridge Paddle Launch |
| `eagle-creek-hatchery-below-deadline` | 45.27600, -122.20432 | 82.8 | 46.9 | added | eagle-creek-hatchery-below-deadline-bank |
| `fish-creek-boat-slide` | 45.15761, -122.15125 | 83.7 | 56.5 | excluded | Fish Creek Boat Slide |
| `roaring-river-campground` | 45.15630, -122.12600 | 85.4 | 58.3 | excluded | Roaring River Campground take-out |
| `monroe-landing-yamhill` | 45.15215, -123.25355 | 85.9 | 52.1 | excluded | Monroe Landing |
| `molalla-three-bears-blm` | 45.04553, -122.48946 | 86.1 | 52.5 | added | molalla-three-bears-blm-bank |
| `molalla-cedar-grove-blm` | 45.03339, -122.48552 | 88.2 | 53.4 | added | molalla-cedar-grove-blm-bank |
| `aquila-vista-recreation-site` | 45.02580, -122.47850 | 89.8 | 53.6 | excluded | Aquila Vista Recreation Site (Molalla River) |
| `deer-creek-prairie-park` | 45.21160, -123.31420 | 91.5 | 55.4 | excluded | Yamhill small parks: Huber, Ed Grenfell, Crabtree, Menefee, Blackwell, Deer Creek Prairie |
| `south-yamhill-morgan-street-park` | 45.09848, -123.39605 | 92.1 | 59.8 | added | south-yamhill-morgan-street-park-bank |
| `charles-metsker-rainbow-lake` | 45.15850, -123.32920 | 93.3 | 55.7 | excluded | Charles Metsker Park and Rainbow Lake |
| `mill-creek-stuart-grenfell-park` | 45.07843, -123.43718 | 93.7 | 61.8 | added | mill-creek-stuart-grenfell-park-bank |
| `willamina-creek-garden-spot-park` | 45.07783, -123.48439 | 98.6 | 64.4 | added | willamina-creek-garden-spot-park-bank |
| `south-yamhill-wallace-bridge` | 45.05603, -123.49342 | 98.8 | 65.4 | added | south-yamhill-wallace-bridge-bank |
| `ripplebrook-campground` | 45.07570, -122.04930 | 98.8 | 67.1 | excluded | Upper Clackamas fire-closed corridors (Ripplebrook, Sunstrip, and Forest Orders 06-06-05-27-03 and 06-06-05-26-02) |
| `willamina-west-valley-campus` | 45.07746, -123.48388 | 99.3 | 64.6 | duplicate | Willamina West Valley Community Campus |
| `two-rivers-picnic-area` | 45.03179, -122.06096 | 104.0 | 70.5 | excluded | Two Rivers Picnic Area |
| `frog-lake-dam-access` | 45.09400, -122.04366 | 107.1 | 66.6 | excluded | Frog Lake Dam Access |
| `silver-falls-silver-creek-reservoir` | 44.88803, -122.66222 | 112.9 | 62.6 | existing | Silver Falls State Park (Marine Board hand launch) |
| `butte-creek-falls-rec-area` | 44.91540, -122.51770 | 120.5 | 62.9 | unresolved | Butte Creek Falls upper access |
| `little-crater-lake` | 45.14903, -121.74301 | 122.9 | 78.2 | excluded | Little Crater Lake |
| `clackamas-lake-campground` | 45.09489, -121.74944 | 129.1 | 80.5 | unresolved | Clackamas Lake Campground |
| `gravel-pit-molalla-river` | 44.98018, -122.37069 | 130.4 | 64.9 | excluded | Gravel Pit |
| `timothy-lake-oak-fork` | 45.11422, -121.77140 | 131.8 | 81.6 | added | timothy-lake-oak-fork-bank |
| `timothy-lake-gone-creek` | 45.11325, -121.77566 | 132.5 | 81.8 | excluded | Timothy Lake · Gone Creek Campground |
| `timothy-lake-stone-creek` | 45.10855, -121.78475 | 133.2 | 82.5 | added | timothy-lake-stone-creek-bank |
| `timothy-lake-hoodview` | 45.10817, -121.79136 | 133.9 | 82.7 | excluded | Timothy Lake · Hoodview Campground |
| `timothy-lake-north-arm` | 45.14211, -121.77111 | 137.8 | 79.4 | added | timothy-lake-north-arm-bank |

### Outside 150 minutes (`7` entries)

| Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- |
| `summit-lake-campground` | 45.03267, -121.79075 | 153.9 | 85.7 | outside-range | Summit Lake Campground |
| `shellrock-creek-campground` | 45.08430, -121.92126 | 154.5 | 91.4 | outside-range | Shellrock Creek Campground (Oak Grove Fork) |
| `june-creek-bridge` | 45.01683, -121.91920 | 170.9 | 98.2 | outside-range | June Creek Bridge |
| `hideaway-lake-campground` | 45.12343, -121.96728 | 177.6 | 95.2 | outside-range | Hideaway Lake Campground |
| `olallie-lake-day-use` | 44.81410, -121.78890 | 199.1 | 104.4 | outside-range | Olallie Lake Day Use Area |
| `breitenbush-lake-campground` | 44.76780, -121.78250 | 226.7 | 109.4 | outside-range | Breitenbush Lake Campground |
| `table-rock-confluence-molalla` | 44.95896, -122.40605 | 286.6 | 83.0 | outside-range | Table Rock Confluence |

## Two-pass search reconciliation

Pass 1 swept statewide Oregon State Marine Board Boating Access Sites (`174` regional rows), U.S. Forest Service Mount Hood Recreation Opportunities (`218` sites), Oregon Recreation and Conservation Areas parks, Oregon Department of Fish and Wildlife Willamette Zone and statewide rules, trout stocking schedules, and Oregon Health Authority cyanobacteria and fish consumption advisories. Pass 2 checked Yamhill County, City of Sheridan (including Ordinance 2026-01), City of Willamina, Bureau of Land Management, Recreation.gov availability calendars (`262754`, `262756`, and `262759`), U.S. Fish and Wildlife Service, Portland General Electric, Mount Hood National Forest alerts, and non-live Open Source Routing Machine road durations. Reconciliation updated `30` existing audit rows in place (preserving all prior source URLs), appended `16` new audit rows (`1,773` to `1,789` total: `619` added, `171` existing, `444` excluded, `148` deferred, `259` outside-range, `110` unresolved, and `38` duplicate), and added `10` Oregon listings.

## Source limitations

- Additional secondary reference durations not tracked as standalone rows: Pudding River Highway 211 crossing measured `56.8` minutes (`39.9` miles), Ed Grenfell Park measured `118.1` minutes (`61.2` miles), Butte Creek River Mile 27 (`OBJECTID 1406`) measured `104.8` minutes (`61.0` miles), and Sunstrip Campground measured `144.1` minutes (`70.3` miles).
- Hood River County north-slope sites (Lower Kingsley Access, Rainy Lake, and Black Lake) stay outside this corridor pass.
- June Creek Bridge (`OBJECTID 166`) snapped `4,784` meters to the nearest mapped road under Open Source Routing Machine routing.
- Three Bears Campground and Cedar Grove Campground seasonal closures (December 2026 through April 2027, reopening May 2027) come from live Recreation.gov availability calendars.
- Mount Hood National Forest and Portland General Electric Timothy Lake pages were verified in a hidden background browser tab because automated direct requests encountered access limits or client-side rendering.
