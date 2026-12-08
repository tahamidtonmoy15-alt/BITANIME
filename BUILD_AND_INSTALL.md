# BITANIME — GitHub Actions Build & Install Guide

## Current source configuration
- Application ID: `com.bitanime.pro`
- Version name: `150.5`
- Version code: `179`
- Android SDK: compile/target 35, minSdk 23
- Java 17, Android Gradle Plugin 8.7.3, Gradle 8.11.1

## 1. Run a Debug CI build
1. Open the repository's **Actions** tab.
2. Select **Build BitAnime Android APK + OTA Release**.
3. Choose **Run workflow** and keep `publish_release = false`.
4. Open the completed workflow run and download the `BitAnime-Pro-v150.5-Debug-APK` artifact.

A Debug APK is only for temporary testing. GitHub-hosted runners can use a different debug signing key across clean build environments. Do not use that Debug APK as the permanent installation if you want dependable in-place updates from signed Releases.

## 2. Prepare the permanent Release signing key
The release keystore is deliberately absent from this repository. Before the first permanent installation:
1. Create a new release keystore locally on your own computer, or locate the original keystore if this app was previously installed as a signed Release.
2. Keep at least one secure offline backup of the keystore and its passwords.
3. Add these four values under **Repository → Settings → Secrets and variables → Actions → New repository secret**:
   - `KEYSTORE_BASE64` — Base64-encoded keystore file contents
   - `KEYSTORE_PASSWORD` — keystore password
   - `KEY_ALIAS` — key alias
   - `KEY_PASSWORD` — key password
4. Never paste these values into chat, commit them to GitHub, or put them in a public file.

If a signed APK has already been installed on a phone, a different signing key normally cannot update it in place. Use the same key that signed that installed APK.

## 3. Publish the first signed Release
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
The first GitHub Actions build has to complete successfully before an APK is ready. Google Drive OAuth Android credentials must use the final package name and the SHA-1 fingerprint of the actual signing certificate; do not guess those values.
