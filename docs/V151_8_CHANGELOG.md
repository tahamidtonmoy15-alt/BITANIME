# BitAnime Pro v151.8 — Build 193

## Fixes

- **Hero banner restored:** Removed the v151.7 fixed 576×400 stage override and restored the earlier 16:9 Hero stage with official wide promotional artwork selection, including the ultra-wide official banner tier.
- **Cloud poster tap fixed:** Poster-card click handling now explicitly consumes the click and opens the cached Anime Cloud Episodes sheet.
- **Cloud poster and scroll performance:** Anime grouping and catalog matching are cached; group totals, season poster, latest episode, and search text are computed once per Cloud data change. The poster grid renders 24 cards at a time with IntersectionObserver-based loading. Filter chips are capped to a compact first set while the Cloud search covers all groups.
- **General mobile scrolling:** The full anime-grid poster-healer scan is desktop-only; browsers with IntersectionObserver no longer also run the duplicate grid-sentinel scroll listener.
- **Cloud upload responsiveness:** Native resumable 8 MiB upload transport is preserved; progress callbacks are coalesced to a maximum of one per 350 ms unless progress advances by at least 5 percentage points or upload finishes.

## Compatibility

- Application ID remains `com.bitanime.pro`.
- `versionName` is `151.8`; `versionCode` is `193`.
- Existing protected signing secrets and the original keystore are unchanged.
- Cloud data, Drive integration, player, Downloads, and OTA update identity are preserved.
