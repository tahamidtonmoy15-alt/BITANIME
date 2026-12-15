# BitAnime Pro v153.2 (Build 216)

## Release notes

- Fixed the Trending Now click mismatch by aligning rendered-item lookup with `_v1532RenderedTrendingItems`.
- Hid Catalog Library and its status bar from Home; Home now shows My List only.
- Added a smooth, BitChord-style floating five-tab dock.
- Cleaned the Cloud Season Picker so it shows only the clicked anime's own seasons, with no search or other-anime chips; permanently locks `seasonName` and `seasonYear` across restarts.
- Removed per-tile episode download icons.
- Refined MX-Player gestures for safe screen edges, added a 750 ms rotation cooldown, a single right-side `>` toggle, and a clean YouTube-style buffering spinner.
- Removed the pull-to-refresh checkmark tick.
- Fixed automatic `Watched` tick synchronization below the video.
- Upgraded to a six-thread parallel resumable downloader.
- Added permanent mobile-storage cleanup through `deleteLocalVaultFile`.
