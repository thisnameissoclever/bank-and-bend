---
title: Lessons learned
type: history
created: 2026-11-23
updated: 2026-12-24
verified_at: 959e291
---

# Lessons learned

## Check scoring choices after preference cleanup

The database removes the retired species weight before the account loader checks for historical defaults. Requiring that key prevented a match and made old defaults look like personal choices. Test both historical sets before and after cleanup, plus a one-factor edit that should survive. Also test a partial record that turns off the only factor with a positive default. Keep the saved zero even when there is no weight left to calculate a score.

## Retry a failed signup without refilling the form

The signup test used to type the password again after a failed submission. That masked a form reset that prevented a direct retry. Keep the password masked in the open form until the visitor succeeds or leaves signup. Test a failed submission with the password visible, check that it becomes hidden, and retry without entering it again.

## Verify dialog placement on the actual page

The standalone favorite prompt was centered, but the site reset the browser’s default dialog margins. The prompt opened in the upper-left corner. Set the dialog margins explicitly and check the center of the rendered dialog against the viewport on phones, unfolded screens, tablets, and desktops. A page can pass an overflow check with the dialog in the wrong place.

## Match a pending favorite to the sign-in that started it

When the first account request failed, the map offered the guest sign-in prompt to someone already signed in. The account page found the session and dropped the favorite request. Keep saving disabled until the map confirms guest access or loads the account records. Test an unavailable account service followed by a successful retry and a single save.

Another tab can sign in after the map confirms guest access. A fresh favorite request must still open the sign-in or signup form the visitor chose. Verify that opening the form leaves the other account untouched and that only completing the chosen sign-in saves the spot.

Two tabs can start sign-in before the first request finishes. Reading a shared verifier cookie afterward can pair the first tab’s favorite with the second tab’s account. Capture the verifier digest as the sign-in library writes its cookie in the initiating tab. Test overlapping sign-ins and check that only the matching successful callback resumes the save.

## Test unsent filters in two tabs

The map recovered old unsent filters in memory, then lost them when sign-in navigated away. Keep those fields in the tab across the redirect. A change with no known owner stays out of the account upload queue. Test the round trip from the map through sign-in, reload the page, then switch accounts and check which filters appear.

Two tabs for the same account shared one saved copy of their unsent changes. A successful save in one tab could erase a failed change from the other. Keep each change until the server accepts it. Test with two tabs offline, change a different setting in each, reload, and verify that both choices reach the account after reconnection. Confirm that deleting the account clears its unsent changes without affecting another account on the same browser.

## Check the account header with larger text

At 125 percent text size on a phone, the brand could shrink inside its box while the letters ran into the return link. The page still fit the viewport, so the general layout check missed the collision. Keep each action intact and let the header wrap. Check the space between the two links and verify that the words “Back to map” stay together.

## Check the account again when someone confirms deletion

An early version of the deletion page sent the current session cookie without checking which account opened the confirmation. A sign-in in another tab could change the account in between. Bind confirmation to the identity shown when the page opened. Test opening the page as one user and submitting with another user's session. Neither account should change.

The password form verified the account, then asked the shared browser client to change the password. The client read the session again, so a sign-in in another tab could redirect the change to a different account. Use the verified token throughout the operation. Test a switch during verification, the password change, deletion, and sign-out. Check which token each request used and which cookies remain.

The map used to upload pending filters before checking the account when a tab regained focus. If another tab had signed in to a different account, that account could receive the changes. Bind each save to the account that loaded the data and keep pending changes separate. Test switching accounts with unsaved filters and an open journal draft.

When the initial account check failed, reconnecting could replace filters chosen offline with the settings on the server. Keep those choices in the tab until the person changes them. Test a failed initial request followed by a successful refresh and check both the visible choices and the outgoing requests.

A save can pass authentication before the user deletes the account, then write after deletion. Lock the same Auth row in both transactions. Test both orders for newly created and migrated accounts. After deletion, a delayed save must leave the journal, preferences, and profile empty.

## Register the emulator before boot

The local test helper took a build queue slot while the shared device registry still showed the emulator as unclaimed. Register the session before opening the emulator and release the claim only after shutdown. Verify that both projects report the same owner during the run and no owner afterward. See [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md).

## New access records need the complete spot shape

