/* 11-trailers-seasonal-hindi.js — In-App Trailers Modal, Full Seasonal 2026-2027 & Complete Hindi Dub Sheet */
let ACTIVE_TRAILER_ID = "";
let TRAILER_QUEUE = [];

function openTrailerForAnime(animeId) {
  const anime = getAnimeById(animeId) || getCatalog().find((a) => a.trailerYtId);
  if (!anime) return;
  const modal = document.getElementById("trailerModal");
  const root = document.getElementById("trailerContentRoot");
  if (!modal || !root) return;

  const ytId = anime.trailerYtId || FALLBACK_PV_IDS[hashStr(anime.id) % FALLBACK_PV_IDS.length];
  ACTIVE_TRAILER_ID = anime.id;

  const pool = getCatalog().filter((a) => a.trailerYtId && a.id !== anime.id)
    .sort((a, b) => (b.trending - a.trending) || (b.score - a.score))
    .slice(0, 14);
  TRAILER_QUEUE = [anime].concat(pool);

  const embedUrl = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(ytId) +
    "?autoplay=1&rel=0&modestbranding=1&playsinline=1";

  root.innerHTML =
    '<div class="trailer-modal-head">' +
      '<div id="trailerModalTitle" class="trailer-modal-title">' + escHtml(anime.title + " · Official Trailer") + '</div>' +
      '<button type="button" id="btnCloseTrailerModal" class="sheet-close-btn" aria-label="Close Trailer">' + SVG_ICONS.close + '</button>' +
    '</div>' +
    '<div class="trailer-stage-wrap">' +
      '<iframe id="inAppTrailerIframe" class="player-iframe" src="' + escHtml(embedUrl) + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="Official Trailer"></iframe>' +
      '<div id="trailerModalSpinner" class="player-spinner"></div>' +
    '</div>' +
    '<div class="trailer-upnext-head">Up Next · Tap to Switch Instantly</div>' +
    '<div id="trailerUpNextList" class="trailer-upnext-list">' +
      TRAILER_QUEUE.map((item) => {
        const yid = item.trailerYtId || FALLBACK_PV_IDS[0];
        const thumb = "https://i.ytimg.com/vi/" + encodeURIComponent(yid) + "/hqdefault.jpg";
        return (
          '<div class="upnext-row' + (item.id === ACTIVE_TRAILER_ID ? " is-active" : "") + '" data-upnext-id="' + escHtml(item.id) + '" role="button" tabindex="0">' +
            '<img class="upnext-thumb" loading="lazy" src="' + escHtml(thumb) + '" alt="' + escHtml(item.title) + '">' +
            '<div class="search-row-info">' +
              '<div class="search-row-title">' + escHtml(item.title) + '</div>' +
              '<div class="search-row-meta">' + item.year + ' · &#9733; ' + Number(item.score || 8.0).toFixed(1) + ' · In-App HD</div>' +
            '</div>' +
          '</div>'
        );
      }).join("") +
    '</div>';

  modal.hidden = false;
  document.body.classList.add("modal-locked");

  // Fast <900ms loader settle
  setTimeout(() => {
    const sp = document.getElementById("trailerModalSpinner");
    if (sp) sp.hidden = true;
  }, 650);

  const closeBtn = document.getElementById("btnCloseTrailerModal");
  if (closeBtn) closeBtn.addEventListener("click", closeTrailerModal);

  const upNext = document.getElementById("trailerUpNextList");
  if (upNext) {
    upNext.addEventListener("click", (e) => {
      const row = e.target.closest("[data-upnext-id]");
      if (!row) return;
      const nextId = row.getAttribute("data-upnext-id");
      const nextAnime = getAnimeById(nextId);
      if (!nextAnime) return;
      ACTIVE_TRAILER_ID = nextAnime.id;
      const ny = nextAnime.trailerYtId || FALLBACK_PV_IDS[0];
      const iframe = document.getElementById("inAppTrailerIframe");
      const sp = document.getElementById("trailerModalSpinner");
      const ttl = document.getElementById("trailerModalTitle");
      if (sp) sp.hidden = false;
      if (ttl) ttl.textContent = nextAnime.title + " · Official Trailer";
      if (iframe) {
        iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(ny) +
          "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
      }
      upNext.querySelectorAll(".upnext-row").forEach((r) => {
        r.classList.toggle("is-active", r.getAttribute("data-upnext-id") === ACTIVE_TRAILER_ID);
      });
      // Instant <650ms Up Next switch
      setTimeout(() => { if (sp) sp.hidden = true; }, 450);
    });
  }
}

function closeTrailerModal() {
  const modal = document.getElementById("trailerModal");
  const root = document.getElementById("trailerContentRoot");
  if (root) root.innerHTML = "";
  if (modal) modal.hidden = true;
  const detailOpen = document.getElementById("detailModal") && !document.getElementById("detailModal").hidden;
  if (!detailOpen) document.body.classList.remove("modal-locked");
}

