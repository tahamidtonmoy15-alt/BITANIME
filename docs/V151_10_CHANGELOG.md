# BitAnime Pro v151.10 — Build 195

## Video-reviewed corrections

- **Cloud sheet stays on top:** Applied a maximum top-layer z-index and an input shield so Cloud episode sheet controls receive touches and the Home/Weekly/Cloud/Downloads/My List/Search dock cannot be tapped through it.
- **Dock overlap removed:** The bottom dock is hidden while the Cloud sheet is open and restored on close.
- **Cloud scroll viewport:** Separated the sheet's flex scroll area from its fixed header, set flex-basis and height explicitly, enabled touch momentum/vertical pan, and contained overscroll.
- **Cloud page lock:** Replaced the body-position-fixed lock for this sheet with an independent overflow lock, preserving the prior scroll position and avoiding fixed-position WebView conflicts.
- **Android Back:** Cloud sheet is checked first by the native Back bridge, so Back closes the sheet instead of navigating to Home.
- **Search keyboard layout:** Search content has its own bounded scrolling area when the Android keyboard is open.
- **WebView memory:** Offscreen pre-raster is disabled for the full-page WebView; the Activity remains hardware-accelerated through its manifest setting.

## Compatibility and preserved behavior

- Application ID remains `com.bitanime.pro`.
- `versionName` is `151.10`; `versionCode` is `195`.
- Existing GitHub signing Secrets and original keystore are unchanged.
- Google Drive access scope, upload transport, cloud videos, player, Downloads and OTA update identity are preserved.
