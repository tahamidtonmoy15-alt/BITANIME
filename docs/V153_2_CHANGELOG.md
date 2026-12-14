# BitAnime Pro v153.2 (Build 216)

## Cloud reconnect — restore the original v152.19 baseline

- The v152.19 Build 213 APK used the native Google Drive authentication implementation from the unchanged authoritative source ZIP. Its compiled APK did not contain the later custom `accessTokenValidated`, `attemptSilentReconnectAsync`, or `onHostWebViewReady` session rewrite.
- v153.1 restored a v152.15-style custom auth rewrite, not the original v152.19 baseline. This release restores the original `initSignInClient` through `syncLibraryAsync` method region directly from the source ZIP.
- Removes later dual-scope OAuth mutations, custom saved-email/token-state logic, background-account helper replacement, and MainActivity resume/WebView-ready reconnect hooks.
- Keeps the newer Cloud folder discovery and video filtering, Cloud poster UI, Home/Hero, Search, Watch Order, player, upload UI, resumable downloader, and performance patches.

## Unchanged

- The original source ZIP remains unmodified.
- Google Cloud OAuth client configuration and existing granted setup are not changed.
- GitHub Secrets and the existing keystore/signing identity are untouched.
- Application ID remains `com.bitanime.pro`.
- OTA updater code and OTA manifest implementation are not modified.

## Build metadata

- Version Name: `153.2`
- Version Code: `216`
- Application ID: `com.bitanime.pro`

## Verification note

CI checks native auth source anchors, JavaScript syntax, Android compilation, package/version metadata, and existing release signing identity. A CI build cannot prove the real Redmi 13C app-reopen behavior. The final device test is to connect Drive once, swipe BitAnime away from Recents, reopen it, and confirm Cloud remains connected without pressing Connect again.
