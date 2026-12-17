# BitAnime Pro v154.2 (Build 220)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v154.2 release improvements

- Removed the legacy Hero Banner animation blocker and rebuilt the full-bleed editorial banner at `clamp(496px, 64dvh, 558px)`, with dual-layer crossfade, Ken Burns settle, top pagination, Studio credit, and staggered text.
- Moved poster rating pills to the top-left on Home and My List to keep Season 1 labels clear.
- Added per-anime dynamic themes for the detail backdrop, player bar, and episode tiles.
- Eliminated empty bottom scroll space across all tabs.

## Preserved features

- Premium cinema Hero Banner, AniList/AniZip Fanart feed, and Custom pinned mode.
- Five-tab navigation, Home/Search, My List, Weekly and Downloads.
- Google Drive Cloud, video-only listing, season locking, poster tools and permanent Cloud delete.
- MX-Player controls, offline downloads, watch progress and OTA compatibility.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `154.2`
- **Version Code:** `220`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Build and verification

The workflow extracts the existing source ZIP, applies the v154.2 release patches, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads APK artifacts.
