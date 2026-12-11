# BitAnime Pro v151.9 (Build 194) — Android Private Cloud Streaming & Offline Vault

## Verified App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.9`
- **Version Code:** `194` (in-place upgrade from v151.8 / Build 193)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Source:** The single pinned repository archive `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`, followed by the documented v151.8 and v151.9 build-time patches.

## What's New in v151.9
- **Cloud Episode Sheet & Touch Scrolling:**
  - The Cloud episode sheet is portalled to the document body and placed above the bottom dock, avoiding transformed-parent stacking issues.
  - The sheet has a fixed viewport height; its episode body has an explicit flex/min-height scroll region, native touch momentum scrolling and contained overscroll.
  - Opening the sheet locks the page behind it. The Cloud tab is synchronized, and the close button plus Android Back both close the sheet and restore page scrolling.
- **Large Cloud Episode Lists:** Episode rows are inserted in batches of 24 as the sheet scrolls, rather than building every row at once.
- **Download Progress Without Grid Rebuilds:** Native download progress updates the matching visible episode row directly. It no longer forces the entire Cloud poster grid to re-render on every progress callback.
- **Android WebView Rendering:** Live backdrop blur is disabled on selected mobile glass surfaces while their dark gradients and borders remain, reducing repeated GPU work during scrolling.
- **Preserved:** Google Drive private scope, 8 MiB resumable upload transport, original video bytes, Cloud library data, player, Downloads and OTA identity.

## Build & OTA
- `applicationId` remains `com.bitanime.pro`.
- Version code increments to `194` for in-place updates over Build 193.
- Release signing continues to use the existing protected GitHub Actions secrets; no keystore is stored in source.