An inactive Big Eddy draft omitted the walk object and supplied two current categories. The map still reads walk data when filtering inactive spots, and the current filter expects one category for the casting position. Keep the walk object with a null duration when the route is uncertain. Use an empty current category list when evidence cannot establish the primary current at an inactive spot. Run the model, access navigation and public research tests before publishing a new record.

## River coverage includes walk-in banks

A launch-led pass missed Alder Flat and an official trail beach. Cross-check boating records against trail maps and agency angling inventories. Trace trail endpoints to the correct water and bank, then verify the parking and fishing status independently.

## Match stocking rows by water and agency district

A search for Devils Lake returned a different lake near Bend. The Lincoln City access records inherited the Bend dates because the match omitted the agency zone and office. Check the name, county, zone, and office before adopting an event. Search spelling variants when the name query returns an unexpected district. Verify that every access on the same water has the same corrected event list, and retain the removed event evidence in the dated stocking ledger.

## Write an owner decision down in the session that hears it

The owner had ruled out OpenStreetMap-based maps in an earlier session, and nothing recorded it: AGENTS.md, the docs, the commit messages, and agent memory were all silent. On 2026-12-22 a design interview offered such a map as an option, and the owner had to repeat the decision. AGENTS.md now requires a decision record in the session that hears the decision. Before offering options in a design question, read docs/adr and search the docs for the subject.

## Verify where the fishing coordinate lands

The December 22 expansion accepted coordinates near the intended fishing spots without verifying the exact place to stand. Center the image on the recorded coordinate using the imagery service's returned extent. At close zoom, identify the deck or dry bank and trace the walk to it. Check nearby swimming areas, boat ramps, and inland lawns before accepting a point. If the image and manager's rules still leave the standing position uncertain, withhold the fishing coordinate and record what needs confirmation.

## Trace water control to the fishing position

The December 22 expansion missed lake-level controls and used the reservoir level at one dam to judge banks where releases from another dam change the water level. When describing water conditions at a bank, trace the inflow, outlet, and dam controls, and verify that any gauge, forecast, or operator reading cited describes water at the fishing position. The automated high-water elevation gate was removed on 2026-12-23 ([[0012-no-automated-high-water-gate]](adr/0012-no-automated-high-water-gate.md)), so record river and reservoir levels as fishing context in spot notes and keep open public banks active unless a real closure or access obstacle applies.

## Verify what a map date means

The December 22 expansion treated a boating inventory’s map display dates as Hoover’s closure dates. Read the geographic data service’s field definitions before assigning a date to a closure. Verify the facility affected and the dates in the manager’s notice. If the notice gives no reopening date, record the current status and schedule a review.

## Check fishing rules and advisories at water boundaries

The December 18 bulletin listed Three Rivers, and the coverage review inferred that the main Nestucca stayed open for Chinook. The adopted rule also closed the lower Nestucca through First Bridge near Beaver. At two Albany sites, the review also applied a lake bass limit to the Willamette mainstem and extended a mainstem mercury advisory into a tributary. Before publishing, verify the species, dates, water type, and reach against the adopted rule and the health advisory. Check later notices for explicit changes and compare every affected listing with its applicable reach.

## Count pin support and directions separately

The interior coverage review used the pin support totals as counts of disabled directions. A pin can be supported at an inactive site, where directions are still unavailable. Check pin support against the access audit and check directions against both pin support and current availability.

## Check a suggested alternative against its listing

The Jefferson Boat Ramp exclusion cited the Santiam Rest Area ramp as open while the catalog showed it inactive pending confirmation of the bank fishing rules. Before naming an alternative in a report or ledger, compare its stated status with the listing and the available access evidence.

## Verify posted closures and location labels at the pin

The Gust Backstrom Park review verified dry gravel and estimated high water before checking its position against the posted fish release closure. When a rule closes waters within posted boundaries, use the release-site records and a source that locates the signs to confirm a legal place to cast. Withhold the pin while the boundary and casting position need confirmation. For a reservoir, compare the dock with the markers that separate lake rules from tributary exceptions.

The Lyons-Mehama listing moved to the Linn County approach while both ledgers still named the old Marion County region. After moving a marker across a jurisdiction boundary, check that the spot, paired decisions, and additions summary all name the jurisdiction of the new point.
