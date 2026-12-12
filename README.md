# BitAnime Pro v152.1 (Build 195)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.1`
- **Version Code:** `195`
- **Android source of truth:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`
- **Build output:** v152.1 (Build 195), produced only from the v152.0 ZIP after the verified CI patch set.
- **Build toolchain:** Java 17, Gradle 8.11.1 and Android SDK 35.

## v152.1 fixes

- Correct the Cloud/Drive inline JavaScript syntax and verify every inline JavaScript block with `node --check`.
- Remove duplicate upload-queue Java bridge methods while retaining one implementation of each.
- Synchronize the active Hero slide index, apply one fixed 16:9 Hero stage, and support active-slide poster rendering and Random actions.
- Unify mobile Search overlay sizing and stacking to remove the bottom black void.
- Ensure hidden Popover backdrops do not intercept touch input.

## Build source and signing

GitHub Actions extracts the Android project from the v152.0 ZIP in the repository root. It does not merge the checked-in `android/` directory into the APK. The workflow applies the v152.1 repairs and version bump to that extracted source only.

The Release APK is signed with the repository's existing protected GitHub Actions signing secrets and existing release keystore. The workflow does not create, replace or commit a keystore. It verifies the APK package/version metadata and signature before publishing the signed APK and OTA metadata to the `v152.1` GitHub Release.

A successful CI build validates compilation, APK packaging, signing, inline JavaScript syntax and declared package/version metadata. Device-level playback, scrolling, cloud upload, download, deletion, touch behavior and OTA installation still require testing on the target Android device.
