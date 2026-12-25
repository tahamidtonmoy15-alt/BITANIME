#!/usr/bin/env python3
"""
BitAnime Pro v178.0 (Build 260) — Headless Chromium Runtime Verification (720x1600)
Verifies M1 (shell, pink-red theme, no-orange, flat black tap-only bottom bar, Search X = Back,
Android back handshake), M2 (250+ deep-frozen deduplicated seed, Bleach 2026 185874/MAL 60636,
4 Ghibli/Shinkai films, reconciled Hindi Dub truth, exact-title enrich guard, boot repair,
4-provider 503 fallback), AND M3 (Crunchyroll-style 720x1001 wide-banner Hero, 540px banner stage,
below-image text, single TRENDING #1, Start Watching E1 + round trailer btn, 4px progress bar,
zero bookmark button, zero orange canvas pixels, Trailer/Detail open & close, tab isolation,
and hero ready <= 900 ms & JS heap <= 85 MB) with 0 JS errors and 0 console errors.
"""
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "android/app/src/main/assets/public"
SHOTS_DIR = Path(
    os.environ.get(
        "V178_SHOTS_DIR",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
        "33228e05-476e-49f9-ab6c-131c0d6a6a7e/scratch/v178_m3_shots",
    )
)
SHOTS_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(PUB_DIR)))
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()

    page_errors = []
    console_errors = []
    simulating_http_503 = False
    report = {}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(
                viewport={"width": 720, "height": 1600},
                device_scale_factor=1,
                has_touch=True,
                is_mobile=True,
            )
            page = ctx.new_page()
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            def on_console(msg):
                if msg.type != "error":
                    return
                if simulating_http_503 and "Failed to load resource: the server responded with a status of 503" in msg.text:
                    return
                console_errors.append(msg.text)

            page.on("console", on_console)

            # Seed stale legacy keys BEFORE first boot using sessionStorage gate so reload tests work cleanly
            page.add_init_script("""
                if (!sessionStorage.getItem("__v178_legacy_seeded")) {
                    sessionStorage.setItem("__v178_legacy_seeded", "1");
                    localStorage.setItem("v175_catalog_cache", "poison");
                    localStorage.setItem("animeList", '[{"title":"Wrong Stale Show"}]');
                    localStorage.setItem("bitanime_schema_ver", "v175.9_b255");
                    localStorage.setItem("bitanime_cloud_locks_v178", '{"drv_1":"185874"}');
                }
            """)

            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load", timeout=20000)
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)

            # =====================================================================
            # M1 CHECKS: Boot, Storage Purge, Theme, Bottom Bar, Tap-Only, Search X
            # =====================================================================
            boot = page.evaluate("""() => ({
                ready: window.__BITANIME_V178_READY === true,
                meta: window.__BITANIME_BUILD_META,
                v175Cache: localStorage.getItem("v175_catalog_cache"),
                animeListKey: localStorage.getItem("animeList"),
                cloudLocks: localStorage.getItem("bitanime_cloud_locks_v178"),
                schemaVer: localStorage.getItem("bitanime_schema_ver"),
                purgedCount: window.__BA178.state.data.purgedLegacyKeys
            })""")
            report["1_boot_and_storage"] = boot
            assert boot["ready"], f"App failed to boot: {boot}"
            assert boot["meta"] == {"version": "v178.0", "versionNum": "178.0", "build": "260"}, f"Version mismatch: {boot}"
            assert boot["v175Cache"] is None and boot["animeListKey"] is None, f"Stale legacy keys not purged: {boot}"
            assert boot["cloudLocks"] == '{"drv_1":"185874"}', f"Permanent cloud locks were damaged: {boot}"
            assert boot["schemaVer"] == "v178.0_b260", f"Schema version mismatch: {boot}"

            theme = page.evaluate("""() => {
                const parseRgb = (s) => {
                    const m = String(s || "").match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
                };
                const isOrange = (rgb) => {
                    if (!rgb) return false;
                    const [r, g, b] = rgb;
                    return r >= 200 && g >= 80 && g <= 195 && b <= 70;
                };
                const bfHits = [];
                const orangeHits = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    const bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
                    if (bf !== "none") bfHits.push(el.tagName + "#" + el.id + "=" + bf);
                    for (const prop of ["color", "backgroundColor", "borderTopColor", "borderBottomColor", "borderLeftColor", "borderRightColor"]) {
                        const rgb = parseRgb(cs[prop]);
                        if (isOrange(rgb)) orangeHits.push(el.tagName + "#" + el.id + "." + prop + "=" + cs[prop]);
                    }
                });
                const cfg = window.__BA178.config;
                const s1 = cfg.sanitizeAccentHex("#F97316", "#121319");
                const s2 = cfg.sanitizeAccentHex("#FFA500", "#121319");
                const hsl1 = cfg.rgbToHsl(...Object.values(cfg.hexToRgb(s1)));
                const hsl2 = cfg.rgbToHsl(...Object.values(cfg.hexToRgb(s2)));
                return {
                    bodyBg: getComputedStyle(document.body).backgroundColor,
                    activeTabColor: getComputedStyle(document.querySelector("#bottomNav .bottom-nav-btn.is-active")).color,
                    bfHits,
                    orangeHits,
                    sanitized1: { hex: s1, h: hsl1.h, cr: Number(cfg.contrastRatio(s1, "#121319").toFixed(2)) },
                    sanitized2: { hex: s2, h: hsl2.h, cr: Number(cfg.contrastRatio(s2, "#121319").toFixed(2)) }
                };
            }""")
            report["2_theme_and_hue_guard"] = theme
            assert theme["bodyBg"] == "rgb(0, 0, 0)"
            assert theme["activeTabColor"] == "rgb(255, 64, 129)"
            assert not theme["bfHits"] and not theme["orangeHits"], f"Theme violation: {theme}"
            for key in ("sanitized1", "sanitized2"):
                assert not (18 <= theme[key]["h"] <= 62) and theme[key]["cr"] >= 4.5

            nav = page.evaluate("""() => {
                window.scrollTo(0, document.documentElement.scrollHeight);
                const el = document.getElementById("bottomNav");
                const cs = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                const btns = Array.from(el.querySelectorAll(".bottom-nav-btn"));
                const labels = btns.map((b) => b.querySelector("span").textContent.trim());
                const btnBgs = btns.map((b) => getComputedStyle(b).backgroundColor);
                const btnRadii = btns.map((b) => getComputedStyle(b).borderRadius);
                const footerR = document.getElementById("appFooter").getBoundingClientRect();
                const borderTopRgb = (cs.borderTopColor.match(/\\d+/g) || []).map(Number);
                const res = {
                    rect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) },
                    position: cs.position,
                    bg: cs.backgroundColor,
                    radius: cs.borderRadius,
                    shadow: cs.boxShadow,
                    borderTopRgb,
                    labels,
                    btnBgs,
                    btnRadii,
                    gapAboveNav: Math.round(r.top - footerR.bottom),
                    docScrollHeight: document.documentElement.scrollHeight
                };
                window.scrollTo(0, 0);
                return res;
            }""")
            report["3_bottom_bar_geometry"] = nav
            assert nav["rect"] == {"left": 0, "right": 720, "width": 720, "height": 60, "top": 1540, "bottom": 1600}
            assert nav["position"] == "fixed" and nav["bg"] == "rgb(0, 0, 0)" and nav["radius"] == "0px" and nav["shadow"] == "none"
            assert all(c < 50 for c in nav["borderTopRgb"][:3])
            assert nav["labels"] == ["Home", "Weekly", "Download", "My List", "Cloud"]
            assert all(bg == "rgba(0, 0, 0, 0)" for bg in nav["btnBgs"]) and all(rad == "0px" for rad in nav["btnRadii"])
            assert abs(nav["gapAboveNav"]) <= 1, f"Gap above bottom nav detected: {nav}"

            # =====================================================================
            # M2.1: Seed Count, Immutability & Real-Data Audit (Zero Placeholders)
            # =====================================================================
            seed_audit = page.evaluate("""() => {
                const cat = window.__BA178.catalog;
                const cfg = window.__BA178.config;
                const all = cat.getAllAnime();
                let badPosters = 0, badGenres = 0, badSyn = 0, badSeasons = 0, orangeColors = 0, badMal60602 = 0, unfrozen = 0;
                let withStudio = 0, withDirector = 0, withCast = 0, withBanner = 0;
                for (const a of all) {
                    const s = cat.getSeedById(a.id);
                    if (!Object.isFrozen(s)) unfrozen += 1;
                    if (!a.poster || !/^https?:\\/\\//i.test(a.poster)) badPosters += 1;
                    if (!Array.isArray(a.genres) || !a.genres.length || a.genres.some(g => g.toLowerCase() === "anime")) badGenres += 1;
                    if (!a.synopsis || /<[^>]+>/.test(a.synopsis) || /official studio|series director|fetching poster/i.test(a.synopsis)) badSyn += 1;
                    if (!Array.isArray(a.seasons) || !a.seasons.length) badSeasons += 1;
                    if (a.malId === 60602 || a.seasons.some(x => x.malId === 60602)) badMal60602 += 1;
                    const rgb = cfg.hexToRgb(a.coverColor);
                    if (rgb) {
                        const hsl = cfg.rgbToHsl(rgb.r, rgb.g, rgb.b);
                        if (hsl.h >= 18 && hsl.h <= 62 && hsl.s >= 30) orangeColors += 1;
                    }
                    if (a.studio) withStudio += 1;
                    if (a.director) withDirector += 1;
                    if (a.cast && a.cast.length) withCast += 1;
                    if (a.banner) withBanner += 1;
                }
                // Prove strict-mode mutation throws on immutable seed
                let mutationThrew = false;
                const firstSeed = cat.getSeedById(all[0].id);
                const origTitle = firstSeed.title;
                try {
                    (function () { "use strict"; firstSeed.title = "MUTATED"; })();
                } catch (_) {
                    mutationThrew = true;
                }
                return {
                    count: all.length,
                    unfrozen,
                    mutationThrew,
                    titleIntact: firstSeed.title === origTitle,
                    badPosters,
                    badGenres,
                    badSyn,
                    badSeasons,
                    orangeColors,
                    badMal60602,
                    withStudio,
                    withDirector,
                    withCast,
                    withBanner
                };
            }""")
            report["m2_1_seed_audit"] = seed_audit
            assert seed_audit["count"] >= 250, f"Seed must have >=250 titles: {seed_audit}"
            assert seed_audit["unfrozen"] == 0 and seed_audit["mutationThrew"] and seed_audit["titleIntact"], f"Seed immutability broken: {seed_audit}"
            assert seed_audit["badPosters"] == 0 and seed_audit["badGenres"] == 0 and seed_audit["badSyn"] == 0, f"Data hygiene failure: {seed_audit}"
            assert seed_audit["badSeasons"] == 0 and seed_audit["orangeColors"] == 0 and seed_audit["badMal60602"] == 0, f"Integrity failure: {seed_audit}"
            assert seed_audit["withStudio"] >= 250 and seed_audit["withDirector"] >= 250 and seed_audit["withCast"] >= 100, f"Real credits too sparse: {seed_audit}"

            # =====================================================================
            # M2.2: Bleach 2026 (185874 / MAL 60636) & 4 Ghibli/Shinkai Films Audit
            # =====================================================================
            iconic = page.evaluate("""() => {
                const cat = window.__BA178.catalog;
                const b26 = cat.getAnimeById("al_185874");
                const bMain = cat.getAnimeById("seed_bleach");
                const bPart4 = bMain ? bMain.seasons.find(s => s.anilistId === 185874) : null;
                const films = [523, 106286, 199, 578].map(id => {
                    const a = cat.getAnimeByAnilistId(id);
                    return a ? { id: a.id, al: a.anilistId, mal: a.malId, title: a.title, studio: a.studio, director: a.director, cast: a.cast, duration: a.duration, color: a.coverColor, hasBanner: Boolean(a.banner) } : null;
                });
                return {
                    bleach2026: b26 ? { id: b26.id, al: b26.anilistId, mal: b26.malId, year: b26.year, eps: b26.episodes, status: b26.status, studio: b26.studio, cast: b26.cast } : null,
                    bleachMainPart4: bPart4 ? { al: bPart4.anilistId, mal: bPart4.malId, eps: bPart4.episodes, year: bPart4.year, status: bPart4.status } : null,
                    films,
                    distinctFilmColors: new Set(films.filter(Boolean).map(f => f.color)).size
                };
            }""")
            report["m2_2_bleach_and_ghibli"] = iconic
            assert iconic["bleach2026"] and iconic["bleach2026"]["al"] == 185874 and iconic["bleach2026"]["mal"] == 60636 and iconic["bleach2026"]["eps"] == 10 and iconic["bleach2026"]["status"] == "FINISHED", f"Bleach 2026 wrong: {iconic}"
            assert iconic["bleachMainPart4"] and iconic["bleachMainPart4"]["mal"] == 60636 and iconic["bleachMainPart4"]["eps"] == 10, f"Bleach Part 4 season wrong: {iconic}"
            assert all(f and f["studio"] and f["director"] and f["duration"] > 60 and len(f["cast"]) >= 2 for f in iconic["films"]), f"Ghibli/Shinkai films incomplete: {iconic}"
            assert iconic["distinctFilmColors"] == 4, f"4 reference films must have 4 distinct non-orange colors: {iconic}"

            # =====================================================================
            # M2.3: Single Reconciled Hindi Dub Truth + Search + Hero Pool
            # =====================================================================
            reconciled = page.evaluate("""() => {
                const cat = window.__BA178.catalog;
                const hList = cat.getHindiDubAnime();
                const hCat = cat.getByCategory("hindidub");
                const hCounts = cat.getHindiCounts();
                const hRun = cat.getRunningHindiDubAnime();
                const hp = cat.getHeroPool();
                const jjkSearch = cat.searchCatalog("jujutsu kaisen");
                const totoroSearch = cat.searchCatalog("totoro");
                return {
                    hListLen: hList.length,
                    hCatLen: hCat.length,
                    hCounts,
                    hRunLen: hRun.length,
                    heroWideCount: hp.trending.length + hp.popular.length + hp.classic.length,
                    jjkTopHit: jjkSearch[0] ? jjkSearch[0].title : null,
                    totoroTopHit: totoroSearch[0] ? totoroSearch[0].title : null
                };
            }""")
            report["m2_3_reconciled_hindi_and_search"] = reconciled
            assert reconciled["hListLen"] == reconciled["hCatLen"] == reconciled["hCounts"]["total"] >= 80, f"Hindi counts mismatch: {reconciled}"
            assert reconciled["hRunLen"] == reconciled["hCounts"]["running"] <= reconciled["hListLen"]
            assert reconciled["heroWideCount"] >= 100
            assert "jujutsu kaisen" in (reconciled["jjkTopHit"] or "").lower()
            assert "totoro" in (reconciled["totoroTopHit"] or "").lower()

            # =====================================================================
            # M2.4: Exact-Title-Match Enrich Guard & Render ID-Match Guard
            # =====================================================================
            guards = page.evaluate("""() => {
                const cat = window.__BA178.catalog;
                const jjk = cat.getSeedById("seed_jujutsu_kaisen");
                const ds = cat.getSeedById("seed_demon_slayer");
                const b26 = cat.getSeedById("al_185874");

                // 1. Wrong anime rejected (Solo Leveling onto JJK)
                const r1 = cat.applyEnrichmentPayload(jjk.id, { anilistId: 151807, title: "Solo Leveling", synopsis: "WRONG" });
                // 2. Sequel season rejected (Demon Slayer Entertainment District 142329 onto S1 101922)
                const r2 = cat.applyEnrichmentPayload(ds.id, { anilistId: 142329, title: "Demon Slayer: Entertainment District Arc" });
                // 3. 50%-fuzzy title rejected ("Demon Lord Retry" onto "Demon Slayer")
                const r3 = cat.applyEnrichmentPayload(ds.id, { title: "Demon Lord Retry" });
                // 4. Bogus MAL 60602 rejected on Bleach 2026
                const r4 = cat.applyEnrichmentPayload(b26.id, { anilistId: 185874, malId: 60602, title: b26.title });
                // 5. Valid exact match accepted -> attaches nextAiring ONLY, never overwrites seed title/synopsis/poster!
                const r5 = cat.applyEnrichmentPayload(jjk.id, {
                    anilistId: jjk.anilistId,
                    malId: jjk.malId,
                    title: "Jujutsu Kaisen",
                    synopsis: "SHOULD NOT OVERWRITE SEED",
                    poster: "https://evil.example/wrong.jpg",
                    nextAiring: { episode: 24, airingAt: 1798000000 }
                });
                const jjkAfter = cat.getAnimeById(jjk.id);
                // 6. Render ID-match guard
                const renderOk = cat.verifyRenderTarget(jjk.id, jjkAfter);
                const renderWrong = cat.verifyRenderTarget(jjk.id, cat.getAnimeById("seed_solo_leveling"));
                return {
                    wrongAnimeRejected: !r1.accepted,
                    sequelRejected: !r2.accepted,
                    fuzzyRejected: !r3.accepted,
                    mal60602Rejected: !r4.accepted,
                    exactAccepted: r5.accepted,
                    seedTitlePreserved: jjkAfter.title === jjk.title,
                    seedSynPreserved: jjkAfter.synopsis === jjk.synopsis,
                    seedPosterPreserved: jjkAfter.poster === jjk.poster,
                    nextAiringAttached: Boolean(jjkAfter.nextAiring && jjkAfter.nextAiring.episode === 24),
                    renderOk,
                    renderWrong
                };
            }""")
            report["m2_4_exact_match_and_render_guards"] = guards
            assert guards["wrongAnimeRejected"] and guards["sequelRejected"] and guards["fuzzyRejected"] and guards["mal60602Rejected"], f"Guard failed to reject bad payload: {guards}"
            assert guards["exactAccepted"] and guards["seedTitlePreserved"] and guards["seedSynPreserved"] and guards["seedPosterPreserved"] and guards["nextAiringAttached"], f"Valid exact enrich failed: {guards}"
            assert guards["renderOk"] and not guards["renderWrong"], f"Render ID guard failed: {guards}"

            # =====================================================================
            # M2.5: Boot Repair Reload Test (Poisoned localStorage -> Repaired!)
            # =====================================================================
            page.evaluate("""() => {
                localStorage.setItem("bitanime_enrich_v178", JSON.stringify({
                    "al_185874": { anilistId: 185874, malId: 60602, matchedTitle: "Bleach: Thousand-Year Blood War - The Calamity" },
                    "seed_jujutsu_kaisen": { anilistId: 151807, matchedTitle: "Solo Leveling", coverColor: "#F97316" },
                    "seed_demon_slayer": { anilistId: 101922, matchedTitle: "Demon Slayer", coverColor: "#F97316" },
                    "nonexistent_999": { anilistId: 999, matchedTitle: "Ghost" }
                }));
                localStorage.setItem("bitanime_library_v178", JSON.stringify({
                    "seed_jujutsu_kaisen": { listStatus: "WATCHING", watchedEps: { "0": [1, 2] }, inWeekly: true, weeklyDay: "Friday", title: "HACKED", poster: "bad" },
                    "unknown_id": { listStatus: "COMPLETED" }
                }));
            }""")
            page.reload(wait_until="load", timeout=20000)
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)

            repair = page.evaluate("""() => {
                const cat = window.__BA178.catalog;
                const cfg = window.__BA178.config;
                const stats = cat.getRepairStats();
                const enr = JSON.parse(localStorage.getItem("bitanime_enrich_v178") || "{}");
                const lib = JSON.parse(localStorage.getItem("bitanime_library_v178") || "{}");
                const dsCol = enr["seed_demon_slayer"] ? enr["seed_demon_slayer"].coverColor : "";
                const dsHsl = dsCol ? cfg.rgbToHsl(...Object.values(cfg.hexToRgb(dsCol))) : null;
                return {
                    stats,
                    bleachPoisonDropped: !enr["al_185874"],
                    jjkPoisonDropped: !enr["seed_jujutsu_kaisen"],
                    ghostDropped: !enr["nonexistent_999"],
                    dsColorSanitized: Boolean(dsHsl && !(dsHsl.h >= 18 && dsHsl.h <= 62)),
                    libHackedStripped: Boolean(lib["seed_jujutsu_kaisen"] && !("title" in lib["seed_jujutsu_kaisen"]) && !("poster" in lib["seed_jujutsu_kaisen"]) && lib["seed_jujutsu_kaisen"].listStatus === "WATCHING"),
                    libUnknownDropped: !lib["unknown_id"],
                    bleachIntactMal: cat.getAnimeById("al_185874").malId,
                    jjkIntactTitle: cat.getAnimeById("seed_jujutsu_kaisen").title
                };
            }""")
            report["m2_5_boot_repair"] = repair
            assert repair["bleachPoisonDropped"] and repair["jjkPoisonDropped"] and repair["ghostDropped"], f"Boot repair failed on enrich: {repair}"
            assert repair["dsColorSanitized"] and repair["libHackedStripped"] and repair["libUnknownDropped"], f"Boot repair failed on color/library: {repair}"
            assert repair["bleachIntactMal"] == 60636 and repair["jjkIntactTitle"] == "Jujutsu Kaisen"

            # =====================================================================
            # M2.6: 4-Provider Timeout/503 Fallback Test (Zero Errors, Local Fallback!)
            # =====================================================================
            provider_pats = ("**/graphql.anilist.co/**", "**/api.jikan.moe/**", "**/api.ani.zip/**", "**/kitsu.io/**")
            simulating_http_503 = True
            try:
                for pat in provider_pats:
                    page.route(pat, lambda route: route.fulfill(status=503, body="Service Unavailable"))

                api_fallback = page.evaluate("""async () => {
                    const api = window.__BA178.api;
                    api.clearCache();
                    api.setConfig({ timeoutMs: 250, retries: 1, backoffMs: 30 });
                    const rEnrich = await api.enrichAnimeById("al_185874");
                    const rEps = await api.fetchEpisodeMetaAndStills("al_185874", 0);
                    const rSched = await api.fetchLiveAiringSchedule();
                    return {
                        enrichOk: rEnrich.ok,
                        enrichSource: rEnrich.source,
                        enrichMal: rEnrich.anime ? rEnrich.anime.malId : 0,
                        epsOk: rEps.ok,
                        epsSource: rEps.source,
                        epsCount: rEps.episodes.length,
                        stillsCount: rEps.stills.length,
                        schedOk: rSched.ok,
                        schedSource: rSched.source,
                        schedTodayCount: rSched.schedule.today.length,
                        schedAllCount: rSched.schedule.all.length
                    };
                }""")
            finally:
                for pat in provider_pats:
                    page.unroute(pat)
                simulating_http_503 = False
            report["m2_6_api_503_fallback"] = api_fallback
            assert api_fallback["enrichOk"] and api_fallback["enrichSource"] == "local-seed" and api_fallback["enrichMal"] == 60636, f"Enrich fallback failed: {api_fallback}"
            assert api_fallback["epsOk"] and api_fallback["epsSource"] == "local-seed" and api_fallback["epsCount"] == 10 and api_fallback["stillsCount"] >= 2, f"Episode fallback failed: {api_fallback}"
            assert api_fallback["schedOk"] and api_fallback["schedSource"] == "local-fallback" and api_fallback["schedTodayCount"] > 0 and api_fallback["schedAllCount"] >= 50, f"Schedule fallback failed: {api_fallback}"

            # =====================================================================
            # M2.7: Tap-Only Tabs, No-Swipe, Search X = Back, Back Handshake & Heap
            # =====================================================================
            for tab_id, view_id in [("WEEKLY", "view-weekly"), ("DOWNLOADS", "view-downloads"), ("MYLIST", "view-mylist"), ("CLOUD", "view-cloud"), ("HOME", "view-home")]:
                page.click(f'#bottomNav .bottom-nav-btn[data-tab="{tab_id}"]')
                ok_tab = page.evaluate("(v) => document.getElementById(v).classList.contains('is-active')", view_id)
                assert ok_tab, f"Tab {tab_id} failed to activate {view_id}"

            swipe_after = page.evaluate("""() => {
                const target = document.getElementById("appMain");
                const mkTouch = (x, y) => new Touch({ identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y });
                target.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [mkTouch(640, 800)], changedTouches: [mkTouch(640, 800)] }));
                target.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [mkTouch(80, 800)], changedTouches: [mkTouch(80, 800)] }));
                target.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], changedTouches: [mkTouch(80, 800)] }));
                return window.__BA178.state.data.activeTab;
            }""")
            assert swipe_after == "HOME"

            page.click("#topSearchBtn")
            page.fill("#searchInput", "bleach")
            page.click("#searchBackCloseBtn")
            assert page.evaluate("() => document.getElementById('searchOverlay').hidden === true")

            page.click('#bottomNav .bottom-nav-btn[data-tab="CLOUD"]')
            back_res = page.evaluate("() => [window.__bitAnimeHandleBack(), window.__BA178.state.data.activeTab, window.__bitAnimeHandleBack()]")
            assert back_res == ["handled", "HOME", "exit"]

            heap_mb = page.evaluate("() => performance.memory ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : 0")
            report["m2_7_perf_and_nav"] = {"swipeAfter": swipe_after, "back": back_res, "usedJSHeapMB": heap_mb}
            assert heap_mb <= 85.0, f"JS heap exceeded 85 MB budget: {heap_mb} MB"

            # =====================================================================
            # M3: Crunchyroll-Style 720x1001 Wide-Banner Hero Verification
            # =====================================================================
            page.evaluate("() => { window.scrollTo(0, 0); window.__BA178.hero.goToSlide(0); }")
            page.wait_for_function("""() => {
                const img = document.getElementById("heroBannerImg");
                return Boolean(img && img.complete && img.naturalWidth > 0);
            }""", timeout=15000)
            # Allow detached CORS ambient canvas helper a brief moment to finish painting
            page.wait_for_timeout(450)
            page.screenshot(path=str(SHOTS_DIR / "01_m3_hero_720x1600.png"))

            hero_geom = page.evaluate("""() => {
                const root = document.getElementById("heroRoot");
                const stage = document.getElementById("heroBannerStage");
                const img = document.getElementById("heroBannerImg");
                const panel = document.getElementById("heroContentPanel");
                const eyebrow = document.getElementById("heroEyebrow");
                const title = document.getElementById("heroTitle");
                const chips = document.getElementById("heroChips");
                const genres = document.getElementById("heroGenres");
                const syn = document.getElementById("heroSynopsis");
                const watchBtn = document.getElementById("heroWatchBtn");
                const trailerBtn = document.getElementById("heroTrailerBtn");
                const progTrack = document.getElementById("heroProgressTrack");
                const actions = document.getElementById("heroActions");

                const rr = root.getBoundingClientRect();
                const sr = stage.getBoundingClientRect();
                const pr = panel.getBoundingClientRect();
                const tr = trailerBtn.getBoundingClientRect();
                const br = progTrack.getBoundingClientRect();

                const bookmarkHits = root.querySelectorAll("[aria-label*='bookmark' i], [aria-label*='save' i], .bookmark, [id*='bookmark' i]").length;
                const actionBtnCount = actions ? actions.querySelectorAll("button").length : 0;

                // Seed duplicate anilistId check
                const all = window.__BA178.catalog.getAllAnime();
                const alSet = new Set();
                let dupAlCount = 0;
                for (const a of all) {
                    if (a.anilistId) {
                        if (alSet.has(a.anilistId)) dupAlCount += 1;
                        alSet.add(a.anilistId);
                    }
                }

                // Deck tier order & single TRENDING #1 audit
                const deck = window.__BA178.hero.getDeck();
                const tierRank = { trending: 0, popular: 1, classic: 2 };
                let monotonicTiers = true;
                let prevRank = -1;
                const tiersPresent = new Set();
                for (const s of deck) {
                    const rk = tierRank[s.tier];
                    tiersPresent.add(s.tier);
                    if (rk === undefined || rk < prevRank) monotonicTiers = false;
                    prevRank = rk;
                }
                const tr1Count = deck.filter((s) => /^TRENDING #1\\b/.test(s.badge)).length;
                const zeroYearBadges = deck.filter((s) => /·\\s*0\\s*$/.test(s.badge)).length;
                const allWideBanners = deck.every((s) => /\\/banner\\//i.test(s.anime.banner || ""));

                // Ambient canvas pixel audit for ZERO orange pixels
                const canvas = document.getElementById("heroAmbientCanvas");
                const cctx = canvas.getContext("2d", { willReadFrequently: true });
                const data = cctx.getImageData(0, 0, canvas.width, canvas.height).data;
                const cfg = window.__BA178.config;
                let orangeCanvasPixels = 0;
                for (let i = 0; i < data.length; i += 4) {
                    const hsl = cfg.rgbToHsl(data[i], data[i + 1], data[i + 2]);
                    if (hsl.h >= 18 && hsl.h <= 62 && hsl.s >= 30 && hsl.l >= 14 && hsl.l <= 90) {
                        orangeCanvasPixels += 1;
                    }
                }

                // Full DOM orange & backdrop-filter re-audit with Hero mounted
                const parseRgb = (s) => {
                    const m = String(s || "").match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
                };
                const bfHits = [];
                const orangeDomHits = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    const bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
                    if (bf !== "none") bfHits.push(el.tagName + "#" + el.id);
                    for (const prop of ["color", "backgroundColor", "borderTopColor", "borderBottomColor", "borderLeftColor", "borderRightColor"]) {
                        const rgb = parseRgb(cs[prop]);
                        if (rgb) {
                            const hsl = cfg.rgbToHsl(rgb[0], rgb[1], rgb[2]);
                            if (hsl.h >= 18 && hsl.h <= 62 && hsl.s >= 30 && hsl.l >= 14 && hsl.l <= 90) {
                                orangeDomHits.push(el.tagName + "#" + el.id + "." + prop + "=" + cs[prop]);
                            }
                        }
                    }
                });

                const navEntry = performance.getEntriesByType("navigation")[0];
                const heroDomReadyMs = navEntry ? Math.round(navEntry.domContentLoadedEventEnd) : 0;

                return {
                    rootRect: { left: Math.round(rr.left), top: Math.round(rr.top), width: Math.round(rr.width), height: Math.round(rr.height) },
                    stageRect: { left: Math.round(sr.left), top: Math.round(sr.top), width: Math.round(sr.width), height: Math.round(sr.height), bottom: Math.round(sr.bottom) },
                    panelRect: { top: Math.round(pr.top), height: Math.round(pr.height), scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight },
                    img: { src: img.src, complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, isWideBannerUrl: /\\/banner\\//i.test(img.src) },
                    eyebrowText: eyebrow.textContent.trim(),
                    titleText: title.textContent.trim(),
                    chipsCount: chips.children.length,
                    genresText: genres.textContent.trim(),
                    synopsisText: syn.textContent.trim(),
                    watchBtnText: watchBtn.textContent.trim(),
                    trailerBtnRect: { width: Math.round(tr.width), height: Math.round(tr.height), radius: getComputedStyle(trailerBtn).borderRadius },
                    progressHeight: Math.round(br.height),
                    bookmarkHits,
                    actionBtnCount,
                    dupAlCount,
                    deckLen: deck.length,
                    monotonicTiers,
                    tiersPresent: Array.from(tiersPresent).sort(),
                    tr1Count,
                    zeroYearBadges,
                    allWideBanners,
                    orangeCanvasPixels,
                    bfHits,
                    orangeDomHits,
                    heroDomReadyMs,
                    slide0Id: root.getAttribute("data-anime-id")
                };
            }""")
            report["m3_1_hero_geometry_and_deck"] = hero_geom
            assert hero_geom["rootRect"]["left"] == 0 and hero_geom["rootRect"]["top"] == 0 and hero_geom["rootRect"]["width"] == 720 and abs(hero_geom["rootRect"]["height"] - 1001) <= 1, f"Hero total size wrong: {hero_geom['rootRect']}"
            assert hero_geom["stageRect"]["left"] == 0 and hero_geom["stageRect"]["top"] == 0 and hero_geom["stageRect"]["width"] == 720 and abs(hero_geom["stageRect"]["height"] - 540) <= 1, f"Hero banner stage size wrong: {hero_geom['stageRect']}"
            assert hero_geom["panelRect"]["top"] >= hero_geom["stageRect"]["bottom"] - 1, f"Text overlaps banner image: {hero_geom}"
            assert hero_geom["panelRect"]["scrollHeight"] <= hero_geom["panelRect"]["clientHeight"] + 2, f"Hero content clipped: {hero_geom['panelRect']}"
            assert hero_geom["img"]["complete"] and hero_geom["img"]["naturalWidth"] > hero_geom["img"]["naturalHeight"] and hero_geom["img"]["isWideBannerUrl"], f"Banner image invalid: {hero_geom['img']}"
            assert hero_geom["eyebrowText"].startswith("TRENDING #1"), f"Slide 0 badge must be TRENDING #1: {hero_geom['eyebrowText']}"
            assert hero_geom["watchBtnText"] == "Start Watching E1", f"Hero CTA text mismatch: {hero_geom['watchBtnText']}"
            assert hero_geom["trailerBtnRect"]["width"] == hero_geom["trailerBtnRect"]["height"] >= 40, f"Trailer button must be circular: {hero_geom['trailerBtnRect']}"
            assert hero_geom["progressHeight"] == 4, f"Progress bar must be 4px tall: {hero_geom['progressHeight']}"
            assert hero_geom["bookmarkHits"] == 0 and hero_geom["actionBtnCount"] == 2, f"Bookmark button leaked or wrong action count: {hero_geom}"
            assert hero_geom["dupAlCount"] == 0, f"Duplicate anilistIds in seed: {hero_geom['dupAlCount']}"
            assert hero_geom["monotonicTiers"] and hero_geom["tiersPresent"] == ["classic", "popular", "trending"], f"Hero tier order broken: {hero_geom}"
            assert hero_geom["tr1Count"] == 1 and hero_geom["zeroYearBadges"] == 0 and hero_geom["allWideBanners"], f"Hero deck badges/banners invalid: {hero_geom}"
            assert hero_geom["orangeCanvasPixels"] == 0 and not hero_geom["bfHits"] and not hero_geom["orangeDomHits"], f"Hero theme violation: {hero_geom}"
            assert hero_geom["heroDomReadyMs"] <= 900, f"Hero DOM ready > 900ms: {hero_geom['heroDomReadyMs']}"

            # M3.2: Slide 2 rotation (verify TRENDING #2, not duplicate TRENDING #1)
            page.evaluate("() => window.__BA178.hero.nextSlide()")
            page.wait_for_function("""(prevId) => {
                const r = document.getElementById("heroRoot");
                const img = document.getElementById("heroBannerImg");
                return Boolean(r && r.getAttribute("data-anime-id") !== prevId && img && img.complete && img.naturalWidth > 0);
            }""", arg=hero_geom["slide0Id"], timeout=15000)
            page.wait_for_timeout(350)
            slide2 = page.evaluate("""() => ({
                id: document.getElementById("heroRoot").getAttribute("data-anime-id"),
                eyebrow: document.getElementById("heroEyebrow").textContent.trim(),
                title: document.getElementById("heroTitle").textContent.trim(),
                naturalWidth: document.getElementById("heroBannerImg").naturalWidth,
                naturalHeight: document.getElementById("heroBannerImg").naturalHeight
            })""")
            report["m3_2_hero_slide2"] = slide2
            assert slide2["id"] != hero_geom["slide0Id"] and slide2["eyebrow"].startswith("TRENDING #2") and slide2["naturalWidth"] > slide2["naturalHeight"], f"Slide 2 check failed: {slide2}"
            page.screenshot(path=str(SHOTS_DIR / "02_m3_hero_slide2_720x1600.png"))

            # M3.3: Trailer Modal open, instant Up Next switch & X close cleanup
            page.click("#heroTrailerBtn")
            page.wait_for_function("""() => {
                const imgs = Array.from(document.querySelectorAll("#trailerModal img"));
                return imgs.length >= 2 && imgs.every((im) => im.complete && im.naturalWidth > 0);
            }""", timeout=8000)
            tr_open = page.evaluate("""() => {
                const modal = document.getElementById("trailerModal");
                const mount = document.getElementById("trailerMount");
                const items = Array.from(document.querySelectorAll("#trailerUpNextList .ba-trailer-item"));
                const imgs = Array.from(document.querySelectorAll("#trailerModal img"));
                const loadedImgs = imgs.filter((im) => im.complete && im.naturalWidth > 0).length;
                return {
                    open: modal.hidden === false,
                    animeId: mount.getAttribute("data-anime-id"),
                    headerTitle: document.getElementById("trailerHeaderTitle").textContent.trim(),
                    upNextCount: items.length,
                    secondItemId: items[1] ? items[1].getAttribute("data-trailer-id") : "",
                    totalImgs: imgs.length,
                    loadedImgs
                };
            }""")
            assert tr_open["open"] and tr_open["animeId"] == slide2["id"] and tr_open["upNextCount"] >= 2, f"Trailer modal open failed: {tr_open}"
            assert tr_open["totalImgs"] >= 2 and tr_open["loadedImgs"] == tr_open["totalImgs"], f"Trailer thumbnails failed to load: {tr_open}"
            page.screenshot(path=str(SHOTS_DIR / "03_m3_trailer_modal_720x1600.png"))

            page.click('#trailerUpNextList .ba-trailer-item:nth-child(2)')
            tr_switched = page.evaluate("""() => ({
                animeId: document.getElementById("trailerMount").getAttribute("data-anime-id"),
                headerTitle: document.getElementById("trailerHeaderTitle").textContent.trim()
            })""")
            assert tr_switched["animeId"] == tr_open["secondItemId"], f"Up Next instant switch failed: {tr_switched}"

            page.click("#trailerCloseBtn")
            tr_closed = page.evaluate("""() => ({
                hidden: document.getElementById("trailerModal").hidden === true,
                mountCleared: document.getElementById("trailerMount").innerHTML.trim() === ""
            })""")
            assert tr_closed["hidden"] and tr_closed["mountCleared"], f"Trailer close cleanup failed: {tr_closed}"
            report["m3_3_trailer_flow"] = {"open": tr_open, "switched": tr_switched, "closed": tr_closed}

            # M3.4: Hero Watch CTA -> ID-Match Verified Detail Modal -> X close
            page.click("#heroWatchBtn")
            det_open = page.evaluate("""() => {
                const modal = document.getElementById("detailModal");
                const body = document.getElementById("detailContent");
                const openedId = body.getAttribute("data-anime-id");
                const anime = window.__BA178.catalog.getAnimeById(openedId);
                return {
                    open: modal.hidden === false,
                    openedId,
                    headerTitle: document.getElementById("detailHeaderTitle").textContent.trim(),
                    idVerified: window.__BA178.catalog.verifyRenderTarget(openedId, anime)
                };
            }""")
            assert det_open["open"] and det_open["openedId"] == slide2["id"] and det_open["idVerified"], f"Hero Detail open failed: {det_open}"
            page.click("#detailCloseBtn")
            assert page.evaluate("() => document.getElementById('detailModal').hidden === true")
            report["m3_4_detail_flow"] = det_open

            # M3.5: Tab isolation (Hero must NEVER leak onto Weekly / My List / Cloud)
            tab_iso = {}
            for t in ("WEEKLY", "MYLIST", "CLOUD"):
                page.click(f'#bottomNav .bottom-nav-btn[data-tab="{t}"]')
                tab_iso[t] = page.evaluate("() => Math.round(document.getElementById('heroRoot').getBoundingClientRect().height)")
                assert tab_iso[t] == 0, f"Hero leaked onto {t} tab: height={tab_iso[t]}"
            page.click('#bottomNav .bottom-nav-btn[data-tab="HOME"]')
            tab_iso["HOME_restored_h"] = page.evaluate("() => Math.round(document.getElementById('heroRoot').getBoundingClientRect().height)")
            assert abs(tab_iso["HOME_restored_h"] - 1001) <= 1, f"Hero failed to restore on HOME: {tab_iso}"
            report["m3_5_tab_isolation"] = tab_iso

            browser.close()
    finally:
        server.shutdown()

    report["page_errors"] = page_errors
    report["console_errors"] = console_errors
    print(json.dumps(report, indent=2))
    assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
    assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"
    print("ALL M1 + M2 + M3 RUNTIME CHECKS PASSED AT 720x1600 WITH 0 JS ERRORS!")


if __name__ == "__main__":
    main()
