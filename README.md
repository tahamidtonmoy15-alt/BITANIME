# BitAnime Pro v152.13 (Build 207)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.13
- **Version Code:** 207
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.13 — Google Drive reconnect after app restart

- Calls the existing BitAnimeDriveManager resume-recovery method from the authoritative ZIP MainActivity.onResume() lifecycle hook.
- On process restart, discards any stale restored token cache and attempts silent Google account recovery.
- If the saved account is available, obtains a fresh OAuth token and refreshes Drive storage quota and the Cloud episode library.
- Keeps the same package ID, release-signing configuration, and source ZIP.

See docs/V152_13_CHANGELOG.md for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
