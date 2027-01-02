# Bank & Bend documentation

[CLAUDE.md](CLAUDE.md) explains how these pages are kept current.

## Where to start

- **Updating research:** [Methodology](METHODOLOGY.md), then [the update protocol](UPDATE-PROTOCOL.md). Methodology links to the reference for each step.
- **Changing scores or filters:** [Scoring](SCORING.md), then [spot records](DATA-MODEL.md).
- **Changing storage, sign-in, or deployment:** [Architecture](ARCHITECTURE.md), then [migration status](MIGRATION-STATUS.md).

## Guides

- [[METHODOLOGY]](METHODOLOGY.md): the steps for each kind of research update, and when a spot is active or inactive
- [[UPDATE-PROTOCOL]](UPDATE-PROTOCOL.md): what every update must preserve and how to publish it
- [[ACCESS]](ACCESS.md): evidence for parking, walking routes, and fishing positions
- [[COVERAGE]](COVERAGE.md): the search area and which places to include
- [[STOCKING]](STOCKING.md): evidence and fields for stocking reviews

## Reference

- [[SOURCES]](SOURCES.md): what each source establishes and how to query it
- [[DATA-MODEL]](DATA-MODEL.md): fields, allowed values, dates, and duplicate checks
- [[SCORING]](SCORING.md): score definitions and exact calculations
- [[STOCKING-VIEW]](STOCKING-VIEW.md): how the Stocking tab labels, filters, and sorts
- [[ARCHITECTURE]](ARCHITECTURE.md): hosting, storage, authentication, and environment variables
- [[IMAGERY]](IMAGERY.md): satellite layers and their fallback
- [[store-listing]](store-listing.md): Apple App Store and Google Play listing copy

## Decisions

Read these before designing or changing the apps, comments, accounts, notifications, scoring weights, availability gates, or the admin panel. Each records what the owner decided and why. The records state what to build; check the code for what exists.

- [[0001-google-or-apple-maps]](adr/0001-google-or-apple-maps.md): the map uses Google's maps, and OpenStreetMap-based maps are ruled out
- [[0002-expo-app-with-shared-logic]](adr/0002-expo-app-with-shared-logic.md): the apps are a native Expo interface sharing logic with the site, and when the site may move to the same code
- [[0003-app-updates-and-version-compatibility]](adr/0003-app-updates-and-version-compatibility.md): over-the-air updates, store updates, and the minimum version
- [[0004-local-first-data-and-offline]](adr/0004-local-first-data-and-offline.md): on-device data first, background refresh, and offline behavior
- [[0005-comments]](adr/0005-comments.md): public and private comments, photos, and names
- [[0006-accounts-sign-in-and-onboarding]](adr/0006-accounts-sign-in-and-onboarding.md): what needs an account, sign-in methods, onboarding, and permissions
- [[0007-notifications]](adr/0007-notifications.md): every notification, its default, and where it is decided
- [[0008-personal-scoring-weights]](adr/0008-personal-scoring-weights.md): private weights per person, starting from the owner's values
- [[0009-administrator-and-admin-panel]](adr/0009-administrator-and-admin-panel.md): the administrator account and its panel
- [[0010-builds-testing-and-cost]](adr/0010-builds-testing-and-cost.md): build routes, test devices, and hosted cost
- [[0011-store-requirements-and-listing]](adr/0011-store-requirements-and-listing.md): store rules and listing claims
- [[0012-no-automated-high-water-gate]](adr/0012-no-automated-high-water-gate.md) explains the evidence required to suspend verified bank access during high water.
- [[0013-mobile-app-identity]](adr/0013-mobile-app-identity.md) records the store name and both app identifiers.
- [[0014-open-explore-on-the-map]](adr/0014-open-explore-on-the-map.md) specifies which view opens on launch.
- [[0015-mobile-spot-details-and-filters]](adr/0015-mobile-spot-details-and-filters.md) records the approved score breakdown and filters.
- [[0016-mobile-stocking]](adr/0016-mobile-stocking.md) records the approved Stocking list, filters, and grouped map pins.
- [[0017-tablets-and-foldables]](adr/0017-tablets-and-foldables.md) describes how the app adapts to tablet, split-screen, and unfolded phone windows.
- [[0018-website-favorite-sign-in]](adr/0018-website-favorite-sign-in.md) records what happens when a guest tries to save a favorite.

- [[0019-shared-android-emulator]](adr/0019-shared-android-emulator.md) explains how Bank & Bend and STFUAI share the Android emulator and the attached Android devices.
- [[0020-first-launch-choice]](adr/0020-first-launch-choice.md) explains guest access and when the app opens straight to Explore Map.
- [[0021-public-comment-screening]](adr/0021-public-comment-screening.md) records how public comments are checked before publication.
- [[0022-credential-storage]](adr/0022-credential-storage.md) records how to issue and synchronize project credentials.
- [[0023-mobile-position-at-launch]](adr/0023-mobile-position-at-launch.md) covers the launch location check and the blue dot on mobile maps.
- [[0024-unsaved-notification-settings]](adr/0024-unsaved-notification-settings.md) records the prompt before leaving unsaved notification settings.
- [[0025-mobile-map-and-menu]](adr/0025-mobile-map-and-menu.md) covers individual mobile markers and the collapsed menu.
- [[0026-best-effort-parking-and-latest-imagery]](adr/0026-best-effort-parking-and-latest-imagery.md) records best-effort parking pins and inspection on the latest available imagery.
- [[0027-deep-snow-and-access]](adr/0027-deep-snow-and-access.md) explains when estimated snow depth can justify marking a spot unavailable.
- [[0028-timed-and-recurring-spot-deactivations]](adr/0028-timed-and-recurring-spot-deactivations.md) defines timed reactivations, recurring seasonal closures, the rule against daily-hour deactivations, and internal reviewer notes.
- [[0029-manual-website-previews]](adr/0029-manual-website-previews.md) explains why website previews run on request.
- [[0030-independent-catalog-publication]](adr/0030-independent-catalog-publication.md) explains how research reaches the site and mobile apps.
- [[0034-mobile-map-score-spacing]](adr/0034-mobile-map-score-spacing.md) covers Comfy, Balanced, and Dense on the Explore and Stocking maps.
- [[0035-mobile-settings-and-drive-filter]](adr/0035-mobile-settings-and-drive-filter.md) explains where app preferences and the drive filter belong.
- [[0036-mobile-map-and-results]](adr/0036-mobile-map-and-results.md) covers spot selection, map framing, and clearing filters while keeping the search.
- [[0031-private-paid-fisheries]](adr/0031-private-paid-fisheries.md) defines how Explore lists private paid fisheries and which waters get public stocking reviews.
- [[0032-water-advisory-end-dates]](adr/0032-water-advisory-end-dates.md) defines when water hazards warn on spot cards and how the display date expires.
- [[0033-website-display-density]](adr/0033-website-display-density.md) defines the website setting for interface spacing and map points.
- [[0037-interface-spacing-review]](adr/0037-interface-spacing-review.md) defines the rendered checks for alignment, visual balance, and wasted space.
- [[0038-native-display-density]](adr/0038-native-display-density.md) defines the shared density setting for native screens and map scores.

## History

- [[lessons-learned]](lessons-learned.md): mistakes from past updates and how to avoid them
- [[MIGRATION-STATUS]](MIGRATION-STATUS.md): the November 2026 move to Vercel and Supabase
- [research/](research): dated research records
- [log.md](log.md): changes to this wiki
