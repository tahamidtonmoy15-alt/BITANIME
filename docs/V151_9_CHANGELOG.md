# BitAnime Pro v151.9 — Build 194

## Cloud sheet and scroll fixes

- Portalled the Cloud Anime Episodes sheet to the document body and raised its overlay layer so it is not trapped beneath the app's transformed page container or bottom dock.
- Set a bounded mobile sheet height and an explicit flex scroll viewport for the episode body, including touch momentum scrolling, vertical pan handling and contained overscroll.
- Added Cloud-sheet page scroll locking and restoration; corrected the close-button element ID; wired Android Back to close the sheet.
- Synchronized the bottom dock's selected tab with Cloud while the Cloud episode sheet is open.
- Episode rows are added in batches of 24 as the user scrolls, avoiding one large DOM insertion for long anime lists.
- Download progress updates the matching visible episode row directly instead of rebuilding the full Cloud poster grid on each native progress callback.
- Reduced expensive live backdrop blur on selected Android mobile glass surfaces while retaining the app's dark gradients, borders and visual hierarchy.

## Compatibility and preserved behavior

- Application ID remains `com.bitanime.pro`.
- `versionName` is `151.9`; `versionCode` is `194`.
- Release signing continues to use the existing protected GitHub Actions secrets and original keystore.
- Google Drive private scope, upload transport, original video bytes, Cloud data, player, Downloads and OTA identity are preserved.
