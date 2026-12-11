# BitAnime Pro v151.11 — Build 196

## Cloud video playback fix

- Fixed the root cause seen in the supplied recording: `native_player_host` starts as a child of `main_vertical_stack` with XML height `0dp`. The previous Activity callback updated its height only when reparenting; on normal playback its parent was already correct, so the host stayed at zero height and the native video surface remained invisible.
- The Activity now always recalculates and applies the native player host height on every player layout-state change: a visible 16:9 portrait stage, full available height in fullscreen, and zero/hidden when the player closes.
- The player host is kept at the top of the vertical stack above the WebView and explicitly made visible during playback.
- Added validation for missing Google Drive access tokens or Cloud file IDs and clearer playback startup errors.

## Compatibility and preserved behavior

- Application ID remains `com.bitanime.pro`.
- `versionName` is `151.11`; `versionCode` is `196`.
- Google Drive private access scope, bearer Authorization header, cloud files and resumable uploads are preserved.
- Existing signing Secrets and original release keystore are unchanged.
