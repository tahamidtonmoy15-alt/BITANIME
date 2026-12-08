# BitAnime Pro v150.7 (Build 181) — Build & Install

## Recommended: GitHub Actions
1. Upload the exact source archive `BitAnime_Pro_v150_7_GitHub_APK_Complete.zip` to the repository root.
2. Ensure the workflow from the same ZIP is installed at `.github/workflows/build-apk.yml`.
3. Run **Build BitAnime Pro v150.7 APK + OTA** with `publish_release=false` for a Debug test APK.
4. Download the `BitAnime-Pro-v150.7-APKs` artifact.

The workflow refuses to build if the exact archive is missing; it never falls back to another ZIP or an existing repository `android/` directory.

## OTA / signed release
A signed Release APK requires the same Release keystore/certificate as the existing installed app. Configure `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` as protected GitHub Actions secrets. Do not replace an existing app's signing key just to make a build succeed.

When the secrets are verified, run the workflow with `publish_release=true` or push tag `v150.7`. The workflow publishes the signed APK, `latest.json`, and `SHA256SUMS.txt` using the existing native OTA updater's manifest format.

## Local Gradle build
For a local build, install Gradle 8.11.1 and Android SDK 35, then run:

```bash
gradle -p android assembleDebug --no-daemon
```

The archive includes `gradlew` and `gradle-wrapper.properties` but does not include the wrapper JAR, so use the installed Gradle command above or the GitHub Actions workflow.

## Debug APK warning
A Debug APK has a different signing certificate from a Release APK. It is for testing and generally cannot update an installed Release-signed APK in place.
