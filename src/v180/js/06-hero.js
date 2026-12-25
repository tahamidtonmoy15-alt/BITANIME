/* 06-hero.js — Tall Portrait 9:19.5 Hero Carousel (4-Tier Group Order, Uncropped Official Poster) */
let HERO_SLIDES = [];
let HERO_INDEX = 0;
let HERO_RAF = 0;
let HERO_SLIDE_START = 0;
const HERO_SLIDE_MS = 7500;

function buildHeroQueue() {
  const all = getCatalog().filter((a) => a.poster && !a.isUpcoming);
  const used = new Set();
  const pick = (arr, limit, tag) => {
    const out = [];
    shuffleArr(arr).forEach((a) => {
      if (out.length < limit && !used.has(a.id)) {
        used.add(a.id);
        out.push({ anime: a, groupTag: tag });
      }
    });
    return out;
  };

  // Exact PDF §3 4-group order, random within each group:
  // (1) Current hit New Episodes -> (2) Always very Popular -> (3) Trending -> (4) Random
  const g1 = pick(all.filter((a) => a.year >= 2025 && (a.trending >= 25 || a.score >= 8.3)), 3, "NEW HIT");
  const g2 = pick(all.filter((a) => a.popularity >= 350000), 3, "POPULAR");
  const g3 = pick(all.filter((a) => a.trending >= 12 || a.score >= 8.4), 2, "TRENDING");
  const g4 = pick(all.filter((a) => a.score >= 7.8), 2, "RECOMMENDED");

  HERO_SLIDES = [...g1, ...g2, ...g3, ...g4];
  if (!HERO_SLIDES.length && all.length) {
    HERO_SLIDES = all.slice(0, 6).map((a) => ({ anime: a, groupTag: "POPULAR" }));
  }
}

function getHeroCtaLabel(anime) {
  if (!anime) return "Start Watching E1";
  const season = getActiveSeasonForAnime(anime);
  if (anime.format === "MOVIE" || (season && season.format === "MOVIE")) {
    return "Watch Movie";
  }
  const sIdx = getSelectedSeasonIndex(anime.id);
  const watched = getWatchedSet(anime.id, sIdx);
  const maxEp = getSeasonEpisodeCount(season);
  if (watched.size > 0 && maxEp > 0) {
    let nextEp = 1;
    for (let ep = 1; ep <= maxEp; ep++) {
      if (!watched.has(ep)) { nextEp = ep; break; }
      nextEp = ep;
    }
    return "Continue E" + nextEp;
  }
  return "Start Watching E1";
}

function getHeroNextEpNum(anime) {
  const season = getActiveSeasonForAnime(anime);
  const sIdx = getSelectedSeasonIndex(anime.id);
  const watched = getWatchedSet(anime.id, sIdx);
  const maxEp = Math.max(1, getSeasonEpisodeCount(season));
  for (let ep = 1; ep <= maxEp; ep++) {
    if (!watched.has(ep)) return ep;
  }
  return 1;
}

