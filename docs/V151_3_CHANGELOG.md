# BitAnime Pro v151.3 (Build 188) Release Notes

- **Fixed Home/Search/Season Cloud Playback:** Anime Detail episode selection now resolves matching private Drive records using normalized anime title, season number, and episode number, then launches the same working native OAuth Drive player used by the Cloud tab.
- **Cloud-aware episode status:** Season `Uploaded` / `No Video` counts, filters, tile states, and the quick episode state now include matching Cloud episodes as well as local/offline Vault entries.
- **Cloud originals stay unchanged:** The player uses the existing `driveFileId` and native `drivePlayEpisode` bridge. It does not copy, move, rename, re-upload, delete, or otherwise modify Drive files/folders. Offline copies remain separate.
- **Preserved v151.2 playback foundation:** Private Drive OAuth bearer-header streaming, Media3/LibVLC playback, Range/seek support, and existing Cloud upload/sync logic are retained.
- **Update identity:** `applicationId` remains `com.bitanime.pro`; `versionName` is `151.3`, `versionCode` is `188`.

## Source-based diagnosis addressed
In v151.2, the Cloud tab used `cloudEpisodes` and `playCloudEpisodeDirect()`, while `playEpisode()` in Home/Search only checked `nativeUriMap` and the local/offline Vault. As a result, a Drive episode could play from the Cloud tab but was treated as “Preview Mode” / “No Video” in Anime Detail. v151.3 connects those two paths without changing the Drive library.
