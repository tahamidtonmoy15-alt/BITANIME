# BitAnime Pro v152.5 (Build 199) — Changelog

## Unified Cloud Season/Poster reassignment
- Added a unified reassignment flow for all episodes grouped under a Cloud poster.
- Persist the exact `overrideSeasonIdx` and per-file episode-number override.
- When source episode numbers exceed the target season's episode count, remap them into relative sequential slots (1..N), keeping every uploaded episode visible and playable.
- Run a full `rebuildCloudCatalogIndex()` and refresh the Cloud section, navigation badge, detail modal, main grid, and weekly section after reassignment.

## Cloud file cleanup
- Exclude `bitanime_user_sync.json` and other non-video JSON, text, subtitle, and metadata entries from Cloud episode catalogs so they do not appear as anime or episodes.

## Apple Liquid Glass dock
- Restore the smooth 60fps spring animation on both horizontal position (X) and active-pill width.
- Calculate each tab's dynamic width from its label's `scrollWidth + 22px`, with safe bounds, so wider labels such as **Downloads** fit cleanly.
- Preserve touch/mouse scrubbing, active-tab feedback, and resize synchronization.

## Automatic missing Cloud posters and catalog additions
- Add a three-tier automatic resolver: **AniList GraphQL → Jikan v4 → Kitsu**.
- Retry with a shortened title when needed; use the resolved poster and metadata to fill missing art on known catalog entries or automatically add an unmatched anime to the library.
- Run the resolver after startup, Drive sync, and Cloud renders that contain poster-less cards.

## Build metadata
- Version Name: `152.5`
- Version Code: `199`
- Application ID: `com.bitanime.pro`
