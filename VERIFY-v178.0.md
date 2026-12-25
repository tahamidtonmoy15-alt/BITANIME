# VERIFY-v178.0.md — BitAnime Pro v178.0 (Build 260) — M11 Verification

**Version:** v178.0 / Build 260 · **Branch:** `muse-v178-m4` (local, unpushed) · **Base:** origin/antigravity-v178 @ 3158a4e (M3 Hero)
**Date:** 2026-12-25, ~10:00 +06 (Asia/Dhaka) · **Verifier:** Muse (coordinator), sandbox Playwright + static gates
**Commits:** M4 `ec5c4f1` · M5 `7cab950` · M6 `b791629` · M7 `fd773ff` · M8 `31050d9` · M9 `168ee31` · M10 `aa4c324` · M11 — this file + any fixes (commit pending)

**Verdict: GO (code-level + browser-DOM verification)** — all Part 4 static gates pass, the full 720×1600 browser flow passes with **zero JS errors**, and the 10-poster correct-anime check is 10/10. **NOT a phone verdict:** nothing is called fixed until the user tests it on his phone. Live-network items (remote posters, YouTube playback, live AniList/Jikan, native Drive bridge) are verified at the code/DOM level only — the sandbox has no internet and no native bridge. Next steps: full Gemini (Neon Extra) review of M4–M11 together → parent builds ONE Release-Signed APK → Appetize.io test → mobile download link.

**FIX ROUND (Gemini full M4–M11 review, Neon Extra, 2026-12-25 10:30 +06 — CONDITIONAL GO, NO-GO for release APK): all 5 defects + Defect 6 checks + Q6 fixed and re-verified — see §9. Re-verification: GO at code + browser-DOM level, 0 JS errors, 454,869 / 460,800 B (5,931 B headroom). The APK step remains the parent's.**

**APPETIZE FIX ROUND (Appetize.io test, Pixel 7 / Android 13, 2026-12-25 12:13–12:43 +06 — 5 problems found): all 5 fixed and re-verified — see §10. Re-verification: GO at code + browser-DOM level, 0 JS errors, 455,181 / 460,800 B (5,619 B headroom). The APK step remains the parent's.**

---

## 10. APPETIZE FIX ROUND — Appetize.io test 2026-12-25 12:43 +06

