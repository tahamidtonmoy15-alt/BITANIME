# BitAnime Pro v151.8 — Build 193

## Version

- `versionName`: `151.8`
- `versionCode`: `193`
- `applicationId`: `com.bitanime.pro`
- Source archive: the existing root file `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`.

## Build 193 updates

- Restores the classic wide / full-bleed Hero Banner sizing.
- Adds the `BitAnimeUploadService` Android foreground data-sync service and persistent upload notification.
- Adds a `SharedPreferences`-backed queue in `BitAnimeDriveManager`, with task metadata, progress, errors, retry count and resumable-session URL.
- Moves upload processing to a dedicated background executor and makes Activity shutdown non-cancelling so the service-owned upload worker can continue.
- Restores interrupted upload tasks and exposes queue state, Retry / Resume and finished-task cleanup through the native bridge.
- Uses Google Drive's HTTP 308 acknowledged `Range` to resume from the server-confirmed byte offset.
- Tracks uploaded / total bytes, percentage, smoothed speed and estimated time remaining, and updates the foreground notification.
- Adds an upload-panel minimize control and floating progress pill.
- Adds `updateVirtualGridWindow()` for windowed poster-card rendering.
- Raises the Cloud episode-sheet, Cloud delete-dialog and notification-popover stacking levels; calls `closeAllBitAnimeOverlays()` on dock-tab / Search navigation to clear overlays and release body scrolling; prioritizes Android Back to close a sheet before normal navigation.
- Retains swipe-down-to-dismiss behavior for the Cloud / Download sheets.
- Adds an episode-loading / buffering overlay with a slow-network message.
- Adds Android 13+ notification permission handling and a native push-notification bridge.
- Adds `file://` path normalization for local-vault deletion.

## Build and signing

- Keeps the Android package identity at `com.bitanime.pro`.
- Builds Debug and Release APKs using Java 17 / Gradle 8.11.1 / Android SDK 35.
- Verifies APK package/version metadata and Release APK signature with `apksigner`.
- Uses the existing protected GitHub Actions signing secrets and existing keystore; no new keystore is created or committed.

## Device-test requirements

CI PASS confirms only the checks executed by this workflow. Validate background upload after closing the Activity, reconnect / resume after network interruption, restored upload state after reopening the app, scrolling, playback, permanent Cloud delete, local download delete and OTA update on the target Android phone.

The supplied workflow adds native notification permission and push-notification support, but it does not implement a complete Read / Unread notification drawer, “Mark all as read”, or swipe-to-delete inbox. It also does not add the series “X/Y episodes downloaded” counter with live download speed / ETA. Those should not be considered delivered by this build.
