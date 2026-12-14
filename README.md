# BitAnime Pro v152.19 (Build 213)

Private Android anime library with Google Drive Cloud streaming and offline copies.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.19`
- **Version Code:** `213`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## v152.19 updates

- Retains the earlier wide 16:9 Hero banner and the existing Random / Hero controller.
- Restores Cloud Genre / Category filter chips.
- Tap a Cloud poster normally to open its existing episode sheet.
- Hold a Cloud poster for 600 ms to open the Season / Poster picker. Choose another anime and season to reassign that poster group's episodes in BitAnime; episode numbers are remapped in order where needed.
- Reassignment is an app-side catalog mapping saved by Drive file ID. It does **not** delete, move, rename, upload, or rewrite the original Google Drive videos.
- Retains the existing Cloud PLAY, Offline Copy, Permanent Delete and Open Page actions.
- Retains video-only Cloud filtering and incremental poster / episode rendering (32 anime cards and 24 episode rows per batch), plus throttled upload progress updates.
- Reduces redundant global Hero observer and scroll-grid work.

## OTA / signing

The in-app OTA updater, its existing manifest format, Google OAuth flow, package ID and release signing identity are not modified. This feature-branch build is delivered as a signed APK artifact for manual in-place installation; it does not publish a new GitHub Release or update the active OTA manifest.

## Verification boundary

CI checks the inserted Cloud handlers, all inline JavaScript, Android compilation, APK package/version metadata and the existing signing certificate. It cannot guarantee zero lag on every phone; Redmi 13C scrolling and long-press behavior still need the real-device test.
