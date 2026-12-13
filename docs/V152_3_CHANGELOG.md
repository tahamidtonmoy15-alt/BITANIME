# BitAnime Pro v152.3 (Build 197) — Changelog

## Performance and scrolling
- Removed the expensive document-body subtree MutationObserver and duplicate virtual-grid scroll/update work.
- Debounced `saveState()` by 1,600 ms and deferred persistence with `requestIdleCallback` where supported.
- Throttled background catalogue work and paused automatic catalogue additions during uploads or when the library reaches its configured limit, reducing UI-thread freezes.

## Cloud upload progress
- Changed resumable uploads to 2 MiB chunks.
- Calculate displayed speed from confirmed Google Drive network acknowledgements rather than local socket-buffer writes.
- Update acknowledged-byte progress and ETA, with a live one-second ETA countdown and UI broadcasts throttled to approximately 950 ms.

## Navigation and Cloud library
- Restored the Apple Liquid Glass animated sliding dock pill, with dynamic per-tab width and position.
- Added Cloud genre/category filter pills, including All, Action, Romance, Fantasy, Adventure, Drama, Comedy, Mystery, Sci-Fi, Hindi Dub, and other available categories.
- Added a long-press action on Cloud posters to switch the associated season/poster without deleting uploaded videos.

## Hero banner
- Restored the full-bleed 16:9 Hero Banner layout and disabled conflicting layout behavior that could cause the banner to shrink or jump.

## Build metadata
- Version Name: `152.3`
- Version Code: `197`
- Application ID: `com.bitanime.pro`
