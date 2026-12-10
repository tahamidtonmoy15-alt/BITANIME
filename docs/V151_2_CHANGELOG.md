# BitAnime Pro v151.2 (Build 187) Release Notes

- **Fixed Google Drive Cloud Playback (`Could not play this file`):** Hardened the private `127.0.0.1` loopback OAuth proxy in `BitAnimeDriveManager.java` with explicit cross-host redirect handling (`googleapis.com` → `googleusercontent.com`), `acknowledgeAbuse=true`, `fileSizeCache` for exact `Content-Length`, `TCP_NODELAY`, HTTP `206` Range seeking, and `401` token refresh — works in both ExoPlayer (HW) and LibVLC (SW / HW+).
- **Fixed Java Compilation Error:** Fixed `blackScreenWatchdog` self-reference in `BitAnimeHybridPlayer.java` using `new Runnable()` and gave cloud streams a 15-second buffer window before SW fallback.
- **Zero-Lag Mobile Engine (Redmi 13C / Android WebView):** Disabled offscreen WebView pre-rasterization & redundant FBO layer in `MainActivity.java`, stopped 95-second background Auto-Catalog freezes by default, removed all mobile scroll-frame `backdrop-filter` / `will-change` / heavy card shadows, and enabled `content-visibility: auto` + async image decoding.
- **Version Display Updated:** Settings now accurately shows `BitAnime.pro v151.2 · Build 187`.
