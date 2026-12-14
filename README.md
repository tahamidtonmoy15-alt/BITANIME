# BitAnime Pro v153.1 (Build 215)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v153.1 Cloud reconnect fix

- Restores the previously working validated-token session flow: a saved email alone is not treated as an authenticated Cloud connection.
- Revalidates the Google Drive access token after app resume and silently restores/syncs the Cloud library.
- Replays Drive status and library sync after the WebView reaches 100% load, preventing startup callbacks from being lost before the Cloud UI is ready.
- Guards overlapping silent reconnect, interactive sign-in, and recoverable OAuth flows.
- No unrelated UI/player/download features changed. The original source ZIP, Google Cloud OAuth configuration, GitHub Secrets, and OTA updater/manifest are unchanged.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `153.1`
- **Version Code:** `215`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## v152.18 updates

- Restores the classic full-bleed Hero banner presentation from the earlier working UI.
- Moves the Cloud anime episode sheet and Cloud permanent-delete confirmation directly under the document body and above the app header/dock, so tapping a Cloud poster reliably shows its season/episode actions.
- Retains the Cloud poster actions: in-app PLAY, Offline Copy, Permanent Delete from Drive, and Open Page in the anime catalogue.
- Keeps the v152.17 video-only Drive listing and incremental rendering: 32 Cloud poster cards per batch and 24 episode rows per batch.
- Keeps progress-update coalescing and mobile scroll-work reductions to avoid unnecessary WebView redraws.
- Does not change Google OAuth/token handling, player engine, app navigation, package identity, or release signing key.

## Build and verification

The workflow extracts only the unchanged source ZIP, applies the CI patches, checks every inline JavaScript block, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads the APK/OTA artifacts.

CI compilation and syntax checks do not prove zero lag on every phone. Final scrolling and Cloud poster interaction still need a real-device check on the Redmi 13C.
