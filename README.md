# BitAnime Pro v153.3 (Build 217)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v153.1 release summary

- Fixes the second-launch JavaScript temporal-dead-zone crash affecting Cloud state after app restart.
- Restores the proven v152.0 Google Drive `drive.file` OAuth scope with silent session refresh.
- Fixes cross-script references in `v1523MasterZeroLagRuntime`.
- Preserves v153.0 features: five-tab navigation, top Search, four-thread parallel resumable downloads, Cloud poster preview/multi-select/reset, and three-step Permanent Cloud Delete.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `153.1`
- **Version Code:** `215`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Build and verification

The workflow extracts the existing source ZIP, applies the v153.1 CI patches, checks inline JavaScript syntax, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads APK artifacts.
