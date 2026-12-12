# BitAnime Pro v152.1 (Build 195)

## Fixes
- Fixed the extra closing braces in the Cloud/Drive enhancement script that prevented the Cloud script from parsing.
- Removed duplicate JavaScript bridge method definitions for upload queue state, upload retry/resume and clearing finished uploads.
- Synchronized the current Hero index across spotlight rendering, slide navigation and Random advance operations.
- Unified the Hero stage to a mobile-friendly 16:9 layout with blurred ambient background and active-slide portrait poster support.
- Raised Hero Custom Modal stacking order and bound Random HD / New Random 10 / Pick Random actions through a single guarded handler.
- Fixed the mobile Search overlay viewport sizing and stacking order to remove the bottom black void.
- Made the hidden Popover backdrop ignore pointer events and limited pointer interception to the visible state.
- Added a CI check that runs `node --check` against every inline JavaScript block in the packaged HTML.

## Build
- Application ID: `com.bitanime.pro`
- Version Name: `152.1`
- Version Code: `195`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`
- Existing release signing key and GitHub Secrets retained unchanged.

## Verification scope
GitHub Actions validates source extraction, JavaScript syntax, Android compilation, APK signature and package/version metadata. Real-device interactions and playback remain to be tested on the device.
