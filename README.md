# BitAnime Pro v152.1 (Build 195)

Android private-cloud streaming and offline video library.

## App metadata
- Application ID: `com.bitanime.pro`
- Version Name: `152.1`
- Version Code: `195`
- Android source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`

## v152.1 fixes

- **Cloud and bridge stability:** corrects the extra closing braces in the Cloud enhancement script and removes duplicate upload-queue JavaScript bridge methods in `MainActivity.java`.
- **Hero banner:** restores a full-width 16:9 Hero stage, keeps the artwork full-bleed instead of switching to the narrow portrait-card layout, and synchronizes the active Hero index for Random slides.
- **Downloads:** scopes the detail-page progress label to the selected anime, season and episode; hides duplicate/empty download UI while downloads are active; removes the duplicate active-download banner.
- **Delete dialogs:** places local and Cloud confirmation dialogs above sheets, uses a solid `#12151E` panel, and normalizes button and icon touch targets.
- **Android 15 Search:** adjusts the WebView/window-inset handling and Search overlay sizing to prevent the keyboard-area black bar.
- **Episode switching:** reuses the existing ExoPlayer when eligible, retains video-surface content during player reset, and avoids redundant player view-mode changes to reduce transition flashes.
- **Bottom navigation:** uses a content-fit dock so the active item, including Downloads, does not overflow.
- **Daily Releases:** reorganizes the notification header into two clean rows.
- **Player controls:** prevents action buttons from being clipped and maintains clearance when the mini-player is visible.
- **Build gate:** runs `node --check` against the inline scripts in the app HTML before Android compilation.

## Build and signing

The GitHub Actions workflow extracts the Android project from the v152.0 source ZIP and applies the v152.1 changes in the build workspace. The checked-in source ZIP is not rewritten by the workflow. The existing GitHub Actions signing secrets and release keystore are used as configured; this update does not create or replace signing material.

CI validates source preparation, JavaScript syntax, Android package/version metadata, APK signatures and SHA-256 checksums. Device-level behavior still needs verification on the target Android phone.
