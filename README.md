# BitAnime Pro v151.10 (Build 195) — Android Private Cloud Streaming & Offline Vault

## App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.10`
- **Version Code:** `195` (in-place update from v151.9 / Build 194)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Source:** The single pinned repository archive `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`, followed by the documented v151.8, v151.9 and v151.10 build-time patches.

## What's New in v151.10
- **Cloud Sheet Input & Layering:** The Cloud episode sheet is a true top-level overlay with a capture-phase touch/click guard. The bottom navigation is hidden and cannot change tabs while the sheet is open.
- **Dedicated Cloud Scrolling:** Cloud episodes use an explicit inner scroll viewport with flex-basis zero, fixed available height, touch momentum and contained overscroll. The background page is locked without applying `position: fixed` to the body.
- **Android Back:** Back closes the Cloud sheet before any Home/navigation fallback and restores the previous scroll position and dock.
- **Search & Keyboard:** The search results/recent-search area is a bounded touch-scroll viewport that can resize with the Android keyboard.
- **WebView Memory & Scroll:** Disabled offscreen pre-raster on the full-page WebView; the Activity already has hardware acceleration enabled, so no extra full-page raster buffer is required on memory-limited phones.
- **Preserved:** Google Drive private scope, 8 MiB resumable upload transport, original video bytes, Cloud library data, player, Downloads, release signing identity and OTA identity.

## Build & OTA
- `applicationId` remains `com.bitanime.pro`.
- Version code increments to `195` for in-place updates over Build 194.
- Release signing continues to use the existing protected GitHub Actions secrets; no keystore is stored in source.
