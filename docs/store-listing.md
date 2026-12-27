---
title: Store listing copy and privacy disclosures
type: reference
created: 2026-12-25
updated: 2026-12-27
sources:
  - code: mobile/app.config.js
  - code: mobile/src/ExploreMap.tsx
  - code: mobile/src/FirstLaunch.tsx
  - code: mobile/src/ExploreHeader.tsx
  - code: app/privacy/page.tsx
verified_at: d0cac69
---

# Bank & Bend store listing

In store text and graphics, say "fishing", never "shore fishing". The owner set this rule on 2026-12-26.

**Google Play feature graphic text**
Bank & Bend: Oregon and Washington fishing spot finder

**Apple App Store name** (11 / 30 characters)
Bank & Bend

**Google Play name** (30 / 30 characters)
Bank & Bend: PNW Fishing Spots

**Apple App Store subtitle** (27 / 30 characters)
Oregon & Washington Fishing

**Google Play short description** (43 / 80 characters)
Fishing spot finder for Oregon & Washington

**Apple App Store promotional text** (148 / 170 characters)
Oregon & Washington fishing spots, stocking reports, scores, and access details. Free to use, with no account required, no ads, and no subscription.

**Full description** (Apple App Store and Google Play)
Bank & Bend maps researched fishing spots across Oregon and Washington, built for the most beautiful place on earth: the Pacific Northwest.

Browse lakes, rivers, ponds, and reservoirs with fishing from docks, piers, platforms, river bars, beaches, parks, launches, and banks for trout, salmon, steelhead, smallmouth bass, crappie, and perch. Listings include researched access notes, parking and fishing pins with directions where verified, drive and walk estimates when available, seasonal harvest rules, closures, water-quality advisories, and cited sources.

Track confirmed stocking deliveries and upcoming plants, compare spots across current-season prospects, privacy, casting room, water conditions, and access, and browse offline. Free to use, with no account required, no ads, and no subscription.

Current coverage area in Oregon and Washington (expanding often):

Oregon: Portland, Beaverton, Hillsboro, Tigard, Tualatin, Lake Oswego, Oregon City, Gresham, Troutdale, Sandy, Estacada, Canby, Wilsonville, Newberg, McMinnville, Vernonia, St. Helens, Scappoose, Clatskanie, Astoria, Warrenton, Seaside, Tillamook, Pacific City, Lincoln City, Salem, Keizer, Woodburn, Silverton, Dallas, Independence, Albany, Corvallis, Lebanon, Sweet Home, Detroit, Harrisburg, Junction City, Eugene, Springfield, Cascade Locks, Hood River, and The Dalles.

Washington: Vancouver, Camas, Washougal, Battle Ground, Ridgefield, La Center, Woodland, Kalama, Longview, Kelso, Castle Rock, Cathlamet, Toledo, Centralia, Chehalis, Mossyrock, Morton, Elma, Tenino, Tumwater, Olympia, Lacey, Yelm, Eatonville, Lakewood, North Bonneville, Stevenson, Bingen, and White Salmon.

## Apple App Store App Privacy

Before submitting the iPhone build, check the [Google Maps privacy manifest](https://developers.google.com/maps/documentation/ios-sdk/apple-privacy-policy) in the built app and include the SDK's data uses in the App Store answers.

- **Privacy policy URL:** `https://bankandbend.com/privacy`
- **Account deletion URL:** `https://bankandbend.com/account/delete`
- **Tracking across apps and websites owned by other companies:** No.
- **Third-party advertising or data sale:** None.
- **Contact Info (Email Address, Name):** Optional; email address and profile name are collected for App Functionality when a user signs in with Google, Apple, or an email address and password through Supabase Auth and linked to the user's identity. A typed name is also collected without an account when a guest posts a public text comment.
- **Identifiers (User ID, Device ID / Push Token):** Optional; the account ID is collected for App Functionality when signed in and linked to the user's identity. Expo push tokens are collected when notifications are enabled to deliver selected favorite notifications and silent catalog refresh wakes.
- **User Content (Photos or Videos, Other User Content):** Optional; public and private spot comments, uploaded comment photos (with camera and GPS metadata stripped before storage), favorites, visit logs, notification settings, custom weights, and saved map preferences are collected for App Functionality. Signed-in content is linked to the user's identity, and guest text comments use a typed name. Public comments and public photos are screened through OpenRouter before publication.
- **Location (Precise Location):** Optional; used for App Functionality when the user grants foreground location permission. The device sends coordinates and selected fishing destinations directly to the FOSSGIS routing service to estimate drive times. No GPS coordinates are stored in the Bank & Bend database. On the phone, the last position while the app is open stays in local device storage for nearby notifications.

## Google Play Data Safety

- **Data encrypted in transit:** Yes (HTTPS and TLS across all endpoints).
- **Account and data deletion:** Available in the app under **Account** (called **Account & settings** in earlier builds), on the web at `https://bankandbend.com/account/delete`, and by email at `support@bankandbend.com`.
- **Personal info (Name, Email address, User IDs):** Optional, collected for App functionality and Account management when signing in; a typed name is also collected for App functionality when a guest posts a public text comment.
- **Photos and videos (Photos):** Optional, collected for App functionality when a signed-in user attaches a photo to a public or private comment. Camera and GPS metadata are stripped before storage, and public photos are screened through OpenRouter before publication.
- **App activity (Other user-generated content: comments, favorites, visit logs, custom weights, and saved map preferences):** Optional, collected for App functionality.
- **Location (Precise location):** Optional, shared ephemerally from the device with the FOSSGIS routing service for App functionality to estimate drive times when foreground location permission is granted. No GPS coordinates are stored in the Bank & Bend database. On the phone, the last position while the app is open stays in local device storage for nearby notifications.
- **App info and performance (Crash logs, Diagnostics) and App activity (App interactions):** Required, collected and shared for Analytics. The [Google Maps SDK for Android](https://developers.google.com/maps/documentation/android-sdk/play-data-disclosure) reports crashes, request metadata, IP addresses, and map interactions such as panning and zooming. The app uses the map camera and has no switch to disable these reports.
- **Device or other IDs:** Required, collected for App functionality and Analytics, shared for Analytics. The Maps SDK automatically sends Google a pseudonymous identifier to measure usage. Only the notification token is optional. It supports alerts and silent catalog refreshes.

## Google Play reviewer access

Use the dedicated, confirmed account in `PLAY_REVIEWER_EMAIL` and `PLAY_REVIEWER_PASSWORD` in the primary checkout’s ignored `.env` file. [Agent Kit Sync](adr/0022-credential-storage.md) keeps an encrypted copy in the default vault. Test email and password sign-in before submitting. Enter the credentials only in the corresponding fields under **App content → Sign in details**. Reviewers can choose **Log in** on first launch. After continuing as a guest, open the Explore menu and tap **Sign in**. In the first Google Play build (version code 1), **Sign in** is at the top of Explore.
