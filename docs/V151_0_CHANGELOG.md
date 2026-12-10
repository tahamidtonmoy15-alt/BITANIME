# BitAnime Pro v151.0 (Build 185) Release Notes

- **Dedicated Cloud Tab & Clean Downloads:** Added `Cloud` to the 6-tab bottom dock and removed all Cloud UI from `Downloads`.
- **Native Google Drive Integration (`BitAnimeDriveManager.java`):** Restricted `drive.file` OAuth, bulk upload up to 100 videos with 8 MiB resumable chunks, automatic `Anime / Season / Episode` parsing (`S01E01`, `Season 1 Episode 02`, `EP 03`), duplicate detection, and private Media3 ExoPlayer streaming with OAuth Bearer header.
- **Cloud PLAY Fix:** Tapping `PLAY` directly starts native video playback instead of opening Anime Detail.
- **Zero-Lag Mobile Performance & Hero Banner:** Instagram-style launch animation, exact 16:9 zero-lag Random Hero (10→10 endless rotation), removed duplicate hero controller and idle smoke RAF loop.
- **Catalog & UX Polish:** Searching anime no longer adds them to Watching; all poster corner `✕` buttons aligned top-right; expanded Hindi Dub detection and automatic New Season attachment.
- **Build & OTA Safety:** Same `com.bitanime.pro` application ID and protected GitHub Actions signing secrets; pinned single-source archive check in workflow.
