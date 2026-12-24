# BitAnime Pro — Antigravity Rebuild Brief (v176.0 / Build 256)

## Goal
Rebuild BitAnime Pro (Android, applicationId com.bitanime.pro) so it actually works on the user's phone (Redmi 13C, Android 13/14). The v175.9 build (12:02 +06, 2026-12-24) was tested on-device and FAILED: the hero banner is wrong, poster taps don't open the detail page, and on the detail page episodes / watch order / scroll don't work — plus ALL of the PDF problem report's problems are still present. The user directed this rebuild to be done in Google Antigravity with its best model (Gemini Neon High).

## Repo
- GitHub: tahamidtonmoy15-alt/BITANIME, branch main.
- Current main holds: the clean v2.0 tree (android/ + .github/workflows/build-apk.yml + api spec JSON), the pristine v152 base zip `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip` (918,808 bytes) at the repo root, and the v175.9 workflow (build-apk.yml, 2,329 lines) which builds from the base zip + two embedded patch payloads (v175.8 patch, then the fixed v175.9 patch).
- The v175.9 patched tree (the actual current app code) is NOT on GitHub yet — it exists on the builder VM at ~/workspace/bitanime-pro/v175-9/work4/android/ (index.html 3,775,903 bytes, SHA-256 3ce8c9ac32aea16d3555352da31d3fc92dab0f006c3e0a5ed91339269db2b83c). The Antigravity agent must decide: (a) fix the v175.9 tree in place, or (b) rebuild clean from the v2.0 tree on main — whichever yields a working app. Do NOT do another patch-on-patch layer: the root cause of years of failure is patch-on-patch architecture (27,658-line patch, 37 style blocks, 3,602 `!important`, 14 setIntervals, 9 MutationObservers, competing hero engines, stale localStorage cache).

## The spec — the problem report PDF
- `BitAnime-Pro-Problem-Report-v175.5.pdf` (66 pages, 87 problems P1–P87, grouped in 11 sections). This is the fix spec. Every problem in it must be fixed.
- The v175.5 PDF file is on the builder VM at ~/workspace/your_files/BitAnime-Pro-Problem-Report-v175.5.pdf (10,440,327 bytes). If the agent cannot see it, upload it to the session.

