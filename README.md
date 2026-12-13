# BitAnime Pro v152.6 (Build 200)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.6`
- **Version Code:** `200`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; the workflow applies release fixes to its build workspace).

## Previous release highlights (v152.5)

- **Unified Cloud Season/Poster reassignment:** persist exact `overrideSeasonIdx` and episode-slot overrides, remap episodes to relative 1..N slots when needed, and rebuild the Cloud catalog index across Cloud, detail, main-grid, and weekly views.
- **Cloud file filtering:** exclude `bitanime_user_sync.json` and other non-video metadata/text/subtitle files from Cloud episode catalogs.
- **Apple Liquid Glass dock:** restore the smooth 60fps dual-axis sliding pill, animating both X position and width; derive the width from the tab label's `scrollWidth + 22px` so labels such as Downloads fit cleanly.
- **Automatic Cloud poster/catalog recovery:** use a three-tier resolver (AniList, Jikan v4, then Kitsu) to find missing posters, enrich matching catalog entries, and add unmatched anime to the library.
- **Upload and playback reliability:** retain 2 MiB resumable upload chunks, acknowledgement-based speed/ETA reporting, and guarded Cloud episode switching.

See [docs/V152_6_CHANGELOG.md](docs/V152_6_CHANGELOG.md) for the detailed release notes.

## GitHub Actions build

The `.github/workflows/build-apk.yml` workflow:

1. Extracts the existing source ZIP into the runner workspace without editing the ZIP in the repository.
2. Applies the v152.6 (Build 200) Android and web fixes in the workspace.
3. Runs `node --check` on every non-empty inline script in the packaged `index.html`.
4. Builds and verifies the Debug APK and signed Release APK using the existing signing configuration.
5. Verifies APK package/version metadata, signatures, signing certificate output, and SHA-256 checksums.
6. Uploads the Debug and signed Release APKs as a GitHub Actions artifact. Publishing a GitHub Release with `latest.json` is controlled by the workflow's `publish_release` dispatch input or a version tag.

## Signing and protected configuration

The workflow uses the existing GitHub Actions signing secrets and existing release keystore. This version update does not create, rotate, print, or replace any signing secrets, keystore, or Google Cloud OAuth configuration.

## Device testing

CI verifies the build and packaging pipeline. Actual Cloud reassignment, poster lookup results, episode playback, upload progress, and dock interaction still require testing on the target Android device.
