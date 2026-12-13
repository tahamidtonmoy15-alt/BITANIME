# BitAnime Pro v152.9 (Build 203)

## Cloud catalog: anime videos only

- Restrict the Cloud episode catalog to recognized video extensions or video MIME types.
- Exclude non-video assets such as JSON/text/subtitle files, images, audio, documents, archives, APKs, and sync metadata.
- Filter common camera, screen-recording, messaging, and editor-generated clip names, plus entries that do not qualify as anime titles.
- These rules hide excluded items from the BitAnime Cloud catalog; they do not delete unrelated files from Google Drive.

## Permanent Cloud Delete

- Harden the delete flow with a Google Drive delete request and a trash fallback when permanent deletion is denied.
- Clear local file metadata caches and persist deleted/hidden Drive IDs so removed entries do not immediately reappear during sync.
- Automatically close the delete confirmation sheet after the completion callback.

## Drive sync, dock, and performance

- Carry forward dual-scope Drive access: request both `drive.file` and `drive.readonly`, use the combined token when authorized, and fall back to `drive.file` when the additional scope is unavailable.
- Recursively discover the `BITANIME CLOUD` folder and its nested folders to find older Drive videos, including files added outside the app; retain app-managed file discovery.
- Retain the Liquid Glass Water dock's dynamic-width sliding pill and spring-based tab movement.
- Continue the zero-lag/performance work: reduce duplicate virtualized scrolling and broad DOM observers, debounce state saves, cap/pause background auto-catalog work, and throttle upload UI broadcasts.
- Use 2 MiB resumable upload chunks and report progress, transfer speed, and ETA from acknowledged Drive chunks rather than local socket writes.
- Preserve the episode handoff reset and Cloud playback/sync improvements.
