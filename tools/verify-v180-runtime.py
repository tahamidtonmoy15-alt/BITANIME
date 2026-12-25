#!/usr/bin/env python3
"""
BitAnime Pro v180.0 (Build 262) — Dual-Viewport (720x1600 & 360x800) Headless Chromium Runtime Verification
Asserts all 12 PDF §14 GO checks before any APK build.
"""
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PUB_DIR = ROOT / "android" / "app" / "src" / "main" / "assets" / "public"
SHOT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "33228e05-476e-49f9-ab6c-131c0d6a6a7e/scratch/v180_shots"
)
SHOT_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_local_server():
    handler = functools.partial(QuietHandler, directory=str(PUB_DIR))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def rgb_to_hsl(r, g, b):
    rn, gn, bn = r / 255.0, g / 255.0, b / 255.0
    mx, mn = max(rn, gn, bn), min(rn, gn, bn)
    l = (mx + mn) / 2.0
    h = s = 0.0
    if mx != mn:
        d = mx - mn
        s = d / (2.0 - mx - mn) if l > 0.5 else d / (mx + mn)
        if mx == rn:
            h = (gn - bn) / d + (6.0 if gn < bn else 0.0)
        elif mx == gn:
            h = (bn - rn) / d + 2.0
        else:
            h = (rn - gn) / d + 4.0
        h *= 60.0
    return round(h) % 360, s * 100.0, l * 100.0


def assert_zero_orange_dom(page, label):
    colors = page.evaluate("""() => {
      const out = [];
      const els = document.querySelectorAll('*');
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor']) {
          const val = cs[prop];
          if (val && val.startsWith('rgb')) out.push([el.id || el.className || el.tagName, prop, val]);
        }
      }
      return out;
    }""")
    bad = []
    for tag, prop, val in colors:
        m = re.match(r"rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?", val)
        if not m:
            continue
        r, g, b = int(m.group(1)), int(m.group(2)), int(m.group(3))
        a = float(m.group(4)) if m.group(4) is not None else 1.0
        if a < 0.05:
            continue
        h, s, l = rgb_to_hsl(r, g, b)
        if 14 <= h <= 56 and s >= 28 and 14 <= l <= 90:
            bad.append(f"{label} {tag}.{prop}={val} (hsl={h},{s:.0f}%,{l:.0f}%)")
    assert not bad, f"Orange violation in DOM ({label}): {bad[:8]}"


