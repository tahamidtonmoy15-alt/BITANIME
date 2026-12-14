# BitAnime Pro v152.17 (Build 211)

## Scope
Only Cloud behavior and scrolling/performance were changed. The authoritative source ZIP remains unchanged. The v152.1 Cloud authorization/state-restoration workflow is retained.

## Cloud
- Only Drive items with a `video/*` MIME type or a supported video extension are added to Cloud episode results.
- Cloud anime poster cards render in batches of 32 using IntersectionObserver.
- Cloud episode sheets render 24 rows initially and append more rows as the user scrolls.
- Download-progress callbacks no longer rebuild the full Cloud page on every progress tick.
- Upload queue snapshots are coalesced to a 250 ms update cadence, with immediate final/idle refresh.

## App scrolling
- Mobile poster scroll-healer full-grid scans are disabled; desktop poster-healer behavior is retained.
- Catalogue scroll fallback listener is installed only when IntersectionObserver is unavailable, avoiding a duplicate scroll-triggered layout check on modern WebViews.
- Existing UI styles, theme, navigation, player, catalog data, and unrelated features remain unchanged by this patch.

## Build metadata
- Application ID: `com.bitanime.pro`
- Version Name: `152.17`
- Version Code: `211`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)
- Existing GitHub secrets and signing key: unchanged.

## Verification scope
CI verifies patch anchors, generated JavaScript syntax, Android compile/package, release signing, and checksums. Actual scrolling and Cloud reconnect must still be tested on the Redmi 13C.
