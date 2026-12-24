# BitAnime Pro v177.0 — Plan + Problem Report

**Owner:** Tahamid Tonmoy
**Date:** 2026-12-24
**Goal:** One perfect BitAnime Pro APK with ZERO problems. Not a rebuild from scratch — the Gemini app, fixed completely.
**Version:** v177.0 / Build 258 (next build after v176.1 / Build 257)

---

# PART 1 — THE PLAN

## 1.1 Which app

Build **the Gemini app** — the app Gemini was building (v175.x lineage). The base is **v175.9 / Build 255**:

- `index.html` — 3,775,904 bytes, SHA-256 `1747c0c9…` (the verified v175.9 final)
- Android wrapper (`android/app/src/main/...`, `MainActivity.java`, `DriveManager`)
- Workflow `.github/workflows/build-apk.yml` (the v175.9 workflow that builds it)

**NOT** the Antigravity v176.x clean rebuild (modular 15-JS-module tree). That rebuild is set aside for this round. The v176.0/v176.1 work is kept as reference only.

## 1.2 The team and the pipeline (in order)

The work flows in this exact order. No step is skipped. No step starts before the previous one finishes.

| Step | Who | What they do |
|------|-----|--------------|
| 1 | **Muse** | Writes this Plan + Report, shares it with Antigravity and Gemini, explains it to both. |
| 2 | **Antigravity** (agent, branch `gemini-v177`) | Takes the v175.9 base code and does the main fix work: applies every fix in Part 2 (PDF problems + new design + named bugs). Produces the fixed code and commits it. |
| 3 | **Gemini** (audit conversation) | Reviews Antigravity's code against this Report. Finds what Antigravity missed or got wrong. Fixes it. Produces the reviewed code. |
| 4 | **Muse** | Takes Gemini's output. Verifies it completely (see §1.5). Fixes any remaining mistake itself. Commits. Triggers the CI build. Verifies the APK. Delivers ONE Release-Signed APK by direct download link. |
| 5 | **User** | Tests the APK on his phone (Redmi 13C). Any new problem he reports goes into the next round. Nothing is called "fixed" until he confirms it on his phone. |

**Why this order:** Antigravity is best at writing a lot of code fast. Gemini is best at auditing against a long problem list. Muse verifies, fixes, builds and delivers. Each one does what it is best at, and each one checks the previous one's work — so no mistake survives to the APK.

## 1.3 Phases

- **Phase 0 — Plan + Report (now).** This document. Shared with Antigravity and Gemini, explained to both, before any code work starts.
- **Phase 1 — Antigravity builds/fixes.** Works on branch `gemini-v177` from the v175.9 base. Applies all of Part 2. Commits when done and reports what changed.
- **Phase 2 — Gemini reviews/fixes.** Reads Antigravity's code + this Report. Audits every problem. Fixes what is missing or wrong. Reports the final code.
- **Phase 3 — Muse verifies (GO / NO-GO).** Full verification (see §1.5). If NO-GO, the exact failures go back for fixing. Repeat until GO. **No build until GO.**
- **Phase 4 — CI build + APK.** Commit to `main`, GitHub Actions build, verify the APK on the VM (version, size, signing, SHA-256), deliver ONE Release-Signed APK by direct mobile download link.
- **Phase 5 — Phone test.** The user tests it. New problems → next round.

## 1.4 Rules that never change

- **Theme:** LIGHT PINK-RED only. BitAnime Rose #FF4081, darker #C2185B, lighter #FF80AB. **NO orange anywhere.**
- **Bottom bar:** Crunchyroll-style flat black bar, fixed in place, never moving, tap-only navigation, NO swipe between tabs, no liquid-glass floating pill, no gap above it, no red line above a tapped item. Order: **Home → Weekly → Download → My List → Cloud.**
- **No lag, ever:** app opens instantly, hero appears immediately, nothing jumps, no poster loads late, bottom-bar taps never lag, no lag in any situation, no matter how many posters (200–300 at start, growing) or cloud videos.
- **Never write a literal `</style>` or `</script>` inside a CSS/JS comment or string** in index.html — the HTML parser treats it as the real closing tag (this broke v2.0 visibly).
- **Static checks do not compile Java — the CI build is the real proof.**
- **Deliver ONE APK only** — the main Release-Signed one. Not the zip, not Debug, not the OTA bundle. Direct mobile download link.
- **Nothing is called fixed until the user has tested it on his phone.**

