#!/usr/bin/env python3
"""
BitAnime Pro v178.0 (Build 260) — Headless Chromium Runtime Verification (720x1600)
Verifies real rendered geometry, computed styles, state hygiene, tap-only bottom bar,
no-swipe contract, no-orange guard, Search X = Back, and Android Back handshake.
"""
import json
import os
import sys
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
        "33228e05-476e-49f9-ab6c-131c0d6a6a7e/scratch/v178_m1_shots",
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
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )

            # Seed stale legacy keys BEFORE app boot to prove boot purge wipes them while keeping v178 Cloud locks
            page.add_init_script("""
                if (!window.__seededLegacyOnce) {
                    window.__seededLegacyOnce = true;
                    localStorage.setItem("v175_catalog_cache", "poison");
                    localStorage.setItem("animeList", '[{"title":"Wrong Stale Show"}]');
                    localStorage.setItem("bitanime_schema_ver", "v175.9_b255");
                    localStorage.setItem("bitanime_cloud_locks_v178", '{"drv_1":"185874"}');
                }
            """)

            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load", timeout=20000)
            page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)

            # 1. Boot, Version & Stale localStorage Purge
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

            # 2. Theme, Zero Orange, Zero backdrop-filter & Hue-Guard Sanitizer Unit Test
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
            assert theme["bodyBg"] == "rgb(0, 0, 0)", f"Body must be pure black: {theme}"
            assert theme["activeTabColor"] == "rgb(255, 64, 129)", f"Active tab must be #FF4081: {theme}"
            assert not theme["bfHits"], f"backdrop-filter found: {theme['bfHits']}"
            assert not theme["orangeHits"], f"Orange computed colors found: {theme['orangeHits']}"
            for key in ("sanitized1", "sanitized2"):
                s = theme[key]
                assert not (18 <= s["h"] <= 62), f"Hue guard failed to remap orange: {s}"
                assert s["cr"] >= 4.5, f"WCAG AA contrast < 4.5: {s}"

            # 3. Flat Black Fixed Bottom Bar Geometry, No Pill, No Red Line, No Gap, No Trailing Void
            nav = page.evaluate("""() => {
                const el = document.getElementById("bottomNav");
                const cs = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                const btns = Array.from(el.querySelectorAll(".bottom-nav-btn"));
                const labels = btns.map((b) => b.querySelector("span").textContent.trim());
                const btnBgs = btns.map((b) => getComputedStyle(b).backgroundColor);
                const btnRadii = btns.map((b) => getComputedStyle(b).borderRadius);
                const footerR = document.getElementById("appFooter").getBoundingClientRect();
                const borderTopRgb = (cs.borderTopColor.match(/\\d+/g) || []).map(Number);
                return {
                    rect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) },
                    position: cs.position,
                    bg: cs.backgroundColor,
                    radius: cs.borderRadius,
                    shadow: cs.boxShadow,
                    borderTopColor: cs.borderTopColor,
                    borderTopRgb,
                    labels,
                    btnBgs,
                    btnRadii,
                    footerBottom: Math.round(footerR.bottom),
                    gapAboveNav: Math.round(r.top - footerR.bottom),
                    docScrollHeight: document.documentElement.scrollHeight
                };
            }""")
            report["3_bottom_bar_geometry"] = nav
            assert nav["rect"] == {"left": 0, "right": 720, "width": 720, "height": 60, "top": 1540, "bottom": 1600}, f"Bottom bar geometry wrong: {nav}"
            assert nav["position"] == "fixed" and nav["bg"] == "rgb(0, 0, 0)" and nav["radius"] == "0px" and nav["shadow"] == "none", f"Bottom bar style wrong: {nav}"
            assert len(nav["borderTopRgb"]) >= 3 and all(c < 50 for c in nav["borderTopRgb"][:3]), f"Bottom bar must NOT have a red/pink line: {nav['borderTopColor']}"
            assert nav["labels"] == ["Home", "Weekly", "Download", "My List", "Cloud"], f"Tab order wrong: {nav['labels']}"
            assert all(bg == "rgba(0, 0, 0, 0)" for bg in nav["btnBgs"]), f"Floating pill detected on nav button: {nav['btnBgs']}"
            assert all(rad == "0px" for rad in nav["btnRadii"]), f"Rounded pill detected on nav button: {nav['btnRadii']}"
            assert nav["gapAboveNav"] == 0, f"Gap above bottom bar detected: {nav}"
            assert nav["docScrollHeight"] <= 1600, f"Trailing black void detected: scrollHeight={nav['docScrollHeight']}"

            # Capture M1 Home screenshot (720x1600)
            page.screenshot(path=str(SHOTS_DIR / "01_m1_home_720x1600.png"))

            # 4. Tap-Only Tab Switching + Strict NO-SWIPE Verification
            tab_results = []
            for tab_id, view_id in [
                ("WEEKLY", "view-weekly"),
                ("DOWNLOADS", "view-downloads"),
                ("MYLIST", "view-mylist"),
                ("CLOUD", "view-cloud"),
                ("HOME", "view-home"),
            ]:
                page.click(f'#bottomNav .bottom-nav-btn[data-tab="{tab_id}"]')
                st = page.evaluate("""(expectedView) => {
                    const activeViews = Array.from(document.querySelectorAll(".tab-view.is-active")).map((v) => v.id);
                    const activeBtn = document.querySelector("#bottomNav .bottom-nav-btn.is-active");
                    return {
                        activeTab: window.__BA178.state.data.activeTab,
                        activeViews,
                        activeBtnTab: activeBtn ? activeBtn.getAttribute("data-tab") : null,
                        expectedVisible: activeViews.length === 1 && activeViews[0] === expectedView
                    };
                }""", view_id)
                assert st["activeTab"] == tab_id and st["activeBtnTab"] == tab_id and st["expectedVisible"], f"Tab switch failed for {tab_id}: {st}"
                tab_results.append(tab_id)
                if tab_id == "CLOUD":
                    page.screenshot(path=str(SHOTS_DIR / "02_m1_cloud_720x1600.png"))

            # Dispatch horizontal swipe on #appMain while on HOME -> must NOT change tab!
            swipe_after = page.evaluate("""() => {
                const target = document.getElementById("appMain");
                const mkTouch = (x, y) => new Touch({ identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y });
                target.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [mkTouch(640, 800)], changedTouches: [mkTouch(640, 800)] }));
                target.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [mkTouch(80, 800)], changedTouches: [mkTouch(80, 800)] }));
                target.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [], changedTouches: [mkTouch(80, 800)] }));
                return window.__BA178.state.data.activeTab;
            }""")
            assert swipe_after == "HOME", f"Horizontal swipe changed tab to {swipe_after} (MUST be tap-only!)"
            report["4_tap_only_and_no_swipe"] = {"tabsVerified": tab_results, "tabAfterSwipe": swipe_after}

            # 5. Search X = Back (P88) + Android Hardware Back Handshake
            page.click("#topSearchBtn")
            page.fill("#searchInput", "bleach")
            search_open = page.evaluate("""() => ({
                overlayVisible: !document.getElementById("searchOverlay").hidden,
                inputVal: document.getElementById("searchInput").value,
                clearBtnVisible: !document.getElementById("searchClearTextBtn").hidden
            })""")
            assert search_open["overlayVisible"] and search_open["inputVal"] == "bleach" and search_open["clearBtnVisible"], f"Search open failed: {search_open}"
            page.screenshot(path=str(SHOTS_DIR / "03_m1_search_720x1600.png"))

            # Tap top-corner X (#searchBackCloseBtn) -> MUST close Search and return to HOME (NOT merely clear text!)
            page.click("#searchBackCloseBtn")
            search_closed = page.evaluate("""() => ({
                overlayHidden: document.getElementById("searchOverlay").hidden,
                activeTab: window.__BA178.state.data.activeTab
            })""")
            assert search_closed["overlayHidden"] and search_closed["activeTab"] == "HOME", f"Search X did not go BACK: {search_closed}"

            # Android hardware back contract
            page.click('#bottomNav .bottom-nav-btn[data-tab="CLOUD"]')
            back_res = page.evaluate("""() => {
                const r1 = window.__bitAnimeHandleBack();
                const tab1 = window.__BA178.state.data.activeTab;
                const r2 = window.__bitAnimeHandleBack();
                return { r1, tab1, r2 };
            }""")
            assert back_res == {"r1": "handled", "tab1": "HOME", "r2": "exit"}, f"Back handshake wrong: {back_res}"
            report["5_search_x_and_back"] = {"searchOpen": search_open, "searchClosed": search_closed, "back": back_res}

            browser.close()
    finally:
        server.shutdown()

    report["page_errors"] = page_errors
    report["console_errors"] = console_errors
    print(json.dumps(report, indent=2))
    assert len(page_errors) == 0, f"Unexpected page errors: {page_errors}"
    assert len(console_errors) == 0, f"Unexpected console errors: {console_errors}"
    print("ALL M1 RUNTIME CHECKS PASSED AT 720x1600 WITH 0 JS ERRORS!")


if __name__ == "__main__":
    main()
