# BitAnime Pro v152.2 (Build 196)

## Playback and episode switching

- Adds the `prepareForNewEpisode(title)` reset path so the previous episode's ExoPlayer and LibVLC engines are released immediately when a new Cloud episode is selected.
- Clears old playback watchdog/progress callbacks, resets the displayed position and duration, updates the selected title, and shows the loading state before the new stream begins.
- Adds a dedicated `streamPrepPool` and monotonic `AtomicLong playRequestSeq` in the Drive manager. A stale stream-preparation result is discarded instead of being delivered after a newer episode request.
- Pauses and clears the HTML5 `inAppVideo` source before handing Cloud playback to the native player.
- Adds a fast ExoPlayer buffer profile and adjusts the Cloud black-screen watchdog. The video surface is configured to retain its content across player reset.

## Cloud upload and download experience

- Removes the top floating Cloud upload pill and duplicate active-download banner.
- Reworks the Cloud upload queue into an overall count/percentage header, a cyan-to-emerald progress fill, and per-anime grouped rows.
- Shows grouped episode counts, uploaded bytes versus total bytes, upload speed, ETA, and clearer completed/queued/error states without repeating the anime title for every episode.
- Scopes the detail-page download progress label to the currently selected anime, season, and episode.
- Keeps the queue snapshot available in local storage for the existing Cloud queue UI to restore.

## Cloud library artwork

- Detects Cloud anime group cards with missing artwork and queries AniList for matching anime metadata and cover art.
- Adds the recovered artwork and available metadata to the library, persists the updated state, and refreshes the Cloud section.

## Trailers, Daily Releases, and notifications

- Adds a daily AniList fetch for currently releasing/upcoming anime with official YouTube trailers, caches the results by date, and combines them with the rotating official-trailer and viral-clip lists.
- Filters TV_SHORT, MUSIC, MANGA, and low-popularity filler from the Daily Releases notification feed.
- Adds a per-card `✕` control to notification cards, remembers dismissed cards locally, and adds smooth slide-out removal.
- Adds a two-row notification header layout and a short smooth spin state on Sync buttons. A manually requested Cloud sync is the only path that shows the startup-style “Cloud Synced” toast.

## First-paint layout, Hero, and navigation

- Injects first-paint CSS in `<head>` to establish the six-tab dock and full-bleed 16:9 Hero stage before the page finishes rendering.
- Locks the Hero to a uniform 16:9 layout, restores the intended Hero image when layout attributes drift, exposes the current Hero index, and self-heals Random Hero advancement while respecting hidden tabs, open modals, and recent user interaction.
- Removes Hero dash/dot indicators and the `Skip +85s` control.
- Removes the top floating upload pill from the page markup and styling.
- Refines the bottom navigation as an auto-fit liquid-glass pill so all six tabs remain within the dock width.
- Hides the footer on the Cloud and Downloads tabs and preserves mini-player clearance.

## Scrolling and responsive polish

- Applies layout containment, content-visibility, touch scrolling, and reduced backdrop/shadow/transition work to Trailers & Viral Clips and Seasonal Releases sections to target smoother mobile scrolling.
- Keeps below-player controls horizontally scrollable instead of allowing them to clip.
- Retains the Android 15 Search keyboard/window-inset adjustment and the elevated, solid delete-confirmation modal styling.

## Build and verification

- Application ID: `com.bitanime.pro`
- Version Name: `152.2`
- Version Code: `196`
- Source archive: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (used by the workflow; this commit does not modify the ZIP).
- The workflow runs `node --check` against every non-empty inline `<script>` block in the packaged `index.html`, then builds and verifies Debug and signed Release APKs.
- Release signing uses the existing GitHub Actions secrets/keystore. The CI log prints the signer certificate SHA-1 for comparison with the expected existing certificate. This update does not create or replace secrets or signing material.
- A CI build passing does not replace hands-on playback, upload, scrolling, and notification tests on the target Android device.