## 1.5 Verification (Muse, Phase 3) — GO / NO-GO

Before any build, ALL of these must pass:

1. `node --check` passes on all JS (no syntax errors).
2. HTML is balanced (no unclosed tags, no `</style>`/`</script>` inside comments or strings).
3. Zero orange hex codes anywhere in the code.
4. Version is 177.0 / Build 258 everywhere (manifest + in-app).
5. Every problem in Part 2 is fixed — checked one by one against the code, not by claim.
6. The two named bugs are proven fixed by code inspection + runtime test (see §2.4):
   - Detail page scrolls after a poster click.
   - Clicking a poster shows THAT anime (never a different one).
7. Playwright mobile E2E (360×800) passes: open → hero → poster click → detail (Watch Order + gallery + episodes) → episode click → video-only → back. Zero runtime errors.
8. Hero banner: official wide banner, full width, nothing cut, 540 tall, total 720×1001, text below the image — verified against the approved reference.

If any check fails → NO-GO → fix → re-verify. Only GO builds the APK.

---

# PART 2 — THE REPORT: EVERY PROBLEM TO FIX

## 2.1 The PDF problems (v175.5 report, 66 pages, P1–P87 + P88)

Source: `BitAnime-Pro-Problem-Report-v175.5.pdf` (10,440,327 bytes, 66 pages). All 87 problems + P88 must be fixed. Summary by area (full detail is in the PDF):

### A. App open, hero, lag (P1–P14)
- App lags every time it opens; takes too long to start.
- Design breaks sometimes after opening.
- Posters arranged wrong / shuffled wrongly.
- Bottom bar has the same problems.
- Hero: portrait poster squeezed into a narrow vertical strip with black on both sides; title misspelled "Gachihuta" (correct "Gachiakuta"); meta "0 · Action"; tag "FEATURED · 0"; year shows "0".
- Hero order must be: (1) new trending, (2) always very popular, (3) old ones for recommendation — random within each group. Poster quality must be very good (4K premium).
- Hero loading spinner spins when the hero changes.
- Hero header (logo + News/+ /settings/search + status bar) must be redesigned to match the hero — beautiful and premium.
- NO save/bookmark button on the hero — only the single pink CTA.
- Hero episode info design must be better; the YouTube-like ▶ button next to the episode must actually play the trailer (not do nothing).

### B. New Episodes (P15–P31)
- NO "No new episodes" message — every day's episodes must show perfectly, always.
- Contradictory messages: "No new episodes aired today yet" while episode cards show below it; "No new episodes aired in the last 24–48 hours" then "Fetching live AniList airing schedule...".
- Tab order must be: **Today → Yesterday → Tomorrow → All**.
- No duplicate Yesterday/Today/Tomorrow row below.
- Empty/white cards: Trending Now card 3 (Tensei Slime) white/empty, poster never loads; "Chibi Godzilla Raids Again Season 4" card has no poster, only a black card with title + "BITANIME".
- "DARK MACHINE THE ANIMATION" card: portrait poster narrow in the middle, blurred fill on the sides — card not filled, looks broken.
- "Yesterday" section header: green "10:45 PM" in the middle, "Yeste..." cut on the right — layout mess.
- Trending cards load inconsistently (score pill missing on some, present on others).

### C. Trailers & Viral Clips (P30–P45)
- Clicking a trailer takes ~22 seconds of black "Loading In-App HD Clip..." — must load fast.
- Clicking another item in Up Next does nothing — must switch immediately like YouTube.
- The delayed video must also be fixed. Loading animation must be fixed.
- Thumbnails/previews must show in the trailer and viral cards BEFORE clicking — nothing left blank.
- Only the latest and viral anime, nothing else.
- Trailer player header title cut ("The L...").
- Up Next thumbnails arrive ~10s late, blank at first.
- "YouTube PV (HD)" pill arrives ~23s late.
- Trailer modal open, but the page behind it scrolls by itself. Bottom bar hidden while modal is open.
- Home screen double-render/glitch at 0s — All-Time Popular and Trailers & Viral Clips overlap like a ghost.
- Trailers & Viral Clips must work: Today / Official Trailers / Viral Clips tabs, clicking a trailer must actually play/show it, direct from YouTube/Facebook.

