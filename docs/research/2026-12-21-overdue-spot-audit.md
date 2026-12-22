# Overdue-spot audit, December 21, 2026: part 1

## Contents

- [Scope](#scope)
- [Changed availability](#changed-availability)
- [Corrected map points](#corrected-map-points)
- [Closures and notices with dates](#closures-and-notices-with-dates)
- [Rules, prospects, and scores](#rules-prospects-and-scores)
- [Unresolved spots](#unresolved-spots)
- [Sources that could not be read](#sources-that-could-not-be-read)
- [Shared availability proposal](#shared-availability-proposal)

## Scope

The review backlog check listed 403 spots on December 21. Each had an availability, stocking, or water-quality review that was due or had no date, or an earlier availability proposal the live site did not hold. This part covers 96 of them: 45 in Washington and 51 in Oregon. The [audit ledger](../../data/research-refresh-2026-12-21.json) gives the evidence, the image inspection, and the open questions for each one. **The audit is unfinished.** The other 307 spots still need review in part 2, and the ledger lists each one with what is holding it under `remainingListed`. Also, the 41 shared records in this part's proposal are not applied yet.

The Washington spots are on the East Fork and North Fork Lewis rivers, around Woodland and Ridgefield, and around Battle Ground, Camas, and Washougal. The Oregon spots are on the Willamette from Newberg to Salem, on the Yamhill, around Marion and Linn counties, at Devils Lake, and on Oregon Fishing Club properties.

| State | Changed | Unresolved | Verified unchanged |
| --- | --- | --- | --- |
| Washington | 26 | 19 | 0 |
| Oregon | 17 | 33 | 1 |

A spot is unresolved when an unconfirmed fact about its access, parking, or footing keeps it off the map. A spot closed by a confirmed notice counts as changed.

Every record has new review dates, because at least one source was read for each part of it.

## Changed availability

- **Mission Lake, unavailable.** [Oregon State Parks](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=99) closed the Mission Lake and Filbert Grove lots and trails at Willamette Mission State Park for flooding from December 20 through January 2. High water also covers the ramp to the dock. The record keeps the closure's dates and also stays unavailable by itself, so the end of the closure cannot reopen it. A review on January 3 checks that the lot is open and the ramp is dry. The lot is now mapped, and the dock has no fishing point until the ramp is confirmed dry.
- **Waterloo Park on the South Santiam, available again.** [Travel Oregon](https://traveloregon.com/things-to-do/outdoor-recreation/boating-jet-boating/waterloo-park/) lists fishing there and says the A-loop is open all year. Aerial images show a marked day-use lot and an open beach by the ramp, and both are now mapped. High water can cover the beach.
- **Holmes Road Park at Devils Lake, available again.** The city's park page describes the paved lot and wooden dock, the Marine Board reports the park open, and the aerial image matches. Both are now mapped.
- **Eight Willamette and Yamhill spots, unavailable until the river drops.** Water covers the only open bank at Rogers Landing, San Salvador Landing, Wheatland boat ramp, Spring Valley, Keizer Rapids, Spong's Landing, and Dayton Landing. At Lafayette Locks, the bank slopes from about 81 to 90 feet and the river was an estimated 85 to 92 feet. The next review is December 30, when the river is forecast to be lower.
- **Three East Fork Lewis banks, unavailable.** High water covers the gravel at Lewisville Park and may cover the bar at the upper Daybreak park. Both are due for review on December 30. The lower Daybreak bank was rebuilt in fall 2026, and no image or survey shows where it stays dry.
- **Two Forks, unavailable while the highway is closed.** [Clark County closed NW Pacific Highway](https://clark.wa.gov/public-works/mudslide-closes-nw-pacific-highway-northwest-la-center) from NW Bolen Street to NW Bratton Road on December 21 after a mudslide. NW Toenjes Road, the only road to the WDFW parking area, turns off inside that stretch. No dry place to fish on the wooded shore is confirmed either. The next review is December 23.
- **Washougal at Three Mile, unavailable until the river drops.** The gravel shelf is about half a foot above the river surface in the 2017 elevation survey, and the river was high on December 21. The next review is also December 30.
- **Washougal County Line launch, Washougal Steel Bridge, and the Goerig Park bank in Woodland, unavailable.** The rocks at County Line are bare only at low water, and winter water covers the foot of the steep bank at Goerig Park. Trees hide the bank at Steel Bridge, so no dry footing is confirmed there.

Publishing an availability record alone cannot reopen a spot closed for high water. Its access audit is unresolved, so the review that reopens it must also publish a corrected access audit, with the fishing point and the route confirmed.

Two spots keep their unavailable status with new evidence. Lucia Falls has a mapped lot and a rock bank outside the closed water. The bank has no fishing point, because the rock was pictured dry at 704 cubic feet per second and the river ran at 2,330 to 3,100 on December 20 and 21. Wennerberg Park in Carlton has a mapped lot, but no path to the river is confirmed.

## Corrected map points

The review moved, added, or removed a parking or fishing point at 45 spots. Eleven lost their fishing point because no dry place to stand, or no safe way to it, is confirmed there. These saved points would have sent a visitor to the wrong place:

- **Devils Lake East Day Use:** the fishing point was on a private lawn. It is now on the public dock.
- **Silverton Reservoir:** the parking point was among private homes, about 170 meters from the city's lot. It is now in the lot.
- **Lafayette Locks:** the parking point was in the yard of a house. It is now in the gravel lot at the end of Locks Road.
- **Wheatland Ferry:** both points were on the ferry road and landing. Parking now marks the state park boat ramp lot to the north. The fishing point is off the map until the river uncovers the gravel.
- **Dayton Landing:** both points were by the footbridge, about 160 meters from the boat ramp. Parking now marks the ramp end of the lot. The fishing point is off the map until the river uncovers the landing.
- **Paradise Point:** the parking and fishing points moved into the day-use lot and onto the beach.
- **Hathaway Park:** the fishing point was in the river and is now on the bank. The parking point moved from the street side of the park to the paved lower lot by the boat ramp.

Several points that had been withheld are now supported by images and manager pages, including parking at Ediger Landing and Spong's Landing, and both parking and fishing at Minto-Brown Island Park. The Lewis River hatchery walk-in bank gained a fishing point.

River spots were settled by numbers. For 46 spots, the ledger's `checks.waterLevel` gives the ground elevation, the nearest gauge's December 21 reading, and the datum, or says which of those is unknown. The rule also covers lakes and reservoirs whose level follows a river or a dam. All 29 available spots it covers (26 on rivers, the Minto-Brown dock, Foster Reservoir at Sunnyside, and Silverton Reservoir) also have `checks.waterMargin`, which gives the ground's height above the water in feet, as a lower bound, or names the dock shown above it. A spot without either is unavailable. Rogers Landing's aerial is from September 16, 2025, at low water, so it cannot show whether the beach is dry in winter.

## Closures and notices with dates

- **East Fork Lewis River:** state rules close all fishing from March 16 through May 28, 2027, and from July 16 through September 15, 2027. Nine banks carry both closures.
- **Washougal River:** six lower-river banks carry a closure from March 16 through April 15, 2027. Steel Bridge and the club property carry one from March 16 through May 28.
- **Two Forks:** the county expected NW Pacific Highway to stay closed throughout December 21. Its notice still listed the closure late that evening and gave no reopening time.
- **Round Lake and Lacamas Lake:** [Camas closed the trails at Round Lake Dam](https://www.cityofcamas.us/parksrec/page/round-lake-dam-trail-closure-122126) on December 21 because of high water. Three spots there stay off until an open trail and dry ground are confirmed.
- **Danger Park:** the restoration partner keeps the park and its river access closed through the winter of 2027.

## Rules, prospects, and scores

Limits, methods, and seasons follow the [Oregon regulations for 2027](https://myodfw.com/articles/regulation-updates), the current Washington rules, and each state's emergency notices.

The Willamette at Salem was at 16.4 feet on December 21, and the [National Weather Service forecast](https://api.water.noaa.gov/nwps/v1/gauges/SLMO3/stageflow/forecast) falls to about 13 feet by December 27. Nine Willamette spots between Newberg and Salem carry a prospects score of 3 from December 21 through December 28 because high, cold water slows bass and panfish.

Prospects drop on the East Fork Lewis, where hatchery steelhead planting ended, and in winter on the upper Washougal banks. Room scores drop where the images show one small opening, such as at Mission Lake, Minto-Brown, San Salvador, and Keizer Rapids.

The stocking pages and plant data showed no new plant for these waters. The saved text for Battle Ground Lake, Horseshoe Lake, Kress Lake, Lacamas Lake, and Lake Merwin agrees with those lakes' rows in the state's 2026 stocking plan. Some windows from earlier in 2026 have no scheduled event: the spring trout rows at Battle Ground, Horseshoe, Kress, and Lacamas, and the March and October kokanee rows at Merwin. Part 2 stores them, because [draft pull request #19](https://github.com/thisnameissoclever/bank-and-bend/pull/19) changes how plan rows are stored.

The Oregon Fishing Club says it stocks its lakes and ponds two or three times a year and gives no dates. Its dues are $210 a quarter, up from the $200 in the records.

## Unresolved spots

All 52 are unavailable on the map. The ledger lists the open questions for each.

- **Club properties, 21 spots:** the member entrance, parking, and permitted bank are unknown.
- **Lucia Falls:** no source confirms dry, safe footing on the rock bank at winter river levels.
- **East Fork county yard and Bjur Road:** visitor parking and a path through the restored channels are unconfirmed.
- **C.D. Hale Road:** no source shows where a bank angler may park.
- **Moulton Falls:** no safe path to the river is confirmed outside the closed water.
- **Yale Bridge stairs on Lake Merwin:** PacifiCorp has not said whether fishing is allowed from the landing.
- **Lacamas Heritage Park, Leadbetter launch, and Round Lake:** dry ground or an open trail is unconfirmed after the December 21 high water.
- **Washougal at Three Mile, County Line, and Steel Bridge, and the Goerig Park bank:** dry footing at winter river levels is unconfirmed.
- **Lewisville Park and the upper and lower Daybreak banks:** dry footing is unconfirmed until the river drops or a new image shows the rebuilt bank.
- **Two Forks:** the reopening date of NW Pacific Highway and dry footing on the wooded shore are unknown.
- **Rogers Landing, San Salvador Landing, Wheatland boat ramp, Spong's Landing, Keizer Rapids, Spring Valley, Dayton Landing, and Lafayette Locks:** the river level that uncovers a dry place to fish is unknown or not yet reached.
- **Lower Lacamas Creek:** it is closed until May 29, 2027, and no path down to the water has been found.
- **Wennerberg Park:** no path from the lot to a dry place on the bank is confirmed.
- **Joe Dancer Park:** a flood collapsed the old ramp, and no safe path to the river has been found.
- **Walling Pond:** barriers block the old lot, and the owner's permission is unconfirmed.
- **Mission Lake:** the lot must reopen, and the ramp to the dock must be dry.
- **Lewis Creek Park on Foster Reservoir:** it is unknown whether the lot is open while the launch is closed for low water, and no safe path to the lowered water is confirmed.

## Sources that could not be read

The ledger lists each failed request, its result, and the alternatives tried. The ones that affect a conclusion are:

- `oregonfishingclub.com` answered scripted requests with HTTP 403. The test browser then read its home, questions, map, and property pages normally, so the club records are current.
- Linn County's park pages returned HTTP 403. The state boating list and the Marine Board's access report supplied ownership, parking, and current status.
- The City of Woodland's pages returned HTTP 403. The state lake page, county parcel records, and Estuary Partnership pages supplied access.
- Marion County's Spong's Landing page returned HTTP 401. Its text in a search index says the park is open all year with a $5 pass.
- The county's Big Eddy page returned HTTP 404. The City of Washougal and Oregon Discovery pages supplied access.

## Shared availability proposal

The [availability proposal](../../data/availability-proposals-2026-12-22.json) holds 41 records with the revisions read on December 21, when the global revision was 418. It covers every reviewed spot that has a saved shared record, including those with only new dates. The proposal takes the next free date because a file dated December 21 was already applied and the command accepts one file per date. Each record's own `checkedAt` gives the research date.

The other 55 reviewed spots have no saved shared record. Their results take effect when `data/spots.json` is deployed.

Of the 145 earlier proposal records still open, 38 belong to spots in this part. This proposal replaces 12, and the published file replaces 26. No shared record was written during this review.
