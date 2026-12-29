# Corvallis, Albany, and Linn County coverage expansion, December 28, 2026

This report records a targeted coverage expansion across Corvallis, Albany, Brownsville, Philomath, Shedd, and Sweet Home inside the existing Washington and Oregon bounds (`43.8` to `48.0` degrees north, `125.0` to `120.0` degrees west) and the 150-minute non-live Open Source Routing Machine (OSRM) road screening limit from Vancouver, Washington city center (`45.6387, -122.6615`). Starting from commit `60fa8b2` (`656` locations: `239` Washington and `417` Oregon), this expansion adds `10` distinct Oregon listings (`3` active records, with Thompson's Mills currently closed by dated rules, and `7` inactive), bringing the catalog to `666` locations (`239` Washington and `427` Oregon). Existing bounds, drive filters, and all `656` baseline records stay unchanged.

## Contents

- [Summary of additions](#summary-of-additions)
- [Aerial inspection and pin verification](#aerial-inspection-and-pin-verification)
- [Stocking, regulations, and advisories](#stocking-regulations-and-advisories)
- [Boat-launch checklist](#boat-launch-checklist)
- [Non-added candidates and road screening](#non-added-candidates-and-road-screening)
- [Source limitations](#source-limitations)

Supporting structured data is in [data/coverage-expansion-2026-12-28-corvallis-albany-linn.json](../../data/coverage-expansion-2026-12-28-corvallis-albany-linn.json) and [data/coverage-audit.json](../../data/coverage-audit.json).

## Summary of additions

| ID | Water and place | Status | Access audit | Road estimate | Key finding |
| --- | --- | --- | --- | ---: | --- |
| `sunnyside-park-pond-sweet-home` | Sunnyside Park Pond, Sweet Home | Active | Supported | 146.5 min | Separate stocked pond inside Sunnyside County Park with 16 scheduled 2026 and 2027 rainbow trout weeks (40 trophy fish per week) and a verified west-shore dock. |
| `thompsons-mill-calapooia-bank` | Calapooia River at Thompson's Mills, Shedd | Active (closed by schedule) | Supported | 119.9 min | Oregon Parks and Recreation Department (OPRD) explicitly permits fishing in the millrace, tailrace, and Calapooia River; closed November 1 through May 21 by stream rules and on New Year's Day. |
| `adair-pond-bank` | Adair Pond, Benton County | Active | Supported | 112.8 min | Six-acre warmwater pond on the Oregon Parklands E.E. Wilson parcel with special crappie, bass, and catfish limits and a verified east-cove dock. |
| `corvallis-shawala-point-bank` | Willamette River at Shawala Point, Corvallis | Inactive | Unresolved | 119.5 min | Paved Riverfront lot verified; tree canopy hides the slope from the overlook to the confluence waterline. |
| `brownsville-pioneer-park-calapooia-bank` | Calapooia River at Pioneer Park, Brownsville | Inactive | Unresolved | 123.2 min | Pioneer Park lot verified; the wide gravel bar lies across the channel and public parcel limits near east-side structures need confirmation. Carries the November 1 through May 21 stream closure. |
| `philomath-marys-river-park-bank` | Marys River Park, Philomath | Inactive | Unresolved | 129.5 min | Oregon Parklands confirms public park parking, and 2024 aerial imagery shows a gravel lot and mowed river clearing; city park rules could not be read live on December 28, so walk time stays null. |
| `bowers-rock-state-park-bank` | Bowers Rock State Park, Benton County | Inactive | Unresolved | 104.3 min | Undeveloped state floodplain ponds with no confirmed public parking lot or marked walk-in route. |
| `simpson-park-pond-albany` | Simpson Park lakes, Albany | Inactive | Unresolved | 96.0 min | City lists fishing at Simpson Park, while 2024 aerial imagery shows dense shoreline cover beside active rail tracks and no confirmed safe path. |
| `avery-park-marys-river-bank` | Avery Park, Corvallis | Inactive | Unresolved | 119.9 min | City confirms the 75.3-acre park and Marys River trail, while dense tree canopy hides usable bank openings. |
| `south-santiam-claude-cox-ramp-bank` | Claude Cox Day Use Ramp, South Santiam River | Inactive | Unresolved | 124.9 min | Oregon State Marine Board lists the ramp 0.48 miles upstream of Waterloo Park; county parking rules and a bank clear of boats and Waterloo Falls need confirmation. |

## Aerial inspection and pin verification

Every added parking and fishing coordinate was inspected on centered Oregon Statewide Imagery Program 2024 aerial images using the returned export extent metadata, then re-checked on tight 120-meter crops centered directly on each final pin. Esri World Imagery was viewed only to locate sites prior to exporting the Oregon 2024 images:

- **Sunnyside Park Pond:** Parking (`44.429646, -122.609169`) lands on the striped paved lot immediately south of Quartzville Drive; fishing (`44.428514, -122.609327`) lands at the shore connection of the wooden west-shore pond dock, separate from Foster Reservoir.
- **Thompson's Mills State Heritage Site:** Parking (`44.460149, -123.081625`) lands on the paved and gravel visitor lot north of Boston Mill Drive; fishing (`44.460198, -123.081190`) lands on the level mowed grass edge west of the millrace.
- **Adair Pond:** Parking (`44.669179, -123.220608`) lands on paved visitor stalls at the Oregon Department of Fish and Wildlife (ODFW) South Willamette District Office; fishing (`44.667068, -123.219071`) lands on the accessible east-cove fishing platform and shelter. Oregon Parklands (`OBJECTID 22733`) maps the parcel under ODFW ownership with 75 off-street parking spaces, developed water access, and soft-surface trails; visitors should check posted signs for the E.E. Wilson Wildlife Area parking permit.
- **Corvallis Shawala Point:** Parking (`44.558325, -123.262315`) lands on the curved paved Riverfront lot north of the Highway 34 bridge. The fishing pin is withheld because trees cover the slope below the overlook.
- **Brownsville Pioneer Park:** Parking (`44.392601, -122.988256`) lands on the central park parking lane. The fishing pin is withheld because aerial inspection showed the bright gravel bar sits across the river channel and the open east lawn borders nearby outbuildings whose parcel boundary needs checking.
- **Philomath Marys River Park:** Parking (`44.535560, -123.371117`, 129.5 min by non-live OSRM road estimate) lands on the gravel parking lane east of the picnic shelter and playground, corroborated by Oregon Parklands (`OBJECTID 454`, City of Philomath, off-street parking enabled). The fishing pin is withheld and `walk.minutes` stays `null` pending live city park rules confirmation.
- **Bowers Rock, Simpson Park, Avery Park, and Claude Cox Ramp:** Oregon State Parks boundary, Oregon Parklands (`OBJECTID 21773`), and OPRD access-point (`OBJECTID 1063`) inventories establish Bowers Rock State Park and its general-area coordinate (`44.6334, -123.1389`); overview aerials confirmed the undeveloped ponds at Bowers Rock, the rail-bordered oxbow lakes at Simpson Park, dense Marys River canopy at Avery Park, and the wooded South Santiam shoreline above Waterloo Falls near Claude Cox Ramp.

## Stocking, regulations, and advisories

- **Sunnyside Park Pond stocking:** Live ODFW printable schedules list eight spring deliveries in 2026 and eight in 2027 (early February through late May), each releasing 1,000 to 1,100 legal-size rainbow trout plus 40 trophy rainbow trout. All 32 events are stored as `scheduled` with distinct `deliveryId` values separating same-week legal and trophy lots (and no hatchery key).
- **Regulations and scheduled closures:** Adair Pond follows dedicated Willamette Zone warmwater limits (`1` bass, `10` crappie, and `2` channel catfish per day, no minimum length). Calapooia River follows standard Willamette Zone stream rules (trout open May 22 through October 31; stream bass follows open trout, salmon, or steelhead seasons). Both `thompsons-mill-calapooia-bank` and `brownsville-pioneer-park-calapooia-bank` carry `scheduledClosures` for `2026-11-01` through `2027-05-21`, and Thompson's Mills also carries the New Year's Day (`2027-01-01`) park closure. Marys River is open year-round for trout (harvest May 22 through October 31, two per day, eight-inch minimum; catch-and-release otherwise). Mainstem Willamette River is open year-round for smallmouth bass.
- **Water quality:** Live Oregon Health Authority (OHA) fish-consumption and harmful algal bloom records checked on December 28 show no active bloom advisory in Benton or Linn county target waters (Foster Lake and Green Peter Lake are below the human recreation guideline). Mainstem Willamette River listings (`corvallis-shawala-point-bank` and `bowers-rock-state-park-bank`) carry the standing Willamette River resident-fish mercury caution. All eight other new listings (including `south-santiam-claude-cox-ramp-bank`) cite both fish-consumption and harmful algal bloom records under `category: "combined"`. All new water-quality review dates sit at January 11, 2027 (14 days out).

## Boat-launch checklist

- **Claude Cox Day Use Ramp (South Santiam River):** West side shows a paved lot north of Gross Street bridge; dry bank footing clear of boats and Waterloo Falls needs confirmation (`south-santiam-claude-cox-ramp-bank`, added inactive). East side is steep, wooded, and lacks a verified public lot or route.
- **Freeway Lakes ramp (Three Lakes Road):** East side off Three Lakes Road is already covered by `freeway-lakes-east-park-bank`, serving both the east and middle lakes. West lake lies across Interstate 5 with no public parking lot.
- **Edgewater County Marina (Foster Lake):** Slip and marina side is excluded because no separate public bank-fishing area is confirmed. Adjacent public shoreline is covered by `south-santiam-andrew-wiley-park-bank` and `foster-reservoir-gedney-creek-bank`.
- **Oregon 226 Bridge (Crabtree Creek):** Oregon 2024 aerial imagery shows a two-lane highway bridge with no boat ramp or developed public parking lot. Both the north/west and south/east sides show steep vegetated riprap shoulders, with private pasture or a driveway southeast of the crossing (`excluded`).

## Non-added candidates and road screening

All forty-three candidate coordinates in the road-screen run (`35` inside 150 minutes and `8` outside) are reconciled in `data/coverage-expansion-2026-12-28-corvallis-albany-linn.json` (`screenedCandidates`):

- **Added (`10`):** The 10 Oregon listings summarized above (with all 10 final parking or general-area coordinates verified in `borderCheck`).
- **Matched existing (`2`):** Freeway Lakes Middle and West Lakes match `freeway-lakes-east-park-bank`, and Cox Creek Pond (`44.633, -123.08`, where 2024 aerial imagery shows commercial buildings rather than a pond) resolves to `timber-linn-lake-north-bank`, the Timber-Linn Park section where Cox Creek allows year-round trout fishing.
- **Excluded in this pass (`9`):** Talking Water Gardens (engineered wastewater treatment wetland prohibiting fishing), Edgewater County Marina (boat slips with no separate public bank area), Oregon 226 Bridge on Crabtree Creek (no ramp or public parking lot on 2024 aerial imagery), Marys River Natural Area (City of Corvallis nature-walk boardwalk with no fishing designation), and five OPRD Willamette River Greenway centroid or unverified road-entrance points (`Kiger Island Landing`, `Truax Island Access`, `Half Moon Bend Landing`, `Riverside Landing`, and `Tripp Greenway`).
- **Reconciled to prior audit entries (`14`):** Eleven prior exclusions (`River Bend County Park`, `Old River Road Access`, `Bundy Road Bridge`, `Calapooia River river mile 48`, `Black Dog Landing`, `Spring Hill Greenway parcel`, `Sidney Access`, `American Bottom Landing`, `Sam Daws Landing`, `Hoacum Island Landing`, and `Halsey`), one prior deferred entry (`Corvallis North Riverfront Park boat and shore margins`), one prior unresolved entry (`Monroe City Park Launch`), and one existing catalog match (`harrisburg-riverfront-park-bank`).
- **Outside 150-minute range (`8`):** Buckskin Mary Landing (`152.5` min, also boat-in only), Cascadia State Park (`155.3` min), Billings Park (`156.7` min), Marys River at Harris Road Bridge (`157.6` min), Below Green Peter Dam (`158.1` min), Thistle Creek Ramp (`167.2` min), Whitcomb Creek County Park (`178.3` min), and McDowell Creek County Park (`179.5` min).

Updated running totals in `data/coverage-audit.json` now hold `1,530` records (`566` added, `164` existing, `406` excluded, `155` deferred, `126` outside-range, `94` unresolved, and `19` duplicate), preserving all seven historical summary keys inside `counts` and prior `sourceUrls` on updated entries.

## Source limitations

Direct Linn County Parks pages returned HTTP 403 on December 28, 2026; Sunnyside Park Pond therefore relies on live Oregon State Marine Board status confirming Sunnyside County Park open, live ODFW fishing and stocking records, and centered 2024 state aerial imagery, with county fee confirmation flagged in `unknowns`. Direct City of Philomath park pages also returned HTTP 403, so Marys River Park stays inactive with `walk.minutes: null` until city rules and current closure notices can be checked live.
