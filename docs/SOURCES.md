---
title: Sources
type: reference
created: 2026-12-19
updated: 2027-01-01
sources:
  - code: scripts/research-sources.py
verified_at: 698e6cb
---

# Sources

Where Bank & Bend research gets its facts, what each source can establish, and how to query it. The lists are starting points drawn from the sources already cited in `data/spots.json` and the dated ledgers. Add a better source when you find one and record what it contributed.

## Contents

- [How much to trust a source](#how-much-to-trust-a-source)
- [Fishing rules and closures](#fishing-rules-and-closures)
- [Stocking](#stocking)
- [Catch evidence](#catch-evidence)
- [Access, closures, and land managers](#access-closures-and-land-managers)
- [Inventories for finding places](#inventories-for-finding-places)
- [Imagery and maps](#imagery-and-maps)
- [Water quality and fish consumption](#water-quality-and-fish-consumption)
- [River flow](#river-flow)
- [Secondary sources](#secondary-sources)
- [Retrieval notes](#retrieval-notes)
- [Stale, partial, or conflicting information](#stale-partial-or-conflicting-information)

## How much to trust a source

| Source class | Establishes | Cannot establish alone |
| --- | --- | --- |
| The issuing authority: the fish and wildlife agency for rules and stocking, the land manager for access, the health authority for advisories | The rule, notice, delivery, or advisory it issued, as of its date | Conditions at a specific bank, or that nothing changed after its date |
| Agency data services and geographic layers | That a facility, water, or record exists and where the agency maps it | Permission to fish from the bank beside a mapped point |
| Imagery and ground photographs | Physical layout on the capture date: lots, paths, slopes, shoreline | Legal status of a path, or current conditions |
| Operators of paid or private waters | Their own fees, hours, rules, and fishery management | Public delivery records |
| Anglers, guides, forums, and local reporting | That people fish a place, how, and when, on the report's date | Permission, legal parking, or current status |

Read the previous research as a set of judgments to check again.

## Fishing rules and closures

| Source | Use it for | Notes |
| --- | --- | --- |
| [WDFW emergency rules](https://wdfw.wa.gov/fishing/regulations/emergency-rules) | Current Washington closures and openings that override the pamphlet | Check on every review. Read the order for the exact reach and dates. |
| [Washington Administrative Code chapter 220-312](https://app.leg.wa.gov/WAC/default.aspx?cite=220-312) | Permanent Washington season and reach rules. Earlier reviews cite section 220-312-030 most often, for southwest waters. | Cite the section. |
| [Washington rules on eRegulations](https://www.eregulations.com/washington/fishing) | A readable copy of the Washington pamphlet | Confirm against the code or an emergency rule when a closure depends on it. |
| [ODFW regulation updates](https://myodfw.com/articles/regulation-updates) | Current Oregon in-season changes by zone | Check on every review. |
| [Oregon rules on eRegulations](https://www.eregulations.com/oregon/fishing) | Oregon zone rules: Willamette, Northwest, Columbia River, Central | Zone exceptions list named waters and reaches. |
| [Oregon Administrative Rules](https://secure.sos.state.or.us/oard/) | The legal text behind an Oregon rule | Use when the pamphlet and an update disagree. |

A rule applies to a named reach. Confirm that the spot's bank lies inside the reach before applying it.

## Stocking

| Source | Use it for | How to query |
| --- | --- | --- |
| [WDFW Fish Plants data](https://data.wa.gov/resource/6fex-3r7d.json) | Completed Washington releases of every size, including fry and fingerlings | Open-data query interface. Filter with `$where` on `release_location`, `county`, `release_start_date`, `release_end_date`, or `release_year`. Sort with `$order` and raise `$limit`. Rows also give species, count, fish per pound, and hatchery. |
| [WDFW catchable trout reports](https://wdfw.wa.gov/fishing/reports/stocking/trout-plants/all) | Recent catchable deliveries with date, count, hatchery, and fish per pound | Omits smaller releases. One divided by fish per pound gives average pounds per fish. |
| [WDFW statewide stocking plan](https://wdfw.wa.gov/fishing/reports/stocking/statewide) | Planned annual allocations by water | Plans only. Use the plan for the year in question and read the year heading on each figure. |
| [ODFW stocking schedule](https://myodfw.com/fishing/species/trout/stocking-schedule) and its [printable view](https://myodfw.com/fishing/species/trout/stocking-schedule-print) | Planned Oregon stocking weeks, counts, and size classes | Query parameters: `field_planned_stocking_date_value` and `field_planned_stocking_date_end_value` for the date range, `field_waterbody_name_value_1` for the water, and `field_zone_value` for the zone or `All`. |
| [ODFW recreation report](https://myodfw.com/recreation-report) | Statements that a planned Oregon stocking was completed | Published weekly by zone. Match the water and the week. |

Use the [ODFW licensed fish propagators directory](https://www.dfw.state.or.us/fish/license_permits_apps/fish_propagation.asp) to identify operators. Use public operator pages for [private paid fishing](adr/0031-private-paid-fisheries.md) fees, access rules, and fishery information. A directory listing alone establishes no delivery.

Example queries that earlier reviews used:

```text
https://data.wa.gov/resource/6fex-3r7d.json?$where=release_location='HORSESHOE LK (COWL)'&$order=release_start_date DESC&$limit=50000
https://data.wa.gov/resource/6fex-3r7d.json?$where=release_start_date >= '2026-11-25T00:00:00'&$order=release_start_date DESC,:id&$limit=10000
https://data.wa.gov/resource/6fex-3r7d.json?$where=release_start_date >= '2026-11-25T00:00:00'&$select=count(*) as rows
https://myodfw.com/fishing/species/trout/stocking-schedule-print?field_planned_stocking_date_value=2026-11-01&field_planned_stocking_date_end_value=2026-12-31&field_waterbody_name_value_1=&field_zone_value=All
```

Query notes:

- Washington water names are abbreviated with a county tag, such as `LK SACAJAWEA (COWL)`. Find the exact `release_location` with a grouped query by county before filtering on it. Some rows have a blank county, so run one query for blank counties too.
- Confirm that a result is complete. Compare the returned rows with a `count(*)` query on the same filter.
- The Oregon schedule shows 50 rows per page. The printable view returns at most 500 rows (observed December 16, 2026), so earlier reviews queried it in two-month windows and added overlapping windows for weeks that cross a month boundary.
- Several Oregon waters share a name. Check the zone and district office on each row. See [Lessons learned](lessons-learned.md).

[Stocking](STOCKING.md) gives the rules for recording what these sources say.

## Catch evidence

| Source | Use it for | Limits |
| --- | --- | --- |
| [WDFW southwest creel reports](https://wdfw.wa.gov/fishing/reports/creel/southwest) | Weekly counts of bank and boat anglers and fish kept, by river section | Compare kept fish per surveyed bank angler, and note the sample size and survey dates. Boat catches give no bank rate. |
| [ODFW recreation report](https://myodfw.com/recreation-report) | Zone-level statements about recent fishing | General statements about a water, seldom about one bank. |
| Hatchery, fishway, and dam counts, such as the Tacoma Power Cowlitz fish report | Fish movement through a facility | Passage shows fish present in the river. Bites at the bank need catch evidence. |
| Agency species pages and lake profiles, such as [WDFW lowland lakes](https://wdfw.wa.gov/fishing/locations/lowland-lakes) | The usual seasonal pattern for a water | Typical conditions, undated. |

Check warmwater species with their own sources. A salmon survey says nothing about perch.

## Access, closures, and land managers

The land manager is the authority for hours, fees, gates, seasonal facility closures, construction, and whether bank fishing is allowed. Managers already cited include city and county parks departments, ports, [Washington State Parks alerts](https://parks.wa.gov/about/news-announcements/alerts), [Oregon State Parks](https://stateparks.oregon.gov/), the U.S. Forest Service, the National Park Service, the U.S. Fish and Wildlife Service, the Army Corps of Engineers, Metro, and the utilities that run reservoir parks: PacifiCorp, Tacoma Power, and Portland General Electric. [WDFW water access alerts](https://wdfw.wa.gov/places-to-go/alerts) cover state access sites.

For each access, find the manager's own page for that facility and look for:

- A current alert or closure notice, with its date.
- The facility's operating season and hours.
- Fees and required passes.
- A map that shows parking, paths, and the shoreline open to visitors.

Parcel and boundary layers show who owns land. The manager's rules and any easement decide whether the public may cross it. [Access](ACCESS.md) has the full evidence standard.

## Inventories for finding places

Coverage searches compare the catalog against these inventories. The saved copies and earlier decisions are in `data/coverage-audit.json` and the dated `data/coverage-*.json` files.

| Inventory | Service |
| --- | --- |
| WDFW water access sites | `https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/10` |
| WDFW major fishing areas | `https://geodataservices.wdfw.wa.gov/arcgis/rest/services/ApplicationServices/Major_Fishing_Area/MapServer/0` |
| WDFW lakes | `https://geodataservices.wdfw.wa.gov/arcgis/rest/services/ApplicationServices/FishWA_2014_AllLakes_PROD/MapServer/2` |
| WDFW shore fishing sites | `https://geodataservices.wdfw.wa.gov/arcgis/rest/services/FP_FishMaps/ShoreFishingSites/MapServer/0` |
| Washington Ecology public shoreline access | `https://gis.ecology.wa.gov/serverext/rest/services/GIS/CoastalAtlas/MapServer/40` |
| Oregon State Marine Board boating access sites | `https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Boating_Access_Sites_OA/FeatureServer/0` |
| Oregon shoreline access inventory | `https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Shoreline_Access_Inventory/FeatureServer/0` |

Each is an ArcGIS feature layer. Append `/query` with `where`, `outFields`, a bounding `geometry`, and `f=json`. Compare the returned row count with the layer's count for the same filter, and page with `resultOffset` when the layer limits a response.

Also search agency fishing-location lists, county and municipal park inventories, port recreation properties, state parks, federal recreation sites, utility reservoir parks, water-trail guides, land trusts, fishing easements, and paid fisheries. An inventory row is a lead. A boating inventory establishes a launch, and bank fishing there needs its own evidence.

## Imagery and maps

| Source | Use it for |
| --- | --- |
| Esri World Imagery export, `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export` | A centered aerial image of a lot, path, and bank. Request `bbox`, `bboxSR=4326`, `imageSR=4326`, `size`, and `format`. |
| [USGS NAIP imagery](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) | The same imagery the map's close zoom shows |
| Oregon statewide imagery, `https://imagery.oregonexplorer.info/arcgis/rest/services` | A second capture date for Oregon sites |
| Street-level and ground photographs | Slopes, gates, signs, and entrances that aerials hide |
| Manager, trail, and parcel maps | The lawful route and property lines |

The image service can adjust the extent you request. Read the returned extent before converting a pixel to a coordinate, and confirm the point on a second, centered image. Record the provider, the inspection date, and what tree cover or image age hides. [Coordinate inspection](ACCESS.md#coordinate-inspection) has the full procedure.

## Water quality and fish consumption

| Source | Use it for |
| --- | --- |
| [Washington Department of Health fish advisories](https://doh.wa.gov/community-and-environment/food/fish/advisories) | Washington meal limits by water and species, and statewide advice |
| [Washington toxic algae data](https://www.nwtoxicalgae.org/) | Lake toxin sample dates and results. `Data.aspx?SiteID=<n>` gives one lake's history. |
| County health departments | Local beach postings and algae advisories |
| [Oregon Health Authority fish advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/fishconsumption/pages/fishadvisories.aspx) | Oregon meal limits by reach, species, and consumer |
| [Oregon Health Authority algae advisories](https://www.oregon.gov/oha/ph/healthyenvironments/recreation/harmfulalgaeblooms/pages/blue-greenalgaeadvisories.aspx) | Current and lifted Oregon bloom advisories |

Record the sample date, publication date, and retrieval date separately. Check the current notice, later updates or lifts, and any published timeline for the same incident. Use the [water advisory review procedure](METHODOLOGY.md#review-water-advisories) to record what supports the display end date. An authority that reports no advisory is `none-reported`. A search that found no advisory is `none-found`. Missing testing is not an active advisory. [The October 27, 2026 advisory review](research/2026-10-27-advisories.md) shows the query paths behind map interfaces that fail.

## River flow

[USGS continuous values](https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous) return the level or discharge at a gauge. Ask `/items?f=json&monitoring_location_id=USGS-<gauge id>&parameter_code=00060&time=<start>/<end>&limit=10000`. Parameter `00065` is the level in feet. Without `limit` the service returns only 10 rows. When more rows exist, the answer has a `next` link. Without a key, USGS allows about 50 requests an hour, so name several gauges in one request, separated by commas.

> ⚠️ Do not use `waterservices.usgs.gov`, which earlier reviews cite. [USGS slows it on purpose](https://waterdata.usgs.gov/blog/wdfn-waterservices-degradation/) by 2 seconds a request from November 16, 2026, and by 10 seconds from January 11, 2027. It turns the service off on February 22, 2027.

A gauge reports flow at the gauge. Use it as context for water control and timing on that reach. Judge the current at the supported bank from the bank itself, as [Scoring](SCORING.md#factor-boundaries) describes. To suspend access, look for evidence of a closure or a physical barrier at the fishing position or parking-to-bank route. See [the high-water decision](adr/0012-no-automated-high-water-gate.md).

## Secondary sources

Angler reports, regional guides, fishing magazines, forums, water-trail guides, hiking sites, and local news are useful for learning that a bank is fished, which species people catch there, and how they reach it. Record the report's date and treat it as a lead for the facts only a manager or agency can establish. Corroborated accounts that tie bank fishing to a mapped access can support a general-area listing under [Coverage](COVERAGE.md#how-to-decide-inclusion).

Road screening for coverage uses a public routing service from a public city-center point. It estimates road time without traffic. Store the result only in the dated coverage ledger.

## Retrieval notes

- Earlier reviews used anonymous public requests. When a page asked for sign-in, they looked for the public data behind it or another source.
- Observed December 16, 2026, from anonymous HTTPS clients: `wdfw.wa.gov` and `doh.wa.gov` returned HTTP 403 to requests with full browser headers and HTTP 200 to a plain `Mozilla/5.0` user agent. The Fish Plants data service and the WDFW map services returned HTTP 200 throughout. Check with one request before assuming either result still holds.
- A successful fetch is not a completed check. Read the page for the claim, its date, and the reach or facility it covers.
- Reuse one retrieval for every spot it covers, and apply it only to the water, reach, access, period, and claim it supports.
- Record each failed request with its URL, the result, and the alternatives you tried.

## Stale, partial, or conflicting information

- Stale: when a source cannot be rechecked, keep the claim and its earlier checked date. Say in the ledger that the recheck failed.
- Partial: record what the source supports and name the rest in `limitation` or `unknowns`. Use `null` for a rating with no useful basis.
- Conflicting: prefer the issuing authority over a copy, the more specific source over the general one, and the more recent dated statement over the older. An emergency rule outranks the pamphlet. A manager's current notice outranks a brochure. When two authorities conflict and neither is clearly newer or more specific, leave the published status unchanged, state both findings in the spot's notes, and set a near review date.
- Absent: a search that found nothing is a result. Record the search, and remember that no record of stocking, catches, or an advisory is different from evidence that none exists.
