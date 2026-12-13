# BitAnime Pro v152.16 (Build 210)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** com.bitanime.pro
- **Version Name:** 152.16
- **Version Code:** 210
- **Cloud baseline:** verified v152.1 workflow behavior.
- **Android source archive:** BitAnime_Pro_v152_0_GitHub_APK_Complete.zip (kept unchanged; the video-only Cloud filter is applied during CI).

## v152.16 — Restore v152.1 Cloud behavior and show videos only

- Restores the v152.1 Google Drive authorization and token restoration path instead of the later workflow's competing reconnect/token-validation rewrite.
- Retains encrypted saved access-token persistence through the Android Keystore-backed CloudUploadStateStore in the authoritative ZIP.
- Filters Cloud episode results to video MIME types or supported video filename extensions only.
- Keeps the root source ZIP, package ID, and existing release-signing configuration unchanged.
- Uses versionCode 210 for in-place update over v152.15 when signed with the same release key.

## GitHub Actions build

The workflow is based on the successful v152.1 workflow, adds the strict video-only filter, checks inline JavaScript syntax, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and publishes APK and OTA metadata.
