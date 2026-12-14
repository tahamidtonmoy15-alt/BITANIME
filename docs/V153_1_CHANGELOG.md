# BitAnime Pro v153.1 (Build 215)

## Fixes

- Fixed the second-launch JavaScript temporal-dead-zone crash that interrupted Cloud state after app restart. Hoisted `_v1529HiddenCloudIds` and `_v1529NonAnimeTitles` to the top of `bootV151MasterUpgrade` and guarded initialization with safe `try/catch`.
- Restored the proven v152.0 Google Drive `drive.file` OAuth scope and removed the restricted `drive.readonly` scope that caused the white-screen sign-in loop. Retained a clean `silentSignIn()` session refresh.
- Fixed cross-script references in `v1523MasterZeroLagRuntime`.

## Preserved v153.0 features

- Five-tab bottom navigation and top Search.
- Four-thread parallel resumable downloader.
- Permanent Cloud poster preview, multi-select, and reset.
- Three-step Permanent Cloud Delete.

## Build metadata

- Version Name: `153.1`
- Version Code: `215`
- Application ID: `com.bitanime.pro`
