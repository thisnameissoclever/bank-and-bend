---
title: Fishing access inventory
type: guide
created: 2026-11-02
updated: 2026-12-27
sources:
  - code: tests/model.test.ts
verified_at: 698e6cb
---

# Fishing access inventory

## Contents

- [Geographic scope](#geographic-scope)
- [How to find omissions](#how-to-find-omissions)
- [How to decide inclusion](#how-to-decide-inclusion)
- [Evidence and maintenance](#evidence-and-maintenance)

## Geographic scope

The December 22, 2026 expansion applied the November 15 method outward from the 487-location catalog across an approximate ten-mile planar buffer around its convex hull, plus interior gaps inside Washington and Oregon within the prior 44 to 48 degrees north and 125 to 120 degrees west bounds. On December 23, 2026, a permanent southward expansion lowered the southern marker latitude bound to 43.8 degrees north in `tests/model.test.ts` to cover a 15-mile radius around Eugene and Springfield and the Willamette River corridor north through Harrisburg to Peoria Park, keeping the 150-minute drive filter limit unchanged. On December 26, 2026, a permanent expansion searched a 20-mile circle around Salem without changing the marker bounds or the drive filter. The November 15 baseline expansion, the December 22 outward expansion, the December 22 interior coverage-gaps review, the December 23 Eugene, Springfield, and Harrisburg expansion, and the December 26 Salem expansion are recorded in `data/coverage-expansion-2026-11-15.json`, `data/coverage-expansion-2026-12-22.json`, `data/coverage-omissions-2026-12-22.json`, `data/coverage-expansion-2026-12-23.json`, and `data/coverage-expansion-2026-12-26.json`. Coverage spans public and paid lake, pond, reservoir, and river access screened with non-live Vancouver city-center Open Source Routing Machine (OSRM) estimates through 150 minutes (roughly 2 to 2.5 hours by road for outer additions), leaving verified adjacent casting positions unclipped while requiring individual evidence that each facility permits bank fishing.

The inventory covers Washington and Oregon fishing access around northwest Vancouver. Review every named candidate that can plausibly be reached within 90 minutes, then retain useful outer candidates through the expanded 150-minute screening range. A road route without traffic is a screening estimate. The displayed planning range includes ordinary approach time; congestion, weather and road closures can extend it. Use the fishing position and its lawful parking route as the unit of comparison. Separate accesses on one lake or river can differ substantially in available bank, crowding, current and walking distance. Merge aliases for the same access. Keep the existing spot ID when correcting its name or research.

## How to find omissions

Compare the current map against these inventories in every travel direction:

- Washington Department of Fish and Wildlife lake, river, hatchery and water-access lists, including the agency's geographic access dataset.
- Oregon Department of Fish and Wildlife fishing-location lists and the Marine Board's geographic boating-access dataset.
- County and municipal park inventories, port recreation properties, state parks, federal recreation sites, and utility-managed reservoir parks.
- Public water trails, designated fishing easements, and legitimate paid fishing or day-use properties. Review boat launches even when an agency describes only boating facilities. Check nearby shore openings and any lawful fishing from the launch itself. Record whether casting interferes with launching, retrieval or tied boats. A public ramp's presence supports an access lead; its manager's rules and visible shoreline determine the usable fishing position. After the first pass, compare all unmatched names and nearby coordinates against the researched records. Check alternate names and both sides of river crossings. Run a second search for each geographic gap. Record a decision for every plausible candidate instead of silently dropping an unfamiliar or lower-rated place.

## How to decide inclusion

First decide whether the evidence identifies a distinct shore fishery within the coverage area. A land manager naming the bank for fishing, or corroborated accounts tying bank fishing to a mapped access, can establish a general-area listing. Use a sourced location for the area marker. Then apply the access review to the recommendation and each directions button. A missing exact pin alone leaves that button unavailable. An unresolved right of entry or walking route keeps the listing inactive. A boating inventory alone establishes a launch; look for evidence of fishing from land at that particular access.

Apply the parking, route and standing-position requirements in `docs/ACCESS.md`. Include a supported land-fishing opportunity for trout, smallmouth bass, salmon, crappie or perch. Apply honest scores to access, fish prospects, physical room and water control. Missing recent catch reports alone do not make an established fishery unsuitable. A useful inference can support a rating; store null when no reasonable basis remains. Retain useful seasonal locations and temporarily closed locations with an inactive status and a specific reason. Exclude locations that require unauthorized entry, have no suitable retained target, require a boat for the supported fishing position, or fall outside the maintained travel range. Preserve a specific unresolved access question after pursuing available manager information, maps and alternate sources. An unresolved question does not establish a legal closure. A material unresolved parking, route or usable-bank question keeps the candidate inactive with coordinate navigation disabled until the access review supports it. Judge privacy primarily by the likelihood of being seen at the fishing position, considering screening, observer sightlines and ordinary visitor use. Physical separation is secondary. Describe current at the supported bank rather than labeling an entire river. Treat each previous rating explanation as a judgment to reconsider.

## Evidence and maintenance

The December 26, 2026 Salem expansion searched within 20 miles of the city. Two search passes produced 192 leads. Merging leads for the same place, then adding North Albany Park, four Marine Board launch points, five places from the state parks layer, and two banks in Minto-Brown Island Park, gave 137 decisions. No lead stays unresolved: 28 were added, 63 were excluded with the missing fact named, 32 were already on the map, 5 were duplicates, and 9 were outside the circle. The 28 Oregon additions, 25 active and 3 inactive, bring the catalog from 628 to 656 locations. Eight of the 25 are closed by dated notices: Filbert Grove for flooding; Porter Boone Park, Mill Creek Park in Aumsville, and David Sawyer Park in Turner for the trout release; and Nesmith, Mill Creek, Buell, and Upper Mill Creek BLM parks for the season and the trout release. The three inactive additions are Dallas City Park, Bluegill Lake, and Eola Bend. Twelve of the 28 came from the December 27 reviews: Aumsville Ponds, Porter Boone Park, the two Minto-Brown banks, Doaks Ferry Access, Luckiamute Paddle Access, Mill Creek Park in Aumsville, David Sawyer Park, Eola Bend, Lincoln Access, Bluegill Lake, and Luckiamute West Pond. Those reviews also activated 22 existing banks, including Walling Pond and Independence Sports Park. One of them, Mission Lake, is closed for flooding through January 2. Hall's Ferry came off the map. The one angler account found, from 2013, describes carp and little bank access, and no source names bank fishing there for an accepted species. Before it, 29 catalog locations sat inside the circle. Two more existing listings, Sheridan Pond and Lafayette Locks, sit just outside at 20.08 and 20.11 miles. [December 26 Salem coverage expansion](research/2026-12-26-salem-coverage-expansion.md), `data/coverage-expansion-2026-12-26.json`, [December 27 Lincoln Access and Bluegill Lake recheck](research/2026-12-27-lincoln-bluegill-recheck.md), and `data/coverage-followup-2026-12-27-lincoln-bluegill.json`.

The December 23, 2026 Eugene, Springfield, and Harrisburg expansion lowered the southern marker latitude bound from 44.0 to 43.8 degrees north in `tests/model.test.ts` and added 44 distinct Oregon accesses (35 across the 15-mile Eugene and Springfield union and 9 along the Harrisburg and Willamette River corridor north to Peoria Park), bringing the catalog from 584 to 628 locations. [December 23 Eugene, Springfield, and Harrisburg coverage expansion](research/2026-12-23-eugene-harrisburg-coverage-expansion.md) and `data/coverage-expansion-2026-12-23.json`.

The December 22, 2026 interior coverage-gaps review swept the 533-location convex hull with zero outward buffer and added 51 distinct accesses (14 in Washington and 37 in Oregon), bringing the catalog to 584 locations. [December 22 interior coverage-gaps review](research/2026-12-22-coverage-omissions.md) and `data/coverage-omissions-2026-12-22.json`.

The December 22, 2026 outward expansion added 46 distinct accesses (16 in Washington and 30 in Oregon) across an approximate ten-mile buffer around the 487-location envelope and interior gaps, bringing the catalog to 533 locations. [December 22 coverage expansion](research/2026-12-22-coverage-expansion.md) and `data/coverage-expansion-2026-12-22.json`.

The December 16 research refresh reconciled the baseline catalog and added newly mapped inactive general-area river fisheries in Washington and Oregon. [December 16 research refresh](research/2026-12-16-research-refresh.md)

The December 14 shore-fishing follow-up revisited 53 unresolved named leads and added 42 locations, including three researched separately in Oregon. That review brought the catalog to 482 locations, including Timber Linn Lake from the separate December 14 fishing and stocking review. The shore-fishing report explains which locations have directions and what would resolve the remaining access questions. [Shore-fishing coverage](research/2026-12-14-shore-fishing-coverage.md), [fishing and stocking review](research/2026-12-14-research-refresh.md)

The December 13 follow-up revisited the 47 Washington and 32 Oregon entries left open in the December 12 inventory. Use the state reports to see which banks were added, which match existing map entries, and what evidence is still missing for each open access question. [Washington access findings](research/2026-12-13-washington-access.md) and [Oregon access findings](research/2026-12-13-oregon-access.md)

[Research methodology](METHODOLOGY.md#expand-coverage) gives the search steps, [Sources](SOURCES.md#inventories-for-finding-places) lists the inventory services, and [Spot records and research files](DATA-MODEL.md#avoiding-duplicates) covers duplicate checks, the fields a new record needs, and the status words used in the ledger. The tests accept only Washington and Oregon spots with a marker between 43.8 and 48 degrees north and 125 and 120 degrees west, so an expansion beyond those limits needs a code and test change first.

`data/coverage-audit.json` records the latest candidate decisions and source inventories. Each mapped location retains its own evidence and scores in `data/spots.json`. Dated reports under `docs/research` preserve the inspected source revisions, route estimates and visual findings. On each expansion, read the previous inventory and recheck its exclusions or unresolved questions against current information. Add at least one useful new source class when available. Preserve saved scoring importance, filters, favorites, visits, ratings and comments. Research updates must not reseed personal records.
