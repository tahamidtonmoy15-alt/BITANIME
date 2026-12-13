# BitAnime Pro v152.7 (Build 201)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.7`
- **Version Code:** `201`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; the workflow applies release fixes to its build workspace).

## v152.7 highlights

- **Cloud discovery and sync:** include additional video file extensions and app-managed files, refresh storage quota on connect/sync, and keep metadata/text/subtitle files out of the episode catalog.
- **Correct tab contents:** keep the New Episodes showcase on Home only, preventing it from appearing in Downloads, Cloud, and other tabs.
- **Episode-specific download status:** update the progress label only for the exact anime, season, and episode being downloaded.
- **Playback handoff:** stop/reset the previous episode and pause the embedded HTML video before starting Cloud playback.
- **Cloud organization:** retain long-press season reassignment, episode remapping, catalog refresh, and automatic missing-poster recovery.
- **Performance and scrolling:** retain lazy tab rendering, throttled upload-queue updates, and scroll-containment fixes.

See [docs/V152_7_CHANGELOG.md](docs/V152_7_CHANGELOG.md) for the detailed release notes.

## GitHub Actions build

The `.github/workflows/build-apk.yml` workflow:

1. Extracts the existing source ZIP into the runner workspace without editing the ZIP in the repository.
2. Applies the v152.7 (Build 201) Android and web fixes in the build workspace.
3. Runs `node --check` on every non-empty inline script in the packaged `index.html`.
4. Builds and verifies the Debug APK and signed Release APK using the existing signing configuration.
5. Verifies APK package/version metadata, signatures, signing certificate output, and SHA-256 checksums.
6. Uploads the Debug and signed Release APKs as a GitHub Actions artifact. Publishing a GitHub Release with `latest.json` is controlled by the workflow's `publish_release` dispatch input or a version tag.

## Signing and protected configuration

The workflow uses the existing GitHub Actions signing secrets and existing release keystore. This version update does not create, rotate, print, or replace any signing secrets, keystore, or Google Cloud OAuth configuration.

## Device testing

CI verifies the build and packaging pipeline. Actual Cloud visibility for files not already authorized to this app, poster lookup results, episode playback, download progress, and dock interaction still require testing on the target Android device.
