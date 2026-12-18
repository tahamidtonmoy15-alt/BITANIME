# BitAnime Pro v155.1 (Build 222)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v155.1 release improvements

- Rebuilt the mobile Hero Banner as a flagship edge-to-edge, full-bleed uncut billboard at `clamp(436px, 57dvh, 492px)`, removing the split-wall void, dark synopsis, top pill clutter, and bottom gap before Trending Now.
- Upgraded Detail Page `Gallery & Scenes` for all anime with an instant local seed and a three-tier AniList / Jikan (MAL) / AniZip fetcher.
- Added the full-screen cinema Lightbox `#v1551LightboxModal` for any gallery scene or the main detail poster, with swipe, double-tap zoom, and a thumbnail strip.
- Aligned Detail Page action pills into crisp, single-line, horizontally scrollable rails.

## Preserved features

- Premium cinema Hero Banner, AniList/AniZip Fanart feed, and Custom pinned mode.
- Five-tab navigation, Home/Search, My List, Weekly and Downloads.
- Google Drive Cloud, video-only listing, season locking, poster tools and permanent Cloud delete.
- MX-Player controls, offline downloads, watch progress and OTA compatibility.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `155.1`
- **Version Code:** `222`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Build and verification

The workflow extracts the existing source ZIP, applies the v155.1 release patches, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads APK artifacts.
