# BitAnime v177.8 (Build 266)

## Cloud providers
- Google Drive and Telegram open as separate Cloud provider panels.
- Google Drive's existing account, quota, upload queue, and uploaded-anime library remain isolated in the Drive panel.

## Telegram Saved Messages
- Saved video/document files are separated into a Files to organize queue and an Uploaded Anime poster library.
- Explicit mapping to a BitAnime catalogue title is required before a file moves into the poster library.
- Season / Episode, Special / OVA, and Movie mappings are supported, with edit mapping available after saving.
- Anime posters group their episodes into Season, Specials, or Movie tabs.
- Streaming remains cloud-first; Download to phone creates a local offline copy only after confirmation.
- Telegram cloud message deletion and local offline-copy deletion are separate operations.
- Known non-video MIME types and extensions are rejected before send-as-file video fallback detection.

## Release data
- AniList airing schedule paging follows pageInfo.hasNextPage and distinguishes API failure from a verified empty day.
- Trailer IDs are no longer date-labelled using the anime airing date. Undated curated trailers remain in Archive.
- The mobile trailer modal opens at the top with an internal scrollable trailer list.
- Package: com.bitanime.pro
- Version: 177.8
- Version code: 266
