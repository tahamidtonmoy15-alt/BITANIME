# BitAnime Pro v153.2 (Build 216)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v153.2 Cloud reconnect baseline restore

- Restores the original Google Drive authentication methods directly from the unchanged authoritative source ZIP, matching the native auth implementation used by v152.19 Build 213.
- Removes the later custom saved-email / token-validation session rewrite, dual-scope OAuth changes, background account-helper override, and custom MainActivity resume/WebView reconnect hooks.
- Keeps the v153 Home, Hero, poster, Cloud library, player, upload, downloader, and performance features.
- Google Cloud OAuth configuration, GitHub Secrets, package ID, existing release signing identity, source ZIP, and OTA updater/manifest are unchanged.
- CI checks that the original Sign-In and token methods are present. Actual app-reopen behavior still needs the Redmi 13C test.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `153.2`
- **Version Code:** `216`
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
