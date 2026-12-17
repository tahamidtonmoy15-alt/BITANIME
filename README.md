# BitAnime Pro v154.1 (Build 219)

Android private anime library with Google Drive Cloud streaming and offline copies.

## v154.1 release improvements

- Removed the 600px empty black void at the bottom of tabs by correcting stacked padding, oversized viewport min-heights, malformed modal markup, and non-Home footer visibility.
- Fixed Hero Banner Ken Burns and staggered text animations with a reliable double-requestAnimationFrame restart.
- Redesigned Weekly Spotlight as a Split Editorial Card with an uncropped 2:3 poster.
- Upgraded Anime Detail with a smooth open animation, dynamic ambient theme canvas, left-poster editorial layout, and AniList Scene Stills gallery.
- Moved the poster rating pill to the bottom-left to avoid overlapping the My List remove (✕) control.

## Preserved features

- Premium cinema Hero Banner, AniList/AniZip Fanart feed, and Custom pinned mode.
- Five-tab navigation, Home/Search, My List, Weekly and Downloads.
- Google Drive Cloud, video-only listing, season locking, poster tools and permanent Cloud delete.
- MX-Player controls, offline downloads, watch progress and OTA compatibility.

## App metadata

- **Application ID:** `com.bitanime.pro`
- **Version Name:** `154.1`
- **Version Code:** `219`
- **Source archive:** `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (unchanged)

## Build and verification

The workflow extracts the existing source ZIP, applies the v154.1 release patches, checks all inline JavaScript blocks, builds Debug and signed Release APKs, verifies package/version metadata and the existing release signing identity, and uploads APK artifacts.
