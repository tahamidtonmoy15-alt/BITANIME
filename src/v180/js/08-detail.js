/* 08-detail.js — Ghibli Per-Anime Detail Page, ID-Match Guard, Watch Order, Season Persistence & Episodes */
const DETAIL_STATE = {
  renderToken: 0,
  animeId: null,
  seasonIdx: 0,
  tickMode: false,
  epSort: "oldest",
  epFilter: "all",
  synopsisExpanded: false,
  playingEpNum: 0
};

function getCloudFilesForSeason(anime, seasonIdx) {
  if (!anime) return [];
  const seasons = getWatchOrderForAnime(anime);
  const season = seasons[seasonIdx] || seasons[0];
  const files = APP_STATE.cloudFiles || [];
  return files.filter((f) => {
    const lock = (APP_STATE.cloudLocks || {})[f.driveFileId || f.id];
    if (lock) {
      if (lock.anilistId && season && Number(lock.anilistId) === Number(season.anilistId)) return true;
      if (String(lock.animeId) === String(anime.id) && Number(lock.seasonIdx || 0) === Number(seasonIdx)) return true;
      return false;
    }
    if (f.anilistId && season && Number(f.anilistId) === Number(season.anilistId)) return true;
    return String(f.animeId) === String(anime.id) && Number(f.seasonIdx || 0) === Number(seasonIdx);
  });
}

function findCloudFileForEpisode(anime, seasonIdx, epNum) {
  const list = getCloudFilesForSeason(anime, seasonIdx);
  return list.find((f) => Number(f.epNum) === Number(epNum)) || null;
}

function findOfflineDownloadForEpisode(anime, seasonIdx, epNum) {
  return (APP_STATE.downloads || []).find(
    (d) => String(d.animeId) === String(anime.id) && Number(d.seasonIdx || 0) === Number(seasonIdx) && Number(d.epNum) === Number(epNum) && d.status === "completed"
  ) || null;
}

