# BitAnime Pro v151.8 (Build 193)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.8`
- **Version Code:** `193`
- **Build toolchain:** Java 17, Gradle 8.11.1 and Android SDK 35.
- **Authoritative source archive:** the existing root file `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`.

## Build 193 changes in the supplied workflow

- Restores the classic wide / full-bleed Hero Banner sizing.
- Adds `BitAnimeUploadService` as an Android data-sync foreground service, with a persistent upload notification.
- Integrates a persistent upload-task queue in `BitAnimeDriveManager`, stored in app-private `SharedPreferences`.
- Runs upload work on a dedicated background executor and preserves the queue when the Activity shuts down.
- Restores interrupted tasks and exposes queue state, Retry / Resume, and finished-task cleanup through the native JavaScript bridge.
- Performs resumable Google Drive uploads using server-acknowledged HTTP 308 byte ranges and stores the resumable session URL and uploaded-byte offset in each queue task.
- Reports uploaded bytes, total bytes, percentage, smoothed transfer speed and estimated remaining time; the service notification is updated during transfers.
- Adds a minimize control that collapses the upload panel into a floating progress pill.
- Adds windowed poster-grid rendering through `updateVirtualGridWindow()`.
- Raises the Cloud episode-sheet, Cloud delete-dialog and notification-popover stacking levels; runs `closeAllBitAnimeOverlays()` when a dock tab or Search is selected to clear overlays and release page scrolling; Android Back closes an open sheet before normal app navigation.
- Keeps swipe-down-to-dismiss behavior for the Cloud / Download sheets.
- Adds an episode loading / buffering overlay and slow-network message.
- Adds Android 13+ notification permission handling and a native push-notification bridge with an Activity deep link.
- Normalizes `file://` paths in the native local-vault delete handling.

## Build and signing

The workflow extracts the existing source ZIP from the repository root, applies its v151.8 / Build 193 changes, builds Debug and Release APKs, checks the package/version metadata, and verifies the Release APK with `apksigner`. Release signing uses the existing protected GitHub Actions secrets and existing keystore. No new keystore is generated or committed.

## Verification notes and boundaries

The workflow build verifies compilation, APK packaging, package/version metadata, APK signature validity, and the Release certificate reported by `apksigner`. This does not replace physical-device testing of upload completion after leaving the app, process termination, flaky-network resume, scrolling, playback, download, delete and OTA installation.

The exact supplied workflow does not add a complete Read / Unread notification inbox with “Mark all as read” and swipe-to-delete, nor a series-level “X/Y episodes downloaded” counter with live download speed / ETA. It adds the native notification permission and notification bridge, but these are not the same as a full notification drawer or download-progress implementation.

A successful CI build must not be treated as proof of zero lag or of every runtime behavior on the Redmi device. Test the generated APK on-device before relying on background uploads or deleting source videos.