def run_viewport_suite(browser, width, height, dpr, tag):
    print(f"\n=== Running v180.0 Verification @ {width}x{height} (DPR={dpr}, {tag}) ===")
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=dpr,
        has_touch=True,
        is_mobile=True,
    )
    page = ctx.new_page()
    page_errors = []
    console_errors = []
    local_failures = []
    popups = []

    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("popup", lambda p: popups.append(p.url))

    def on_req_fail(req):
        if req.url.startswith(f"http://127.0.0.1"):
            local_failures.append(f"{req.url}: {req.failure}")

    page.on("requestfailed", on_req_fail)

    # Stub third-party API calls so headless test is deterministic & fast while still loading real posters
    def route_handler(route):
        url = route.request.url
        if "youtube-nocookie.com" in url:
            route.fulfill(status=200, content_type="text/html", body="<html><body style='margin:0;background:#120911;color:#fff;display:flex;align-items:center;justify-content:center;font:700 13px sans-serif'>In-App YouTube Embed Ready</body></html>")
        elif any(h in url for h in ("graphql.anilist.co", "api.jikan.moe", "api.ani.zip", "kitsu.io")):
            route.fulfill(status=200, content_type="application/json", body="{}")
        else:
            route.continue_()

    page.route("**/*", route_handler)

    page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="domcontentloaded")
    page.wait_for_selector("#heroPosterImg", timeout=10000)
    page.wait_for_timeout(1200)

    # 1. Version check
    meta = page.evaluate("() => window.__BITANIME_BUILD_META")
    assert meta["versionName"] == "180.0" and meta["versionCode"] == 262, f"Bad version meta: {meta}"
    footer_txt = page.locator("#homeFooter").inner_text()
    assert "180.0" in footer_txt and "262" in footer_txt, f"Footer missing version: {footer_txt}"

    # 2. Slim yellow banner + Portrait 9:19.5 Hero check
    banner_box = page.locator("#topLaunchBanner").bounding_box()
    assert banner_box and banner_box["y"] <= 2 and banner_box["height"] >= 20, f"Bad yellow banner: {banner_box}"

    hero_check = page.evaluate("""() => {
      const stage = document.getElementById('heroArtStage');
      const img = document.getElementById('heroPosterImg');
      const below = document.getElementById('heroContentBelow');
      const rank = document.getElementById('heroRankPill');
      const cta = document.getElementById('btnHeroStartWatching');
      const trl = document.getElementById('btnHeroTrailer');
      const prog = document.querySelector('.hero-progress-track');
      const dots = document.querySelectorAll('#heroDots .hero-dot').length;
      const bookmarks = document.querySelectorAll('#heroSection [aria-label*="Bookmark" i], #heroSection [aria-label*="Save" i]').length;
      const cs = getComputedStyle(img);
      const sr = stage.getBoundingClientRect();
      const br = below.getBoundingClientRect();
      return {
        stageW: sr.width, stageH: sr.height,
        belowTop: br.top, stageBottom: sr.bottom,
        naturalW: img.naturalWidth, naturalH: img.naturalHeight,
        objectFit: cs.objectFit, objectPos: cs.objectPosition,
        rankText: rank ? rank.textContent : '',
        ctaH: cta ? Math.round(cta.getBoundingClientRect().height) : 0,
        trlW: trl ? Math.round(trl.getBoundingClientRect().width) : 0,
        progH: prog ? Math.round(prog.getBoundingClientRect().height) : 0,
        dots, bookmarks
      };
    }""")
    print("  Hero check:", hero_check)
    assert hero_check["stageH"] > hero_check["stageW"], f"Hero stage must be tall portrait: {hero_check}"
    assert hero_check["objectFit"] == "contain", f"Hero poster must use object-fit contain: {hero_check}"
    assert hero_check["belowTop"] >= hero_check["stageBottom"] - 1, f"Hero text must sit strictly BELOW image: {hero_check}"
    assert "TRENDING #1" in hero_check["rankText"], f"Slide 0 must show TRENDING #1: {hero_check}"
    assert hero_check["bookmarks"] == 0, "Hero must have ZERO bookmark button"
    assert hero_check["ctaH"] == 44 and hero_check["trlW"] == 44 and hero_check["progH"] == 4, f"Hero CTA/trailer/progress mismatch: {hero_check}"
    assert hero_check["dots"] >= 5, f"Hero dots missing: {hero_check}"

    # Verify Slide 1 does NOT repeat TRENDING #1
    page.locator('#heroDots .hero-dot').nth(1).click()
    slide1_rank = page.locator("#heroRankPill").inner_text()
    assert "TRENDING #1" not in slide1_rank and "· 0" not in slide1_rank, f"Slide 1 bad rank: {slide1_rank}"
    page.locator('#heroDots .hero-dot').nth(0).click()
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(150)

    # Screenshot 1: Home Hero launch view (true y=0 launch frame)
    page.screenshot(path=str(SHOT_DIR / f"01_home_hero_{tag}.png"))

    # 3. Bottom Bar check (flat pure #000000, fixed, zero border-top, zero tap line)
    nav_check = page.evaluate("""() => {
      const nav = document.getElementById('bottomNav');
      const cs = getComputedStyle(nav);
      const r = nav.getBoundingClientRect();
      const active = nav.querySelector('.nav-btn.is-active');
      const acs = getComputedStyle(active);
      const abef = getComputedStyle(active, '::before');
      const aaft = getComputedStyle(active, '::after');
      return {
        bg: cs.backgroundColor,
        pos: cs.position,
        bottomDiff: Math.abs(r.bottom - window.innerHeight),
        borderTopW: cs.borderTopWidth,
        borderRadius: cs.borderRadius,
        boxShadow: cs.boxShadow,
        activeColor: acs.color,
        activeBorderTop: acs.borderTopWidth,
        beforeContent: abef.content,
        afterContent: aaft.content,
        tabCount: nav.querySelectorAll('.nav-btn').length
      };
    }""")
    print("  Bottom bar check:", nav_check)
    assert nav_check["bg"] == "rgb(0, 0, 0)", f"Bottom bar must be pure black: {nav_check}"
    assert nav_check["pos"] == "fixed" and nav_check["bottomDiff"] <= 1, f"Bottom bar not fixed at bottom: {nav_check}"
    assert nav_check["borderTopW"] == "0px" and nav_check["activeBorderTop"] == "0px", f"Bottom bar has line: {nav_check}"
    assert nav_check["beforeContent"] == "none" and nav_check["afterContent"] == "none", f"Tap pseudo-element line found: {nav_check}"
    assert nav_check["tabCount"] == 5

    assert_zero_orange_dom(page, f"Home@{tag}")

    # 4. Home sections order, New Episodes (never "No new episodes"), 2027 Season, Catalog Grid 200-300+ & zero black void
    home_audit = page.evaluate("""() => {
      const ids = ['secTrending', 'secNewEpisodes', 'secSeasonal', 'secHindiDub', 'secCatalog', 'secTopRated', 'secPopular', 'secTrailers', 'exploreBeyondCard', 'homeFooter'];
      const tops = ids.map(id => {
        const el = document.getElementById(id);
        return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : -1;
      });
      const years = Array.from(document.querySelectorAll('#selSeasonalYear option')).map(o => o.value);
      const initCatalogCount = document.querySelectorAll('#catalogGrid .poster-card').length;
      const bodyText = document.body.innerText.toLowerCase();
      return {
        tops,
        has2027: years.includes('2027'),
        initCatalogCount,
        hasBannedNoNewEp: bodyText.includes('no new episodes'),
        hasBannedBrowse: bodyText.includes('browse by genre'),
        hasBannedQuick: bodyText.includes('quick collections'),
        hasBannedVault: bodyText.includes('your bitanime vault')
      };
    }""")
    print("  Home audit:", home_audit)
    assert all(t > 0 for t in home_audit["tops"]), f"Missing home section: {home_audit}"
    assert home_audit["tops"] == sorted(home_audit["tops"]), f"Home sections out of order: {home_audit}"
    assert home_audit["has2027"], "2027 missing from Seasonal year selector"
    assert 200 <= home_audit["initCatalogCount"] <= 300, f"Initial catalog count must be 200-300: {home_audit}"
    assert not home_audit["hasBannedNoNewEp"] and not home_audit["hasBannedBrowse"] and not home_audit["hasBannedQuick"] and not home_audit["hasBannedVault"]

    # Check all 4 New Episodes tabs never show "No new episodes"
    for tab_name in ["Today", "Yesterday", "Tomorrow", "All"]:
        page.locator(f'[data-newep-tab="{tab_name}"]').click()
        cnt = page.locator("#newEpisodesRail .poster-card").count()
        assert cnt >= 4, f"New Episodes tab {tab_name} empty ({cnt})"
        assert "no new episodes" not in page.locator("#secNewEpisodes").inner_text().lower()

    # Check Action genre filter vs All in Catalog Grid
    page.locator('[data-catalog-genre="Action"]').click()
    act_cnt = page.locator("#catalogGrid .poster-card").count()
    assert 10 <= act_cnt < 216, f"Action filter unexpected count: {act_cnt}"
    page.locator('[data-catalog-genre="All"]').click()

    # Scroll to bottom & check progressive auto-load + zero black void
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(450)
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(450)
    void_check = page.evaluate("""() => {
      const f = document.getElementById('homeFooter');
      const r = f.getBoundingClientRect();
      const absBottom = r.bottom + window.scrollY;
      const docH = document.documentElement.scrollHeight;
      return {
        gapBelowFooter: Math.round(docH - absBottom),
        finalCatalogCount: document.querySelectorAll('#catalogGrid .poster-card').length
      };
    }""")
    print("  Scroll bottom / progressive catalog:", void_check)
    assert void_check["gapBelowFooter"] <= 72, f"Trailing black void below footer: {void_check}"
    assert void_check["finalCatalogCount"] >= 250, f"Progressive auto-add didn't expand catalog: {void_check}"
    page.evaluate("window.scrollTo(0, 0)")

    # 5. 3-Poster ID-Match Click Test + Per-Anime Ghibli Theming + Full Detail Scroll
    test_posters = [
        ("seed_jujutsu_kaisen", "Jujutsu Kaisen", None, None),
        ("seed_my_neighbor_totoro", "My Neighbor Totoro", "#0B2115", "#34A874"),
        ("seed_weathering_with_you", "Weathering With You", "#0A1D35", "#4DA8F0"),
        ("seed_spirited_away", "Spirited Away", "#231516", "#A66E68"),
        ("seed_grave_of_the_fireflies", "Grave of the Fireflies", "#1E1013", "#8B5D66"),
    ]
    for aid, exp_title, exp_bg, exp_acc in test_posters:
        card = page.locator(f'#catalogGrid .poster-card[data-anime-id="{aid}"]').first
        card.scroll_into_view_if_needed()
        card.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        det = page.evaluate("""() => {
          const m = document.getElementById('detailModal');
          return {
            id: m.getAttribute('data-anime-id'),
            title: document.getElementById('detailAnimeTitle').textContent.trim(),
            bg: m.style.getPropertyValue('--dt-bg').trim(),
            acc: m.style.getPropertyValue('--dt-accent').trim(),
            scrollH: m.scrollHeight,
            clientH: m.clientHeight
          };
        }""")
        assert det["id"] == aid and det["title"] == exp_title, f"WRONG POSTER OPENED! Expected {aid}/{exp_title}, got {det}"
        if exp_bg:
            assert det["bg"].upper() == exp_bg and det["acc"].upper() == exp_acc, f"Theme mismatch on {exp_title}: {det}"
        assert_zero_orange_dom(page, f"Detail-{aid}@{tag}")

        # Verify Detail page scrolls smoothly all the way from top to bottom!
        scroll_res = page.evaluate("""() => {
          const m = document.getElementById('detailModal');
          m.scrollTop = m.scrollHeight;
          return { scrollTop: m.scrollTop, maxScroll: m.scrollHeight - m.clientHeight };
        }""")
        assert scroll_res["maxScroll"] > 100 and scroll_res["scrollTop"] >= scroll_res["maxScroll"] - 5, f"Detail did NOT scroll for {aid}: {scroll_res}"
        if aid == "seed_my_neighbor_totoro":
            page.evaluate("document.getElementById('detailModal').scrollTop = 0")
            page.wait_for_timeout(300)
            page.screenshot(path=str(SHOT_DIR / f"02_detail_totoro_{tag}.png"))
        page.locator("#btnDetailBack").click()
        page.wait_for_timeout(150)

    # 6. Watch Order + Upcoming + Season Persistence + Home/My List Poster Reflection + 3/Row Episodes + Tick + Episode Video-Only Mode + 60dp Top Mini-Player
    jjk_card = page.locator('#catalogGrid .poster-card[data-anime-id="seed_jujutsu_kaisen"]').first
    jjk_card.scroll_into_view_if_needed()
    jjk_card.click()
    page.wait_for_selector("#detailWatchOrderRail")

    wo_check = page.evaluate("""() => {
      const rail = document.getElementById('detailWatchOrderRail');
      const cards = Array.from(rail.querySelectorAll('.wo-card'));
      const activeIdx = cards.findIndex(c => c.classList.contains('is-active'));
      const upcomingCount = rail.querySelectorAll('.wo-season-badge.is-upcoming').length;
      return {
        count: cards.length,
        activeIdx,
        upcomingCount,
        scrollW: rail.scrollWidth,
        clientW: rail.clientWidth
      };
    }""")
    print("  JJK Watch Order check:", wo_check)
    assert wo_check["count"] == 5 and wo_check["activeIdx"] == 0, f"S1 must auto-select on first open: {wo_check}"
    assert wo_check["upcomingCount"] >= 1, f"Upcoming badge missing in Watch Order: {wo_check}"
    if width <= 420:
        assert wo_check["scrollW"] > wo_check["clientW"], f"Watch Order rail must scroll horizontally: {wo_check}"

    # Select Season 3 (index 3: Season 3: The Culling Game, 12 eps) + Save to Watching in My List
    page.locator('#detailWatchOrderRail .wo-card[data-wo-idx="3"]').click()
    page.wait_for_timeout(200)
    s3_check = page.evaluate("""() => {
      const galIdx = document.getElementById('detailGallerySection').getAttribute('data-season-idx');
      const epBoxes = Array.from(document.querySelectorAll('#detailEpisodesGrid .ep-box'));
      const row0Top = epBoxes[0] ? Math.round(epBoxes[0].getBoundingClientRect().top) : -1;
      const inRow0 = epBoxes.filter(b => Math.abs(Math.round(b.getBoundingClientRect().top) - row0Top) <= 2).length;
      const posterSrc = document.getElementById('detailSeasonPosterImg').getAttribute('src');
      return { galIdx, epCount: epBoxes.length, inRow0, posterSrc };
    }""")
    print("  JJK S3 check:", s3_check)
    assert s3_check["galIdx"] == "3" and s3_check["epCount"] == 12, f"S3 gallery/ep mismatch: {s3_check}"
    if width <= 767:
        assert s3_check["inRow0"] == 3, f"Phone episodes grid MUST be 3 per row, got {s3_check['inRow0']}"

    # Save JJK to Watching in My List
    page.locator('[data-status-pill="Watching"]').click()
    page.wait_for_timeout(150)

    # Test Tick Mode -> mark EP 1 watched -> verify watched tick + End of Season rule
    page.locator("#btnDetailTickMode").click()
    page.locator('#detailEpisodesGrid .ep-box[data-ep-num="1"]').click()
    page.wait_for_timeout(150)
    assert page.locator('#detailEpisodesGrid .ep-box[data-ep-num="1"].is-watched').count() == 1, "Tick mode failed to mark EP 1 watched"
    # Exit Tick Mode
    page.locator("#btnDetailTickMode").click()

    # Screenshot 3: Detail Watch Order + 3-col Episodes
    page.locator("#detailWatchOrderSection").scroll_into_view_if_needed()
    page.wait_for_timeout(200)
    page.screenshot(path=str(SHOT_DIR / f"03_detail_wo_eps_{tag}.png"))

    # Click EP 2 -> Video-Only Mode (Gallery MUST BE HIDDEN, Watch Order + Episodes remain!)
    page.locator('#detailEpisodesGrid .ep-box[data-ep-num="2"]').click()
    page.wait_for_timeout(350)
    play_check = page.evaluate("""() => {
      const m = document.getElementById('detailModal');
      const gal = document.getElementById('detailGallerySection');
      const wo = document.getElementById('detailWatchOrderSection');
      const eps = document.getElementById('detailEpisodesSection');
      const stage = document.getElementById('playerStageBox');
      return {
        playingAttr: m.getAttribute('data-playing'),
        galleryDisplay: getComputedStyle(gal).display,
        woDisplay: getComputedStyle(wo).display,
        epsDisplay: getComputedStyle(eps).display,
        hasStage: !!stage && stage.getBoundingClientRect().height > 120
      };
    }""")
    print("  Episode click Video-Only check:", play_check)
    assert play_check["playingAttr"] == "1" and play_check["hasStage"], f"Player did not launch: {play_check}"
    assert play_check["galleryDisplay"] == "none", f"Gallery MUST be hidden while playing: {play_check}"
    assert play_check["woDisplay"] != "none" and play_check["epsDisplay"] != "none"
    page.screenshot(path=str(SHOT_DIR / f"04_player_video_only_{tag}.png"))

    # Exit Detail while playing -> 60dp TOP Mini-Player appears!
    page.locator("#btnPlayerBackMin").click()
    page.wait_for_timeout(250)
    mini_check = page.evaluate("""() => {
      const bar = document.getElementById('miniPlayerBar');
      const r = bar.getBoundingClientRect();
      const cs = getComputedStyle(bar);
      return {
        hidden: bar.hidden,
        top: Math.round(r.top),
        height: Math.round(r.height),
        borderColor: cs.borderTopColor,
        title: document.getElementById('miniPlayerTitle').textContent,
        sub: document.getElementById('miniPlayerSub').textContent
      };
    }""")
    print("  Top 60dp Mini-Player check:", mini_check)
    assert not mini_check["hidden"] and mini_check["top"] <= 20 and mini_check["height"] == 60, f"Mini-player must be 60px at top: {mini_check}"
    page.screenshot(path=str(SHOT_DIR / f"05_top_mini_player_{tag}.png"))

    # Verify Home poster card for JJK now reflects Season 3 poster!
    home_jjk_src = page.locator('#catalogGrid .poster-card[data-anime-id="seed_jujutsu_kaisen"] img.poster-img').first.get_attribute("src")
    assert home_jjk_src == s3_check["posterSrc"], f"Home card did not reflect S3 poster: {home_jjk_src} vs {s3_check['posterSrc']}"

    # Tap Mini-Player -> expands back to Detail; exit again -> swipe right >40% width dismisses Mini-Player!
    page.locator("#miniPlayerInfo").click()
    page.wait_for_timeout(200)
    assert not page.locator("#detailModal").is_hidden(), "Tapping Mini-Player did not re-open Detail"
    page.locator("#btnPlayerBackMin").click()
    page.wait_for_timeout(200)
    mb = page.locator("#miniPlayerBar").bounding_box()
    page.mouse.move(mb["x"] + mb["width"] * 0.2, mb["y"] + mb["height"] * 0.5)
    page.mouse.down()
    page.mouse.move(mb["x"] + mb["width"] * 0.75, mb["y"] + mb["height"] * 0.5, steps=8)
    page.mouse.up()
    page.wait_for_timeout(200)
    assert page.locator("#miniPlayerBar").is_hidden(), "Swiping Mini-Player >35% did not dismiss it"

    # Re-open JJK -> Season Persistence MUST still be on Season 3 (index 3)!
    jjk_card.scroll_into_view_if_needed()
    jjk_card.click()
    page.wait_for_timeout(200)
    persisted_idx = page.evaluate("() => Array.from(document.querySelectorAll('#detailWatchOrderRail .wo-card')).findIndex(c => c.classList.contains('is-active'))")
    assert persisted_idx == 3, f"Season persistence failed! Expected S3 (idx 3), got {persisted_idx}"
    page.locator("#btnDetailBack").click()
    page.wait_for_timeout(150)

    # Verify max 24 episodes/season cap on Bleach Original (366 eps -> 24 boxes) + Bleach 2026 (10 eps, FINISHED, 185874 / 60636)
    bleach_info = page.evaluate("""() => {
      const b26 = window.__BITANIME_V180.getAnimeById('al_185874');
      const parsed = window.__BITANIME_V180.parseFilenameSmart('Bleach.TYBW.2026.Part4.EP03.Hindi.Dub.mkv');
      window.__BITANIME_V180.openDetail('seed_bleach');
      const s1Count = document.querySelectorAll('#detailEpisodesGrid .ep-box').length;
      window.__BITANIME_V180.closeDetail();
      return {
        b26Anilist: b26 && b26.anilistId,
        b26Mal: b26 && b26.malId,
        b26Eps: b26 && b26.episodes,
        b26Status: b26 && b26.status,
        parsedAnilist: parsed && parsed.anilistId,
        bleachS1BoxCount: s1Count
      };
    }""")
    print("  Bleach 2026 & Max-24 check:", bleach_info)
    assert bleach_info["b26Anilist"] == 185874 and bleach_info["b26Mal"] == 60636 and bleach_info["b26Eps"] == 10 and bleach_info["b26Status"] == "FINISHED"
    assert bleach_info["parsedAnilist"] == 185874, f"Bleach 2026 scanner drifted: {bleach_info}"
    assert bleach_info["bleachS1BoxCount"] == 24, f"Season episodes cap must be 24: {bleach_info}"

    # 7. My List: S3 poster shown, badge === All count, 28px x removes item without opening Detail!
    page.locator('#bottomNav [data-nav="mylist"]').click()
    page.wait_for_timeout(200)
    ml_before = page.evaluate("""() => ({
      badge: document.getElementById('badge-mylist').textContent,
      cards: document.querySelectorAll('#mylistRoot .mylist-card').length,
      jjkSrc: document.querySelector('#mylistRoot .mylist-card[data-ml-anime="seed_jujutsu_kaisen"] img')?.getAttribute('src')
    })""")
    print("  My List before remove:", ml_before)
    assert ml_before["badge"] == "1" and ml_before["cards"] == 1 and ml_before["jjkSrc"] == s3_check["posterSrc"]
    page.locator('#mylistRoot [data-ml-remove="seed_jujutsu_kaisen"]').click()
    page.wait_for_timeout(150)
    assert page.locator("#detailModal").is_hidden(), "My List x button must NOT open Detail"
    assert page.locator("#badge-mylist").is_hidden(), "My List badge must hide when count is 0"

    # 8. Weekly (User-Selected ONLY + Hindi Dubs 27 + End of Season partial-only!) + Search Two x Buttons!
    page.locator('#bottomNav [data-nav="weekly"]').click()
    page.wait_for_timeout(200)
    wk_txt = page.locator("#weeklyRoot").inner_text()
    assert "My Weekly (0)" in wk_txt and "Hindi Dubs (27)" in wk_txt and "End of Season (1)" in wk_txt, f"Weekly pills mismatch: {wk_txt[:220]}"
    page.locator('[data-wk-mode="eos"]').click()
    page.wait_for_timeout(150)
    eos_txt = page.locator("#weeklyRoot").inner_text()
    assert "1 watched · 11 unwatched" in eos_txt, f"End of Season partial count missing: {eos_txt}"

    # Open Search from Weekly -> NO auto-focus, bottomNav HIDDEN, SMALL x clears text, BIG x returns to Weekly!
    page.locator("#btnTopSearch").click()
    page.wait_for_timeout(200)
    search_open_check = page.evaluate("""() => ({
      focusedOnOpen: document.activeElement === document.getElementById('searchInput'),
      navDisplay: getComputedStyle(document.getElementById('bottomNav')).display
    })""")
    print("  Search open check:", search_open_check)
    assert not search_open_check["focusedOnOpen"], "Search must NOT auto-focus keyboard on open"
    assert search_open_check["navDisplay"] == "none", "Bottom bar MUST be hidden while Search is open"

    page.locator("#searchInput").fill("naruto")
    page.wait_for_timeout(250)
    assert page.locator("#searchResultsRoot .search-row").count() >= 1, "Search for naruto returned 0 results"
    page.screenshot(path=str(SHOT_DIR / f"06_search_{tag}.png"))
    page.locator("#btnSearchClearSmallX").click()
    page.wait_for_timeout(150)
    assert page.locator("#searchInput").input_value() == "" and not page.locator("#searchOverlay").is_hidden(), "SMALL x must clear text only and keep Search open"
    page.locator("#btnSearchBackBigX").click()
    page.wait_for_timeout(150)
    assert page.locator("#searchOverlay").is_hidden(), "BIG x did not close Search"
    assert page.evaluate("() => document.body.getAttribute('data-tab')") == "weekly", "BIG x did not return to Weekly origin tab"

    # 9. Cloud & Downloads tabs + In-App Trailer modal Up Next instant switch
    page.locator('#bottomNav [data-nav="cloud"]').click()
    page.wait_for_timeout(200)
    assert_zero_orange_dom(page, f"Cloud@{tag}")
    page.screenshot(path=str(SHOT_DIR / f"07_cloud_{tag}.png"))

    page.locator('#bottomNav [data-nav="home"]').click()
    page.wait_for_timeout(200)
    page.locator("#btnHeroTrailer").click()
    page.wait_for_timeout(300)
    src1 = page.locator("#inAppTrailerIframe").get_attribute("src")
    assert "youtube-nocookie.com/embed/" in (src1 or "")
    page.locator("#trailerUpNextList .upnext-row").nth(1).click()
    page.wait_for_timeout(250)
    src2 = page.locator("#inAppTrailerIframe").get_attribute("src")
    assert src2 != src1 and "youtube-nocookie.com/embed/" in (src2 or ""), "Trailer Up Next switch failed"
    page.locator("#btnCloseTrailerModal").click()

    assert not popups, f"External popup/tab opened unexpectedly: {popups}"
    assert not local_failures, f"Local asset failures: {local_failures}"
    assert not page_errors, f"JS pageerrors detected: {page_errors}"
    assert not console_errors, f"Console errors detected: {console_errors}"
    print(f"  PASS {width}x{height} ({tag}) — 0 JS errors, 0 orange, all 12 checks GREEN!")
    ctx.close()


if __name__ == "__main__":
    httpd, PORT = start_local_server()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            run_viewport_suite(browser, 720, 1600, 1, "720x1600")
            run_viewport_suite(browser, 360, 800, 2, "360x800")
            browser.close()
        print("\nALL DUAL-VIEWPORT VERIFICATION GATES PASSED 100% GO!")
    finally:
        httpd.shutdown()
