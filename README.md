# BitAnime Pro v152.12 (Build 206)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.12`
- **Version Code:** `206`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; release fixes are applied in the workflow build workspace).

## v152.12 — Google Drive reconnect after app restart

- Clears any access token restored from the previous process before reconnecting, rather than treating a persisted token as newly issued.
- Refreshes authorization from the saved Android Google account on app resume, then refreshes the Cloud quota and episode library.
- Reports Cloud as connected only after a fresh OAuth token has been obtained.
- Manual Connect Drive also bypasses the stale token cache and uses the existing safe sign-in fallback when necessary.
- Keeps the saved Google account preference key compatible with v152.10 and leaves the source ZIP unchanged.

See [docs/V152_12_CHANGELOG.md](docs/V152_12_CHANGELOG.md) for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.
