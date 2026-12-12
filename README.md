# BitAnime Pro v151.8 (Build 193)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.8`
- **Version Code:** `193`
- **minSdk / compileSdk / targetSdk:** `23 / 35 / 35`
- **Build stack:** Java 17, Gradle 8.11.1, AndroidX, LibVLC, Media3 and Google Play Services Auth.
- **Authoritative source archive:** `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip` in the repository root.

## Build 193 changes in the supplied workflow

- Restores the classic wide / full-bleed Hero Banner sizing by removing the constrained 576×400 hero stage rule and using wide artwork when the source dimensions qualify.
- Adds a `BitAnimeUploadService` Android foreground-service notification wrapper and the Android `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, and `POST_NOTIFICATIONS` permissions.
- Adds Android 13+ notification permission prompting and a native notification bridge with an Activity deep link.
- Adds `closeAllBitAnimeOverlays()` to clear selected sheets/popovers and reset body overflow/touch-action state when switching tabs.
- Prioritizes Cloud / Downloads / Pro sheets and notification/settings popovers in the JavaScript hardware-Back handler.
- Adds swipe-down dismissal gestures for the Cloud anime and Download episode sheets.
- Adds a minimize control intended to collapse the upload panel into a floating upload pill.
- Adds an episode loading overlay with a time-based loading indicator and a buffered-duration indicator while the in-app video is buffering.
- Preserves the source archive's existing native Drive integration and player, and applies the v151.8 audio-boost compatibility replacement.
- Sets the Android package version to `151.8` / `193`.

## Build and signing

The workflow extracts the existing matching source ZIP from the repository root, applies its build-time changes, builds Debug and Release APKs, checks package/version metadata, and verifies the resulting Release APK signature using `apksigner`. Release signing uses the existing protected GitHub Actions secrets and existing keystore; no keystore is kept in the source archive.

## Verification boundaries

A successful CI build proves that the APK compiled, was packaged, and passed the checks present in the workflow. It does not prove every user-interface behavior on a physical phone.

The exact attached workflow does **not** implement all features sometimes grouped under a “persistent upload queue / full premium downloads” requirement:

- The foreground service is a notification/service wrapper and calls `BitAnimeDriveManager.resumePersistedQueueFromService()`; the workflow does not itself implement a complete persistent task queue, queue worker, or retry/resume bridge.
- The workflow does not add a `SharedPreferences` task queue, per-task speed/ETA calculations, or verified process-death recovery for active uploads.
- It does not add an `updateVirtualGridWindow()` windowed list-virtualization implementation.
- It does not add the series-level `X/Y episodes downloaded` counter with live download speed and ETA.
- It adds a native notification bridge, but not a complete Read/Unread notification drawer, “Mark all as read”, or swipe-to-delete inbox.
- The episode loading indicator estimates progress from media loading/buffer events; it is not a verified network-byte download percentage.
- The workflow does not add a named `VerifyBitAnimeKey` step or a hard-coded assertion against a particular SHA-1. The final APK certificate must be checked from the build log.

Treat these as unverified / incomplete until implementation and device-level testing demonstrate them. No claim of zero lag, guaranteed background transfer after process termination, or complete feature entitlement validation is made by CI alone.
