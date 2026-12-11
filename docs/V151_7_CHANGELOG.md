# BitAnime Pro v151.7 (Build 192) Release Notes

- **Exact 576×400px (1.44:1) Hero Banner & Zero-Zoom Official Art:** Locked the Hero stage to `576×400` (`1.44:1`), strictly filtered non-`1.44:1` images from zooming or cropping, and rendered Slide 0 immediately at boot.
- **Daily Release Notification Bell (`🔔`) Replacing `0/100`:** Removed the `0/100` vault counter pill from the top bar and added a Notification Bell (`🔔`) with unread counter showing daily new episode, new season, and Hindi Dub alerts—automatically keeping ONLY **Today** and **Yesterday** and deleting older alerts.
- **BitAnime Cloud Storage Graph, 2:3 Anime Poster Cards & Rich Permanent Delete Sheet:**
  - Added real Google Drive storage quota graph (`GET /drive/v3/about?fields=storageQuota`) showing BitAnime Used, Other Drive Files, and Free Space.
  - Grouped Cloud episodes into clean **2:3 Official Poster Cards** that open an Anime Cloud Episodes sheet on tap.
  - Replaced the tiny delete confirm dialog with a rich Liquid Glass Permanent Delete sheet showing the anime poster, season/episode, file size, and full-width Cancel / Delete Permanently buttons.
- **Weekly, Search, Settings & Bug #5 Fixes:**
  - Fixed Weekly day-card text clipping (`TOMORROW`) and hid `0` badge on the bottom dock.
  - Removed the extra black bottom bar in Search, excluded `MUSIC` videos from `TOP MATCH`, and prioritized Library matches.
  - Cleaned developer clutter from Settings.
  - Fixed `Downloading 1%...` stuck progress by querying Drive file metadata size (`?fields=size`) and hid dead HTML5-only controls when the native player is active.
- **Strict Donghua Filter & Expanded Hindi Dub Sync:** Restricted auto-catalog Donghua to megahit titles (`popularity >= 120,000`, `score >= 76`) and expanded Hindi Dub franchise & daily release detection.
