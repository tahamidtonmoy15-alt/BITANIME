# BitAnime Pro v151.5 (Build 190) — Android Private Cloud Streaming & Offline Vault

## Verified App Metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.5`
- **Version Code:** `190` (in-place upgrade safe over v150.6/180, v150.7/181, and v150.8/182)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Stack:** Java 17, Gradle 8.11.1, AndroidX WebKit, LibVLC `3.6.0`, Media3 ExoPlayer `1.4.1`, Google Play Services Auth `21.6.0`
- **Derived From:** Authoritative `BitAnime_Pro_v150_6_Source.zip` (97 files)

## What's New in v151.5
- **Dedicated Cloud Tab (`Home | Weekly | Cloud | Downloads | My List | Search`):** All Google Drive cloud features live cleanly inside `Cloud`; `Downloads` is strictly offline storage.
- **Native Private Google Drive Manager (`BitAnimeDriveManager.java`):**
  - Restricted `drive.file` scope (private files only; never public).
  - Bulk select up to 100 local videos; auto-parses `S01E01`, `Season 1 Episode 02`, `EP 03` into `BITANIME CLOUD / Anime Title / Season NN`.
  - 8 MiB resumable chunked uploads preserving original bytes/quality, with duplicate detection & cancel support.
  - Direct **PLAY** launches Media3 ExoPlayer with OAuth `Authorization: Bearer` header (fixed bug where PLAY opened Anime Detail).
  - Separate optional offline copy download (deleting offline copy never touches Cloud original).
- **Zero-Lag UI & Hero Overhaul:** Instagram-style launch animation, exact 16:9 zero-lag Random Hero (10→10 endless), disabled heavy background GPU loops/blurs on mobile.
- **Library & UX Fixes:** Search never auto-adds to Watching, all poster `✕` buttons aligned top-right, expanded Hindi Dub list & automatic New Season attachment.
- **Single-Source CI & OTA:** `.github/workflows/build-apk.yml` pins `BitAnime_Pro_v151_0_GitHub_APK_Complete.zip` and generates real signed `latest.json` + `SHA256SUMS.txt` on Release builds.
