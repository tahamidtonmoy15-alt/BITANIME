# BitAnime Pro v152.0 (Build 194)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.0`
- **Version Code:** `194`
- **Source of truth:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`
- **Build toolchain:** Java 17, Gradle 8.11.1 and Android SDK 35.

## Build source

The GitHub Actions workflow extracts and builds the Android project from the v152.0 ZIP in the repository root. It does not merge the old checked-in `android/` folder into the APK. The archive is checked for integrity, package identity, version metadata and private signing material before compilation.

## Signing and OTA

The Release APK is signed with the repository's existing protected GitHub Actions signing secrets and existing release keystore. The workflow does not create, replace or commit a keystore. After a successful signed build, the workflow verifies the APK package/version metadata and signature, uploads downloadable APK artifacts, and publishes the signed APK with OTA metadata to the `v152.0` GitHub Release.

A successful CI build validates compilation, APK packaging, signing and declared package/version metadata. Device-level playback, scrolling, cloud upload, download, deletion and OTA-install behavior still require testing on the target Android device.
