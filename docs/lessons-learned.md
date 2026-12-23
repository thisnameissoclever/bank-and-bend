---
title: Lessons learned
type: history
created: 2026-11-23
updated: 2026-12-23
verified_at: 959e291
---

# Lessons learned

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

The December 22 expansion missed lake-level controls and used the reservoir level at one dam to judge banks where releases from another dam change the water level. Before marking an access active, trace the inflow, outlet, and controls, then verify that the gauge, forecast, or operator's maximum describes water at the fishing position. Check that water and ground heights use the same elevation reference. Record the inputs in `data/water-checks.json` and run the water-level check. Leave directions disabled when the available evidence cannot establish the required clearance.

## Verify what a map date means

The December 22 expansion treated a boating inventory’s map display dates as Hoover’s closure dates. Read the geographic data service’s field definitions before assigning a date to a closure. Verify the facility affected and the dates in the manager’s notice. If the notice gives no reopening date, record the current status and schedule a review.
