/* BitAnime Pro v176.0 (Build 256) — Single Authoritative Hero Engine (P1, P5-P11, P53-P57) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  const SLIDE_MS = 7000;

  let deck = [];
  let idx = 0;
  let timer = null;
  let rafId = null;
  let startedAt = 0;
  let hostEl = null;

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Exact 3-group order: new trending -> always-popular -> classic, randomized within each group (P5)
  function buildDeck() {
    const pool = window.Store.state.heroPool || {};
    const trendingList = (pool.trending || []).filter((s) => s && s.banner && s.year > 1960);
    const popularList = (pool.popular || []).filter((s) => s && s.banner && s.year > 1960);
    const classicList = (pool.classic || []).filter((s) => s && s.banner && s.year > 1960);

    const seen = new Set();
    const result = [];
    const pushUnique = (arr, grp) => {
      shuffle(arr).forEach((s) => {
        const key = s.anilistId || s.id || s.title;
        if (seen.has(key)) return;
        seen.add(key);
        result.push({ ...s, _group: grp });
      });
    };
    pushUnique(trendingList, "trending");
    pushUnique(popularList, "popular");
    pushUnique(classicList, "classic");

    // Fallback safety from catalog banners if pool ever empty
    if (!result.length) {
      window.Store.state.catalog
        .filter((a) => a.banner && a.year > 1960 && a.score > 0)
        .slice(0, 10)
        .forEach((a) => result.push({ ...a, _group: "popular" }));
    }
    deck = result.slice(0, 14);
    idx = 0;
  }

  // Rank strictly comes from the shared Trending Now list (P53: only ONE #1 ever!)
  function getEyebrow(slide) {
    const trIds = window.Store.state.trendingOrderIds || [];
    const rankIdx = trIds.indexOf(slide.id);
    const yr = slide.year > 1960 ? slide.year : "";
    if (rankIdx >= 0 && rankIdx < 10) {
      return yr ? `TRENDING #${rankIdx + 1} · ${yr}` : `TRENDING #${rankIdx + 1}`;
    }
    if (slide._group === "classic") return yr ? `CLASSIC · ${yr}` : "CLASSIC";
    return yr ? `TOP HYPE · ${yr}` : "TOP HYPE";
  }

  // Single CTA rule (P54 Movie = Watch Movie, P57 Continue only with real watch progress!)
  function getCta(slide) {
    if (String(slide.format || "").toUpperCase() === "MOVIE") {
      return { label: "Watch Movie", ep: 1 };
    }
    const anime = window.Store.findAnime(slide.id);
    const watched = anime ? window.Store.getWatched(anime.id, 0) : [];
    if (watched.length > 0) {
      const nextEp = Math.max(...watched) + 1;
      return { label: `Continue E${nextEp}`, ep: nextEp };
    }
    return { label: "Start Watching E1", ep: 1 };
  }

  function renderSlide(slide, immediate = false) {
    if (!hostEl || !slide) return;
    const bgImg = hostEl.querySelector("#heroBgImg");
    const eyebrowEl = hostEl.querySelector("#heroEyebrowTxt");
    const titleEl = hostEl.querySelector("#heroTitle");
    const meta1El = hostEl.querySelector("#heroMetaRow1");
    const meta2El = hostEl.querySelector("#heroMetaRow2");
    const synEl = hostEl.querySelector("#heroSyn");
    const ctaBtn = hostEl.querySelector("#heroCtaBtn");
    const trBtn = hostEl.querySelector("#heroTrailerBtn");
    const dotsWrap = hostEl.querySelector("#heroDots");

    const cta = getCta(slide);
    const yr = slide.year > 1960 ? slide.year : "";
    const genres = (slide.genres || []).slice(0, 2);
    const fmt = String(slide.format || "TV").toUpperCase();
    const fmtEp = fmt === "MOVIE" ? "MOVIE" : (slide.episodes > 0 ? `${fmt} · ${slide.episodes} EP` : fmt);
    const audioTxt = slide.hindiDub ? "Hindi Dub | Sub" : "Sub | Dub";

    const updateText = () => {
      if (eyebrowEl) eyebrowEl.textContent = getEyebrow(slide);
      if (titleEl) titleEl.textContent = slide.title || "";
      if (meta1El) {
        meta1El.innerHTML = [
          slide.score > 0 ? window.UI.scorePillHtml(slide.score) : "",
          `<span class="hero-meta-pill">${escHtml(fmtEp)}</span>`,
          `<span class="hero-meta-pill">${escHtml(audioTxt)}</span>`,
        ].filter(Boolean).join("");
      }
      // Year + genre ALWAYS on its own separate line (P56), same year as eyebrow (P55)
      if (meta2El) {
        meta2El.textContent = [yr, ...genres].filter(Boolean).join(" · ");
      }
      if (synEl) synEl.textContent = window.Store.cleanSynopsis(slide.synopsis || "", 155);
      if (ctaBtn) {
        ctaBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><span>${escHtml(cta.label)}</span>`;
        ctaBtn.onclick = () => {
          const anime = window.Store.findAnime(slide.id) || slide;
          window.Detail.open(anime, { startEp: cta.ep });
        };
      }
      if (trBtn) {
        trBtn.onclick = () => {
          if (slide.trailerYtId && window.Trailers) {
            window.Trailers.open({
              id: `hero_${slide.anilistId || slide.id}`,
              animeId: slide.id,
              anilistId: slide.anilistId,
              title: slide.title,
              subtitle: `${yr || "Official"} · Trailer`,
              ytId: slide.trailerYtId,
              duration: "1:45",
              thumb: `https://i.ytimg.com/vi/${slide.trailerYtId}/hqdefault.jpg`,
              animePoster: slide.poster || "",
              badge: "OFFICIAL",
              isHd: true,
            });
          } else {
            const anime = window.Store.findAnime(slide.id) || slide;
            window.Detail.open(anime);
          }
        };
      }
      if (dotsWrap) {
        dotsWrap.innerHTML = deck.slice(0, 7).map((_, i) =>
          `<button type="button" class="hero-dot ${i === (idx % Math.min(7, deck.length)) ? "active" : ""}" data-hero-dot="${i}" aria-label="Slide ${i + 1}"></button>`
        ).join("");
        dotsWrap.querySelectorAll("[data-hero-dot]").forEach((dot) => {
          dot.onclick = (e) => {
            e.stopPropagation();
            goTo(Number(dot.dataset.heroDot));
          };
        });
      }
    };

    if (immediate || !bgImg) {
      if (bgImg) {
        bgImg.src = slide.banner;
        bgImg.alt = slide.title;
        // Portrait strip safety guard (P6)
        bgImg.onload = () => {
          if (bgImg.naturalHeight > bgImg.naturalWidth && bgImg.naturalWidth > 0) {
            nextSlide();
          }
        };
      }
      updateText();
      preloadNext();
      return;
    }

    // Pre-decode next landscape banner BEFORE swapping -> zero spinner, zero black frame (P1, P8!)
    const pre = new Image();
    pre.src = slide.banner;
    const swap = () => {
      if (pre.naturalHeight > pre.naturalWidth && pre.naturalWidth > 0) {
        nextSlide();
        return;
      }
      bgImg.src = slide.banner;
      bgImg.alt = slide.title;
      updateText();
      preloadNext();
    };
    if (typeof pre.decode === "function") {
      pre.decode().then(swap).catch(swap);
    } else {
      pre.onload = swap;
      pre.onerror = swap;
    }
  }

  function preloadNext() {
    if (deck.length < 2) return;
    const next = deck[(idx + 1) % deck.length];
    if (next && next.banner) {
      const img = new Image();
      img.src = next.banner;
    }
  }

  function startProgress() {
    stopProgress();
    startedAt = performance.now();
    const fill = hostEl && hostEl.querySelector("#heroProgressFill");
    const tick = (now) => {
      if (!fill) return;
      if (document.hidden || document.body.classList.contains("modal-open") || window.Store.state.activeTab !== "home") {
        startedAt = now - ((parseFloat(fill.style.width) || 0) / 100) * SLIDE_MS;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const pct = Math.min(100, ((now - startedAt) / SLIDE_MS) * 100);
      fill.style.width = pct + "%";
      if (pct >= 100) {
        nextSlide();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopProgress() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function goTo(newIdx) {
    if (!deck.length) return;
    idx = ((newIdx % deck.length) + deck.length) % deck.length;
    renderSlide(deck[idx], false);
    startProgress();
  }

  function nextSlide() {
    goTo(idx + 1);
  }

  function mount(containerEl) {
    hostEl = containerEl;
    if (!deck.length) buildDeck();
    const first = deck[0];
    hostEl.innerHTML = `
      <div class="hero-shell">
        <img id="heroBgImg" class="hero-bg-img" src="${first ? escHtml(first.banner) : ""}" alt="${first ? escHtml(first.title) : ""}" fetchpriority="high" decoding="sync">
        <div class="hero-scrim-top"></div>
        <div class="hero-scrim-side"></div>
        <div class="hero-content">
          <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span><span id="heroEyebrowTxt"></span></div>
          <h1 id="heroTitle" class="hero-title"></h1>
          <div id="heroMetaRow1" class="hero-meta-row"></div>
          <div id="heroMetaRow2" class="hero-meta-sub"></div>
          <p id="heroSyn" class="hero-syn"></p>
          <div class="hero-actions">
            <button type="button" id="heroCtaBtn" class="btn-pink"></button>
            <button type="button" id="heroTrailerBtn" class="btn-pink-outline">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>
              <span>Trailer</span>
            </button>
          </div>
          <div id="heroDots" class="hero-dots"></div>
        </div>
        <div class="hero-progress-track"><div id="heroProgressFill" class="hero-progress-fill"></div></div>
      </div>`;
    if (first) renderSlide(first, true);
    startProgress();
  }

  function refreshDeck() {
    if (!deck.length) buildDeck();
    if (hostEl && deck[idx]) renderSlide(deck[idx], true);
  }

  window.Hero = { mount, refreshDeck, nextSlide, goTo, stopProgress };
})();
