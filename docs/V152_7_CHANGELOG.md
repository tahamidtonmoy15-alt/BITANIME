# BitAnime Pro v152.7 (Build 201)

## Cloud video discovery and sync
- Expanded Cloud video matching to include video MIME types and `.mkv`, `.mp4`, `.webm`, `.mov`, `.avi`, and `.m4v` files, plus files marked with the `bitanimeManaged=1` app property.
- Refresh storage-quota information when connecting/reconnecting and before or alongside Cloud sync.
- Exclude JSON, text, subtitle, and user-sync metadata files from the episode catalog.
- Avoid replacing a non-empty local Cloud catalog with an empty automatic-sync response; retain manual-sync feedback for explicit sync actions.
- Trigger missing-poster/catalog recovery when Cloud cards are rendered.

## Navigation and downloads
- Keep the New Episodes showcase visible on Home only, so it does not bleed into Downloads, Cloud, or other tabs.
- Use a fast cached tab-switch path while retaining full refreshes when library data changes.
- Scope download-progress label updates to the exact anime, season, and episode instead of showing another episode's progress.
- Preserve the Liquid Glass dock, Search-close dock restoration, and scroll containment behavior.

## Playback and Cloud organization
- Reset the previous native playback session before starting the next Cloud episode and pause/clear the embedded HTML5 video before handing playback to the native player.
- Retain long-press Cloud poster season reassignment, episode remapping, catalog rebuild/refresh, and automatic poster lookup.
- Keep upload queue rendering throttled with a live ETA countdown and network-acknowledged upload progress.

## Build verification
- Run `node --check` against every non-empty inline script in the packaged `index.html`.
- Build and verify Debug and signed Release APKs, including package/version metadata, signing certificate, and SHA-256 checksums.

**OAuth scope note:** This release workflow deliberately retains the existing `drive.file` scope and does not change Google Cloud OAuth configuration. Files created outside BitAnime or not previously granted to this app may still require explicit access to be granted before they can appear in Cloud.
