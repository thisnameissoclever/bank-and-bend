---
title: Lessons learned
type: history
created: 2026-11-23
updated: 2027-01-01
verified_at: 705a357
---

# Lessons learned

## Follow one spot through the whole trip

The list and map used the same filters, but closing details cleared the only reference to the selected spot. A map with no visible pins also gave no way to distinguish offscreen results from an empty search. Keep selection separate from whether details are open. Open a result below the fold, return, and locate it on the map. Test a pan away from all results and a filter that excludes every spot separately.

An underlined spot name made only the title look tappable. Check that taps on the score, walk time, padding, and chevron all open the same spot. A centered reset prompt covered the map. Keep the empty state below the map and verify that a drag ending over **Clear filters** leaves the choices intact. A deliberate tap should keep the search text.

## Check for leftover map pins after closing details

On Android, filtering two spots down to zero cleared the map until someone opened and closed spot details. After that, the same filter left two red Google Maps pins behind. React Native can add or remove a native parent when its accessibility settings change, and the map restores markers on reattachment.

Keep the map’s native parents mounted when hiding controls from screen readers behind a panel. On an Android device, search for Wallace Pond, open a result, return, and set Overall fit above both scores. Check that no markers remain. Clear filters and verify both labeled pins return without red duplicates. Repeat after opening the menu and Settings.

## Read each alert switch without its heading

The Settings mockup put “Stocked” under “Favorite spots.” Neither label said what the switch turned off. Name the alert in the switch label and identify the trigger in the same row. Scroll the heading out of view and check that each row still distinguishes alerts about favorites from alerts about nearby spots. Turn on each nearby alert and check that its distance and any minimum score appear beside it.

Measure heading spacing from the card border to the visible letters. The font added space above “Map score spacing” even with equal padding. Compare the visible top gap with the side and bottom gaps at the default text size and one step larger.

The notification permission card kept its space after the device granted access and its only button disappeared. Check the screen before and after granting permission. Remove the whole row and its gap after success. Recheck permission when the app resumes so people can restore access if they turned it off.

## Test a slider with a drag and a tap

On an Android tablet, dragging the Overall fit thumb left the value at “Any.” Tapping at the same endpoint changed it to 6.1. Tests that supply a position directly skip the touch events that distinguish these gestures. Drag in both directions, lift the finger, and check the value and match count. Scroll vertically from the same track and check that the value stays put.

## Check the whole map marker

Two nearby spots could hide each other's scores because the map reserved space around each dot before trying to place a number. Try the available positions first. Check the whole tap target, including transparent space between a score and its name, so a tap on a neighboring dot opens the right spot. Run `node --experimental-strip-types --test tests/marker-layout.test.ts` and check the same pair in each [spacing setting](adr/0034-mobile-map-score-spacing.md). With all scoring weights at zero, check that a lone Stocking spot still shows its flag next to the question mark.

On Android, automatic text fitting shrank some numbers and stocking ages inside normal-sized markers. Use explicit sizes and check the longest stocking age at the default text size and one step larger on a device. When a delivery window crosses the 45-day cutoff, the compact label can read “44d-1mo” because the older date rounds down to a whole month. Use elapsed days for both ends of that range on the mobile map.

Google Maps can report the position of a nearby marker when someone taps a score beside its dot. Use the tap position to identify the visible score. At a crowded zoom, tap the number and the dot separately. Both must open the same spot, and returning to the map must preserve the view.
## Update a shared audit guide at its source

Editing the generated Claude copy of the spot audit made Agent Kit Sync treat it as independently maintained. It stopped tracking both files in that skill. Check the [copy list](../.agents/agent-kit-sync-copies.json) before editing a skill. Change the source, then verify after sync that both files still appear in the list and match their sources. Check relative links from both directories because the overdue audit lives only under `.agents/skills`.

## Explain the evidence behind a snow decision

