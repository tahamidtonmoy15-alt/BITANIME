# BitAnime Pro v152.6 (Build 200)

## Navigation and performance
- Added instant lazy per-tab switching, targeting sub-16 ms tab response with no blank transition screen, and restored the 60fps Liquid Glass spring-sliding dock pill.
- Fixed the Search close (X) action so the dock pill returns to the active tab through `__v1526RestoreDockPill`.
- Fixed the Seasonal Releases downward-scroll jam with `overflow-anchor: none` and `touch-action: pan-x pan-y`.

## Google Drive Cloud
- Upgraded Google Drive authorization to the full `drive` scope and expanded video discovery to include additional video extensions and app-managed files, so existing Cloud videos can appear on connect and sync.
- Added atomic long-press Cloud Season reassignment: episodes move together across the Cloud/catalog views, and the previous season is left empty.
