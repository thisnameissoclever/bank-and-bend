---
title: Keep the selected fishing spot in view
type: reference
status: accepted
created: 2026-12-27
updated: 2027-01-01
sources:
  - code: mobile/App.tsx
  - code: mobile/src/ExploreHeader.tsx
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/SpotPreview.tsx
  - code: mobile/src/SpotDetails.tsx
  - code: mobile/src/map-camera.ts
  - code: mobile/src/filter-draft.ts
verified_at: b390533
---

# Keep the selected fishing spot in view

On December 27, 2026, the owner approved a shared map and list for Explore and Stocking. A field check showed why. After opening Kress Lake from the list, returning to the map took two more taps and showed the entire region with no indication of which marker belonged to Kress Lake.

## Browse and compare

Keep search and **Filters** visible. **List** floats above the map. It opens results below the map on phones and alongside it on wider screens. Show the total number of matching spots and sorting options in the list. Leave the map free of counts.

A pin opens a preview. The whole tile opens details, with a bold name and a right chevron. Keep **Close preview** separate. A list entry opens details directly. **Show on map** selects the spot inside the app. **Parking**, **Fishing bank**, and **Area map** open external maps. Keep the return action visible when scrolling through details.

Stocking still [opens its list first](0016-mobile-stocking.md). The map stays visible in list view, so Map style remains available online in both views.

When someone opens a notification and chooses **Show on map** for a spot outside the current results, the map shows that spot as a temporary preview. Closing the preview removes the extra pin. The filtered results and count stay unchanged.

Back returns to the view the visitor came from. Keep the selected place recognizable on the map and in the list. Preserve the list position through details and map switches.

## Move the map deliberately

Prefer a useful saved view at launch. Otherwise, use a foreground location already available under [the launch location rules](0023-mobile-position-at-launch.md) to show nearby spots. A delayed location fix must not undo a manual pan or zoom.

Fit a submitted search or applied filters to the matching spots. When the visitor changes **Maximum drive**, frame the approximate reach around their current position once. The scale uses the same straight-line estimate as the travel filter while road times load. Applying individual route results must not move the map again. Keep location-based views out of saved map preferences.

## Recover without losing the search

1. If matches exist outside the current view and none are visible, **Zoom to spots** brings them into view.
2. If filters leave no matches, show **No matches with current filters** and **Clear filters** in a temporary bar below the map. Leave the map interactive. Show no filter names or individual reset buttons there.
3. Only **Clear filters** resets the shared and Stocking choices. Preserve the typed search and sort order. In a filter sheet, keep changes in the draft until the visitor applies them.
4. When the search itself has no results and there are no filters to clear, leave the search field available to edit.