The Coldwater Lake explanation described snow covering the trail as a fact. It cited a measurement four miles away and omitted the model's estimate at the shore. The reviewer had inferred conditions along the walk. Compare the explanation with the dated sources and check that it distinguishes the observation, the estimate, and the likely effect on access. Follow [the snow access decision](adr/0027-deep-snow-and-access.md).

## Check what anglers can find after an access decision changes

The December 21 review hid previously verified banks based on high-water readings. The December 23 correction covered the spots paused in that day's work, leaving earlier decisions in place. When an access rule changes, scan inactive records, unresolved audits, and shared availability for older decisions based on the same evidence. Review each affected bank and verify the published status and directions under the [high-water decision](adr/0012-no-automated-high-water-gate.md).

Neither bank matched a search for “Daybreak Regional Park and Boat Launch” even with filters cleared. Check the full facility name in Explore on the website and mobile app. With filters cleared, each associated bank should appear. With default filters, check which banks qualify and why.

## Verify the files written by a research update

The December 27 availability review found question marks in place of apostrophes and separators after research prose was assembled into the catalog. Read generated records back as UTF-8. Check changed prose in the catalog, proposal, and ledger. Leave URL query strings and genuine questions intact.

Compare the ledger's review dates with the file and the shared record that will govern the live spot. Record a completed source sweep in both places when a shared record exists. When a required source failed, retain the earlier date and name the missing evidence. If an applied proposal already uses the research date, follow the naming rule in [Data model](DATA-MODEL.md#access-audit-availability-and-closures).

## Check all changes since the last website deployment

