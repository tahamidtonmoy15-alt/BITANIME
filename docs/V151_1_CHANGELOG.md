# BitAnime Pro v151.1 (Build 186) Release Notes

- **Fixed Google Drive Cloud Playback (`Could not play this file`):** Added a private `127.0.0.1` loopback authenticated streaming proxy inside `BitAnimeDriveManager.java` with automatic HTTP `206` Range seeking and automatic `401` OAuth token refresh. Both Media3 ExoPlayer (HW) and LibVLC (SW / HW+ for MKV, 10-bit HEVC, AC3, and ASS subtitles) can now stream private Google Drive episodes seamlessly.
- **Fixed Network Buffering Watchdog:** Stopped `BitAnimeHybridPlayer.java` from killing online cloud streams after 1.8 seconds while buffering over Wi-Fi/mobile data.
- **Fixed Settings Version Display:** Updated UI version badges from `v150.6 · Build 180` to `v151.1 · Build 186`.
