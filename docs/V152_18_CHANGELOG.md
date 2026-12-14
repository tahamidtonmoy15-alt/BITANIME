# BitAnime Pro v152.18 (Build 212)

## Hero banner
- Restored the classic full-bleed Hero artwork layout used by the earlier UI.
- The Hero backdrop fills the banner stage consistently on mobile and desktop; poster-card variants no longer displace the wide banner.
- Kept Hero script/controller and content data unchanged.

## Cloud poster interactions
- Moves the Cloud episode sheet, Cloud permanent-delete sheet and Downloads sheet directly under `document.body` so app parent stacking contexts cannot hide them.
- Raises the Cloud episode sheet to z-index 9980 and the permanent-delete confirmation to z-index 9992.
- Fixes the Cloud sheet close/backdrop handling and prevents taps inside the sheet from leaking to the poster grid.
- Preserves the available actions on each Cloud episode: in-app PLAY, Offline Copy, Permanent Delete from Google Drive, and Open Page in the anime catalogue.

## Performance retained
- Keeps v152.17 incremental Cloud rendering: 32 anime poster cards per batch and 24 episode rows per batch.
- Keeps mobile full-grid scan reduction, IntersectionObserver-based catalogue rendering, download progress redraw reduction, and 250 ms upload progress coalescing.
- No OAuth/token, player-engine, catalog, navigation or unrelated feature changes.

## Build metadata
- Application ID: `com.bitanime.pro`
- Version Name: `152.18`
- Version Code: `212`
- Source ZIP: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)
- Existing GitHub Secrets, Google OAuth configuration, and release signing key unchanged.

## Verification
CI checks source patch anchors, Cloud poster action hooks, every inline JavaScript block, Android compilation, APK package/version metadata and release signing. Real Redmi 13C interaction and scrolling tests are still required; CI cannot certify that all runtime conditions are completely lag-free.
