# BitAnime Pro v152.19 (Build 213)

## Restored v152.15 Cloud poster behavior
- Restored Cloud Genre / Category filter chips.
- A normal tap on a Cloud poster continues to open the usual episode sheet.
- A 600 ms touch-and-hold on a Cloud poster opens a Season / Poster picker.
- The picker can select a different anime already in the catalogue and then choose one of its seasons.
- Cloud episode metadata is reassigned locally using stable Drive file IDs. Episodes are sorted and remapped to sequential numbers when the prior numbering is outside the selected season's episode range.
- The reassignment is persisted in app-private localStorage and reapplied after the Cloud list is read again.
- No Drive video is deleted, moved, renamed, made public, or re-uploaded by this feature.
- Added the same Season switch action inside the Cloud episode sheet.

## Hero and performance
- Restored the wide 16:9 full-bleed Hero image and disabled the redundant legacy Hero observer / duplicate scroll-grid update.
- Preserved incremental Cloud poster rendering (32 groups per batch) and episode rendering (24 rows per batch).
- Preserved IntersectionObserver-driven catalogue loading and 250 ms upload-progress coalescing.
- Cloud cards avoid expensive backdrop blur and shadow layers while scrolling.

## Preserved behavior
- Google Drive connection and token lifecycle are untouched.
- Existing Cloud PLAY, Offline Copy, Permanent Delete and Open Page actions remain.
- Video-only Cloud listing remains.
- Existing package ID and signing certificate remain unchanged.

## OTA
- No changes to the in-app OTA updater or active OTA manifest.
- This feature branch builds a signed APK artifact only. It does not publish a GitHub Release or change the currently published OTA version.

## Build metadata
- Package: `com.bitanime.pro`
- Version name: `152.19`
- Version code: `213`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Test status
CI syntax, source-anchor, compilation, package/version and signer checks are run by GitHub Actions. Redmi 13C real-device tests of long-press, season reassignment, scrolling and playback remain required.
