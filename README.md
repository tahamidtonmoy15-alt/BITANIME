# BitAnime Pro v151.8 (Build 193) — Android Private Cloud Streaming & Offline Vault

## Verified App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.8`
- **Version Code:** `193` (in-place upgrade from v151.7 / Build 192)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Source:** The single pinned repository archive `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`, with the documented v151.8 build-time patch.

## What's New in v151.8
- **Classic Hero Banner Restored:** Reverted the v151.7 fixed 576×400 Hero sizing and narrow-art filtering. The previous 16:9 stage and official wide promotional artwork selection are restored.
- **Cloud Posters & Navigation Performance:**
  - Cloud episodes are grouped and catalog-matched once, then cached until the episode list changes.
  - Cloud poster cards render in small IntersectionObserver batches instead of inserting every anime poster at once.
  - Search reuses precomputed group text; the filter dock stays compact while Cloud Search still finds every anime.
  - Poster taps explicitly open the cached Anime Cloud Episodes sheet and are isolated from parent click handlers.
- **Smoother Scrolling:** Removed the full-grid poster-healer scan from mobile scroll events. The grid sentinel uses scroll events only as a fallback on WebViews without IntersectionObserver.
- **Smoother Cloud Upload Feedback:** Native 8 MiB resumable uploads remain unchanged; progress callbacks are coalesced to avoid flooding the WebView main thread.
- **Preserved:** Google Drive private scope, stream/download behavior, original media bytes, hero content, Cloud data, and OTA identity.

## Build & OTA
- `applicationId` remains `com.bitanime.pro`.
- Version code increments to `193` for in-place updates over Build 192.
- Release signing continues to use the existing protected GitHub Actions secrets; no keystore is stored in source.