function buildInitialSeasonGallery(anime, season) {
  const urls = [];
  const push = (u) => {
    if (u && /^https?:\/\//i.test(u) && urls.indexOf(u) < 0) urls.push(u);
  };
  if (season) {
    if (season.banner && season.banner !== season.poster) push(season.banner);
    push(season.poster);
  }
  if (anime && anime.trailerYtId) {
    push("https://i.ytimg.com/vi/" + encodeURIComponent(anime.trailerYtId) + "/hqdefault.jpg");
  }
  return urls.slice(0, 6);
}

function openDetail(requestedId, opts) {
  const options = opts || {};
  const anime = getAnimeById(requestedId);
  const modal = document.getElementById("detailModal");
  const root = document.getElementById("detailContentRoot");
  if (!anime || !modal || !root) {
    showToast("Anime entry not found");
    return;
  }

  // Strict ID-match guard: never display a mismatched anime!
  if (String(anime.id) !== String(requestedId) && Number(anime.anilistId) !== Number(String(requestedId).replace(/^al_/, ""))) {
    return;
  }

  // If closing search, close silently without jumping tabs
  const searchEl = document.getElementById("searchOverlay");
  if (searchEl && !searchEl.hidden && BA.closeSearch) {
    BA.closeSearch(true);
  }

  DETAIL_STATE.renderToken += 1;
  DETAIL_STATE.animeId = anime.id;
  DETAIL_STATE.tickMode = false;
  DETAIL_STATE.synopsisExpanded = false;

  const seasons = getWatchOrderForAnime(anime);
  let targetSeasonIdx = typeof options.seasonIdx === "number"
    ? options.seasonIdx
    : getSelectedSeasonIndex(anime.id);

  // If opening Bleach 2026 standalone entry with no persisted choice yet, select 2026 Calamity part
  if (typeof options.seasonIdx !== "number" && typeof APP_STATE.selectedSeasonByAnimeId[anime.id] !== "number" && anime.anilistId === BLEACH_2026_LOCK.anilistId) {
    const idx2026 = seasons.findIndex((s) => Number(s.anilistId) === BLEACH_2026_LOCK.anilistId);
    if (idx2026 >= 0) targetSeasonIdx = idx2026;
  }
  DETAIL_STATE.seasonIdx = clamp(targetSeasonIdx, 0, Math.max(0, seasons.length - 1));

  // Keep playing only if re-expanding the exact same anime currently in Mini-Player
  const activePlay = BA.getActivePlayback ? BA.getActivePlayback() : null;
  const resumingSame = activePlay && activePlay.animeId === anime.id && options.expandFromMini;
  DETAIL_STATE.playingEpNum = resumingSame ? activePlay.epNum : 0;

  const theme = getAnimeTheme(anime);
  modal.style.setProperty("--dt-bg", theme.bg);
  modal.style.setProperty("--dt-accent", theme.accent);
  modal.setAttribute("data-anime-id", anime.id);
  modal.setAttribute("data-playing", DETAIL_STATE.playingEpNum > 0 ? "1" : "0");
  modal.hidden = false;
  document.body.classList.add("modal-locked");

  renderDetailDom();
  modal.scrollTop = 0;

  if (options.autoPlayEpisode && BA.playEpisode) {
    BA.playEpisode(anime.id, DETAIL_STATE.seasonIdx, Number(options.autoPlayEpisode));
  } else if (resumingSame && BA.restoreFullPlayerIntoDetail) {
    BA.restoreFullPlayerIntoDetail();
  }
}

function closeDetail() {
  const modal = document.getElementById("detailModal");
  if (!modal || modal.hidden) return;
  if (DETAIL_STATE.playingEpNum > 0 && BA.minimizePlayerToTopBar) {
    BA.minimizePlayerToTopBar();
  }
  modal.hidden = true;
  modal.setAttribute("data-playing", "0");
  document.body.classList.remove("modal-locked");
  if (BA.refreshHomePosters) BA.refreshHomePosters();
  if (APP_STATE.activeTab === "mylist" && BA.renderMyList) BA.renderMyList();
  if (APP_STATE.activeTab === "weekly" && BA.renderWeekly) BA.renderWeekly();
}

function renderDetailDom() {
  const anime = getAnimeById(DETAIL_STATE.animeId);
  const modal = document.getElementById("detailModal");
  const root = document.getElementById("detailContentRoot");
  if (!anime || !modal || !root) return;

  const token = DETAIL_STATE.renderToken;
  const seasons = getWatchOrderForAnime(anime);
  const season = seasons[DETAIL_STATE.seasonIdx] || seasons[0];
  const epCount = getSeasonEpisodeCount(season);
  const watchedSet = getWatchedSet(anime.id, DETAIL_STATE.seasonIdx);
  const watchedCount = Array.from(watchedSet).filter((n) => n >= 1 && n <= epCount).length;
  const watchedPct = epCount > 0 ? Math.round((watchedCount / epCount) * 100) : 0;
  const remainingEps = Math.max(0, epCount - watchedCount);
  const remMinsTotal = remainingEps * (anime.duration || 24);
  const remH = Math.floor(remMinsTotal / 60);
  const remM = remMinsTotal % 60;

  let nextEp = 1;
  for (let i = 1; i <= epCount; i++) {
    if (!watchedSet.has(i)) { nextEp = i; break; }
    nextEp = i;
  }

  const cloudFiles = getCloudFilesForSeason(anime, DETAIL_STATE.seasonIdx);
  const uploadedEpSet = new Set(cloudFiles.map((f) => Number(f.epNum)));
  const uploadedCount = Array.from(uploadedEpSet).filter((n) => n >= 1 && n <= epCount).length;
  const noVideoCount = Math.max(0, epCount - uploadedCount);

  const curStatus = (APP_STATE.myList[anime.id] && APP_STATE.myList[anime.id].status) || "Not Watched";
  const weeklyInfo = APP_STATE.weeklySelected[anime.id];
  const manageLabel = weeklyInfo ? ("Weekly: " + weeklyInfo.day.slice(0, 3) + " ▾") : "Manage ▾";

  const scoreVal = Number((season && season.score) || anime.score || 8.0);
  const circ = 2 * Math.PI * 21;
  const dashOffset = circ * (1 - clamp(scoreVal / 10, 0, 1));
  const primaryGenre = (anime.genres && anime.genres[0]) || "";
  const durStr = (season && season.format === "MOVIE")
    ? (Math.floor(anime.duration / 60) + "h " + (anime.duration % 60) + "m")
    : (anime.duration + "m");
  const langStr = anime.hindiDub ? "Japanese · Hindi Dub" : "Japanese";
  const metaParts = [
    (season && season.year) || anime.year,
    primaryGenre,
    durStr,
    langStr
  ].filter(Boolean);

  const crewFields = [];
  if (anime.studio) crewFields.push({ k: "Studio", v: anime.studio });
  if (anime.director) crewFields.push({ k: "Director", v: anime.director });
  if (anime.cast && anime.cast.length) crewFields.push({ k: "Cast", v: anime.cast.slice(0, 3).join(", ") });

  const heroArt = (season && season.banner) || anime.banner || (season && season.poster) || anime.poster;
  const seasonPoster = (season && season.poster) || anime.poster;
  const ctaText = season && season.isUpcoming
    ? "Upcoming · " + (season.year || 2027)
    : (season && season.format === "MOVIE"
      ? "Watch Movie"
      : (watchedCount > 0 ? ("Continue · EP " + nextEp) : "Start Watching E1"));

  const initialStills = buildInitialSeasonGallery(anime, season);

  // Build episode numbers according to sort + filter
  let epNums = [];
  for (let n = 1; n <= epCount; n++) epNums.push(n);
  if (DETAIL_STATE.epSort === "newest") epNums.reverse();
  if (DETAIL_STATE.epFilter === "unwatched") epNums = epNums.filter((n) => !watchedSet.has(n));
  else if (DETAIL_STATE.epFilter === "uploaded") epNums = epNums.filter((n) => uploadedEpSet.has(n));
  else if (DETAIL_STATE.epFilter === "novideo") epNums = epNums.filter((n) => !uploadedEpSet.has(n));

  root.innerHTML =
    '<div id="detailPlayerSlot" class="detail-player-slot"></div>' +

    '<div id="detailHeroArtWrap" class="detail-hero-wrap detail-hide-on-play">' +
      '<img class="detail-hero-blur" src="' + escHtml(heroArt) + '" alt="" aria-hidden="true">' +
      '<img class="detail-hero-art" src="' + escHtml(heroArt) + '" alt="' + escHtml(anime.title) + '">' +
      '<div class="detail-hero-grad"></div>' +
      '<div class="detail-float-bar">' +
        '<button type="button" id="btnDetailBack" class="detail-circle-btn" aria-label="Back">' + SVG_ICONS.back + '</button>' +
        '<button type="button" id="btnDetailMore" class="detail-circle-btn" aria-label="Share or More">&#8943;</button>' +
      '</div>' +
    '</div>' +

    '<div class="detail-body">' +
      '<div id="detailMetaBlock" class="detail-hide-on-play">' +
        '<div class="detail-top-grid">' +
          '<div>' +
            '<h1 id="detailAnimeTitle" class="detail-title">' + escHtml(anime.title) + '</h1>' +
            (anime.nativeTitle ? '<div class="detail-native">' + escHtml(anime.nativeTitle) + '</div>' : "") +
            '<div class="detail-meta-line">' + escHtml(metaParts.join(" · ")) + '</div>' +
            '<div class="detail-score-row">' +
              '<div class="score-ring-wrap" aria-label="Score ' + scoreVal.toFixed(1) + '">' +
                '<svg class="score-ring-svg" viewBox="0 0 50 50">' +
                  '<circle class="score-ring-bg" cx="25" cy="25" r="21"/>' +
                  '<circle class="score-ring-fg" cx="25" cy="25" r="21" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + dashOffset.toFixed(1) + '"/>' +
                '</svg>' +
                '<span class="score-ring-val">' + scoreVal.toFixed(1) + '</span>' +
              '</div>' +
              (anime.hindiDub ? '<button type="button" id="btnDetailHindiChip" class="detail-hindi-chip">Hindi Dub Available</button>' : "") +
            '</div>' +
          '</div>' +
          '<div class="detail-season-poster-box">' +
            '<img id="detailSeasonPosterImg" class="detail-season-poster-img" src="' + escHtml(seasonPoster) + '" alt="' + escHtml(season ? season.label : anime.title) + '">' +
          '</div>' +
        '</div>' +

        (anime.synopsis
          ? '<div class="detail-synopsis-wrap">' +
              '<p id="detailSynopsisText" class="detail-synopsis' + (DETAIL_STATE.synopsisExpanded ? "" : " is-clamped") + '">' + escHtml(anime.synopsis) + '</p>' +
              '<button type="button" id="btnDetailReadMore" class="detail-readmore-btn">' + (DETAIL_STATE.synopsisExpanded ? "Show less" : "Read more") + '</button>' +
            '</div>'
          : "") +

        (anime.genres && anime.genres.length
          ? '<div class="detail-genre-row">' + anime.genres.map((g) => '<span class="detail-genre-chip">' + escHtml(g) + '</span>').join("") + '</div>'
          : "") +

        '<div id="detailCrewQuoteWrap">' +
          (crewFields.length
            ? '<div class="detail-crew-card">' +
                crewFields.map((c) => '<div><div class="crew-k">' + escHtml(c.k) + '</div><div class="crew-v">' + escHtml(c.v) + '</div></div>').join("") +
              '</div>'
            : "") +
          (anime.quote ? '<blockquote class="detail-quote-card">&ldquo;' + escHtml(anime.quote) + '&rdquo;</blockquote>' : "") +
        '</div>' +

        '<div class="detail-actions-block">' +
          '<div class="detail-cta-row">' +
            '<button type="button" id="btnDetailStartWatch" class="hero-cta-primary">' + SVG_ICONS.play + '<span>' + escHtml(ctaText) + '</span></button>' +
            '<button type="button" id="btnDetailTrailer" class="hero-cta-trailer" aria-label="Watch Trailer">' + SVG_ICONS.trailer + '</button>' +
          '</div>' +
          '<div class="detail-status-row">' +
            ["Watching", "Completed", "Plan to Watch", "Not Watched"].map((st) =>
              '<button type="button" class="status-pill' + (curStatus === st ? " is-active" : "") + '" data-status-pill="' + escHtml(st) + '">' + escHtml(st) + '</button>'
            ).join("") +
            '<button type="button" id="btnDetailManageWeekly" class="status-pill status-pill-manage">' + escHtml(manageLabel) + '</button>' +
          '</div>' +
          '<div class="detail-cloud-row">' +
            '<button type="button" id="btnDetailUploadCloud" class="btn-outline-rose">&#8679; Upload Episodes</button>' +
            '<button type="button" id="btnDetailMoveCloud" class="btn-outline-rose">&#8644; Move Cloud Here</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<section id="detailGallerySection" class="detail-hide-on-play" data-season-idx="' + DETAIL_STATE.seasonIdx + '">' +
        '<div class="detail-sec-head">' +
          '<h2 class="detail-sec-title">GALLERY · ' + escHtml(season ? season.shortBadge : "S1") + ' Key Scenes</h2>' +
          '<span class="detail-sec-sub">Tap any scene</span>' +
        '</div>' +
        (season && season.isUpcoming
          ? '<div class="gallery-upcoming-note">Official scenes for ' + escHtml(season.label) + ' (' + escHtml(season.year) + ') will appear upon premiere.</div>'
          : '<div id="detailGalleryGrid" class="gallery-grid">' +
              initialStills.map((u) => '<div class="gallery-tile" data-lightbox-url="' + escHtml(u) + '"><img loading="lazy" src="' + escHtml(u) + '" alt="Key scene"></div>').join("") +
            '</div>') +
      '</section>' +

      '<section id="detailWatchOrderSection">' +
        '<div class="detail-sec-head">' +
          '<h2 class="detail-sec-title">Watch Order</h2>' +
          '<span class="detail-sec-sub">' + seasons.length + (seasons.length === 1 ? " Entry" : " Seasons &amp; Films") + '</span>' +
        '</div>' +
        '<div id="detailWatchOrderRail" class="watch-order-rail">' +
          seasons.map((s, idx) => {
            const cCount = getCloudFilesForSeason(anime, idx).length;
            const active = idx === DETAIL_STATE.seasonIdx;
            const metaLine = s.isUpcoming ? (s.year + " · Upcoming") : (s.year + " · " + getSeasonEpisodeCount(s) + " EP");
            return (
              '<article class="wo-card' + (active ? " is-active" : "") + '" data-wo-idx="' + idx + '" role="button" tabindex="0">' +
                '<div class="wo-poster-wrap">' +
                  '<img loading="lazy" src="' + escHtml(s.poster) + '" alt="' + escHtml(s.label) + '">' +
                  '<span class="wo-step-badge">#' + s.step + '</span>' +
                  '<span class="wo-season-badge' + (s.isUpcoming ? " is-upcoming" : "") + '">' + escHtml(s.shortBadge) + '</span>' +
                  (cCount > 0 ? '<span class="wo-cloud-badge">&#9729; ' + cCount + '</span>' : "") +
                '</div>' +
                '<div class="wo-title">' + escHtml(s.label) + '</div>' +
                '<div class="wo-meta">' + escHtml(metaLine) + '</div>' +
              '</article>'
            );
          }).join("") +
        '</div>' +
      '</section>' +

      '<section id="detailEpisodesSection">' +
        '<div class="ep-progress-head">' +
          '<span>' + watchedPct + '% Watched (' + watchedCount + '/' + epCount + ')</span>' +
          '<span>' + (season && season.isUpcoming ? "Upcoming" : ("~" + remH + "h " + remM + "m left")) + '</span>' +
        '</div>' +
        '<div class="ep-progress-track"><div class="ep-progress-fill" style="width:' + watchedPct + '%"></div></div>' +

        '<div class="ep-toolbar">' +
          (epCount > 0 ? '<button type="button" id="btnDetailNextEp" class="ep-next-btn">' + SVG_ICONS.play + '<span>Next EP ' + String(nextEp).padStart(2, "0") + '</span></button>' : "") +
          '<button type="button" id="btnDetailTickMode" class="ep-tool-btn' + (DETAIL_STATE.tickMode ? " is-active" : "") + '">Tick mode</button>' +
          '<button type="button" id="btnDetailEpUpload" class="ep-tool-btn ep-upload-btn">Upload</button>' +
          '<button type="button" id="btnDetailEpSort" class="ep-tool-btn">' + (DETAIL_STATE.epSort === "oldest" ? "Oldest &#9662;" : "Newest &#9662;") + '</button>' +
        '</div>' +

        '<div class="ep-toolbar">' +
          '<button type="button" class="pill-btn' + (DETAIL_STATE.epFilter === "all" ? " is-active" : "") + '" data-ep-filter="all">All (' + epCount + ')</button>' +
          '<button type="button" class="pill-btn' + (DETAIL_STATE.epFilter === "unwatched" ? " is-active" : "") + '" data-ep-filter="unwatched">Unwatched</button>' +
          '<button type="button" class="pill-btn' + (DETAIL_STATE.epFilter === "uploaded" ? " is-active" : "") + '" data-ep-filter="uploaded">Uploaded (' + uploadedCount + ')</button>' +
          '<button type="button" class="pill-btn' + (DETAIL_STATE.epFilter === "novideo" ? " is-active" : "") + '" data-ep-filter="novideo">No Video (' + noVideoCount + ')</button>' +
          '<button type="button" id="btnDetailMarkAll" class="ep-tool-btn">Mark all</button>' +
          '<button type="button" id="btnDetailResetWatched" class="ep-tool-btn">Reset</button>' +
        '</div>' +

        (season && season.isUpcoming
          ? '<div class="gallery-upcoming-note" style="margin-top:12px">Episodes will unlock when ' + escHtml(season.label) + ' premieres in ' + escHtml(season.year) + '.</div>'
          : '<div id="detailEpisodesGrid" class="episodes-grid">' +
              (epNums.length
                ? epNums.map((num) => {
                    const isW = watchedSet.has(num);
                    const hasCloud = uploadedEpSet.has(num);
                    const isPlay = DETAIL_STATE.playingEpNum === num;
                    return (
                      '<button type="button" class="ep-box' + (isW ? " is-watched" : "") + (isPlay ? " is-playing" : "") + '" data-ep-num="' + num + '">' +
                        (hasCloud ? '<span class="ep-box-cloud">&#9729;</span>' : "") +
                        (isW ? '<span class="ep-box-tick">&#10003;</span>' : "") +
                        '<span class="ep-box-num">' + String(num).padStart(2, "0") + '</span>' +
                        '<span class="ep-box-lbl">' + (hasCloud ? "CLOUD" : "EP") + '</span>' +
                      '</button>'
                    );
                  }).join("")
                : '<div class="gallery-upcoming-note" style="grid-column:1/-1">No episodes match this filter.</div>') +
            '</div>') +
      '</section>' +

      '<div class="detail-bottom-art detail-hide-on-play">' +
        '<img loading="lazy" src="' + escHtml(heroArt) + '" alt="">' +
        '<div class="detail-bottom-art-cap">' + escHtml(anime.title + " · " + (season ? season.label : "Season 1")) + '</div>' +
      '</div>' +
    '</div>';

  wireDetailEvents(anime, season, nextEp, epCount);

  // Async season-specific gallery stills hydration (strict token + season guard!)
  if (season && !season.isUpcoming && BA.api && BA.api.fetchSeasonGalleryStills) {
    BA.api.fetchSeasonGalleryStills(anime, season).then((stills) => {
      if (DETAIL_STATE.renderToken !== token || DETAIL_STATE.animeId !== anime.id) return;
      const gGrid = document.getElementById("detailGalleryGrid");
      if (!gGrid || !stills || !stills.length) return;
      gGrid.innerHTML = stills.slice(0, 6).map((u) =>
        '<div class="gallery-tile" data-lightbox-url="' + escHtml(u) + '"><img loading="lazy" src="' + escHtml(u) + '" alt="Key scene"></div>'
      ).join("");
    });
  }
}

function openWeeklyDayPickerForAnime(anime, seasonIdx) {
  const cur = APP_STATE.weeklySelected[anime.id];
  const curDay = cur ? cur.day : "Off";
  const choices = WEEKDAYS.concat(["Off"]);
  const html =
    '<p class="settings-v">Assign <strong>' + escHtml(anime.title) + '</strong> to your personal Weekly schedule:</p>' +
    '<div class="detail-status-row" style="margin-top:10px">' +
      choices.map((d) =>
        '<button type="button" class="status-pill' + (curDay === d ? " is-active" : "") + '" data-pick-day="' + escHtml(d) + '">' + escHtml(d) + '</button>'
      ).join("") +
    '</div>';
  openSheet("Manage Weekly Schedule", html);
  document.querySelectorAll("#sheetCard [data-pick-day]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const day = btn.getAttribute("data-pick-day");
      setWeeklyEntry(anime.id, day, seasonIdx);
      closeSheet();
      renderDetailDom();
      showToast(day === "Off" ? "Removed from Weekly" : ("Added to Weekly · " + day));
    });
  });
}

