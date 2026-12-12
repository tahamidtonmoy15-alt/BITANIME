# BitAnime Pro v152.1 (Build 195)

## Fixes included

### Cloud and native JavaScript bridge
- Remove the two stray closing braces from `v151BitAnimeCloudAndEnhancements` so the Cloud/Drive block can parse and its controls can initialize.
- Deduplicate `driveGetUploadQueueState`, `driveRetryOrResumeUploads` and `driveClearFinishedUploads` in `MainActivity.java`.

### Hero and Random
- Enforce a full-width 16:9 Hero stage and full-bleed artwork.
- Neutralize the narrow Layout B portrait-card treatment.
- Synchronize `window.currentHeroIdx` with the current Hero slide so Random navigation uses the correct artwork.

### Downloads
- Scope the detail-page progress label to the current anime, season and episode so one episode's percentage is not shown on another.
- Keep the Downloads page from showing its empty-state card while an active download exists.
- Show the active download count in the summary and hide the duplicate top progress banner.

### Delete confirmations and controls
- Move confirmation modals to the top-level document layer with `z-index: 10050`.
- Use an opaque `#12151E` dialog panel and consistent button sizing.
- Add clear Cancel and Delete Permanently icons with touch-friendly controls.

### Android 15 Search keyboard
- Update the WebView insets handling for system bars, display cutout and IME.
- Keep the Search overlay full-height and remove the stale visual-viewport height override when the keyboard viewport changes.

### Player transitions
- Enable `keep_content_on_player_reset` for the player view.
- Reuse an eligible existing ExoPlayer instance for hardware-decoder episode switches.
- Apply a faster default buffer policy, avoid redundant view-mode changes, and show a duration placeholder until the duration becomes available.

### Navigation and screen layout
- Use a content-fit bottom navigation dock with a dynamic active tab shape.
- Reformat the Daily Releases header into a two-row layout.
- Prevent below-player actions from being clipped and preserve mini-player spacing.

### Validation
- Run `node --check` against inline JavaScript script blocks before Gradle compilation.
- Verify `applicationId=com.bitanime.pro`, `versionName=152.1`, `versionCode=195`, the signing certificate and APK checksums.

CI validation is not a substitute for real-device testing of Cloud connection, uploads, playback, download/delete actions, keyboard behavior and navigation.