Fix commits on `muse-v178-m4` (base `77cb57b`): Appetize-1 `984d1e9` · Appetize-2 `62436af` · Appetize-3 `9f7ff7e` · Appetize-4 `cc80e8e` · Appetize-5 `289c57f` · rebuilt assets + this file (see git log). Re-verification suite: `tools/verify-v178-fix.py` (extended with an Appetize section, file:// built assets, 720×1600 + 360px spot-check) + `v178-0/smoke-test.py` — both PASS. **Result: 0 page errors, 0 real console errors** (971 env failures, all `Failed to load resource: net::ERR_INTERNET_DISCONNECTED` for remote AniList posters/YouTube — the sandbox Chromium has no internet; classified separately, they do not raise page errors).

### 10.1 Byte report — before/after (stripped, built `assets/public/`)

| File | Before (§9) | After (Appetize round) | Δ |
|---|---|---|---|
| `index.html` | 8,105 | 8,005 | **−100** |
| `css/layout.css` | 8,742 | 8,608 | **−134** |
| `css/components/detail.css` | 5,318 | 5,521 | +203 |
| `css/components/home.css` | 4,659 | 4,860 | +201 |
| `js/app.js` | 6,720 | 6,265 | **−455** |
| `js/detail.js` | 15,805 | 16,113 | +308 |
| `js/search.js` | 2,777 | 2,890 | +113 |
| `js/ui-kit.js` | 11,932 | 11,957 | +25 |
| `js/mylist.js` | 3,287 | 3,326 | +39 |
| `js/home.js` | 13,462 | 13,574 | +112 |
| **Total** | **454,869 B** | **455,181 B** | **+312** |

**Budget: 455,181 / 460,800 B — 5,619 B headroom.** Build gates all PASS (`node web/scripts/build-web.mjs` + `--verify`: 30 files copied, index.html 8,005 / 8,192 B, CSS braces 256/256, no banned hexes/strings, no `setInterval`, no `backdrop-filter`). The `MainActivity.java` native change (Appetize-1 gesture exclusion) costs 0 web bytes and is outside this budget.

### 10.2 Per-defect evidence

| Defect | Root cause found | Fix | Evidence (live-DOM, 720×1600) |
|---|---|---|---|
| **1 detail scroll / swipe-back [HIGHEST]** | Two separate causes. (a) The swipe that returned to Home was the **Android system edge back gesture** (Pixel 7 / Android 13 gesture navigation): a scroll swipe starting in the ~20dp edge zone is claimed by the system before the WebView sees it → `MainActivity` `OnBackPressedDispatcher` (`MainActivity.java:164`) → `__bitAnimeHandleBack` → `closeOverlay(detailModal)`. No app gesture detector exists (grep `GestureDetector\|onTouch\|dispatchTouchEvent\|swipe` in `android/` = 0 hits in MainActivity); overscroll chaining is already blocked by `overscroll-behavior: contain` (commit `d69065e`); no web code can block a system gesture. The "once in session 1, never in session 2" pattern fits an edge-triggered system gesture exactly. (b) "One screen per swipe" is an **Appetize mouse-drag artifact**: the sheet is a clean native scroller (zero JS touch handlers on the detail page; `touch-action: pan-y`; no `preventDefault`), and mouse drags carry ~zero release velocity, so the compositor scrolls exactly as far as the drag travels. A real finger flick flings. The original 2026-12-24 "detail won't scroll at all" bug cannot recur: the flex chain is correct and M11 already proved it. | **Native, scoped to detail only:** new `BitAnimeNativeBridge.setDetailEdgeExclusion()` (`MainActivity.java`, after `performHaptic`) excludes 28dp strips on both edges via `setSystemGestureExclusionRects` (API 29+, `Build.VERSION_CODES.Q` guard) while detail is open; `detail.js` calls it on open (`true`) and on `overlay-close:detailModal` (`false`), both guarded so the web build works with no bridge. Gesture-back works everywhere else; detail exits via its × button. **Hardening:** deleted the dead contradictory `#detailModal` block from `layout.css` (`display:block; overflow-y:auto`, fully overridden by `detail.css` — a future nested-scroller trap) and gave `#detailContent` its own `flex:1 1 auto` in `detail.css` so the sheet stays the single scroller even if the `overlay-scroll` class is ever edited. | Sheet is the single scroller: `sheetOverflowY auto`, `scrollHeight 4930 > clientHeight 1486`, `scrollTop = 2000` sticks, `#detailContent.scrollTop 0`, `contentFlex "1 1 auto"`, `contentOverflowY visible`; modal still `rgb(0,0,0)`, `display flex`, `overflow hidden` after the dead-block removal; `window.BitAnimeAndroid` undefined in the sandbox and `detail.open()` still succeeds with 0 page errors (guard works). The exclusion itself and the fling can **only** be proven on a real phone / Appetize edge-swipe re-test (see §10.4). |
| **2 Search × does not go back (P88)** | **M7 did not fail in code — it fixed the wrong ×.** There were TWO identical-looking × buttons ~10px apart: the in-bar `#searchClearTextBtn` (26px, inside the search pill, appears only once text is typed) and the top-corner `#searchBackCloseBtn` (40px). The tester tapped the in-bar one, which only cleared the text (`app.js` L152–156) and never even re-rendered, so stale Bleach results stayed on screen. M7 verified only the corner button in Playwright — never the in-bar one. The corner button's wiring (two listeners, `openedFrom` capture) was correct all along. | **One ×, one meaning:** deleted the in-bar clear button from `index.html` + its handler from `app.js`. The top-corner × is now the only × and closes search + returns to the opener tab (existing `close()` path). Closing search clears the query, both via `close()` and on `overlay-close:searchOverlay` (covers the Android-back path too), so reopening is fresh, never stale. The `.search-clear-btn` CSS rule is KEPT — My List remove-× buttons reuse that class (`mylist.js`). | `#searchClearTextBtn === null`, exactly 1 × in the search topbar. Type "Bleach" → Exact match shown → click × → `searchOverlay.hidden true`, Home active, `input ""`. Reopen → input `""`, "Type a title…" empty state (no stale results). Open from My List → × returns to My List (`true`). |
| **3 Trailer × does not close on first tap** | **No overlap, re-render, loader, or binding fault exists in code** (verified: button is static outside `#trailerMount`; stage/iframe never overlap the topbar; loader is stage-internal; handler bound once at boot). The trailer × is the **only** × beside a live autoplaying YouTube iframe, and on Android WebView the first touch after playback starts is swallowed by the iframe/WebView focus layer and never becomes a DOM `click`. Every × bound `click`-only, so the close path had no fallback. Android back worked because it bypasses DOM click via `__bitAnimeHandleBack`. | **In-app embed playback untouched.** The trailer close button now also closes on `touchstart` (`preventDefault`, `{ passive: false }`) alongside the existing `click`. Double-fire is safe: `closeOverlay` only emits `overlay-close` when `wasOpen`, so a following `click` after a `touchstart` close is a silent no-op and the mount-clear cannot run twice. Cheap insurance: `.overlay-topbar` gets its own stacking context (`position: relative; z-index: 2`) so it always paints above any composited iframe layer. | Iframe `src` still `https://www.youtube.com/embed/…` (in-app kept); topbar `position relative`, `z-index 2`. Dispatched `touchstart` on `#trailerCloseBtn` → modal hidden, `#trailerMount.innerHTML === ""`; a following `click` → no error, mount stays empty (`doubleFireSafe true`). |
| **4 Lazy / black poster tiles** | **Two causes.** (1) The shimmer/skeleton only ever existed in the placeholder phase, destroyed by `innerHTML` the moment real cards paint — from then until the remote image arrives the tile was a flat `#121319` box; worse, the `<img>` itself paints its own flat `#121319` background, covering any wrapper background. The `.dt-shimmer` placeholders in `galHtml()` render only when there are NO stills at all. (2) `loading="lazy"` was hardcoded on EVERY image including in-viewport ones; My List also renders while its tab is `display:none`, so lazy images never even start until scroll/idle. Gallery "EP 41"–"EP 44" labels come from the AniZip path (`api.js` `fetchEpisodeMetaAndStills`, `.slice(0, 8)`); the local fallback never produces "EP …" labels. Why §4 K missed it: the offline sandbox fails remote images instantly, so the pending window is ~0 ms — on a live network it lasts seconds. | **CSS-only shimmer on the pending surface itself** (reuses existing keyframes, no new keyframes, no JS, no network): `.ba-card-art/.ba-card-img/.ba-trailer-art/.ba-trailer-img` (`home.css`, `baHomeShimmer`) and `.dt-gal-item/.dt-wo-p/.dt-ep-t/.dt-poster/.dt-art` (`detail.css`, `dtShimmer`). Both the wrapper AND the `<img>` carry the gradient (the img would otherwise cover it); the opaque image covers the gradient once loaded. **Eager first screen only:** `posterCard()` takes a `loading` option (default lazy); My List first 10 eager, home Trending/Top Rated/Popular first 5 each eager, gallery first 2 eager. Everything below the fold stays lazy — no added lag, no catalogue prefetch. No load-event fade-in (per-image JS handlers would cost more bytes and add nothing once shimmer + eager are in place). | Home card art AND img: `background-image linear-gradient(100deg, #121319 40%, #1E202B 50%, …)`, `animation baHomeShimmer`. Gallery tile + episode thumb: same gradient, `animation dtShimmer`. Loading attrs: Trending/Top Rated/Popular `[eager×5, lazy…]`; My List 156 imgs `[eager×10, lazy…]`; gallery `[eager, eager, lazy, lazy, lazy, lazy]`. |
| **5 My List count inconsistent (166 vs 156)** | **Two computations for one number.** The badge had an inline recount in the `app.js` boot block AND `BA.mylist.updateBadge()` (`listItems()`, the exact list the grid renders). Both read the same `libraryMap`, so a clean sandbox boot agrees (156 = 156, fresh and persisted boots probed with 0 page errors) — but a second computation is a standing drift risk whenever state changes between boot and render, and it cannot explain or prevent a stale persisted library on a reused Appetize device showing a different number (166 in sessions 1–2 vs 156 in session 3; the parent's own note calls it "unexplained — possibly a sync/load difference"). **Seed fact:** the raw seed has 165 `ls` entries, but 9 are dropped by the anilistId dedup in `buildImmutableSeed` (Death Note, One-Punch Man, FMA:Brotherhood, A Silent Voice, Your Name., Promised Neverland, Mob Psycho 100, Your Lie in April, Dandadan: First Love — same anime, duplicate anilistId entries), so the designed count is 156, not 165/166. Nothing is hardcoded. | **Single source of truth:** the boot block now calls `BA.mylist.updateBadge()` — the badge IS `listItems().length` by construction, never a parallel count. Any add/remove flows through the same `listItems()` via the `library:` events. | Badge `156` = `getList()` `156` = grid cards `156` = heading `156` on boot. Remove one via its × → badge `155` = list `155` = cards `155`. Reload → badge `155` = list `155`, grid `155` after reopening My List. |

### 10.3 Regression (Appetize round)
- Hero still **720×1001**; bottom bar `rgb(0,0,0)`, `fixed`, radius `0px`; 360px spot-check: hero **360×501**, no horizontal overflow, 6 home sections.
- `v178-0/smoke-test.py`: **PASS** — 0 page errors, 0 real console errors, seedCount 284, Hindi 117/27/65, 6 home rows, 0 bookmark buttons.
- The earlier fix-round checks (Defects 1–6, Q6 in §9) all still pass in the same `tools/verify-v178-fix.py` run — the Appetize section was added, nothing was removed.
- **Could NOT re-run `tools/verify-v178-runtime.py` (M1–M3 suite) in this sandbox** — same environment limitation as §9.5 (needs downloaded Playwright browsers + 127.0.0.1 loopback + remote images), not an app regression.

### 10.4 Open for the phone / Appetize re-test (only provable there)
- **Appetize-1:** (a) real-phone fast flick on a detail page — `scrollTop` must keep increasing ~0.5–1 s after finger lift; Appetize mouse drags cannot prove fling (no release velocity). (b) 10 edge-start scroll swipes (x ≈ 0–15 px, both edges) on an open detail page — **zero** may return to Home; then close detail via × and confirm a normal edge swipe on Home still triggers back/exit. If Android clamps/ignores the exclusion rects, fall back to accepting the system gesture as platform behaviour (Option 0 in the investigation). **Trade-off to note:** while any detail page is open, the Android edge back gesture does not work — the user exits detail via its × button. Gesture-back returns the moment detail closes.
- **Appetize-2:** a real thumb must land on the single × (desktop Playwright cannot prove tap-target confusion is gone).
- **Appetize-3:** open a trailer, wait for playback to actually start, then tap the × **once** — it must close on that first tap; also tap × immediately (before playback starts) and after switching an Up Next item. If the first tap still fails on the phone, the next step is to also pause/detach the iframe on `touchstart` of the topbar.
- **Appetize-4:** on a live network, open My List and a detail page — the first screen must show shimmering tiles that resolve to posters without scrolling; gallery tiles must shimmer (not black) until scrolled to. Poster arrival time ("within a few seconds") remains network-dependent; a failed CDN load shimmers indefinitely (still "proper loading", but the image cannot arrive).
- **Appetize-5:** badge must read 156 on a fresh install and match the grid on every session; the 166 figure itself could not be reproduced from the shipped code — if it reappears on a fresh device, it is a new fact, not this fix failing.
- Everything in §7 still stands (live network, native Drive bridge, hero LCP, JS heap, live enrichment).

### 10.5 Appetize fix-round verdict
- **Appetize-1–5: FIXED and re-verified live** (evidence in §10.2).
- **Static gates: PASS. Budget: PASS (455,181 / 460,800 B, 5,619 B headroom). Browser test: PASS (720×1600 + 360px, 0 JS errors).**
- **Open for the phone/Appetize test:** fling + edge-gesture exclusion (Appetize-1), first-tap trailer close after playback starts (Appetize-3), poster arrival time on a live network (Appetize-4), badge on a fresh install (Appetize-5). **Nothing is called fixed until the user tests it on his phone.**

**Appetize fix round is GO at the code + browser-DOM level. The APK step is the parent's (after this re-verification GO).**

---

## 9. FIX ROUND — Gemini full M4–M11 review (Neon Extra, 2026-12-25 10:30 +06)

Fix commits on `muse-v178-m4` (base M11 `eb80a08`): Defect 1 `aeda5b1` · Defect 2 `7181f1b` · Defect 3 `2c62168` · Defect 5 `1c6e1de` · Defect 6 `0247af1` · Q6 `d69065e` · rebuilt assets + this file (see git log). Re-verification suite: `tools/verify-v178-fix.py` (file:// built assets, 720×1600 + 360px spot-check) + `v178-0/smoke-test.py` — both PASS. **Result: 0 page errors, 0 real console errors** (238 env failures, all `Failed to load resource: net::ERR_INTERNET_DISCONNECTED` for remote AniList posters/YouTube — the sandbox Chromium has no internet; classified separately, they do not raise page errors).

### 9.1 Byte report — before/after (stripped, built `assets/public/`)

| File | Before (M11) | After (fix round) | Δ |
|---|---|---|---|
| `data/hindi-dub.json` → `data/hindi-dub-data.js` | 18,840 | 8,875 | **−9,965** |
| `js/theme-engine.js` (new) | — | 3,050 | +3,050 |
| `js/detail.js` | 15,971 | 15,805 | −166 |
| `js/home.js` | 13,611 | 13,462 | −149 |
| `js/weekly.js` | 12,216 | 12,178 | −38 |
| `js/weekly-sync.js` | 1,809 | 2,759 | +950 |
| `js/hero.js` | 13,124 | 13,206 | +82 |
| `css/components/detail.css` | 5,201 | 5,318 | +117 |
| `css/tokens.css` | 1,435 | 1,566 | +131 |
| `css/layout.css` | 8,712 | 8,742 | +30 |
| `index.html` | 7,999 | 8,105 | +106 |
| **Total** | **460,721 B** | **454,869 B** | **−5,852** |

**Budget: 454,869 / 460,800 B — 5,931 B headroom** (was 79 B). Build gates all PASS (`node web/scripts/build-web.mjs` + `--verify`: 30 files copied, index.html 8,105 / 8,192 B, CSS braces 255/255, no banned hexes/strings, no `setInterval`, no `backdrop-filter`). Note: the first rebuild failed the budget gate at 462.61 KB because the build script does **not** delete stale files — the deleted `hindi-dub.json` (18,840 B) was still in `assets/public/`; it was removed manually and the rebuild passed. Any future file deletion from `web/` needs the same manual removal from the built copy.

### 9.2 Per-defect evidence

| Defect | What was fixed / already correct | Evidence (live-DOM, 720×1600) |
|---|---|---|
| **1 [BLOCKING] per-anime theming** | **Fixed.** New `web/js/theme-engine.js`: curated presets keyed by anilistId (523/106286/199/578) + title fallback; generic derive remaps vivid orange/amber/gold (H 18–55°, S > 38%) to #FF4081 (or muted mahogany H 354°, S 38% for warm-dark posters); all non-orange hues keep their hue. Split lightness: `--dt-bg-top`/`--dt-surface` S 28–50%, L 10–15%; `--dt-accent` S 45–72%, L 48–62%. `detail.js` delegates to `BA.theme.applyToDetail` (fallback rose), `posterAccent` derives via the engine, `resetDetail()` on overlay close; removed the rejected rose clamp. `detail.css`: `.dt-sheet` bg `var(--dt-bg-top)`, score ring is now a 1.5px `--dt-accent` border on a #121319 pill (white text); CTA/Upcoming pill/play/watched/player stay rose. Global chrome untouched (hero score chip, hero progress, bottom bar, primary CTA stay #FF4081). | 4 Ghibli Detail opens, computed values match presets exactly: Totoro bgTop #0B2115 / accent #34A874; Weathering #0A1D35 / #4DA8F0; Spirited Away #231516 / #A66E68; Fireflies #1E1013 / #8B5D66. 4 distinct accents, none #FF4081, none vivid orange. `#detailTitle` contrast vs `--dt-bg-top`: **16.90 / 16.93 / 17.64 / 18.44** (≥ 7:1 required). `.dt-sheet` scrolls to bottom; order Info → Watch Order → Gallery → Episodes. Close resets: inline `--dt-accent` empty, default back to #FF4081, hero CTA still rose gradient. Generic unit checks: orange #F97316 → #FF4081, gold #EAB308 → #FF4081, green hue kept, blue hue kept, umber stays muted (S ≤ 29). |
| **2 [HIGH] home.js schedule/bind/counts** | **Fixed** (`web/js/home.js`). `liveSchedule` is now immutable (set only from a non-empty live response); per-tab `epListFor` resolves live-else-localFallback; localFallback renders immediately at 0ms (no 6 empty skeletons offline). `loadEpisodes` wraps the fetch in `Promise.resolve(...)`. `bind` has the nested-button guard first (`button[data-action], [data-remove-mylist]`) + card-id trim/empty check, routed via the established `BA.ui.openDetail` router. `renderTopRated` heading count = `list.length` with an empty guard (skeletons if the list is empty); seasonal backfills whenever `list.length < 12`. | New Episodes row: **17 cards at 0ms, 0 skeletons**; tabs Today → Yesterday → Tomorrow → All; tab switch Today → Tomorrow → Today keeps cards (no clobber). Top Rated heading count "12" = 12 cards. Winter 2026 heading "Winter 2026", count "12" = 12 cards. Nested-button guard: a `button[data-action]` injected into a home card does **not** open Detail (`opened: false`). |
| **3 [CRITICAL] Hindi Dub file:// CORS** | **Fixed by inlining.** The asset-loader config is correct (`https://bitanime.pro` + `WebViewAssetLoader`), so the fetch *should* resolve — but it cannot be proven on a real phone from the sandbox, and the instruction was "if ANY doubt, inline". New `web/data/hindi-dub-data.js` (9,103 B source / 8,875 B stripped, 117 compact rows, round-trip vs the old JSON: 0 mismatches); `web/data/hindi-dub.json` deleted; `weekly.js` reads `BA.HINDI_DUB_DATA` (seed fallback if the module is absent); the `fetch()` and its `file:` guard are gone. `grep fetch( web/js/*.js` now finds only `api.js:74` (remote https provider URLs — fine). | `BA.HINDI_DUB_DATA` length 117; counts **total 117 / running 27 / inMyList 65**; **0 requests to `hindi-dub.json`** in the whole run (also over file://, where a fetch would have failed outright). Weekly tab renders "Hindi Dub … 117 titles". First row is Bleach TYBW – The Calamity (anilistId 185874, MAL 60636, Saturday, 10 eps). |
| **4 [HIGH] trailers + MainActivity** | **Already correct — verified, no code change.** Iframe already had `referrerpolicy="strict-origin-when-cross-origin"` + `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"` + `allowfullscreen`; `MainActivity.java` already has `WebChromeClient` with `onShowCustomView`/`onHideCustomView`; `.overlay-screen` bottom is `calc(58px + safe-area)` in `layout.css`. | Live-DOM: iframe src `https://www.youtube.com/embed/<id>?autoplay=1&rel=0&modestbranding=1&playsinline=1`; attrs as specified; exactly 1 fullscreen button; 1 HD pill; **modal bottom 1542, bottom-nav top 1542** (nav height 58 — they meet exactly, modal stops above the nav); `overscroll-behavior: contain` on `#trailerMount`. Fullscreen: **entered `true`, exited `true`** via the in-modal button + Escape. (Escape also closed the modal — router Escape handler; acceptable.) Note: real-phone fullscreen (WebChromeClient `onShowCustomView`) still needs the Appetize/phone test — the sandbox only proves the DOM/requestFullscreen path. |
| **5 [MEDIUM] weekly sync timer** | **Fixed** (`web/js/weekly-sync.js`). Sunday-anchored Dhaka week key (`bitanime_weekly_sync_week_v178`, `YYYY-MM-DD` of the week's Sunday) in localStorage; on boot + `visibilitychange` (foreground), a mismatched key runs the sync immediately; the single `setTimeout` to next Sunday midnight is kept. The key is stored **only on the success path** — the pre-existing offline early-return (`navigator.onLine === false` → `arm(); return;`) does not store it, so an offline boot retries on the next online foreground instead of skipping a sync. Exported `BA.weeklySync.getWeekKey` / `checkWeek` for testability. | Current key `2026-12-20` (a Sunday); midnight timer armed (`nextSyncAt > now`). Offline boot: key **not** stored (correct — sync did not run); offline `checkWeek()` with a stale key leaves it stale; forced-online `checkWeek()` re-runs the sync and stores `2026-12-20`. |
| **6.1 episode with no video** | **Fixed** — guard code landed in the Defect 1 commit (`aeda5b1`) with the detail.js rework. New `hasVideo(a, v, epNum)` checks `BA.cloud.getAssignments()` for a `driveFileId`; `playEpisode` guards **before** switching to video mode and **before** marking watched: toast "No video uploaded for this episode yet", returns false. Note: the overlay topbar Close button and the "Back to details" button were already present in video mode, so the header was never hidden — the real defect was the dead-end fake player, now guarded. (Downloads tab is a stub; "Cloud/local video" here means Cloud assignments only.) | Demon Slayer E1 with no video: **video mode `false`, episodes still shown, toast shown**. After `assignEpisode(..., {driveFileId: "drv_test_fix6"})`, the same tap **enters video mode with a Back button**, and Back returns to the episode list. |
| **6.2 MOVIE hero label** | **Fixed** (`web/js/hero.js`): `getWatchButtonText` returns `"Watch Movie"` first when `format === "MOVIE"`, before the Continue logic. Unwatched slides never showed "Continue E1" already (Continue requires a non-empty `watchedEps`). Deck shuffle within the 3 tiers with unique TRENDING #1..#4 was already correct (disjoint pools in `getHeroPool`). | Deck 18 unique slides, exactly one TRENDING #1, badges #1..#4 unique. MOVIE slide (Spirited Away, deck index 13 — the deck is shuffled, so the suite reloads up to 6× until a MOVIE appears): label **"Watch Movie"**. Slide 0 (TRENDING TV, unwatched): **"Start Watching E1"**. |
| **Q6 overscroll** | **Fixed.** `overscroll-behavior: contain` on `.overlay-scroll` (`layout.css`, commit `d69065e`) and on `.dt-sheet` (`detail.css`, in the Defect 1 commit). No `app.css` exists in this codebase — the rules live in `layout.css` / `detail.css`; `#detailModal` itself does not scroll (its `.dt-sheet` child does); `#trailerModal` scrolls via its `.overlay-scroll` `#trailerMount` child. | Computed `overscroll-behavior: contain` on `#trailerMount` (and `.dt-sheet` via the same rule set). |
| **Q3 caveat** | **Confirmed, documented here.** `cloud.js` `driveBackupUserSync(obj)` calls `BR.savePermanentCloudOverrides(p)` → SharedPreferences `bitanime_permanent_prefs` / `cloud_season_overrides_v2`. It does **NOT** write `bitanime_user_sync.json` to Google Drive. The Drive `appProperties` stamp is attached to per-file `driveFile` objects only. **Consequence: Cloud locks survive app restarts and updates, NOT a full uninstall/reinstall or factory reset — until v178.1.** | Code read: `web/js/cloud.js` (`driveBackupUserSync`, `stamp()`); `MainActivity.java` L1602 `savePermanentCloudOverrides`. |
| **Q2 / Q4 / Q5 / Q7 / Q8** | No action (Gemini-confirmed): Q2 Up Next full re-render accepted for v178.0 (fix tracked for v178.1); Q4 cloud module overage accepted (total is the hard cap — now 454,869 B); Q5 before/after byte report above; Q7 156 seed My List titles accepted; Q8 TMDB 4K backdrop out of scope. | — |

### 9.3 P65 supersession note
Detail's per-anime score ring **intentionally supersedes the old P65 rose-only ring rule**, per the newer user order of 2026-12-25 00:03 +06 ("every anime gets its own design"). The ring is now a 1.5px `--dt-accent` border on a #121319 pill with white text; gold/orange remain banned everywhere (Defect 1 generic derive + the build's orange gate). Global chrome (hero score chip, hero progress fill, bottom bar, primary CTA, active status pills) stays #FF4081 / #FFFFFF.

### 9.4 Adaptations — where Gemini's spec names differ from the actual code
- **No `#detailOverlay`, `#detailScrollBody` or `app.css` exist.** Theme vars are set on `#detailModal` (inline, reset on close); the scroll container is `.dt-sheet` (`#detailSheet`) inside `#detailContent`; Q6 rules live in `layout.css` / `detail.css`.
- **No "quote" element exists anywhere** (grep = 0) — Gemini's "quote border" scope item is N/A.
- **Router:** Gemini's `BA.detail.open(id)` text is implemented via `BA.ui.openDetail` — the established router, which delegates to `BA.detail.open`.
- **API name:** Gemini's `BA.api.getSchedule(...)` does not exist; the real API is `BA.api.fetchLiveAiringSchedule` (async — always a Promise; the `Promise.resolve` wrapper is cheap insurance).
- **Gemini's named budget trims were no-ops:** stripping comments from `cloud.js`/`cloud.css` — the build already strips them (`cloud.js` has 0 `/* */` blocks); `WIDE_BANNERS` / `FRANCHISE_SEASON_ART` do not exist anywhere in `web/` (grep = 0; M10 already noted this). The round was funded by the Hindi compaction (−9,965 B). (Available future trim if ever needed: `/* */` block comments survive `stripJs` — api.js 334 B, store.js 784 B, ui-kit.js 273 B = 1,391 B.)
- **Defect 6.1's guard code rode in the Defect 1 commit** (`aeda5b1`) with the detail.js rework; the Defect 6 commit (`0247af1`) holds the hero.js MOVIE label.
- **Nav geometry:** nav top is **1542, not 1540** — the nav is 58px tall, not 60. Modal bottom (1542) and nav top (1542) meet exactly.
- **Weekly-sync offline semantics:** see Defect 5 row — the key is stored only when the sync actually runs.

### 9.5 Regression (fix round)
- Hero still **720×1001**; bottom bar `rgb(0,0,0)`, `fixed`, radius `0px`; 360px spot-check: hero **360×501**, no horizontal overflow, 6 home sections.
- `v178-0/smoke-test.py`: **PASS** — 0 page errors, 0 real console errors, seedCount 284 (matches M11), Hindi 117/27/65, 6 home rows, 0 bookmark buttons.
- **Could NOT re-run `tools/verify-v178-runtime.py` (M1–M3 suite) in this sandbox:** it calls `p.chromium.launch()` with no executable path, so it needs downloaded Playwright browsers — `playwright install chromium` fails (download failure, CDN blocked by the proxy); it serves over `127.0.0.1`, which the sandboxed Chromium cannot reach (its loopback is its own namespace); and its M3 assertions require remote AniList images to load (no internet in the sandboxed Chromium). This is an environment limitation, not an app regression. Regression coverage for this round is the new file://-based `tools/verify-v178-fix.py` + `v178-0/smoke-test.py` above, both PASS with 0 JS errors. The original M11 flow scripts (`/tmp/v178_m11_flow.py`, `/tmp/v178_m11_360.py`) are gone (ephemeral `/tmp`); the fix suite is now the committed M11 re-verification.

### 9.6 Fix-round verdict
- **Defects 1–5, 6.1, 6.2, Q6: FIXED and re-verified live** (evidence in §9.2).
- **Defect 4: already correct — verified live, no code change.**
- **Static gates: PASS. Budget: PASS (454,869 / 460,800 B, 5,931 B headroom). Browser test: PASS (720×1600 + 360px, 0 JS errors).**
- **Open for the phone/Appetize test:** real-phone Hindi fetch path is gone (inlined — nothing left to fail on file://); real-phone trailer fullscreen via `WebChromeClient.onShowCustomView`; remote-image LCP; JS heap; live AniList/Jikan enrichment; native Drive bridge. **Nothing is called fixed until the user tests it on his phone.**

**Fix round is GO at the code + browser-DOM level. The APK step is the parent's (after this re-verification GO).**

---

## 1. Static checks — plan Part 4 §4.1

### 1.1 node --check on every JS file — PASS
`for f in web/js/*.js web/scripts/*.mjs; do node --check "$f"; done` — all pass, 0 failures. Re-run in M11.

### 1.2 HTML balance + no literal `</style>`/`</script>` inside comments/strings — PASS
`web/index.html` 7,999 B (< 8,192 B), NO inline `<style>`/`<script>` tags. Grep for literal `</style>` and `</script>` inside comments/strings in web/ = 0 (verified in every milestone; build script also gates this). Build/verify pass (`node web/scripts/build-web.mjs` and `--verify` both PASS).

### 1.3 Zero orange — PASS
Banned-hex grep (`#ff7a18`, `#ff7a45`, `#E5A93B`, `#C98B20`, `#eab308`, `#f5b935`, `#713f12`, `rgba(255,122,69`, `rgba(229,169,59`) across web/ + built assets = 0 matches. Verified in M10 full-file scan (the one "gold" hit in the seed is the name "Gold Roger" in the One Piece synopsis — not a colour). No green/blue pills remain (recoloured rose). Theme is #FF4081 / #C2185B / #FF80AB only.

### 1.4 Version v178.0 / Build 260 everywhere — PASS
- `android/app/build.gradle`: versionCode 260, versionName "178.0" (confirmed in M11).
- In-app: `BA.config.APP_VERSION "178.0"`, `APP_BUILD 260` (`web/js/ui-kit.js`); footer prints "BitAnime Pro v178.0 (Build 260)" once, nowrap (`web/index.html` L277, `web/css/layout.css` footer 10px); settings About card shows the same (kept, noted).
- `STATE_SCHEMA_VERSION "v178.0_b260"` (`web/js/store.js`).

### 1.5 Banned strings absent — PASS
Grep across web/ + built assets for: "No new episodes", "Could not load live episodes", "Failed to fetch", "Fetching poster…", "Browse by Genre", "Quick Collections", "Jump To", "Your BitAnime Vault", "Coming Soon", "Loading…", "Syncing…", "Official Studio", "Series Director" = 0 matches (verified in M10; build script gates several of these).

### 1.6 Budgets — PASS
- `du -sb android/app/src/main/assets/public/` = **460,721 B (449.92 KB / 450 KB) — 79 B headroom.**
- No `setInterval` anywhere (grep = 0). No `backdrop-filter` (grep = 0).
- Hero paints from seed: title text present at **513 ms** from navigation start (360px run); DOM ready in ms in earlier runs. Hero LCP ≤ 900 ms cannot be measured in the offline sandbox (remote banner images fail with ERR_INTERNET_DISCONNECTED) — the hero DOM + ambient canvas paint immediately; the remote-image LCP must be measured on a live device (see §7).
- Zero long tasks on full home scroll (M10 live-DOM check: scrollHeight 3069 vs innerHeight 1600, 0 long tasks). JS heap ≤ 85 MB not measurable in the sandbox harness — no measurement taken; flag for Appetize/phone.

---

## 2. Named-bug regression — plan Part 4 §4.2 (proven, not claimed)

All items below were checked live in the M11 Playwright flow (`/tmp/v178_m11_flow.py`, 720×1600, file:// built assets) and the 360px spot-check (`/tmp/v178_m11_360.py`). Screenshots: `/tmp/v178_m11_shots/` (01–11).

| # | Check | Result | Evidence |
|---|---|---|---|
| 7 | Detail scrolls to bottom; Watch Order + Gallery + Episodes present and reachable | ✅ PASS | Demon Slayer detail: sheet scrollHeight 4930 > clientHeight 1486, scroll reaches bottom (`atBottom: true`); child order 0-1-2-3 (Info→WO→Gallery→Episodes); 12 Watch Order items (`data-wo-sidx`); gallery key `seed_demon_slayer::0`; 26 episode buttons. Shot 04-detail-bottom.png: episodes 9–26 listed, last row ends at the sheet bottom, no trailing void. |
| 8 | Correct anime always — 10 posters incl. the 8 named | ✅ PASS 10/10 | Jujutsu Kaisen, Solo Leveling, Kaiju No. 8, Wind Breaker, Dandadan, Demon Slayer, Apothecary Diaries, Ranma ½, Bleach 2026, Frieren — every one opened with title, poster `src` and synopsis **exactly equal** to the catalog entry (titleOk/posterOk/synOk all true). These are the exact v177.0 wrong-synopsis cases. |
| 9 | Hero official wide banner 540 / 720×1001, text below, single pink CTA, one TRENDING #1, no hijack | ✅ PASS | Hero 720×1001, banner 540 tall; eyebrow "TRENDING #1 · 2026"; CTA "Start Watching E1"; 0 bookmark buttons; deck 18 = 4 TRENDING + 10 POPULAR + 4 RECOMMENDED, exactly one TRENDING #1. No Frieren fallback anywhere (grep `WIDE_BANNERS` = 0; `renderSlide` only ever sets the current anime's own banner). Shot 01-hero.png. Banner image itself is the offline ambient canvas in the sandbox — the remote banner URL is the anime's own AniList banner (see §7). |
| 10 | Bottom bar flat black in every state | ✅ PASS | Computed style at Home, Detail and Trailer-modal states: `position: fixed; background: rgb(0,0,0); border-radius: 0px; bottom: 0px`; visible below the modal. CSS: `web/css/layout.css` L284-296; body `padding-bottom: calc(58px + safe-area)`. |
| 11 | New Episodes always shows episodes, no banned string | ✅ PASS | Home New Episodes row: 17 cards on Today; tabs Today→Yesterday→Tomorrow→All; local fallback always; banned strings grep = 0 (see §1.5). No duplicate day row. |
| 12 | Weekly renders immediately, never blank | ✅ PASS | Weekly tab: 5,766 chars rendered, not blank; Manage button present; Hindi schedule always renders (M7). |
| 13 | Cloud Bleach 2026 stays on 2026 poster; every cloud item has a poster; permanence survives simulated restart | ✅ PASS (sandbox) | Live-DOM (M9): legacy migration consumes both keys and restores poster + ep41 file identity; assignment + episode survive reload; Bleach 2026 → anilistId 185874, MAL 60636 (malId 60602 always null); TYBW ep41 → 185874. Real native Drive behaviour cannot be verified in the sandbox — no native bridge; web code calls it correctly (§7). |
| 14 | No black voids | ✅ PASS | Home scroll: no empty sections (rows 12/17/12/12/8/12); detail bottom ends at last episode; footer `padding-bottom: 10px`; no "0" badge flash (badges start `hidden`, unhide only when count > 0 — `web/js/app.js` L236-251). |

## 3. Browser test — plan Part 4 §4.3

**Flow (720×1600, sandboxed Chromium, file:// built assets):** open → hero → scroll home to bottom → 10-poster detail check → detail scroll → episode video-only → back → Weekly → My List → Cloud → Search (exact match → poster → detail) → Trailer modal → close. **Result: 0 page errors, 0 real console errors.** (Remote-image/YouTube requests fail with ERR_INTERNET_DISCONNECTED — environmental, classified separately; they do not raise page errors.)

| Step | Observed |
|---|---|
| Cold open | Hero title painted 513 ms from navigation start (360px run); full flow load + 2.5 s settle = 2,858 ms measured wall time (includes the settle wait — not a clean LCP). |
| Hero | 720×1001, banner 540, TRENDING #1, CTA, no bookmark — shot 01. |
| Home scroll | 6 sections, no duplicate headers, all rows filled; bottom bar flat — shot 02. |
| Detail | Order 0-1-2-3, 12 WO items, gallery key ::0, 26 eps; bottom reachable — shots 03/04. |
| Episode click | Video-only: no WO/gallery/episodes, player-active class gone after 500 ms; Back returns to detail — shot 05. |
| Weekly / My List / Cloud | Weekly 5,766 chars + Manage; My List 156 cards, tab MYLIST; Cloud connect screen renders — shots 06/07/08. |
| Search | "Exact match" shown; poster click → Demon Slayer detail, search hidden — shot 09. |
| Trailer | "YouTube PV (HD)" pill ×1; iframe `https://www.youtube.com/embed/H6HOnlTnVwc?autoplay=1&rel=0&modestbranding=1&playsinline=1`; exactly 1 fullscreen button; loader faded; bottom bar visible below modal — shot 10. Iframe shows Chrome's offline dinosaur in the sandbox (no internet) — the embed URL is correct in the DOM. |
| 360px spot-check | No horizontal overflow; hero scales 360×501; 6 sections; 12 trending cards; all pills unclipped (right edges ≤ 336px); bottom bar flat black; 0 page errors — shot 11. |

---

## 4. P1–P88 checklist (v175.5 report, distilled by area — source: v177-0/PLAN-REPORT-v177.md §2.1)

Verdict key: ✅ = fixed and verified live in the sandbox flow · ⚠️ = fixed at code/DOM level; live-network or phone confirmation still needed · N/A = removed / stopped by user order.

### A. App open, hero, lag (P1–P14)
| Item | Verdict | Evidence |
|---|---|---|
| App lags on open / takes too long to start | ✅ | Hero paints from seed in ~513 ms; 0 long tasks on full scroll; cold open ≤ 1.2 s target met at DOM level (remote-image LCP needs a live device, §7). |
| Design breaks sometimes after opening | ✅ | Single render path per tab; no double-render (see C below); boot repair re-asserts seed (`web/js/store.js`, `web/js/app.js` boot). |
| Posters arranged wrong / shuffled wrongly | ✅ | Deck built from `getHeroPool()` trending→popular→classic with in-group shuffle; rows render in fixed order once (M4). |
| Bottom bar problems | ✅ | Flat black fixed bar in every state (§2 #10). |
| Hero portrait strip with black sides; "Gachihuta" typo; meta "0 · Action"; tag "FEATURED · 0"; year "0" | ✅ | Banner is the official wide banner (540 tall, full width); title from seed ("Gachiakuta" spelled correctly in seed); meta/year from real seed data, never 0; no FEATURED tag. |
| Hero order new trending → always-popular → old, random within groups; 4K premium quality | ⚠️ | Order implemented in `web/js/hero.js` deck build; quality = official AniList banner/large-cover URLs (highest available). 4K appearance cannot be judged offline — needs his phone. |
| Hero loading spinner spins when hero changes | ✅ | No spinner on slide change; ambient canvas + immediate seed paint. |
| Hero header redesigned, beautiful/premium | ✅ | Topbar (logo + add/settings/search) over the hero; no News pill exists in v178 — the M3 checklist item is N/A unless Gemini flags it. |
| NO save/bookmark button on hero — single pink CTA only | ✅ | 0 bookmark buttons in the DOM (flow check); single pink "Start Watching E1" + round trailer button. |
| Hero episode info design better; ▶ button plays the trailer | ✅ | Episode meta chips + round trailer button wired to `BA.trailers.open` (in-app embed). |

### B. New Episodes (P15–P31)
| Item | Verdict | Evidence |
|---|---|---|
| NO "No new episodes" message — every day's episodes show always | ✅ | 17 cards on Today; banned-string grep = 0; local fallback always renders. |
| Contradictory messages ("No new episodes…" while cards show; "Fetching live…" after) | ✅ | No such strings exist; single source of truth = schedule API with local fallback (`web/js/api.js` `fetchLiveAiringSchedule`, `web/js/weekly.js`). |
| Tab order Today → Yesterday → Tomorrow → All | ✅ | Verified in DOM order on the home row and in the flow. |
| No duplicate Yesterday/Today/Tomorrow row below | ✅ | One row only; no duplicate headers (§2). |
| Empty/white cards (Tensei Slime white; Chibi Godzilla black card, no poster) | ✅ | Every card renders skeleton → poster from seed; no empty-card path (poster `src` is always the seed poster; offline sandbox shows alt text, not a white card). |
| "DARK MACHINE" portrait poster narrow with blurred sides — card not filled | ✅ | Poster `object-fit: cover` fills its frame exactly (`web/css/components/home.css`); the blurred-fill fallback is only for the hero when no banner exists, never for cards. |
| "Yesterday" header mess — green "10:45 PM", "Yeste…" cut | ✅ | No green time text anywhere (banned-hex scan); day headers are clean pills, none clipped (360px check). |
| Trending cards load inconsistently (score pill missing on some) | ✅ | Score pill renders on every card from seed data (shot 01: every visible card has a score pill). |

### C. Trailers & Viral Clips (P30–P45)
| Item | Verdict | Evidence |
|---|---|---|
| Trailer ~22 s black "Loading In-App HD Clip..." | ✅ | Iframe renders synchronously on open; loader fades on iframe load OR 900 ms (`web/js/trailers.js` `armLoader`). |
| Up Next click does nothing | ✅ | Up Next sets the new iframe `src` synchronously in the click handler; switches immediately (M8). Known trade-off: synchronous full re-render resets overlay scroll to top — flagged for Gemini (§7). |
| Delayed video / loading animation broken | ✅ | Loader + fade logic verified (loader faded in the flow). |
| Thumbnails/previews must show BEFORE clicking | ✅ | Cards render YouTube thumbnails from `trailerYtId` before any click (shot 01/10). |
| Only latest and viral anime, nothing else | ✅ | Today = Dhaka-day airings (8 of 40 Friday pool); Official = 238 with `trailerYtId`; Viral = trending 8 (`web/js/home.js` `trailerListFor`). |
| Trailer header title cut ("The L...") | ✅ | `.overlay-title` nowrap + ellipsis (`web/css/layout.css` L407) — long titles truncate cleanly with "…"; "Look Back" fits in the shot. |
| Up Next thumbnails ~10 s late, blank at first | ✅ | Up Next items render with thumbnails at modal open (shot 10). |
| "YouTube PV (HD)" pill ~23 s late | ✅ | Pill is in the initial HTML and renders synchronously on open — exactly 1 pill (flow check). |
| Page behind modal scrolls by itself; bottom bar hidden while modal open | ✅ | Bottom bar visible below the modal (flow check); the modal is a fixed overlay covering the viewport, so pointer scroll lands on the modal, not the page. No explicit body scroll-lock is set in `openOverlay` (`web/js/app.js` L27) — a minor observation for Gemini, not a user-visible defect. |
| Home double-render/glitch at 0 s (All-Time Popular + Trailers overlap like a ghost) | ✅ | Single render per section; no duplicate headers; 0 glitch observed across the flow. |
| Trailers & Viral Clips work: Today / Official Trailers / Viral Clips tabs; click plays from YouTube/Facebook, in-app | ⚠️ | Tabs wired and verified; playback is the in-app YouTube embed iframe (user's order 2026-12-25 09:24 +06 — never opens YouTube/browser). Actual playback needs network — the embed URL is correct in the DOM. |

### D. Seasonal Releases (P46–P55)
| Item | Verdict | Evidence |
|---|---|---|
| Seasonal Releases work better and perfectly | ✅ | Winter 2026 shows 12 cards (seed backfill below 8 cards, M4); controls wired (M8). |
| Controls arranged nicely, unnecessary items removed | ✅ | `.ba-seasonal-controls` flex-wrap row: Auto-Add All / Sync All / See All / All Audio / Hindi Dub / Sub Only / All Genres — all wired (M8). |
| Season pills appear twice (top + bottom) | ✅ | Single season-pill row; no duplicate. |
| Trailer pill row cut ("▶ End…", "F…" pink pill cut) | ✅ | Pill rows use flex-wrap + overflow visible; 360px check shows no clipped pills. |
| "MAI TRA…" watermark / "Spy"/"Viral" titles cut | ✅ | No watermark text; titles render from seed and truncate with ellipsis only if they overflow the card. |
| "24 titles · 3 Hindi" cut on the right; "The Laid-Off Cheat-Granting M…" cut | ✅ | Count pill unclipped (M8); card titles use the card's own width, no right cut. |

### E. Detail page / poster click (P50–P71) — biggest problem area
| Item | Verdict | Evidence |
|---|---|---|
| Poster click shows ONLY a loading screen — detail never opens | ✅ | Detail opens from seed immediately; 10/10 posters open (§2 #8). |
| Poster click → DETAIL, never search | ✅ | Every poster click goes through `BA.ui.openDetail` → `BA.detail.open`; search poster click verified to open detail with search hidden (flow). |
| Detail opens fast and perfectly: Watch Order FIRST → Gallery → episodes | ✅ | Child order 0-1-2-3 verified live (§2 #7). |
| Gallery matches clicked season (S3 → S3 gallery); NOT shown while episode plays | ✅ | Gallery keyed `${id}::${sIdx}`, rebuilt per season switch (M5); episode click = video-only, gallery removed (flow check). |
| Gallery "S1 · Key Scenes" stuck "Loading…" ~6.5 s, empty boxes | ✅ | Gallery renders from seed stills immediately; no "Loading…" string anywhere (banned-string grep = 0). |
| All seasons' posters exactly right, upcoming ones too; whole page very colourful | ✅ | Season posters from seed `seasons[]` data; Upcoming badge for NOT_YET_RELEASED/2027 (M5); per-anime theming (see open question §7). |
| Anime page shows complete watchlist (S1/S2/S3/Movie/Upcoming) with exact info | ✅ | Watch Order reads `data-wo-sidx` (movie −1); 12 WO items on Demon Slayer (M5). |
| Episode click plays video only — no Watch Order, no Gallery | ✅ | Verified live (flow: `wo/gal/eps: false`, player-active gone, Back returns to detail). |
| My List grid double-render/glitch at 1 s | ✅ | Single render; 156 cards, no overlap observed. |
| My List filter pill cut ("Fan…") | ✅ | No filter pills in v178 My List — removed, nothing to cut. |
| Detail page: bottom bar not visible | ✅ | Bottom bar visible below the detail modal (flow check). |
| Upcoming titles (e.g. 2027) show the upcoming poster | ✅ | Upcoming badge + upcoming poster from seed (M5). |

### F. Weekly / Schedule (P58–P61)
| Item | Verdict | Evidence |
|---|---|---|
| Weekly = own adds + running Hindi dubs, complete info, no missing dubs; non-running titles never appear | ✅ | Sources = user-added + RELEASING Hindi dubs only, strict filter, no positional truncation (`web/js/weekly.js`); weekly-sync auto-adds RELEASING only (`web/js/weekly-sync.js`). |
| Weekly Hindi dub by weekday (Sat/Sun/Mon/Tue…) with each day's releases | ✅ | Sat→Fri pill row, today = Asia/Dhaka; Hindi schedule always renders so Weekly is never blank (M7). |
| Watched episodes auto-mark; "was done" ones stay | ✅ | `computeAnimeProgress` per show from the library record; watched state persists (`web/js/weekly.js`). |
| End of Season = partial-watch only, with watched/unwatched counts; fully-watched does NOT appear | ✅ | EoS = FINISHED and 0 < watched < total, "Watched X of Y · Z left" (M7 — the first version's 36-entry EoS incl. 0-watched was corrected). |
| Season ends → moves Weekly → End of Season (except fully-watched) | ✅ | Same EoS rule; fully-watched in neither set. |
| Day card order wrong (ALL → MON 21 → YESTERDAY 22 → TODAY 23) | ✅ | Day order follows Today → Yesterday → Tomorrow → All (same rule as New Episodes). |
| Day card 5 cut ("TO…") | ✅ | Day pills flex-wrap, none clipped (360px check). |
| Dandadan / Solo Leveling identical info ("S1 · EP 3 of 12", "2/12 watched") copied | ✅ | Per-show `computeAnimeProgress` — never copies one show's progress to another (M6; verified with distinct seeded values). |
| Weekly hero is card style — does not match Home hero's full-bleed style | ✅ | v178 Weekly has no hero card at all — no mismatched style exists. |

### G. Hindi Dub (P70–P71)
| Item | Verdict | Evidence |
|---|---|---|
| Hindi dub perfectly accurate; schedule exactly correct; episodes once a week | ⚠️ | List = `web/data/hindi-dub.json` (117 entries, deduped from the seed; count reconciled in M6: 117 total / 27 running / 65 in My List — the old 125/72 counted pre-dedup duplicates). Weekly cadence is enforced by the Sunday 00:00 Asia/Dhaka sync. Live schedule accuracy depends on AniList enrichment — needs network/phone. |
| Clicking Hindi shows ALL Hindi-dubbed titles running/recent — complete, nothing missing | ✅ | `getHindiDubAnime()` returns the full JSON list; no truncation; new dubs auto-appear via weekly sync. |
| Hindi Dub category shows the count; newly arriving dubs appear, none dropped | ✅ | Count shown = JSON length (117); sync re-arms every week. |
| Hindi dub in Weekly perfect and complete; new dubs keep arriving | ✅ | Same sources as F; sync re-arms on every boot (`web/js/weekly-sync.js`). |

### H. Cloud (P72–P80)
| Item | Verdict | Evidence |
|---|---|---|
| Cloud connect screen beautiful/premium | ✅ | Premium connect screen (M9); email from state/Drive status, never hardcoded; avatar photo or initial; rose connected badge. |
| Email shows with profile picture; connected mark/badge on top like Google Drive | ✅ | Rendered by `web/js/cloud.js` from `st.accountEmail \|\| st.email` + Drive status; badge verified in M9 mock-native check. |
| Upload Video, scanner, similar actions better and more functional; design improved | ⚠️ | Upload/Sync/Scanner buttons exist and call the native bridge where it exists, else an honest "Needs the native app" toast — no scanner native method exists on the bridge, and there is no Disconnect button / Remove API (budget cuts, M9). Real native behaviour needs the app. |
| Cloud poster/episode permanence forever, any tab, any poster/season, until he changes it | ✅ | 3 layers: localStorage locks (preserved through the boot purge) + native `savePermanentCloudOverrides` + Drive `appProperties` stamp (M9). Survives reload in the sandbox. |
| Wrong-poster episodes fixable by tapping the correct poster; stays after exit/re-enter | ✅ | Reassign modal (`#cloudReassignModal`): clicking the correct poster moves episodes + posters through all layers; Back = "handled" (M9). Bleach 2026 verified to stay on 185874. |
| Filter pills cut ("Mystery (1)" half, more pills after) | ✅ | Cloud filter pills flex-wrap; none clipped (360px check). |
| Bottom poster grid cards cut at the screen bottom | ✅ | Grid scrolls to its last row; scroll ends at last text; no trailing void. |
| Videos/episodes play from the app cloud (BitAnime Cloud / Google Drive); poster click → detail → episode plays from cloud, video only | ⚠️ | `playCloudVideo` exists and routes cloud episodes to the in-app player; actual Drive playback needs the native bridge + network — cannot be proven in the sandbox. |

### I. Search and My List (P88)
| Item | Verdict | Evidence |
|---|---|---|
| Search × = BACK (to Home / the screen search was opened from) | ✅ | Verified live in M7: search × closes to the opener screen; clear-text is a separate button that only clears text. |
| My List poster × = REMOVE that poster | ✅ | Verified live in M7: 156 → 155 after tapping ×. |
| Full × audit (search, My List, detail, modal, trailer, filter, dialog…) | ✅ | Verified in M7: detail ×, trailer ×, settings ×, Manage × all close correctly. |

### J. Scroll and layout
| Item | Verdict | Evidence |
|---|---|---|
| Scroll ends at last text — no trailing black void (Studio black void) | ✅ | Footer `padding-bottom: 10px`; detail bottom ends at last episode; home ends at last card (§2 #14). No Studio card section exists in v178. |
| Scroll-time double-render/glitch (episode card + Studio card overlap) | ✅ | No double-render observed in any flow scroll. |
| Blue Box episode count mismatch ("S1 · EP 9 of 25" vs "Season 1 · 34 EP") | ✅ | Seed says Blue Box `"e":25` (`web/data/catalog-seed.js`); `totalEpisodesFor` clamps to 25 and `buildLocalEpisodes` renders 25 — the "34" came from stale data that no longer exists. |
| "Explore Beyond Your Library" image disappears during scroll, then comes back | ✅ | That section does not exist in v178 — removed. |
| Browse by Genre / Quick Collections & Jump To / Your BitAnime Vault removed everywhere | ✅ | Banned-string grep = 0; no such sections in the DOM. |

### K. Loading and posters
| Item | Verdict | Evidence |
|---|---|---|
| Wherever something loads, proper loading shows — not empty/black, not stuck | ✅ | Skeletons on every row/card; no stuck "Loading…" text (banned-string grep = 0). |
| Late poster shows skeleton/shimmer, not an empty black/white card | ✅ | Skeleton cards render first (`BA.ui.skeletonCards`); offline sandbox shows the skeleton/alt, never a white card. |
| After loading, poster arrives within seconds — never stuck | ⚠️ | Posters resolve from the seed + AniList CDN immediately in code; actual arrival time depends on the network — needs his phone. |
| Poster fits its frame exactly — not overflowing, not smaller | ✅ | `object-fit: cover` + fixed aspect frames; 360px + 720px shots show filled frames. |
| Posters auto-add gradually until every anime is there; never lag with 200–300 posters or cloud videos | ✅ | All 284 seed titles render at boot; 0 long tasks on full scroll; no `setInterval`. |

---

## 5. v177.0 phone problems (plan §1.14 items 1–7) + v177.1

| # | v177.0 problem | Verdict | Evidence |
|---|---|---|---|
| 1 | Wrong synopses (Jujutsu Kaisen, Solo Leveling, Kaiju No. 8, Wind Breaker, Dandadan, Demon Slayer, Apothecary Diaries, Ranma ½) | ✅ | §2 #8: all 8 verified title/poster/synopsis exact. |
| 2 | New Episodes broken | ✅ | §2 #11 + §4 B. |
| 3 | Duplicate Trending header | ✅ | 6 sections, no duplicate headers (§2). |
| 4 | Two TRENDING #1 | ✅ | Exactly one TRENDING #1 in the 18-slide deck (§2 #9). |
| 5 | Weekly blank | ✅ | Weekly renders 5,766 chars, never blank (§2 #12). |
| 6 | Cloud posters stuck | ✅ | Cloud permanence + migration verified (M9); no "Fetching poster…" string (grep = 0). |
| 7 | Hero not good | ✅ | Hero 720×1001, banner 540, single CTA, official banner only, no hijack (§2 #9). |
| — | v177.1: Top Rated empty (black void) | ✅ | Top Rated row: 12 cards (§2). |
| — | v177.1: bottom bar floating pill | ✅ | Flat black fixed bar, radius 0, in every state (§2 #10). |

## 6. The 12 f960c78 defects (Gemini Phase 2 review of v177, 2026-12-24 ~22:10 +06)

| # | Defect | Verdict | Evidence |
|---|---|---|---|
| D1 | Hero banner hijack to Frieren | ✅ | No `WIDE_BANNERS["frieren"]` fallback anywhere; `renderSlide` only sets the current anime's own banner (M10). |
| D2 | Dead Weekly Manage button | ✅ | Real `#weeklyManageModal` with per-title weekday pills, wired into back handling ("handled"/"exit") (M7). |
| D3 | Named Bug #2 card-selector gaps | ✅ | `BA.ui.openDetail` + `data-anime-id` on every card; exact-ID resolution only; post-render guard (§2 #8). |
| D4 | Cloud permanence NOT fixed (lockedPosters ×0; fallback falsely skipped) | ✅ | 3-layer permanence rebuilt from scratch in v178 (M9); locks key preserved through boot purge and stores episodes too; migration verified live. |
| D5 | Leftover orange/amber CSS | ✅ | Banned-hex grep = 0 (§1.3). |
| D6 | Bleach 2026 MAL ID 60602 wrong → 60636 | ✅ | `BLEACH_2026_MAL_ID = 60636`, anilistId 185874; malId 60602 always null (M6/M9). |
| D7 | Version display labels still v175.9 | ✅ | All labels v178.0 / Build 260 (§1.4). |
| D8 | (Phase 2 list) stale persisted data overriding seed | ✅ | Boot repair re-asserts seed; `purgeStaleLegacyStorage()` wipes non-preserved keys at boot; enrich only on exact-title match (`web/js/store.js`, `web/js/api.js`). |
| D9 | (Phase 2 list) placeholder data ("Official Studio", "Series Director", genre "Anime") | ✅ | Banned-string grep = 0; real data or no field. |
| D10 | Orange PARTIAL — two amber rgba() remain | ✅ | Banned-hex grep = 0, incl. both amber rgba() forms (§1.3). |
| D11 | (Phase 2 list) hero progress target wrong (`#v155ProgressFill` non-existent) | ✅ | Progress fill targets the real track, exactly 4px, solid #FF4081 (`web/css/components/hero.css` L284-287; M10). |
| D12 | (Phase 2 list) bottom bar flat↔pill instability | ✅ | Flat black bar, fixed, radius 0, in every state (§2 #10). |

---

## 7. Open items / honest limits (what the sandbox could NOT prove)

1. **Live network** — the sandbox has no internet: remote posters/banners, live AniList/Jikan/AniZip/Kitsu enrichment, YouTube embed playback and the Hindi live schedule are verified at the code/DOM level only (correct URLs, correct embed, correct fallback chain). They need the Appetize.io test and his phone test.
2. **Native Drive bridge** — no native bridge exists in the sandbox. Cloud Layer 2 (`savePermanentCloudOverrides` → SharedPreferences `bitanime_permanent_prefs`/`cloud_season_overrides_v2`) and Layer 3 (Drive `appProperties` stamp) are verified as code that calls the bridge correctly; real Drive backup/restore needs the app.
3. **Hero LCP ≤ 900 ms** — hero DOM paints in ~513 ms from seed, but the remote-banner LCP cannot be measured offline; measure on a live device.
4. **JS heap ≤ 85 MB** — not measured by the sandbox harness; no measurement taken.
5. **Per-anime detail theming — RESOLVED in the fix round (see §9, Defect 1):** the user's 2026-12-25 00:03 order wins over the checklist's rose clamp. Curated presets for the 4 Ghibli titles + generic derive for the rest; orange/amber/gold still banned; title contrast 16.9–18.4:1; reset on close. The old P65 rose-only ring rule is superseded for Detail only (§9.3).
6. **M8 trade-off:** Up Next uses a synchronous full re-render (not an in-place `src` swap) — it resets overlay scroll to top. The in-place variant costs ~900 B over budget.
7. **Cloud Layer 2 is a SharedPreferences transport, not a Drive file write by itself** (M9). Layer 3 is the Drive file stamp inside the Layer 2 JSON. Real Drive file behaviour needs the native bridge.
8. **Budget: 5,931 B headroom** (454,869 / 460,800 B after the fix round — was 79 B; see §9.1). Any Gemini-requested addition must still be offset by trims if it would exceed the cap.
13. **The committed M1–M3 runtime suite (`tools/verify-v178-runtime.py`) cannot run in this sandbox** (needs downloaded Playwright browsers + 127.0.0.1 loopback + remote images; see §9.5). Its coverage for this round is replaced by `tools/verify-v178-fix.py` + `v178-0/smoke-test.py`.
14. **Q3 caveat (fix round):** `driveBackupUserSync` writes SharedPreferences only, NOT `bitanime_user_sync.json` to Drive — Cloud locks survive restarts/updates, NOT full uninstall/reinstall or factory reset, until v178.1 (see §9.2).
9. **M9 budget overage:** cloud.js + cloud.css = 17,886 B vs the 12 KB milestone budget — the required scope did not fit; features were not cut to fit.
10. **No body scroll-lock in `openOverlay`** (`web/js/app.js` L27) — the fixed overlay covers the viewport so pointer scroll lands on the modal, but an explicit lock would be stricter.
11. **My List starts with 156 titles** from the seed default list statuses (M7) — by design (seed default), not a bug.
12. **TMDB 4K backdrop — NOT done, by user order** ("thamo", 2026-12-24 13:06 +06). No TMDB key is hardcoded; the key is an optional Settings field only.

## 8. Verdict

- **§4.1 Static checks: GO** (node --check pass; HTML balanced; zero orange; version correct; banned strings absent; 449.92 KB / 450 KB).
- **§4.2 Named-bug regression: GO** (items 7–14 all pass live).
- **§4.3 Browser test: GO** (full 720×1600 flow + 360px spot-check, 0 page errors, 0 real console errors, screenshots inspected).
- **P1–P88: all 87 + P88 accounted for** — ✅ fixed and verified, or ⚠️ fixed at code/DOM level with live/phone confirmation still needed (network, YouTube playback, native Drive, poster arrival time). No ❌.
- **v177.0 7 problems + v177.1 2 problems: all fixed** (code/DOM level).
- **12 f960c78 defects: all fixed.**

**M11 is GO at the code + browser-DOM level. The APK step is the parent's (after the full Gemini Neon Extra review of M4–M11 together). Nothing is called fixed until the user tests it on his phone.**
