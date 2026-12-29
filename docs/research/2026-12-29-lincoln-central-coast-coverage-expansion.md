# Lincoln County and Oregon Central Coast coverage expansion, December 29, 2026

This report records a targeted Oregon coverage expansion across Lincoln County and the Oregon Central Coast corridor (Salmon River, Devils Lake, Lincoln City, Siletz Bay and River, Depoe Bay, Yaquina River and Newport, Olalla Reservoir, and Alsea River) plus bordering Tillamook and Benton county boundary checks inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `a3852ef` (`692` locations: `253` Washington and `439` Oregon), this expansion adds `2` inactive unresolved Oregon listings, bringing the catalog to `694` locations (`253` Washington and `441` Oregon). Existing bounds, drive filters, and all `692` baseline records stay unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Regulations, stocking, and advisories](#regulations-stocking-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Non-added candidates and road screening](#non-added-candidates-and-road-screening)
- [Two-pass search reconciliation](#two-pass-search-reconciliation)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-29-lincoln-central-coast.json](../../data/coverage-expansion-2026-12-29-lincoln-central-coast.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

| ID | Water and place | State | Status | Road estimate | Key finding |
| --- | --- | --- | --- | ---: | --- |
| `salmon-river-hatchery-bank` | Salmon River at Salmon River Hatchery, Otis | OR | Inactive | 138.1 min | Oregon Department of Fish and Wildlife keeps public and fishing access open dawn to dusk after production shifts; paved visitor parking verified while posted 200-foot weir and fishway deadline signs and dry casting footing need confirmation. |
| `salmon-river-van-duzer-wayside-bank` | Salmon River at H.B. Van Duzer Wayside, Otis | OR | Inactive | 123.2 min | Oregon Parks and Recreation Department roadside rest area at Highway 18 Milepost 9.7; paved eastbound parking loop verified while trout season is closed November 1 through May 21 upstream of Sulphur Creek and old-growth canopy conceals the river bank. |

## Aerial inspection and pin verification

Every placed parking pin and key candidate waterfront was inspected on centered Esri World Imagery exports (Vantor Vivid tiles) projected onto returned extent metadata, with capture dates confirmed via the Esri `identify` service:

- **Salmon River Hatchery (`salmon-river-hatchery-bank`, imagery captured `2024-07-23`):** Paved visitor parking lot (`45.01688, -123.93772`) directly north of the hatchery office building and the concrete river weir and fishway immediately south are clearly visible; riparian trees conceal the casting bank and unposted deadline distances keep the fishing pin withheld.
- **H.B. Van Duzer Wayside (`salmon-river-van-duzer-wayside-bank`, imagery captured `2019-08-22`):** Paved eastbound rest-area loop (`45.03810, -123.80865`) south of Highway 18 is clearly visible; mature Douglas-fir canopy hides the upper Salmon River channel and any footpath.
- **Candidate checks:** `Blue Heron Landing` (`2025-07-06`) shows private boat-rental docks and leased slips; `Sand Point Boat Ramp` (`2025-07-06`) shares the NE Loop Drive park parcel with `devils-lake-sandpoint-park-bank`; `Three Rocks Road and Pixieland tidal marsh` (`2024-03-15`) shows intertidal marsh channels with no public lot or dry casting bank; `North Fork Alsea Bridge Put-in` (`2024-03-15`) shows private pasture north of the bridge with no marked public lot.

## Regulations, stocking, and advisories

- **Regulations:** Under Oregon Department of Fish and Wildlife Northwest Zone rules, the Salmon River between Knight Park boat ramp and the bridge near Milepost 9 on Highway 18 (covering Salmon River Hatchery) allows wild steelhead (1 per day and 3 per year) and hatchery steelhead January 1 through March 31 and August 1 through December 31, Chinook salmon August 1 through December 31 (restricted September 1 through December 31 to single-point hook metal-based lures, fly fishing, or bobber fishing, and capped at 10 adult wild Chinook for the August 1 through December 31, 2026 period under the December 18, 2026 regulation update), and trout May 22 through October 31 (2 per day, 8-inch minimum, artificial flies and lures only above tidewater May 22 through August 31). Statewide rules bar angling within 200 feet above and below hatchery weirs, traps, and fishways. Upstream of the Sulphur Creek confluence west of the Van Duzer Corridor (covering H.B. Van Duzer Wayside), salmon and steelhead angling is closed and trout season closes November 1 through May 21 (recorded in `scheduledClosures`).
- **Stocking:** Neither new Salmon River addition receives catchable lake or pond trout plants. Devils Lake stocking records remain on all six existing Devils Lake listings.
- **Water quality and fish advisories:** Oregon Health Authority lists no site-specific fish consumption advisory and no active cyanobacteria advisory for the Salmon River, so both new records carry `status: "none-found"`. The live Oregon Health Authority harmful algae layer lists an active microcystin precaution on Devils Lake (`0.36` micrograms per liter, issued August 6, 2026) and lists the Eckman Lake advisory as lifted; all six baseline Devils Lake spots carry `waterQuality.status: "caution"` for the precaution (all six cite the visible bloom, low toxin levels, and `0.36` measurement: three in `waterQuality.summary` and three in `waterQuality.limitation`).

## Boat-launch checklist

- **Van Duzer Rest Area (Lincoln County, OR):** North side borders Highway 18 and conifer-covered slopes; south side holds the paved rest-area loop with canopy hiding any stream trail (`salmon-river-van-duzer-wayside-bank`, inactive).
- **Blue Heron Landing (Devils Lake, Lincoln County, OR):** Private rental marina and leased boat slips with no public shore-fishing designation (excluded; public shore anglers are directed to Regatta Park, Holmes Road Park, and East Devils Lake State Park).
- **Sand Point Boat Ramp (Devils Lake, Lincoln County, OR):** Shares the NE Loop Drive parcel with blocked listing `devils-lake-sandpoint-park-bank` (reconciled as duplicate).
- **Knight Park (Salmon River, Lincoln County, OR):** Tidal ramp and ferry approach already tracked as inactive unresolved listing `salmon-river-knight-park-bank`.
- **Regatta Park, Holmes Road Park, and East Devils Lake State Park (Devils Lake, Lincoln County, OR):** Public boat-ramp shorelines already mapped as `devils-lake-regatta-bank`, `devils-lake-holmes-road-bank`, and `devils-lake-east-day-use-bank`.
- **D River Paddle Access (Devils Lake outlet, Lincoln County, OR):** Adjoins Hostetler Park and commercial lots already tracked under `devils-lake-d-river-paddle-bank`.
- **North Fork Alsea Bridge Put-in (Benton County, OR):** North side borders fenced private pasture; south side shows a narrow Highway 34 bridge shoulder without a confirmed public easement (unresolved).

## Non-added candidates and road screening

All `53` screened entries (`11` inside 150 minutes and `42` outside 150 minutes) are recorded in [data/coverage-expansion-2026-12-29-lincoln-central-coast.json](../../data/coverage-expansion-2026-12-29-lincoln-central-coast.json):

- **Added (`2`):** `salmon-river-van-duzer-wayside-bank` (`123.2` min) and `salmon-river-hatchery-bank` (`138.1` min).
- **Unresolved (`1`):** North Fork Alsea Bridge Put-in (`148.3` min; public right-of-way and bank easement unconfirmed beside private pasture).
- **Existing (`1`):** Hostetler Park (`147.1` min; matched to `devils-lake-d-river-paddle-bank`).
- **Duplicate (`1`):** Sand Point Boat Ramp (`142.4` min; matched to blocked `devils-lake-sandpoint-park-bank`).
- **Excluded (`6`):** Three Rocks Road and Pixieland tidal marsh (`140.1` min), Blue Heron Landing (`141.1` min), Spring Lake Open Space (`141.4` min), Kirtsis Park (`144.7` min), Cascade Head Nature Conservancy lower trailhead (`145.1` min), and George R. Vogel Group Camp in Tillamook County (`148.2` min).
- **Outside 150-minute range (`42`):** Alsea River Fish Hatchery (North Fork Alsea) (`150.3` min), Clemens Park (Alsea River) (`151.0` min), Siletz Bay Park and Taft Waterfront (`154.6` min), Mill Creek Boat Landing (Alsea River) (`155.7` min), Josephine Young Memorial Park (Taft) (`156.7` min), Siletz Moorage (`158.3` min), Alder Island Access (`158.9` min), Campbell Park (Alsea River) (`160.8` min), Siletz Bay / Lincoln City south shoreline accesses (`161.5` min), Coyote Rock RV Park and Marina (`161.7` min), Eddyville Bridge (Yaquina River) (`163.1` min), Salmonberry Park (Alsea River) (`163.7` min), Fogarty Creek State Recreation Area (`165.0` min), Sportsmans Landing (`165.1` min), Sunset Landing RV Park & Campground (`166.1` min), Boiler Bay State Scenic Viewpoint (`166.2` min), Chinook Bend RV and Marina (`166.3` min), Missouri Bend Slide (Alsea River) (`166.5` min), Ichwhit Park (`169.0` min), Depoe Bay Harbor (`171.7` min), Riveredge Slide (Alsea River) (`176.8` min), Thissel Pond (Alsea) (`177.0` min), Beverly Beach State Park (`179.0` min), Port of Toledo Waterfront Park (`181.2` min), Elk City Park (Yaquina River) (`181.4` min), Sawyer Landing (Yaquina River) (`181.9` min), Olalla Reservoir (Toledo) (`187.9` min), Big Creek Reservoir (Newport) (`191.6` min), Twin Bridges Park Ramp (`192.1` min), South Beach State Park (Newport) (`192.6` min), Strome Park (`193.2` min), Port of Newport and Yaquina Bay Marina (`195.0` min), Ojalla Bridge Slide (`197.5` min), Don Lindly Park (Alsea River) (`198.3` min), Moonshine Park Ramp (`199.7` min), Beaver Creek State Natural Area Day Use (`202.6` min), Jack Morgan Park (`203.3` min), Eckman Lake (W.B. Nelson State Recreation Site) (`204.6` min), Euchre Creek Access (`208.2` min), Port of Alsea Ramp (Waldport) (`209.1` min), Upper Yaquina - put-in (`222.2` min), and Drift Creek Access (Siletz) (`283.4` min).

Updated running totals in `data/coverage-audit.json` hold `1,672` records (`594` added, `169` existing, `419` excluded, `152` deferred, `206` outside-range, `105` unresolved, and `27` duplicate), preserving all seven historical summary keys inside `counts` and all prior `sourceUrls` on the 16 updated entries.

## Two-pass search reconciliation

Pass 1 swept state Geographic Information System and regulation feeds (85 Oregon State Marine Board Boating Access Sites records, 232 Oregon Shoreline Access Inventory records with ocean surf beaches excluded, Oregon Department of Fish and Wildlife Northwest Zone rules and December 18, 2026 updates, and Oregon Health Authority advisory data). Pass 2 swept hatchery visitors guides, the September 8, 2025 Salmon River Hatchery notice, Oregon Department of Transportation TripCheck Rest Areas, Oregon Parks and Recreation Department profiles, Devils Lake Water Improvement District, Lincoln City parks pages, The Nature Conservancy Cascade Head, and 16 prior Lincoln County and Central Coast `outside-range` audit rows. Reconciling both passes updated 16 existing rows in place, appended 37 new audit entries, and added 2 inactive unresolved Oregon listings.

## Source limitations

Automated fetches to `https://www.co.lincoln.or.us/157/Parks` and `https://www.co.lincoln.or.us/hhs` returned a Cloudflare bot-verification challenge ("Just a moment...") and were omitted from new citations; alternatives used were Oregon State Marine Board Boating Access Sites, Oregon Shoreline Access Inventory, Devils Lake Water Improvement District, Oregon Health Authority fish and harmful algae sources, Oregon Parks and Recreation Department, and Esri World Imagery. Automated fetches to `https://www.lincolncity.org/departments/parks-recreation/parks-open-spaces` returned HTTP 403 Forbidden; alternatives used were `https://www.dlwid.org/recreation`, `https://explorelincolncity.com/parks/`, and `https://www.lincolncityparksandrec.org/parks-1/sandpoint-park`. Direct script fetches to `https://myodfw.com/fishing/species/trout/stocking-schedule-print` returned HTTP 403 Forbidden; alternatives used were `https://myodfw.com/salmon-river-hatchery-visitors-guide`, `https://www.eregulations.com/oregon/fishing/northwest-zone`, and existing baseline Devils Lake stocking records (neither new Salmon River addition is a stocked stillwater). Absence of a posted health advisory does not replace recent water sampling.
