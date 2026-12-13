# BitAnime Pro v152.11 (Build 205)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.11`
- **Version Code:** `205`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (retained unchanged; release fixes are applied in the workflow build workspace).

## v152.11 Google Drive reconnect fix

- Restores the original working Google Sign-In authorization request to **`drive.file` only**.
- Removes the additional `drive.readonly` permission from the normal sign-in/consent screen, so reconnect does not depend on approval of a second scope.
- Restores the Cloud connected status and reconnect fast-path to require the app-capable `drive.file` permission.
- Keeps optional combined-scope token use only for accounts that already have `drive.readonly` granted; otherwise token retrieval falls back to `drive.file`.

See [docs/V152_11_CHANGELOG.md](docs/V152_11_CHANGELOG.md) for release notes.

## GitHub Actions build

The workflow extracts the existing source ZIP into the runner workspace, applies release fixes there, verifies the single-scope OAuth source conditions, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts.

## Protected configuration

This update does not change GitHub Secrets, the release keystore, Google Cloud OAuth client settings, or the source ZIP in the repository root.
