/* BitAnime Pro v176.0 (Build 256) — Shared UI Kit, Universal Poster Click Routing & Studio Footer */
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
    const showRank = opts.rank > 0;
    const showRemove = !!opts.showRemove;
    const showListPill = opts.showListPill !== false && !showRemove;
    const isWide = !!opts.wide;
    const posterUrl = (isWide && anime.banner) ? anime.banner : (anime.poster || anime.banner || "");
    const cls = opts.grid ? "grid-card" : (isWide ? "rail-card is-wide" : "rail-card");

    const topLeft = showRank
      ? `<div class="card-top-left"><span class="rank-badge">${opts.rank}</span></div>`
      : (opts.badgeText ? `<div class="card-top-left"><span class="tag-badge">${escHtml(opts.badgeText)}</span></div>` : "");

    const topRight = showRemove
      ? `<div class="card-top-right">
           ${scorePillHtml(anime.score)}
           <button type="button" class="card-remove-btn" data-remove-id="${escHtml(anime.id)}" data-remove-scope="${escHtml(opts.removeScope || "mylist")}" aria-label="Remove">×</button>
         </div>`
      : `<div class="card-top-right">
           ${showListPill ? `<button type="button" class="list-pill ${inList ? "in-list" : ""}" data-toggle-list-id="${escHtml(anime.id)}">${inList ? "✓ In List" : "+ List"}</button>` : ""}
         </div>`;

    const botLeft = opts.botLeftText
      ? `<div class="card-bot-left"><span class="tag-badge dark">${escHtml(opts.botLeftText)}</span></div>`
      : "";

    const botRight = (!showRemove && anime.score > 0)
      ? `<div class="card-bot-right">${scorePillHtml(anime.score)}</div>`
      : "";

    const subText = opts.subText != null
      ? opts.subText
      : [anime.genres && anime.genres[0], anime.episodes ? `${anime.episodes} ep` : (anime.format || "")].filter(Boolean).join(" · ");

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

  // Single-instance Explore + Studio Footer (P41 zero void, P44 no flicker, P75-P77 single-line version & face-safe banner)
  function renderExploreAndStudioFooter() {
    const banner = window.Store.state.exploreBanner || "https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg";
    return `
      <div class="explore-footer-wrap">
        <div class="explore-card" data-action="open-search" role="button" tabindex="0">
          <img src="${escHtml(banner)}" alt="Explore anime" decoding="async">
          <div class="explore-card-scrim"></div>
          <div class="explore-card-body">
            <h3 class="explore-card-title">Explore Beyond Your Library</h3>
            <p class="explore-card-sub">Search any anime, watch order, season, or upcoming release.</p>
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
            <button type="button" class="pill" data-action="open-search">Discover</button>
            <button type="button" class="pill" data-action="open-add-title">+ Add Title</button>
            <button type="button" class="pill" data-action="open-cloud">Cloud Sync</button>
            <button type="button" class="pill" data-action="open-settings">Settings</button>
          </div>
          <div class="studio-foot-row">
            <button type="button" class="section-link" data-action="scroll-top">Back to top ↑</button>
          </div>
        </div>
      </div>`;
  }

  // Toast helper
  window.showToast = function (msg, ms = 2500) {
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

  // Universal delegated click handler — ANY poster tap opens Detail Page directly (Phone Failure #2 + Priority Fix #4 + P30!)
  function wireGlobalDelegation() {
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      // 1. Remove X button on My List / Weekly cards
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

      // 2. Quick "+ List" / "✓ In List" toggle pill (P64)
      const listBtn = target.closest("[data-toggle-list-id]");
      if (listBtn) {
        e.stopPropagation();
        const id = listBtn.dataset.toggleListId;
        const anime = window.Store.findAnime(id);
        if (!anime) return;
        const existing = window.Store.getMyListItem(anime.id);
        if (existing) {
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

      // 3. Footer / global action buttons
      const actBtn = target.closest("[data-action]");
      if (actBtn) {
        const act = actBtn.dataset.action;
        if (act === "open-search" && window.Search) return window.Search.open();
        if (act === "open-settings" && window.App) return window.App.openSettings();
        if (act === "open-add-title" && window.App) return window.App.openAddTitle();
        if (act === "open-cloud" && window.App) return window.App.switchTab("cloud");
        if (act === "scroll-top") return window.scrollTo({ top: 0, behavior: "smooth" });
      }

      // 4. Universal poster tap -> DIRECT Detail Page (NEVER opens Search!)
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
