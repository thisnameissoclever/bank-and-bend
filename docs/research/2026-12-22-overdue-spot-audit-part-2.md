# Overdue-spot audit, December 22, 2026: part 2

## Contents

- [Scope](#scope)
- [Changed availability](#changed-availability)
- [Checks of every available spot](#checks-of-every-available-spot)
- [Permission to fish](#permission-to-fish)
- [Corrected map points](#corrected-map-points)
- [Closures and notices with dates](#closures-and-notices-with-dates)
- [Rules, prospects, stocking, and scores](#rules-prospects-stocking-and-scores)
- [Unresolved spots](#unresolved-spots)
- [Sources that could not be read](#sources-that-could-not-be-read)
- [Shared availability proposal](#shared-availability-proposal)
- [Three later status reviews](#three-later-status-reviews)
- [Permission follow-up](#permission-follow-up)

## Scope

The review backlog check listed 403 spots on December 21. [Part 1](2026-12-21-overdue-spot-audit.md) covered 96. This part covers the other 307: 145 in Washington and 162 in Oregon. The [audit ledger](../../data/research-refresh-2026-12-22.json) gives the evidence, the image inspection, and the open questions for each one.

| State | Changed | Unresolved | Available now | Unavailable now |
| --- | --- | --- | --- | --- |
| Washington | 72 | 73 | 59 | 86 |
| Oregon | 76 | 86 | 64 | 98 |

A spot is unresolved when an unconfirmed fact about its access, parking, permission, or footing keeps it off the map. Three unresolved spots stay available, and their open questions are listed below. A spot closed by a confirmed notice counts as changed.

Every record has new review dates, with one exception. The website of Indian Springs Trout Farm no longer resolves, so the farm's fee and season sections keep their earlier dates.

## Changed availability

Eighty-four of the 307 spots changed status: 79 became unavailable and five became available. Twenty-five more spots outside this list became unavailable after the [checks of every available spot](#checks-of-every-available-spot).

**Now available**

- **Wallace Pond, north pier at Ray Road:** Lewis County lists the park and pond open year-round.
- **Skookumchuck Wildlife Area, downstream bank:** the state's directions lead to the mapped gravel lot, and a worn path reaches the river.
- **Offut Lake Resort:** the resort sells day passes and posts dock rules. The listing asks visitors to call ahead, because the dock-fishing price is not published.
- **Deschutes State Recreation Area, east bank:** Oregon State Parks keeps the day-use area open all year and allows fishing from the riverbank.
- **Anderson Park and Hawkins Park in Vernonia:** the city lists fishing at both.

**Unavailable until high water drops**

High rivers on December 21 covered the only open bank, or came close enough that no dry place to fish is confirmed. Most have a review date of December 30. The [high-water check](#high-water-check) turned off 36 more, 23 of them on this list.

- **Columbia and lower tidal rivers:** Marine Park east beach, Chinook Landing, Dalton Point, Mayger, Clatskanie City Park, Westport, and the Rosburg launch on the Grays.
- **Cowlitz, Toutle, Kalama, and Skookumchuck:** Wallace Bar, Tower Bridge, Haydu Park, and Rotary Riverside Park. At Haydu Park, the way to the gravel bar crosses a low channel that the river fills.
- **Sandy, Clackamas, and Eagle Creek:** Dodge Park, both McIver banks, Barton, Carver, Cross Park, Feldheimer, Riverside Park, and Eagle Fern.
- **Molalla, Willamette, and Tualatin:** Feyrer Park, Wagon Wheel Park, Maddax Woods, Burnside Park, Willamette Park, Mary S. Young, Powers Marine, Clackamette Cove, Swiftshore, Fields Bridge, River Run, Farmington, Eagle Landing, King City, and the 99W launch.
- **Hood River:** Punchbowl Falls Park.

**Unavailable because the lake is low**

- **Riffe Lake north shore:** Tacoma Power has said the area is usable down to a lake level of 735 feet. The lake was at 699 feet.
- **Hagg Lake at Sain Creek, the Dam Overlook, and the Elks area:** the lake was at 269.8 feet, about 34 feet below full. No safe way across the bare slope or lakebed is confirmed. The C Ramp and Eagle Point banks stay available, because a walk down open shore reaches the water. Both listings warn about soft mud.

**Unavailable for another reason**

- **Rooster Rock main beach:** the Columbia covers the beach, and all fishing there is closed from January 1 through April 30. The lagoon at the west end of the park stays available.
- **Frog Lake:** a snow station 3 miles away measured 34 inches on December 21.
- **Coldwater Lake:** still unavailable. A snow station about 4 miles away measured 39 inches on December 21.
- **Culvert hand launch on the Clackamas:** still unavailable. Trout is the only listed fish, and its season there is closed until May 22.
- **Parking not confirmed:** Hog Island, Greenleaf Lake, and three Columbia Slough launches (Columbia Boulevard, Simpson Street, and the headwaters).
- **Route or footing not confirmed:** Lions Pride Park, upper Elochoman, Ashes Lake, Mirror Pond, Tucker Park, Tualatin Community Park, and the Stark Street ramp.
- **Permission not confirmed or fishing banned:** see [Permission to fish](#permission-to-fish).

## Checks of every available spot

Five checks covered all 221 spots that were available in either state, including those outside this list. The ledger's `catalogChecks` section holds the results. After them, 169 spots are available.

- **Closed seasons, 221 spots:** one failed. The Culvert hand launch lists only trout, which is closed there until May 22. Anderson Park and Hawkins Park also list only trout, and hatchery steelhead, a sea-run rainbow trout, may be kept there until March 31.
- **Missing closure dates, 221 spots:** 22 spots had a future period when none of their listed fish may be kept and no scheduled closure for it. Each now has one. Five more spots that are off now also gained one, so they stay off on those dates if they reopen first.
- **High water, 159 spots:** `scripts/check-water-levels.ts` compares each place to stand on a river, tidal water, or connected lake with the highest water expected through December 29. Of these, 121 pass, 34 fall short, and four are unknown. It turned off 36 available spots, 23 on this list and 13 outside it. It moved 47 fishing points to higher ground, 34 on this list and 13 outside it. An earlier version of this check had already turned off Haydu Park, Clackamette Cove, and seven spots outside this list: Cedar Island, Social Security Hole, Mills Bridge, Klootchy Creek, Coweeman River Park, Two Rivers on Nestucca Bay, and Big Eddy on the Washougal.
- **Snow, 221 spots:** six are under deep snow and are unavailable until spring: Coldwater Lake, Mirror Lake, Lower Twin Lake, Kingsley Reservoir, and two shores of Timothy Lake. The snow analysis shows up to 15 inches at some lowland spots, but observers near them measured 7 inches or less, so those stay available.

### High-water check

The [methodology](../METHODOLOGY.md#check-the-place-to-stand-against-high-water) gives the rules. `data/water-checks.json` holds every reading, ground height, and result. A spot passes with at least 2 feet of margin when a gauge measures its own reach, and 3 feet where the level comes from another reach or river, or where the river falls more than 2 feet or passes a dam, weir, or falls before the gauge. Review dates cannot pass the end of the forecast, so 32 available spots now have an earlier one than before this audit.

These 32 spots turned off because the margin is too small. No higher open ground was found within about 15 meters on the same public bank. Heights are feet above the NAVD88 datum.

| Spot | Ground | Highest water | Margin | Required |
| --- | --- | --- | --- | --- |
| Beaver Boat Ramp dock | 13.5 | 12.9 | 0.6 | 3 |
| Blurock Landing: flushing-channel mouth bank | 14.9 | 13.7 | 1.2 | 2 |
| Cathlamet · Elochoman Marina outer dike bank | 13.7 | 12.9 | 0.8 | 2 |
| Cedaroak upstream bank | 21.0 | 19.9 | 1.1 | 2 |
| Columbia River · White-tail Trail refuge shore | 14.1 | 12.9 | 1.2 | 2 |
| Cowlitz River · Blue Creek public launch bank | 164.8 | 165.7 | -1.0 | 3 |
| Cowlitz River · Gerhart Gardens | 15.8 | 16.2 | -0.4 | 2 |
| Gilbert ramp Multnomah Channel bank | 13.3 | 13.9 | -0.7 | 2 |
| Hartman Pond · east shore | 33.8 | 32.5 | 1.3 | 3 |
| Hawkins Park Rock Creek bank | 614.1 | 612.0 | 2.0 | 3 |
| Kalama River · Beginners' Hole | 41.5 | 40.5 | 1.0 | 3 |
| Kalama River · Fisherman's Loop | 13.9 | 13.0 | 0.9 | 3 |
| Kalama River · Hand access | 47.7 | 46.0 | 1.7 | 3 |
| Kalama mouth · Sportsman's Club access | 14.3 | 13.0 | 1.3 | 3 |
| Klineline Pond | 47.2 | 49.9 | -2.8 | 3 |
| Lewis and Clark River · North Netul Landing bank | 11.7 | 12.6 | -0.9 | 3 |
| Lewis and Clark lower Sandy bank | 19.7 | 22.0 | -2.3 | 3 |
| Little Nestucca River · Refuge Highway 130 bank | 12.3 | 11.6 | 0.7 | 3 |
| Minto-Brown slough fishing platform | 125.1 | 125.9 | -0.8 | 3 |
| North Fork Lewis · Island ramp bank | 23.6 | 26.2 | -2.6 | 3 |
| North Fork Lewis · Lewis River Hatchery bank | 39.0 | 40.5 | -1.5 | 3 |
| North Santiam River · Stayton Riverfront Park east bank | 446.0 | 444.7 | 1.3 | 3 |
| Puget Island · Svensen Park beach and launch | 14.4 | 12.9 | 1.5 | 2 |
| Sandy River · Marmot recreation bank | 697.8 | 697.8 | -0.1 | 3 |
| Scholls Bridge bank | 124.4 | 125.8 | -1.4 | 3 |
| Toutle River · Harry Gardner / Gardner wildlife bank | 447.3 | 448.9 | -1.5 | 3 |
| Vancouver Lake: regional park west shore | 14.6 | 13.7 | 0.9 | 3 |
| Washougal River Greenway · bank near the footbridge | 20.0 | 20.0 | 0.0 | 3 |
| Willamette River · Buena Vista County Park bank | 170.0 | 168.6 | 1.4 | 3 |
| Willamette River · Ediger Landing west-bank beach | 102.4 | 105.3 | -2.9 | 3 |
| Willamette River · Rivervilla Park river beach | 20.9 | 19.9 | 1.0 | 2 |
| Willamette River · Sellwood Riverfront Park north bank | 19.8 | 19.9 | -0.1 | 2 |

Benson Lake, Hartman Pond, Trojan Pond, and Little Ash Lake stand higher than the river their check uses. Their highest water is the highest level a survey shows for the lake or pond itself.

Four more turned off because a height is unknown:

- **Raines Resort dock:** the floating dock is missing from a March 15, 2024 aerial image, and nothing shows how guests reach it at high water.
- **Brad Dawson platform on the Tillamook:** no source gives the height of its deck.
- **Silverton Reservoir pier:** the city's level readings do not state a datum.
- **Gnat Creek campground:** trees hide the bank, so there is no confirmed place to measure.

Mayfield Lake Park was already closed through January 1. Its bank is 1.0 foot above the highest lake level Tacoma Power allows, so it is now turned off and needs a higher place to stand before it reopens.

Sellwood, Rivervilla, and Cedaroak fall short partly because the check uses the higher of the two gauges on either side of them. High Rocks passes with a margin of 3.3 feet, because three lidar surveys put its pool at least 3.7 feet below the river at the gauge.

The file lists 50 available lakes and ponds that high water cannot reach, with the reason for each. Thirteen of them stay dry only at the water levels expected through December 29, because a larger flood could reach them. Each has a review by that date. Five connected spots were closed on the check date and have no result yet: Horsethief Lake, Haldeman Pond, Sturgeon Lake, Swift Forest Camp, and the Taidnapam fishing bridge. Each has a review on or before the day it reopens.

## Permission to fish

- **Hood River lower footbridge, paused on the live site on December 22.** Section 24 of [Port of Hood River Ordinance No. 30](https://www.portofhoodriver.com/files/34ae3c989/2026.OrdinanceNo30.ConductofPortProperty.NoCoverSheet.pdf) bans fishing on Port land east of the Hood River between Interstate 84 and Marina Beach, except where signs allow it. The mapped bank is inside that area. No sign that allows fishing there was found in the ordinance, on the Port's pages, or in the images. That search does not show that no such sign exists. The next review is February 15, 2027.
- **Other spots on Port of Hood River property.** The Hook and Nichols Basin are outside the section 24 area, and the Port names anglers among its waterfront users. Both stay available.
- **A lead at the Spit.** The west end of the pedestrian bridge is on the Spit, which the ordinance defines separately from the banned area. Bank fishing and legal parking there still need evidence, so it has no listing.
- **Three Metro properties.** [Metro Code chapter 10.03](https://ecode360.com/49319860) allows fishing only where a rule for the property designates it, and bans it beside boat launches and from boat docks. The Sauvie Island ferry ramp falls under that ban. For Broughton Beach and Chinook Landing, no designating rule was found, so permission was unconfirmed. The [permission follow-up](#permission-follow-up) settles both. Metro's number is 503-797-1700. Blue Lake and Oxbow stay as they were on this point, because their Metro pages name fishing. The code was read on ecode360.com, because the PDF on Metro’s own site returned HTTP 404.
- **Herman Creek lagoon.** The Port of Cascade Locks allows fishing only in areas it designates, and its page for the cove does not mention fishing.

## Corrected map points

The review moved, added, or removed a parking or fishing point at 189 spots. It moved 77 parking points and 107 fishing points, added 21 and 12, and removed 3 and 37. A removed fishing point means that no dry, permitted place to stand is confirmed there. These corrections matter most to a visitor:

- **Bethany Lake:** the fishing point was in the lake behind reeds. It moved 279 meters to an open landing beside the path.
- **Lewis and Clark on the Sandy:** the fishing point was in the river. The parking point was in a gravel lot that no source ties to the park. It moved 171 meters.
- **Bonnie Lure:** the parking point was in a neighbor's driveway.
- **Memorial Park in Wilsonville:** the parking point was on a playground.
- **Meadowbrook:** the parking point was in a county gravel yard.
- **Dibblee Beach:** the parking point was in a stockpile yard, 253 meters from the public parking.
- **Blackberry Beach:** the fishing point was on a wooded bluff. It moved 158 meters to the low shore.
- **Smith and Bybee canoe launch:** parking moved 553 meters, from the main lot to roadside spaces beside the launch path. The spot stays unavailable.
- **Rainier Riverfront Park:** the fishing point moved 289 meters to the park beach.
- **Skamokawa Vista, Feyrer Park, Cross Park, Knights Bridge, Milwaukie, Vernonia Lake, the Hook, Blue Lake, and Jones Beach:** a point moved more than 100 meters into the public lot, onto the public shore, or onto the dock.

Four names changed. Two paid docks on Black Lake lost the word "candidate." The Rainier beach is now "Rainier Riverfront Park beach," and Beaver Landing is now "Beaver Boat Ramp dock."

For 221 of the 307 spots, the ledger's `checks.waterLevel` compares the ground with the December water level. For 116 of them the script's results supply the text and the margin. The rest are review notes for spots that are off or that high water cannot reach.

## Closures and notices with dates

- **Millersylvania and Rainbow Falls state parks:** Washington State Parks closed both on December 21 because of a power outage and road closures, with no reopening date. [Pull request #21](https://github.com/thisnameissoclever/bank-and-bend/pull/21) published the Deep Lake closure. Both have a review date of December 23.
- **Chehalis, Newaukum, and Black rivers:** a state emergency rule closes them to all fishing until further notice.
- **Taidnapam and Mossyrock parks on Riffe Lake:** closed from December 20 through January 1. A November 5 satellite image shows the Cowlitz channel under the Taidnapam fishing bridge, and the river still carried 5,780 cubic feet per second on December 21. Both support reopening the bridge on January 2.
- **Sauvie Island Wildlife Area:** the Oak Island and Westside units are closed through April 15, and the Eastside Unit is closed through April 30.
- **Hicks Lake, Summit Lake, and Horsethief Lake:** closed to fishing until April 24, 2027.
- **Columbia near Sand Island:** closed to all fishing from January 1 through April 30. The rule booklet does not say whether this reaches the lagoon at Rooster Rock, and that listing tells visitors to ask the state first. If the state has not confirmed by December 29, the lagoon must turn off on January 1.
- **Little White Salmon and White Salmon rivers:** the mapped reaches are closed to fishing through May 28, 2027.
- **Klickitat River, three listed banks:** closed to salmon, trout, and steelhead through May 28, 2027.
- **Goose Lake in Skamania County:** the Forest Service lists it as closed for the winter, with no reopening date.
- **Upper Clackamas:** no fish may be kept. Trout must be released, and their season is closed until May 22.
- **Upper Nehalem:** nothing may be kept from April 1 through May 21, and fishing is closed from September 1 through November 30.
- **Lower Columbia salmon and steelhead:** closed from April 1 through May 15 at 14 listed banks that depend on them. At Tanner Creek, Chinook Landing, and Broughton Beach, the closure lasts through June 15. Three of the Washington banks also close in September.
- **Drano Lake:** closed on Wednesdays from April 14 through June 30.
- **Skookumchuck Wildlife Area and Rotary Riverside Park:** nothing may be kept from February 16 through March 31, and the river is closed from April 1 through May 28.
- **North Fork Lewis:** closed in May at the Cedar Creek launch, the Lewis Hatchery walk-in bank, and Merwin Hatchery. The Merwin Hatchery bank is also closed from November 1 through December 15.
- **Coweeman River Park:** closed from March 16 through May 28 and from September 1 through October 31.
- **Necanicum, two banks:** nothing listed may be kept from April 1 through May 21.
- **Grays, Toutle, Salmon Creek, and East Pond at Klineline:** closed from March 16 through May 28. The South Fork Toutle and the Elochoman are closed from March 16 through April 15.

## Rules, prospects, stocking, and scores

Limits, methods, and seasons follow the [Oregon regulations for 2027](https://myodfw.com/sites/default/files/2026-11/27_Fish_regs.pdf), the current Washington rules, and each state's emergency notices.

Short-term prospects fell from 4 to 3 at three lower Cowlitz banks and held at 4 upstream and on the Kalama. Bank counts from November 30 to December 13 were poor on both rivers: 64 anglers on the Cowlitz above Interstate 5 kept one coho, and the 21 surveyed on the Kalama kept nothing. Several Willamette and Molalla banks have a score of 3 through December 28 because of high, cold water. Monthly prospects changed at 50 spots, most of them on the Columbia, the Cowlitz, the Toutle, the Sandy, and the upper Nehalem.

The [state's 2026 stocking plan](https://wdfw.wa.gov/sites/default/files/publications/02693/wdfw02693.pdf) supplied 51 stocking windows on 31 accesses, including the part 1 lakes. Spearfish Lake gained two confirmed plants from December 16. The plan also names two waters with no listed spot, which are left for the next stocking run:

- **Swift Power Canal:** 10,500 catchable trout from April through July.
- **Swift Reservoir:** 36,000 trout in May.

Bank space changed at 43 spots, bank quality at 36, ease of access at 32, privacy and evidence at 13 each, water manageability at nine, and scenery at five. The images or the measured ground explain each change in the record.

## Unresolved spots

The ledger gives the open questions for each of the 159 spots. These three are available:

- **East Pond at Klineline:** Salmon Creek now flows through the pond, and it is unknown whether the pond rules or the creek rules apply. The listing uses the stricter creek closure from March 16 through May 28.
- **Covered Bridge on the Grays, north bank:** a September 17, 2026 guest column in the local newspaper gives the owner's permission. Only its opening lines can be read now.
- **Trojan Pond:** Portland General Electric keeps the pond and trails open all year with limited parking. It does not show where visitors may park while the entrance gate is closed. The Parks line at 503-464-8515 can answer that.

The other 156 are unavailable:

- **Dry ground, until the river drops:** Marine Park, Tower Bridge, Haydu Park, Wallace Bar, Rosburg, Rotary Riverside Park, Dalton Point, Chinook Landing, Dodge Park, both McIver banks, Barton, Carver, Cross Park, Feldheimer, Bonnie Lure, Eagle Fern, Riverside Park, Feyrer Park, Wagon Wheel Park, Willamette Park, Mary S. Young, Powers Marine, Clackamette Cove, Elk Rock, Swiftshore, Fields Bridge, River Run, Maddax Woods, Burnside Park, Farmington, Eagle Landing, King City, 99W, Punchbowl Falls Park, Mayger, Clatskanie City Park, and Westport.
- **Ground above high water:** the 23 spots on this list that the [high-water check](#high-water-check) turned off.
- **Low lake:** Hagg Lake at Sain Creek, the Dam Overlook, and the Elks area, and the Taidnapam North trail on Riffe Lake.
- **Club properties:** the member entrance, parking, and permitted bank are unknown at eight Oregon Fishing Club properties: Hartland Lake, the Clackamas, Eagle Creek #3, the Molalla, the Pudding, Twin Oaks Pond, Erickson Lakes and Pond, and Big Creek.
- **Permission or terms from an operator or owner:** Felida Moorage, Red Barn, Camp Kalama, Mahaffey's, Lake Mayfield Resort, Columbus Park, Salmon Shores, Black Lake Grocery, Riverbend on the Nisqually, West Sunny Sands, Indian Springs, Zeek Creek, Coal Creek Slough, Beacon Rock moorage, Bingen Marina Park, Herman Creek, Sauvie Island ferry ramp, Broughton Beach, Sportcraft Landing, Boones Ferry Landing, Lower Millennium on Oswego Lake, and Cook Park. The [permission follow-up](#permission-follow-up) settles permission for Broughton Beach and Lower Millennium.
- **Legal parking:** Hog Island, Toledo First Street, Prichard's, Schaefer County Park, Satterlund, Ahlberg Park, Greenleaf Lake, the Drano Lake and Wind River county launches, Revenue Bridge, the two Memaloose banks and the Riverside Trail beach on the upper Clackamas, Good's Bridge, Oak Grove, Timber Road bridge, Pittsburg, Big Eddy on the Nehalem, and the Columbia Slough launches at Columbia Boulevard, Airport Way, Simpson Street, and the headwaters.
- **Public access:** Olequa Crossing, Avery Park, The Dalles Dam north shore, and Skamokawa Creek at Vista Park.
- **A route to dry, open bank:** Vancouver Lake south launch, the Salmon Creek greenway, Kalama Falls Hatchery, Lions Pride Park, Abernathy Creek, Oakville, Fort Borst at the Chehalis, the Discovery Trail, Wilbur Parkins Park, Gate Road on the Black River, Kenneydell Park, Chambers Lake, Lake St. Clair east, the Lake Lawrence county shore, the Offutt Lake state ramp, upper Elochoman, the Deep River Oneida site, two Brooks Slough sites, Ashes Lake, three Klickitat banks, Big Cedars, Mirror Pond, Tucker Park, the Cedar Creek mouth, Oxbow's Coho shore, Tualatin Community Park, the Stark Street ramp, Scaponia Park, Smith and Bybee, and three Sauvie Island lakes.

## Sources that could not be read

The ledger lists each of the 92 failed requests, its result, and the alternatives tried. The ones that affect a conclusion are:

- Forest Service pages returned HTTP 403 to eight direct requests. Dated copies from a search service and other public pages supplied the closures and fees.
- The Indian Springs Trout Farm website no longer resolves. No other source gives its fees or season.
- The guest column on the Covered Bridge owner's permission is behind a subscription.
- The Metro Code PDF on Metro's site returned HTTP 404. Chapter 10.03 was read on [ecode360.com](https://ecode360.com/49319860).
- Tacoma Power's 2017 fact sheet on the Riffe Lake fishing bridge returned HTTP 404. A search result quoted it as saying the bridge would be hard to use at a low lake. Satellite images from fall 2026 show the river channel under the bridge.
- The Port of Cascade Locks page for Blackberry Beach returned HTTP 404. Two other Port pages recommend the beach for fishing.
- `oregonfishingclub.com` refused scripted requests. The test browser read its home, questions, map, and property pages on December 21.

## Shared availability proposal

The [availability proposal](../../data/availability-proposals-2026-12-23.json) holds 131 records with the revisions read on December 22, when the global revision was 460. It covers the 104 reviewed spots that have a saved shared record, including those with only new dates. The other 27 are outside the list: nine turn a spot off, 16 only bring a review forward, and two correct a reason, at Rood Bridge Park and Mayfield Lake Park. The proposal takes the next free date because a file dated December 22 was already applied and the command accepts one file per date. Each record's own `checkedAt` gives the research date.

One shared record was written during this review. The Hood River lower footbridge was paused at 1:51 a.m. Pacific on December 22, and its revision went from 2 to 3. The proposal holds the same record at revision 3.

The other 203 reviewed spots, and 16 of the 25 outside spots that turned off, have no saved shared record. Their results take effect when `data/spots.json` is deployed. Deep Lake is one of them and keeps the closure that pull request #21 published.

Of the 145 earlier proposal records still open at the start of the audit, part 1 covered 38. This part covers the other 107: the proposal replaces 41, and the published file replaces 66.

## Three later status reviews

The backlog check still listed three spots outside this audit after it was published, because their status summaries dated from November 5. All three were reviewed on December 22 and stay available. The counts above leave them out, and the ledger's `followUp` section holds their records.

- **Independence Riverview Park:** the January 1 closing date is removed. [Voters passed the parks fee](https://www.ci.independence.or.us/community-services-and-parks-fee-officially-passes/), and the city expects [its first revenue in January](https://www.ci.independence.or.us/volunteers-help-prepare-parks-for-reopening/). The council backed keeping Riverview Park open. The city's [closure page](https://www.ci.independence.or.us/closure-faq/), last updated in August, still gives December 31 as the end date. The next review is December 29.
- **Merwin Park:** same status. Winter hours run through March 31. [Parking costs $2](https://www.pacificorp.com/community/recreation/washington/lewis-river-fees.html) on Fridays, Saturdays, Sundays, and holidays from Memorial Day weekend through September 15.
- **Rainbow Trout Farm:** same status. It opens on weekends only in January and February. Its stocking review found no delivery dates.

The [second availability proposal](../../data/availability-proposals-2026-12-24.json) holds these three records at revision 2, read on December 22 when the global revision was 590. The live site still closes Independence on January 1 until it is applied.

## Permission follow-up

- **Broughton Beach is available again.** Metro’s code allows fishing only in designated places, but no rule names a fishing place at any Metro park, and Metro promotes the ramp beside the beach for fishing access. The new fishing point is 3.3 feet above the highest water expected through December 29.
- **Chinook Landing stays off because of high water.** Metro lists the park among its ramps for fishing access.
- **The Sauvie Island ferry ramp stays off.** Metro bans fishing beside the launch and from the dock, and no other public place to fish is confirmed there.
- **The Covered Bridge north bank stays available.** A 2021 visitor guide from the local newspaper also says the private land there is open to the public for fishing.
- **Lower Millennium on Oswego Lake stays off because the lake is low.** Fishing from its steps is allowed: the city [recorded 253 fishing visits there](https://www.ci.oswego.or.us/sites/default/files/fileattachments/10.21.2025%20-%20Report%20on%20Lake%20Access%20at%20Lower%20Millennium%20Plaza%20Park%20for%20Summer%202025.pdf) in summer 2025. The lake was [lowered 10 feet for repairs](https://lakeoswegoreview.com/2026/11/09/what-goes-down-during-the-oswego-lake-drawdown) and should be full again by April.
- **USGS links:** 81 links now open each gauge’s page, because the service they used [shuts off on February 22, 2027](https://waterdata.usgs.gov/blog/wdfn-waterservices-degradation/).
