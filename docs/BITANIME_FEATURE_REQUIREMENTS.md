# BitAnime Pro — Complete Feature Requirements & Build Brief

This document is the feature/build brief to use together with the original source archive:
`source/BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`.

## 1. Product goal

Build a free, private-use Android anime library and streaming app. The app reads the user's own anime video library from Google Drive and plays videos inside BitAnime. It is not a Play Store release. Keep the app interface in English.

## 2. Non-negotiable project rules

1. Use the supplied source archive as the only project source. Do not merge in unrelated repositories, old project folders, or generated source from another app.
2. Preserve the Android application ID `com.bitanime.pro`.
3. Preserve the existing release keystore/signing certificate and GitHub Secrets. Never generate a replacement signing key.
4. For ordinary feature updates, increase `versionCode` and keep the same package/signing identity so Android can update the existing installation without uninstalling it.
5. Do not clear app data or reset the WebView storage, Google account authorization, watch progress, preferences, or offline files during an update.
6. Keep the existing Google Drive OAuth connection/token implementation and the existing in-app OTA updater/manifest unchanged unless the owner explicitly requests an OTA change.
7. Do not upload private signing keys, passwords, OAuth client secrets, or user credentials into the source archive or build artifacts.

## 3. Google Drive Cloud library

- Connect to the user's Google Drive once and retain the authorized account/session across app close, Android Recents swipe-away, and process restart. On next open, silently restore/check the existing authorization; do not ask for Connect again when the authorization is still valid.
- If a token expires, use the existing refresh/re-authorize behavior and show a truthful connection status. A remembered email address alone must never be treated as proof that Drive is connected.
- Read only video files from the configured BitAnime Cloud folder tree. Accept supported video MIME types and video extensions such as MP4, MKV, WEBM, MOV, AVI, M4V, FLV, TS, M2TS, WMV, 3GP and OGM.
- Never display images, audio, PDFs, JSON sidecar/index files, text files, SRT/VTT subtitles, or other non-video files as anime posters or episodes.
- Parse anime name, season, and episode from filenames such as `Anime Name - S01E01.mp4`; also support folders such as `BITANIME CLOUD/Anime Name/Season 02/08.mp4`.
- Detect duplicate Drive file IDs and avoid duplicate episodes.
- Use the actual uploaded video quality; do not transcode or reduce resolution. Prefer MP4/H.264 for compatibility when the owner chooses a format, but preserve existing files without conversion.

## 4. Cloud poster and episode interaction

- A normal tap on a Cloud anime poster opens the existing Anime/Season episode sheet.
- A touch-and-hold of about 600 ms on a Cloud poster opens a Season / Poster picker. Show anime already in the app library, their season posters, and a search field to choose another anime.
- Selecting an anime and season reassigns that poster group's Cloud episode mapping inside BitAnime. Sort the episodes and renumber them sequentially when the old numbering does not fit the target season.
- Persist reassignment by stable Drive file ID so it survives Cloud sync and app restart.
- Reassignment is metadata/catalog organization only: do not delete, move, rename, upload again, or rewrite the original Google Drive video files.
- Keep the direct Season-switch action in the open episode sheet as well.
- Preserve these existing episode actions: in-app PLAY, Offline Copy, Permanent Delete from Drive (with confirmation), and Open Page in the anime catalogue.
- A long-press must not accidentally trigger the ordinary poster tap or open the episode sheet behind the picker.

## 5. Hero banner and catalogue

- Keep the classic wide, full-bleed 16:9 Hero banner and its existing slide/controller behavior.
- Preserve the Hero poster/backdrop artwork, title, description, season context, navigation controls, and random/shuffle behavior already present in the source.
- Keep the existing anime catalogue, poster cards, search, genres/categories, Watch Order, weekly/current releases, recently watched, favourites/bookmarks, and detail/season/episode pages.
- Avoid adding unrelated pages, redesigns, or navigation changes during a Cloud-only patch.

