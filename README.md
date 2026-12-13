# BitAnime Pro v152.15 (Build 209)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.15
- **Version Code:** 209
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.15 — Restore Drive Connected state after app restart

- Fixes the missing authorization-state transition: a freshly issued Google OAuth token now sets `accessTokenValidated=true` and publishes the connected status.
- Reuses the saved Google account after app process death and obtains a fresh token silently from the existing Google authorization grant.
- Keeps Cloud status synchronized after a successful Drive API library read.
- Retains the single-authorization flow and WebView-ready sync from v152.14.
- Keeps the same package ID, original source ZIP, and release-signing configuration.

See docs/V152_15_CHANGELOG.md for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
