# BitAnime Pro v152.17 (Build 211)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.17
- **Version Code:** 211
- **Cloud baseline:** v152.1 authorization and app behavior retained.
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (unchanged; fixes are applied only in the CI build workspace).

## v152.17 — Cloud-only fixes and scroll performance

- Keeps the v152.1 Cloud authorization/state restoration flow; avoids the later reconnect/token rewrite.
- Cloud episodes are restricted to video MIME types or supported video filename extensions.
- Cloud anime poster cards are rendered in 32-item batches.
- Cloud episode rows are rendered in 24-item batches as the sheet scrolls.
- Mobile catalogue scrolling no longer runs the redundant full poster-grid scan; the existing desktop fallback remains.
- Cloud download progress avoids rebuilding the entire Cloud page for every progress tick.
- Upload progress snapshots are coalesced to reduce repeated queue DOM rendering and localStorage writes.
- No unrelated page, player, theme, navigation, or catalog features are intentionally changed.

## Build and verification

GitHub Actions checks the source archive extraction, Cloud video filter, inserted performance markers, inline JavaScript syntax, Android compilation, APK package/version/signing metadata, and checksums. The app keeps package ID `com.bitanime.pro` and the existing release signing configuration. Actual Redmi 13C runtime smoothness and Cloud reconnection still require on-device testing.
