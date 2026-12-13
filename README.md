# BitAnime Pro v152.10 (Build 204)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.10`
- **Version Code:** `204`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.10

Persistent Google Drive account recovery and automatic reconnect after closing and reopening the app, with a safe two-stage Connect Drive flow. This release also retains the v152.9 anime-video-only Cloud filter and Permanent Delete fixes.

See [docs/V152_10_CHANGELOG.md](docs/V152_10_CHANGELOG.md) for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
