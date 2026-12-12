# BitAnime Pro v151.8 — Build 193

## Version

- `versionName`: `151.8`
- `versionCode`: `193`
- `applicationId`: `com.bitanime.pro`
- Source archive: the existing root Android source ZIP selected by the workflow; it is not modified by this commit.

## Five visual and UX fixes

1. **Classic Hero Banner:** removes the constrained exact-ratio decision rule, restores full-bleed responsive sizing and applies `object-fit: cover` to the hero art.
2. **Notification bell and badge:** adds pure-CSS bell button and top-right red badge styling. Adds a `Mark all read` action that writes the daily seen timestamp and clears the badge.
3. **Cloud storage graph:** adds cyan/emerald BitAnime usage fill, separate other-use fill, `formatStorageBytesExact()` with KB / MB / GB / TB units, and removes the unwanted “Original” wording from the graph output.
4. **Cloud episode sheet:** corrects the close-button ID to `v1517CloseCloudSheetBtn`, attaches a direct close handler, reparents the relevant overlays to `document.body`, sets the Cloud sheet stacking level to z-index 9980, closes overlays on dock/Search navigation and clears page scroll-lock state. Android Back closes an open sheet before normal navigation.
5. **Dock badges and grid:** hides bottom-dock badges when their count is zero and uses requestAnimationFrame-throttled windowed rendering for poster cards.

## Background upload and playback support

- Adds the `BitAnimeUploadService` Android foreground data-sync service and persistent upload notification.
- Adds a `SharedPreferences`-backed upload queue in `BitAnimeDriveManager`, with task metadata, progress, errors, retry count and resumable-session URL.
- Moves upload processing to a dedicated background executor and keeps Activity shutdown from cancelling the upload worker.
- Restores interrupted tasks and exposes queue state, Retry / Resume and finished-task cleanup through the native bridge.
- Uses Google Drive HTTP 308 acknowledged byte ranges to resume from the server-confirmed offset.
- Tracks uploaded / total bytes, percentage, smoothed speed and estimated time remaining.
- Adds the upload-panel minimize control and floating progress pill.
- Adds the episode-loading / buffering percentage overlay and slow-network message.
- Adds Android 13+ notification permission handling, native notification bridge and local-vault `file://` path normalization.

## Build and signing

- Keeps the Android package identity at `com.bitanime.pro`.
- Builds Debug and Release APKs using Java 17 / Gradle 8.11.1 / Android SDK 35.
- Verifies APK package/version metadata and Release APK signature with `apksigner`.
- Uses the existing protected GitHub Actions signing secrets and existing keystore; no new keystore is created or committed.

## Notes and device testing

The `Mark all read` action saves the daily notification-seen timestamp and clears the header badge; it is not a full per-notification read/unread inbox or swipe-to-delete system. The grid virtualization uses requestAnimationFrame scheduling, but 60 fps performance must be measured on the target device.

CI PASS confirms only the checks performed by the workflow. On the Android phone, test Hero layout, notification badge and drawer, Cloud storage graph, Cloud sheet close / tab switching / scroll recovery, upload completion after closing the Activity, network interruption and resume, scrolling, playback, downloads, deletion and OTA installation.
