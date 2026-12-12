# BitAnime Pro v151.8 — Build 193

## Version and build

- `versionName`: `151.8`
- `versionCode`: `193`
- `applicationId`: `com.bitanime.pro`
- Source archive: the existing root file `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`.

## Changes applied by the attached Build 193 workflow

- Restores the classic wide / full-bleed Hero Banner sizing and removes the constrained 576×400 hero-stage rule.
- Adds the `BitAnimeUploadService` foreground-service notification wrapper and data-sync / notification permissions.
- Adds Android 13+ notification permission prompting and a native notification method with Activity deep-link extras.
- Adds `closeAllBitAnimeOverlays()` to clear Cloud, Download, Pro and other listed overlays, reset body overflow/touch-action, and re-sync body scroll lock when switching tabs.
- Adds Cloud / Download / Pro sheet priority to the hardware-Back handler.
- Adds swipe-down dismissal behavior for the Cloud anime and Download episode sheets.
- Adds the upload-panel minimize control and floating-pill visibility behavior.
- Adds an in-app episode loading overlay with buffered-duration indication and a slow-network message.
- Applies the v151.8 audio-boost compatibility replacement and sets the Android version to 151.8 / Build 193.

## Compatibility and signing

- Keeps `applicationId` at `com.bitanime.pro`.
- Uses the existing protected GitHub Actions signing secrets and keystore. No new keystore is created or added to source.
- The workflow verifies the produced APK package/version and runs `apksigner verify --print-certs` on the Release APK.

## Known limitations of the exact supplied workflow

- The foreground service calls `BitAnimeDriveManager.resumePersistedQueueFromService()`, but the attached workflow does not implement a full persistent upload-task queue, a queue worker, or verified process-death resume/retry handling.
- The attached workflow does not implement per-upload live speed / ETA or a `SharedPreferences` queue with task restoration.
- The attached workflow does not implement the `updateVirtualGridWindow()` list-virtualization function.
- The attached workflow does not implement the series `X/Y episodes downloaded` counter and live download speed / ETA.
- Native push-notification permission and a notification bridge are added, but no complete Read/Unread notification drawer, “Mark all as read”, or swipe-to-delete inbox is implemented here.
- The episode loading percentage is derived from media loading / buffered duration events, not confirmed network bytes.
- There is no named `VerifyBitAnimeKey` step or explicit expected-SHA-1 assertion in the supplied YAML. The final certificate fingerprint must be checked independently from the build output.

CI PASS means the workflow build and its stated verification steps succeeded; it is not a substitute for real-device scrolling, upload, process-termination, download, delete, notification, and OTA-install tests.
