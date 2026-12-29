# South Pierce, Thurston, and Mason coverage expansion, December 28, 2026

This report records a targeted Washington coverage expansion across South Pierce, Thurston, and South Mason counties inside the existing bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `a857cc0` (`666` locations: `239` Washington and `427` Oregon), this expansion adds `3` distinct Washington listings (`2` active and `1` inactive), bringing the catalog to `669` locations (`242` Washington and `427` Oregon). Existing bounds, drive filters, and all `666` baseline records stay unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Stocking, regulations, and advisories](#stocking-regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Non-added candidates and road screening](#non-added-candidates-and-road-screening)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-28-south-puget-mason.json](../../data/coverage-expansion-2026-12-28-south-puget-mason.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

| ID | Water and place | Status | Access audit | Road estimate | Key finding |
| --- | --- | --- | --- | ---: | --- |
| `wapato-lake-park-dock` | Wapato Lake, Tacoma | Active | Supported | 147.3 min | Juvenile (under 15), senior (70 or older), and disabled-angler dock behind the pavilion with four confirmed 2025-2026 rainbow trout releases and no active county algae advisory. |
| `edgewater-park-steilacoom-lake-bank` | Steilacoom Lake at Edgewater Park, Lakewood | Active | Supported | 147.7 min | City of Lakewood waterfront park and primitive launch with eight confirmed 2025-2026 rainbow trout releases and year-round smallmouth bass limits. |
| `island-lake-mason-wdfw-bank` | Island Lake, Mason County | Inactive | Unresolved | 147.0 min | Year-round Washington Department of Fish and Wildlife (WDFW) gravel turnaround verified alongside nine confirmed 2025-2026 rainbow trout releases; conifers hide the narrow launch margin beside private yards. |

## Aerial inspection and pin verification

Every placed parking and fishing coordinate was centered on Esri World Imagery exports using the returned extent metadata and opened for visual inspection:

- **Wapato Lake (`wapato-lake-park-dock`):** Parking (`47.194574, -122.453926`) centers on the striped east main lot filled with parked vehicles; fishing (`47.194728, -122.455312`) centers on the T-shaped wooden public dock behind the pavilion.
- **Steilacoom Lake (`edgewater-park-steilacoom-lake-bank`):** Parking (`47.172732, -122.534112`) centers on the Edgewater Park paved turnaround lot off 9102 Edgewater Drive Southwest; fishing (`47.172600, -122.534520`) centers on the open mowed grass shoreline point south-southwest of the primitive launch and turnaround lot, clear of the southern tree line and private yards.
- **Island Lake (`island-lake-mason-wdfw-bank`):** Parking (`47.249992, -123.119102`) centers on the WDFW gravel turnaround off East Island Lake Drive alongside `LocatorsWM` object ID `287`. The fishing pin is withheld and `walk.minutes` stays `null` because conifers obscure the narrow shoreline between neighboring private lawns and docks.
- **Checked non-added imagery:** Centered views verified the roped swimming beach across Long Lake Park's frontage in Lacey, the newly built parking circle and white T-shaped pier at Wards Lake Park in Lakewood, the marsh/railroad crossing north of Chambers Lake at the 1997 ecology coordinate, and the narrow brush-lined launch pullouts along the Black River at Gate and Littlerock.

## Stocking, regulations, and advisories

- **Confirmed 2025-2026 stocking (`21` deliveries):** Queries against the WDFW Fish Plants dataset used the exact trailing-space county strings (`Pierce`, `Thurston`, and `Mason`) plus blank counties and reconciled directly against `count(*)` (`1,311` rows across the five-county pull). Wapato Lake records `4` confirmed releases from Puyallup Hatchery (latest `2,100` rainbow trout on May 19, 2026); Steilacoom Lake records `8` confirmed releases from Chambers Creek and Puyallup hatcheries (`13,004` rainbow trout in March and April 2026); Island Lake records `9` confirmed releases from Eells Springs and Lakewood hatcheries (including `2,000` legals on September 28, 2026, and two fry plants of `4,380` and `2,218` fish on October 5, 2026 from Eells Springs Hatchery).
- **Regulations:** Under Washington Administrative Code (WAC) `220-312-040(303)`, Wapato Lake is open only to juvenile anglers under 15, senior anglers 70 or older, and anglers with a disability carrying a designated harvester companion card (two-pole fishing prohibited). Under WAC `220-312-040(259)`, Steilacoom Lake allows year-round angling with smallmouth bass at 15 per day (no minimum length, only one over 14 inches) and statewide trout limits. Island Lake follows statewide year-round rules (Discover Pass required at the WDFW launch). WDFW emergency rules checked December 28, 2026 list no closure orders for these three lakes.
- **Water quality and fish advisories:** Live Tacoma-Pierce County Health Department (TPCHD) surface-water advisories on December 28, 2026 list no active advisory for Wapato Lake (prior caution lifted November 20, 2026) or Steilacoom Lake. Washington State Department of Health (DOH) statewide mercury advice limits smallmouth and largemouth bass to two meals per month for sensitive groups, so both Steilacoom Lake and Island Lake carry `status: "caution"`. Washington State Toxic Algae (`SiteID 358`) shows the latest Island Lake (Mason County) sample on June 22, 2020 (anatoxin-a `0.015` micrograms per liter; other toxins below detection limits), with no recent sample recorded. All three water-quality review dates sit at January 11, 2027.

## Boat-launch checklist

- **Edgewater Park primitive ramp (Lake Steilacoom):** North side is a brush- and tree-lined roadside shoreline along Edgewater Drive Southwest. South side provides the open mowed grass lawn and shoreline point south-southwest of the launch, north of private residential property (`edgewater-park-steilacoom-lake-bank`, active).
- **Island Lake WDFW boat launch (Mason County):** North side is shaded by conifers alongside private parcels, so exact public shore space needs confirmation (`island-lake-mason-wdfw-bank`, inactive). South side borders private residential docks and lawns (`excluded`).
- **Shelton Boat Ramp (Oakland Bay):** Both west and east sides sit on saltwater Marine Area 13 outside freshwater scope (`excluded`).
- **Black River Gate and Littlerock WDFW launches:** Both north and south banks at both launches show narrow brush-lined wetland pullouts with no confirmed dry casting openings (kept in the existing unresolved audit entry).

## Non-added candidates and road screening

All `21` screened coordinates reconciled for this South Pierce, Thurston, and Mason pass (`12` inside 150 minutes and `9` outside) are recorded in `data/coverage-expansion-2026-12-28-south-puget-mason.json`:

- **Added (`3`):** `wapato-lake-park-dock`, `edgewater-park-steilacoom-lake-bank`, and `island-lake-mason-wdfw-bank`.
- **Excluded in this pass (`3`):** Long Lake Park in Lacey (updated from prior `unresolved`; City of Lacey park rules prohibit fishing in designated swim areas and the entire 285-foot frontage is a roped swimming beach, with nearby `long-lake-thurston-wdfw-bank` already mapped), Wards Lake Park in Lakewood (`146.4` min; renovated park and white T-shaped pier confirmed visually, but WDFW lists no lowland-lake page, no stocking records, and no confirmed presence of an accepted species), and Shelton Boat Ramp (`144.1` min; saltwater Marine Area 13).
- **Reconciled to prior audit entries (`6`):** Munn Lake (`117.0` min, catch-and-release only), Heritage Park on Capitol Lake (`113.9` min, closed to all fishing), Black River Gate (`108.5` min) and Littlerock (`109.0` min) launches (existing unresolved entry), Chambers Lake ecology north point (`122.0` min, matched to `chambers-lake-chehalis-western-bank`), and Boston Harbor Marine Area 13 (`135.6` min, prior saltwater exclusion).
- **Outside 150-minute range (`9`):** Waughop Lake / Fort Steilacoom Park (`150.2` min north lot, `151.0` min east lot), Oakland Bay WDFW Access (`150.2` min, also saltwater), Clear Lake Thurston (`150.3` min), Harts Lake (`150.7` min), Spanaway Park (`153.1` min, also under an active TPCHD toxic-algae caution posted August 13, 2026), Bradley Lake (`156.3` min), Lake Limerick (`157.6` min), Spencer Lake (`160.9` min), and Lost Lake in Mason County (`161.5` min).

Updated running totals in `data/coverage-audit.json` now hold `1,541` records (`569` added, `164` existing, `409` excluded, `155` deferred, `131` outside-range, `93` unresolved, and `20` duplicate), preserving all seven historical summary keys inside `counts` and prior `sourceUrls` on updated entries.

## Source limitations

Direct Parks Tacoma pages returned HTTP 403 on December 28, 2026, so Wapato Lake relies on live WDFW records, WAC `220-312-040(303)`, live TPCHD advisories, and centered Esri World Imagery, with posted park hours flagged in `unknowns`. Washington State Toxic Algae lists no sample for Island Lake (Mason County) after June 22, 2020.
