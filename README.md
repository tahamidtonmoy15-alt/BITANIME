# BitAnime Pro v152.10 (Build 204)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.10`
- **Version Code:** `204`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (retained unchanged; release fixes are applied in the workflow build workspace).

## v152.10 reconnect fix

- **Cloud reconnect after restart:** if the saved Google account still has either `drive.file` or `drive.readonly`, reuse that grant, refresh connection status, refresh quota, and resume Cloud sync rather than repeatedly launching Google Sign-In to demand both scopes.
- **Optional read-only scope:** `drive.readonly` remains available for discovering older Drive videos, but is no longer required for an existing `drive.file` connection to remain active.
- **Safe fallback:** keep combined-scope token retrieval when authorized and fall back to the existing `drive.file` token when read-only access is unavailable.

See [docs/V152_10_CHANGELOG.md](docs/V152_10_CHANGELOG.md) for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.

## Protected configuration

This update does not change GitHub Secrets, the release keystore, Google Cloud OAuth configuration, or the source ZIP in the repository root.
