# Eugene, Springfield, and Harrisburg coverage expansion, December 23, 2026

## Contents

- [Scope and screening method](#scope-and-screening-method)
- [Harrisburg and Willamette corridor findings](#harrisburg-and-willamette-corridor-findings)
- [Eugene and Springfield findings](#eugene-and-springfield-findings)
- [High-water checks and 15-meter inland moves](#high-water-checks-and-15-meter-inland-moves)
- [Stocking and water-quality findings](#stocking-and-water-quality-findings)
- [Unresolved, excluded, and duplicate leads](#unresolved-excluded-and-duplicate-leads)
- [Source-access limitations](#source-access-limitations)
- [Catalog integrity](#catalog-integrity)

## Scope and screening method

This permanent southward expansion lowers the southern marker latitude bound in `tests/model.test.ts` from 44.0 to 43.8 degrees north while keeping the northern bound at 48 degrees north, the longitude bounds at 125 to 120 degrees west, and the 150-minute drive filter limit unchanged. The expanded study area combines the union of 15-mile radii around Eugene (`44.0521, -123.0868`) and Springfield (`44.0462, -122.9810`) with the Willamette River corridor north through Harrisburg to existing Peoria County Park (`44.15` to `44.46` north, `-123.35` to `-123.00` west), including Bond Butte Pond east of Interstate 5. Source retrieval, visual inspection, and live water-level runs took place on December 23, 2026 against baseline commit `882f697` (584 locations: 239 in Washington and 345 in Oregon).

The expansion added 44 distinct Oregon accesses (35 in Eugene and Springfield and 9 along the Harrisburg and Willamette corridor), raising the catalog from 584 to 628 locations (239 in Washington and 389 in Oregon). Of the 44 additions, 14 are active (2 of 9 in the Harrisburg corridor and 12 of 35 in Eugene and Springfield) and 30 are inactive. Access audits classify 35 of the new listings as `supported`, 8 as `unresolved`, and 1 (`fern-ridge-coyote-creek-access`) as `blocked`. During the same December 23 live high-water check, two unrelated Washington river spots (`grays-covered-bridge-north-bank` and `elochoman-beaver-creek-easement`) were paused for rising forecasts.

Candidate screening used non-live public Open Source Routing Machine (OSRM) road estimates from generic Vancouver city center (`45.6387, -122.6615`) with no fallback speed, matching `lib/travel.ts`; `driveMinutes` stays `null` on every spot record. Inventory and verification drew on Oregon Department of Fish and Wildlife (ODFW) regulations and stocking schedules, Oregon State Marine Board (OSMB) boating-access layers and open-status reports, Oregon Health Authority (OHA) fish-consumption and cyanobacteria advisories, Oregon Parks and Recreation Department (OPRD) park profiles and Geographic Information System (GIS) layers, U.S. Army Corps of Engineers (USACE) and U.S. Fish and Wildlife Service (USFWS) notices, Linn, Benton, and Lane County taxlot layers, U.S. Geological Survey (USGS) National Hydrography Dataset (NHD) and gauge data, National Water Prediction Service (NWPS) forecasts, and 900x900 centered aerial confirmation images. The machine-readable record sits in [the December 23 expansion ledger](../../data/coverage-expansion-2026-12-23.json) and [the running coverage audit](../../data/coverage-audit.json).

The Eugene and Springfield 15-mile ledger consolidated 96 named candidates into 37 confirmed fishing accesses and 59 search leads (37 unresolved, 20 excluded, and 2 duplicate). Two confirmed sites near the corridor seam (`harrisburg-eagle-park-bank` and `willamette-marshall-island-bank`) transferred to the 9-spot Harrisburg and Willamette corridor set so each access entered `data/spots.json` once, yielding 35 Eugene and Springfield additions and 9 Harrisburg corridor additions.

## Harrisburg and Willamette corridor findings

The corridor pass evaluated 20 named candidates between Eugene and Peoria Park and added 9 Oregon listings (2 active and 7 inactive; 6 supported and 3 unresolved). Existing `willamette-peoria-park-bank` (Peoria County Park) at the north edge of the corridor stayed unchanged as a baseline record.

ODFW Willamette Zone regulations split at the Highway 99E bridge in Harrisburg, creating two distinct rule sets across the eight mainstem Willamette River additions:

- **Downstream (north) of the Highway 99E bridge (`Hwy 20 bridge to Hwy 99 bridge`):** Governs `harrisburg-riverfront-park-bank`, `willamette-mccartney-park-bank`, `willamette-anderson-point-bank`, and `willamette-irish-bend-park-bank`. Bait is allowed, and the reach is open all year for trout (2 per day, 8-inch minimum), smallmouth bass (no limit), hatchery Chinook salmon (2 adult salmon per day above Willamette Falls), hatchery steelhead (3 adult steelhead per day), and white sturgeon (1 per day, 2 per year, 38 to 54 inches fork length), with coho open October 1 through December 31.
- **Upstream (south) of the Highway 99E bridge (`Hwy 99 bridge at Harrisburg to McKenzie River mouth and tributaries`):** Governs `harrisburg-eagle-park-bank`, `willamette-browns-landing-bank`, `willamette-marshall-island-bank`, `willamette-christensens-landing-bank`, and Eugene-pass addition `willamette-hileman-park-bank` (north of the McKenzie River mouth at `44.142578`). Artificial flies and lures only are permitted (no bait); because the exception names no trout retention bag limit, the general Willamette Zone stream rule makes trout catch-and-release only here, while hatchery salmon, hatchery steelhead, mainstem smallmouth bass (no limit), and white sturgeon stay harvestable, with coho open October 1 through December 31. Farther south, `or-whitely-landing-willamette-bank` (`44.117458`) sits upstream of the McKenzie River mouth (`44.123260, -123.107634`) inside `Mouth of McKenzie River to Coast Fork`, where bait is allowed alongside 2 wild trout per day (8-inch minimum), 5 hatchery trout per day, hatchery Chinook, hatchery steelhead, wild steelhead over 24 inches, and October 1 through December 31 coho.
- **December 2026 emergency updates:** ODFW extended Two-Rod Validation from August 1 through December 31, 2026 on Willamette waters upstream of Willamette Falls open to coho retention for all game and nongame fish except sturgeon. Zero emergency closures affect this reach.

Individual corridor dispositions:

- **Harrisburg Riverfront Park (`harrisburg-riverfront-park-bank`, active, supported):** Open City of Harrisburg park at 100 Smith Street with paved angled parking in Water Street right-of-way and mowed shoreline lawn on Linn County taxlot `15S04W16AA09100`, clear of the boat ramp. The confirmed shoreline pin clears expected high water by 3.53 feet (305.5 feet ground vs. 302.0 feet expected water against a 3-foot requirement, valid through December 30, 2026).
- **Bond Butte Pond (`bond-butte-pond-bank`, active, supported):** Open ODFW-managed 28-acre warmwater borrow-pit pond east of Interstate 5 with gravel parking and beaten south-bank footpath openings (`crappie` catalog species; site-specific ODFW exception allows 1 bass, 10 crappie, and 2 channel catfish per day with no minimum length on warmwater fish). USGS NHD geometry (feature code `FCODE 43615`, 0.115 square kilometers) confirms no surface connection to rivers or streams (nearest intermittent stream, Spoon Creek, sits 754 meters east), placing it under `notConnected` in `data/water-checks.json` (`nextReviewAt: 2027-01-20`).
- **Eagle Park (`harrisburg-eagle-park-bank`, inactive, supported):** Both the dog-park gravel parking pad and the open sand-and-gravel Willamette River backwater inlet clearing sit inside City of Harrisburg parcel `15S04W21 00300` (110.15 acres). The listing stays inactive (`nextReviewAt: 2027-05-24`) because the City of Harrisburg closes Eagle Park to motor vehicles during fall, winter, and spring (open to vehicles Memorial Day through Labor Day only, with year-round pedestrian and bicycle entry), winter legal parking near Sommerville Avenue is unconfirmed, and the shoreline pin also fell short of high water (-2.24 feet against the 3-foot requirement).
- **McCartney County Park (`willamette-mccartney-park-bank`, inactive, supported):** Gravel parking and open mowed north shoreline sit inside Linn County parcel `14S04W29 00301` (12.76 acres) and the county parks boundary, confirmed open by OSMB. Kept inactive for high water (`nextReviewAt: 2026-12-30`): the mapped shoreline cleared expected water by -1.03 feet, and the 15-meter inland check peaked at -0.90 feet.
- **Irish Bend Park (`willamette-irish-bend-park-bank`, inactive, supported):** Previously excluded on December 12, 2026 solely for lying outside the earlier 10-mile buffer; Benton County Parks confirms dawn-to-dusk walk-in gravel beach access inside parcel `144070000300` and designates the road-end clearing as vehicle parking. Kept inactive for high water (`nextReviewAt: 2026-12-30`): the mapped shoreline cleared expected water by -5.54 feet, and the 15-meter inland check peaked at -3.98 feet.
- **Anderson Point (`willamette-anderson-point-bank`, inactive, unresolved):** The unpaved access road inside Benton County parcel `145240000890` provides a verified parking pin, while the fishing pin is withheld (`nextReviewAt: 2027-03-23`) because dense riparian canopy covers the county shoreline northeast of the boat ramp and Benton County publishes no park page or trail map.
- **Marshall Island Access (`willamette-marshall-island-bank`, inactive, supported):** Paved lot and sunlit south bank opening sit inside OPRD's 37.6-acre Willamette River Greenway parcel (`parkId=216`). Kept inactive for high water (`nextReviewAt: 2026-12-30`): the mapped shoreline cleared expected water by 1.57 feet, and 24 inland probes up to 15.4 meters peaked at 2.77 feet, 0.23 feet short of the 3-foot requirement.
- **Browns Landing (`willamette-browns-landing-bank`, inactive, unresolved):** Lane County Regional Land Information Database (RLID) confirms OPRD owns only 0.36-acre parcel `1604100000201` (asphalt turnaround and tree-covered hand-carry launch), while the sunlit clearing immediately east lies on private parcel `1604100000400`. Parking is verified and the fishing pin is withheld (`nextReviewAt: 2027-03-23`).
- **Christensens Landing (`willamette-christensens-landing-bank`, inactive, unresolved):** Lane County RLID confirms OPRD's 3.05-acre parcel `1604110001001` covers the gravel turnaround and densely forested shoreline north of the ramp, while the open gravel bar south of the ramp sits on private parcel `1604110001000`. Parking is verified and the fishing pin is withheld (`nextReviewAt: 2027-03-23`).

## Eugene and Springfield findings

The Eugene and Springfield pass added 35 Oregon accesses: 12 active and 23 inactive (29 supported, 5 unresolved, and 1 blocked). All 35 additions carry imagery checks, with 29 having both parking and fishing pins confirmed, 1 (`or-pengra-access-middle-fork-bank`) having parking confirmed with fishing withheld, and 5 having both pins withheld with specific `pinGaps` explanations.

### Willamette River, Alton Baker Canoe Canal, and Springfield Mill Race (11 added: 5 active, 6 inactive)

- **Active (5):** `or-island-park-willamette-bank` (Springfield; passed high water by 3.40 feet after an earlier 15-meter inland bank move), `or-west-bank-park-willamette-bank` (Eugene; parking at the Maurie Jacobs Fir Lane lot and shoreline pin on city park taxlot `1704244200100`, passing by 7.60 feet), `or-skinner-butte-willamette-bank` (Eugene; passed by 5.29 feet), `or-willow-bend-willamette-bank` (Eugene; passed by 4.51 feet), and `or-springfield-mill-race-bank` (Springfield; trout, salmon, and crappie per the City of Springfield Mill Race page, passing by 3.78 feet after a 5.51-meter inland move onto the Millrace Park plaza).
- **Inactive for high water (4, all supported):** `or-alton-baker-canal-day-island-bank` (-6.78 feet), `or-alton-baker-willamette-bank` (-1.99 feet; best open inland dirt ramp 1.19 feet), `or-west-d-street-willamette-bank` (lidar water at mapped bank, `unknown`; best inland -4.41 feet), and `or-whitely-landing-willamette-bank` (-1.54 feet). All four carry `nextReviewAt: 2026-12-30`.
- **Inactive unresolved (2):** `or-beltline-landing-willamette-bank` (legal public parking and a clear public shoreline position need imagery confirmation; both pins withheld, `nextReviewAt: 2027-01-23`) and `willamette-hileman-park-bank` (deduplicated to `Eugene · Lane County`; locked gate blocks vehicle entry and legal walk-in parking outside the gate and shoreline pin are unconfirmed; both pins withheld, `nextReviewAt: 2027-01-23`).

### Eugene and Junction City ponds (2 added: 0 active, 2 inactive)

- **Inactive for high water (2, both supported):** `or-junction-city-pond-bank` (trout; connected water via an east ditch and Flat Creek Willamette overflow channel with `ownSurface`, short at -5.19 feet) and `or-delta-ponds-bank` (crappie only, grounded in USGS Nonindigenous Aquatic Species (NAS) specimen 296875 for established white crappie; connected water with `ownSurface`, short at -7.86 feet). Both carry `nextReviewAt: 2026-12-30`.

### McKenzie River (6 added: 2 active, 4 inactive)

- **Active (2):** `or-hayden-bridge-mckenzie-bank` (Springfield; passed high water by 11.41 feet) and `or-hendricks-bridge-mckenzie-bank` (Springfield; passed by 3.31 feet after a 13.46-meter inland move onto the park terrace north of the cobble bar).
- **Inactive (4):** `or-armitage-park-mckenzie-bank` (Eugene and Coburg; supported, short at -3.83 feet, `nextReviewAt: 2026-12-30`), `or-deerhorn-park-mckenzie-bank` (Deerhorn; supported, short at -3.32 feet, `nextReviewAt: 2026-12-30`), `or-rodakowski-landing-mckenzie-bank` (Springfield; supported, passed high water at 4.69 feet but held inactive pending reconciliation between Lane County's year-round open listing and Willamalane Park and Recreation District's Temporarily Closed notice, `nextReviewAt: 2027-01-13`), and `or-bellinger-landing-mckenzie-bank` (Springfield; unresolved, tree canopy hides the three-car gravel lot and McKenzie shoreline; both pins withheld, `nextReviewAt: 2027-01-23`).

### Middle Fork Willamette River (4 added: 2 active, 2 inactive)

- **Active (2):** `or-clearwater-park-middle-fork-bank` (Springfield; passed high water by 9.99 feet) and `or-jasper-state-middle-fork-bank` (Jasper; passed by 3.48 feet after an 8.96-meter inland move onto open mowed state-park grass beside the sandy shoreline).
- **Inactive unresolved (2):** `or-pengra-access-middle-fork-bank` (Lowell; gravel parking confirmed, fishing pin withheld because continuous willow and alder brush hides a bank opening clear of the launch lane, `nextReviewAt: 2027-01-23`) and `middle-fork-elijah-bristow-bank` (Pleasant Hill; dense tree canopy hides the hand-launch lot and south-shore opening; both pins withheld, `nextReviewAt: 2027-01-23`).

### Coast Fork Willamette River (3 added: 1 active, 2 inactive)

- **Active (1):** `or-howard-buford-coast-fork-bank` (Eugene; passed high water by 5.79 feet after a 14.78-meter inland move onto the sunlit dirt trailhead terrace above the gravel bar).
- **Inactive for high water (2, both supported):** `coast-fork-cloverdale-greenway-bank` (Creswell; -4.54 feet, best inland -1.92 feet) and `coast-fork-lynx-hollow-bank` (Creswell; -6.06 feet, best inland -2.36 feet). Both carry `nextReviewAt: 2026-12-30`.

### Fern Ridge Reservoir and Coyote Creek (4 added: 0 active, 4 inactive)

- **Inactive blocked (1):** `fern-ridge-coyote-creek-access` (Eugene; crappie; ODFW closes Coyote Creek Access, including walk-in entry, through April 1, 2027 for construction; both pins withheld, `nextReviewAt: 2027-04-02`).
- **Inactive for winter low pool (3, all supported):** `fern-ridge-perkins-peninsula-pier` (Eugene; -5.28 feet vs. USACE maximum pool), `fern-ridge-orchard-point-bank` (Eugene; -1.52 feet vs. maximum pool, marina closed), and `fern-ridge-zumwalt-park-bank` (Veneta; 1.80 feet vs. 2-foot requirement at maximum pool). Live December 22 OSMB reporting puts Fern Ridge Reservoir near 2 percent capacity with water below ramps and the pier (`nextReviewAt: 2027-03-15`).

### Dexter, Fall Creek, and Lookout Point reservoirs (5 added: 2 active, 3 inactive)

- **Active (2, both supported):** `dexter-reservoir-state-park-bank` (Dexter; trout and smallmouth bass; OPRD `parkId=179` Open year-round, passed by 2.66 feet vs. 2-foot requirement after a 14.46-meter inland move) and `dexter-reservoir-lowell-park-bank` (Lowell; trout and smallmouth bass; OPRD `parkId=177` Open and OSMB confirms ramps and facilities open 7 a.m. to 5 p.m. with docks floating, passed by 2.42 feet vs. 2-foot requirement after a 14.84-meter inland move). Both results are valid through January 20, 2027.
- **Inactive for seasonal closures and winter drawdown (3, all supported):** `fall-creek-north-shore-bank` (Lowell; trout and crappie; Oregon State Parks closes October 31 through March 31, capacity near 2 percent, -15.31 feet vs. USACE maximum pool, `nextReviewAt: 2027-04-01`), `fall-creek-winberry-bank` (Lowell; trout and crappie; OSMB reports facilities closed October through April, capacity near 2 percent, -17.83 feet vs. maximum pool, `nextReviewAt: 2027-05-01`), and `lookout-point-meridian-park-bank` (Lowell; trout and crappie; USACE open mid-May through mid-September with winter drawdown, -34.96 feet vs. maximum pool, `nextReviewAt: 2027-05-15`).

## High-water checks and 15-meter inland moves

Running `scripts/check-water-levels.ts` expanded `data/water-checks.json` to 69 gauges, 204 spot checks, and 52 `notConnected` entries (adding `bond-butte-pond-bank` as `notConnected`). New river and reservoir gauges cover the Willamette at Eugene (`14158050`, `EUGO3`, North American Vertical Datum of 1988 (NAVD88) offset `393.88` feet) and Harrisburg (`14166000`, `HARO3`, stage rise only), McKenzie at Coburg (`14165500`, `MRGO3`, `386.08` feet, forecast from Vida), Walterville (`14163900`, `593.45` feet via National Oceanic and Atmospheric Administration (NOAA) vertical datum conversion from National Geodetic Vertical Datum of 1929 (NGVD29), forecast from Vida), and Vida (`14162500`, `VIDO3`, stage rise only), Middle Fork at Jasper (`14152000`, `JASO3`, `517.08` feet) and Dexter (`14150000`, `595.92` feet, forecast from Jasper; NWPS `DEXO3` excluded because it measures Dexter Lake), Coast Fork at Goshen (`14157500`, `GOSO3`, `477.47` feet), and USACE maximum pool ceilings for Dexter (`697.4` feet NGVD29), Lookout Point (`934.0`), Fall Creek (`834.0`), and Fern Ridge (`375.1`). Hayden Bridge (`14164900`, `MRHO3`) stays excluded from `riseAt` because it lacks a forecast and carries a 20-foot topographic datum. `or-junction-city-pond-bank`, `or-delta-ponds-bank`, and `or-springfield-mill-race-bank` include `ownSurface: true`.

### Six passing spots moved within 15 meters

Fourteen open, supported spots scored `short` or `unknown` on the first-pass full high-water run and underwent one inland higher-ground test up to 15 meters (haversine distance at most 15.5 meters), with every passing candidate verified on centered 900x900 aerial imagery for open, dry, reachable, and fishable public ground. Six Eugene and Springfield spots passed and moved:

| Spot ID | Old status (margin / req) | Move distance | New lat, lng | New margin / req | Ground / water (ft NAVD88) |
| --- | --- | ---: | --- | ---: | ---: |
| `or-jasper-state-middle-fork-bank` | `short` (2.97 / 3) | 8.96 m | `43.987383, -122.899872` | 3.48 / 3 | 537.07 / 533.59 |
| `dexter-reservoir-state-park-bank` | `short` (1.76 / 2) | 14.46 m | `43.917216, -122.81142` | 2.66 / 2 | 703.72 / 701.06 |
| `or-springfield-mill-race-bank` | `short` (2.56 / 3) | 5.51 m | `44.045163, -123.026263` | 3.78 / 3 | 437.62 / 433.84 |
| `or-hendricks-bridge-mckenzie-bank` | `short` (0.92 / 3) | 13.46 m | `44.056188, -122.82893` | 3.31 / 3 | 566.90 / 563.59 |
| `dexter-reservoir-lowell-park-bank` | `short` (-1.08 / 2) | 14.84 m | `43.921394, -122.794943` | 2.42 / 2 | 703.48 / 701.06 |
| `or-howard-buford-coast-fork-bank` | `short` (-4.07 / 3) | 14.78 m | `44.007525, -122.98227` | 5.79 / 3 | 472.57 / 466.78 |

### Eight open spots that stayed short after the 15-meter check

Eight open spots (all three Harrisburg corridor spots and five Eugene and Springfield spots) stayed short after the 15-meter test and kept their original shoreline pins while turning inactive through December 30, 2026:

| Spot ID | Corridor | Old status (margin / req) | Best inland margin / req | Reason it stayed short |
| --- | --- | --- | ---: | --- |
| `willamette-marshall-island-bank` | Harrisburg | `short` (1.57 / 3) | 2.77 / 3 | Twenty-four probes up to 15.4 m peaked 0.23 ft short of 3.0 ft. |
| `willamette-mccartney-park-bank` | Harrisburg | `short` (-1.03 / 3) | -0.90 / 3 | Broad grassy floodplain rises less than 0.25 ft within 15 m. |
| `willamette-irish-bend-park-bank` | Harrisburg | `short` (-5.54 / 3) | -3.98 / 3 | Low gravel bar stays 6.98 ft below required margin in all directions. |
| `or-alton-baker-willamette-bank` | Eugene and Springfield | `short` (-1.99 / 3) | 1.19 / 3 | Five passing lidar pixels landed inside dense riparian trees; open dirt ramp peaked at 1.19 ft. |
| `or-west-d-street-willamette-bank` | Eugene and Springfield | `unknown` (null / 3) | -4.41 / 3 | Ten of 12 inland probes returned lidar water; two bare-ground pixels stayed below water. |
| `or-armitage-park-mckenzie-bank` | Eugene and Springfield | `short` (-3.83 / 3) | -4.19 / 3 | Flat cobble bar sits below the 7.1-foot Coburg rise across all 12 probes. |
| `coast-fork-cloverdale-greenway-bank` | Eugene and Springfield | `short` (-4.54 / 3) | -1.92 / 3 | All 12 probes stayed at least 4.92 ft below required clearance against the 7.7-foot Goshen rise. |
| `coast-fork-lynx-hollow-bank` | Eugene and Springfield | `short` (-6.06 / 3) | -2.36 / 3 | Low cobble bar stayed at least 5.36 ft below required clearance against the 7.7-foot Goshen rise. |

### Five earlier retried spots and two live Washington pauses

During the earlier ten-spot Eugene draft high-water review, `or-island-park-willamette-bank` moved 15 meters northeast from `44.047320, -123.028340` (-4.41 feet) to `44.047415, -123.028208` and passed at 3.40 feet. Five other spots from that earlier pass stayed short after one 15-meter inland retry and entered `data/spots.json` as inactive through December 30, 2026:

- `or-whitely-landing-willamette-bank` (accepted -1.54 feet; best 15-meter west sample 2.37 feet under tree canopy).
- `or-delta-ponds-bank` (accepted -7.86 feet; 15-meter west sample -8.72 feet on a wet strip between ponds).
- `or-junction-city-pond-bank` (accepted -5.19 feet; 15-meter northwest sample -3.02 feet on the paved parking lot).
- `or-alton-baker-canal-day-island-bank` (accepted -6.78 feet; 15-meter east sample -5.51 feet on grass beside trees).
- `or-deerhorn-park-mckenzie-bank` (accepted -3.32 feet; 15-meter south sample 0.51 feet on open dirt and grass).

The live December 23 run of `scripts/check-water-levels.ts` also flipped two unrelated existing Washington spots (both at revision 0, with no saved shared overrides) to `short` on updated NWPS forecasts, and both were paused in `data/spots.json` through December 30, 2026:

- **`grays-covered-bridge-north-bank` (`Grays River · Covered Bridge north bank`, Wahkiakum County):** Forecast at Grays River covered bridge rose to 28.35 feet, leaving 1.28 feet of clearance below the 29.6-foot bank top, short of the required 2 feet.
- **`elochoman-beaver-creek-easement` (`Elochoman River · Beaver Creek east-bank easement`, Wahkiakum County):** Estimated high water reached 56.8 feet (50.1-foot lidar water surface plus the 6.7-foot rise at Elochoman above Cathlamet), leaving 0.88 feet of clearance below the 57.7-foot bank top, short of the required 3 feet.

## Stocking and water-quality findings

Thirteen added stillwater and canal listings carry `stocking` records, with identical events across every sibling access on the same water:

- **Dexter Reservoir (`dexter-reservoir-state-park-bank`, `dexter-reservoir-lowell-park-bank`):** `confirmed-record`, 6 events (3,000 legal rainbow trout listed in ODFW's recreation report for the week of December 7, 2026; 2,500 legals scheduled February 22 to 26, 2027; and 3,000 trophy trout in each of the weeks of March 8, March 22, March 29, and April 19, 2027).
- **Junction City Pond (`or-junction-city-pond-bank`):** `confirmed-record`, 10 legal rainbow trout events (1 passed scheduled window November 30 to December 4, 2026 for 1,000 fish; 1 confirmed delivery December 7 to 11, 2026 for 2,000 fish; and 8 scheduled windows from December 21, 2026 through March 29 to April 2, 2027 totaling 12,645 fish).
- **Alton Baker Canoe Canal (`or-alton-baker-canal-day-island-bank`):** `schedule-only`, 4 events (1,250 legal rainbow trout in each of the weeks of February 1 to 5 and February 15 to 19, 2027, and 1,000 legal rainbow trout in each of the weeks of March 1 to 5 and March 15 to 19, 2027).
- **Fall Creek Reservoir (`fall-creek-north-shore-bank`, `fall-creek-winberry-bank`):** `schedule-only`, 2 events (3,750 legal rainbow trout in each of the weeks of March 15 to 19 and April 12 to 16, 2027).
- **Waters with `no-record` (`events: []`):** Bond Butte Pond (`bond-butte-pond-bank`), Delta Ponds (`or-delta-ponds-bank`), Fern Ridge Reservoir (all 4 listings), and Lookout Point Reservoir (`lookout-point-meridian-park-bank`) had zero trout stocking rows on ODFW's 2026 and 2027 printable schedules; Bond Butte, Delta Ponds, and Fern Ridge are managed as warmwater fisheries.

Water-quality checks on December 23, 2026 read OHA fish-consumption advisories and the OHA `HABs_Advisories_(Points)` ArcGIS layer (64 statewide records, zero active cyanobacteria advisories in the expanded area):

- **Mainstem Willamette River, Alton Baker Canoe Canal, Delta Ponds, and Springfield Mill Race (20 spots: 12 Eugene and Springfield, 8 Harrisburg corridor):** `caution` (`fish-consumption`) for OHA's mainstem Willamette mercury advisory (1 resident-fish meal per month for children under six and people who are pregnant, may become pregnant, or are nursing; 4 meals per month for everyone else; migratory salmon and steelhead are outside the resident-fish advice).
- **Coast Fork Willamette River (3 spots):** `caution` (`fish-consumption`) for OHA's Coast Fork Willamette mercury advisory through Cottage Grove Reservoir, with the same 1-meal and 4-meal monthly resident-fish limits and statewide bass mercury advice.
- **Middle Fork Willamette River (4 spots) and reservoirs (9 spots across Fern Ridge, Dexter, Fall Creek, and Lookout Point):** `caution` (`fish-consumption`) for Oregon's statewide bass mercury advice (2 meals per month for vulnerable groups and 6 meals per month for everyone else); Middle Fork records note exclusion from the mainstem Willamette mercury advisory.
- **McKenzie River (6 spots), Junction City Pond (1 spot), and Bond Butte Pond (1 spot):** `none-found` (excluded from the mainstem Willamette mercury advisory with no waterbody-specific fish-consumption or cyanobacteria advisory; McKenzie and Junction City Pond note statewide bass mercury advice if bass are kept).

## Unresolved, excluded, and duplicate leads

Across the two screening ledgers, search leads stayed separate from confirmed fishing accesses:

- **Eugene and Springfield 15-mile ledger (96 merged candidates):** 37 confirmed fishing accesses (35 published in the Eugene and Springfield set and 2 transferred to the Harrisburg corridor set), 37 unresolved leads, 20 excluded leads, and 2 duplicates (`Clearwater Park paddle access south or opposite bank` matching `or-clearwater-park-middle-fork-bank`, and `Cloverdale Road Access` matching `coast-fork-cloverdale-greenway-bank`, distinct from the catalog's Nestucca River Cloverdale access).
- **Harrisburg and Willamette corridor inventory (20 candidates):** 9 included accesses (including Browns Landing and Christensens Landing, which moved from unresolved Eugene leads to inactive general-area corridor listings), 1 duplicate (`Peoria County Park`, already `willamette-peoria-park-bank`), 5 unresolved leads, and 5 excluded entries.

Notable exclusions and unresolved leads kept off the map:

- **Garden Lake (excluded):** The City of Creswell park page retrieved December 23, 2026 specifies catch-and-release fishing only and bars consumption, and Creswell Municipal Code 9.30.020.M prohibits violating posted park rules, leaving no legal retained target.
- **Jessen Pond (excluded):** Official species are largemouth bass, bluegill, warmouth, and brown bullhead, with zero accepted catalog species.
- **Alton Baker midpoint pond (unresolved, unpublished):** ODFW's 65 Places guide names a midpoint pond with good fishing without naming its fish species; proposed record `or-alton-baker-midpoint-pond-bank` stays unpublished.
- **Kirk Pond / West Kirk Park (unresolved, omitted):** Official pages name only bluegill immediately below Fern Ridge Dam; trout and crappie are unnamed, leaving an empty accepted species list so `fern-ridge-kirk-park-bank` stays out of the catalog.
- **Long Tom River leads (unresolved and excluded):** `Monroe City Park Launch` (`public_display=No`, `PARKING=No` in OSMB) stays unresolved because Benton County GIS shows city riverfront parcels near the Monroe drop structure without confirmed public bank-fishing permission, parking, or safe footing; `Below the Dam Access` and `Fern Ridge Wildlife Area canoe access / Long Tom River Nature Trail` stay unresolved for missing landowner, parking, or pin evidence. `High Pass Road Launch` (Lane County), `Old River Road Access` (Benton County), and `Bundy Road Bridge Access` (Benton County) are excluded because OSMB marks them non-public with no parking and imagery shows narrow rural bridge crossings bordered by private agricultural land.
- **Snag Boat Bend Unit, William L. Finley National Wildlife Refuge (unresolved):** USFWS allows fishing under state regulations and notes high-water boat entry into Lake Creek from Peoria boat launch, while naming no bank-fishing spot or accepted shore species and closing trails beyond the boardwalk from October 1 through January 31.
- **Other corridor and metro leads left off:** Eagle Park's lower former gravel-mine ponds (species unnamed by city and ODFW), the west bank of the Willamette River at Highway 99E in Harrisburg (no manager confirmation of public parking or bank entry), Thompson's Mill State Heritage Site north of `44.46` north on the Calapooia River, 12 undeveloped boat-in OPRD Willamette River Greenway parcels (`REC_DISPLAY=NO`), five inland Harrisburg city parks, Golden Gardens, Walnut Grove, Sorrel, and Empire ponds (accepted species or fishing permission unnamed), Maurie Jacobs Park (city page omits fishing), the Ruth Bascom Riverbank Path System (treated as a corridor with named parks listed separately), Myers Tract (no public access), Jasper Bridge Access (permanently closed and gated), Green Island (special-events only), reservoir pumpout stations and floating restrooms, and out-of-radius sites around Cottage Grove, Dorena, Leaburg, and Oakridge.

## Source-access limitations

Blocked or failing URLs were logged and worked around with alternate public sources without bypassing security controls:

| Source or URL | Observed failure | Fallback used |
| --- | --- | --- |
| `https://www.linncountyor.gov/parks/...` | HTTP 403 Cloudflare challenge | OSMB boating-access layer and open-status report, Linn County GIS park and owned-taxlot layers, 2025 6-inch Linn County orthoimagery, and centered Esri confirmation PNGs. |
| `https://www.codepublishing.com/OR/Harrisburg/` | Cloudflare challenge page | City of Harrisburg parks and recreation pages retrieved directly (HTTP 200). |
| Benton County Anderson Point URL, Benton Park Policy URL, and `https://monroeoregon.gov/QuickLinks.aspx?CID=17` | HTTP 404 | Benton County Parks directory, Benton County `TaxlotOwners` GIS layer, OSMB GIS, and centered aerial imagery; Anderson Point shoreline stays unresolved under canopy. |
| `https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query` (Federal Emergency Management Agency (FEMA) National Flood Hazard Layer) | Network fetch failed | USGS NHD waterbody (`FCODE 43615`) and flowline geometry confirming Bond Butte Pond sits 754 m west of Spoon Creek with no surface connection. |
| Jacob Spores Park URL (Coburg inventory) | HTTP 404 | City of Coburg parks pages and OSMB GIS (Armitage Park recorded separately). |

Harrisburg (`USGS 14166000`), Corvallis (`USGS 14171600`), and Vida (`USGS 14162500`) lack surveyed NAVD88 datums and supply stage rises only.

## Catalog integrity

All 584 baseline location IDs from commit `882f697` are preserved. Adding 44 Oregon spots brings `data/spots.json` to 628 locations (239 in Washington and 389 in Oregon). At file level (excluding shared database overrides), 188 locations are active (86 in Washington and 102 in Oregon) and 440 are inactive (153 in Washington and 287 in Oregon). Across the full 628-spot catalog, access audits count 304 `supported`, 300 `unresolved`, and 24 `blocked` records, with 173 listings missing parking coordinates and 312 missing fishing coordinates; [the running coverage audit](../../data/coverage-audit.json) holds 1,400 candidate entries.

Production availability was read at global revision `600` (173 saved overrides), and `scripts/check-review-backlog.ts --kinds proposals --json` exited `0` with `openProposals: []` against live `https://bankandbend.com/api/availability`. Zero shared database overrides were modified (all 44 added Oregon spots and both high-water-paused Washington spots sit at revision `0`), so `privateDataChanged` is `false`, `availabilityProposalsModified` is `false`, and no project-connector availability write was needed; the published file records in `data/spots.json` govern their live availability and directions. Full ledgers and per-spot results sit in [the December 23 expansion ledger](../../data/coverage-expansion-2026-12-23.json).
