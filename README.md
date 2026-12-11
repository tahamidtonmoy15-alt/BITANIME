# BitAnime Pro v151.11 (Build 196) — Android Private Cloud Streaming & Offline Vault

## App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.11`
- **Version Code:** `196` (in-place update from v151.10 / Build 195)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Source:** The single pinned repository archive `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`, followed by the documented v151.8–v151.11 build-time patches.

## What's New in v151.11
- **Cloud Video Playback Fix:** The native video host was already parented inside the vertical layout at its XML default height of `0dp`. The layout callback previously resized it only when reparenting, leaving it at zero height on normal first playback. The callback now always applies the correct visible 16:9 portrait height (or fullscreen height) and keeps the player host at the top of the stack.
- **Player Visibility:** The native host is explicitly visible while the native player is active and gone only when playback closes.
- **Cloud Playback Validation:** The native Drive playback bridge now checks that the OAuth access token and selected Drive file ID are present before starting the stream, and returns a clearer error when either is missing.
- **Preserved:** Existing OAuth scope, Authorization header for ExoPlayer, Google Drive private videos, upload data, player controls, downloads, and OTA identity.

## Build & OTA
- `applicationId` remains `com.bitanime.pro`.
- Version code increments to `196` for in-place updates over Build 195.
- Release signing continues to use the existing protected GitHub Actions secrets; no keystore is stored in source.