### D. Seasonal Releases (P46–P55)
- Seasonal Releases must work better and perfectly.
- Controls (Auto-Add All, Sync All, See All, All Audio, Hindi Dub, Sub Only, All Genres) must be arranged nicely, unnecessary items removed, section made more functional.
- Season pills appear twice (top: 2026/Winter/Spring/Summer/Fall, bottom again: Upcoming/Winter/Spring/Summer/F...) — one thing shown twice, like the New Episodes duplication.
- Trailer pill row: "▶ End..." cut on the right; second season row "F..." pink pill cut.
- Second trailer card thumbnail has "MAI TRA..." big text/watermark; title "Spy"/"Viral" cut.
- "24 titles · 3 Hindi" cut on the right. First trailer card title "The Laid-Off Cheat-Granting M..." cut.

### E. Detail page / poster click (P50–P71) — the biggest problem area
- Clicking any poster from anywhere shows ONLY a loading screen — the detail page does not open properly. This function does not work at all.
- Clicking a poster must go to the DETAIL page, never to the search bar. (Season posters, Trending posters, New Episodes Today posters — all of them.)
- Detail page must open fast and perfectly: **Watch Order FIRST, then Gallery, then the clicked anime's episodes.**
- Gallery pictures must match the clicked season (S3 poster → S3 gallery) and must NOT show while an episode is playing.
- Gallery "S1 · Key Scenes" stuck on "Loading..." for ~6.5s, not one picture arrives — only dark empty boxes with pink borders.
- All seasons' posters must come exactly right, upcoming ones too when present, and the whole page must be very colorful.
- The anime page shows the complete watchlist (S1/S2/S3/Movie/Upcoming) with exact info.
- An episode click plays the video only — no Watch Order and no Gallery, exactly as before.
- My List grid scroll: double-render/glitch at 1s — two layers of cards overlap (design breaks).
- My List filter pill cut on the right ("Fan...").
- Detail page: bottom bar not visible.
- Upcoming titles (e.g. 2027) must show the upcoming poster.

### F. Weekly / Schedule (P58–P61)
- Weekly shows (a) anything he adds himself from any poster, and (b) Hindi-dubbed seasons currently running, arriving automatically, with perfect complete info — no Hindi dub missing; titles not running never appear.
- Weekly Hindi dub runs by weekday (Sat/Sun/Mon/Tue…) with each day's releases.
- Watched episodes auto-mark as watched. "Was done" ones stay.
- Unwatched ones go to End of Season: a season partially watched (some episodes watched, some not) appears in End of Season with the watched/unwatched counts; a fully-watched season does NOT appear there.
- When a season ends (all episodes complete), it moves from Weekly to the End of Season set — except the fully-watched one.
- Day card order is wrong: ALL → MON 21 → YESTERDAY 22 → TODAY 23 (does not match the Today → Yesterday → Tomorrow → All rule).
- Day card 5 cut on the right ("TO..." — probably TOMORROW).
- Dandadan and Solo Leveling show identical info ("S1 · EP 3 of 12" and "2/12 watched") — same values copied, suspicious.
- Weekly hero is card style (rounded, border) — does not match Home hero's full-bleed style.

### G. Hindi Dub (P70–P71)
- Hindi dub content must be perfectly accurate, and the release schedule exactly correct — episodes release once a week.
- Clicking Hindi must show ALL Hindi-dubbed titles currently running/recent — complete, nothing missing, no wrong information.
- The Hindi Dub category shows the count of Hindi-dubbed uploads, and newly arriving Hindi dubs must also appear, none dropped.
- Hindi dub in Weekly must be perfect and complete — new Hindi dubs arriving later must also appear, none dropped; the list keeps going.

