# BitAnime Pro v152.13 (Build 207)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.13
- **Version Code:** 207
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.13 — Reconnect through the active Google Identity flow

- Fixes the authorization path used by the Cloud Connect button in MainActivity.
- Remembers that Drive authorization succeeded and migrates earlier installs that still have a readable encrypted saved token.
- When the app resumes after being in the background or being closed, re-runs the existing Drive authorization request to obtain a fresh access token and sync the Cloud library.
- Emits an explicit connected event after automatic re-authorization.
- Keeps the same package ID, release signing configuration, and source ZIP.

See docs/V152_13_CHANGELOG.md for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
