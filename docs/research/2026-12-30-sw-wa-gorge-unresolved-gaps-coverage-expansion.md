---
title: Southwest Washington and Washington Columbia Gorge unresolved audit revisit and shore-access gaps
type: research
created: 2026-12-30
updated: 2026-12-30
sources:
  - data/coverage-expansion-2026-12-30-sw-wa-gorge-unresolved-gaps.json
---

# Southwest Washington and Washington Columbia Gorge unresolved audit revisit and shore-access gaps, December 30, 2026

This report records the revisit and reconciliation of all 20 remaining Washington unresolved rows in `data/coverage-audit.json` across six Southwest Washington and Washington Columbia Gorge region groups, the re-screening of two legacy two-hour outside-range Gifford Pinchot rows (`228` and `230`), and a port, municipal, county, state, and federal shore-access gap sweep inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `a770dbf` (`747` locations: `265` Washington and `482` Oregon), this pass adds `9` inactive Washington listings with unresolved access audits, promotes `1` row to excluded (`149`), refreshes `17` unresolved rows in place with current parcel and regulatory evidence, and appends `11` newly screened rows (`5` added, `2` excluded, `2` paired existing, and `2` unresolved). The catalog grows to `756` locations (`274` Washington and `482` Oregon), `data/coverage-audit.json` grows from `1,824` to `1,835` rows, unresolved entries drop from `84` to `83`, and deferred entries stay at `0`. All `747` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, snowpack, stocking, and advisories](#regulations-snowpack-stocking-and-advisories)
- [Port and municipal sweep summary](#port-and-municipal-sweep-summary)
- [Boat-launch checklist](#boat-launch-checklist)
- [Revisited unresolved and reopened audit rows](#revisited-unresolved-and-reopened-audit-rows)
- [Off-map unresolved and excluded leads](#off-map-unresolved-and-excluded-leads)
- [Limitations](#limitations)
- [Sources](#sources)

## Summary of additions

All nine additions enter `data/spots.json` as inactive (`availability.active: false`) with `accessAudit.status: "unresolved"`, `driveMinutes: null`, `scores.seasonalProspects: null`, empty personal `history`, and complete ADR 0028 `availability.internalNote` guidance.

| Spot ID | County | OSRM from Vancouver | Waterbody | Status and primary reason |
| --- | --- | --- | --- | --- |
| `columbia-st-cloud-day-use-bank` | Skamania | 42.8 min (31.0 mi) | Columbia River | Paved lot verified; direct USFS page blocked, long walk to undeveloped cove needs field check |
| `white-salmon-husum-boating-bank` | Klickitat | 99.0 min (76.4 mi) | White Salmon River | Gravel pullout verified; closed through May 28, 2027, bank footing above Husum Falls needs check |
| `white-salmon-bz-launch-bank` | Klickitat | 105.2 min (80.3 mi) | White Salmon River | Paved loop verified; closed through May 28, 2027, canyon shore footing clear of rails needs check |
| `forlorn-lakes-campground-bank` | Skamania | 138.5 min (77.0 mi) | Forlorn Lakes | Winter closure and deep estimated snowpack (ADR 0027); 8,002 fry stocked June 24, 2026 |
| `big-mosquito-lake-boating-bank` | Skamania | 148.7 min (84.8 mi) | Big Mosquito Lake | Winter closure and deep estimated snowpack (ADR 0027); 4,870 fry stocked July 22, 2026 |
| `trout-lake-creek-campground-bank` | Skamania | 142.8 min (99.2 mi) | Trout Lake Creek | Closed through May 28, 2027; August 31, 2020 conifer canopy hides parking and bank pins |
| `cowlitz-winters-wdfw-bank` | Lewis | 68.5 min (58.5 mi) | Cowlitz River | WDFW ObjectID 636 on state parcel `012479002000`; parking and wooded bank entry need check |
| `klickitat-lyle-trailhead-bank` | Klickitat | 103.2 min (79.7 mi) | Klickitat River | Paved State Parks lot verified; steep descent footing and public-vs-tribal lines need check |
| `cowlitz-catlin-rotary-park-bank` | Cowlitz | 47.1 min (39.5 mi) | Cowlitz River | County parcels `21005` and `21008`; angler parking rules and riprap footing need check |

## Aerial inspection and pin verification

Thirty-nine centered `960x720` Esri World Imagery exports (wide context, close-up, and coordinate-overlay pin checks) were inspected visually. Every verified parking pin sits on a cleared public lot or pullout inside the returned image extent. No waterbody center is used as a standing position.

- **St. Cloud Day Use Area** (July 18, 2025): Paved parking lot verified at `45.60043, -122.11172` south of State Route 14 and the rail crossing; orchard trails reach the undeveloped cove at `45.59904, -122.11082`.
- **Husum Boating Site** (May 5, 2025): Roadside gravel pullout verified at `45.79994, -121.48609` immediately east of State Route 141 above Husum Falls.
- **BZ Launch Site** (July 25, 2025): Paved teardrop parking loop verified at `45.85191, -121.51011` east of State Route 141; conifer canopy shades the gorge floor.
- **Forlorn Lakes Campground** (July 25, 2025): Gravel campground clearing verified at `45.96050, -121.75488` south of Forest Service Road 6040 beside the northeast bay (`45.95998, -121.75506`).
- **Big Mosquito Lake Boating Site** (October 2, 2024): Dirt spur verified at `46.12670, -121.75332` turning west off Forest Service Road 8851 to the narrow east inlet tip.
- **Trout Lake Creek Campground** (August 31, 2020): Solid conifer canopy covers `46.05614, -121.61272`, leaving both parking and fishing pins null.
- **Winters WDFW Access** (April 18, 2025): Plotting ObjectID 636 (`46.41390, -122.88918`) alongside `cowlitz-i5-mandy-bank` (`46.413632, -122.891088`) confirms wooded state land roughly 145 meters east across the Interstate 5 bridge corridor with no striped public lot.
- **Lyle Trailhead** (June 12, 2025): Paved Washington State Parks trailhead lot verified at `45.69688, -121.29010` east of the State Route 14 bridge; sloped embankment sits at `45.69685, -121.29075`.
- **Catlin Rotary Park** (June 10, 2025): Mowed levee lawn at `46.14449, -122.91571` sits atop steep riprap south of Allen Street Bridge alongside county-office-adjacent parking aisles.
- **Off-map checks**: Woodbrook Park (`46.20217, -122.85133`, June 10, 2025) sits on a landlocked wooded residential hillside with no waterbody; Buffington Park (`46.15100, -123.37650`, March 14, 2024) shows narrow riprap and residential frontage beside the ferry slip; Bass Lake (`45.65122, -121.94930`, April 23, 2025) shows woody undeveloped margins north of State Route 14; Ryderwood (`46.37450, -123.07450`, August 4, 2024) shows commercial timberland around an unnamed `0.00032 sq km` pond.

## Regulations, snowpack, stocking, and advisories

- **Washington Administrative Code rules**: Verified live `WAC 220-310-080`, `220-312-010`, `220-312-020`, `220-312-030`, and `220-312-060`. The North Fork Lewis River from Muddy River to the lower falls (`220-312-030(45)(j)`) is selective gear, release all fish, excluding Lower Falls Campground and Day Use on row `1829`. The East Fork Lewis River from 400 feet below Horseshoe Falls upstream (`220-312-030(46)(c)`) is closed waters, matching existing excluded row `1203`. White Salmon River above the former powerhouse bridge (`220-312-030(87)(b)`) and unlisted Trout Lake Creek (`220-310-080(2)`) close annually November 1 through the Friday before Memorial Day (`2026-11-01` through `2027-05-28`; both `scheduledClosures` and `recurringClosures` attached with ADR 0028 `internalNote`). Klickitat River from the mouth to Fisher Hill Bridge (`220-312-030(41)(a)`) closes annually February 1 through March 31 and on Sundays, Tuesdays, Thursdays, and Fridays (`daysOfWeek: [0, 2, 4, 5]`) from April 1 through the Friday before Memorial Day (both `scheduledClosures` and `recurringClosures` attached with ADR 0028 `internalNote`), and Fisher Hill Bridge to 400 feet above #5 fishway (`220-312-030(41)(b)`) is closed.
- **WDFW emergency rules (verified in headless Playwright)**: November 13, 2026 closes steelhead January 1 through March 31, 2027, from The Dalles Dam to Highway 730; December 18, 2026 rules close white sturgeon retention January 1, 2027, until further notice in Bonneville Pool and The Dalles Pool (plus adjacent Washington tributaries); November 25, 2026 reopens portions of the Chehalis, Humptulips, Satsop, Skookumchuck, and Wynoochee rivers effective November 29, 2026, until further notice.
- **ADR 0027 snowpack distinction**: Natural Resources Conservation Service (NRCS) Snow Telemetry (SNOTEL) station `804:WA:SNTL` (Surprise Lakes, 4,280 feet) measured `80` inches snow depth on December 26, `78` on December 27, and `73` on December 28 (`18.0` inches snow water equivalent (SWE) December 29). Station `591:WA:SNTL` (Lone Pine, 3,940 feet) measured `65` inches on December 26 and `62` inches on December 29 (`15.2` inches SWE). Neither Forlorn Lakes (~3,720 feet) nor Big Mosquito Lake (~3,896 feet) has an on-site snow gauge; deep snowpack blocking Forest Service Roads 6040 and 8851 is estimated from those nearby higher-elevation measurements. Control station `1043:WA:SNTL` (Sentinel Butte, 4,680 feet, northeast Washington) was queried only as a sanity check and unused for Skamania snow estimates.
- **WDFW Fish Plants (2020 through 2026)**: Forlorn Lakes returned `68` records, including `10` confirmed June 24, 2026 Goldendale Hatchery fry deliveries totaling `8,002` fry across Forlorn Lakes 1, 2, 3, and 5 (`L1283`, `L1284`, `L1285`, and `L1287`). Big Mosquito Lake (`L3333`) returned `16` records, including `2` confirmed July 22, 2026, fry deliveries totaling `4,870` fry (`1,294` tiger trout at `57.96` fish/lb and `3,576` eastern brook trout at `69.19` fish/lb). Ryderwood, Bass Lake, Wauna Lake, Little Blue Lake, and Coldwater Lake returned `0` records. Blue Lake Skamania queries returned `12` records across `L441`, `L442` (`blue-skamania3`, a separate high lake at `46.240613, -121.861766`), `L44812`, and `L50108`.
- **Health advisories**: Washington State Department of Health advisories loaded in headless Playwright without freshwater Columbia, Lewis, Cowlitz, or Satsop links beyond the existing regional sturgeon/lamprey and statewide mercury guidance. Sibling water-quality statuses were preserved verbatim on all matching reaches.

## Port and municipal sweep summary

- **Port of Camas-Washougal**: Live `parks-trails` page confirms Washougal Waterfront Park, Parker's Landing Historical Park, Marina Park, Captain William Clark Park, and the Lewis and Clark Heritage Trail; fishing shorelines are already mapped.
- **Port of Ridgefield**: Live `boat-and-kayak-launch-1` and `ridgefield-waterfront` pages confirm the existing Lake River launch (`lake-river-mill-street-bank`, row `874`) and ongoing waterfront design presentations through December 16, 2026.
- **Port of Woodland**: Live Austin Point and Martin Bar pages confirm existing mapped Columbia River accesses.
- **Port of Kalama**: July 2025 Parks and Recreation Rules (page 4) still require a Right of Entry Permit for North Port recreational areas (row `788`); Marine Park and Haydu Park stay mapped and distinct.
- **Port of Longview**: Live Willow Grove Park page (`/339/Willow-Grove-Park`) confirms existing `willow-grove-columbia-beach`.
- **Port of Skamania County**: Ordinance 2019-1 and live park pages confirm Bob's Beach, Leaven's Point, Pebble Beach, East Point, and Stevenson Boat Launch are already mapped. Teo Park and Stevenson Landing cruise pier pair with `stevenson-bobs-beach-bank` (row `1831`). Wauna Lake parcel `02072000020500` stays unresolved on row `215`.
- **Port of Klickitat**: Live `boat-launch-parks`, `designated-pathways`, `marina-park`, and `sailboard-park` pages confirm existing `bingen-marina-park-bank` and `bingen-sailboard-park-bank`.
- **Port of Vancouver USA**: Terminal 1 page describes urban redevelopment, planned public market, and new dock; dock-fishing rules and public shore access stay unresolved on row `1832`.
- **Wahkiakum Port Districts #1 and #2**: County Line Park (`cathlametmarina.org`) and Vista Park (`wahport2.org`) are already mapped. Nearby Buffington Park adjoins the ferry landing and stays unresolved on row `1833`.

## Boat-launch checklist

See `boatLaunchChecklist` in `data/coverage-expansion-2026-12-30-sw-wa-gorge-unresolved-gaps.json` for all eight boat-launch evaluations (St. Cloud, Husum, BZ Launch, Big Mosquito Lake, Lyle Trailhead, Lyle Sandbar, Winters, and Stevenson Boat Launch).

## Revisited unresolved and reopened audit rows

All 20 remaining Washington unresolved rows across the six targeted region groups plus legacy two-hour outside-range rows `228` and `230` were rechecked with `checkedAt: "2026-12-30"`, preserving every prior `sourceUrls` entry verbatim:

- **Promoted to `added` (`4`)**: `150` (`cowlitz-winters-wdfw-bank`), `209` (`klickitat-lyle-trailhead-bank`), `228` (`trout-lake-creek-campground-bank`), and `230` (`forlorn-lakes-campground-bank`).
- **Promoted to `excluded` (`1`)**: `149` (Woodbrook Park, landlocked neighborhood playground with no waterbody).
- **Refreshed `unresolved` (`17`)**: `60`, `61`, `62`, `156`, `157`, `206`, `212`, `213`, `214`, `215`, `220`, `221`, `222`, `223`, `788`, `1545`, and `1546`. All individual private landowner surnames are omitted from committed records.

## Off-map unresolved and excluded leads

- **Lower Falls Campground and Day Use (`1829`, excluded)**: `WAC 220-312-030(45)(j)` requires releasing all fish from Muddy River to the lower falls.
- **Steigerwald Lake National Wildlife Refuge (`1830`, excluded)**: Live U.S. Fish and Wildlife Service refuge page omits fishing from allowed activities and the fishing subpage returned HTTP 404.
- **Port of Vancouver Terminal 1 (`1832`, unresolved)**: Active commercial and civic redevelopment leaves public dock-fishing permission unconfirmed.
- **Buffington Park (`1833`, unresolved)**: Small heritage strip beside the Puget Island ferry slip without confirmed public bank-fishing designation.
- **Teo Park and Stevenson Landing (`1831`, existing)** and **Castle Rock Sports Complex North Platform (`1834`, existing)**: Contiguous with `stevenson-bobs-beach-bank` (`0.03` mi) and `cowlitz-al-helenberg-bank` (`0.09` mi).

## Limitations

- Direct HTTP and headless Playwright checks of `https://www.fs.usda.gov/` URLs returned an Azure Front Door block (`"The request is blocked."`) on December 30, 2026; blocks were not bypassed, and official Forest Service details came from ArcGIS `EDW_RecreationOpportunities_01` and `Recreation.gov`.
- Grays Harbor County TaxSifter halted at its TerraScan disclaimer gate for parcels `180736440020`, `170701110030`, and `170701110010`, leaving owner confirmation pending on Pit Site (`1545`) and Willis Easement (`1546`).
- Older non-targeted `WebReady=0` summary rows (`1020`, `1021`, `1023`, `1055`, `1060`, `1217`, `1218`, and `1219`) and unrelated regional rows (`1001`, `1583`, `1584`, `1585`, `1611`, `1803`, and `1804`) sit outside the 20 targeted Washington unresolved rows reconciled in this pass.

## Sources

- [Lower Columbia Estuary Partnership, St Cloud Day Use Site](https://www.estuarypartnership.org/locations/launch-point/st-cloud-day-use-site)
- [U.S. Forest Service Recreation Opportunities GIS (`EDW_RecreationOpportunities_01`)](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecreationOpportunities_01/MapServer/0)
- [Recreation.gov, Trout Lake Creek Campground (`10352186`)](https://www.recreation.gov/camping/campgrounds/10352186)
- [WDFW LocatorsWM Layer 10](https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/10)
- [WDFW Fish Plants API (Forlorn Lakes)](https://data.wa.gov/resource/6fex-3r7d.json?%24where=release_start_date+%3E%3D+%272020-01-01T00%3A00%3A00%27+AND+upper(release_location)+like+%27%25FORLORN%25%27&%24order=release_start_date+DESC&%24limit=200)
- [WDFW Fish Plants API (Big Mosquito Lake)](https://data.wa.gov/resource/6fex-3r7d.json?%24where=release_start_date+%3E%3D+%272020-01-01T00%3A00%3A00%27+AND+upper(release_location)+like+%27%25MOSQUITO%25%27&%24order=release_start_date+DESC&%24limit=200)
- [USDA Natural Resources Conservation Service Snow Telemetry (SNOTEL) Air and Water Database REST API (`804:WA:SNTL`, `591:WA:SNTL`, `1043:WA:SNTL`)](https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data?stationTriplets=804:WA:SNTL,591:WA:SNTL,1043:WA:SNTL&elements=SNWD,WTEQ&beginDate=2026-12-25&endDate=2026-12-30)
- [Skamania County `skaParcels` Layer 2](https://services6.arcgis.com/g8SXAozbYSngoxcz/arcgis/rest/services/skaParcels/FeatureServer/2)
- [Washington Statewide Parcels (`Current_Parcels`)](https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0)
- [Lewis County `BaseLayers` Layer 0](https://arcgis.lewiscountywa.gov/arcgispublic/rest/services/Public/BaseLayers/MapServer/0)
- [Cowlitz County Property App (`21005`)](https://cowlitzinfo.net/CowlitzPropertyApp/CowlitzPropertyApp/Zoner/property_detail?prop_id=3035194)
- [Cowlitz County Property App (`21008`)](https://cowlitzinfo.net/CowlitzPropertyApp/CowlitzPropertyApp/Zoner/property_detail?prop_id=3035197)
- [Washington Administrative Code `220-310-080`](https://app.leg.wa.gov/wac/default.aspx?cite=220-310-080)
- [Washington Administrative Code `220-312-010`](https://app.leg.wa.gov/wac/default.aspx?cite=220-312-010)
- [Washington Administrative Code `220-312-030`](https://app.leg.wa.gov/wac/default.aspx?cite=220-312-030)
- [Washington Administrative Code `220-312-060`](https://app.leg.wa.gov/wac/default.aspx?cite=220-312-060)
- [WDFW Emergency Rule, Bonneville Pool Sturgeon](https://wdfw.wa.gov/fishing/regulations/emergency-rules/sturgeon-retention-closes-bonneville-pool-2026-12)
- [WDFW Emergency Rule, The Dalles Pool Sturgeon](https://wdfw.wa.gov/fishing/regulations/emergency-rules/sturgeon-retention-closes-dalles-pool-2026-12)
- [WDFW Emergency Rule, Lower Columbia Steelhead](https://wdfw.wa.gov/fishing/regulations/emergency-rules/lower-columbia-river-steelhead-fishery-update-2026-11)
- [WDFW Fisher Hill Wildlife Area Unit](https://wdfw.wa.gov/places-to-go/wildlife-areas/fisher-hill-wildlife-area-unit)
- [WDFW Blue Lake (`blue-skamania3`, `L442`)](https://wdfw.wa.gov/fishing/locations/high-lakes/blue-skamania3)
- [Washington State Parks, Klickitat State Park Trail](https://parks.wa.gov/find-parks/state-parks/klickitat-state-park-trail)
- [Washington State Department of Health, Fish Consumption Advisories](https://doh.wa.gov/community-and-environment/food/fish/advisories)
- [Washington State Department of Health, Sturgeon and Lamprey Advisory](https://doh.wa.gov/sites/default/files/2023-03/23-038-Sturgeon-LampreyNewsRelease.pdf#page=1)
- [Discover Lewis County, Cowlitz River](https://discoverlewiscounty.com/outdoors/cowlitz-river/)
- [Port of Camas-Washougal, Parks and Trails](https://portcw.com/parks-trails/)
- [Port of Ridgefield, Boat and Kayak Launch](https://portridgefield.org/boat-and-kayak-launch-1)
- [Port of Ridgefield, Waterfront](https://portridgefield.org/ridgefield-waterfront/)
- [Port of Woodland, Austin Point](https://portofwoodland.com/austin-point/)
- [Port of Woodland, Martin Bar](https://portofwoodland.com/martin-bar-public-access-on-wdfw-land/)
- [Port of Longview, Willow Grove Park](https://www.portoflongview.com/339/Willow-Grove-Park)
- [Port of Skamania County, Rules and Regulations](https://www.portofskamania.org/rules-and-regulations)
- [Port of Klickitat, Boat Launch and Parks](https://www.portofklickitat.com/boat-launch-parks)
- [Port of Vancouver USA, Terminal 1](https://www.portvanusa.com/terminal-1/)
- [Wahkiakum Port District No. 1, County Line Park](https://www.cathlametmarina.org/county-line-park)
- [Wahkiakum Port District No. 2, Vista Park](https://wahport2.org/)
- [U.S. Fish and Wildlife Service, Steigerwald Lake National Wildlife Refuge](https://www.fws.gov/locations/steigerwald-lake-national-wildlife-refuge)
- [Washington Trails Association, BZ Trail](https://www.wta.org/go-hiking/hikes/bz-trail)
- [American Whitewater, White Salmon 4 (BZ Corner to Northwestern Park)](https://www.americanwhitewater.org/content/River/view/river-detail/3064/main)
