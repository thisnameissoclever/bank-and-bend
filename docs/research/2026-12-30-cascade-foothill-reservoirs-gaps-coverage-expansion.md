---
title: Cascade foothill, hydro-utility reservoir, and national-forest shore-access gaps
type: research
created: 2026-12-30
updated: 2026-12-30
sources:
  - data/coverage-expansion-2026-12-30-cascade-foothill-reservoirs-gaps.json
verified_at: 74f6fa6
---

# Cascade foothill, hydro-utility reservoir, and national-forest shore-access gaps, December 30, 2026

This report documents the Cascade foothill, hydro-utility reservoir, and national-forest shore-access sweep inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from pull request #117 (`74f6fa6`, `768` locations: `274` Washington and `494` Oregon), this pass adds `6` inactive unresolved listings (`4` Oregon and `2` Washington), updates `21` baseline rows in `data/coverage-audit.json` (`16` legacy outside-range rows and `5` parcel-rechecked unresolved rows), and appends `10` newly screened gap rows (`3` added, `5` excluded, and `2` outside-range). The catalog grows to `774` locations (`276` Washington and `498` Oregon), `data/coverage-audit.json` grows from `1,867` to `1,877` rows, existing matches rise from `294` to `302`, exclusions rise from `487` to `492`, outside-range entries drop from `289` to `278`, duplicate entries rise from `49` to `50`, unresolved entries move from `80` to `81` (all dated `2026-12-30`), and deferred entries stay at `0`. All `768` baseline spot records stay byte-for-byte unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Utility and national-forest inventory audit](#utility-and-national-forest-inventory-audit)
- [Reconciled legacy outside-range and parcel-rechecked unresolved rows](#reconciled-legacy-outside-range-and-parcel-rechecked-unresolved-rows)
- [Newly screened exclusions and outside-range entries](#newly-screened-exclusions-and-outside-range-entries)
- [Winter availability, snowpack telemetry, and visual verification](#winter-availability-snowpack-telemetry-and-visual-verification)
- [Limitations](#limitations)
- [Sources](#sources)

## Summary of additions

All `6` added listings stay inactive with unresolved access audits, carry complete Architecture Decision Record (ADR) 0028 `availability.internalNote` guidance, store `driveMinutes: null`, `scores.seasonalProspects: null`, and empty personal `history`, and keep fish consumption and cyanobacteria advisory sources separate (Oregon Health Authority in Oregon; Washington State Department of Health and Washington State Toxic Algae in Washington).

| Spot ID | State and county | OSRM from Vancouver | Waterbody | Status and primary reason |
| --- | --- | --- | --- | --- |
| `lost-lake-hood-river-north-day-use-bank` | OR, Hood River | 135.1 min (90.7 mi) | Lost Lake | Inactive unresolved; winter closure and snowpack; North Day Use lot verified; pier and footing need spring check |
| `timothy-lake-meditation-point-bank` | OR, Clackamas | 136.1 min (83.7 mi) | Timothy Lake | Inactive unresolved; winter closure; West Shore Day Use lot verified; peninsula footing needs spring check |
| `black-lake-mt-hood-campground-bank` | OR, Hood River | 132.7 min (85.5 mi) | Black Lake | Inactive unresolved; winter closure and snowpack; gravel turnaround verified; east-shore footing shaded |
| `rainy-lake-mt-hood-campground-bank` | OR, Hood River | 132.7 min (85.5 mi) | Rainy Lake | Inactive unresolved; winter closure and snowpack; canopy hides spur parking and east-shore footing |
| `thomas-lake-indian-heaven-bank` | WA, Skamania | 135.4 min (76.5 mi) | Thomas Lake | Inactive unresolved; likely deep winter snow; Trailhead 111 lot verified; 6 confirmed fry plants |
| `placid-lake-indian-heaven-bank` | WA, Skamania | 130.1 min (76.5 mi) | Placid Lake | Inactive unresolved; likely deep winter snow; Trailhead 29 lot verified; 6 annual cutthroat plants |

## Utility and national-forest inventory audit

- **PacifiCorp (Lewis River)**: All `14` named facilities in the 2026 Lewis River Recreation Brochure are already in `data/spots.json`. Live December 23, 2026 alerts note Speelyai Bay Park closed for seawall replacement through April 2027, Swift Dam public access closed for construction, and Yale Park boat launch projected to reopen December 26.
- **Portland General Electric (PGE)**: Checking the 2025 activities chart, 2026 Park Rates PDF, and Timothy Lake map confirmed every major Clackamas and Columbia hub is mapped and surfaced Meditation Point Campground (`1867`) on Timothy Lake as an unmapped hike-in, bike-in, and boat-in north-peninsula access sharing all `22` Timothy Lake stocking events. Lake Harriet (`562`) drives in `140.8 minutes` and matches active supported `lake-harriet-day-use-bank`. Deschutes River reservoirs Pelton Park and Lake Simtustus exceed `150 minutes`.
- **Tacoma Power (Cowlitz and Nisqually)**: Live river-flows and Mayfield Lake Park pages confirm existing coverage on Mayfield and Riffe Lakes. Mayfield Dam Overlook (`1870`) sits above waters closed under Washington Administrative Code (WAC) 220-312-030. Alder Lake Park main entrance and Cowlitz Falls Day Use exceed `150 minutes`.
- **Eugene Water and Electric Board (McKenzie River)**: All four reservoirs exceed `150 minutes` non-live OSRM driving time from Vancouver (`165.4 minutes` Walterville Pond, `204.8 minutes` Trail Bridge Reservoir, `211.9 minutes` Smith Reservoir, and `225.6 minutes` Leaburg Lake / Lloyd Knox Park).
- **Mount Hood and Gifford Pinchot National Forests**: Querying `825` U.S. Forest Service Enterprise Data Warehouse (EDW) recreation records, live Oregon Department of Fish and Wildlife (ODFW) 2026-2027 printable stocking schedules and Mid-Columbia high-lake stocking lists via headless Playwright, Oregon State Marine Board Boating Access Sites, and the live Washington Department of Fish and Wildlife 2021-2026 Fish Plants dataset confirmed `3` Oregon promotions from legacy `120-minute` outside-range rows (`723`, `724`, and `733`) and `2` unmapped stocked Indian Heaven Wilderness lakes (`1868` and `1869`).

## Reconciled legacy outside-range and parcel-rechecked unresolved rows

Sixteen legacy Cascade outside-range rows were updated with live `150-minute` OSRM checks and exact catalog statuses while preserving every prior `sourceUrls` prefix verbatim:

- **Promoted to catalog (`3`)**: `723` (`lost-lake-hood-river-north-day-use-bank`), `724` (`rainy-lake-mt-hood-campground-bank`), and `733` (`black-lake-mt-hood-campground-bank`).
- **Matched to existing listings (`8`)**: `163` (`coldwater-lake-designated-shore`, inactive supported), `225` (`goose-lake-skamania-day-use-bank`, inactive supported), `562` (`lake-harriet-day-use-bank`, active supported), `716` (`rock-creek-reservoir-wasco-bank`, inactive unresolved), `719` and `722` (`laurance-lake-kinnikinnick-bank`, inactive unresolved), `720` (`lost-lake-hood-river-usfs-shore`, inactive unresolved), and `725` (`wahtum-lake-usfs-campground-shore`, inactive unresolved).
- **Moved to duplicate (`1`)**: `165` (legacy blank-reason upper Cowlitz summary superseded by individual Riffe and upper Cowlitz rows).
- **Reconfirmed outside-range (`3`)**: `226` (Council Lake, `181.1 min`), `227` (Takhlakh Lake, `183.7 min`), and `231` (high-elevation Blue Lake, `159.8 min`).
- **Moved to unresolved inside 150 minutes (`1`)**: `718` (Lower Kingsley Access, `110.2 min`; zero ODFW stocking and heavy August 5, 2025 irrigation drawdown with no confirmed fish presence).

Five unresolved rows were rechecked with county and statewide parcel layers:

- **PortlandMaps Public Taxlots**: Snuffin Road (`550`, `64.4 min`) borders PGE parcels `34E14 00100`, `00160`, `00170`, and `00180` with only a narrow bridge apron visible on July 13, 2025 imagery; River Mill north bank (`776`) crosses PGE parcels `34E19 00100` and `34E20 01900`, `01990`, and `02000` between private residential frontage and state park land.
- **Washington Statewide Current Parcels**: Bremer Bridge (`1583`), Rainey Creek (`1584`), and State Route 131 Randle (`1585`) stay bordered by private parcels without public parking lots or legal bank easements.

## Newly screened exclusions and outside-range entries

- **Exclusions (`5`)**: Mayfield Dam Overlook (`1870`, closed tailrace under WAC 220-312-030), Nottingham Campground (`1871`, East Fork Hood River catch-and-release-only trout rules), Paradise Creek Campground (`1872`, upper Wind River and tributaries closed under WAC 220-312-030(88)(h) and (89)), Hemlock Picnic Area (`1873`, Trout Creek tributary closed under WAC 220-312-030(89)), and Lazy Bend and Lockaby Campgrounds (`1874`, closed indefinitely after the 2020 Riverside Fire).
- **Outside-range (`2`)**: Eugene Water and Electric Board Carmen-Smith Reservoirs (`1875`: Trail Bridge `204.8 min` and Smith `211.9 min`), and Steamboat Lake (`158.7 min`) and Chain of Lakes (`185.6 min`) in Gifford Pinchot National Forest (`1876`).

## Winter availability, snowpack telemetry, and visual verification

Live December 27-30, 2026 Natural Resources Conservation Service (NRCS) Snow Telemetry (SNOTEL) readings distinguish measured nearby station data from estimated trail and road conditions per ADR 0027:

- **Mount Hood stations**: North Fork (`666:OR:SNTL`, `3,070 ft`) measured `24 in` (`7.3 in` water equivalent), Red Hill (`712:OR:SNTL`, `4,410 ft`) measured `47 in` (`14.7 in` water equivalent), Clackamas Lake (`398:OR:SNTL`, `3,400 ft`) measured `24 in` (`6.4 in` water equivalent), and Greenpoint (`504:OR:SNTL`, `3,320 ft`) measured `13 in` on December 28 (`5.2 in` water equivalent December 29).
- **Gifford Pinchot stations**: Surprise Lakes (`804:WA:SNTL`, `4,280 ft`) measured `73 in` on December 28 (`18.0 in` water equivalent December 29), and Lone Pine (`591:WA:SNTL`, `3,940 ft`) measured `62 in` (`15.2 in` water equivalent December 29).
- **Visual inspection**: Centered `960x720` coordinate-gridded Esri World Imagery exports (including separate frames for Timothy Lake West Shore Day Use lot and Meditation Point peninsula) verified parking pins on Lost Lake North Day Use, Timothy Lake West Shore Day Use, Black Lake turnaround, Thomas Lake Trailhead, and Placid Lake Trailhead 29. Zero waterbody centers were substituted as standing positions.

## Limitations

- Direct `fs.usda.gov` HTML pages returned service-unavailable responses on December 30, 2026; U.S. Forest Service site descriptions, fees, and open status came from the live EDW ArcGIS layer.
- Latest Esri World Imagery over Black Lake and Rainy Lake dates to September 21, 2019; both spots keep shoreline footing unresolved pending summer field checks.
- No on-site snow gauges exist at Lost Lake, Meditation Point, Black Lake, Rainy Lake, Thomas Lake, or Placid Lake; snowpack deactivations under ADR 0027 estimate likely impassable road and trail conditions from nearby NRCS SNOTEL station measurements.

## Sources

- [PacifiCorp Washington Recreation](https://www.pacificorp.com/community/recreation/washington.html)
- [Portland General Electric Timothy Lake](https://portlandgeneral.com/about/parks-campgrounds/timothy-lake/)
- [Portland General Electric Timothy Lake Map PDF](https://assets.ctfassets.net/416ywc1laqmd/4CnWJIBq7L1r1AwmgMrpLz/95b66c23ceb3eedf489d20a9347130f5/11284_2024_Parks_Maps_Updates_PRB_Web_Timothy_Lake_R3.pdf)
- [Portland General Electric 2026 Park Rates PDF](https://assets.ctfassets.net/416ywc1laqmd/32D1DIg0CbyV9JbOH1bZ8a/13a57961644b2574a2ac1502d8fa330e/Park_Rates_2026_-_v1.pdf#page=2)
- [Tacoma Power River Flows and Lake Levels](https://www.mytpu.org/community-environment-parks/parks-recreation/river-flows-lake-levels/)
- [Tacoma Power Mayfield Lake Park](https://www.mytpu.org/community-environment-parks/parks-recreation/mayfield-lake-park/)
- [Lost Lake Resort Day Use](https://lostlakeresort.org/day-use/)
- [Lost Lake Resort Fishing](https://lostlakeresort.org/fishing/)
- [Lost Lake Resort Overall Map PDF](https://lostlakeresort.org/wp-content/uploads/2024/05/LOST-LAKE-MAPS-4-29-24-Updated.pdf)
- [Hood River County Kingsley Campground](https://www.hoodrivercounty.gov/kingsleycampground)
- [U.S. Forest Service Recreation Opportunities Map Layer](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecreationOpportunities_01/MapServer/0)
- [U.S. Forest Service Basic Ownership Map Layer](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_01/MapServer/0)
- [Oregon State Marine Board Opportunities and Access](https://www.oregon.gov/osmb/boater-info/Pages/Opportunities-and-Access.aspx)
- [Oregon Department of Fish and Wildlife Trout Stocking Schedule](https://myodfw.com/fishing/species/trout/stocking-schedule-print)
- [Oregon Department of Fish and Wildlife Mid-Columbia High Lakes Stocking](https://myodfw.com/articles/high-lakes-stocking-schedule-mid-columbia-district)
- [Oregon Department of Fish and Wildlife Mid-Columbia High Lakes Coordinates PDF](https://myodfw.com/sites/default/files/2023-07/2023%20High%20Lake%20Stocking%20Mid-Colimbia.pdf)
- [Oregon Department of Fish and Wildlife Central Zone Regulations](https://www.eregulations.com/oregon/fishing/central-zone)
- [Oregon Department of Fish and Wildlife Willamette Zone Regulations](https://www.eregulations.com/oregon/fishing/willamette-zone)
- [Oregon Department of Fish and Wildlife Regulation Updates](https://myodfw.com/articles/regulation-updates)
- [Oregon Health Authority Fish Consumption Advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx)
- [Oregon Health Authority Cyanobacteria Advisories Map Layer](https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/HABs_Advisories_%28Points%29/FeatureServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json)
- [Washington Department of Fish and Wildlife Thomas Lake](https://wdfw.wa.gov/fishing/locations/high-lakes/thomas)
- [Washington Department of Fish and Wildlife Placid Lake](https://wdfw.wa.gov/fishing/locations/high-lakes/placid)
- [Washington Department of Fish and Wildlife Fish Plants Dataset](https://data.wa.gov/resource/6fex-3r7d.json)
- [Washington Department of Fish and Wildlife Emergency Rules](https://wdfw.wa.gov/fishing/regulations/emergency-rules)
- [Washington Administrative Code 220-312-030](https://app.leg.wa.gov/wac/default.aspx?cite=220-312-030)
- [Washington Administrative Code 220-310-080](https://app.leg.wa.gov/wac/default.aspx?cite=220-310-080)
- [Washington Administrative Code 220-310-090](https://app.leg.wa.gov/wac/default.aspx?cite=220-310-090)
- [Washington State Department of Health Fish Advisories](https://doh.wa.gov/community-and-environment/food/fish/advisories)
- [Washington State Toxic Algae Monitoring Program](https://www.nwtoxicalgae.org/Default.aspx)
- [Washington Trails Association Thomas Lake Hike Guide](https://www.wta.org/go-hiking/hikes/thomas-lake)
- [PortlandMaps Public Taxlots Map Layer](https://www.portlandmaps.com/arcgis/rest/services/Public/Taxlots/MapServer/0)
- [Washington Statewide Current Parcels Map Layer](https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0)
- [U.S. Department of Agriculture Natural Resources Conservation Service Snow Telemetry Air and Water Database API](https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data)
