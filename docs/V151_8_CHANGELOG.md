# BitAnime Pro v151.8 — Build 193

## Version and build

- `versionName`: `151.8`
- `versionCode`: `193`
- `applicationId`: `com.bitanime.pro`
- Build source: the existing root archive `BitAnime_Pro_v151_7_GitHub_APK_Complete.zip`.

## Changes in the supplied Build 193 workflow

- Adds Android foreground-service permissions and a `BitAnimeUploadService` notification wrapper using the `dataSync` foreground-service type.
- Adds upload queue state / retry bridge declarations to the native Activity patch.
- Adds `updateVirtualGridWindow` to window the anime grid by temporarily clearing poster-card DOM outside the viewport buffer and restoring it when cards return into view.
- Adds a `window.BitAnimePro` local-storage tier helper with `isUnlocked()` and `setTier()`.
- Normalizes `file://` paths in the native local-vault delete path.
- Preserves the source Drive manager's existing 8 MiB resumable transfer logic, including Google's HTTP 308 acknowledged-range handling and encrypted per-episode upload-session storage.

## Compatibility and signing

- Keeps package identity at `com.bitanime.pro`.
- Uses the existing GitHub Actions signing Secrets and the existing keystore; the workflow does not create or upload a new keystore.
- The attached signing script tries `KEY_PASSWORD` first and falls back to `KEYSTORE_PASSWORD` if the key-password check fails.

## Known gaps in the exact supplied workflow

These are important limits of the attached YAML, not claims of completed functionality:

- The generated `resumePersistedQueueFromService` method is empty. The foreground service calls it, but no queue-processing worker is implemented there.
- `retryOrResumeUploads` and `clearCompletedOrFailedUploads` are placeholders that return `true`; no persistent per-task queue is written by those methods.
- Therefore, process-death-safe background upload continuation and end-to-end retry / resume are not verified by this workflow.
- No series-level `X/Y episodes downloaded` progress with live speed / ETA UI is added here.
- The Pro tier helper is local-storage-only and defaults to PRO; it is not a trusted subscription check or a complete feature-lock implementation.
- The YAML does not include a named `VerifyBitAnimeKey` step or an assertion against the expected release-certificate SHA-1.

The build must still pass Android compilation, APK package/version checks, signing verification, and a device-level upload/download test before these capabilities can be marked fully verified.
