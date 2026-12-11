# BitAnime Pro v151.7 — Mobile Performance Update

Build: 192  
Minimum Android version and package identity remain unchanged.

## Performance changes

- Removed the redundant full-grid poster-healer scan from mobile scroll events. Nearby posters continue to use the existing `IntersectionObserver` poster loader; the legacy healer remains available on desktop.
- Removed the duplicate per-scroll grid-sentinel check on browsers that support `IntersectionObserver`. A scroll fallback remains for older engines.
- Kept the existing visual design, hero layout, Cloud/Drive integration, Downloads behavior, player, and OTA implementation intact.
- Bumped `versionName` to `151.7` and `versionCode` to `192` for an in-place update path.

## QA note

These changes reduce avoidable JavaScript layout work during scrolling. Actual smoothness still depends on device load, WebView version, poster/network activity, and Cloud transfer activity; verify on the target phone after installing the build.