### H. Cloud (P72–P80)
- The BitAnime Cloud connect screen must be beautiful/premium.
- His email (the one he adds) shows there with the email's profile picture; when connected, the profile shows a connected mark/badge on top, like Google Drive, so it clearly shows connected.
- Upload Video, scanner and similar actions must be made better and more functional; the design must be improved too.
- Cloud poster/episode permanence: one set must stay permanent forever, from any tab, for ANY poster/season, until he changes it again.
- Episodes uploaded in Cloud that landed on the WRONG poster must be fixable by clicking the CORRECT poster — tapping the right poster moves the episodes there and they stay, surviving any number of app open/close cycles and page deletions. (Bleach 2026 Final Part episodes keep landing on the 2024 poster; moving them to the 2026 poster shows a "Season সেট হয়েছে" toast but reverts after exit/re-enter.)
- Filter pills cut on the right ("Mystery (1)" half, more pills after it).
- Bottom poster grid cards cut at the bottom of the screen — only the top part visible.
- Videos/episodes must play from the app cloud (BitAnime Cloud / Google Drive). Poster click → detail page → if an episode is uploaded, it plays from the cloud, video only.

### I. Search and My List (P88)
- **P88 (Search ×):** the Search screen top-corner × must act as BACK (return to Home, or to the screen search was opened from) — currently it only clears the typed text.
- **P88 (My List ×):** a My List poster × must REMOVE that poster from My List — currently it does nothing and the poster stays.
- **All ×/close buttons must be audited and fixed** (search, My List, detail page, modal, trailer player, filter, dialog…) — check every one yourself and fix whatever similar problems could exist.

### J. Scroll and layout
- Scroll ends at the last text — no trailing black void. (Studio card has a huge black empty space below it — the black void.)
- Scroll-time double-render/glitch — episode card + Studio card overlap in two layers.
- Blue Box episode count mismatch — "S1 · EP 9 of 25" vs "Season 1 · 34 EP".
- "Explore Beyond Your Library" image disappears during scroll, then comes back.
- The Browse by Genre, Quick Collections & Jump To, and Your BitAnime Vault sections must be removed from everywhere in the app.

### K. Loading and posters
- Wherever something loads, proper loading must show — not empty/black, not stuck.
- If a poster is late, the poster's loading (skeleton/shimmer) must show — not an empty black/white card.
- After loading shows, the poster must arrive within a few seconds — never stuck on loading.
- A poster must fit exactly inside its frame — not overflow out of the frame, not smaller than the frame.
- Posters auto-add gradually until every anime is there — slow is fine, automatic is required — and the app must never lag no matter how many posters (200–300 at start, growing) or cloud videos.

## 2.2 The new requirements (2026-12-24, from the user)

### A. Bottom navigation bar
Order: **Home → Weekly → Download → My List → Cloud.** (My List is 4th, Cloud is 5th.)

### B. Home
- Hero banner at the top (the approved one — see §2.3).
- Below the hero, on scroll: New Episodes Today, then Seasonal (Winter, Summer, …) — the features that were there.
- Then 200–300 anime posters. Then more posters auto-add gradually — official posters, automatic.
- Poster click from ANYWHERE (Home, My List, anywhere) → detail page (see §2.2.C).

### C. Detail page — the new design (demo images)
The user gave 4 demo images (Grave of the Fireflies, My Neighbor Totoro, Weathering With You, Spirited Away). **The detail page design must be like those images, for EVERY anime:**

- Big banner/key art at the top, title over it.
- Year | genre | duration | language line.
- Rating (score), writer/director, cast.
- Synopsis.
- Gallery grid (3-column stills from that anime/season).
- A quote line.
- **PLUS, below that design: Watch Order, then Episodes.**
- The whole page must SCROLL (see §2.4.A).

**Detail page order (final):**
1. Demo design (banner, title, info, synopsis, gallery).
2. Watch Order — Season 1, 2, 3, 4, 5… and Upcoming seasons if announced.
3. On entering, **Season 1 is auto-selected** (already clicked).
4. Below: that season's gallery pictures.
5. Below: that season's episodes (episode numbers, same as the old design).
6. Clicking Season 2 / 3 / 4 shows THAT season's gallery + THAT season's episodes, the same way.

**Example (Jujutsu Kaisen):** click the JJK poster → the page looks like the demo design → Watch Order below → Season 1 auto-selected → S1 gallery → S1 episodes. Click Season 2 → S2 gallery → S2 episodes. Click Season 3 → S3 gallery → S3 episodes. Same for every anime.