## 6. Playback and offline use

- Stream selected Cloud episodes inside BitAnime; do not require a separate external player for ordinary playback.
- Keep playback controls and existing resume/watch-progress behavior.
- Offline Copy is a separate action from stream/play. Show download progress and make downloaded items available offline.
- Deleting an offline copy must not delete its Drive original. Permanent Delete from Drive must require an explicit confirmation.
- Keep episode-to-season mapping correct when opening from a poster, detail page, or Watch Order.

## 7. Upload experience

- Support multi-file/multi-folder upload where the current app already provides it.
- Parse anime title, season and episode automatically; create/use the expected Cloud folder structure; detect duplicates.
- Display live upload percentage, uploaded bytes / total bytes, upload speed, and estimated time remaining.
- Run upload, file scanning, metadata parsing and thumbnail work off the UI thread.
- Avoid rebuilding the entire Cloud screen on every small progress callback. Coalesce progress UI updates (for example, no more than about 4 per second unless an upload completes).

## 8. Performance / smooth scrolling

- Do not run expensive scans, sorting, network calls, disk I/O, image decoding, or upload work on the Android/WebView main UI thread.
- Use lazy poster loading, cached thumbnails, IntersectionObserver/list virtualization, and incremental batches for large lists.
- Retain incremental Cloud poster rendering (about 32 cards per batch) and episode rendering (about 24 rows per batch), with passive scroll listeners and requestAnimationFrame-gated work.
- Avoid whole-document/body subtree MutationObservers, repeated full-grid scans on each scroll event, expensive backdrop blur/shadows on hundreds of poster cards, repeated localStorage writes, and frequent full-screen redraws.
- Use stable image dimensions/aspect ratios to prevent scroll jumps. Keep scrolling and tab switching responsive on mid-range phones such as Redmi 13C.
- Performance claims must be validated on a real device with a large Cloud library; a CI compile alone cannot prove zero lag.

## 9. OTA and update compatibility

- The existing OTA updater is out of scope for this feature request and must remain byte-for-byte/functionally unchanged.
- Do not change its manifest URL, JSON schema, download/install flow, or in-app Settings UI.
- For future authorized releases only: same application ID, same signing certificate, higher versionCode, signed APK, and preserve app data when installing over the previous build.

## 10. Build and verification

- Build through the repository's GitHub Actions workflow using the original source ZIP.
- Verify Android package/version metadata and the existing release signing certificate.
- Run `node --check` on every inline JavaScript block after editing the HTML/JS assets.
- Confirm the video-only filter, Cloud long-press picker, persistent episode remapping, ordinary poster tap, PLAY/Offline/Permanent Delete/Open Page actions, Hero behavior, and incremental rendering markers in CI.
- Keep source ZIP, secrets, signing key, and OAuth configuration untouched.
- Run actual-device tests for: Drive reconnect after Recents swipe-away/reopen; normal poster tap; 600 ms poster hold; target anime/season selection; mapping after app restart and Cloud resync; PLAY; offline copy; permanent-delete confirmation; Hero banner; long scroll with a large Cloud library.

## 11. Copy/paste developer instruction

Use the original source ZIP in this package as the only source of truth. Preserve all existing working features. Implement only the feature explicitly requested in the task. The Cloud long-press action must open a Season/Poster picker after roughly 600 ms; selecting a destination anime and season must persistently reorganize Cloud episode metadata by Drive file ID without changing or deleting Drive files. A normal poster tap must continue to open its episode sheet. Keep the classic full-width Hero banner, video-only Cloud listing, existing Cloud episode actions, existing Google Drive authorization, and existing OTA updater unchanged. Keep long lists incremental and prevent scroll-triggered whole-screen work. Do not claim zero lag until tested on the target Android phone with a large library. Preserve package ID and existing signing identity; never uninstall/reset user data to update the app.
