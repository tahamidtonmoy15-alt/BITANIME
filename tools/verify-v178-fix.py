#!/usr/bin/env python3
"""BitAnime Pro v178.0 — FIX ROUND re-verification (Gemini conditional GO defects 1-6 + Q6).

Loads android/app/src/main/assets/public/index.html over file:// (the
sandboxed Chromium cannot reach the VM's 127.0.0.1 loopback, so no local
HTTP server is used — the same pattern as v178-0/smoke-test.py) and runs
the defect assertions at 720x1600 plus a 360px spot-check. file:// also
doubles as the Defect 3 proof: zero fetch() calls may hit file://.
Requires: zero page errors, zero real console errors (remote-image /
YouTube failures are environmental — no internet in the sandbox — and are
reported separately, never counted as app errors).

Usage: /home/hatch/.venv-playwright/bin/python tools/verify-v178-fix.py [--shots DIR]
"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "android/app/src/main/assets/public"
PAGE_URL = (PUB_DIR / "index.html").as_uri()
SHOTS_DIR = Path(sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else "/tmp/v178_fix_shots")
SHOTS_DIR.mkdir(parents=True, exist_ok=True)

MAX_PUBLIC_BYTES = 460800


def is_env_failure(text):
    t = (text or "").lower()
    return any(k in t for k in (
        "err_internet_disconnected", "failed to load resource", "net::err_",
        "youtube.com", "ytimg.com", "anilist.co", "myanimelist.net",
        "graphql", "jikan", "ani.zip", "kitsu",
    ))


def main():
    total_bytes = sum(p.stat().st_size for p in PUB_DIR.rglob("*") if p.is_file())
    print(f"assets/public total: {total_bytes} B / {MAX_PUBLIC_BYTES} B (headroom {MAX_PUBLIC_BYTES - total_bytes} B)")
    assert total_bytes <= MAX_PUBLIC_BYTES, f"BUDGET EXCEEDED: {total_bytes} > {MAX_PUBLIC_BYTES}"

    page_errors, console_errors, env_failures, hindi_json_requests = [], [], [], []

    from playwright.sync_api import sync_playwright

    report = {}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path="/opt/hatch/bin/hatch-chromium-sandbox", args=["--no-sandbox"]
            )
            ctx = browser.new_context(
                viewport={"width": 720, "height": 1600}, device_scale_factor=1,
                has_touch=True, is_mobile=True,
            )
            page = ctx.new_page()
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on("console", lambda msg: (
                env_failures.append(msg.text) if is_env_failure(msg.text)
                else console_errors.append(msg.text)
            ) if msg.type == "error" else None)
            page.on("request", lambda req: hindi_json_requests.append(req.url) if "hindi-dub.json" in req.url else None)

            page.goto(PAGE_URL, wait_until="load", timeout=20000)
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)

            # ---------- Defect 1: 4-Ghibli per-anime theming ----------
            ghibli = page.evaluate("""() => {
                const cfg = window.__BA178.config;
                const theme = window.__BA178.theme;
                const films = [
                    { id: "seed_my_neighbor_totoro", al: 523, want: { bgTop: "#0B2115", bgMid: "#07140D", accent: "#34A874" } },
                    { id: "seed_weathering_with_you", al: 106286, want: { bgTop: "#0A1D35", bgMid: "#071322", accent: "#4DA8F0" } },
                    { id: "seed_spirited_away", al: 199, want: { bgTop: "#231516", bgMid: "#130B0C", accent: "#A66E68" } },
                    { id: "seed_grave_of_the_fireflies", al: 578, want: { bgTop: "#1E1013", bgMid: "#10080A", accent: "#8B5D66" } }
                ];
                const out = [];
                for (const f of films) {
                    const a = window.__BA178.catalog.getAnimeById(f.id);
                    const t = theme.themeFor(a);
                    const vividOrange = (() => {
                        const rgb = cfg.hexToRgb(t.accent);
                        const hsl = cfg.rgbToHsl(rgb.r, rgb.g, rgb.b);
                        return hsl.h >= 18 && hsl.h <= 55 && hsl.s > 38;
                    })();
                    out.push({ id: f.id, title: a.title, theme: t, want: f.want,
                        presetMatch: t.bgTop === f.want.bgTop && t.bgMid === f.want.bgMid && t.accent === f.want.accent,
                        accentIsRose: t.accent.toUpperCase() === "#FF4081", vividOrange });
                }
                // Generic-path unit checks (no preset): vivid orange remaps, green/blue keep hue
                const uOrange = theme.themeFor({ coverColor: "#F97316" });
                const uGold = theme.themeFor({ coverColor: "#EAB308" });
                const uGreen = theme.themeFor({ coverColor: "#3D9970" });
                const uBlue = theme.themeFor({ coverColor: "#3B82F6" });
                const uUmber = theme.themeFor({ coverColor: "#8A6D4B" });
                const hslOf = (hex) => { const r = cfg.hexToRgb(hex); return cfg.rgbToHsl(r.r, r.g, r.b); };
                return { films: out,
                    unit: {
                        orangeAccent: uOrange.accent, orangeIsRose: uOrange.accent.toUpperCase() === "#FF4081",
                        goldAccent: uGold.accent, goldIsRose: uGold.accent.toUpperCase() === "#FF4081",
                        greenH: hslOf(uGreen.accent).h, blueH: hslOf(uBlue.accent).h,
                        umberH: hslOf(uUmber.accent).h, umberS: Math.round(hslOf(uUmber.accent).s),
                        umberAccent: uUmber.accent,
                    } };
            }""")
            report["defect1_theme_unit"] = ghibli
            assert all(f["presetMatch"] for f in ghibli["films"]), f"Preset mismatch: {ghibli['films']}"
            assert all(not f["accentIsRose"] and not f["vividOrange"] for f in ghibli["films"])
            assert len({f["theme"]["accent"] for f in ghibli["films"]}) == 4, "4 films need 4 distinct accents"
            assert ghibli["unit"]["orangeIsRose"] and ghibli["unit"]["goldIsRose"], f"Vivid orange/gold not remapped: {ghibli['unit']}"
            assert 120 <= ghibli["unit"]["greenH"] <= 170 and 190 <= ghibli["unit"]["blueH"] <= 230, f"Green/blue hue lost: {ghibli['unit']}"
            assert 18 <= ghibli["unit"]["umberH"] <= 55 and ghibli["unit"]["umberS"] <= 29, f"Umber must stay muted: {ghibli['unit']}"

            # Defect 1 live-DOM: open each film's Detail, assert computed vars + contrast + scroll + reset
            live = []
            for film_id in ("seed_my_neighbor_totoro", "seed_weathering_with_you", "seed_spirited_away", "seed_grave_of_the_fireflies"):
                page.evaluate("(id) => window.__BA178.detail.open(id)", film_id)
                page.wait_for_function("() => !document.getElementById('detailModal').hidden", timeout=5000)
                page.wait_for_timeout(250)
                r = page.evaluate("""() => {
                    const cfg = window.__BA178.config;
                    const m = document.getElementById("detailModal");
                    const cs = getComputedStyle(m);
                    const bgTop = cs.getPropertyValue("--dt-bg-top").trim();
                    const accent = cs.getPropertyValue("--dt-accent").trim();
                    const title = document.getElementById("detailTitle");
                    const tcs = title ? getComputedStyle(title) : null;
                    const sheet = document.getElementById("detailSheet");
                    const kids = sheet ? Array.from(sheet.querySelectorAll(":scope > #detailInfo, :scope > #detailWatchOrder, :scope > #detailGallery, :scope > #detailEpisodes")).map((el) => el.id) : [];
                    const order = sheet ? Array.from(sheet.children).map((el) => el.id || el.className.split(" ")[0]) : [];
                    let atBottom = false;
                    if (sheet) { sheet.scrollTop = sheet.scrollHeight; atBottom = sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 2; }
                    const rgb = cfg.hexToRgb(bgTop);
                    const hsl = rgb ? cfg.rgbToHsl(rgb.r, rgb.g, rgb.b) : null;
                    return {
                        bgTop, accent,
                        titleContrast: Number(cfg.contrastRatio("#FFFFFF", bgTop).toFixed(2)),
                        titleColor: tcs ? tcs.color : "",
                        sheetScrollH: sheet ? sheet.scrollHeight : 0, sheetClientH: sheet ? sheet.clientHeight : 0,
                        atBottom, order, kids,
                        accentHsl: hsl,
                        ctaBg: (() => { const b = document.querySelector(".dt-cta"); return b ? getComputedStyle(b).backgroundImage : ""; })(),
                    };
                }""")
                live.append({"id": film_id, **r})
                page.click("#detailCloseBtn")
                page.wait_for_function("() => document.getElementById('detailModal').hidden === true", timeout=5000)
            report["defect1_theme_live"] = live
            for f in live:
                assert f["titleContrast"] >= 7.0, f"Title contrast < 7:1 for {f['id']}: {f}"
                assert f["atBottom"], f"Detail sheet did not reach bottom for {f['id']}: {f}"
                assert f["order"][:4] == ["detailInfo", "detailWatchOrder", "detailGallery", "detailEpisodes"], f"Wrong section order for {f['id']}: {f['order']}"
                assert f["accentHsl"] and not (18 <= f["accentHsl"]["h"] <= 55 and f["accentHsl"]["s"] > 38), f"Vivid orange accent live for {f['id']}: {f}"
                assert "#FF4081" not in f["accent"].upper(), f"Accent is rose for {f['id']}: {f}"
                assert "255, 64, 129" in f["ctaBg"] or "rgb(255, 64, 129)" in f["ctaBg"], f"Detail CTA must stay rose for {f['id']}: {f['ctaBg']}"
            reset = page.evaluate("""() => {
                const m = document.getElementById("detailModal");
                const cs = getComputedStyle(m);
                return {
                    dtAccent: cs.getPropertyValue("--dt-accent").trim(),
                    dtBgTop: cs.getPropertyValue("--dt-bg-top").trim(),
                    inlineDt: m.style.getPropertyValue("--dt-accent"),
                    heroCta: (() => { const b = document.getElementById("heroWatchBtn"); return b ? getComputedStyle(b).backgroundImage : ""; })(),
                };
            }""")
            report["defect1_reset"] = reset
            assert reset["inlineDt"] == "", f"--dt-accent not reset on close: {reset}"
            assert reset["dtAccent"].upper() == "#FF4081", f"Detail accent default must be rose after close: {reset}"

            # ---------- Defect 2: Home schedule / bind / counts ----------
            d2 = page.evaluate("""() => {
                const epRow = document.getElementById("homeEpisodesRow");
                const epCards = epRow ? epRow.querySelectorAll(".ba-ep-card").length : 0;
                const skeletons = epRow ? epRow.querySelectorAll(".ba-skeleton").length : 0;
                const trHead = document.querySelector("#homeTopRatedSec .ba-sec-count");
                const trCards = document.querySelectorAll("#homeTopRatedRow .ba-card").length;
                const seHead = document.querySelector("#homeSeasonalSec .ba-sec-title");
                const seCount = document.querySelector("#homeSeasonalSec .ba-sec-count");
                const seCards = document.querySelectorAll("#homeSeasonalRow .ba-card").length;
                const epTabs = Array.from(document.querySelectorAll("#homeEpisodesSec .ba-pill")).map((b) => b.textContent.trim());
                return { epCards, skeletons, trCount: trHead ? trHead.textContent.trim() : "", trCards,
                    seTitle: seHead ? seHead.textContent.trim() : "", seCount: seCount ? seCount.textContent.trim() : "", seCards, epTabs };
            }""")
            report["defect2_home"] = d2
            assert d2["epCards"] > 0 and d2["skeletons"] == 0, f"New Episodes must render fallback cards at 0ms: {d2}"
            assert d2["epTabs"] == ["Today", "Yesterday", "Tomorrow", "All"], f"Tab order wrong: {d2}"
            assert d2["trCount"] == str(d2["trCards"]) and d2["trCards"] == 12, f"Top Rated count must equal cards (12): {d2}"
            assert "Winter 2026" in d2["seTitle"] and d2["seCards"] == 12 and d2["seCount"] == "12", f"Winter 2026 must show 12: {d2}"
            # Tab switching must not clobber: Today -> Tomorrow -> Today keeps cards
            page.click('#homeEpisodesSec [data-ep-tab="tomorrow"]')
            page.wait_for_timeout(200)
            page.click('#homeEpisodesSec [data-ep-tab="today"]')
            page.wait_for_timeout(200)
            d2b = page.evaluate("""() => ({
                todayCards: document.querySelectorAll("#homeEpisodesRow .ba-ep-card").length,
                liveScheduleKept: true })""")
            assert d2b["todayCards"] > 0, f"Today cards lost after tab switch: {d2b}"
            # Nested-button guard: a button[data-action] inside a home card must NOT open Detail
            guard = page.evaluate("""() => {
                const card = document.querySelector("#homeTrendingRow [data-anime-id]");
                if (!card) return { skipped: true };
                const btn = document.createElement("button");
                btn.setAttribute("data-action", "toggle-list");
                btn.textContent = "x";
                card.appendChild(btn);
                btn.click();
                const opened = !document.getElementById("detailModal").hidden;
                btn.remove();
                return { opened };
            }""")
            report["defect2_bind_guard"] = guard
            assert guard.get("opened") is False, f"Nested button opened Detail: {guard}"

            # ---------- Defect 3: Hindi Dub inlined, zero fetch ----------
            d3 = page.evaluate("""() => {
                const rows = window.__BA178.HINDI_DUB_DATA;
                const counts = window.__BA178.weekly.getHindiCounts();
                return { rowsLen: Array.isArray(rows) ? rows.length : 0,
                    firstRow: Array.isArray(rows) && rows.length ? rows[0] : null,
                    counts };
            }""")
            report["defect3_hindi"] = d3
            assert d3["rowsLen"] == 117, f"Hindi rows must be 117: {d3}"
            assert d3["counts"]["total"] == 117 and d3["counts"]["running"] == 27, f"Hindi counts wrong: {d3}"
            assert hindi_json_requests == [], f"hindi-dub.json was fetched: {hindi_json_requests}"
            page.click('#bottomNav .bottom-nav-btn[data-tab="WEEKLY"]')
            page.wait_for_timeout(400)
            wk = page.evaluate("""() => ({
                text: (document.getElementById("weeklyMount") || {}).textContent || "",
            })""")
            assert "Hindi Dub" in wk["text"] and "117 titles" in wk["text"], f"Weekly Hindi section wrong: {wk['text'][:200]}"
            page.click('#bottomNav .bottom-nav-btn[data-tab="HOME"]')

            # Defect 4: Trailer modal (already-correct verification)
            # NOTE: the hero banner image is remote (AniList CDN) and cannot
            # load in this sandbox (no internet in Chromium) — the trailer
            # button/iframe are local DOM, so no image-load wait is used here.
            page.evaluate("() => { window.scrollTo(0, 0); window.__BA178.hero.goToSlide(0); }")
            page.wait_for_selector("#heroTrailerBtn", state="visible", timeout=10000)
            page.click("#heroTrailerBtn")
            page.wait_for_function("() => !document.getElementById('trailerModal').hidden", timeout=5000)
            page.wait_for_timeout(1200)
            d4 = page.evaluate("""() => {
                const f = document.getElementById("trailerEmbedFrame");
                const modal = document.getElementById("trailerModal");
                const nav = document.getElementById("bottomNav");
                const mr = modal.getBoundingClientRect();
                const nr = nav.getBoundingClientRect();
                return {
                    iframeSrc: f ? f.getAttribute("src") : "",
                    refPolicy: f ? f.getAttribute("referrerpolicy") : "",
                    allow: f ? f.getAttribute("allow") : "",
                    allowFs: f ? f.hasAttribute("allowfullscreen") : false,
                    fsBtns: document.querySelectorAll("#trailerFsBtn").length,
                    hdPills: document.querySelectorAll(".ba-trailer-hd-pill").length,
                    modalBottom: Math.round(mr.bottom),
                    navTop: Math.round(nr.top),
                    navVisible: nr.height > 0 && getComputedStyle(nav).position === "fixed",
                    overscroll: getComputedStyle(document.getElementById("trailerMount")).overscrollBehavior,
                };
            }""")
            report["defect4_trailer"] = d4
            assert d4["iframeSrc"].startswith("https://www.youtube.com/embed/"), f"Bad embed src: {d4}"
            assert d4["refPolicy"] == "strict-origin-when-cross-origin", f"referrerpolicy wrong: {d4}"
            assert "autoplay" in d4["allow"] and "fullscreen" in d4["allow"], f"allow attr wrong: {d4}"
            assert d4["allowFs"] and d4["fsBtns"] == 1 and d4["hdPills"] == 1, f"Fullscreen/HD pill wrong: {d4}"
            assert d4["modalBottom"] == 1542, f"Trailer modal must stop at 1542 (58px above bottom): {d4}"
            assert d4["navVisible"] and d4["navTop"] == 1542 and d4["navTop"] == d4["modalBottom"], f"Bottom nav must sit exactly below the modal (top 1542, height 58): {d4}"
            assert d4["overscroll"] == "contain", f"trailerMount overscroll wrong: {d4}"
            # Fullscreen enter/exit via the in-modal button
            page.click("#trailerFsBtn")
            page.wait_for_timeout(600)
            fs1 = page.evaluate("() => Boolean(document.fullscreenElement)")
            if fs1:
                page.keyboard.press("Escape")
                page.wait_for_timeout(400)
            fs2 = page.evaluate("() => Boolean(document.fullscreenElement)")
            report["defect4_fullscreen"] = {"entered": fs1, "exited": not fs2}
            assert fs1, "Fullscreen did not enter from the trailer FS button"
            assert not fs2, "Fullscreen did not exit on Escape"
            # Escape may also close the modal (router Escape handler) — close only if still open
            modal_still_open = page.evaluate("() => !document.getElementById('trailerModal').hidden")
            if modal_still_open:
                page.click("#trailerCloseBtn")
            page.wait_for_function("() => document.getElementById('trailerModal').hidden === true", timeout=5000)
            report["defect4_fullscreen"]["escapeClosedModal"] = not modal_still_open

            # ---------- Defect 5: weekly sync week key ----------
            # runSync early-returns WITHOUT storing the key when offline
            # (navigator.onLine === false) — that is correct: an offline
            # "sync" did not run, so the next online foreground must retry.
            # The sandbox Chromium is offline, so the boot sync is a no-op
            # here; the full path is tested by forcing navigator.onLine.
            d5 = page.evaluate("""() => {
                const ws = window.__BA178.weeklySync;
                const key = localStorage.getItem("bitanime_weekly_sync_week_v178") || "";
                const wk = ws.getWeekKey(Date.now());
                return { storedKey: key, currentKey: wk, nextSyncAt: ws.getNextSyncAt(), now: Date.now(),
                    onLine: navigator.onLine };
            }""")
            report["defect5_sync"] = d5
            assert page.evaluate("""(k) => {
                const d = new Date(k + "T00:00:00Z");
                return /^\\d{4}-\\d{2}-\\d{2}$/.test(k) && d.getUTCDay() === 0;
            }""", d5["currentKey"]), f"Week key must be a Sunday-anchored YYYY-MM-DD: {d5}"
            assert d5["nextSyncAt"] > d5["now"], f"Midnight timer not armed: {d5}"
            assert d5["onLine"] is False, f"Sandbox expected offline for this test: {d5}"
            assert d5["storedKey"] == "", f"Offline boot must NOT store the week key (sync did not run): {d5}"
            # Offline: stale key must stay stale after checkWeek (retry later)
            page.evaluate("""() => { localStorage.setItem("bitanime_weekly_sync_week_v178", "2000-01-02"); }""")
            page.evaluate("() => window.__BA178.weeklySync.checkWeek()")
            page.wait_for_timeout(1500)
            d5_off = page.evaluate("() => localStorage.getItem('bitanime_weekly_sync_week_v178')")
            assert d5_off == "2000-01-02", f"Offline checkWeek must not store the key: {d5_off}"
            # Online (forced): the same stale key must now re-run the sync and store the current key
            page.evaluate("""() => {
                Object.defineProperty(window.navigator, "onLine", { value: true, configurable: true });
            }""")
            page.evaluate("() => window.__BA178.weeklySync.checkWeek()")
            page.wait_for_function(
                """(wk) => localStorage.getItem("bitanime_weekly_sync_week_v178") === wk""",
                arg=d5["currentKey"], timeout=60000)
            d5b = page.evaluate("() => localStorage.getItem('bitanime_weekly_sync_week_v178')")
            assert d5b == d5["currentKey"], f"Stale week key did not re-arm: {d5b}"
            report["defect5_sync"]["onlineRearm"] = d5b

            # ---------- Defect 6.1: episode with no video must NOT enter video mode ----------
            page.evaluate("(id) => window.__BA178.detail.open(id)", "seed_demon_slayer")
            page.wait_for_function("() => !document.getElementById('detailModal').hidden", timeout=5000)
            page.wait_for_timeout(300)
            page.click("#dtEpList .dt-ep[data-ep='1']")
            page.wait_for_timeout(400)
            e61 = page.evaluate("""() => ({
                videoMode: Boolean(document.getElementById("detailVideo")),
                episodesStillThere: Boolean(document.getElementById("detailEpisodes")),
                toast: (document.getElementById("toastHost") || {}).textContent || "",
            })""")
            report["defect6_1_no_video"] = e61
            assert not e61["videoMode"] and e61["episodesStillThere"], f"No-video episode entered video mode: {e61}"
            assert "No video uploaded" in e61["toast"], f"Expected no-video toast: {e61}"
            # With a Cloud video assigned, the same tap MUST enter video mode
            page.evaluate("""() => {
                const a = window.__BA178.catalog.getAnimeById("seed_demon_slayer");
                window.__BA178.cloud.assignEpisode(a.anilistId, 0, 1, { driveFileId: "drv_test_fix6", fileName: "ep1.mp4", title: a.title });
            }""")
            page.click("#dtEpList .dt-ep[data-ep='1']")
            page.wait_for_timeout(400)
            e61b = page.evaluate("""() => ({
                videoMode: Boolean(document.getElementById("detailVideo")),
                backBtn: Boolean(document.querySelector('[data-action="back-detail"]')),
            })""")
            assert e61b["videoMode"] and e61b["backBtn"], f"Video episode did not enter video mode: {e61b}"
            page.click('[data-action="back-detail"]')
            page.wait_for_timeout(300)
            assert page.evaluate("() => Boolean(document.getElementById('detailEpisodes'))"), "Back to details failed"
            report["defect6_1_with_video"] = e61b
            page.click("#detailCloseBtn")

            # ---------- Defect 6.2: MOVIE hero label + deck uniqueness ----------
            # The deck is shuffled at boot; MOVIEs can only appear in the
            # popular/classic slots, so a given shuffle may hold none — reload
            # (max 6) until a MOVIE slide appears, then assert its label.
            d62 = None
            for _attempt in range(6):
                d62 = page.evaluate("""() => {
                    const deck = window.__BA178.hero.getDeck();
                    const ids = deck.map((s) => s.anime.id);
                    const badges = deck.map((s) => s.badge);
                    const movieIdx = deck.findIndex((s) => String(s.anime.format || "").toUpperCase() === "MOVIE");
                    return { deckLen: deck.length, uniqueIds: new Set(ids).size,
                        tr1: badges.filter((b) => /^TRENDING #1\\b/.test(b)).length,
                        trNums: badges.filter((b) => /^TRENDING #/.test(b)).map((b) => b.match(/#(\\d+)/)[1]),
                        movieIdx, movieId: movieIdx >= 0 ? deck[movieIdx].anime.id : "" };
                }""")
                assert d62["deckLen"] == 18 and d62["uniqueIds"] == 18, f"Deck must be 18 unique slides: {d62}"
                assert d62["tr1"] == 1 and sorted(d62["trNums"]) == ["1", "2", "3", "4"], f"TRENDING #1..#4 must be unique: {d62}"
                if d62["movieIdx"] >= 0:
                    break
                page.reload(wait_until="load")
                page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)
            report["defect6_2_deck"] = d62
            assert d62["movieIdx"] >= 0, f"No MOVIE slide appeared in 6 shuffles — cannot verify 'Watch Movie' label: {d62}"
            page.evaluate("(i) => window.__BA178.hero.goToSlide(i)", d62["movieIdx"])
            page.wait_for_timeout(300)
            lbl = page.evaluate("() => document.getElementById('heroWatchLabel').textContent.trim()")
            assert lbl == "Watch Movie", f"MOVIE hero label must be 'Watch Movie', got {lbl!r} for {d62['movieId']}"
            report["defect6_2_movie_label"] = {"label": lbl, "movieId": d62["movieId"]}
            # Unwatched TV slide never shows Continue
            page.evaluate("() => window.__BA178.hero.goToSlide(0)")
            page.wait_for_timeout(300)
            lbl0 = page.evaluate("() => document.getElementById('heroWatchLabel').textContent.trim()")
            assert lbl0 == "Start Watching E1", f"Slide 0 label must be 'Start Watching E1', got {lbl0!r}"

            # ---------- Appetize round (2026-12-25 12:43 +06): defects 1-5 ----------
            # Appetize-1: detail sheet is the SINGLE scroller; dead #detailModal
            # block removed (background must stay black); the exclusion bridge
            # is guarded (window.BitAnimeAndroid is undefined in this sandbox,
            # so open() succeeding with 0 page errors proves the guard).
            page.evaluate("(id) => window.__BA178.detail.open(id)", "seed_demon_slayer")
            page.wait_for_function("() => !document.getElementById('detailModal').hidden", timeout=5000)
            page.wait_for_timeout(300)
            a1 = page.evaluate("""() => {
                const sheet = document.getElementById("detailSheet");
                const content = document.getElementById("detailContent");
                const modal = document.getElementById("detailModal");
                const mcs = getComputedStyle(modal);
                const scs = getComputedStyle(sheet);
                const ccs = getComputedStyle(content);
                sheet.scrollTop = 2000;
                return {
                    sheetOverflowY: scs.overflowY,
                    sheetScrollH: sheet.scrollHeight, sheetClientH: sheet.clientHeight,
                    sheetTopStuck: sheet.scrollTop,
                    contentTop: content.scrollTop,
                    contentFlex: ccs.flex, contentOverflowY: ccs.overflowY,
                    modalBg: mcs.backgroundColor, modalDisplay: mcs.display, modalOverflow: mcs.overflow,
                    noAndroidBridge: typeof window.BitAnimeAndroid === "undefined",
                };
            }""")
            report["appetize1_single_scroller"] = a1
            assert a1["sheetOverflowY"] == "auto", f"Detail sheet must scroll: {a1}"
            assert a1["sheetScrollH"] > a1["sheetClientH"] and a1["sheetTopStuck"] == 2000, f"Sheet scroll did not stick: {a1}"
            assert a1["contentTop"] == 0, f"detailContent must not be a second scroller: {a1}"
            assert a1["contentFlex"] == "1 1 auto" and a1["contentOverflowY"] == "visible", f"detailContent sizing wrong: {a1}"
            assert a1["modalBg"] == "rgb(0, 0, 0)" and a1["modalDisplay"] == "flex" and a1["modalOverflow"] == "hidden", f"Detail modal chrome wrong after dead-block removal: {a1}"
            assert a1["noAndroidBridge"], f"Unexpected native bridge in sandbox: {a1}"
            # Gallery eager first 2 (Appetize-4, checked here while detail is open)
            a4gal = page.evaluate("""() => Array.from(document.querySelectorAll("#dtGalGrid img")).map((im) => im.getAttribute("loading"))""")
            report["appetize4_gallery_loading"] = a4gal
            assert len(a4gal) >= 2, f"Gallery must have at least 2 stills: {a4gal}"
            assert a4gal[:2] == ["eager", "eager"], f"First 2 gallery stills must be eager: {a4gal}"
            assert all(v == "lazy" for v in a4gal[2:]), f"Gallery stills past the first 2 must stay lazy: {a4gal}"
            # Shimmer on a pending gallery tile + episode thumb (Appetize-4)
            a4shim = page.evaluate("""() => {
                const tile = document.querySelector(".dt-gal-item");
                const img = document.querySelector(".dt-ep-t");
                const cs = tile ? getComputedStyle(tile) : null;
                return { tileBg: cs ? cs.backgroundImage : "", tileAnim: cs ? cs.animationName : "",
                    epThumbBg: img ? getComputedStyle(img).backgroundImage : "" };
            }""")
            report["appetize4_detail_shimmer"] = a4shim
            assert "linear-gradient" in a4shim["tileBg"] and a4shim["tileAnim"] == "dtShimmer", f"Gallery tile must shimmer while pending: {a4shim}"
            assert "linear-gradient" in a4shim["epThumbBg"], f"Episode thumb must shimmer while pending: {a4shim}"
            page.click("#detailCloseBtn")
            page.wait_for_function("() => document.getElementById('detailModal').hidden === true", timeout=5000)

            # Appetize-2: one X in search, and it goes back (P88)
            a2 = page.evaluate("""() => ({
                clearBtnGone: document.getElementById("searchClearTextBtn") === null,
                backBtns: document.querySelectorAll("#searchOverlay .overlay-close-btn").length,
            })""")
            report["appetize2_one_x"] = a2
            assert a2["clearBtnGone"] and a2["backBtns"] == 1, f"Search must have exactly one X: {a2}"
            page.click("#topSearchBtn")
            page.wait_for_function("() => !document.getElementById('searchOverlay').hidden", timeout=5000)
            page.fill("#searchInput", "Bleach")
            page.wait_for_timeout(300)
            a2b = page.evaluate("""() => ({
                exact: (document.getElementById("searchResultsMount") || {}).textContent || "",
                inputVal: document.getElementById("searchInput").value,
            })""")
            assert "Exact match" in a2b["exact"], f"Bleach search must show Exact match: {a2b}"
            page.click("#searchBackCloseBtn")
            page.wait_for_function("() => document.getElementById('searchOverlay').hidden === true", timeout=5000)
            a2c = page.evaluate("""() => ({
                homeActive: document.getElementById("view-home").classList.contains("is-active"),
                inputAfter: document.getElementById("searchInput").value,
            })""")
            report["appetize2_back"] = a2c
            assert a2c["homeActive"], f"Search X must return to Home: {a2c}"
            # Reopen: query must be cleared, no stale results
            page.click("#topSearchBtn")
            page.wait_for_function("() => !document.getElementById('searchOverlay').hidden", timeout=5000)
            page.wait_for_timeout(200)
            a2d = page.evaluate("""() => ({
                inputVal: document.getElementById("searchInput").value,
                mountText: (document.getElementById("searchResultsMount") || {}).textContent || "",
            })""")
            assert a2d["inputVal"] == "" and "Type a title" in a2d["mountText"], f"Reopened search must be fresh: {a2d}"
            # Open from MYLIST: X must return to MYLIST
            page.click("#searchBackCloseBtn")
            page.wait_for_function("() => document.getElementById('searchOverlay').hidden === true", timeout=5000)
            page.click('#bottomNav .bottom-nav-btn[data-tab="MYLIST"]')
            page.wait_for_timeout(400)
            page.click("#topSearchBtn")
            page.wait_for_function("() => !document.getElementById('searchOverlay').hidden", timeout=5000)
            page.click("#searchBackCloseBtn")
            page.wait_for_function("() => document.getElementById('searchOverlay').hidden === true", timeout=5000)
            a2e = page.evaluate("() => document.getElementById('view-mylist').classList.contains('is-active')")
            assert a2e, "Search X opened from My List must return to My List"
            report["appetize2_back_from_mylist"] = a2e
            page.click('#bottomNav .bottom-nav-btn[data-tab="HOME"]')

            # Appetize-3: trailer X closes on touchstart too (first tap), no double-fire
            page.evaluate("() => { window.scrollTo(0, 0); window.__BA178.hero.goToSlide(0); }")
            page.wait_for_selector("#heroTrailerBtn", state="visible", timeout=10000)
            page.click("#heroTrailerBtn")
            page.wait_for_function("() => !document.getElementById('trailerModal').hidden", timeout=5000)
            page.wait_for_timeout(800)
            a3 = page.evaluate("""() => {
                const tb = document.querySelector("#trailerModal .overlay-topbar");
                const tcs = tb ? getComputedStyle(tb) : null;
                const f = document.getElementById("trailerEmbedFrame");
                return { iframeSrc: f ? f.getAttribute("src") : "",
                    topbarPos: tcs ? tcs.position : "", topbarZ: tcs ? tcs.zIndex : "" };
            }""")
            assert a3["iframeSrc"].startswith("https://www.youtube.com/embed/"), f"Trailer embed must stay in-app: {a3}"
            assert a3["topbarPos"] == "relative" and a3["topbarZ"] == "2", f"Trailer topbar stacking wrong: {a3}"
            page.evaluate("""() => document.getElementById("trailerCloseBtn").dispatchEvent(new Event("touchstart", { bubbles: true, cancelable: true }))""")
            page.wait_for_function("() => document.getElementById('trailerModal').hidden === true", timeout=5000)
            a3b = page.evaluate("() => document.getElementById('trailerMount').innerHTML === ''")
            assert a3b, "Trailer mount must be cleared after touchstart close"
            page.evaluate("""() => document.getElementById("trailerCloseBtn").dispatchEvent(new Event("click", { bubbles: true, cancelable: true }))""")
            page.wait_for_timeout(200)
            a3c = page.evaluate("() => document.getElementById('trailerMount').innerHTML === '' && document.getElementById('trailerModal').hidden === true")
            assert a3c, "Click after a touchstart close must be a silent no-op"
            report["appetize3_touchstart_close"] = {"iframeKept": True, "topbarPos": a3["topbarPos"], "topbarZ": a3["topbarZ"], "mountCleared": a3b, "doubleFireSafe": a3c}

            # Appetize-4: pending tiles shimmer (never flat black); first screen eager
            a4 = page.evaluate("""() => {
                const art = document.querySelector("#homeTrendingRow .ba-card-art");
                const img = document.querySelector("#homeTrendingRow .ba-card-img");
                const acs = art ? getComputedStyle(art) : null;
                const ics = img ? getComputedStyle(img) : null;
                const loadingOf = (sel) => Array.from(document.querySelectorAll(sel)).map((im) => im.getAttribute("loading"));
                return {
                    artBg: acs ? acs.backgroundImage : "", artAnim: acs ? acs.animationName : "",
                    imgBg: ics ? ics.backgroundImage : "", imgAnim: ics ? ics.animationName : "",
                    trending: loadingOf("#homeTrendingRow .ba-card-img"),
                    topRated: loadingOf("#homeTopRatedRow .ba-card-img"),
                    popular: loadingOf("#homePopularRow .ba-card-img"),
                };
            }""")
            report["appetize4_home_shimmer_eager"] = a4
            assert "linear-gradient" in a4["artBg"] and a4["artAnim"] == "baHomeShimmer", f"Home card art must shimmer while pending: {a4}"
            assert "linear-gradient" in a4["imgBg"] and a4["imgAnim"] == "baHomeShimmer", f"Home card img must shimmer while pending (img paints its own bg): {a4}"
            for row in ("trending", "topRated", "popular"):
                assert a4[row][:5] == ["eager"] * 5, f"First 5 {row} cards must be eager: {a4[row]}"
                assert all(v == "lazy" for v in a4[row][5:]), f"{row} cards past the first 5 must stay lazy: {a4[row]}"
            page.click('#bottomNav .bottom-nav-btn[data-tab="MYLIST"]')
            page.wait_for_timeout(500)
            a4m = page.evaluate("""() => Array.from(document.querySelectorAll("#mylistMount .ba-card-img")).map((im) => im.getAttribute("loading"))""")
            report["appetize4_mylist_loading"] = a4m
            assert len(a4m) == 156, f"My List grid must show 156 posters: got {len(a4m)}"
            assert a4m[:10] == ["eager"] * 10, f"First 10 My List posters must be eager: {a4m[:12]}"
            assert all(v == "lazy" for v in a4m[10:]), "My List posters past the first 10 must stay lazy"

            # Appetize-5: badge ALWAYS equals the grid count (single source of truth)
            a5 = page.evaluate("""() => ({
                badge: document.getElementById("badgeMyList").textContent,
                listLen: window.__BA178.mylist.getList().length,
                cards: document.querySelectorAll("#mylistMount .ba-card").length,
                heading: (document.querySelector("#mylistMount .ba-sec-count") || {}).textContent || "",
            })""")
            report["appetize5_badge_eq_grid"] = a5
            assert a5["badge"] == "156" and a5["listLen"] == 156 and a5["cards"] == 156 and a5["heading"] == "156", f"Badge must equal grid (156): {a5}"
            page.click("#mylistMount [data-remove-id]")
            page.wait_for_timeout(400)
            a5b = page.evaluate("""() => ({
                badge: document.getElementById("badgeMyList").textContent,
                listLen: window.__BA178.mylist.getList().length,
                cards: document.querySelectorAll("#mylistMount .ba-card").length,
            })""")
            assert a5b == {"badge": "155", "listLen": 155, "cards": 155}, f"Badge must track a remove (155): {a5b}"
            report["appetize5_after_remove"] = a5b
            page.reload(wait_until="load")
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)
            page.wait_for_timeout(400)
            a5c = page.evaluate("""() => ({
                badge: document.getElementById("badgeMyList").textContent,
                listLen: window.__BA178.mylist.getList().length,
            })""")
            assert a5c == {"badge": "155", "listLen": 155}, f"Badge must survive a reload at 155: {a5c}"
            page.click('#bottomNav .bottom-nav-btn[data-tab="MYLIST"]')
            page.wait_for_timeout(400)
            a5d = page.evaluate("() => document.querySelectorAll('#mylistMount .ba-card').length")
            assert a5d == 155, f"Grid must show 155 after reload: {a5d}"
            report["appetize5_after_reload"] = {**a5c, "cards": a5d}
            page.click('#bottomNav .bottom-nav-btn[data-tab="HOME"]')

            # ---------- Regression spot checks ----------
            hero = page.evaluate("""() => {
                const root = document.getElementById("heroRoot");
                const r = root.getBoundingClientRect();
                const nav = document.getElementById("bottomNav");
                const ncs = getComputedStyle(nav);
                return { heroRect: { w: Math.round(r.width), h: Math.round(r.height) },
                    navBg: ncs.backgroundColor, navPos: ncs.position, navRadius: ncs.borderRadius };
            }""")
            report["regression_hero_nav"] = hero
            assert hero["heroRect"] == {"w": 720, "h": 1001}, f"Hero must be 720x1001: {hero}"
            assert hero["navBg"] == "rgb(0, 0, 0)" and hero["navPos"] == "fixed" and hero["navRadius"] == "0px"
            page.screenshot(path=str(SHOTS_DIR / "fix_720_hero.png"))
            browser.close()

        # ---- 360px spot-check ----
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path="/opt/hatch/bin/hatch-chromium-sandbox", args=["--no-sandbox"]
            )
            ctx = browser.new_context(
                viewport={"width": 360, "height": 800}, device_scale_factor=1,
                has_touch=True, is_mobile=True,
            )
            page = ctx.new_page()
            page.on("pageerror", lambda err: page_errors.append("360px: " + str(err)))
            page.on("console", lambda msg: (
                env_failures.append("360px: " + msg.text) if is_env_failure(msg.text)
                else console_errors.append("360px: " + msg.text)
            ) if msg.type == "error" else None)
            page.goto(PAGE_URL, wait_until="load", timeout=20000)
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)
            page.wait_for_timeout(800)
            m360 = page.evaluate("""() => {
                const root = document.getElementById("heroRoot");
                const r = root ? root.getBoundingClientRect() : { width: 0, height: 0 };
                return { heroW: Math.round(r.width), heroH: Math.round(r.height),
                    hOverflow: document.documentElement.scrollWidth > 360,
                    sections: document.querySelectorAll("#homeRowsMount .ba-home-sec").length };
            }""")
            report["spot_360px"] = m360
            assert m360["heroW"] == 360 and abs(m360["heroH"] - 501) <= 2, f"360px hero must be 360x501: {m360}"
            assert not m360["hOverflow"] and m360["sections"] == 6, f"360px layout wrong: {m360}"
            page.screenshot(path=str(SHOTS_DIR / "fix_360_home.png"))
            browser.close()
    finally:
        pass

    report["page_errors"] = page_errors
    report["console_errors"] = console_errors
    report["env_failures"] = env_failures
    print(json.dumps(report, indent=2))
    assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
    assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"
    print("ALL FIX-ROUND CHECKS PASSED AT 720x1600 + 360px WITH 0 JS ERRORS!")


if __name__ == "__main__":
    main()
