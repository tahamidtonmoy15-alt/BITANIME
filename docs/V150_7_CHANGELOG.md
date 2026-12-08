# BitAnime Pro v150.7 — Private Google Drive Cloud Sync

## Added
- Android Google Identity authorization on user action using the `drive.file` scope.
- Native multi-select video picker for up to 100 files per batch.
- Filename parsing for `SxxExx`, `Season N Episode N`, and `EP N` naming patterns.
- Private Drive folders: `BitAnime Cloud / Anime / Season NN`.
- Duplicate episode-key detection inside the app-managed Cloud Library.
- Resumable Google Drive upload with 8 MiB chunks, server Range acknowledgement, retry handling, and progress events.
- Cloud Library synchronization and authenticated native Media3 streaming.

## Preserved
- Existing app navigation, local video vault, LibVLC / Media3 player controls, and native OTA updater.
- Existing OTA manifest download, resumable download, SHA-256 verification, signing-certificate check, and Android-confirmed install flow.

## Version
- Application ID: `com.bitanime.pro`
- Version Name: `150.7`
- Version Code: `181`
