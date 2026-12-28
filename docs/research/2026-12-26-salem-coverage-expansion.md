# Salem 20-mile coverage expansion, December 26, 2026

## Contents

- [Scope and method](#scope-and-method)
- [Border cases](#border-cases)
- [Active additions](#active-additions)
- [Inactive Willamette, Santiam, and Luckiamute additions](#inactive-willamette-santiam-and-luckiamute-additions)
- [Inactive creek and lake additions](#inactive-creek-and-lake-additions)
- [Existing listings changed on December 27](#existing-listings-changed-on-december-27)
- [Benton County result](#benton-county-result)
- [Leads left off the map](#leads-left-off-the-map)
- [Fishing rules, stocking, and health advice](#fishing-rules-stocking-and-health-advice)
- [Source limits and open questions](#source-limits-and-open-questions)
- [Catalog integrity](#catalog-integrity)
- [December 27 access rejudgment](#december-27-access-rejudgment)
- [December 27 leftover-lead decisions](#december-27-leftover-lead-decisions)
- [December 27 remaining inactive review](#december-27-remaining-inactive-review)
- [December 27 latest imagery recheck](#december-27-latest-imagery-recheck)
- [December 27 Lincoln Access and Bluegill Lake recheck](#december-27-lincoln-access-and-bluegill-lake-recheck)

## Scope and method

This expansion covers a 20-mile circle around Salem, Oregon, centered on the U.S. Geological Survey place-name point at `44.9428975, -123.0350963`. The circle reaches into Marion, Polk, Yamhill, Linn, and Benton counties. The catalog already held 29 locations inside it. Two more existing listings sit just outside: Sheridan Pond at 20.08 miles and Lafayette Locks at 20.11 miles. The marker bounds and the 150-minute drive filter stayed the same.

A second review on December 27 added Aumsville Ponds, Porter Boone Park, and two banks in Minto-Brown Island Park. It activated 13 existing banks and two of the earlier additions, Grand Island Access and Palma Ciea Park. It took Hall's Ferry off the map and rewrote the reasons on seven inactive listings. Two later reviews the same day are described in [December 27 access rejudgment](#december-27-access-rejudgment) and [December 27 leftover-lead decisions](#december-27-leftover-lead-decisions), and a further review is in [December 27 remaining inactive review](#december-27-remaining-inactive-review). The totals below include all of them. The sections on inactive additions and changed listings describe the second review. Where sections differ, the last one gives the current status. The later status of Lincoln Access and Bluegill Lake is in [December 27 Lincoln Access and Bluegill Lake recheck](#december-27-lincoln-access-and-bluegill-lake-recheck).

Two search passes worked separately. Pass 1 started from state and federal inventories and produced 93 leads. Pass 2 started from land managers and walk-in banks and produced 99, for 192 pass leads in total. Many leads name the same place. Merging them, then adding North Albany Park, four Marine Board launch points (Luckiamute Paddle Access, the North Trailhead launch, Buena Vista Ferry Ramp, and a hand launch at Silver Falls State Park), and five places from the state parks layer (Simpson Park, Riverview Heights Park, Rivenes Park, Downtown Plaza in Woodburn, and Falls City High School), and the two Minto-Brown banks, gave 137 decisions:

| Decision | Count |
| --- | --- |
| Added to the map | 28 |
| Already on the map, including the two just outside | 32 |
| Excluded | 63 |
| Duplicate of an existing location | 5 |
| Outside the circle | 9 |

The 28 additions bring the catalog from 628 to 656 locations: 239 in Washington and 417 in Oregon. Twenty-four are active and four are inactive. Twenty-four access audits are `supported`, two are `unresolved`, and two are `blocked`.

Parking and bank pins were checked on Oregon state aerial imagery from summer 2024, on Esri World Imagery, or on both. Road estimates without live traffic from Vancouver city center ranged from 71 to 114 minutes, including 93 minutes for the Jefferson boat ramp. They served for screening only, and `driveMinutes` stays `null`. The [expansion ledger](../../data/coverage-expansion-2026-12-26.json) holds every decision, and the [coverage audit](../../data/coverage-audit.json) holds 106 of them. The other 31 are listings already on the map.

Seventeen older audit rows were updated to match. Three changed status: Pettit Reservoir from `deferred` to `excluded`, Goose Lake at Willamette Mission from `deferred` to `added`, and the Jefferson boat ramp from `excluded` to `added`. The Goose Lake and Jefferson rows now name their new listings. The other 14 kept their status. Eleven of those gained dated notes: San Salvador Landing, the Wallace Marine Park launch bank, Green's Bridge, the Santiam Rest Area west bank, the Stayton Bridge ramp bank, the Buell Miller ramp bank, the Sarah Helmick bank, the group of Mid-Willamette and Santiam rows already on the map, the group of 28 secondary launches and creek put-ins, the group of earlier Mid-Willamette open leads, and the group of seven West Metro and Yamhill parks and launches. Walling Pond and Independence Sports Park have rewritten reasons and more sources. Silverton Reservoir has a new city link.

## Border cases

The scope is a 20-mile straight-line circle. A road distance is at least as long as the straight line, so parking beyond 20 straight-line miles is outside. The check covered every candidate recorded from 19 through 21 miles. It also covered Heather Hollow and Kiwanis Park in McMinnville, which had no recorded distance, and the Silver Falls hand launch, whose parking is unknown in a park that crosses the 20-mile line.

Each distance runs from the Salem center to legal parking when a parking pin exists. Where parking is unknown, it runs to the recorded point, the park center, or the street beside the park. Road miles come from the public Open Source Routing Machine server, without live traffic. Each route ends at the nearest road the server can use. That road is about 1,480 feet from the Yamhill Landing point and about 2,690 feet from the Silver Falls hand launch point.

| Place | Decision | Point checked | Straight-line miles | Road miles |
| --- | --- | --- | --- | --- |
| Silver Creek · Silver Falls State Park | Added | Parking | 19.13 | 25.4 |
| Mill Creek · Mill Creek Park bank | Added | Recorded point | 19.25 | 23.9 |
| Mill Creek · Buell Park bank | Added | Parking | 19.54 | 22.1 |
| Mill Creek · Upper Mill Creek BLM Park bank | Added | Parking | 19.53 | 24.3 |
| Heather Hollow, McMinnville | Excluded | Park center | 19.59 | 29.5 |
| Scotts Mills County Park | Excluded | Recorded point | 19.34 | 23.6 |
| Abiqua Road Bridge, Abiqua Creek | Excluded | Recorded point | 19.01 | 24.3 |
| Highway 22 Bridge, Mill Creek | Excluded | Recorded point | 19.50 | 21.7 |
| Kiwanis Park, McMinnville | Excluded | Park center | 19.62 | 24.7 |
| Yamhill Landing | Excluded | Recorded point | 19.08 | 21.7 |
| State Greenway parcel W26 | Excluded | Recorded point | 19.46 | 24.0 |
| Fay Wilson Memorial Park, Falls City | Outside the circle | Recorded point | 20.34 | 25.3 |
| Adair County Park | Outside the circle | Recorded point | 20.50 | 27.7 |
| Simpson Lakes Access | Outside the circle | Recorded point | 20.69 | 24.4 |
| Dayton Landing Yamhill ramp | Already on the map | Parking | 19.36 | 21.5 |
| Joe Dancer Park South Yamhill bank | Already on the map | Parking | 19.82 | 25.0 |
| Willamette River · San Salvador Landing riverbank | Already on the map | Recorded point | 19.30 | 25.4 |
| Sheridan Pond · South Side Park | Already on the map | Parking | 20.08 | 27.9 |
| Lafayette Locks riverbank | Already on the map | Parking | 20.11 | 24.9 |
| North Albany Park | Excluded | Park center | 19.54 | 27.5 |
| Silver Falls State Park (Marine Board hand launch) | Already on the map | Recorded point | 18.63 | 24.1 |
| Simpson Park, Albany | Outside the circle | Parking | 20.69 | 24.4 |
| Riverview Heights Park, Albany | Outside the circle | Street beside the park | 20.03 | 27.7 |
| Rivenes Park, Hubbard | Excluded | Street stalls | 19.96 | 21.7 |
| Falls City High School | Excluded | Nearest street stall | 19.98 | 24.9 |

Of the 25 places in the table, 4 were added, 6 were already on the map, 10 are excluded, and 5 are outside the circle. Sheridan Pond and Lafayette Locks have parking just outside the circle and stay on the map as existing listings. The nearest edges of Fay Wilson Memorial Park and Adair County Park are 20.28 and 20.19 miles from the center, so any lot inside either park is outside the circle. The nearest edge of Simpson Park is 19.60 miles from the center, and its gravel lot on Waverly Drive NE lies between 20.67 and 20.71 miles. The 2024 aerial shows no other lot in the park. The state access layer gives no parking for Simpson Lakes Access, and its recorded point falls in the same lot. The marked stalls in front of Falls City High School lie between 19.98 and 20.04 miles, and the table uses the nearest one.

The ledger gives no distance for 23 leads. The state parks layer places 19 of them. Of the points measured there, Heather Hollow and Kiwanis Park fell between 19 and 21 miles, and both are in the table. Lambert Bar, Abiqua Falls, the private ponds at Lakeshore Terraces and State Street, and Aaron Mercer Reservoir have no point in that layer. Their decisions stand on the reasons in the ledger.

## Active additions

- **E.E. Wilson Pond, south pier (`ee-wilson-pond-south-pier`).** A paved lot off Camp Adair Road (`44.69988, -123.20642`) leads by path to a T-shaped pier (`44.70771, -123.20741`). ODFW describes three piers, one of them accessible, and a one-third-mile walk. The mapped path measures about 0.55 to 0.6 mile, so the record gives 12 to 18 minutes. The wildlife area closes from 10 p.m. to 4 a.m. and requires a parking permit.
- **Sunset Park, Keizer (`willamette-sunset-park-keizer-bank`).** The city lists on-street parking and 150 feet of pedestrian river access. Its parks plan says bank fishing continues in winter when high water covers the rock beach. The parking pin is on the west curb of Rivercrest Drive N (`44.98436, -123.03476`), where a car is parked in the 2024 image. The bank pin is on open grass at the top of the bank (`44.98446, -123.03639`), about 130 meters west of the parking pin and a few meters from the gravel beach. The parks plan limits access to pedestrians and cyclists, through a gate on the eastern boundary where Rivercrest Drive N meets Sunset Avenue N. The curb signs still need to be read on site. The access notes say the bench was dry and the beach was under water in Esri imagery from February 3, 2024, when the Salem gauge read about 16.4 feet.
- **Aumsville Ponds, Young Lake (`aumsville-ponds-young-lake-bank`).** This free Marion County park is 11.54 miles from the center, at 9888 Bates Road SE. The county's [park page](https://park-marioncounty.hub.arcgis.com/pages/aumsvilleponds) lists hours from sunrise to sunset all year, and the park table in the county [brochure](https://www.co.marion.or.us/PW/Parks/Documents/ParksBrochure_Map.pdf) marks fishing. That listing matters because [county code 12.05.120(F)](https://www.codepublishing.com/OR/MarionCounty/html/MarionCounty12/MarionCounty1205.html) bars capturing fish in a county park. The brochure marks fishing at Aumsville Ponds. The parking pin is in the gravel lot (`44.8323, -122.85855`). The bank pin is on the open lawn along the north shore (`44.83211, -122.85904`), about 48 yards away. The lawn is visible in state imagery from summer 2024 and in Esri imagery from February 27, 2025. [Fishbrain](https://fishbrain.com/fishing-waters/Mfjq9pkW/young-lake) lists black crappie, bluegill, and largemouth bass, and describes fishing from the bank and a platform. The [2017 city parks plan](https://www.aumsville.us/media/9711) describes a pier on the south side, which cannot be made out in either image.
- **Grand Island Access (`willamette-grand-island-access-bank`).** State parks owns this public Greenway property, and no fishing ban was found. The parking pin is in the gravel lot off Upper Island Road (`45.10454, -123.02227`), about 33 meters south of the entrance. A 2026 photo in the [state access point layer](https://gis.prd.state.or.us/arcgis/rest/services/Land_Ownership/LO_OPRD_Access_Points/FeatureServer/0) shows open sand and gravel running down to the side channel. Another shows a day-use sign with hours of 7 a.m. to 9 p.m. Trees hide most of that sand in the 2024 aerial. The bank pin (`45.10319, -123.02217`) is on the patch that shows, about 150 meters from the lot. In a [July 2021 blog post](https://www.jack-n-jill.net/blog/2021/7/grand-island---yamhill-county), a visitor met two people working on the trail "to keep access open to the deep fishing holes located in the bend of the nearby river channel." The road closes in high water.
- **Palma Ciea Park, Keizer (`willamette-palma-ciea-park-bank`).** The [city page](https://www.keizeror.gov/Facilities/Facility/Details/Palma-Ciea-Park-35) lists an undeveloped river bank, pedestrian access, and a small lot. The parking pin is on pavement inside the park at the end of Cummings Lane North (`44.98991, -123.04007`), beside a private driveway. Minutes from a September 12, 2022 city meeting describe a planned path from the first bench "going diagonally down the hill to the river," and a [January 2023 newspaper article](https://www.statesmanjournal.com/story/news/local/2023/01/09/meet-our-mid-valley-teen-works-to-build-river-trail-for-keizer/69771680007/) reports the new trail. [Visitor reviews](https://www.runningtrails.net/trail/palma-ciea-park-keizer-or/) name fishing and "plenty of bank spots" in May 2024, and room for only four cars in June 2026. State imagery from 2022 shows open ground at the river. Trees hide it in 2024, so the bank pin is withheld with an explanation.
- **Oxbow Slough at Minto-Brown Lot 3 (`minto-brown-oxbow-lot-3-bank`).** The city's [restoration page](https://www.cityofsalem.net/community/natural-environment-climate/environmental-planning-management/streams-wetlands/restoring-the-willamette-river) says visitors can paddle and fish in Oxbow and Willamette Sloughs. A [July 2015 newspaper column](https://www.statesmanjournal.com/story/travel/outdoors/hunting-fishing/2015/07/09/valley-trout-fishing-may-keep-rod-handy/29866855/) describes fishing the slough off the No. 3 lot for perch, bluegill, and crappie. A path runs from the paved lot (`44.92438, -123.07311`) to a small landing (`44.923996, -123.074768`) about 140 meters away. It shows in state images from 2018, 2022, and 2024, with trees over about the last 19 meters in 2024. The city treats water primrose (Ludwigia) in the slough through the summer of 2029 and asks people to stay clear during treatment and for 24 hours after. The accepted species are crappie and perch.
- **Willamette bank at Minto-Brown (`willamette-minto-brown-river-bank`).** The same 2015 column says the trail north from Lot 3 leads to "a long stretch of Willamette River access." The bank pin is on open rock and gravel (`44.92946, -123.0686`), about 760 meters from Lot 3 by trail. The pin is on the main park tax lot. The Minto Island Conservation Area, where visitors must stay on the paved trail, is a separate tax lot. No posted closure was found for this bank, and the signs were not checked on site. [Forum posts from 2014](https://www.oregonfishingforum.com/threads/willamette-along-minto-brown.31981/) describe bank fishing and a few small perch. The accepted species are smallmouth bass and perch. The bank is upstream of the sewage plant.

## Inactive Willamette, Santiam, and Luckiamute additions

This table records the second review. The later December 27 sections give the current status.

| Location | Parking pin | Bank pin | What is missing |
| --- | --- | --- | --- |
| Wallace House Park (`willamette-wallace-house-park-bank`) | Verified | Withheld | Where the dirt path meets the river, and a place to stand |
| Darrow Bar (`willamette-darrow-bar-bank`) | Verified | Withheld | A place to stand at the end of the small trail down to the river |
| Luckiamute north tract (`luckiamute-north-tract-bank`) | Verified | Withheld | Permission to stand on the Willamette beach, and a current source that names fishing there |
| Filbert Grove gravel bar (`willamette-filbert-grove-gravel-bar`) | Verified | Verified | An open lot and open trails; both are closed for flooding through January 2 |
| Jefferson boat ramp (`santiam-jefferson-ramp-bank`) | Withheld | Withheld | Current entry through the gate, legal parking, and a place to stand clear of the ramp |

State parks closed the Filbert Grove lot and trails for flooding from December 20 through January 2. The record carries those dates in `scheduledClosures` and comes up for review on January 3. The [state parks recreation guide](https://stateparks.oregon.gov/index.cfm?do=main.loadFile&load=_siteFiles%2Fpublications%2FWillamette_Mission_brochure_LOW_RES105832.pdf) maps two trails from the lot to the gravel bar. Trees hide their lower ends in 2024 imagery. The bar itself is open, and the bank pin is on it (`45.08267, -123.06117`). Willamette Mission's winter hours are 7 a.m. to 5 p.m. from November 1 through February 28, and 7 a.m. to 8 p.m. in March.

The Jefferson boat ramp sits at the end of Ferry Street on the main Santiam River. The Marine Board lists it under the City of Jefferson, with no parking, and its [December 22 report](https://www.oregon.gov/osmb/boater-info/pages/opportunities-and-access.aspx) says the gated ramp is open through City Hall. Replies to a [July 2026 Reddit post](https://www.reddit.com/r/oregon/comments/1ulqdjd/jefferson_boat_ramp_closure/) report an open gate. Angler posts from [March 21, 2009](https://www.oregonfishingforum.com/threads/n-santiam-anyone.3285/), [March 28, 2009](https://www.oregonfishingforum.com/threads/santiam-bank-access.3365/), and [2010](https://www.oregonfishingforum.com/threads/santiam-fishing-tips.11590/) describe steelhead near the bank in high water, spring Chinook, and smallmouth bass. The 2024 aerial shows the gate as a thin pale bar across the full width of the street, about 55 feet east of the marker. It also shows cars parked outside the gate and shade over both banks. The marker is the Marine Board's ramp point (`44.71617, -123.01309`), which marks the general area. The record comes up for review on January 26, 2027.

The [Oregon Parklands layer](https://maps.prd.state.or.us/arcgis/rest/services/Land_ownership/Oregon_Parklands/FeatureServer/0) places four points in the Luckiamute north tract inside the state park: the North Trailhead lot (`44.73218, -123.15258`), a bend in the track (`44.7315, -123.1532`), the open bank (`44.731, -123.1534`), and the hand launch (`44.73036, -123.15434`). The [state parks page](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=192) says hikers can park at the North Trailhead and take the 3-mile North Unit Loop. It names fishing on the south parcel, where West Pond is, and asks visitors to follow all restoration, habitat, and private-property signs.

[Oregon Hikers](https://www.oregonhikers.org/field_guide/Luckiamute_Landing_Hike) describes a trail from the lot to campsites and a small beach on the Willamette, and says the old trail to the Luckiamute is no longer maintained. The beach is visible in 2024 imagery (`44.74695, -123.1393`), on the river side of the state park line. A 2014 state fishing addendum could not be opened at its original address, which returned a 404 error.

The city page for [Wallace House Park](https://www.keizeror.gov/Facilities/Facility/Details/Wallace-House-Park-38) lists two paved parking areas, a paved trail, and a river viewing pad. Appendix C of the [Keizer parks plan](https://www.keizeror.gov/DocumentCenter/View/908/Parks-Master-Plan-PDF) says private property splits the two sides of the park and recommends a park sign and wayfinding map at the parking area. The [water trail page](https://willamettewatertrail.org/map/rivers-edge-park/) describes a long, sometimes steep dirt path to a brushy shoreline.

Darrow Bar has a [birding guide](https://ecbirds.org/birding-locations/darrow-bar-willamette-river-access/) that describes "a small trail down to the river at the end of the trail" and calls the other paths fairly steep. Trees hide the bank in 2024 imagery.

## Inactive creek and lake additions

This table records the second review. The later December 27 sections give the current status.

| Location | Parking pin | Bank pin | Why it is inactive |
| --- | --- | --- | --- |
| Nesmith Park (`rickreall-nesmith-park-bank`) | Verified | Withheld | Park closed until May 1; path and bank hidden by trees |
| Mill Creek Park (`mill-creek-polk-park-bank`) | Withheld | Withheld | Park closed until May 1; legal parking on the gravel shoulder and the route need confirmation |
| Upper Mill Creek BLM Park (`mill-creek-upper-blm-bank`) | Withheld | Withheld | Park closed until May 1; parking, route, and bank need confirmation |
| Buell Park (`mill-creek-buell-park-bank`) | Verified | Withheld | Park closed until May 1; path to the gravel bar needs confirmation |
| Dallas City Park (`rickreall-dallas-city-park-bank`) | Verified | Withheld | The city bars bank entry along the creek trail; a legal bank elsewhere needs confirmation; trout must be released until May 22 |
| Porter Boone Park (`mill-creek-porter-boone-bank`) | Verified | Withheld | Trout must be released until May 22; trees hide the bank, and a place to stand needs confirmation |
| Silver Falls State Park (`silver-creek-silver-falls-bank`) | Verified | Withheld | Trailside bank needs confirmation; South Fork rule unclear |
| Goose Lake (`goose-lake-willamette-mission-bank`) | Withheld | Withheld | Pullout position, trail condition, and a place to stand need confirmation; state parks describes trailblazing and flooding |

Polk County lists a May 1 through September 30 season for Nesmith, Mill Creek, Upper Mill Creek BLM, and Buell parks, weather permitting. Each record has a park closure through April 30 and a trout-release period from May 1 through May 21.

The [2010 county map of Buell Park](https://www.polkcountyor.gov/DocumentCenter/View/4615) lists a walking trail and fishing. It marks walking-trail symbols in the trees northeast and southeast of the parking and draws no trail line, so the path from the drive to the gravel bar still needs confirmation.

The county page for Mill Creek Park lists a Mill Creek Park Map as a supporting document, and the map link was not found. Dallas City Park is open from dawn until dusk under the [city park rules](https://www.dallasor.gov/DocumentCenter/View/334/City-Parks-Rules). The city's [trail page](https://www.dallasor.gov/399/Rickreall-Creek-Trail-System) says, "There is no entry to creek banks and riparian areas along the trail." The trail runs through the park. The [park page](https://www.dallasor.gov/377/Dallas-City-Park) also lists a swimming hole, so whether a bank away from the trail is open to anglers is still a question for the city. The audit stays `unresolved`.

Porter Boone Park is 10.39 miles from the center, at 1105 Main Street in Aumsville. The [city page](https://www.aumsville.us/parksrec/park/porter-boone-park) lists access to Mill Creek. The [2017 parks plan](https://www.aumsville.us/media/9711) says the creek runs along the southwest edge and that "the occasional fisherman can be spotted on the banks of the creek." The parking pin is in the paved lot (`44.84099, -122.87894`). Trees hide the creek banks in 2024 imagery, so the bank pin is withheld.

Upper Mill Creek BLM Park is on federal land a quarter mile past Mill Creek Park. The [county page](https://www.polkcountyor.gov/715/BLM-Upper-Mill-Creek) lists fishing, and a [2010 county map](https://www.polkcountyor.gov/DocumentCenter/View/4542) marks parking along the road and fishing at the creek. The state Parklands layer outlines the park around the general area marker (`44.98538, -123.42906`). In 2024 imagery, shade hides the roadside and trees hide the bank, so both pins are withheld.

Goose Lake was set aside in earlier reviews. It is now on the map at a general area marker because state parks names crappie there. The same page says fishing it takes trailblazing on an undeveloped trail, and that boats must be carried in. The [Oregon Hikers guide](https://www.oregonhikers.org/field_guide/Willamette_Mission_Loop_Hike), last edited December 18, 2026, says the fishing trail to Goose Lake leads down from the loop at the Goose Lake Trailhead, and it lists a gravel pullout there for about five cars. Both pins stay withheld until the pullout's exact position and a place to stand are confirmed.

The flood notice for December 20 through January 2 closes the Filbert Grove and Mission Lake day-use lots and trails, disc golf parking, and equestrian parking and trails. The notice does not name Goose Lake among the closed or open areas, so the lake's flood status is unconfirmed. The Goose Lake record has no scheduled closure.

## Existing listings changed on December 27

Thirteen banks became active. Five already had confirmed parking, a route, and a bank pin, and water level was the only reason left for keeping them inactive. Ediger Landing also had only water level against it, and its bank pin moved from the parking area to the gravel bar. The other seven gained a bank pin checked on centered 2024 state imagery. [ADR 0012](../adr/0012-no-automated-high-water-gate.md) keeps river levels in the notes for an open public bank.

| Location | What the December 27 check found |
| --- | --- |
| Minto-Brown slough platform (`or-minto-bank`) | The city lists fishing docks and posts no closure |
| Ediger Landing (`or-ediger-bank`) | The county lists fishing and posts no closure; the new bank pin is on the open gravel bar (`45.09122, -123.04564`) |
| Buena Vista County Park (`willamette-buena-vista-park-bank`) | The county lists fishing and year-round hours, and the Marine Board lists the park as open |
| Stayton Riverfront Park (`north-santiam-stayton-riverfront-bank`) | The city brochure lists fishing, and the city news page posts no park closure |
| Silverton Reservoir (`or-silverton-bank`) | The [city park page](https://www.silvertonoregon.gov/1384/Silverton-Reservoir-Marine-Park) lists the hours, the fee, and fishing, and no closure was found |
| Social Security Hole (`willamette-social-security-hole-bank`) | The county lists fishing and year-round hours, closes the park during high water, and had no active alerts |
| Spring Valley (`or-spring-valley-bank`) | State parks describes casting spots along the trail; the image shows a small open beach (`45.0643, -123.0678`) about 45 meters from the turnaround, and the parking pin moved to the paved pull-in beside the turnaround (`45.06419, -123.06856`) |
| Spong's Landing (`or-spongs-bank`) | The county brochure marks fishing; a worn path crosses from the lawn to a sandy opening (`45.017355, -123.07364`) |
| Dayton Landing (`yamhill-dayton`) | Open sand lies beside the ramp (`45.221677, -123.070369`), about 60 meters from the lot |
| Rogers Landing (`or-rogers-bank`) | The county lists fishing and posts no closure; the image shows the car lot, a concrete path, and an open sandy bench (`45.28597, -122.96554`) |
| Santiam Rest Area (`santiam-rest-area-boat-ramp-bank`) | A service road leads to the ramp, with an open gravel bar just west of it (`44.737298, -123.054569`) |
| Stayton Bridge (`north-santiam-stayton-bridge-ramp-bank`) | The county lists fishing; a grass strip (`44.791217, -122.793947`) lies outside the county's 50-foot limit around the bridge and ramp |
| Sarah Helmick (`luckiamute-sarah-helmick-park-bank`) | The image shows an open sand beach (`44.781915, -123.239588`); parking moved to the paved west lot (`44.781672, -123.238119`) |

At Sarah Helmick, a [2008 newspaper article](https://www.polkio.com/archive/helmick-state-park-offers-a-great-place-for-a-splash/article_bca7c8a3-a0b7-5f7f-a05b-2bf5ac1d2e2b.html) says the beach is "accessible from the trails that begin at the western restroom." [Visitor reviews](https://outreserve.com/stays/united-states/oregon/monmouth/sarah-helmick-state-recreation-site) from 2020 and 2025 describe trails to the river, and the 2020 review calls them very steep. The [state parks page](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=98) does not name fishing, and no ban was found. The Marine Board's 2007 river guide says the park has "some good fishing holes," and the 2020 review mentions easy fishing. Trees hide the trail in the image.

The Willamette at Salem read 12.05 feet at 2:15 a.m. on December 27 (10:15 UTC), with a forecast crest of 12.88 feet on December 28. The action stage is 21.2 feet, and no flooding is forecast. Low beaches and gravel bars, including those at Spong's Landing and Ediger Landing, may be under water at this level. The Spong's Landing record tells visitors to look before unloading, and the Ediger record says to fish from the edge of the upper gravel when the river covers the bar. River levels at Rogers Landing and Sunset Park are in the access notes.

Dogs are allowed at Spong's Landing. The [county park rules](https://park-marioncounty.hub.arcgis.com/pages/parking-park-rules) say "Dogs must be under owner's control at all times" and "No alcohol". A footnote in the [county brochure](https://www.co.marion.or.us/PW/Parks/Documents/ParksBrochure_Map.pdf) says "Dogs must be on leash and under control at all times".

The bank pin at Independence Riverview Park (`willamette-independence-riverview-bank`) moved to the gravel edge (`44.852141, -123.18148`). It was already active. The city's August 25 closure notice for the Willamette River Trail was gone from its [trail page](https://www.ci.independence.or.us/willamette-river-trail/) by December 23, and no reopening notice was found. The listing advises visitors to stay within the park.

Fourteen pins sit at points checked on centered 2024 state imagery:

| Location | Pin | Coordinates | What the pin is on |
| --- | --- | --- | --- |
| Salem Riverfront (`or-salem-riverfront-bank`) | Parking | `44.94366, -123.04209` | Marked stall |
| Willamette bank at Minto-Brown (`willamette-minto-brown-river-bank`) | Fishing | `44.92946, -123.0686` | Open rock |
| Minto-Brown slough platform (`or-minto-bank`) | Fishing | `44.920328, -123.061302` | Floating dock |
| Walter Wirth Lake (`or-walter-bank`) | Parking | `44.911088, -122.99098` | Paved lot, near its east edge |
| St. Louis Ponds (`st-louis-ponds`) | Fishing | `45.11353, -122.932688` | Landing pad |
| Stayton Riverfront Park (`north-santiam-stayton-riverfront-bank`) | Parking | `44.796561, -122.788738` | Open gravel lot |
| Lafayette Locks (`yamhill-lafayette`) | Parking | `45.230204, -123.103685` | Marked paved stall |
| Buena Vista County Park (`willamette-buena-vista-park-bank`) | Fishing | `44.768444, -123.147624` | Dry bank at the edge of the grass and the rock |
| Keizer Rapids Park (`or-keizer-bank`) | Parking | `44.991861, -123.054342` | Marked stall |
| Spong's Landing (`or-spongs-bank`) | Parking | `45.017285, -123.071918` | Marked stall |
| Spring Valley (`or-spring-valley-bank`) | Parking | `45.06419, -123.06856` | Paved pull-in beside the turnaround |
| Dallas City Park (`rickreall-dallas-city-park-bank`) | Parking | `44.92653, -123.320169` | Marked stall |
| Sheridan Pond (`sheridan-pond-south-bank`) | Fishing | `45.088145, -123.389704` | Open shore in front of the small structure |
| Filbert Grove (`willamette-filbert-grove-gravel-bar`) | Parking | `45.081855, -123.055938` | Regular stall area, clear of the accessible stall |

Seven banks that were already active had a generic availability reason. Each now names the public listing and the confirmed path: Salem Riverfront, Wallace Marine Park, Walter Wirth Lake, Turner Lake, St. Louis Ponds, Woodburn Pond, and Sheridan Pond. At Woodburn Pond, the centered 2024 state image shows a pale opening on the southeast bank at the pin. [ODFW](https://myodfw.com/articles/50-places-go-fishing-within-60-minutes-portland) says: "Bank fishing from numerous clearings accessible by a trail around the pond."

Seven listings were left inactive in the second review, with new reasons. The later December 27 sections record which of them became active.

| Location | What is missing |
| --- | --- |
| San Salvador Landing (`or-san-salvador-bank`) | The parking, the path to the river, and a place to stand; the old parking pin was on the opposite bank and has been removed |
| Keizer Rapids Park (`or-keizer-bank`) | A public bank clear of the ramp; the fishing access points in the parks plan are proposals |
| Wheatland Ferry launch (`or-wheatland-bank`) | The way from the ramp road onto the gravel shore |
| Lafayette Locks (`yamhill-lafayette`) | A safe place to stand; reviews call most of the river edge steep, and trees hide the shore in every aerial checked. Anglers [caught smallmouth bass here in 2014](https://www.oregonfishingforum.com/threads/lafayette-locks-question.32037/), and a [July 2026 visitor](https://wanderlog.com/place/details/697658/lafayette-locks-historical-park) found a path down |
| Mission Lake (`or-mission-lake-bank`) | An open lot and open trails; state parks closed both for flooding through January 2, and the access itself is confirmed |
| Independence Sports Park (`willamette-independence-sports-park-bank`) | A city notice that the park has reopened, and confirmed parking for bank anglers. The [closure page](https://www.ci.independence.or.us/closure-faq/), last updated August 27, still lists it among the closed parks. It also says: "The boat ramp will remain accessible because emergency responders requested that it remain open." The [October 27 council minutes](https://independenceor.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=8797,plainText=false)) record Resolutions 26-1665 and 26-1666, which declare parcels 2 and 3 surplus and approve their sale. Closing is [due by January 15, 2027](https://www.polkio.com/news/indy-sells-sports-park-land-to-salem-soccer-club/article_97cfe6e7-9146-485a-b817-dfef0016b41c.html), and the listing comes up for review that day. The city keeps the road and parcel 1, with the boat ramp, the trail, and the wetlands. Staff said the boat ramp parking lot would stay reserved for boat-related use. The city's [trail page](https://www.ci.independence.or.us/willamette-river-trail/), edited December 23, offers trail parking at the boat ramp, 10 DeAnn Drive |
| Greens Bridge (`north-santiam-greens-bridge-angler-access`) | The way from the gravel lot to the river, and a place to stand. The Marine Board's [December 22 report](https://www.oregon.gov/osmb/boater-info/pages/opportunities-and-access.aspx) says the gate stays open until June 2027 and no key is needed |

The remaining 16 existing listings that changed received new review dates. They include the seven banks with rewritten reasons, and some received the water-contact advice described below. Trout was removed from Social Security Hole, Bowman Park, and Independence Sports Park.

## Benton County result

E.E. Wilson Pond and Luckiamute West Pond are the Benton County additions. The county parks inside the circle, including North Albany Park at 19.54 miles from the center, lack fishable water. Adair County Park is about 20.5 miles away, outside the circle. The state sets a crappie limit for Adair Pond, so it merits a check in a later Corvallis review.

## Leads left off the map

- **Homestead platform, Minto-Brown Island Park:** a 2015 newspaper article places a steel-grate platform near `44.915742, -123.088572`. No source confirms it after 2017, and the 2024 aerial does not show it.
- **Hall's Ferry Access:** the Marine Board and the water trail list a hand launch here. The one angler account found, from [2013](https://www.oregonfishingforum.com/threads/carp-fishing-date.29102/), describes carp and says there is not much bank access. A source that names bank fishing here for an accepted species is missing. The bank was on the map during this review and has been removed.
- **Pettit Reservoir, Silverton:** recorded catches are largemouth bass, bluegill, and spotted bass, all outside the accepted species. An algae advisory has been in effect since July 10, 2026.
- **Silver Falls State Park hand launch:** the Silver Falls listing covers this entry. The Marine Board lists a hand-carry launch on Silver Creek Reservoir at `44.88803, -122.66222`, managed by state parks, with parking and a fee. The entry is withheld from public display. The point is 0.80 miles from the Silver Falls listing and about 7.7 miles from the Silverton Reservoir listing. Among the 628 earlier locations, the nearest is `ofc-north-santiam-pond` at 5.39 miles. The federal topographic map shows the South Fork of Silver Creek beside the point and no reservoir nearby, and the 2024 aerial shows forest and deep shade. The state parks page names no launch or reservoir.
- **City parks with only a water flag:** no source names a fishery at 13 parks: Pioneer and Wilderness in Stayton; Mill Race and Civic Center, Bush's Pasture, Clark Creek, Carson Springs, and Woodmansee in Salem; Claggett Creek; Gentle Woods and Winegar in Monmouth; the Woodburn Dog Park; and Galen McBee and Heather Hollow in McMinnville. Stayton's code also [bars fishing in the Stayton Ditch](https://www.staytonoregon.gov/upload/page/0233/docs), which runs by Wilderness Park.
- **Mill Creek Park, Stayton:** the city bought the land in 2017. No manager page names creek access, parking, or fishing.
- **Community Center Park, Stayton:** a paved path follows the Salem Ditch, which the Santiam Water Control District owns. No source gives permission to fish it.
- **Salem open space:** Mouth of Mill Creek, Wallace Natural Area, and the Eola Boaters Tract have no fishing amenity in the city inventory. No land route to a bank and no fishing account were found.
- **River landings and Greenway parcels:** no public route by land was found to Darrow Rock's, Windsor Island, Independence Bar, American Bottom, Black Dog, Jackson Bend, or Yamhill landings, or to the Spring Hill, W42, W29, and W26 parcels.
- **Simpson Park, Albany:** the [city parks page](https://albanyoregon.gov/parks/facilities/map) lists fishing, a lake, and trails at this 168-acre park. The [city trails page](https://albanyoregon.gov/parks/facilities/trails) starts the park trail at the parking lot, which is outside the circle. The park merits a check in a later Albany review.
- **Riverview Heights Park, Albany:** the street beside this 1-acre park measures 20.03 miles from the center, outside the circle. The city lists a playground, a basketball court, grills, and picnic tables here, and names no fishing. The 2024 aerial shows no open water.
- **Rivenes Park, Hubbard, and Downtown Plaza, Woodburn:** the water flagged in the state parks layer is a fountain at each. The [Hubbard page](https://www.cityofhubbard.org/publicworks/page/rivenes-park-0) describes a splash fountain that recirculates treated water, and the [Woodburn parks plan](https://www.woodburn-or.gov/DocumentCenter/View/929/2024-Adopted-Parks-and-Recreation-Master-Plan) lists a fountain in the paved plaza.
- **Falls City High School:** the state parks layer lists general water access on these school grounds beside the Little Luckiamute River. No source found names this bank for fishing. The district's [2026-27 high school handbook](https://files-backend.assets.thrillshare.com/documents/asset/uploaded_file/3078/Fcsd/c770cf7a-fe0d-4112-b84f-58e2d6c09d4f/26-27-HS-Student-Handbook.docx.pdf?disposition=inline) bars everyone from entering any part of the school premises for purposes that school officials have not authorized, and it prohibits loitering by non-students.

## Fishing rules, stocking, and health advice

- **Willamette River, Willamette Falls to Albany:** open all year for hatchery Chinook, coho, and hatchery steelhead, with bait allowed. Bass have no daily limit, and trout must be released. The new river records list smallmouth bass and salmon, except the Minto-Brown bank, which lists smallmouth bass and perch.
- **Santiam River, main stem:** hatchery steelhead and coho are open all year. Hatchery Chinook are open January 1 through August 31 and October 15 through December 31, and wild steelhead July 1 through August 31. Five hatchery trout a day may be kept from May 22 through October 31. Bait is allowed April 22 through October 31. Sturgeon are catch-and-release only.
- **Rickreall Creek and the Luckiamute River:** each has its own entry in the rules. Two trout a day, 8 inches or longer, may be kept from May 22 through October 31, and trout must be released the rest of the year. The zone-wide stream rule limits gear to artificial flies and lures.
- **Mill Creek in Polk County (Buell Park, Mill Creek Park, and Upper Mill Creek BLM Park):** this creek flows into the South Yamhill River. Its rule comes from the "Tributaries and river sections not listed" line under "Yamhill River and Tributaries": the same May 22 through October 31 harvest, two trout a day, 8 inches or longer, with artificial flies and lures. The separate "Mill Creek and Tributaries (Marion Co.)" entry covers a different creek.
- **Silver Creek above Silverton Reservoir:** two trout a day, 8 inches or longer, all year, with artificial flies and lures only. The gear limit is the zone's stream rule, and the Silver Creek entry lists only the open season, daily limit, and minimum length. ODFW needs to say whether the entry covers the South Fork, which runs beside the South Falls lot.
- **E.E. Wilson Pond:** open all year with a five-trout daily limit. The state schedule lists 14 stocking weeks from January 25 through May 21, 2027. It lists no trout for Goose Lake.
- **Aumsville Ponds:** the zone lake rules apply. Crappie have no daily limit, and bass are limited to five a day. The state trout schedule for 2026 and 2027 does not list the pond, and it does not list Oxbow Slough. ODFW says [crappie fishing is best](https://myodfw.com/articles/how-fish-crappie) in early spring and fall.
- **Mill Creek in Marion County (Porter Boone Park, Mill Creek Park in Aumsville, and David Sawyer Park):** two trout a day, 8 inches or longer, may be kept from May 22 through October 31. Trout must be released the rest of the year.
- **Walter Wirth Lake:** the ODFW report lists 1,500 trout for the week of December 21 and says the lake has been stocked recently. It gives no delivery day.
- **Mercury:** the advisory for resident fish applies to the main Willamette from its mouth to Eugene: one meal a month for children under six and anyone who is pregnant, may become pregnant, or is nursing, and four for everyone else. It excludes the Santiam, the Luckiamute, and the other tributaries with new listings. Migratory salmon and steelhead are exempt. Statewide mercury limits for bass apply at the Jefferson boat ramp and to bass caught in the Luckiamute: two meals a month for the same vulnerable groups, and six for everyone else. The Luckiamute north tract listing gives both sets of limits because it covers both rivers.
- **Water contact in the Willamette:** about 87,000 gallons of untreated sewage leaked on December 20 at the plant at 3045 River Road N. The [city's December 21 notice](https://www.flashalert.net/id/CityofSalem) says the leak is fixed, signs advise people to avoid contact with the river, and testing continues. No notice lifting the advice was found on the evening of December 26, and no fishing ban was found. The advice is attached to 19 listings. Seventeen are downstream of the plant, and the last of them is Butteville. The other two are Salem Riverfront and Wallace, about 2 miles upstream. The notice names no reach, so where the advice ends downstream is a question for the city. Seven listings farther upstream note that the leak entered the river downstream of them. No bank was made inactive for it.
- **Algae:** the state list named no advisory for any added water on December 26, 2026, or in the December 27 review. A July 2026 precaution covers the North Fork Santiam from Bennett Dam upstream to Big Cliff Reservoir, upstream of Jefferson.
- **Monthly scores:** the scores on the river records are based on the open seasons and the usual habits of the fish. ODFW's warmwater pages for the [north](https://myodfw.com/articles/warmwater-fishing-north-willamette-area) and [south](https://myodfw.com/articles/warmwater-fishing-south-willamette-area) Willamette areas support bass and panfish in the Willamette. They give no best months for the river and do not name the Luckiamute.

The 2027 rules match the 2026 rules for each named water above.

## Source limits and open questions

- No site was visited.
- The older county page for Aumsville Ponds returned a 401 error, so its fishing title and hours were read in a search copy. The 2017 Aumsville plan was also read in search copies.
- The old Silverton city links returned a 404 error, and the records now cite the city's new website. The Stayton parks page returned a 403 error.
- The bank pin at Palma Ciea is withheld because trees hide the end of the trail in 2024 imagery.
- Signs along the Willamette trail at Minto-Brown were not checked on site.
- The Polk County page lists a Mill Creek Park Map, and the map link was not found.
- Municode, which hosts the Keizer city code, returned a 403 error on December 26. The park hours in section 28-43 were read in a search copy dated September 8, 2026. City parks are open from half an hour before sunrise to half an hour after sunset, unless the public works director changes the hours. The three Keizer listings carry those hours.
- Reddit blocked direct access to the July 2026 Jefferson ramp post. The post and its replies were read in a search engine's copy.
- On the evening of December 26, [ODOT TripCheck](https://www.tripcheck.com/DynamicReports/Report/RoadConditions) had two Oregon 214 entries: high water at milepost 19.5, six miles south of Silver Falls State Park, and downed power lines at milepost 39.4, at the Oregon 99E intersection in Woodburn. No closure was listed at milepost 27.
- Questions for managers: whether the Silver Creek trout limit covers the South Fork (ODFW), where the Palma Ciea trail reaches the bank (City of Keizer), when the east side of Cascades Gateway Park will reopen (City of Salem), when the city will treat Oxbow Slough in 2027 (City of Salem), how City Hall arranges entry at the Jefferson boat ramp and whether a fee applies (City of Jefferson), whether any bank in Dallas City Park away from the trail is open to anglers (City of Dallas), which part of the Willamette the December 21 water-contact advice covers (City of Salem), and what the current signs at Eola Bend say about river access (Marion County).

## Catalog integrity

All 628 baseline IDs from commit `d0cac69` are still present and in the same order, and 36 of those records changed on December 27. The 28 new records follow them in `data/spots.json`, for 656 in total. The ID `willamette-halls-ferry-bank` was never published to the live site and will not be reused. The [expansion ledger](../../data/coverage-expansion-2026-12-26.json) lists every changed record with a reason.

Shared availability stood at revision 600 with 173 saved overrides. Three swept listings have saved records: `or-walling-bank`, `yamhill-joe-dancer`, and `willamette-independence-riverview-bank`. The [December 27 proposal](../../data/availability-proposals-2026-12-27.json) makes Walling Pond active at expected revision 3 and gives the other two new check dates. It has not been applied. The update stays unfinished until that proposal is applied and the review backlog check exits 0. Walling Pond is the only one of the 22 activated banks with a saved record, and none of the additions has one. No shared or private data changed.

## December 27 access rejudgment

A third review on December 27 applied [ADR 0026](../adr/0026-best-effort-parking-and-latest-imagery.md): a parking pin may be a best-effort position in the legal parking area, and reviews use the latest available imagery. It activated 17 listings and added two. The next section covers the decisions made after it.

Across the December 27 reviews, 22 existing banks became active, including Walling Pond and Independence Sports Park.

### Activated listings

| Listing | Basis | Fishing pin |
| --- | --- | --- |
| Wallace House Park | Keizer keeps the park open to the river, and a dirt path leads to the shoreline | Approximate |
| Keizer Rapids | A path from the ramp lot reaches an open landing west of the ramp | Pinned |
| Darrow Bar | The state parcel, a birding guide, and a trail listing support the path to the river | Withheld |
| Goose Lake | State parks names the lake for crappie, and a pullout serves the trailhead | Approximate |
| Wheatland | State parks lists the ramp as open, and a shore path leads to a gravel bank | Approximate |
| Luckiamute north tract | The loop trail reaches a small Willamette beach | Pinned |
| San Salvador Landing | The south-bank landing has limited parking and a small beach | Pinned |
| Lafayette Locks | A narrow path leads to an open shelf by the rapids | Approximate |
| Greens Bridge | ODFW keeps the site for anglers, and the gate is open until June 2027 | Pinned |
| Buell Miller | Linn County lists bank fishing at the ramp | Withheld |
| Silver Falls State Park | The park allows fishing in Silver Creek and asks anglers to stay on the trails | Approximate |
| Porter Boone Park | Aumsville lists access to Mill Creek | Withheld |
| Nesmith Park | Polk County lists fishing | Withheld |
| Mill Creek Park | Polk County lists fishing, and cars use the gravel pullout | Withheld |
| Buell Park | Polk County lists fishing and maps it at the north gravel bar | Approximate |
| Mission Lake | The access was already confirmed | Kept |
| Filbert Grove | The access was already confirmed | Kept |

Six of the 17 are active with dated closures. Mission Lake and Filbert Grove are closed for flooding through January 2. Porter Boone Park is closed through May 21 for the trout release. Nesmith, Mill Creek, and Buell parks open May 1, and trout there must be released through May 21. The flood notice does not name Goose Lake, so that listing carries flood risk in its notes.

### Added listings

- **Doaks Ferry Access** (`willamette-doaks-ferry-access-bank`): State parks owns this Greenway parcel. A May 2025 visitor describes a small lot and a path to the rocky edge of the river. Parking and the bank are pinned. It is 5.60 miles from the Salem center.
- **Luckiamute Paddle Access** (`luckiamute-paddle-access-bank`): The Marine Board lists the launch as open all year with parking. Smallmouth bass have no daily limit in streams, so the listing stays active while trout must be released. Parking is pinned. It is 15.75 miles from the center.

Both fall inside the 71 to 114 minute range for road estimates from Vancouver.

### Withheld fishing pins

Trees hide the bank at Darrow Bar, Porter Boone Park, Nesmith Park, Mill Creek Park, and Luckiamute Paddle Access. Buell Miller is a narrow public strip with trees along the bank, and no point could be placed 50 feet from the ramp. The path to the creek at Mill Creek Park is steep and short. A [July 2022 visitor](https://mybackyardandbeyond.com/mill-creek-swimming-hole-willamette-valley-oregon-2/) describes a climb down over rock and roots, and a [July 2008 newspaper article](https://www.polkio.com/archive/beating-the-seasonal-heat----swimming-hole/article_f0b2c5f1-07d8-5c82-96d4-d32e537e1096.html) describes a trail that drops about 30 feet on slippery gravel and dirt. Trees hide the exact bank coordinate there.

### Kept inactive

- Oregon Fishing Club, Turner Lake: members only, with no confirmed entrance or parking.
- Dallas City Park: the city bars entry to the creek banks along the trail.
- Independence Sports Park: activated later the same day, as described in [December 27 remaining inactive review](#december-27-remaining-inactive-review).
- Joe Dancer Park: the bank is badly eroded, and no safe public path to the river was found.

### Evidence notes

- The Department of State Lands says the public may use the [beds and banks of Oregon-owned waterways](https://www.oregon.gov/dsl/waterways/pages/public-use.aspx) up to the line of ordinary high water, including for fishing. Its [list](https://www.oregon.gov/dsl/waterways/Documents/OregonOwnedWaterwaysListWebsite.pdf), current as of June 6, 2024, includes the Willamette from its mouth to about river mile 187. That settles the earlier question about the Luckiamute north tract beach.
- Pins were checked on Esri World Imagery and on state imagery. The Esri captures date from February 3, 2024 for the Willamette sites from Keizer to Wheatland, August 31, 2025 for the Luckiamute beach, September 25, 2025 for San Salvador, September 22, 2025 for Lafayette, September 13, 2025 for Greens Bridge, February 27, 2025 for Buell Miller, May 8, 2025 for Silver Falls, October 29, 2023 for Porter Boone Park, June 5, 2025 for Mill Creek and Buell parks, and April 13, 2025 for Nesmith Park and Luckiamute Paddle Access.
- Legal parking at Mill Creek Park is now pinned at 19.31 miles from the center, 24.0 by road. San Salvador parking is 19.29 miles away, 25.4 by road.
- Salem's water-contact advice is attached to 19 listings, including Doaks Ferry and Lincoln Access.
- Still open for managers: whether the Silver Creek trout limit covers the South Fork (ODFW), and the surface and path details at Luckiamute Paddle Access (State parks).

## December 27 leftover-lead decisions

The last review on December 27 activated three listings, added six, and settled the 37 leads that were still unresolved. Six became additions, one is covered by an existing listing, and 30 are excluded. [Leads left off the map](#leads-left-off-the-map) names what each excluded lead is missing.

### Three listings activated

| Listing | Basis | Fishing pin |
| --- | --- | --- |
| Walling Pond (`or-walling-bank`) | The owners' sign welcomes day use, and vehicles park on the 16th Street shoulder | Approximate, `44.91872, -123.02472` |
| Jefferson ramp (`santiam-jefferson-ramp-bank`) | The Marine Board's December 22 report lists the ramp as open, with access through City Hall | Approximate, `44.7161, -123.01342` |
| Upper Mill Creek BLM Park (`mill-creek-upper-blm-bank`) | Polk County lists fishing, and a [July 2022 visitor](https://mybackyardandbeyond.com/mill-creek-swimming-hole-willamette-valley-oregon-2/) describes a short, steep path to the creek | Withheld |

Walling Pond is private. A [September 20, 2026 article](https://www.aol.com/articles/residents-push-save-historic-salem-163841000.html) says the public has fished there for at least 50 years, and it describes two anglers on the north bank. The property is for sale. A [November 2025 Reddit reply](https://www.reddit.com/r/SALEM/comments/1p9hef5/walling_pond_any_fishers/) said the pond had closed.

Walling Pond now lists trout. ODFW's fish distribution service records rainbow trout. Willamette Zone lakes allow 5 trout a day, 8 inch minimum, open all year. [Oregon Fish Reports](https://www.oregonfishreports.com/lakes/1371/walling-pond.php) and [Fishing Tips Daily](https://www.fishingtipsdaily.com/fishing-locations/oregon/walling-pond/) list crappie without a catch report, and ODFW has no crappie record there. Stocking remains stopped.

The [Bureau of Land Management page](https://www.blm.gov/visit/mill-creek-recreation-site) says Upper Mill Creek has no designated river access point. It lists no fishing ban. The park stays closed through April 30, and trout there must be released through May 21.

### Six listings added

| Listing | Miles from center | Status | Basis or obstacle |
| --- | --- | --- | --- |
| Mill Creek Park, Aumsville (`mill-creek-aumsville-mill-creek-park-bank`) | 10.51 | Active, closed through May 21 for the trout release | The [city](https://www.aumsville.us/parksrec/park/mill-creek-park-brian-haney-memorial-skate-park) lists access to Mill Creek. Trees hide most of the bank, so the bank pin is withheld |
| David Sawyer Park, Turner (`mill-creek-turner-david-sawyer-park-bank`) | 7.35 | Active, closed through May 21 for the trout release | The city's December 2025 newsletter names creek access. The lot and an open grass bank are pinned |
| Eola Bend County Park (`willamette-eola-bend-county-park-bank`) | 2.93 | Inactive | County code bars capturing fish in a county park, and the brochure does not mark fishing here. Riverside trails were closed for erosion. Trees hide the bank |
| Lincoln Access (`willamette-lincoln-access-bank`) | 5.98 | Inactive | Public Greenway land. A 2025 visitor describes a path to a side channel. Trees hide the bank, and the standing place still needs confirmation |
| Bluegill Lake (`bluegill-lake-cascades-gateway-bank`) | 2.92 | Inactive | The [city](https://www.cityofsalem.net/cascades-gateway-park) has closed the east side of the park, including the Blue Gill Shelter |
| Luckiamute West Pond (`luckiamute-west-pond-bank`) | 16.81 | Active | State parks invites fishing at the south parcel and describes a half-mile walk from the South Trailhead to West Pond. The west bank is pinned at an approximate point. Posted habitat signs apply |

No source names fishing at the Aumsville or Turner park. The road estimates from Vancouver for all six fall between 76 and 109 minutes.

The Esri images used for these decisions are dated February 3, 2024 for Walling Pond, Turner, Eola Bend, Lincoln Access, and Bluegill Lake; September 13, 2025 for the Jefferson ramp; June 5, 2025 for Upper Mill Creek; October 29, 2023 for Aumsville; and April 13, 2025 for West Pond. The summer 2024 state image of Walling Pond is later than its Esri image. It shows cars on the 16th Street shoulder, an empty old lot behind barriers, and open bare ground on the west bank.

## December 27 remaining inactive review

The last reviews on December 27 activated Independence Sports Park and Luckiamute West Pond. Walling Pond stayed active and now lists trout. Eola Bend and Lincoln Access stay inactive. The 20-mile circle holds 57 listings, 51 active and 6 inactive. The 20.5-mile buffer holds 59 listings, 53 active and 6 inactive.

| Listing | Why it stays inactive |
| --- | --- |
| Bluegill Lake (`bluegill-lake-cascades-gateway-bank`) | The city page, read December 27, still lists the east side closed, including the Blue Gill Shelter |
| Dallas City Park (`rickreall-dallas-city-park-bank`) | The city [trail page](https://www.dallasor.gov/399/Rickreall-Creek-Trail-System), read December 27, says there is no entry to creek banks and riparian areas along the trail, which runs through the park. The latest Esri image, dated April 13, 2025, shows the lot, and trees hide most of the creek |
| Oregon Fishing Club, Turner Lake (`ofc-turner-lake`) | The club's home page says members only, and the member entrance and parking are not identified. The latest Esri image is dated April 13, 2025 |
| Joe Dancer Park (`yamhill-joe-dancer`) | The [city page](https://www.mcminnvilleoregon.gov/parksrec/page/joe-dancer-park) says the river runs along the park and lists trails, and it names no river access. The latest Esri image, dated September 22, 2025, shows the lots, the fields, and a wooded river edge with no path down the bank |
| Eola Bend County Park (`willamette-eola-bend-county-park-bank`) | [County code 12.05.120(F)](https://www.codepublishing.com/OR/MarionCounty/html/MarionCounty12/MarionCounty1205.html) bars capturing fish in a county park. The county [brochure](https://www.co.marion.or.us/PW/Parks/Documents/ParksBrochure_Map.pdf) marks fishing at some parks and leaves Eola Bend unmarked. [January 16, 2025 minutes](https://co.marion.or.us/PW/Parks/parkscommission/Documents/2025-01-16%20Parks%20Commission%20Meeting%20Minutes.pdf) say trails near the Willamette were closed for erosion. [January 15, 2026 minutes](https://www.co.marion.or.us/PW/Parks/parkscommission/PublishingImages/Pages/agendaminutes/2026-01-15%20Parks%20Commission%20Meeting%20Minutes.pdf) say the riverside trail is still losing slope. Trees hide the bank |
| Lincoln Access (`willamette-lincoln-access-bank`) | Public Greenway land. A May 23, 2025 visitor describes a path to a side channel. Trees hide the bank in the February 3, 2024 Esri image. The walk to a usable standing place still needs confirmation. Doaks Ferry Access already covers the confirmed main-river bank from the same lot |

Independence Sports Park is active. The city's [December 18 notice](https://www.ci.independence.or.us/city-parks-to-reopen/) says parks reopen beginning the week of December 21. The [closure page](https://www.ci.independence.or.us/closure-faq/), updated August 27, says the boat ramp stayed accessible during the closures. The [trail page](https://www.ci.independence.or.us/willamette-river-trail/), edited December 23, offers trail parking at the ramp, 10 DeAnn Drive. The council sold parcels 2 and 3 on October 27, with closing due by January 15, 2027. The city keeps parcel 1, with the road, the ramp, the trail, the wetlands, and the riverbank. The latest Esri image, dated April 13, 2025, shows cars in the striped lot, the ramp, and the rocky bank north of the ramp. The December 23 trail page offers trail parking at that ramp. [ADR 0026](../adr/0026-best-effort-parking-and-latest-imagery.md) covers pin position inside a legal lot. The October 27 staff comment that the ramp lot is reserved for boat-related use stays in the access notes. The August 27 closure page still says other city parks are closed. The listing comes up for review on January 16, 2027.

Luckiamute West Pond is active. The [state parks page](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=192) calls the 300-acre south parcel a great place for wildlife viewing and fishing. It describes parking at the South Trailhead and a half-mile walk to West Pond, and it asks visitors to follow restoration, habitat, and private property signs. [Oregon Hikers](https://www.oregonhikers.org/field_guide/South_Luckiamute_Loop_Hike), last edited April 28, 2026, says signs ask visitors not to approach the pond, and the rules section says to obey signs not to approach the West Pond too closely, because turtles nest there. The listing carries that as a habitat caution. The latest Esri image, dated April 13, 2025, shows the trailhead lot, the pond, and an open west bank. The bank pin and the map marker sit on that bank at `44.7165, -123.16061`. The pin is approximate.

Eola Bend is inactive. The current county page describes a footpath and picnic tables along the river, open sunrise to sunset, reached through Minto-Brown Island Park. County code 12.05.120(F) bars capturing fish in a county park. The county brochure marks fishing at some parks and leaves Eola Bend unmarked. January 16, 2025 minutes say trails near the Willamette were closed for erosion. January 15, 2026 minutes say the riverside trail is still losing slope. The latest Esri image, dated February 3, 2024, shows a riverside path, and trees hide the bank. The later summer 2024 state image also shows trees and brush on the bank. The bank pin stays withheld.

Lincoln Access is inactive. Parklands lists 12 parking spaces. A May 23, 2025 visitor describes the Doaks Lincoln road to a T: right is the small lot, and the other side of the T has a path to a small side branch of the Willamette. Parking uses the Doaks Ferry gravel lot at `45.01822, -123.07731`. The latest Esri image, dated February 3, 2024, hides the side-channel bank under trees. The walk to a usable standing place still needs confirmation. Doaks Ferry Access already covers the confirmed main-river bank from the same lot. The bank pin stays withheld.

## December 27 latest imagery recheck

Twelve listings still cited only 2024 imagery after newer Esri dates were available. Nine were activated or added in this expansion. St. Louis Ponds, Sheridan Pond, and Independence Riverview are existing listings that were already on the map. Each was rechecked on the latest Esri image at the fishing pin. Woodburn Pond was rechecked later the same day.

| Listing | Latest Esri date | What the image shows |
| --- | --- | --- |
| Dayton Landing | September 22, 2025 | Trees hide the ramp and the sand at the pin. The listing stays active on the summer 2024 state image |
| Rogers Landing | September 16, 2025 | The lot, path, and sandy bench are still visible |
| Santiam Rest Area | August 31, 2025 | The gravel bar west of the ramp is still open |
| Stayton Bridge ramp | April 14, 2025 | The ramp, track, and grass strip are still visible |
| Sarah Helmick | April 13, 2025 | Trees hide the beach. The listing stays active on the summer 2024 open-beach image, the park trails, and visitor reports |
| E.E. Wilson Pond | April 13, 2025 | The lot and the south pier are still visible |
| Independence Riverview | April 13, 2025 | The lot and grass are visible. The river covers the lower gravel and the pin, which is on open gravel in the summer 2024 state image |
| Aumsville Ponds | February 27, 2025 | The lot, lawn, and north shore are still visible |
| Stayton riverfront | April 14, 2025 | The park paths and river bank are still visible |
| Social Security Hole | September 25, 2025 | The gravel standing area is still visible |
| St. Louis Ponds | September 16, 2025 | The moved fishing pin is on the paved fishing platform |
| Sheridan Pond | June 5, 2025 | The earlier moved pin sat in the water. The pin is now on the pale shore beside the small structure, at `45.08810, -123.38972` |
| Woodburn Pond | September 16, 2025 | The fishing pin sits on the southeast bank beside a small pale opening. Trees shade part of that bank. The pins and the active status did not change |

## December 27 Lincoln Access and Bluegill Lake recheck

This recheck activated Lincoln Access and kept Bluegill Lake inactive. The 28 additions are now 25 active and 3 inactive: Dallas City Park, Bluegill Lake, and Eola Bend. Twenty-five access audits are `supported`, one is `unresolved`, and two are `blocked`. The 20-mile circle holds 57 listings, 52 active and 5 inactive. The 20.5-mile buffer holds 59 listings, 54 active and 5 inactive. The [follow-up ledger](../../data/coverage-followup-2026-12-27-lincoln-bluegill.json) holds both decisions.

### Lincoln Access

Lincoln Access (`willamette-lincoln-access-bank`) was inactive because the walk to a usable standing place was treated as unconfirmed. The evidence supports the entrance, the lot, and the path to the water:

- **Entrance:** [Google Street View](https://www.google.com/maps/@?api=1&map_action=pano&pano=8ULwUksz0rfh2FHdm1YMBQ&heading=26&pitch=0&fov=80) from June 2026 shows the entrance at the bend in Lincoln Road NW. The day-use lane passes a gate that appears to be swung open and runs into the trees. A white sign there reads "Day Use Area, Willamette River Greenway," and a brown sign beside it says hunting is prohibited. The fenced dirt driveway next to the lane, marked "Posted," is private.
- **Lot:** state aerial images from [2018](https://imagery.oregonexplorer.info/arcgis/rest/services/OSIP_2018/OSIP_2018_WM/ImageServer/exportImage?bbox=-13701005.19,5624965.72,-13700855.19,5625115.72&bboxSR=3857&imageSR=3857&size=900,900&format=jpg&f=image) and [2022](https://imagery.oregonexplorer.info/arcgis/rest/services/OSIP_2022/OSIP_2022_WM/ImageServer/exportImage?bbox=-13701005.19,5624965.72,-13700855.19,5625115.72&bboxSR=3857&imageSR=3857&size=900,900&format=jpg&f=image) show a vehicle in a small clearing at `45.02259, -123.07774`, inside the state parcel. Google satellite imagery shows the same clearing. The Oregon Parklands layer lists 12 parking spaces and general water access.
- **Path and bank:** a [May 23, 2025 post](http://www.casingoregon.com/2025/05/finding-oregons-roots-lincoln-and.html) says the path "leads to a small side branch of the Willamette." Its photo of the side branch, dated May 10, 2025 in the file name, was taken at the water's edge. That photo, the public day-use entrance, and the lot are the evidence for the side-channel bank. The channel is about 50 meters from the lot in a straight line. The road from Highway 221 runs east to the bend. South from the bend is the Doaks Ferry lot. North from the bend is the signed day-use lane, and the only side channel at that junction lies just east of the lane. The visitor's "other side of the T" is therefore the day-use lane. The visitor's account places the path on that side of the junction, and trees hide where the path leaves the lot. The [2004 Willamette River Trail inventory](https://people.wou.edu/~taylors/eisi/Willamette_River_Trail_Middle_Reach.pdf) lists drive-in entry, parking, and primitive paths. Its gravel-shore point is about 235 meters east of the lot, toward the main river.
- **Permission:** no manager rule or notice that bars fishing or closes the bank was found. The [State Parks Greenway page](https://stateparks.oregon.gov/index.cfm?do=park.profile&parkId=194) says some Greenway lands protect "places where you can pull your canoe to shore, fish or walk along the river." It does not name Lincoln Access. The [state park rules](https://secure.sos.state.or.us/oard/displayDivisionRules.action?selectedDivision=3414) bar entry to a closed area and name no fishing ban at Lincoln Access. The Oregon Parklands layer, ODFW Willamette Zone rules, and emergency closure notices were also searched.
- **Fishery:** no catch report, angler account, or State Parks page that names fishing at Lincoln Access was found. The evidence is indirect. ODFW's [warmwater page](https://myodfw.com/articles/warmwater-fishing-north-willamette-area) calls the Willamette north of Salem outstanding for bass and panfish. The Marine Board's [December 2007 river guide](https://www.oregon.gov/OSMB/forms-library/Documents/Publications/WillametteRiverGuide07.pdf) says many sloughs and side channels between Albany and St. Paul lure anglers for bass, crappie, and other panfish. Its Lincoln Access entry at river mile 77 covers only the town's history. ODFW's [smallmouth bass habitat map](https://nrimp.dfw.state.or.us/arcgis/rest/services/FHD/OregonFishHabitatDistribution/FeatureServer/89/query?geometry=-123.0768%2C45.0231&geometryType=esriGeometryPoint&inSR=4326&distance=30&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json) draws the Willamette River line through this channel. That line rests on documented 2013 seine and electrofishing observations for the Willamette as a whole and was revised March 27, 2019. The Greenway page quoted above says some Greenway lands are places to fish. [The Outdoors App](https://theoutdoorsapp.com/parks/lincoln-access-willamette-river-greenway-135) lists fishing at Lincoln Access. It carries low weight because it wrongly says the site is named for Lincoln County. The owner chose to activate Lincoln Access on the same basis as Doaks Ferry Access.

The parking pin moved from the Doaks Ferry lot at `45.01822, -123.07731` to the day-use lot. The walk is 1 to 3 minutes. The ease-of-access score rose from 4 to 6 because the walk no longer starts at Doaks Ferry, and the research-confidence score rose from 3 to 4. Trees hide the exact standing place, so the fishing pin stays withheld. The separate pools seen in summer 2024 are seasonal low water, and the season notes and monthly scores carry them. Doaks Ferry Access is a separate listing for the main-river bank.

[County taxlots](https://maps.co.polk.or.us/arcserv2/rest/services/Klop_core/Acct_35/FeatureServer/0) place about the first 35 meters of the lane on a private parcel. The state sign and the gate support public entry there, and the easement or road document was not found. The posted hours, the room to stand, and the fish in the channel are still unknown.

### Bluegill Lake

Bluegill Lake (`bluegill-lake-cascades-gateway-bank`) stays inactive, with its access audit `blocked`. The [city page](https://www.cityofsalem.net/cascades-gateway-park), read December 27, says the west side of Cascades Gateway Park is open, including Wirth Lake Access. It says the east side is closed, including the Mill Creek area, the playground, the Blue Gill Shelter, the Beaver Grove Shelter, and the park restrooms. The city page is the source for the closure.

A [July 29, 2022 Salem Reporter article](https://www.salemreporter.com/2022/07/29/cascades-gateway-park-to-reopen-monday-a-year-after-city-officially-ended-sanctioned-homeless-camping/) says the park had been closed to the public since August 19, 2021, and that the west side was scheduled to reopen August 1, 2022. No report of an east-side reopening was found.

[Google satellite imagery](https://www.google.com/maps/@44.91424,-122.99132,200m/data=!3m1!1e3) marked 2026 was inspected December 27. Its capture date is unknown. It shows the lake, with its lot and lawn on the east side. A [wider Google view](https://www.google.com/maps/@44.9130,-122.9905,800m/data=!3m1!1e3) shows Blue Gill Lake north of Mill Creek, the dog park and Walter Wirth Lake south of the creek, and a footbridge across the creek. The footbridge from the open west side leads into the closed area. The lake, its lot, and the walk between them are on the closed east side. Trees still hide the shore, as they do in the February 3, 2024 Esri image and the summer 2024 state image. The fishing pin stays withheld, and the city closure is still the reason the listing is inactive.

The listing had understated the catches. [Fishbrain](https://fishbrain.com/fishing-waters/V3rdu_z0/bluegill-lake), reread December 27, shows 50 logged catches and lists bank fishing. The top species are largemouth bass, common carp, and bluegill, and yellow perch is among the recent reports. The page shows no catch dates, so the scores did not change. Walter Wirth Lake is the open fishery in the same park.

Neither listing has a saved shared availability record, so `data/spots.json` sets their status on the live site after publication.
