# BitAnime Pro v150.8 (Build 182)

Private-first Android anime library with native video playback, an offline vault, the existing in-app OTA updater, and Google Drive Cloud Sync.

## App metadata
- **Application ID:** `com.bitanime.pro`
- **Version Name:** `150.8`
- **Version Code:** `182` (upgrade code for v150.7 / 181)
- **minSdk / compileSdk / targetSdk:** `23` / `35` / `35`
- **Runtime:** Java 17, Gradle 8.11.1, LibVLC 3.6.0, Media3 ExoPlayer 1.4.1

## v150.8 Cloud additions
- Google Drive authorization is requested only after the user taps a Cloud action.
- Only the least-privilege `drive.file` OAuth scope is requested.
- Up to 100 selected videos can be uploaded in one batch.
- Filenames with `S01E01`, `Season 1 Episode 01`, or `EP 01` patterns are parsed into Anime / Season / Episode metadata.
- Files are organized as `BitAnime Cloud / Anime Title / Season NN`.
- The app checks its own Cloud Library for an existing episode key before uploading, then syncs the private library into Downloads.
- Uploads use Google Drive resumable upload in 8 MiB chunks. The app reads the server's `Range` acknowledgement before continuing.
- Cloud videos stream in the native Media3 player with an OAuth bearer token. They are not made public and are not copied to phone storage unless the user separately saves an offline copy.

## Important Cloud limitations
- `drive.file` lets the app manage files it creates (and files the user explicitly opens with the app); it does **not** give the app permission to scan every unrelated existing item in the user's Drive.
- Duplicate detection is within the BitAnime-managed Cloud Library. A similarly named video elsewhere in Drive is not visible to this app until the user explicitly opens it with BitAnime.
- Keep BitAnime open while a batch is uploading. The uploader can recover a network interruption while the current upload session remains active, but its session URI is not persisted across app process restarts.
- Google access tokens are short-lived. BitAnime requests authorization again when the user starts another Cloud action.
- Google Cloud OAuth configuration must be completed once for the exact Android package and signing-certificate SHA-1. See `docs/V150_7_PRIVATE_DRIVE_SETUP_BN.md`.

## OTA and signing
- The existing `BitAnimeOtaUpdater.java` flow is retained: fetch the release manifest, download with resume support, verify SHA-256 and signing identity, then hand off to Android's user-confirmed installer.
- Package name is unchanged and version code is increased to 182 so Android can update an installed v150.7 / 181 build.
- The release keystore is intentionally **not** included. For in-place OTA updates, configure the same release signing key already used by the installed app as protected GitHub Actions secrets. Do not generate a replacement key for an existing installation.
- The workflow always builds a Debug APK for testing. It publishes a signed Release APK and `latest.json` only when the four release-signing secrets are valid and a release is explicitly requested.

## Single-source GitHub build
The workflow accepts exactly one source archive:

`BitAnime_Pro_v150_8_GitHub_APK_Complete.zip`

It fails when that exact ZIP is missing or invalid. It does not scan old ZIP names and does not fall back to Android source files already present in the repository. The archive supplied with this project is the only Android source for the build.

See `GITHUB_APK_BUILD_GUIDE_BN.txt`, `BUILD_AND_INSTALL.md`, `docs/V150_7_PRIVATE_DRIVE_SETUP_BN.md`, and `docs/V150_8_CHANGELOG.md`.


## v150.8 Cloud playback fix
- Cloud Episodes `PLAY` passes the selected Drive file directly into playback and waits until the Anime detail sheet has opened.
- Cloud playback errors are surfaced rather than silently opening only the Anime detail page.
- Upload Videos button contrast and touch size are improved for narrow Android screens.

Source ZIP: `BitAnime_Pro_v150_8_GitHub_APK_Complete.zip`.
