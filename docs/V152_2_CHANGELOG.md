# BitAnime Pro v152.2 (Build 196)

## Fixes
- Full-bleed, uniform Hero artwork on mobile and desktop; image aspect ratio no longer switches the layout to a small portrait card.
- Active Hero slide index is exposed and synchronized.
- Active local downloads are shown as poster cards with season, episode, progress, speed, bytes and ETA.
- Tapping an active progress poster opens the exact anime episode sheet.
- Episode sheet remains usable while the first download is still in progress.
- Removed duplicate floating local-download progress pills in favor of the poster card.
- Raised local and permanent Cloud deletion confirmations above all sheets and overlays; normalized button sizing and touch targets.
- Hid the bottom navigation and mini-player when the Android keyboard is visible.
- Corrected the active dock highlight to one tab width and tab-sized rounded corners.
- Player transition shows the selected anime poster until the next episode's video data is ready.
- Bounded Daily Releases and Weekly overlays for smaller screens.

## Build
- Application ID: `com.bitanime.pro`
- Version Name: `152.2`
- Version Code: `196`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`
- Existing signing secrets and keystore unchanged.

CI verifies syntax, compilation, packaging and signing. Device-level test of actual cloud, download, playback, navigation and delete behavior remains necessary.
