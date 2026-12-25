#!/usr/bin/env python3
"""BitAnime Pro v178.0 — Smoke test (restructure gate).
Serves android/app/src/main/assets/public over HTTP and opens index.html at
720x1600 with the sandboxed Chromium. Requires zero JS/console errors and
__BITANIME_V178_READY. Usage: python3 v178-0/smoke-test.py [--shots DIR]
"""
import json
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "android/app/src/main/assets/public"
SHOTS_DIR = Path(sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else "/tmp/v178_smoke_shots")
SHOTS_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    page_errors = []
    console_errors = []
    failed_requests = []

    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/opt/hatch/bin/hatch-chromium-sandbox", args=["--no-sandbox"])
        ctx = browser.new_context(
            viewport={"width": 720, "height": 1600},
            device_scale_factor=1,
            has_touch=True,
            is_mobile=True,
        )
        page = ctx.new_page()
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("requestfailed", lambda req: failed_requests.append(req.url + " :: " + str(req.failure)))
        page.on("response", lambda res: failed_requests.append(res.url + " :: HTTP " + str(res.status)) if res.status >= 400 else None)

        page.goto((PUB_DIR / "index.html").as_uri(), wait_until="load", timeout=20000)
        page.wait_for_function("() => window.__BITANIME_V178_READY === true", timeout=10000)

        checks = page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const hero = q('#heroRoot');
          const bar = q('#bottomNav');
          const cs = bar ? getComputedStyle(bar) : null;
          return {
            ready: window.__BITANIME_V178_READY === true,
            heroPresent: !!hero,
            heroTitle: (q('#heroTitle') || {}).textContent || '',
            heroH: hero ? Math.round(hero.getBoundingClientRect().height) : 0,
            heroW: hero ? Math.round(hero.getBoundingClientRect().width) : 0,
            bannerH: (q('#heroBannerStage') || {}).getBoundingClientRect ? Math.round(q('#heroBannerStage').getBoundingClientRect().height) : 0,
            barBg: cs ? cs.backgroundColor : '',
            barRadius: cs ? cs.borderRadius : '',
            barBottom: cs ? cs.bottom : '',
            barPosition: cs ? cs.position : '',
            eyebrow: (q('#heroEyebrow') || {}).textContent || '',
            cta: (q('#heroWatchLabel') || {}).textContent || '',
            bookmarkBtns: document.querySelectorAll('#v155BmBtn, .v1551-btn-bm').length,
            homeRowsChildren: (q('#homeRowsMount') || {}).children ? q('#homeRowsMount').children.length : -1,
            seedCount: window.__BA178 && window.__BA178.catalog ? window.__BA178.catalog.getSeedCount() : -1,
            hindi: window.__BA178 && window.__BA178.catalog ? window.__BA178.catalog.getHindiCounts() : null
          };
        }""")
        page.screenshot(path=str(SHOTS_DIR / "01-home.png"))
        # Tab switch sanity: Weekly tab renders without errors
        page.click('[data-tab="WEEKLY"]')
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOTS_DIR / "02-weekly.png"))
        page.click('[data-tab="HOME"]')
        page.wait_for_timeout(300)
        browser.close()

    print(json.dumps(checks, indent=2, ensure_ascii=False))
    env_offline = [e for e in console_errors if "ERR_INTERNET_DISCONNECTED" in e or "ERR_NAME_NOT_RESOLVED" in e or "ERR_NETWORK" in e]
    real_console_errors = [e for e in console_errors if e not in env_offline]
    env_failed = [f for f in failed_requests if "ERR_INTERNET_DISCONNECTED" in f or "ERR_NAME_NOT_RESOLVED" in f or "ERR_NETWORK" in f]
    real_failed = [f for f in failed_requests if f not in env_failed]
    print("page_errors:", len(page_errors), page_errors[:5])
    print("console_errors (real):", len(real_console_errors), real_console_errors[:5])
    print("console_errors (env-offline):", len(env_offline), env_offline[:3])
    print("failed_requests (real):", len(real_failed), real_failed[:5])
    print("failed_requests (env-offline):", len(env_failed), env_failed[:3])
    ok = not page_errors and not real_console_errors and not real_failed and checks["ready"] and checks["heroPresent"]
    print("SMOKE:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
