# BitAnime Pro v152.9 (Build 203)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.9`
- **Version Code:** `203`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (retained unchanged; release fixes are applied in the workflow build workspace).

## v152.9 highlights

- **Anime-video-only Cloud catalog:** list supported video files only; exclude subtitles, images, audio, documents, metadata, camera/screen-recording clips, and titles that do not qualify as anime entries.
- **Cloud deletion flow:** improve permanent-delete handling with a Google Drive delete request and trash fallback, local cache cleanup, persistent hidden file IDs, and automatic dismissal of the delete confirmation sheet.
- **Dual-scope Drive discovery:** request `drive.file` and `drive.readonly`, retain `drive.file` fallback, and recursively scan the `BITANIME CLOUD` folder for older videos.
- **Liquid Glass Water dock:** restore the dynamic-width sliding pill and spring-based movement across tabs.
- **Performance and uploads:** reduce scroll/DOM work, debounce state persistence, throttle UI updates, use 2 MiB resumable chunks, and calculate upload speed/ETA from Drive acknowledgements.
- **Playback and Cloud organization:** reset the previous episode before playback, retain Cloud poster/season organization, and refresh sync/storage status.

See [docs/V152_9_CHANGELOG.md](docs/V152_9_CHANGELOG.md) for release notes.

## GitHub Actions build

The `.github/workflows/build-apk.yml` workflow extracts the existing source archive into the runner workspace, applies the release fixes there, checks inline JavaScript syntax, builds Debug and signed Release APKs, verifies package/version/signing metadata and checksums, and uploads the APK artifacts. GitHub Release publishing remains controlled by the workflow input or version-tag trigger.

## Signing and protected configuration

The workflow uses the existing GitHub Actions signing secrets and release keystore. This update does not create or replace signing secrets or keystore material, change Google Cloud OAuth configuration, or modify the source ZIP in the repository.

## Device testing

CI verifies the build and packaging pipeline. Cloud listing, Google consent, playback, deletion behavior, downloads, and dock interaction still require validation on the Android device.