function openHindiDubSheet() {
  const stats = getHindiStats();
  const renderList = (mode) => {
    const arr = mode === "active" ? stats.activeList : stats.list;
    const box = document.getElementById("hindiSheetList");
    if (!box) return;
    box.innerHTML = arr.map((a) =>
      '<div class="search-row" data-sheet-anime="' + escHtml(a.id) + '">' +
        '<img class="search-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(a)) + '" alt="' + escHtml(a.title) + '">' +
        '<div class="search-row-info">' +
          '<div class="search-row-title">' + escHtml(a.title) + '</div>' +
          '<div class="search-row-meta">' + (a.hindiActive ? ("Weekly · " + a.airDay + " · ") : "") + a.year + ' · &#9733; ' + Number(a.score || 8.0).toFixed(1) + '</div>' +
        '</div>' +
      '</div>'
    ).join("");
  };

  const html =
    '<div class="pill-strip" style="padding:0 0 10px">' +
      '<button type="button" class="pill-btn is-active" data-hd-tab="active">Running Weekly (' + stats.active + ')</button>' +
      '<button type="button" class="pill-btn" data-hd-tab="all">All Hindi Dubs (' + stats.total + ')</button>' +
    '</div>' +
    '<div id="hindiSheetList" style="display:flex;flex-direction:column;gap:8px"></div>';
  openSheet("Hindi Dub Directory (" + stats.total + ")", html);
  renderList("active");

  const card = document.getElementById("sheetCard");
  if (card) {
    card.addEventListener("click", (e) => {
      const tb = e.target.closest("[data-hd-tab]");
      if (tb) {
        card.querySelectorAll("[data-hd-tab]").forEach((b) => b.classList.toggle("is-active", b === tb));
        renderList(tb.getAttribute("data-hd-tab"));
        return;
      }
      const row = e.target.closest("[data-sheet-anime]");
      if (row) {
        const id = row.getAttribute("data-sheet-anime");
        closeSheet();
        if (BA.openDetail) BA.openDetail(id);
      }
    });
  }
}

function openSeasonalFullSheet(year, season) {
  const list = BA.getSeasonalFilteredList ? BA.getSeasonalFilteredList() : getCatalog().slice(0, 24);
  const html =
    '<div style="display:flex;flex-direction:column;gap:8px">' +
      list.map((a) =>
        '<div class="search-row" data-sheet-anime="' + escHtml(a.id) + '">' +
          '<img class="search-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(a)) + '" alt="' + escHtml(a.title) + '">' +
          '<div class="search-row-info">' +
            '<div class="search-row-title">' + escHtml(a.title) + '</div>' +
            '<div class="search-row-meta">' + (a.isUpcoming ? "Upcoming · " : "") + a.year + ' · ' + (a.genres[0] || a.format) + (a.hindiDub ? " · Hindi Dub" : "") + '</div>' +
          '</div>' +
        '</div>'
      ).join("") +
    '</div>';
  openSheet("Seasonal " + year + " · " + season + " (" + list.length + ")", html);
  const card = document.getElementById("sheetCard");
  if (card) {
    card.addEventListener("click", (e) => {
      const row = e.target.closest("[data-sheet-anime]");
      if (row) {
        closeSheet();
        if (BA.openDetail) BA.openDetail(row.getAttribute("data-sheet-anime"));
      }
    });
  }
}

function openCatalogCollectionSheet(kind) {
  const all = getCatalog().slice();
  const list = kind === "toprated"
    ? all.sort((a, b) => (b.score - a.score) || (b.popularity - a.popularity)).slice(0, 40)
    : all.sort((a, b) => b.popularity - a.popularity).slice(0, 40);
  const title = kind === "toprated" ? "Top Rated Anime" : "All-Time Popular";
  const html = '<div style="display:flex;flex-direction:column;gap:8px">' +
    list.map((a, i) =>
      '<div class="search-row" data-sheet-anime="' + escHtml(a.id) + '">' +
        '<img class="search-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(a)) + '" alt="">' +
        '<div class="search-row-info">' +
          '<div class="search-row-title">#' + (i + 1) + ' ' + escHtml(a.title) + '</div>' +
          '<div class="search-row-meta">' + a.year + ' · &#9733; ' + Number(a.score || 8.0).toFixed(1) + '</div>' +
        '</div>' +
      '</div>'
    ).join("") + '</div>';
  openSheet(title, html);
  const card = document.getElementById("sheetCard");
  if (card) {
    card.addEventListener("click", (e) => {
      const row = e.target.closest("[data-sheet-anime]");
      if (row) { closeSheet(); if (BA.openDetail) BA.openDetail(row.getAttribute("data-sheet-anime")); }
    });
  }
}

function initTrailersAndModals() {}

BA.initTrailersAndModals = initTrailersAndModals;
BA.openTrailerForAnime = openTrailerForAnime;
BA.closeTrailerModal = closeTrailerModal;
BA.openHindiDubSheet = openHindiDubSheet;
BA.openSeasonalFullSheet = openSeasonalFullSheet;
BA.openCatalogCollectionSheet = openCatalogCollectionSheet;
