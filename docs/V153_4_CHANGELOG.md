# BitAnime Pro v153.4 (Build 218)

## Smooth scrolling and navigation fixes

- Changed bottom-dock navigation to render only the selected destination, avoiding unnecessary Home, Weekly and Downloads section rebuilds.
- Removed the full-grid poster scan from normal scroll events; lazy poster hydration now relies on the existing IntersectionObserver, with a throttled fallback only where needed.
- Coalesced grid pagination with requestAnimationFrame and limited loading to one 16-card batch per frame.
- Reduced floating dock animation work by caching icon elements and updating icon lift only when the nearest tab changes.
- Disabled browser scroll anchoring on the main document and anime grid to reduce startup jumps while images and cards hydrate.
- Removed the competing smooth-scroll animation from tab switching so scroll reset does not contend with rendering.

## Preserved

- v153.3 Premium Cinema Hero Banner and AniList/AniZip Fanart feed, including Custom pinned mode.
- Existing five-tab layout, Cloud connection and video library, season/poster management, MX-Player, offline downloads, watch progress and OTA behavior.
- No source ZIP, GitHub Secrets, keystore, OAuth configuration or OTA updater/manifest changes.
