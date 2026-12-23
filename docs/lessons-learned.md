---
title: Lessons learned
type: history
created: 2026-11-23
updated: 2026-12-23
verified_at: 959e291
---

# Lessons learned

## Launch the optimized Android package before trusting the build

The first optimized Android package installed and then closed during startup. Room loads the WorkManager database by reflection. The optimizer retained the class name and removed its no-argument constructor. The Expo configuration now preserves that constructor. Check the final APK with Android's APK Analyzer and launch it in airplane mode. The saved map should open without a development server.

## Check mobile designs against the same spot on the website

The first mobile detail design showed overall fit and seasonal prospects alone. At Kress Lake, a fit of 7.3 concealed a privacy score of 4. The review checked spacing and controls without comparing the information an angler could use on the website. Check the same record on both surfaces. Find every score, its reason and contribution, the access and water conditions, and the route to each detail section. Compare the filter choices too. Show how someone reaches any information below the first screen.

## Keep Windows native build paths short

Gradle could not start an Expo script that existed at a 260-character path. A shorter drive alias still resolved to the long path. The hoisted mobile install in [[ARCHITECTURE]](ARCHITECTURE.md) shortens the actual path. Verify the Android build completes the native configuration step and produces the expected APK.

## Check the deliverable before closing a build

The mobile project was called complete when the design records and issue list were published. The check covered the planning work alone. Track each platform separately and compare the result with the original request before closing. For an app, verify the installable build, device checks, and any requested release against the tracking issue.

## New access records need the complete spot shape

An inactive Big Eddy draft omitted the walk object and supplied two current categories. The map still reads walk data when filtering inactive spots, and the current filter expects one category for the casting position. Keep the walk object with a null duration when the route is uncertain. Use an empty current category list when evidence cannot establish the primary current at an inactive spot. Run the model, access navigation and public research tests before publishing a new record.

## River coverage includes walk-in banks

A launch-led pass missed Alder Flat and an official trail beach. Cross-check boating records against trail maps and agency angling inventories. Trace trail endpoints to the correct water and bank, then verify the parking and fishing status independently.

## Match stocking rows by water and agency district

A search for Devils Lake returned a different lake near Bend. The Lincoln City access records inherited the Bend dates because the match omitted the agency zone and office. Check the name, county, zone, and office before adopting an event. Search spelling variants when the name query returns an unexpected district. Verify that every access on the same water has the same corrected event list, and retain the removed event evidence in the dated stocking ledger.

## Write an owner decision down in the session that hears it

The owner had ruled out OpenStreetMap-based maps in an earlier session, and nothing recorded it: AGENTS.md, the docs, the commit messages, and agent memory were all silent. On 2026-12-22 a design interview offered such a map as an option, and the owner had to repeat the decision. AGENTS.md now requires a decision record in the session that hears the decision. Before offering options in a design question, read docs/adr and search the docs for the subject.
