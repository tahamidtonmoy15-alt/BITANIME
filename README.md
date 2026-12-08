# BITANIME — Android Anime Watching App

## Current Android source metadata
- **Application ID / Package:** `com.bitanime.pro`
- **Version name:** `150.5`
- **Version code:** `179`
- **minSdk / compileSdk / targetSdk:** `23 / 35 / 35`
- **Build stack:** Java 17, Android Gradle Plugin 8.7.3, Gradle 8.11.1
- **Playback libraries:** LibVLC 3.6.0 and AndroidX Media3 ExoPlayer 1.4.1

The Android project is in `android/`. The WebView application assets are in `android/app/src/main/assets/public/`.

## GitHub Actions
The repository includes two manually/automatically triggered workflows:

- **Build BitAnime Android APK + OTA Release** (`.github/workflows/build-apk.yml`)
  - A push to `main` that changes `android/**` or this workflow starts a Debug APK CI build.
  - A manual run with `publish_release = false` builds a Debug APK artifact.
  - A signed Release APK and GitHub Release OTA manifest are produced only after the four protected signing secrets are configured and a manual run selects `publish_release = true`.
- **Bake BitAnime Offline Catalog** (`.github/workflows/bake-308-offline.yml`)
  - Manually packages the generated offline catalog and poster reports.

Debug APKs are for testing only. Do not use a Debug APK as the permanent installation when you intend to receive in-place updates from the signed Release channel.

## In-app update design
The Android source includes a native OTA updater that reads the latest manifest from this repository's GitHub Releases, verifies the downloaded APK checksum, package name, and signing identity, then opens Android's package installer. Android still requires the device owner to confirm installation.

For reliable in-place updates, every installed Release must keep the same application ID and release signing key, and each future build must use a higher `versionCode`. The first permanent install should be a signed Release build.

## Release signing security
The release keystore is intentionally **not** stored in this public repository. Configure these GitHub Actions secrets only after creating and backing up your own release keystore securely:

- `KEYSTORE_BASE64`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

Never commit a keystore, Base64 keystore contents, passwords, OAuth client secrets, or other credentials. See [SECURITY_SIGNING.md](SECURITY_SIGNING.md).

## Current status
The source tree and CI workflows are present. The first automated GitHub Actions build must complete successfully before an APK can be considered built or ready to install. Google Drive OAuth client setup is also pending the final Android signing fingerprint.
