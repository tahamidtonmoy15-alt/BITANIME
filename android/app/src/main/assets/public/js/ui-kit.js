/* BitAnime Pro v176.1 (Build 257) — Shared UI Kit matching PDF reference cards 100% */
(function () {
  "use strict";

  const { escHtml } = window.Store;

  function scorePillHtml(score) {
    const num = Number(score) || 0;
    if (num <= 0) return "";
    return `<span class="score-pill">★ ${num.toFixed(1)}</span>`;
  }

  function renderPosterCard(anime, opts = {}) {
    if (!anime) return "";
    const inList = !!window.Store.getMyListItem(anime.id);
    const variant = opts.variant || "";
    const isWide = !!opts.wide;
    const posterUrl = (isWide && anime.banner) ? anime.banner : (anime.poster || anime.banner || "");

    // Variant 1: PDF page 9 & 10 Trending Now (large bottom-left editorial rank numeral + top-right pink score pill)
    if (variant === "trending") {
      const subText = opts.subText != null
        ? opts.subText
        : [anime.genres && anime.genres[0], anime.episodes ? `${anime.episodes} ep` : (anime.format || "")].filter(Boolean).join(" · ");
      return `
        <article class="rail-card" data-open-anime-id="${escHtml(anime.id)}" data-open-anime-title="${escHtml(anime.title)}">
          <div class="poster-frame ${posterUrl ? "is-loading" : "is-fallback"}">
            ${posterUrl ? `<img src="${escHtml(posterUrl)}" alt="${escHtml(anime.title)}" data-title="${escHtml(anime.title)}" data-al-id="${anime.anilistId || ""}" loading="lazy" decoding="async">` : ""}
            <div class="poster-vignette"></div>
            <div class="card-top-right">${scorePillHtml(anime.score)}</div>
            <span class="trend-rank-num">${opts.rank || ""}</span>
          </div>
          <h3 class="card-title">${escHtml(anime.title)}</h3>
          ${subText ? `<p class="card-sub">${escHtml(subText)}</p>` : ""}
        </article>`;
    }

    // Variant 2: PDF page 10 New Episodes (NEW EP pink top-left, ★ score top-right, EP N dark bottom-left)
    if (variant === "newep") {
      const epN = Number(opts.epNum) || 1;
      const audioLbl = anime.hindiDub ? "Hindi Dub" : "Japanese Sub";
      return `
        <article class="rail-card is-newep" data-open-anime-id="${escHtml(anime.id)}" data-open-anime-title="${escHtml(anime.title)}">
          <div class="poster-frame ${posterUrl ? "is-loading" : "is-fallback"}">
            ${posterUrl ? `<img src="${escHtml(posterUrl)}" alt="${escHtml(anime.title)}" data-title="${escHtml(anime.title)}" data-al-id="${anime.anilistId || ""}" loading="lazy" decoding="async">` : ""}
            <div class="poster-vignette"></div>
            <div class="card-top-left"><span class="tag-badge">NEW EP</span></div>
            <div class="card-top-right">${scorePillHtml(anime.score)}</div>
            <div class="card-bot-left"><span class="tag-badge dark">EP ${epN}</span></div>
          </div>
          <h3 class="card-title">${escHtml(anime.title)}</h3>
          <p class="card-sub">S1 · Episode ${epN}</p>
          <p class="card-sub" style="color:var(--pink-light);">${escHtml(audioLbl)}</p>
        </article>`;
    }

    // Variant 3: PDF page 42 & 45 My List (score top-left, unified dark status pill + X top-right, Season/ratio bottom strip)
    if (variant === "mylist") {
      const statusTxt = opts.statusLabel || "Watching";
      const seasonLbl = opts.seasonLabel || "Season 1";
      const ratioTxt = opts.ratioText || "0/12";
      const dayTxt = opts.dayLabel || "";
      return `
        <article class="grid-card" data-open-anime-id="${escHtml(anime.id)}" data-open-anime-title="${escHtml(anime.title)}">
          <div class="poster-frame ${posterUrl ? "is-loading" : "is-fallback"}">
            ${posterUrl ? `<img src="${escHtml(posterUrl)}" alt="${escHtml(anime.title)}" data-title="${escHtml(anime.title)}" data-al-id="${anime.anilistId || ""}" loading="lazy" decoding="async">` : ""}
            <div class="card-top-left">${scorePillHtml(anime.score)}</div>
            <div class="card-top-right">
              <span class="list-pill in-list">✓ In List</span>
              <button type="button" class="card-remove-btn" data-remove-id="${escHtml(anime.id)}" data-remove-scope="mylist" aria-label="Remove">×</button>
            </div>
            <div class="mylist-poster-foot">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(seasonLbl)}</span>
              <span style="flex-shrink:0;color:var(--pink-light);">${escHtml(ratioTxt)}</span>
            </div>
          </div>
          <h3 class="card-title">${escHtml(anime.title)}</h3>
          <div class="mylist-meta-split">
            <span>${escHtml(statusTxt)}</span>
            ${dayTxt ? `<span style="color:var(--pink-light);font-weight:700;">${escHtml(dayTxt)}</span>` : ""}
          </div>
        </article>`;
    }

    // Default / Popular / Hindi / Seasonal card (top-right score pill, clean bottom-right optional + List)
    const cls = opts.grid ? "grid-card" : (isWide ? "rail-card is-wide" : "rail-card");
    const showListPill = opts.showListPill !== false && !opts.showRemove;
    const topLeft = opts.badgeText
      ? `<div class="card-top-left"><span class="tag-badge">${escHtml(opts.badgeText)}</span></div>`
      : "";
    const topRight = `<div class="card-top-right">${scorePillHtml(anime.score)}</div>`;
    const botLeft = opts.botLeftText
      ? `<div class="card-bot-left"><span class="tag-badge dark">${escHtml(opts.botLeftText)}</span></div>`
      : "";
    const botRight = showListPill
      ? `<div class="card-bot-right"><button type="button" class="list-pill ${inList ? "in-list" : ""}" data-toggle-list-id="${escHtml(anime.id)}">${inList ? "✓ In List" : "+ List"}</button></div>`
      : "";
    const subText = opts.subText != null
      ? opts.subText
      : [anime.format === "MOVIE" ? "Movie" : "Series", anime.episodes ? `${anime.episodes} ep` : (anime.genres && anime.genres[0] || "")].filter(Boolean).join(" · ");

    return `
      <article class="${cls}" data-open-anime-id="${escHtml(anime.id)}" data-open-anime-title="${escHtml(anime.title)}" data-open-season-idx="${opts.seasonIdx != null ? Number(opts.seasonIdx) : ""}">
        <div class="poster-frame ${isWide ? "is-wide" : ""} ${posterUrl ? "is-loading" : "is-fallback"}">
          ${posterUrl ? `<img src="${escHtml(posterUrl)}" alt="${escHtml(anime.title)}" data-title="${escHtml(anime.title)}" data-al-id="${anime.anilistId || ""}" loading="lazy" decoding="async">` : ""}
          ${topLeft}${topRight}${botLeft}${botRight}
        </div>
        <h3 class="card-title">${escHtml(anime.title)}</h3>
        ${subText ? `<p class="card-sub">${escHtml(subText)}</p>` : ""}
      </article>`;
  }

  // Single-instance Explore + Studio Footer matching PDF page 24 (single-line v176.1 (Build 257) — P41, P44, P75-P77)
  function renderExploreAndStudioFooter() {
    const banner = window.Store.state.exploreBanner || "https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg";
    return `
      <div class="explore-footer-wrap">
        <div class="explore-card" data-action="open-search" role="button" tabindex="0">
          <img src="${escHtml(banner)}" alt="Explore anime" decoding="async">
          <div class="explore-card-scrim"></div>
          <div class="explore-card-body">
            <h3 class="explore-card-title">Explore Beyond Your Library</h3>
            <p class="explore-card-sub">Search any anime, watch order, or upcoming release.</p>
          </div>
        </div>
        <div class="studio-card">
          <div class="studio-hdr">
            <div class="studio-brand">
              <span class="brand-dot" style="width:32px;height:32px;font-size:16px;">B</span>
              <div style="min-width:0;">
                <div style="font-size:15px;font-weight:900;color:#fff;">BitAnime Studio</div>
                <div class="studio-version">BitAnime.pro · v${window.Store.APP_VERSION} (Build ${window.Store.APP_BUILD})</div>
              </div>
            </div>
          </div>
          <p class="studio-desc">Cloud sync, offline episode downloads, real-time seasonal radar, and complete chronological watch-order guides.</p>
          <div class="studio-links">
            <button type="button" class="pill" data-action="open-watch-order">Watch Order</button>
            <button type="button" class="pill" data-action="open-search">Discover</button>
            <button type="button" class="pill" data-action="open-add-title">+ Add Title</button>
            <button type="button" class="pill" data-action="open-settings">Settings</button>
          </div>
          <div class="studio-foot-row">
            <button type="button" class="section-link" data-action="scroll-top">Back to top ↑</button>
          </div>
        </div>
      </div>`;
  }

  window.showToast = function (msg, ms = 2400) {
    const host = document.getElementById("toastHost");
    if (!host) return;
    const pill = document.createElement("div");
    pill.className = "toast-pill";
    pill.textContent = String(msg || "");
    host.innerHTML = "";
    host.appendChild(pill);
    setTimeout(() => {
      if (pill.parentNode === host) pill.remove();
    }, ms);
  };

  function wireGlobalDelegation() {
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      const remBtn = target.closest(".card-remove-btn[data-remove-id]");
      if (remBtn) {
        e.stopPropagation();
        const id = remBtn.dataset.removeId;
        const scope = remBtn.dataset.removeScope || "mylist";
        if (scope === "weekly") {
          window.Store.removeFromWeekly(id);
          window.showToast("Removed from Weekly");
        } else {
          window.Store.removeFromMyList(id);
          window.showToast("Removed from My List");
        }
        return;
      }

      const listBtn = target.closest("[data-toggle-list-id]");
      if (listBtn) {
        e.stopPropagation();
        const id = listBtn.dataset.toggleListId;
        const anime = window.Store.findAnime(id);
        if (!anime) return;
        if (window.Store.getMyListItem(anime.id)) {
          window.Store.removeFromMyList(anime.id);
          listBtn.classList.remove("in-list");
          listBtn.textContent = "+ List";
          window.showToast(`Removed ${anime.title} from My List`);
        } else {
          window.Store.setMyListStatus(anime, "watching");
          listBtn.classList.add("in-list");
          listBtn.textContent = "✓ In List";
          window.showToast(`Added ${anime.title} to My List`);
        }
        return;
      }

      const actBtn = target.closest("[data-action]");
      if (actBtn) {
        const act = actBtn.dataset.action;
        if (act === "open-search" && window.Search) return window.Search.open();
        if (act === "open-settings" && window.App) return window.App.openSettings();
        if (act === "open-add-title" && window.App) return window.App.openAddTitle();
        if (act === "open-watch-order" && window.Detail) {
          const sample = window.Store.findAnime("seed_bleach") || window.Store.state.catalog[0];
          if (sample) window.Detail.open(sample);
          return;
        }
        if (act === "open-cloud" && window.App) return window.App.switchTab("cloud");
        if (act === "scroll-top") return window.scrollTo({ top: 0, behavior: "smooth" });
      }

      const card = target.closest("[data-open-anime-id], [data-open-anime-title]");
      if (card) {
        const id = card.dataset.openAnimeId || "";
        const title = card.dataset.openAnimeTitle || "";
        const sIdxRaw = card.dataset.openSeasonIdx;
        const sIdx = (sIdxRaw !== "" && sIdxRaw != null && !Number.isNaN(Number(sIdxRaw))) ? Number(sIdxRaw) : null;
        const anime = window.Store.findAnime(id) || window.Store.findAnime(title);
        if (anime && window.Detail) {
          window.Detail.open(anime, sIdx != null ? { seasonIdx: sIdx } : {});
        }
      }
    });
  }

  window.UI = {
    scorePillHtml,
    renderPosterCard,
    renderExploreAndStudioFooter,
    wireGlobalDelegation,
  };
})();
