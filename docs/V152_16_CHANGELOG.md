# BitAnime Pro v152.16 (Build 210)

## Cloud behavior restored to v152.1

- Restores the v152.1 Google Drive authorization and token restoration flow.
- Removes the later workflow's competing GoogleSignIn/token-validation reconnect rewrite by returning to the v152.1 build workflow.
- Preserves encrypted access-token persistence through the Android Keystore-backed CloudUploadStateStore in the unchanged authoritative source ZIP.

## Video-only Cloud library

- Cloud episode results are accepted only when the Drive MIME type is `video/*` or the filename has a supported video extension.
- Supported extensions: `.mp4`, `.mkv`, `.webm`, `.mov`, `.avi`, `.m4v`, `.flv`, `.ts`, `.m2ts`, `.wmv`, `.3gp`, and `.ogm`.
- Images, audio, subtitles, text/JSON metadata, documents, and archives are filtered before the episode list is built.

## Build metadata

- Application ID: `com.bitanime.pro`
- Version Name: `152.16`
- Version Code: `210`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)
- Existing GitHub signing secrets and release keystore: unchanged.

## Verification scope

GitHub Actions verifies source extraction, filter insertion, inline JavaScript syntax, Android compilation, APK signature, package/version metadata, and checksums. Actual Redmi 13C behavior still needs device testing.