function renderHeroSlide(idx) {
  const root = document.getElementById("heroRoot");
  if (!root || !HERO_SLIDES.length) return;
  HERO_INDEX = ((idx % HERO_SLIDES.length) + HERO_SLIDES.length) % HERO_SLIDES.length;
  const entry = HERO_SLIDES[HERO_INDEX];
  const anime = entry.anime;
  const posterUrl = getDisplayPosterForAnime(anime);
  const season = getActiveSeasonForAnime(anime);
  const epCount = getSeasonEpisodeCount(season);
  const yearLabel = (season && season.year) || anime.year || 2026;
  const rankText = HERO_INDEX === 0
    ? ("TRENDING #1 · " + yearLabel)
    : (entry.groupTag + " · " + yearLabel);
  const formatChip = (season && season.format === "MOVIE")
    ? "MOVIE"
    : ((anime.format || "TV") + " · " + epCount + " EP");
  const audioChip = anime.hindiDub ? "Hindi Dub | Sub" : "Sub";
  const genreLine = [yearLabel].concat((anime.genres || []).slice(0, 3)).join(" · ");
  const ctaLabel = getHeroCtaLabel(anime);

  root.innerHTML =
    '<section id="heroSection" class="hero-section" data-anime-id="' + escHtml(anime.id) + '">' +
      '<div id="heroArtStage" class="hero-art-stage" role="button" tabindex="0" aria-label="Open ' + escHtml(anime.title) + '">' +
        '<img class="hero-bg-blur" src="' + escHtml(posterUrl) + '" alt="" aria-hidden="true">' +
        '<img id="heroPosterImg" class="hero-poster-contain" src="' + escHtml(posterUrl) + '" alt="' + escHtml(anime.title) + '">' +
      '</div>' +
      '<div id="heroContentBelow" class="hero-content-below">' +
        '<div id="heroRankPill" class="hero-rank-pill">' + escHtml(rankText) + '</div>' +
        '<h1 id="heroTitle" class="hero-title">' + escHtml(anime.title) + '</h1>' +
        '<div class="hero-chips-row">' +
          '<span class="hero-score-pill">&#9733; ' + Number(anime.score || 8.0).toFixed(1) + '</span>' +
          '<span class="hero-chip">' + escHtml(formatChip) + '</span>' +
          '<span class="hero-chip' + (anime.hindiDub ? " hero-chip-hindi" : "") + '">' + escHtml(audioChip) + '</span>' +
        '</div>' +
        '<div class="hero-meta-line">' + escHtml(genreLine) + '</div>' +
        '<p class="hero-synopsis">' + escHtml(anime.synopsis || "") + '</p>' +
        '<div class="hero-cta-row">' +
          '<button id="btnHeroStartWatching" class="hero-cta-primary" type="button">' + SVG_ICONS.play + '<span>' + escHtml(ctaLabel) + '</span></button>' +
          '<button id="btnHeroTrailer" class="hero-cta-trailer" type="button" aria-label="Watch Trailer">' + SVG_ICONS.trailer + '</button>' +
        '</div>' +
        '<div class="hero-progress-track"><div id="heroProgressFill" class="hero-progress-fill"></div></div>' +
        '<div id="heroDots" class="hero-dots">' +
          HERO_SLIDES.map((_, i) =>
            '<button type="button" class="hero-dot' + (i === HERO_INDEX ? " is-active" : "") + '" data-hero-dot="' + i + '" aria-label="Slide ' + (i + 1) + '"></button>'
          ).join("") +
        '</div>' +
      '</div>' +
    '</section>';

  const stage = document.getElementById("heroArtStage");
  if (stage) {
    stage.addEventListener("click", () => {
      if (BA.openDetail) BA.openDetail(anime.id);
    });
  }

  const startBtn = document.getElementById("btnHeroStartWatching");
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      const nextEp = getHeroNextEpNum(anime);
      if (BA.openDetail) BA.openDetail(anime.id, { autoPlayEpisode: nextEp });
    });
  }

  const trailerBtn = document.getElementById("btnHeroTrailer");
  if (trailerBtn) {
    trailerBtn.addEventListener("click", () => {
      if (BA.openTrailerForAnime) BA.openTrailerForAnime(anime.id);
    });
  }

  root.querySelectorAll("[data-hero-dot]").forEach((dot) => {
    dot.addEventListener("click", () => {
      const target = Number(dot.getAttribute("data-hero-dot"));
      renderHeroSlide(target);
      restartHeroProgress();
    });
  });

  HERO_SLIDE_START = performance.now();
}

function restartHeroProgress() {
  if (HERO_RAF) cancelAnimationFrame(HERO_RAF);
  HERO_SLIDE_START = performance.now();
  const tick = (now) => {
    const fill = document.getElementById("heroProgressFill");
    const homeActive = APP_STATE.activeTab === "home";
    const modalOpen = document.body.classList.contains("modal-locked") || document.body.classList.contains("search-open");
    if (!homeActive || modalOpen) {
      HERO_SLIDE_START = now;
    } else if (fill && HERO_SLIDES.length > 1) {
      const elapsed = now - HERO_SLIDE_START;
      const pct = clamp((elapsed / HERO_SLIDE_MS) * 100, 0, 100);
      fill.style.width = pct.toFixed(1) + "%";
      if (elapsed >= HERO_SLIDE_MS) {
        renderHeroSlide(HERO_INDEX + 1);
      }
    }
    HERO_RAF = requestAnimationFrame(tick);
  };
  HERO_RAF = requestAnimationFrame(tick);
}

function initHero() {
  buildHeroQueue();
  renderHeroSlide(0);
  restartHeroProgress();
}

function refreshHeroCurrentSlide() {
  if (HERO_SLIDES.length) renderHeroSlide(HERO_INDEX);
}

BA.initHero = initHero;
BA.refreshHeroCurrentSlide = refreshHeroCurrentSlide;
BA.renderHeroSlide = renderHeroSlide;
BA.getHeroSlides = () => HERO_SLIDES;