function wireDetailEvents(anime, season, nextEp, epCount) {
  const backBtn = document.getElementById("btnDetailBack");
  if (backBtn) backBtn.addEventListener("click", closeDetail);

  const moreBtn = document.getElementById("btnDetailMore");
  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      openWeeklyDayPickerForAnime(anime, DETAIL_STATE.seasonIdx);
    });
  }

  const readBtn = document.getElementById("btnDetailReadMore");
  if (readBtn) {
    readBtn.addEventListener("click", () => {
      DETAIL_STATE.synopsisExpanded = !DETAIL_STATE.synopsisExpanded;
      const p = document.getElementById("detailSynopsisText");
      if (p) p.classList.toggle("is-clamped", !DETAIL_STATE.synopsisExpanded);
      readBtn.textContent = DETAIL_STATE.synopsisExpanded ? "Show less" : "Read more";
    });
  }

  const hindiChip = document.getElementById("btnDetailHindiChip");
  if (hindiChip) {
    hindiChip.addEventListener("click", () => {
      if (BA.openHindiDubSheet) BA.openHindiDubSheet();
    });
  }

  const startBtn = document.getElementById("btnDetailStartWatch");
  if (startBtn) {
    startBtn.addEventListener("click", () => {
      if (season && season.isUpcoming) {
        showToast(season.label + " premieres in " + season.year);
        return;
      }
      if (BA.playEpisode) BA.playEpisode(anime.id, DETAIL_STATE.seasonIdx, nextEp);
    });
  }

  const trailerBtn = document.getElementById("btnDetailTrailer");
  if (trailerBtn) {
    trailerBtn.addEventListener("click", () => {
      if (BA.openTrailerForAnime) BA.openTrailerForAnime(anime.id);
    });
  }

  document.querySelectorAll("#detailContentRoot [data-status-pill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const st = btn.getAttribute("data-status-pill");
      setMyListStatus(anime.id, st);
      renderDetailDom();
      showToast(st === "Not Watched" ? "Removed from My List" : ("Saved as " + st));
    });
  });

  const manageBtn = document.getElementById("btnDetailManageWeekly");
  if (manageBtn) {
    manageBtn.addEventListener("click", () => openWeeklyDayPickerForAnime(anime, DETAIL_STATE.seasonIdx));
  }

  const uploadBtn = document.getElementById("btnDetailUploadCloud");
  if (uploadBtn) {
    uploadBtn.addEventListener("click", () => {
      if (BA.openDirectUploadForAnime) BA.openDirectUploadForAnime(anime.id, DETAIL_STATE.seasonIdx);
    });
  }

  const epUploadBtn = document.getElementById("btnDetailEpUpload");
  if (epUploadBtn) {
    epUploadBtn.addEventListener("click", () => {
      if (BA.openDirectUploadForAnime) BA.openDirectUploadForAnime(anime.id, DETAIL_STATE.seasonIdx);
    });
  }

  const moveBtn = document.getElementById("btnDetailMoveCloud");
  if (moveBtn) {
    moveBtn.addEventListener("click", () => {
      if (BA.openMoveCloudHereSheet) BA.openMoveCloudHereSheet(anime.id, DETAIL_STATE.seasonIdx);
    });
  }

  // Gallery lightbox tap
  const gallerySec = document.getElementById("detailGallerySection");
  if (gallerySec) {
    gallerySec.addEventListener("click", (e) => {
      const tile = e.target.closest("[data-lightbox-url]");
      if (!tile) return;
      const lb = document.getElementById("lightboxModal");
      const lbImg = document.getElementById("lightboxImg");
      if (lb && lbImg) {
        lbImg.src = tile.getAttribute("data-lightbox-url");
        lb.hidden = false;
      }
    });
  }

  // Watch Order season click -> persists selectedSeasonByAnimeId + updates Detail + reflects on Home & My List!
  document.querySelectorAll("#detailWatchOrderRail .wo-card[data-wo-idx]").forEach((card) => {
    card.addEventListener("click", () => {
      const idx = Number(card.getAttribute("data-wo-idx"));
      DETAIL_STATE.seasonIdx = idx;
      DETAIL_STATE.renderToken += 1;
      setSelectedSeasonIndex(anime.id, idx);
      renderDetailDom();
      if (DETAIL_STATE.playingEpNum > 0 && BA.restoreFullPlayerIntoDetail) {
        BA.restoreFullPlayerIntoDetail();
      }
      if (BA.refreshHomePosters) BA.refreshHomePosters();
    });
  });

  const nextBtn = document.getElementById("btnDetailNextEp");
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      if (BA.playEpisode) BA.playEpisode(anime.id, DETAIL_STATE.seasonIdx, nextEp);
    });
  }

  const tickBtn = document.getElementById("btnDetailTickMode");
  if (tickBtn) {
    tickBtn.addEventListener("click", () => {
      DETAIL_STATE.tickMode = !DETAIL_STATE.tickMode;
      tickBtn.classList.toggle("is-active", DETAIL_STATE.tickMode);
      showToast(DETAIL_STATE.tickMode ? "Tick mode ON — tap episodes to mark watched" : "Tick mode OFF");
    });
  }

  const sortBtn = document.getElementById("btnDetailEpSort");
  if (sortBtn) {
    sortBtn.addEventListener("click", () => {
      DETAIL_STATE.epSort = DETAIL_STATE.epSort === "oldest" ? "newest" : "oldest";
      renderDetailDom();
      if (DETAIL_STATE.playingEpNum > 0 && BA.restoreFullPlayerIntoDetail) BA.restoreFullPlayerIntoDetail();
    });
  }

  document.querySelectorAll("#detailEpisodesSection [data-ep-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      DETAIL_STATE.epFilter = btn.getAttribute("data-ep-filter");
      renderDetailDom();
      if (DETAIL_STATE.playingEpNum > 0 && BA.restoreFullPlayerIntoDetail) BA.restoreFullPlayerIntoDetail();
    });
  });

  const markAllBtn = document.getElementById("btnDetailMarkAll");
  if (markAllBtn) {
    markAllBtn.addEventListener("click", () => {
      for (let i = 1; i <= epCount; i++) setEpisodeWatched(anime.id, DETAIL_STATE.seasonIdx, i, true);
      renderDetailDom();
      showToast("Marked all " + epCount + " episodes watched");
    });
  }

  const resetBtn = document.getElementById("btnDetailResetWatched");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      APP_STATE.watchedEpisodes[getSeasonKey(anime.id, DETAIL_STATE.seasonIdx)] = [];
      saveState();
      renderDetailDom();
      showToast("Episode progress reset");
    });
  }

  // Episodes Grid Click: Tick Mode vs Video-Only Episode Playback!
  const epGrid = document.getElementById("detailEpisodesGrid");
  if (epGrid) {
    epGrid.addEventListener("click", (e) => {
      const box = e.target.closest(".ep-box[data-ep-num]");
      if (!box) return;
      const num = Number(box.getAttribute("data-ep-num"));
      if (DETAIL_STATE.tickMode) {
        const watched = getWatchedSet(anime.id, DETAIL_STATE.seasonIdx).has(num);
        setEpisodeWatched(anime.id, DETAIL_STATE.seasonIdx, num, !watched);
        renderDetailDom();
        if (DETAIL_STATE.playingEpNum > 0 && BA.restoreFullPlayerIntoDetail) BA.restoreFullPlayerIntoDetail();
        return;
      }
      if (BA.playEpisode) BA.playEpisode(anime.id, DETAIL_STATE.seasonIdx, num);
    });
  }
}

function setDetailPlayingEpisode(epNum) {
  DETAIL_STATE.playingEpNum = Number(epNum) || 0;
  const modal = document.getElementById("detailModal");
  if (modal) modal.setAttribute("data-playing", DETAIL_STATE.playingEpNum > 0 ? "1" : "0");
  document.querySelectorAll("#detailEpisodesGrid .ep-box").forEach((b) => {
    b.classList.toggle("is-playing", Number(b.getAttribute("data-ep-num")) === DETAIL_STATE.playingEpNum);
  });
}

function initDetail() {}

BA.initDetail = initDetail;
BA.openDetail = openDetail;
BA.closeDetail = closeDetail;
BA.renderDetailDom = renderDetailDom;
BA.setDetailPlayingEpisode = setDetailPlayingEpisode;
BA.getCloudFilesForSeason = getCloudFilesForSeason;
BA.findCloudFileForEpisode = findCloudFileForEpisode;
BA.findOfflineDownloadForEpisode = findOfflineDownloadForEpisode;
BA.detailState = DETAIL_STATE;
