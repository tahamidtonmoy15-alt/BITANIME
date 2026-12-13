# BitAnime Pro v152.14 (Build 208)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.14
- **Version Code:** 208
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.14 — Reliable Google Drive reconnect after app restart

- Prevents overlapping Google authorization screens when Google requires permission renewal.
- Keeps the recoverable permission screen as the single active authorization flow; a saved email alone is no longer mistaken for a successful sign-in.
- Clears stale OAuth access-token cache before requesting a fresh token.
- Re-publishes Drive connection status and synchronizes the Cloud library after the WebView page is ready, so startup events are not lost.
- Keeps the existing package ID, original source ZIP, and release-signing configuration.

See docs/V152_14_CHANGELOG.md for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
