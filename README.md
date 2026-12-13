# BitAnime Pro v152.2 (Build 196)

Private Android anime library with Google Drive Cloud streaming and offline downloads.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `152.2`
- **Version Code:** `196`
- **Android source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (kept unchanged; the workflow applies release fixes to its build workspace).

## v152.2 highlights

- **Episode switching:** immediately releases the previous ExoPlayer/LibVLC playback engines; prepares the next Cloud stream on a dedicated `streamPrepPool`; ignores stale stream callbacks using `playRequestSeq`.
- **Player stability:** resets progress/title/loading UI during episode changes, clears the old HTML5 video source before Cloud playback, and applies the fast ExoPlayer buffer configuration.
- **Cloud uploads:** removes the top floating upload banner and groups the queue by anime with an accurate colored overall progress bar, per-anime bytes, speed, ETA, and clearer completion/error states.
- **Cloud posters:** fetches missing anime cover art and metadata from AniList and refreshes the Cloud library.
- **Trailers & Viral Clips:** fetches official YouTube trailer data daily and rotates live, official, and viral selections.
- **First-paint layout:** locks the six-tab liquid-glass dock and 16:9 Hero layout in the document head; removes Hero dots and the `Skip +85s` control.
- **Hero behavior:** exposes/synchronizes the active Hero index and self-heals Random Hero advancement.
- **Notifications and Sync:** adds per-card `✕` dismissal and smoother Sync-button feedback; startup Cloud sync no longer produces an unsolicited toast.
- **Scrolling:** reduces expensive visual effects and enables containment/touch-scroll optimizations for Trailers and Seasonal sections.

See [docs/V152_2_CHANGELOG.md](docs/V152_2_CHANGELOG.md) for the detailed change list.

## GitHub Actions build

The `.github/workflows/build-apk.yml` workflow:

1. Extracts the existing source ZIP into the runner workspace without editing the ZIP in the repository.
2. Applies the v152.2 (Build 196) Android and web fixes in the workspace.
3. Runs `node --check` on every non-empty inline script in the packaged `index.html`.
4. Builds and verifies the Debug APK, then builds the signed Release APK when the existing signing secrets are available.
5. Verifies the APK package/version metadata, the APK signatures, the signer certificate output, and SHA-256 checksums.
6. Uploads the Debug and signed Release APKs as a GitHub Actions artifact. Publishing a GitHub Release with `latest.json` is controlled by the workflow's `publish_release` dispatch input or a version tag.

## Signing and protected configuration

The workflow uses the existing GitHub Actions signing secrets and existing release keystore. This version update does not create, rotate, print, or replace any signing secrets, keystore, or Google Cloud OAuth configuration.

## Device testing

CI verifies the build and packaging pipeline. Actual episode switching, playback, Cloud upload progress, notification behavior, and scroll performance still require testing on the target Android device.
