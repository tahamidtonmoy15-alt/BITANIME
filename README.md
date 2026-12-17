# BitAnime Pro v153.4 (Build 218)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v153.4 performance improvements

- Preserved the existing lazy per-tab navigation renderer; reduced additional scroll and dock work without replacing the tab routing.
- Removed the full-grid poster scan from normal scroll events; the existing IntersectionObserver handles lazy poster hydration.
- Coalesced grid pagination through requestAnimationFrame and loads at most one 16-card batch per frame.
- Reduced floating dock spring-frame work by caching icon elements and updating the active icon only when the nearest tab changes.
- Prevented browser scroll anchoring from shifting the page while posters and grid content hydrate.

## Preserved features

- Premium cinema Hero Banner, AniList/AniZip Fanart feed, and Custom pinned mode.
- Five-tab navigation, Home/Search, My List, Weekly and Downloads.
- Google Drive Cloud, video-only listing, season locking, poster tools and permanent Cloud delete.
- MX-Player controls, offline downloads, watch progress and OTA compatibility.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `153.4`
- **Version Code:** `218`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Build and verification

The workflow extracts the existing source ZIP, applies the v153.4 performance patches, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads APK artifacts.
