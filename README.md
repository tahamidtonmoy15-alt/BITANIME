# BitAnime Pro v152.3 (Build 197)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.3`
- **Version Code:** `197`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; the workflow applies release fixes to its build workspace).

## v152.3 highlights

- **Zero-lag performance:** removes the expensive document-body subtree MutationObserver and duplicate virtual-grid scroll updates; defers `saveState()` using a 1,600 ms debounce and `requestIdleCallback`; throttles background catalogue work to reduce UI-thread freezes.
- **Cloud upload progress:** uses 2 MiB resumable chunks and calculates upload speed from confirmed Google Drive network acknowledgements, with a live ETA countdown and throttled UI updates.
- **Apple Liquid Glass dock:** restores the animated sliding active pill and dynamically sizes/positions it for each tab.
- **Cloud genre filters:** adds category pills such as All, Action, Romance, Fantasy, Adventure, Drama, Comedy, Mystery, Sci-Fi, and Hindi Dub.
- **Cloud poster season switcher:** long-press a Cloud poster to select the correct season/poster without deleting uploaded videos.
- **Hero banner:** restores a full-bleed 16:9 layout and removes conflicting layout behavior that caused the banner to jump or shrink.
- **Player and library stability:** retains the episode-switch preparation safeguards, Cloud stream handling, and other established library features.

See [docs/V152_3_CHANGELOG.md](docs/V152_3_CHANGELOG.md) for the detailed change list.

## GitHub Actions build

The `.github/workflows/build-apk.yml` workflow:

1. Extracts the existing source ZIP into the runner workspace without editing the ZIP in the repository.
2. Applies the v152.3 (Build 197) Android and web fixes in the workspace.
3. Runs `node --check` on every non-empty inline script in the packaged `index.html`.
4. Builds and verifies the Debug APK, then builds the signed Release APK when the existing signing secrets are available.
5. Verifies the APK package/version metadata, the APK signatures, the signer certificate output, and SHA-256 checksums.
6. Uploads the Debug and signed Release APKs as a GitHub Actions artifact. Publishing a GitHub Release with `latest.json` is controlled by the workflow's `publish_release` dispatch input or a version tag.

## Signing and protected configuration

The workflow uses the existing GitHub Actions signing secrets and existing release keystore. This version update does not create, rotate, print, or replace any signing secrets, keystore, or Google Cloud OAuth configuration.

## Device testing

CI verifies the build and packaging pipeline. Actual episode switching, playback, Cloud upload progress, notification behavior, and scroll performance still require testing on the target Android device.
