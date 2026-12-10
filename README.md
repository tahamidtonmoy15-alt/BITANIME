# BitAnime Pro v151.3 (Build 188) — Private Google Drive Episode Integration

## Verified App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.3`
- **Version Code:** `188` (signed in-place update over v151.2 / Build 187)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Source:** Derived only from the supplied `BitAnime_Pro_v151_2_GitHub_APK_Complete.zip` (101 entries).

## What's New in v151.3
- **Home / Search / Anime Detail Cloud Playback:** Episode selection now searches the already-synced private Drive library by normalized anime title + 1-based season number + episode number and launches the same native OAuth Media3/LibVLC path used by the Cloud tab.
- **Cloud-aware Season UI:** `Uploaded` and `No Video` counts, episode filters, upcoming-state checks, and episode badges now include matching Cloud episodes as well as local/offline videos.
- **Cloud originals remain untouched:** Playback is read-only. This integration does not move, rename, re-upload, delete, or modify any Google Drive file or folder. Offline downloads remain separate.
- **Same app identity and signing:** Package remains `com.bitanime.pro`; only versionName/versionCode advance to `151.3` / `188`, preserving update compatibility with the original release signing certificate.
- **Retains v151.2 stream improvements:** Private OAuth Drive streaming, Media3/LibVLC headers, Range/seek support, and the existing Cloud upload/sync behavior remain in place.

## CI and Signing
- `.github/workflows/build-apk.yml` is pinned to this v151.3 source ZIP and verifies Build 188.
- Release signing uses the existing protected GitHub Secrets and the original keystore only. The workflow trims CR/LF, validates the private-key password, and tests the existing store password as fallback.
- Do not create a new keystore or change protected GitHub Secrets.