Documentation and mobile releases triggered website builds because Vercel processes Git pushes independently of the GitHub Actions skip marker. Comparing only the last commit could also hide an earlier website edit in the same push. Use the comparison in [[ARCHITECTURE]](ARCHITECTURE.md#website-deployments). Run `node --test tests/ignore-website-build.test.mjs` and check that mobile-only and research-only changes skip the build while a mixed change that includes website code still builds.

## Check the catalog on a clean build

The phone needs the bundled catalog to open offline on first launch. A local build can reuse a file that Git ignores and Expo never receives. Before a paid build, run the mobile package’s Expo post-install command in a clean copy without `mobile/generated/catalog.json`. Check that the command generates the file and that its list and detail files pass the integrity checks in [[ARCHITECTURE]](ARCHITECTURE.md).

## Measure catalog connectivity separately from local work

The mobile app could show **Offline** after the server replied. A single deadline included every download, validation, and waiting for local storage. The app also treated a failed device internet check as a disconnection, which could prevent recovery. Time each network transfer separately and test a connected network against the catalog. Verify that a stalled download shows the warning, a slow local check does not, and a successful response clears it even when the device cannot confirm internet access.

## Include SDK data in Google Play disclosures

The first Data safety draft covered the app's own features but missed automatic reports from Google Maps. Check each SDK's disclosure against the features the app uses. In the expanded Play preview, verify the collection and sharing purposes against the [store listing](store-listing.md#google-play-data-safety). An optional push token and an automatic Maps identifier fall under the same device ID question.

## Check the controls on the built account page

The account sliders inherited the default-weights editor’s row spacing and stretched across the number fields. The standalone design did not load those rules. Give each editor its own row class. On the built page, check the gap between each slider and its number field, then compare each visible button label’s center with the center of its button. Include the saving, saved, and retry states. A hidden label that reserves width can move the visible label if the two occupy different grid rows.

## Check scoring choices after preference cleanup

The database removes the retired species weight before the account loader checks for historical default weights. Requiring that key prevented a match and made old default weights look like custom weights. Test both historical sets before and after cleanup, plus a one-factor edit that should survive. Also test a partial record that turns off the only factor with a positive default weight. Keep the saved zero even when there is no weight left to calculate a score.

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

## Keep the map available when the first-launch record is unreadable

The first-launch controller treated a failed read as a fresh install. A returning angler could see the account choices and permission prompts again. If the read fails, open the map for that session and leave the record alone. When saving completion fails, check whether the write reached storage before trying again. Test both a lost response and unavailable storage, then reopen the app after storage recovers and check that no prompt repeats.

The original screen owned the controller, so replacing the screen could restart sign-in or a permission request before the save began. Keep the [first-launch session](adr/0020-first-launch-choice.md) alive across screen changes. Test by replacing the screen during each prompt and counting requests.

## Read the source notes on the spot screen

The Spearfish Lake history screen displayed an HTTP error from the research log. The app had copied the source note into the spot details. Keep the original note in the catalog. Check the text anglers see for useful access information, dates, and any uncertainty that affects a visit. Test the display against every source note, including notes with a mix of fishing facts and retrieval errors.

Removing an entire sentence about a failed page request also removed evidence that only a search excerpt was available. Read each revised note in full. Check that it still identifies the excerpt and distinguishes a general location from a verified route. Test the sentences before and after the change together.

Spot details also exposed the research log and showed request errors in access findings and score explanations. Keep the log in the research download. Check every source, access finding, uncertainty, and score explanation for error codes with or without a space after HTTP.

## Start the map test without a connection

On a fresh Android installation in airplane mode, Explore counted 169 spots and Stocking counted 56, yet both maps were blank. The app handed the pins to Google as soon as it found a configured key. A previous online session could hide the problem by leaving imagery on the device. Draw the stored pins independently until the native map finishes loading. Test a first launch in airplane mode, open a spot, switch tabs, and reconnect without moving the viewport.

Test the blue dot after a cold start in airplane mode too. On the Android emulator, Google's map requested GPS fixes, but the balanced location watch on the offline map left GPS idle. Request high accuracy while the offline map is visible. Verify the dot moves between fresh fixes, then reconnect and check that the native map takes over without a second dot.

## Check closures that commit out of order

The mobile catalog used the largest audit ID to decide which local copy had newer closures. A transaction with a smaller ID could commit later without changing that number. Count committed entries in the append-only audit in the same query that reads the overrides. In the database test, commit ID 2 before ID 1 and verify that the catalog revision advances after each commit.

## Check an actual compressed catalog response

The Vercel preview served a Brotli-compressed detail file with a weak ETag. The app and the release script expected a quoted digest without the `W/` prefix, so they rejected an otherwise valid update. Accept either tag format and always recompute the digest of the decoded response. Test both download paths with changed files and with altered content carrying the original tag.

## Read closures and their revision together

Two queries in one transaction could return the old access records and the next audit revision if a closure took effect between queries. PostgreSQL uses a new snapshot for each statement at its default isolation level. Read both in one statement. Test an empty set of overrides with an existing audit history as well as several accesses with different revisions.

## Check mobile tests with the root compiler

The mobile type check and refresh tests passed while the website preview failed on an untyped setter in a test fixture. The Node test runner strips TypeScript annotations before execution. The root type check still covers `tests` and the mobile compiler checks the app. Run both when a mobile change touches root tests. The production website build now uses [a narrower configuration](ARCHITECTURE.md#website-deployments).

## Check catalog refreshes with separate readers

A foreground refresh and a background task can each read the same saved snapshot before either writes. Match each write against the SQLite row it read. In tests, let one cache save a newer availability revision while the other still holds its old read. Verify that the second cache keeps the newer revision, a clean HTTP 304 (unchanged) response makes no snapshot write, and a server response with an older availability revision leaves the current snapshot intact. Also test that the server can restore earlier research or weights at the same availability revision. [[ARCHITECTURE]](ARCHITECTURE.md)

A running app could keep showing old data after a background task saved a newer catalog. It checked for another writer only after a successful network request. Check SQLite when the app resumes. Test with two readers, hold the first request open, and let the second reader save a closure. Verify that the first reader displays the closure before the request completes and keeps it if the request fails.

Two copies with the same availability revision can have different research. Ignoring the server response whenever the saved copy changed could discard a correction. In a test, change the saved copy during a request. Verify that the app asks the server once with the new tag and handles both an unchanged response and a correction.

## Check the offline catalog inside the Android package

After the catalog grew to 584 spots, Gradle reused an older package. React Native watched source files inside the app folder and missed both the generated JSON and the shared code outside that folder. Declare both as inputs to the Android bundle task. After a catalog change, build again without cleaning and verify that the packaged bundle contains the new list tag and all 32 detail tags.

## Launch the optimized Android package before trusting the build

The first optimized Android package installed and then closed during startup. Room loads the WorkManager database by reflection. The optimizer retained the class name and removed its no-argument constructor. The Expo configuration now preserves that constructor. Check the final APK with Android's APK Analyzer and launch it in airplane mode. The saved map should open without a development server.

## Check mobile designs against the same spot on the website

The first mobile detail design showed overall fit and seasonal prospects alone. At Kress Lake, a fit of 7.3 concealed a privacy score of 4. The review checked spacing and controls without comparing the information an angler could use on the website. Check the same record on both surfaces. Find every score, its reason and contribution, the access and water conditions, and the route to each detail section. Compare the filter choices too. Show how someone reaches any information below the first screen.

## Keep Windows native build paths short

Gradle could not start an Expo script that existed at a 260-character path. A shorter drive alias still resolved to the long path. The hoisted mobile install in [[ARCHITECTURE]](ARCHITECTURE.md) shortens the actual path. A fresh checkout brought the problem back when its isolated install put the script at 269 characters. Before starting Gradle, verify the mobile installation uses the hoisted layout and any cached native module paths still match it. Verify the Android build completes native configuration and produces the expected APK.

## Check the deliverable before closing a build

The mobile project was called complete when the design records and issue list were published. The check covered the planning work alone. Track each platform separately and compare the result with the original request before closing. For an app, verify the installable build, device checks, and any requested release against the tracking issue.

## Register the emulator before boot

The local test helper took a build queue slot while the shared device registry still showed the emulator as unclaimed. Register the session before opening the emulator and release the claim only after shutdown. Verify that both projects report the same owner during the run and no owner afterward. See [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md).

## New access records need the complete spot shape

An inactive Big Eddy draft omitted the walk object and supplied two current categories. The map still reads walk data when filtering inactive spots, and the current filter expects one category for the casting position. Keep the walk object with a null duration when the route is uncertain. Use an empty current category list when evidence cannot establish the primary current at an inactive spot. Run the model, access navigation and public research tests before publishing a new record.

## River coverage includes walk-in banks

A launch-led pass missed Alder Flat and an official trail beach. Cross-check boating records against trail maps and agency angling inventories. Trace trail endpoints to the correct water and bank, then verify the parking and fishing status independently.

## Match stocking rows by water and agency district

A search for Devils Lake returned a different lake near Bend. The Lincoln City access records inherited the Bend dates because the match omitted the agency zone and office. Check the name, county, zone, and office before adopting an event. Search spelling variants when the name query returns an unexpected district. Verify that every access on the same water has the same corrected event list, and retain the removed event evidence in the dated stocking ledger.

## Keep club login out of public stocking reviews

The December 31 runs treated access to Oregon Fishing Club member pages and dated releases from Indian Springs Trout Farm as prerequisites for clearing the public stocking backlog. The stillwater review rule had grouped these private fisheries with public lakes. Follow the [private paid fisheries decision](adr/0031-private-paid-fisheries.md). Verify that the affected records appear in Explore under the paid fishing filter, have no public stocking due date, and still carry access and seasonal reviews. Check that the public Turner Lake record keeps its agency events.

## Preserve score badges during spacing changes

The website density draft added an unrequested label inside the existing 40-pixel score circles. The label drew attention away from the numeric score, and the owner rejected it in review. When changing spacing, preserve the existing interface content. Compare current before-and-after screenshots and check that each score stays as easy to read as it was before the change.

## Measure the gap below the last action

The Explore and Stocking mockup centered **Show on map** in a 44-pixel row, then added the card’s bottom padding. In Balanced Explore at default text size, the visible action had 14 pixels above it and 28 below. The automated check compared dividers on sibling elements and missed the card’s own bottom edge. The reviewers missed it too.

Follow the [spacing review](adr/0037-interface-spacing-review.md). Measure from the divider to the visible label and icon, then from there to the card’s inner edge. Removing the redundant padding left 14 pixels above and below the action and preserved the full tap target. Recheck both gaps after rendering each density.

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

## Test release builds on attached Android devices before handoff

A release handoff reached the owner after emulator-only testing, because [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md) then said the owner tests on the physical devices. The first run of the upload-signed release APK on the attached Pixel Tablet showed a blank map: the Android Maps key did not yet allow the new upload certificate. Before handing over a release build, run it on every attached, unlocked Android device as [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md) describes. When the map is blank, read `adb logcat` for `Google Android Maps SDK: Authorization failure`, which names the certificate fingerprint and package the key must allow.

## Test database writes with the production driver's parameter encoding

Signing in on a tablet showed "Favorites could not sync" for the owner's account. Two saved favorites held the JSON strings `"true"` and `"false"` where the app expects booleans, and the mobile app rejects the whole list when one record is malformed. The favorite update bound JSON text to a `$3::jsonb` parameter. The production driver, postgres.js, encodes every value bound to a `json` or `jsonb` parameter, so it encoded the text a second time. The PGlite tests passed because PGlite's client sends such text unchanged. Cast bound JSON text through text (`$3::text::jsonb`), as [[ARCHITECTURE]](ARCHITECTURE.md#environment) requires. When a statement binds a value to a typed parameter, test it through the helper in `tests/postgres.test.ts` that applies the driver's encoding, and check the stored type with `jsonb_typeof`.

## An unlocked phone is not a free phone

A device check tapped and scrolled on the owner's phone while the owner was using it. One tap opened another app and one scroll landed in a different app. The worker had checked only that the phone was attached and unlocked, and the device rules said nothing about a phone in use. Follow the [physical device steps](adr/0019-shared-android-emulator.md#physical-android-devices), which now include an idle check and require the owner's yes for the owner's own phone. The check reads `dumpsys` output only. It cannot see someone watching a video or holding the phone without touching it, which is why the owner's phone also needs a yes. To verify, run `npm run devices -- device-idle <serial>` against a phone in someone's hand and confirm it exits nonzero with "in use".

## Allow every Google Play signing certificate on the Maps key

The first copy installed from Google Play showed markers on a blank map. Play Console listed three signing certificates for the app: a classical key, a post-quantum key, and a previous key. The Android Maps key allowed only one of them. Adding the other two fixed the map on the same phone without a new build. Follow the [mobile build configuration](ARCHITECTURE.md#mobile-development) when adding fingerprints, and check the App signing page again after a signing key changes. To verify, install the app from Google Play and confirm that map imagery loads; a locally signed build cannot show this fault.

## Attach pull request screenshots with gh --attach

Pull request #111 pushed an unmerged orphan branch (`twt3/pr-111-screenshots`) holding seven PNGs, matching an older leftover branch (`twt3/pr-57-screenshots`) and earlier repository screenshot commits. The installed `gh` CLI (v2.108.0) already supported native `user-attachments` uploads through `--attach`, added in v2.99.0. The mistake came from assuming `gh` lacked image upload support without checking `gh pr edit --help`, combined with the shared `pr` skill suggesting `docs/pr-screenshots/`.

Never commit screenshots into the repository or push orphan screenshot commits or branches. Write relative Markdown image paths (such as `![After](./after.png)`) in `--body-file` and pass `--attach ./after.png` on `gh pr create`, `gh pr edit`, `gh pr comment`, `gh pr review`, `gh issue create`, `gh issue edit`, or `gh issue comment` (up to 50 files per command). Check the installed CLI's `--help` output and current docs before claiming a tool lacks a capability. To verify, read back the pull request body with `gh pr view --json body`, confirm every embedded image URL points to `https://github.com/user-attachments/assets/...` with zero `raw.githubusercontent.com` links, and confirm `git ls-remote --heads origin` lists zero screenshot branches.
