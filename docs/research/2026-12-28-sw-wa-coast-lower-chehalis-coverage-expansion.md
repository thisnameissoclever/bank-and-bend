# Southwest Washington Coast, Lower Chehalis, and Satsop coverage expansion, December 28, 2026

This report records a targeted Washington coverage expansion across Grays Harbor and Pacific counties inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `78e4d33` (`669` locations: `242` Washington and `427` Oregon), this expansion adds `4` distinct Washington listings (all inactive unresolved), bringing the catalog to `673` locations (`246` Washington and `427` Oregon). Existing bounds, drive filters, and all `669` baseline records stay unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Stocking, regulations, and advisories](#stocking-regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Non-added candidates and road screening](#non-added-candidates-and-road-screening)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-28-sw-wa-coast-lower-chehalis.json](../../data/coverage-expansion-2026-12-28-sw-wa-coast-lower-chehalis.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

| ID | Water and place | Status | Access audit | Road estimate | Key finding |
| --- | --- | --- | --- | ---: | --- |
| `black-lake-ilwaco-dock` | Black Lake, Ilwaco | Inactive | Unresolved | 149.9 min | Southwest-shore wooden fishing dock verified alongside 19 confirmed 2025-2026 rainbow trout releases; legal public parking inside 150 minutes and the trail approach through trees from United States Highway 101 need confirmation. |
| `chehalis-river-fuller-bridge-bank` | Chehalis River at Fuller Bridge, Montesano | Inactive | Unresolved | 144.4 min | Year-round Washington Department of Fish and Wildlife (WDFW) gravel turnaround lot and restrooms verified off Keys Road; riparian shrubs line both sides of the concrete ramp. |
| `satsop-river-double-bridges-bank` | Satsop River at Double Bridges, Satsop | Inactive | Unresolved | 145.1 min | Large gravel lot verified southeast of the twin United States Highway 12 bridges; sparse shrubs border the gravel bar below the lot. |
| `satsop-river-wharton-bank` | Satsop River at Wharton, Elma | Inactive | Unresolved | 148.2 min | Walk-in river access listed off Hiram Hall Road with limited onsite parking; exact public parking pad and wooded trail to the river need confirmation. |

## Aerial inspection and pin verification

Every placed parking and fishing coordinate was centered on Esri World Imagery exports using the returned extent metadata and opened for visual inspection:

- **Black Lake (`black-lake-ilwaco-dock`):** Fishing (`46.314300, -124.042120`) centers on the straight wooden dock extending north into the lake alongside WDFW Shore Fishing Sites object ID `56`. Parking is withheld because centered crops of the east United States Highway 101 gravel shoulder (`46.314500` to `46.314700`) show thick trees separating the pullout from the dock without a confirmed trail, the west paved lot across the highway is unconfirmed city ownership, and both the south picnic area (`150.2` min) and north platform (`150.1` min) sit just outside 150 minutes.
- **Fuller Bridge (`chehalis-river-fuller-bridge-bank`):** Parking (`46.979106, -123.478548`) centers on the gravel turnaround lot northeast of Fuller Bridge beside the restroom pad and concrete ramp (WDFW object ID `179`). The fishing pin and `walk.minutes` stay withheld because riparian shrubs cover the riverbanks on both sides of the launch lane.
- **Double Bridges (`satsop-river-double-bridges-bank`):** Parking (`46.999408, -123.491952`) centers on the wide sandy-gravel lot southeast of the twin United States Highway 12 bridges (WDFW object ID `587`). The fishing pin and `walk.minutes` stay withheld because sparse shrubs edge the gravel bar below the lot.
- **Wharton (`satsop-river-wharton-bank`):** Overview imagery centered on WDFW object ID `199` (`46.988268, -123.492448`) shows agricultural fields and dense riparian forest near Hiram Hall Road with no marked lot or trail; both pins and `walk.minutes` stay withheld.

## Stocking, regulations, and advisories

- **Confirmed 2025-2026 stocking (`19` deliveries):** Queries against the WDFW Fish Plants dataset used the exact trailing-space county string `Pacific` and reconciled against `count(*)` (`439` rows across the broader Grays Harbor and Pacific pull). Black Lake (Pacific County) records `19` confirmed rainbow trout deliveries from Nemah Hatchery totaling `22,407` fish (9 plants totaling `11,035` in 2025 and 10 plants totaling `11,372` in 2026), most recently `1,900` fish at `0.8` fish per pound on November 23, 2026.
- **Regulations:** Black Lake (Pacific County) is open year-round with gas-powered motors prohibited per the City of Ilwaco. Under Washington Administrative Code (WAC) `220-312-020(18)(b)-(c)` and `(84)(a)`, the Chehalis River at Fuller Bridge and the Satsop River below Schafer State Park open the Saturday before Memorial Day through March 31 and close April 1 through the Friday before Memorial Day (`scheduledClosures` recorded for `2027-04-01` through `2027-05-28`). WDFW's November 25, 2026 emergency rule reopens the Chehalis River from the mouth to the Skookumchuck River and the Satsop River from the mouth to Schafer State Park starting November 29, 2026 under selective gear rules, permanent game-fish rules, and hatchery coho through December 31 (daily limit 6, at most 1 adult, release Chinook and wild coho).
- **Water quality and fish advisories:** All four additions carry `status: "caution"` for Washington State Department of Health (DOH) statewide mercury advice (limit largemouth and smallmouth bass to two meals per month for sensitive groups and avoid northern pikeminnow). Pacific County Public Health and Grays Harbor County Public Health portals were checked on December 28, 2026 with no active advisory posted for these waters. Washington State Toxic Algae lists no monitoring station for Black Lake (Pacific County).

## Boat-launch checklist

- **Fuller Bridge (Chehalis River):** West side near the bridge abutment and east side next to the concrete ramp both show riparian brush covering the river edge with no confirmed dry casting opening clear of launch traffic (`chehalis-river-fuller-bridge-bank`, inactive).
- **Double Bridges (Satsop River):** West bank lies across the river channel; east side provides a verified gravel lot with sparse shrubs edging the gravel bar below the lot (`satsop-river-double-bridges-bank`, inactive).
- **Old Naselle Bridge, Knappton, and Old Highway 9:** Both banks remain unconfirmed for dry-foot casting clear of narrow ramp lanes or tidal wetland margins (kept in existing unresolved audit entries).

## Non-added candidates and road screening

All `31` screened coordinates reconciled for this pass (`12` inside 150 minutes and `19` outside) are recorded in `data/coverage-expansion-2026-12-28-sw-wa-coast-lower-chehalis.json`:

- **Added (`4`):** `black-lake-ilwaco-dock`, `chehalis-river-fuller-bridge-bank`, `satsop-river-double-bridges-bank`, and `satsop-river-wharton-bank`.
- **Newly recorded unresolved (`2`):** Pit Site (`146.3` min; road closed, walk-in only on wildlife area land with no facilities) and Willis Easement (`146.3` min; walk-in easement 25 meters from Pit Site with no published parking or route).
- **Excluded (`1`):** Willapa National Wildlife Refuge (updated with United States Fish and Wildlife Service refuge rules confirming fishing is barred on refuge streams and interior sloughs, while Willapa Bay shoreline is saltwater).
- **Reconciled to prior audit entries (`5`):** Old Naselle Bridge (`130.8` min), Knappton (`136.4` min), Bear River (`149.6` min), Old Highway 9 / Black River-Oakville (`110.3` min), and Chinook County Park (`136.9` min, estuary exclusion).
- **Outside 150-minute range (`19`):** Black Lake north platform (`150.1` min), Black Lake south picnic area (`150.2` min), Ferbrache (`150.4` min), West Branch Satsop (`150.4` min), Ilwaco Boat Launch (`150.4` min), Nemah Tidelands (`150.7` min), South Montesano Bridge (`150.8` min), West Fork Satsop (`151.0` min), Moon Slough (`151.5` min), Palix River (`153.8` min), Sylvia Lake (`155.3` min), Black Creek (`155.6` min), Friends Landing (`159.3` min), Ward Creek (`159.4` min), Lake Aberdeen (`161.3` min), South Fork Willapa (`161.8` min), Cases Pond (`162.0` min), Schafer State Park (`162.6` min), and Loomis Lake (`165.0` min).

Updated running totals in `data/coverage-audit.json` hold `1563` records (`573` added, `164` existing, `409` excluded, `155` deferred, `147` outside-range, `95` unresolved, and `20` duplicate), preserving all seven historical summary keys inside `counts` and prior `sourceUrls` on updated entries.

## Source limitations

Washington State Toxic Algae has no monitoring station for Black Lake (Pacific County), and the Pacific County Public Health blog feed shows no water-quality post after May 2025. Grays Harbor County Public Health displays an under-construction notice on its website. Absence of a posted advisory does not establish a recent water sample.
