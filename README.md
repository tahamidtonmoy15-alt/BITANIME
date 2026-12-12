# BitAnime Pro v151.8 (Build 193)

Android private-cloud streaming and offline video library.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `151.8`
- **Version Code:** `193`
- **minSdk / compileSdk / targetSdk:** `23 / 35 / 35`
- **Build stack:** Java 17, Gradle 8.11.1, AndroidX, LibVLC, Media3 and Google Play Services Auth.
- **Authoritative source archive:** `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip` in the repository root.

## Build 193 workflow

The supplied GitHub Actions workflow extracts the newest matching v151 source ZIP, sets the Android version to 151.8 / 193, registers a data-sync foreground service, adds upload-queue bridge methods, and injects the v151.8 runtime helpers into the app's HTML asset.

The workflow's runtime changes include:

- A windowed anime-grid helper named `updateVirtualGridWindow` that temporarily removes off-window poster-card DOM content and restores it as cards return near the viewport.
- A local `window.BitAnimePro` tier helper persisted in `localStorage`.
- A foreground-service notification wrapper for Cloud uploads.
- Upload queue state / retry bridge method declarations.
- `file://` path normalization for local-vault deletion.

The source Drive manager already contains 8 MiB resumable upload chunks, checks Google's HTTP 308 `Range` acknowledgement, and stores the resumable session URL encrypted with Android Keystore-backed SharedPreferences.

## Important implementation and verification notes

The supplied workflow is the requested Build 193 recipe, but some of its queue and premium additions are scaffolding rather than complete features:

- `resumePersistedQueueFromService` is inserted as an empty method, so the foreground service does not itself process a persisted upload queue.
- `retryOrResumeUploads` and `clearCompletedOrFailedUploads` return `true` without performing queue operations. The queue-state JSON defaults to an empty task list.
- The workflow does not wire a full upload worker to the foreground service. Upload continuation after the Activity/app process is terminated is therefore **not verified or guaranteed** by this change.
- This workflow does not add the requested series `X/Y episodes downloaded` counter with live download speed / ETA.
- `window.BitAnimePro` is a local tier flag that defaults to PRO; it is not connected to billing or a trusted entitlement service, and does not by itself implement feature locks.
- The attached workflow checks the existing keystore with `keytool` and retries signing with `KEYSTORE_PASSWORD` as the key-password fallback. It does not contain a `VerifyBitAnimeKey` step or assert the expected certificate SHA-1. Verify the resulting APK certificate separately.

No keystore is stored in the source archive. Release signing is intended to use the existing protected GitHub Actions Secrets.
