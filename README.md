# BitAnime Pro v151.8 (Build 193)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.8`
- **Version Code:** `193`
- **Build toolchain:** Java 17, Gradle 8.11.1 and Android SDK 35.
- **Source archive:** the existing root BitAnime Android source ZIP selected by the workflow. This commit does not modify the ZIP.

## Build 193 updates

- Restores the classic full-bleed Hero Banner with a full-container image and `object-fit: cover`, replacing the constrained exact-ratio hero sizing rule.
- Applies pure-CSS styling to the header notification bell and red top-right badge.
- Adds a **Mark all read** action in the notification popover. The action records the daily notification seen timestamp and clears the header badge; it is not a full per-notification inbox/read-state system.
- Rebuilds the Cloud storage graph with cyan/emerald BitAnime usage fill, separate other-use fill, and exact byte formatting for KB / MB / GB / TB without the unwanted “Original” label.
- Corrects the Cloud sheet close-button element ID to `v1517CloseCloudSheetBtn` and wires its click action directly.
- Reparents the Cloud sheet, Cloud delete dialog, Pro modal and notification popover to `document.body`; raises the Cloud episode sheet to z-index 9980 so it appears above the app header and dock.
- Closes overlays and clears body/document scroll-lock state when a dock tab or Search is selected; Android Back prioritizes closing visible sheets and popovers.
- Hides zero-valued bottom-dock badges and retains swipe-down dismissal for the Cloud / Download sheets.
- Adds a persistent upload-task queue in `BitAnimeDriveManager` and the `BitAnimeUploadService` foreground data-sync service.
- Runs upload work on a dedicated background executor; stores task state and resumable-session offsets in app-private `SharedPreferences`; supports restoration and Retry / Resume.
- Uses Google Drive resumable upload acknowledgements (HTTP 308 byte ranges) and reports uploaded / total bytes, percentage, speed and estimated remaining time.
- Adds upload-panel minimization into a floating progress pill and requestAnimationFrame-throttled windowed poster-grid rendering.
- Adds episode loading / buffering percentage feedback, a slow-network message, Android 13+ notification permission handling and the native notification bridge.
- Normalizes `file://` paths for local-vault deletion.

## Build and signing

The workflow extracts the existing source ZIP from the repository root, applies the v151.8 / Build 193 changes, builds Debug and Release APKs, verifies package/version metadata, and checks the Release APK signature with `apksigner`. Release signing uses the existing protected GitHub Actions secrets and existing keystore. No new keystore is generated or committed.

## Verification notes and boundaries

CI verifies only the steps executed by the workflow: source patch application, compilation, APK packaging, package/version metadata, APK signature validity and artifact upload. It does not replace physical-device testing of the Hero layout, notification interactions, Cloud sheet visibility/scroll recovery, storage graph values, background upload after leaving the app, process termination, interrupted-network resume, scrolling, playback, downloads, deletion or OTA installation.

The **Mark all read** control stores a seen timestamp and hides the header badge. This workflow does not implement a complete inbox with independent read/unread state for every notification or swipe-to-delete. Likewise, the grid virtualization is scroll-frame throttled; its presence is not a measured guarantee of 60 fps or zero lag.

A successful CI build must not be treated as proof of every runtime behavior on the Redmi device. Test the generated APK on-device before relying on background uploads or deleting source videos.
