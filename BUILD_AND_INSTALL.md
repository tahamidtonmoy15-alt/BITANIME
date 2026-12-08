# BITANIME — GitHub Actions Build & Install Guide

## Current source configuration
- Application ID: `com.bitanime.pro`
- Version name: `150.5`
- Version code: `179`
- Android SDK: compile/target 35, minSdk 23
- Java 17, Android Gradle Plugin 8.7.3, Gradle 8.11.1

## 1. Debug CI build
1. Open the repository's **Actions** tab.
2. Select **Build BitAnime Android APK + OTA Release**.
3. Choose **Run workflow** and keep `publish_release = false`.
4. Open the completed workflow run and download the `BitAnime-Pro-v150.5-Debug-APK` artifact.

A Debug APK is for temporary testing only. GitHub-hosted runners may use a different debug signing key across clean build environments. Do not use that Debug APK as the permanent installation if you want dependable in-place updates from signed Releases.

## 2. Configure the permanent Release signing key
The current source ZIP intentionally excludes the release keystore. If an earlier BitAnime Release APK is installed on the phone, you **must use the exact same original keystore** that signed it. Do not generate a replacement key: Android normally rejects an update signed by a different key.

1. Restore the original `bitanime-release.keystore` from your secure private backup.
2. Keep the keystore and its passwords backed up offline. Never upload the keystore file into this public repository.
3. Add these four values under **Repository → Settings → Secrets and variables → Actions → New repository secret**:
   - `KEYSTORE_BASE64` — Base64-encoded contents of the original keystore
   - `KEYSTORE_PASSWORD` — original keystore password
   - `KEY_ALIAS` — original key alias
   - `KEY_PASSWORD` — original key password
4. Never paste these values into chat, commit them to GitHub, or put them in a public file.

If there is no previous signed Release installation and no original key exists, stop and decide the initial signing identity before installing the first permanent APK.

## 3. Publish a signed Release
1. Open **Actions → Build BitAnime Android APK + OTA Release → Run workflow**.
2. Select `publish_release = true`.
3. The workflow validates the signing key, builds and verifies the signed APK, calculates its SHA-256 checksum, generates `latest.json`, and publishes the APK plus manifest to GitHub Releases.
4. Confirm the Release and its assets appear under the repository's **Releases** section.

The app's in-app updater uses the latest GitHub Release manifest. Android will still display its package installer confirmation; the app cannot silently bypass Android's install permission or confirmation.

## 4. Future update rules
- Keep `applicationId "com.bitanime.pro"` unchanged.
- Keep the same release keystore, alias, and passwords.
- Increase `versionCode` for every new build.
- Update `versionName` to the new release label.
- Do not clear app data during updates.
- Do not lose the release keystore. Losing it prevents normal in-place updates using that signing identity.

## 5. Current limitation
The first GitHub Actions Debug build completed successfully. A signed Release is not published yet. Google Drive OAuth and the app's actual Google Drive connection are separate pending tasks; the current app contains only a placeholder Cloud endpoint field, not a complete Drive integration.
