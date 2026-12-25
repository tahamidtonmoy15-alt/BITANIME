// BitAnime Pro v178.0 (Build 260) — Crunchyroll-Style 720x1001 Wide-Banner Hero Controller
(function initHero() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;
  const store = BA.state;

  const SLIDE_DURATION_MS = 7000;
  const AMBIENT_W = 36;
  const AMBIENT_H = 27;

  let deck = [];
  let currentIdx = 0;
  let slideTimer = 0;
  let preloadImg = null;
  let suppressStageClickUntil = 0;
  let initialized = false;

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function buildHeroDeck() {
    if (!BA.catalog) return [];
    const pool = BA.catalog.getHeroPool();
    const g1 = shuffle(pool.trending || []).slice(0, 8);
    const g2 = shuffle(pool.popular || []).slice(0, 6);
    const g3 = shuffle(pool.classic || []).slice(0, 4);

    const out = [];
    g1.forEach((anime, idx) => {
      const yr = anime.year > 0 ? " \u00b7 " + anime.year : "";
      const top = idx < 4;
      out.push({
        anime,
        tier: top ? "trending" : "popular",
        badge: top ? "TRENDING #" + (idx + 1) + yr : "POPULAR" + yr
      });
    });
    g2.forEach((anime) => {
      const yr = anime.year > 0 ? " \u00b7 " + anime.year : "";
      out.push({
        anime,
        tier: "popular",
        badge: "POPULAR" + yr
      });
    });
    g3.forEach((anime) => {
      const yr = anime.year > 0 ? " \u00b7 " + anime.year : "";
      out.push({
        anime,
        tier: "classic",
        badge: "RECOMMENDED" + yr
      });
    });
    return out;
  }

  function paintFallbackAmbient(canvas, accentHex) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const safeHex = cfg.sanitizeAccentHex(accentHex || cfg.THEME.pinkPrimary, "#08090D");
    const rgb = cfg.hexToRgb(safeHex) || { r: 255, g: 64, b: 129 };
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#08090D";
    ctx.fillRect(0, 0, w, h);

    const g1 = ctx.createRadialGradient(w * 0.5, h * 0.45, 2, w * 0.5, h * 0.5, w * 0.72);
    g1.addColorStop(0, "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + ",0.36)");
    g1.addColorStop(0.55, "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + ",0.16)");
    g1.addColorStop(1, "rgba(8,9,13,0.94)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);
  }

  function paintBannerAmbient(canvas, accentHex) {
    paintFallbackAmbient(canvas, accentHex);
  }

  function formatFormatChip(anime) {
    const fmt = String(anime.format || "TV").toUpperCase();
    if (fmt === "MOVIE") {
      return anime.duration > 0 ? "MOVIE \u00b7 " + anime.duration + "m" : "MOVIE";
    }
    const eps = Math.max(1, Number(anime.episodes || 1));
    return fmt + " \u00b7 " + eps + " EP";
  }

  function formatGenreLine(anime) {
    const parts = [];
    if (anime.year > 0) parts.push(String(anime.year));
    const gs = Array.isArray(anime.genres) ? anime.genres.slice(0, 3) : [];
    for (let i = 0; i < gs.length; i += 1) {
      if (gs[i]) parts.push(String(gs[i]));
    }
    return parts.join(" \u00b7 ");
  }

  function getWatchButtonText(anime) {
    if (!BA.catalog || !anime) return "Start Watching E1";
    if (String(anime.format || "TV").toUpperCase() === "MOVIE") return "Watch Movie";
    const lib = BA.catalog.getLibraryRecord(anime.id);
    const watched = lib && lib.watchedEps && Array.isArray(lib.watchedEps["0"]) ? lib.watchedEps["0"] : [];
    if (watched.length > 0) {
      const maxEp = Math.max.apply(null, watched);
      const nextEp = Math.min(Math.max(1, Number(anime.episodes || 1)), maxEp + 1);
      return "Continue E" + nextEp;
    }
    return "Start Watching E1";
  }

  function mountHeroDom() {
    const mount = document.getElementById("heroMount");
    if (!mount) return false;
    mount.innerHTML = [
      '<section id="heroRoot" class="ba-hero" aria-label="Featured Anime Spotlight">',
      '  <div id="heroBannerStage" class="ba-hero-stage" role="button" tabindex="0" aria-label="Open Featured Anime Details">',
      '    <canvas id="heroAmbientCanvas" class="ba-hero-ambient" width="' + AMBIENT_W + '" height="' + AMBIENT_H + '" aria-hidden="true"></canvas>',
      '    <img id="heroBannerImg" class="ba-hero-img" alt="" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">',
      '    <div class="ba-hero-scrim" aria-hidden="true"></div>',
      '  </div>',
      '  <div id="heroContentPanel" class="ba-hero-body">',
      '    <div class="ba-hero-meta-stack">',
      '      <span id="heroEyebrow" class="ba-hero-pill"></span>',
      '      <h2 id="heroTitle" class="ba-hero-title"></h2>',
      '      <div id="heroChips" class="ba-hero-chips"></div>',
      '      <p id="heroGenres" class="ba-hero-genres"></p>',
      '      <p id="heroSynopsis" class="ba-hero-synopsis"></p>',
      '    </div>',
      '    <div id="heroActions" class="ba-hero-actions">',
      '      <button id="heroWatchBtn" type="button" class="ba-hero-cta">',
      '        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>',
      '        <span id="heroWatchLabel">Start Watching E1</span>',
      '      </button>',
      '      <button id="heroTrailerBtn" type="button" class="ba-hero-trailer-btn" aria-label="Play Trailer" title="Play Trailer">',
      '        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"></polygon></svg>',
      '      </button>',
      '    </div>',
      '  </div>',
      '  <div id="heroProgressTrack" class="ba-hero-progress-track" aria-hidden="true">',
      '    <div id="heroProgressFill" class="ba-hero-progress-fill"></div>',
      '  </div>',
      '</section>'
    ].join("\n");
    return true;
  }

  function isHeroActive() {
    return store.data.activeTab === "HOME" && store.data.openOverlays.length === 0 && !document.hidden;
  }

  function syncHomeTopbar() {
    const atHomeTop = store.data.activeTab === "HOME" && store.data.openOverlays.length === 0 && window.scrollY <= 16;
    document.body.classList.toggle("is-home-top", atHomeTop);
  }

  function stopRotation(pauseBar) {
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = 0;
    }
    const fill = document.getElementById("heroProgressFill");
    if (fill && pauseBar) {
      fill.classList.add("is-paused");
    }
  }

  function startRotation() {
    stopRotation(false);
    const fill = document.getElementById("heroProgressFill");
    if (!deck.length) return;
    if (!isHeroActive()) {
      if (fill) {
        fill.classList.remove("is-running");
        fill.classList.add("is-paused");
      }
      return;
    }
    if (fill) {
      fill.classList.remove("is-running", "is-paused");
      void fill.offsetWidth;
      fill.classList.add("is-running");
    }
    if (deck.length > 1) {
      slideTimer = setTimeout(() => {
        goToSlide((currentIdx + 1) % deck.length);
      }, SLIDE_DURATION_MS);
    }
  }

  function preloadNextBanner(idx) {
    if (deck.length < 2) return;
    const next = deck[(idx + 1) % deck.length];
    if (!next || !next.anime || !next.anime.banner) return;
    if (!preloadImg) {
      preloadImg = new Image();
      preloadImg.referrerPolicy = "no-referrer";
    }
    preloadImg.src = next.anime.banner;
  }

  function renderSlide(idx) {
    if (!deck.length) return;
    const safeIdx = ((idx % deck.length) + deck.length) % deck.length;
    currentIdx = safeIdx;
    const slide = deck[safeIdx];
    const anime = slide.anime;

    const root = document.getElementById("heroRoot");
    const img = document.getElementById("heroBannerImg");
    const canvas = document.getElementById("heroAmbientCanvas");
    const eyebrow = document.getElementById("heroEyebrow");
    const title = document.getElementById("heroTitle");
    const chips = document.getElementById("heroChips");
    const genres = document.getElementById("heroGenres");
    const synopsis = document.getElementById("heroSynopsis");
    const watchLbl = document.getElementById("heroWatchLabel");

    if (!root || !img) return;

    root.setAttribute("data-anime-id", anime.id);
    root.setAttribute("data-slide-idx", String(safeIdx));
    root.setAttribute("data-tier", slide.tier);

    paintBannerAmbient(canvas, anime.coverColor);
    img.classList.remove("is-portrait-fallback");
    if (img.getAttribute("src") !== anime.banner) {
      img.src = anime.banner;
    } else if (img.complete && img.naturalWidth > 0) {
      img.classList.toggle("is-portrait-fallback", img.naturalHeight >= img.naturalWidth);
    }
    img.alt = anime.title;

    if (eyebrow) eyebrow.textContent = slide.badge;
    if (title) title.textContent = anime.title;

    if (chips) {
      const chipParts = [];
      if (Number(anime.score) > 0) {
        chipParts.push('<span class="ba-hero-chip is-score">\u2605 ' + cfg.esc(Number(anime.score).toFixed(1)) + "</span>");
      }
      chipParts.push('<span class="ba-hero-chip">' + cfg.esc(formatFormatChip(anime)) + "</span>");
      chipParts.push(
        anime.hindiDub
          ? '<span class="ba-hero-chip is-hindi">Hindi Dub | Sub</span>'
          : '<span class="ba-hero-chip">Sub</span>'
      );
      chips.innerHTML = chipParts.join("");
    }

    if (genres) genres.textContent = formatGenreLine(anime);
    if (synopsis) synopsis.textContent = anime.synopsis || "";
    if (watchLbl) watchLbl.textContent = getWatchButtonText(anime);

    preloadNextBanner(safeIdx);
    startRotation();
  }

  function goToSlide(idx) {
    renderSlide(idx);
  }

  function nextSlide() {
    if (deck.length > 1) goToSlide((currentIdx + 1) % deck.length);
  }

  function prevSlide() {
    if (deck.length > 1) goToSlide((currentIdx - 1 + deck.length) % deck.length);
  }

  function openHeroDetail(animeId) {
    if (!BA.catalog) return false;
    const anime = BA.catalog.getAnimeById(animeId);
    if (!BA.catalog.verifyRenderTarget(animeId, anime)) return false;

    if (BA.detail && typeof BA.detail.open === "function") {
      return BA.detail.open(anime.id);
    }

    const head = document.getElementById("detailHeaderTitle");
    const body = document.getElementById("detailContent");
    if (head) head.textContent = anime.title;
    if (body) {
      body.setAttribute("data-anime-id", anime.id);
      const metaBits = [];
      if (anime.year > 0) metaBits.push(String(anime.year));
      metaBits.push(formatFormatChip(anime));
      if (Number(anime.score) > 0) metaBits.push("\u2605 " + Number(anime.score).toFixed(1));
      if (anime.hindiDub) metaBits.push("Hindi Dub | Sub");

      const creditRows = [];
      if (anime.studio) creditRows.push("<div><strong>Studio:</strong> " + cfg.esc(anime.studio) + "</div>");
      if (anime.director) creditRows.push("<div><strong>Director:</strong> " + cfg.esc(anime.director) + "</div>");
      if (anime.cast && anime.cast.length) creditRows.push("<div><strong>Cast:</strong> " + cfg.esc(anime.cast.join(", ")) + "</div>");

      body.innerHTML = [
        '<div class="ba-detail-preview">',
        '  <img class="ba-detail-preview-banner" src="' + cfg.esc(anime.banner || anime.poster) + '" alt="' + cfg.esc(anime.title) + '" referrerpolicy="no-referrer">',
        '  <h2 class="ba-detail-preview-title">' + cfg.esc(anime.title) + "</h2>",
        '  <p class="ba-detail-preview-meta">' + cfg.esc(metaBits.join(" \u00b7 ")) + "</p>",
        anime.genres && anime.genres.length ? '  <p class="ba-hero-genres">' + cfg.esc(anime.genres.join(" \u00b7 ")) + "</p>" : "",
        anime.synopsis ? '  <p class="ba-detail-preview-copy">' + cfg.esc(anime.synopsis) + "</p>" : "",
        creditRows.length ? '  <div class="ba-detail-preview-credits">' + creditRows.join("") + "</div>" : "",
        "</div>"
      ].join("\n");
    }
    return BA.router.openOverlay("detailModal");
  }

  function openHeroTrailer(animeId) {
    if (BA.trailers && typeof BA.trailers.open === "function") {
      return BA.trailers.open(animeId);
    }
    return false;
  }

  function bindHeroEvents() {
    const stage = document.getElementById("heroBannerStage");
    const img = document.getElementById("heroBannerImg");
    const title = document.getElementById("heroTitle");
    const watchBtn = document.getElementById("heroWatchBtn");
    const trailerBtn = document.getElementById("heroTrailerBtn");

    if (img) {
      img.addEventListener("load", () => {
        img.classList.toggle("is-portrait-fallback", img.naturalHeight >= img.naturalWidth);
      });
    }

    const openCurrentDetail = () => {
      const slide = deck[currentIdx];
      if (slide && slide.anime) openHeroDetail(slide.anime.id);
    };

    if (watchBtn) watchBtn.addEventListener("click", openCurrentDetail);
    if (title) title.addEventListener("click", openCurrentDetail);

    if (trailerBtn) {
      trailerBtn.addEventListener("click", () => {
        const slide = deck[currentIdx];
        if (slide && slide.anime) openHeroTrailer(slide.anime.id);
      });
    }

    if (stage) {
      let sx = 0;
      let sy = 0;
      stage.addEventListener("touchstart", (e) => {
        if (!e.touches || !e.touches[0]) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });

      stage.addEventListener("touchend", (e) => {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.8) {
          suppressStageClickUntil = Date.now() + 300;
          if (dx < 0) nextSlide();
          else prevSlide();
        }
      }, { passive: true });

      stage.addEventListener("click", () => {
        if (Date.now() < suppressStageClickUntil) return;
        openCurrentDetail();
      });

      stage.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openCurrentDetail();
        }
      });
    }

    window.addEventListener("scroll", syncHomeTopbar, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopRotation(true);
      else startRotation();
    });

    store.subscribe((_st, reason) => {
      syncHomeTopbar();
      if (isHeroActive()) {
        if (!slideTimer) startRotation();
      } else {
        stopRotation(true);
      }
    });
  }

  function init() {
    if (initialized) return deck;
    deck = buildHeroDeck();
    if (!deck.length || !mountHeroDom()) return deck;
    initialized = true;
    bindHeroEvents();
    syncHomeTopbar();
    renderSlide(0);
    return deck;
  }

  BA.hero = {
    init,
    getDeck: () => deck.slice(),
    getCurrentIndex: () => currentIdx,
    getCurrentSlide: () => deck[currentIdx] || null,
    goToSlide,
    nextSlide,
    prevSlide,
    openHeroDetail,
    openHeroTrailer
  };
})();