## The 3 problems from the v175.9 on-phone test (2026-12-24 12:16 +06, screenshot)
1. Hero banner thik nai — the hero banner is not right (Fire Force hero shows, but the banner is wrong).
2. Poster click korla open hotcha na — tapping a poster does not open the detail page.
3. Poster dhukla episode / watch order / scroll hotcha na — once on a detail page, episodes, Watch Order and scrolling do not work.
- Screenshot: workspace/user/files/1000053447_0_lsqo.jpg (Fire Force hero, TRENDING #1 · 2026, bottom bar Home/Weekly 29/Download/My List 155/Cloud).

## The 5 priority fixes from the v175.9 round (must be verified working on-device this time)
1. Gallery stuck on loading — gallery must load and show the clicked season's pictures.
2. Syncing stuck — cloud sync must complete, never hang.
3. Bleach 2026 poster — Bleach 2026 Final Part episodes must land on the 2026 poster (AniList ID 185874, 10 episodes, FINISHED), NOT the 2024 poster; moving them to the correct poster must stick across app restarts.
4. Poster tap opens search bar — must go to the detail page instead, from anywhere.
5. Detail page shows only loading — must open fast and perfectly: Watch Order FIRST, then Gallery, then episodes.

## The app — the user's rules (never break)
- Theme LIGHT PINK-RED (#FF4081 / #C2185B / #FF80AB), NO orange anywhere.
- Bottom bar: Crunchyroll-style flat black bar, own icons (Home/Weekly/Download/My List/Cloud), fixed, tap-only navigation, NO swipe between tabs, no floating pill, no gap above it, no red line above a tapped item.
- Opens instantly, smooth, no lag; hero appears immediately; nothing jumps; no poster loads late.
- Hero order: new trending → always-popular → old; random within each group; 4K-quality posters. Trending sits below the hero. NO save/bookmark button on the hero — only the single pink CTA.
- Posters: proper skeleton loading everywhere; poster arrives within seconds after loading shows, never stuck; poster fits exactly inside its frame; posters auto-add gradually until every anime is there; never lags with 200–300+ posters.
- Detail page: poster click → detail page (never search bar); Watch Order FIRST, then Gallery, then episodes; upcoming titles (e.g. 2027) show the upcoming poster; season poster click shows Watch Order above + Gallery below; episode click plays video only (no Watch Order/Gallery); gallery matches the clicked season and never shows while an episode plays; complete watchlist (S1/S2/S3/Movie/Upcoming) with exact info; whole page very colorful.
- New Episodes: NO "No new episodes" message; tab order Today → Yesterday → Tomorrow → All; no duplicate row below.
- Hindi Dub: perfectly accurate; weekly episode schedule; clicking Hindi shows ALL currently running/recent Hindi-dubbed titles, complete; category shows the count; new Hindi dubs appear, none dropped.
- Weekly: shows (a) anything the user adds from any poster, (b) Hindi-dubbed seasons currently running, arriving automatically, complete; titles not running never appear; weekday layout with each day's releases; watched episodes auto-mark watched; partially-watched seasons appear in End of Season with watched/unwatched counts; fully-watched seasons do NOT appear there; when a season ends it moves from Weekly to End of Season — except the fully-watched one.
- Trailers & Viral Clips: Today / Official Trailers / Viral Clips tabs; clicking a trailer actually plays it (YouTube/Facebook); loads fast; Up Next switches immediately like YouTube; loading animation fixed; thumbnails show before clicking; only latest and viral anime.
- Seasonal Releases: controls (Auto-Add All, Sync All, See All, All Audio, Hindi Dub, Sub Only, All Genres) arranged nicely, unnecessary items removed, more functional.
- Search × (top corner) = BACK (return to Home / previous screen), not just clear text. My List poster × = REMOVE that poster from My List. Check all × buttons for the same class of bug.
- Cloud: beautiful/premium connect screen; user's email shows with its profile picture; connected profile shows a connected badge (like Google Drive); Upload Video / scanner improved and functional. Cloud poster/episode assignment is permanent forever until the user changes it, for ANY poster/season, surviving any number of app open/close cycles and page deletions.
- Scroll ends at the last text — no trailing black void. Remove "Browse by Genre", "Quick Collections & Jump To", and "Your BitAnime Vault" from everywhere.
- NEVER write a literal `</style>` or `</script>` inside a CSS/JS comment or string in index.html — the HTML parser treats it as the real closing tag (this broke v2.0 visibly).

## Build & delivery
- The APK is built by GitHub Actions (no Android SDK on the builder VM). The workflow file is .github/workflows/build-apk.yml. The build must keep the key-password verification + KEYSTORE_PASSWORD fallback (a non-ASCII KEY_PASSWORD broke Run #237). Version for this round: versionCode 256, versionName "176.0".
- Verify BEFORE any commit: the built tree must be checked (all fixes present, JS syntax OK, HTML parses with 0 visible-text leaks, 0 stray style/script tags, version 256/"176.0"). Static checks do not compile Java — the CI build is the real proof. Nothing is called fixed until the user tests it on his phone.
- Delivery: ONE main Release-Signed APK only (not the zip, not Debug, not the OTA bundle), via a download link the user can open on his phone. The APK is ~193 MB — too large for Muse storage (HTTP 413), so use the GitHub artifact link.

## Working method
- The user reports problems as screenshots/videos from his phone. List each problem back before fixing.
- The user gave blanket permission for all steps up to building and downloading the APK. Do not ask permission for those steps. Do not ask for the GitHub password — reuse the signed-in session.
- Model: Gemini Neon High (the top model in Antigravity).