**Episode click → video only:** when an episode is clicked, the video plays on top and ONLY the episode plays. Below it, NO Watch Order posters and NO gallery images show. This is the same from Home, My List, and everywhere.

**Season poster click:** clicking any season's poster shows that season first (Watch Order + that season's gallery + episodes).

### D. Weekly
- A **Manage** option. Clicking it shows more features (like the old app had).
- Weekly shows only what HE adds himself, by weekday (Saturday, Sunday, …).
- Nothing comes to My List automatically; only what he adds comes to Weekly.

### E. My List
- The old system stays: which one he completed, which one he did not complete, and which one he will watch.

### F. Search
- Search must work properly when he goes to Search. (Fast, correct results, no lag.)

### G. No lag, anywhere
- App opens with no lag. No lag while using it, in any part, in any situation.
- Look at the code carefully: WHY does it lag? WHY are the old problems still there? Fix the root causes, do not just patch the symptoms.

### H. Bleach + Cloud
- Bleach 2026 Final Part episodes must stay on the 2026 poster (anilistId 185874, 10 episodes, FINISHED) — NOT the 2024 poster — even after Cloud is connected, after app open/close cycles, and after page deletions.

## 2.3 Hero banner — the approved design (final)

The user selected and approved this design. It must be exactly this, every time, for every anime:

- **Official wide banner** (the anime's official promotional key visual / banner, like AniList's official banner field). Never fan art, never game art.
- **Full width, nothing cut.** When a poster is enlarged, parts must NOT get cut off (not just a hand, a foot, or just a head).
- Where no wide banner exists: show the full poster uncropped with a **blurred fill of its own colours** behind it instead of black bars. Never black bars on the sides.
- **Banner 540 tall, total hero 720×1001** on a 720-wide screen (the approved Jujutsu Kaisen size).
- **Text always BELOW the image.** NOT full screen.
- Same format and same size every time the hero appears.
- Content below the banner (in order): TRENDING pill → title → score/episodes/Hindi-Dub chips → genre line → synopsis (2 lines) → single pink "▶ Start Watching E1" button + round trailer button → pink progress bar.
- NO save/bookmark button on the hero — only the single pink CTA.
- Hero order: new trending → always-popular → old ones; random within each group. Poster quality very good (4K premium).

## 2.4 The two named bugs — must NEVER happen again

### Bug 1 — Detail page does not scroll after a poster click
- **What happened:** after clicking a poster, the detail page would not scroll down. The design was wrong, and scrolling did not work.
- **Fix required:** the detail page MUST scroll fully — Watch Order, gallery, episodes, everything reachable by scrolling. Verify by Playwright: poster click → scroll to the bottom of the detail page → all sections present and reachable.
- **Root cause to check:** the detail container's height/overflow, nested scroll containers, a fixed-height wrapper, or a scroll listener that blocks the gesture. Find it and fix it at the root.

### Bug 2 — Wrong poster / wrong anime shows after a poster click
- **What happened:** he clicked the Jujutsu Kaisen poster and suddenly the Solo Leveling poster/content showed inside. Wrong things kept coming.
- **Fix required:** clicking a poster must ALWAYS open THAT anime's detail page — the correct title, correct poster, correct gallery, correct episodes. Never a different anime.
- **Root cause to check:** a shared/stale state variable, an index that points at the wrong item after the list re-renders, a tap handler that reads the wrong card, or an async load that overwrites the detail with a later-arriving item. Find it and fix it at the root. Add a guard: the detail page must verify the opened anime's id matches the clicked poster's id before painting anything.

### Also prevent
- Images loading with heavy lag after a poster click (the last time the design was wrong, scrolling did not work, AND images came with a lot of lag). All three must be fixed together.
- Any other mistake that could happen — check for it yourself and prevent it. Do not wait for the user to report it.

---

# How to use this document

- **Antigravity:** read this whole document. Work on branch `gemini-v177` from the v175.9 base. Fix every item in Part 2. Commit and report what changed, per item.
- **Gemini:** read this whole document. Audit Antigravity's code against it, item by item. Fix what is missing or wrong. Report the final code.
- **Muse:** verify per §1.5. Fix what remains. Build and deliver the APK.

**Nothing in this document is optional. Every item must be done. If any item cannot be done, say so explicitly — do not silently skip it.**
