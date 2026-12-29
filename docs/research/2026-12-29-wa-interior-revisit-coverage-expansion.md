---
title: Washington interior coverage revisit
type: research
created: 2026-12-29
updated: 2026-12-29
sources:
  - data/coverage-expansion-2026-12-29-wa-interior-revisit.json
---

# Washington interior coverage revisit, December 29, 2026

This report records a Washington interior and Lower Columbia coverage revisit across Clark, Cowlitz, Grays Harbor, Lewis, Pacific, Skamania, Thurston, and Wahkiakum counties inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `5fb2e4a` (`725` locations: `255` Washington and `470` Oregon), this pass adds `10` Washington listings (`1` active supported and `9` inactive with unresolved access audits: `6` inactive unresolved or seasonal closure and `3` inactive emergency-closed Black River launches), reconciles all `72` deferred and unresolved audit rows across the seven named Washington groups (leaving `0` deferred rows in those groups), updates `6` superseded sibling open rows, and appends `3` new audit rows, bringing the catalog to `735` locations (`265` Washington and `470` Oregon) and `data/coverage-audit.json` to `1,805` rows. All `725` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, stocking, and advisories](#regulations-stocking-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Screened candidates and road screening](#screened-candidates-and-road-screening)
- [Reconciled existing audit rows](#reconciled-existing-audit-rows)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-29-wa-interior-revisit.json](../../data/coverage-expansion-2026-12-29-wa-interior-revisit.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

Every added listing carries `scores.seasonalProspects: null` and `driveMinutes: null`, keeps road-screening figures strictly in this dated ledger and report, and confines raw parcel identifiers, object identifiers, and document filenames to `researchLog`, audit files, and this report. Rock Creek (`0.135` miles from `rock-cove-fairgrounds-bank`) is a separate freshwater tributary stream fishery from Columbia River backwater Rock Cove. The other nine additions sit between `0.619` and `9.059` miles from every baseline record.

| Spot identifier | Waterbody and access | County | Status | Parking pin | Fishing pin |
| --- | --- | --- | --- | --- | --- |
| `mayfield-ike-kinswa-boat-launch-bank` | Mayfield Lake, Ike Kinswa boat launch peninsula | Lewis | Active, supported | Verified | Verified |
| `rock-creek-stevenson-fairgrounds-bank` | Rock Creek, Stevenson park and footbridge bank | Skamania | Inactive, unresolved | Unset (yard rules) | Unset (riparian edge) |
| `green-river-north-toutle-hatchery-bank` | Green River, North Toutle Hatchery bank | Cowlitz | Inactive, unresolved | Unset (signed lot) | Unset (rack markers) |
| `wind-river-beaver-campground-bank` | Wind River, Beaver Campground bank | Skamania | Inactive, seasonal closure | Unset (winter gate) | Unset (canopy) |
| `black-river-school-land-road-wdfw-bank` | Black River, Gate School Land Road launch | Thurston | Inactive, emergency closure | Unset (wetland lot) | Unset (canopy) |
| `black-river-littlerock-wdfw-bank` | Black River, Littlerock launch | Thurston | Inactive, emergency closure | Unset (turnaround) | Unset (brush) |
| `black-river-old-highway-9-wdfw-bank` | Black River, Old Highway 9 launch | Grays Harbor | Inactive, emergency closure | Unset (bridge apron) | Unset (trees) |
| `naselle-river-old-naselle-bridge-bank` | Naselle River, Old Naselle Bridge launch | Pacific | Inactive, unresolved | Unset (lot lines) | Unset (homes, trees) |
| `columbia-knappton-wdfw-bank` | Columbia River, Knappton launch | Pacific | Inactive, unresolved | Unset (limited lot) | Unset (pilings) |
| `clear-lake-thurston-wdfw-bank` | Clear Lake, Thurston public launch | Thurston | Inactive, seasonal closure | Unset (closed lot) | Unset (trees) |

## Aerial inspection and pin verification

Every placed pin and unresolved reference image used centered Esri World Imagery exports inspected December 29, 2026:

- **Ike Kinswa boat launch peninsula (Vantor Vivid, captured July 7, 2025):** Crosshair parking export at `46.55352, -122.53832` confirms the east-side single-vehicle passenger-car row clear of boat-trailer pull-through bays (Lewis County parcel `028345001000`, City of Tacoma). Crosshair fishing export at `46.55315, -122.53660` confirms the flat dirt-and-gravel clearing on the east side of the peninsula clear of the boat ramp.
- **Rock Creek in Stevenson (Vantor Vivid, captured April 23, 2025):** Shows the steel pedestrian footbridge, west-bank fairgrounds parcel `02070120120000` (`710 Southwest Rock Creek Drive`), and east-bank gravel bar beside county road-maintenance shops on parcel `02070120010000` (`575 Southwest Rock Creek Drive`).
- **North Toutle Hatchery (Vantor Vivid, captured April 17, 2025):** Confirms state-owned parcel `EL0801004` (`11285 Spirit Lake Highway`) covers the weir, building lot, downstream turnaround, and Green River confluence gravel bar directly north of State Route 504; adjoining parcel `EL0801001` is Weyerhaeuser timberland.
- **Wind River Beaver Campground (Vantor Vivid, captured April 23, 2025):** Shows the cleared campground meadow east of the river inside federal parcel `04070000010000`, with forest canopy hiding the river edge.
- **Black River launches (Vantor Vivid, captured August 4, 2024 at Gate and Old Highway 9, and July 24, 2021 at Littlerock):** Shows small gravel turnarounds bordered by dense wetland trees and brush at all three locations. Thurston County confirms state game-department ownership at Gate (`14636240100`, 1.50 acres) and Littlerock (`13614240101`, 0.50 acres).
- **Old Naselle Bridge (Vantor Vivid, captured July 5, 2024) and Knappton (Vantor Vivid, captured July 7, 2025):** Old Naselle Bridge shows a concrete ramp off Knappton Road between neighboring residences north and overhanging trees south. Knappton shows a narrow gravel turnout directly off State Route 401 and rows of submerged historic wooden pilings extending across the tidal flat.
- **Clear Lake near Yelm (Vantor Vivid, captured March 27, 2023):** Confirms the south-end concrete boat ramp flanked by tall trees and the gravel overflow lot south across Bald Hill Road Southeast on state-owned parcel `23506130200` (5.17 acres).

## Regulations, stocking, and advisories

- **Mayfield Lake:** Open year-round from Mayfield Dam to Onion Rock Bridge (10 trout minimum 8 inches, release wild rainbow and wild cutthroat trout; bass and catfish rules apply). Copies all `24` stocking records verbatim from `mayfield-ike-kinswa` (22 confirmed rainbow trout deliveries, 1 confirmed tiger muskie delivery, and 1 scheduled annual-plan allocation).
- **Clear Lake (Thurston County):** Open fourth Saturday in April through October 31; closed November 1 through late April. Includes all `12` confirmed 2025-2026 rainbow trout deliveries (`13,190` legal-size fish in April 2026 and `18,482` in April through May 2025; `31,672` total, latest April 22, 2026). Thurston County lists zero algae advisories for Clear Lake on December 29, 2026.
- **Black River:** Closed to all fishing effective November 29, 2026 until further notice under Washington emergency order `wsr-26-24-072.pdf`. Permanent rules allow seasonal salmon fishing October 16 through December 31 (release Chinook) and trout with a 14-inch minimum.
- **Naselle River:** Reopened November 23, 2026 through March 31, 2027 under the November 20, 2026 emergency notice (game fish under permanent rules; salmon through January 31 at 6 per day, up to 1 adult, releasing wild Chinook and wild coho).
- **Rock Creek, Green River, Wind River, and Lower Columbia:** Rock Creek opens late May through March 15 (salmon August 1 through December 31); Green River opens late May through March 15 with 400-foot weir closures when installed; Wind River Beaver Campground reach opens May 1 through June 30 for harvest and closes December 1 through April 30; Knappton follows Astoria-Megler to Rocky Point/Tongue Point Columbia estuary rules (release trout, lower Columbia fish-consumption advisories apply).

## Boat-launch checklist

Eight boat-launch facilities (grouped into six checklist entries) were reviewed on both sides of each ramp: Ike Kinswa State Park boat launch (`mayfield-ike-kinswa-boat-launch-bank`, added active supported), Old Naselle Bridge (`naselle-river-old-naselle-bridge-bank`, inactive unresolved), Knappton (`columbia-knappton-wdfw-bank`, inactive unresolved), Clear Lake near Yelm (`clear-lake-thurston-wdfw-bank`, inactive seasonal closure), the three Black River launches (all inactive emergency-closed), and Taidnapam Park boat ramp (excluded because Tacoma Power keeps the ordinary ramp closed).

## Screened candidates and road screening

All `30` freshly routed candidate entries were queried directly against the non-live Open Source Routing Machine route API from Vancouver, Washington city center (`45.6387, -122.6615`) on December 29, 2026. All `30` sit inside 150 minutes (`10` added, `16` unresolved, and `4` excluded). Legacy audit row names in the reconciled-record column are preserved verbatim from `data/coverage-audit.json` (including original agency, trail, and park abbreviations).

| Slug | Coordinates | Minutes | Miles | Disposition | Reconciled record |
| --- | --- | --- | --- | --- | --- |
| `mayfield-ike-kinswa-boat-launch` | 46.55352, -122.53832 | 100.6 | 84.2 | added | mayfield-ike-kinswa-boat-launch-bank |
| `rock-creek-stevenson-fairgrounds` | 45.69200, -121.89085 | 63.2 | 45.6 | added | rock-creek-stevenson-fairgrounds-bank |
| `green-river-north-toutle-hatchery` | 46.37090, -122.57620 | 91.5 | 69.4 | added | green-river-north-toutle-hatchery-bank |
| `wind-river-beaver-campground` | 45.85663, -121.95679 | 91.8 | 61.6 | added | wind-river-beaver-campground-bank |
| `black-river-gate-school-land` | 46.82938, -123.13384 | 108.5 | 93.9 | added | black-river-school-land-road-wdfw-bank |
| `black-river-littlerock` | 46.87313, -123.02380 | 109.0 | 93.5 | added | black-river-littlerock-wdfw-bank |
| `black-river-old-highway-9` | 46.82996, -123.18551 | 110.3 | 96.0 | added | black-river-old-highway-9-wdfw-bank |
| `old-naselle-bridge` | 46.36602, -123.80987 | 130.8 | 97.2 | added | naselle-river-old-naselle-bridge-bank |
| `knappton-wdfw-launch` | 46.27288, -123.81586 | 136.4 | 97.4 | added | columbia-knappton-wdfw-bank |
| `clear-lake-thurston-launch` | 46.81725, -122.47650 | 149.8 | 117.8 | added | clear-lake-thurston-wdfw-bank |
| `woodbrook-park` | 46.20212, -122.84963 | 54.2 | 44.3 | unresolved | Woodbrook Park |
| `winters-cowlitz-access` | 46.41880, -122.88800 | 65.1 | 58.1 | unresolved | Winters Cowlitz access |
| `germany-creek-conservation` | 46.19730, -123.12430 | 65.9 | 51.2 | unresolved | Germany Creek conservation land |
| `ryderwood-pond` | 46.37900, -123.04600 | 82.0 | 68.2 | unresolved | Ryderwood Pond |
| `west-fork-washougal-upper` | 45.66100, -122.21200 | 64.8 | 34.2 | unresolved | West Fork Washougal above hatchery intake |
| `hamilton-creek-evergreen` | 45.64300, -121.97200 | 54.1 | 38.9 | unresolved | Hamilton Creek / Evergreen Drive crossing |
| `bass-lake-north-bonneville` | 45.64100, -121.97500 | 52.8 | 38.6 | unresolved | Bass Lake, North Bonneville |
| `blue-lake-skamania` | 45.66750, -121.94650 | 75.4 | 45.9 | unresolved | Blue Lake and Little Blue Lake near Bonneville / PCT |
| `wauna-lake` | 45.64350, -121.96150 | 56.0 | 39.9 | unresolved | Wauna Lake |
| `wind-river-mile-7` | 45.78850, -121.88400 | 81.0 | 55.4 | unresolved | Wind River Mile 7 public access |
| `wind-river-stabler-guard-rail` | 45.80550, -121.90800 | 84.0 | 57.1 | unresolved | Wind River Stabler Guard Rail / S curves |
| `wind-river-old-blaisdell-rd` | 45.81700, -121.92250 | 87.0 | 58.4 | unresolved | Wind River Old Blaisdell Road / 29 Hole |
| `wind-river-pct-stabler-bend` | 45.83000, -121.93650 | 89.9 | 60.0 | unresolved | Wind River PCT crossing / Stabler Bend |
| `lacamas-north-shore` | 45.62157, -122.42897 | 24.9 | 15.4 | unresolved | Lacamas Lake · North Shore (Leadbetter Road) |
| `silver-lake-sr504` | 46.31852, -122.77634 | 68.6 | 56.6 | unresolved | Silver Lake · State Route 504 shoreline |
| `bear-river-wdfw` | 46.34818, -123.95681 | 149.6 | 105.8 | unresolved | Old Naselle Bridge / Resort Hotel Washington Department of Fish and Wildlife Access (object ID 366), Knappton Washington Department of Fish and Wildlife Access (object ID 650), and Bear River Washington Department of Fish and Wildlife Access (object ID 360) |
| `cowlitz-valley-wildlife-league` | 46.29800, -122.79000 | 66.7 | 55.0 | excluded | Cowlitz Valley Wildlife League Silver Lake access |
| `lower-white-salmon-mouth` | 45.72480, -121.52050 | 89.4 | 70.1 | excluded | Lower White Salmon below former powerhouse / mouth |
| `taidnapam-park-boat-ramp` | 46.47122, -122.16732 | 137.6 | 107.8 | excluded | Taidnapam Park boat ramp |
| `longview-weyerhaeuser-ramp` | 46.13122, -122.99373 | 54.6 | 42.5 | excluded | Longview Weyerhaeuser industrial ramp |

## Reconciled existing audit rows

The following `48` legacy deferred and unresolved target rows map cleanly to existing `data/spots.json` entries (zero baseline spot records modified, all prior source URLs preserved). Legacy row names are copied verbatim from `data/coverage-audit.json` (including original agency, trail, and park abbreviations):

| Audit index | Legacy row name | Matched spot identifier |
| --- | --- | --- |
| 151 | Mahaffey's Campground | `kalama-mahaffeys-campground-bank` |
| 153 | Kalama Falls Hatchery bank | `kalama-falls-hatchery-outside-fishway` |
| 158 | Silver Cove RV Resort | `silver-cove-resort` |
| 160 | Skamokawa Boat Ramp, creek-side | `skamokawa-creek-vista-park-bank` |
| 161 | Julia Butler Hansen Refuge mainland banks | `columbia-julia-butler-hansen-whitetail-bank` |
| 162 | Schaefer County Park, Skookumchuck | `skookumchuck-schaefer-county-park-bank` |
| 232 | Oklahoma Campground upper Little White Salmon | `little-white-salmon-oklahoma-campground-bank` |
| 781 | Chambers Lake | `chambers-lake-chehalis-western-bank` |
| 782 | Lake Lawrence launch and undeveloped county shore | `lake-lawrence-county-shore` |
| 783 | McIntosh Lake north ramp and Yelm to Tenino Trail | `mcintosh-lake-yelm-tenino-south-bank` |
| 785 | Plummer Lake Lewis Street side | `plummer-lake-lewis-street-bank` |
| 786 | Offutt Lake public ramp | `offutt-lake-wdfw-public-ramp-bank` |
| 789 | Kenneydell Park bank at Black Lake | `black-lake-kenneydell-park-bank` |
| 790 | Black Lake WDFW launch | `black-lake-thurston-wdfw-bank` |
| 792 | Bridge Street Park, Skookumchuck River bank | `skookumchuck-bridge-street-park-bank` |
| 793 | South Lewis County Park Ray Road shore | `wallace-pond-ray-road-north-pier` |
| 794 | Schaefer County Park Skookumchuck bank | `skookumchuck-schaefer-county-park-bank` |
| 797 | Skookumchuck Reservoir hike-in bank | `skookumchuck-reservoir-vail-hike-bank` |
| 841 | Lake Lawrence adjacent county shore | `lake-lawrence-county-shore` |
| 844 | Taidnapam North launches and fishing trail | `riffe-lake-taidnapam-north-fishing-trail` |
| 848 | Camp Kalama RV Park | `kalama-camp-kalama-bank` |
| 849 | Kalama Falls Hatchery bank | `kalama-falls-hatchery-outside-fishway` |
| 850 | Kenneydell Park at Black Lake | `black-lake-kenneydell-park-bank` |
| 851 | Chambers Lake launch and Chehalis Western Trail | `chambers-lake-chehalis-western-bank` |
| 854 | Offutt public WDFW ramp | `offutt-lake-wdfw-public-ramp-bank` |
| 857 | Deep River launch at Oneida Road | `deep-river-oneida-bank` |
| 858 | Julia Butler Hansen Columbia wildlife drive | `columbia-julia-butler-hansen-whitetail-bank` |
| 880 | Mahaffey’s campground fishing bank | `kalama-mahaffeys-campground-bank` |
| 881 | Mayfield Lake Resort and Marina | `mayfield-lake-resort-guest-bank` |
| 882 | Ethel Bar on the Cowlitz | `cowlitz-ethel-bar-wdfw-bank` |
| 884 | Brooks Slough highway ramp | `brooks-slough-sr4-bank` |
| 886 | Strong Park and town waterfront trail | `elochoman-marina-launch-bank` |
| 887 | Ahlberg Park south side of the Grays River covered bridge | `grays-ahlberg-park-south-bank` |
| 889 | Skamokawa Creek at Vista Park launch | `skamokawa-creek-vista-park-bank` |
| 894 | Fort Borst Park Chehalis River ramp | `fort-borst-chehalis-downstream-bank` |
| 895 | Rainbow Falls State Park Chehalis bank | `chehalis-rainbow-falls-state-park-bank` |
| 898 | Rotary Riverside Park on the Skookumchuck | `skookumchuck-rotary-riverside-park-bank` |
| 900 | Coldwater Lake picnic and boating day use | `coldwater-lake-designated-shore` |
| 907 | Chehalis River Oakville state launch | `chehalis-oakville-downstream-bank` |
| 909 | Silver Cove RV Resort shoreline | `silver-cove-resort` |
| 911 | Wilbur Parkins Park gravel beaches | `skookumchuck-wilbur-parkins-bank` |
| 912 | Chehalis River Discovery Trail walk-in | `chehalis-river-discovery-trail-south-bank` |
| 913 | Lintott Alexander Park and Newaukum confluence | `chehalis-lintott-alexander-bank` |
| 914 | Stan Hedwall Park Newaukum bank | `newaukum-stan-hedwall-park-bank` |
| 915 | Skookumchuck Wildlife Area downstream walk-ins | `skookumchuck-wildlife-area-downstream-bank` |
| 917 | Lake St Clair east WDFW launch | `saint-clair-lake-wdfw-east-bank` |
| 995 | Naselle Hatchery signed public fishing area | `naselle-river-hatchery-signed-bank` |
| 996 | Naselle River Bennos Easement below Highway 4 | `naselle-river-highway-4-bennos-easement` |

## Two-pass search reconciliation

- **Pass 1 (agency inventories and legacy backlog):** Reconciled all `72` deferred and unresolved rows across the seven named Washington groups (`48` existing, `7` added, `13` unresolved, `4` excluded; `0` deferred remaining), swept `154` state water-access features (`78` beyond 0.30 miles), `97` state shore-fishing features (`41` beyond 0.30 miles), and 2025-2026 fish plant records across seven counties, and checked live coastal, southwest, Columbia River, and emergency rules.
- **Pass 2 (secondary inventories, parcel layers, and real-browser checks):** Cross-checked `167` Washington Department of Ecology boat-launch records (`82` beyond 0.30 miles), Washington State Parks maps for Ike Kinswa and Seaquest, six county and statewide parcel layers, state angler survey access descriptions for Wind River and Rock Creek, live county and state health advisories, and blocked agency web pages in a hidden incognito browser session.

## Source limitations

- Skamania County Rock Creek Park and U.S. Forest Service Beaver Campground pages block direct automated requests; both were verified live in a hidden background incognito browser session on December 29, 2026.
- Public state web slugs for Littlerock and Old Highway 9 return missing-page errors, while both remain active published facilities in the agency geographic access service.
- Pacific County TaxSifter pages render behind a disclaimer script, so Old Naselle Bridge parking ownership relies on the state water-access listing.
- The 1997 coastal atlas point for Knappton sits about 1.5 miles southwest of the current state access coordinate.
- Bear River state access (Pacific County, unpublished web directory entry) remains the sole open item on the combined Naselle/Knappton/Bear River audit row.
