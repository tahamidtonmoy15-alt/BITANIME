/* BitAnime Pro v176.0 (Build 256) — Bulletproof Detail Page
 * Order: Watch Order FIRST -> Gallery SECOND -> Episodes THIRD
 * Fixes Phone Failures #2/#3, Priority Fixes #1/#3/#4/#5, P28-P30, P50, P65, P68, P69
 */
(function () {
  "use strict";

  const { escHtml, cleanSynopsis } = window.Store;
  let sessionId = 0;
  let activeCtrl = null;
  let activeAnime = null;
  let activeSeasonIdx = 0;
  let synExpanded = false;

  function getActiveSeason() {
    if (!activeAnime) return null;
    const seasons = activeAnime.seasons || [];
    if (!seasons.length) {
      return {
        idx: 0,
        name: activeAnime.format === "MOVIE" ? "Movie" : "Season 1",
        fullLabel: activeAnime.title,
        anilistId: activeAnime.anilistId,
        malId: activeAnime.malId,
        format: activeAnime.format,
        year: activeAnime.year,
        episodes: activeAnime.episodes,
        status: activeAnime.status,
        score: activeAnime.score,
        poster: activeAnime.poster,
        banner: activeAnime.banner,
      };
    }
    const safeIdx = Math.max(0, Math.min(activeSeasonIdx, seasons.length - 1));
    return seasons[safeIdx];
  }

  function scoreRingSvg(score) {
    const val = Number(score) > 0 ? Number(score) : 0;
    const pct = Math.min(100, Math.max(0, val * 10));
    const r = 24;
    const circ = 2 * Math.PI * r;
    const dash = (pct / 100) * circ;
    return `
      <div class="score-ring-box" aria-label="Score ${val ? val.toFixed(1) : "N/A"}">
        <svg viewBox="0 0 58 58">
          <circle class="score-ring-track" cx="29" cy="29" r="${r}"></circle>
          <circle class="score-ring-arc" cx="29" cy="29" r="${r}" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}"></circle>
        </svg>
        <div class="score-ring-text">
          <span class="score-ring-val">${val > 0 ? val.toFixed(1) : "—"}</span>
          <span class="score-ring-lbl">SCORE</span>
        </div>
      </div>`;
  }

  function renderHeader(root) {
    const s = getActiveSeason();
    const myItem = window.Store.getMyListItem(activeAnime.id);
    const inWeekly = window.Store.isInWeeklyUser(activeAnime.id);
    const status = myItem ? myItem.status : "";
    const watched = window.Store.getWatched(activeAnime.id, activeSeasonIdx);
    const totalEps = Number(s.episodes || activeAnime.episodes) || 0;
    const isMovie = String(s.format || activeAnime.format || "").toUpperCase() === "MOVIE";
    const nextEp = watched.length > 0 ? Math.min(totalEps || 9999, Math.max(...watched) + 1) : 1;
    const ctaText = isMovie ? "Watch Movie" : (watched.length > 0 ? `Continue · EP ${nextEp}` : "Start Watching · EP 1");
    const poster = s.poster || activeAnime.poster || "";
    const banner = s.banner || activeAnime.banner || poster;
    const displayScore = Number(s.score || activeAnime.score) || 0;
    const yr = Number(s.year || activeAnime.year) || 0;
    const fmt = String(s.format || activeAnime.format || "TV").toUpperCase();
    const fullSyn = cleanSynopsis(activeAnime.synopsis || "An acclaimed anime series.", 900);
    const shortSyn = cleanSynopsis(fullSyn, 190);
    const needsToggle = fullSyn.length > shortSyn.length + 10;

    // Note: score is shown in the #FF4081 ring ONLY (not duplicated in meta pills — P65!)
    const metaPills = [
      fmt,
      yr > 1960 ? String(yr) : "",
      totalEps > 0 ? `${totalEps} EP` : "",
      s.status === "NOT_YET_RELEASED" ? "UPCOMING" : (s.status === "RELEASING" ? "AIRING" : (s.status === "FINISHED" ? "FINISHED" : "")),
      activeAnime.hindiDub ? "Hindi Dub ✓" : "Sub",
    ].filter(Boolean);

    root.innerHTML = `
      <div class="detail-backdrop-wrap">
        ${banner ? `<img class="detail-bg-banner" src="${escHtml(banner)}" alt="" decoding="async">` : ""}
        <div class="detail-bg-scrim"></div>
        <div class="detail-topbar">
          <button type="button" class="hdr-icon-btn" id="detailBackBtn" aria-label="Back">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <span class="section-badge">${escHtml(s.name || "Season 1")}</span>
        </div>
        <div class="detail-hero-grid">
          <div class="detail-info-col">
            <h1 class="detail-title">${escHtml(activeAnime.title)}</h1>
            <p class="detail-synopsis" id="detailSynTxt">${escHtml(synExpanded ? fullSyn : shortSyn)}</p>
            ${needsToggle ? `<button type="button" class="detail-syn-toggle" id="detailSynToggle">${synExpanded ? "Show less" : "Read more"}</button>` : ""}
            <div class="detail-meta-pills">
              ${metaPills.map((m, i) => `<span class="meta-chip ${i === metaPills.length - 1 && activeAnime.hindiDub ? "pink" : ""}">${escHtml(m)}</span>`).join("")}
            </div>
          </div>
          <div class="detail-poster-col">
            <div class="poster-frame ${poster ? "is-loading" : "is-fallback"}" style="width:104px;">
              ${poster ? `<img src="${escHtml(poster)}" alt="${escHtml(activeAnime.title)}" data-title="${escHtml(s.fullLabel || activeAnime.title)}" data-al-id="${s.anilistId || ""}">` : ""}
            </div>
            ${scoreRingSvg(displayScore)}
          </div>
        </div>
        <div class="detail-cta-row">
          <button type="button" class="btn-pink" id="detailPrimaryCta">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            <span>${escHtml(ctaText)}</span>
          </button>
          <button type="button" class="btn-pink-outline" id="detailTrailerBtn">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 4 20 12 6 20 6 4"/></svg>
            <span>Trailer</span>
          </button>
        </div>
        <div class="detail-status-row">
          <button type="button" class="detail-status-btn ${status === "watching" ? "active" : ""}" data-status="watching">Watching</button>
          <button type="button" class="detail-status-btn ${status === "completed" ? "active" : ""}" data-status="completed">Completed</button>
          <button type="button" class="detail-status-btn ${status === "plan" ? "active" : ""}" data-status="plan">Plan</button>
          <button type="button" class="detail-status-btn ${inWeekly ? "active" : ""}" id="detailWeeklyToggle">${inWeekly ? "✓ Weekly" : "+ Weekly"}</button>
        </div>
      </div>

      <!-- 1. WATCH ORDER FIRST (Brief + Priority Fix #5) -->
      <section id="detailWatchOrderSection" class="detail-section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Watch Order</h2></div>
          <span class="section-meta" id="detailWoCount"></span>
        </div>
        <div class="h-rail no-scrollbar" id="detailWatchOrderRail"></div>
      </section>

      <!-- 2. GALLERY SECOND (PDF page 17: 1-wide + 2x2 collage, hidden during episode play — P29!) -->
      <section id="detailGallerySection" class="detail-section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Gallery</h2></div>
          <span class="section-badge" id="detailGalSeasonTag">${escHtml(s.name || "S1")} · Key Scenes</span>
        </div>
        <div id="detailGalleryBody"></div>
      </section>

      <!-- 3. EPISODES THIRD -->
      <section id="detailEpisodesSection" class="detail-section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Episodes</h2></div>
          <span class="section-meta" id="detailEpCount"></span>
        </div>
        <div class="episode-list" id="detailEpisodesBody"></div>
      </section>
    `;

    root.querySelector("#detailBackBtn").onclick = close;
    const synBtn = root.querySelector("#detailSynToggle");
    if (synBtn) {
      synBtn.onclick = () => {
        synExpanded = !synExpanded;
        root.querySelector("#detailSynTxt").textContent = synExpanded ? fullSyn : shortSyn;
        synBtn.textContent = synExpanded ? "Show less" : "Read more";
      };
    }

    root.querySelector("#detailPrimaryCta").onclick = () => playEpisodeNumber(nextEp);
    root.querySelector("#detailTrailerBtn").onclick = () => {
      if (activeAnime.trailerYtId && window.Trailers) {
        window.Trailers.open({
          id: `det_${activeAnime.anilistId || activeAnime.id}`,
          animeId: activeAnime.id,
          anilistId: activeAnime.anilistId,
          title: s.fullLabel || activeAnime.title,
          subtitle: `${yr || "Official"} · Trailer`,
          ytId: activeAnime.trailerYtId,
          duration: "1:45",
          thumb: `https://i.ytimg.com/vi/${activeAnime.trailerYtId}/hqdefault.jpg`,
          badge: "OFFICIAL",
          isHd: true,
        });
      } else {
        window.Bridge.openExternal(`https://www.youtube.com/results?search_query=${encodeURIComponent((s.fullLabel || activeAnime.title) + " official trailer")}`);
      }
    };

    root.querySelectorAll("[data-status]").forEach((btn) => {
      btn.onclick = () => {
        const nextSt = btn.dataset.status;
        const cur = window.Store.getMyListItem(activeAnime.id);
        if (cur && cur.status === nextSt) {
          window.Store.removeFromMyList(activeAnime.id);
          window.showToast("Removed from My List");
        } else {
          window.Store.setMyListStatus(activeAnime, nextSt);
          window.showToast(`Set status: ${nextSt[0].toUpperCase() + nextSt.slice(1)}`);
        }
        renderStatusButtons(root);
      };
    });

    root.querySelector("#detailWeeklyToggle").onclick = () => {
      const added = window.Store.toggleWeeklyUser(activeAnime.id);
      window.showToast(added ? "Added to Weekly schedule" : "Removed from Weekly schedule");
      renderStatusButtons(root);
    };

    window.Api.hydratePosters(root);
  }

  function renderStatusButtons(root) {
    if (!root || !activeAnime) return;
    const item = window.Store.getMyListItem(activeAnime.id);
    const cur = item ? item.status : "";
    root.querySelectorAll("[data-status]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.status === cur);
    });
    const wkBtn = root.querySelector("#detailWeeklyToggle");
    if (wkBtn) {
      const inWk = window.Store.isInWeeklyUser(activeAnime.id);
      wkBtn.classList.toggle("active", inWk);
      wkBtn.textContent = inWk ? "✓ Weekly" : "+ Weekly";
    }
  }

  function renderWatchOrder(root) {
    const rail = root.querySelector("#detailWatchOrderRail");
    const countEl = root.querySelector("#detailWoCount");
    if (!rail || !activeAnime) return;
    const seasons = activeAnime.seasons || [getActiveSeason()];
    if (countEl) countEl.textContent = `${seasons.length} ${seasons.length === 1 ? "entry" : "entries"}`;

    rail.innerHTML = seasons.map((s, idx) => {
      const isAct = idx === activeSeasonIdx;
      const statusTag = s.status === "NOT_YET_RELEASED"
        ? `UPCOMING${s.year ? " " + s.year : ""}`
        : (s.format === "MOVIE" ? "MOVIE" : (s.year > 1960 ? String(s.year) : ""));
      const poster = s.poster || activeAnime.poster || "";
      return `
        <div class="wo-card ${isAct ? "active" : ""}" data-wo-idx="${idx}">
          <div class="poster-frame ${poster ? "is-loading" : "is-fallback"}">
            ${poster ? `<img src="${escHtml(poster)}" alt="${escHtml(s.name)}" data-title="${escHtml(s.fullLabel || s.name)}" data-al-id="${s.anilistId || ""}" loading="lazy">` : ""}
            ${statusTag ? `<div class="card-top-left"><span class="tag-badge ${isAct ? "" : "dark"}">${escHtml(statusTag)}</span></div>` : ""}
          </div>
          <div class="card-title" style="font-size:11.5px;">${escHtml(s.name)}</div>
          <div class="card-sub" style="font-size:10px;">${s.episodes > 0 ? `${s.episodes} EP` : (s.format || "TV")}</div>
        </div>`;
    }).join("");

    rail.querySelectorAll("[data-wo-idx]").forEach((card) => {
      card.onclick = () => {
        activeSeasonIdx = Number(card.dataset.woIdx);
        const detailEl = document.getElementById("detailView");
        if (detailEl) detailEl.classList.remove("detail-playing-ep");
        renderHeader(root);
        renderWatchOrder(root);
        loadAndRenderGallery(root, sessionId);
        renderEpisodes(root);
      };
    });
    window.Api.hydratePosters(rail);
  }

  async function loadAndRenderGallery(root, mySession) {
    const body = root.querySelector("#detailGalleryBody");
    const tag = root.querySelector("#detailGalSeasonTag");
    const s = getActiveSeason();
    if (!body || !s) return;
    if (tag) tag.textContent = `${s.name || "S1"} · Key Scenes`;

    // Immediate shimmer skeleton (1-wide + 2x2 matching PDF page 17)
    body.innerHTML = `<div class="gallery-collage">
      <div class="gallery-tile is-lead is-loading"></div>
      <div class="gallery-tile is-loading"></div>
      <div class="gallery-tile is-loading"></div>
      <div class="gallery-tile is-loading"></div>
      <div class="gallery-tile is-loading"></div>
    </div>`;

    const paintGallery = (imgs) => {
      if (mySession !== sessionId) return;
      if (!imgs || !imgs.length) return;
      body.innerHTML = `<div class="gallery-collage">${imgs.slice(0, 5).map((g, i) => `
        <div class="gallery-tile ${i === 0 ? "is-lead" : ""} is-loading" data-lightbox-url="${escHtml(g.url)}">
          <img src="${escHtml(g.url)}" alt="${escHtml(g.label)}" loading="eager">
        </div>`).join("")}</div>`;
      body.querySelectorAll("[data-lightbox-url]").forEach((tile) => {
        tile.onclick = () => {
          const lb = document.getElementById("lightboxModal");
          const img = document.getElementById("lightboxImg");
          if (lb && img) {
            img.src = tile.dataset.lightboxUrl;
            lb.classList.remove("hidden");
          }
        };
      });
      window.Api.hydratePosters(body);
    };

    const imgs = await window.Api.fetchSeasonGallery(s, activeAnime, activeCtrl ? activeCtrl.signal : null, paintGallery);
    if (mySession !== sessionId) return;

    if (!imgs.length) {
      body.innerHTML = `
        <div class="empty-state" style="margin:0 14px;">
          <strong>No gallery images available right now</strong>
          <button type="button" class="pill active" id="detailGalRetryBtn" style="margin-top:8px;">↻ Retry Gallery</button>
        </div>`;
      const rb = body.querySelector("#detailGalRetryBtn");
      if (rb) rb.onclick = () => loadAndRenderGallery(root, mySession);
      return;
    }

    paintGallery(imgs);
  }

  function getCloudEpisodesForActiveSeason() {
    if (!activeAnime) return [];
    return (window.Store.state.cloudEpisodes || []).filter(
      (e) => e.assignedAnimeId === activeAnime.id && Number(e.assignedSeasonIdx) === Number(activeSeasonIdx)
    ).sort((a, b) => (Number(a.epNum) || 0) - (Number(b.epNum) || 0));
  }

  function renderEpisodes(root) {
    const body = root.querySelector("#detailEpisodesBody");
    const countEl = root.querySelector("#detailEpCount");
    const s = getActiveSeason();
    if (!body || !s) return;

    const cloudEps = getCloudEpisodesForActiveSeason();
    const cloudByEp = new Map();
    cloudEps.forEach((e) => cloudByEp.set(Number(e.epNum) || 1, e));

    const dlByEp = new Map();
    (window.Store.state.downloads || []).forEach((d) => {
      if (d.animeId === activeAnime.id && Number(d.seasonIdx) === Number(activeSeasonIdx)) {
        dlByEp.set(Number(d.epNum) || 1, d);
      }
    });

    const watchedArr = window.Store.getWatched(activeAnime.id, activeSeasonIdx);
    const maxCloudEp = cloudEps.reduce((m, e) => Math.max(m, Number(e.epNum) || 0), 0);
    const total = Math.max(Number(s.episodes || 0), maxCloudEp, s.format === "MOVIE" ? 1 : 0);

    if (countEl) {
      const parts = [];
      if (total > 0) parts.push(`${watchedArr.length}/${total} watched`);
      if (cloudEps.length > 0) parts.push(`${cloudEps.length} cloud`);
      countEl.textContent = parts.join(" · ") || "Episodes";
    }

    if (total === 0) {
      body.innerHTML = `<div class="empty-state" style="margin:0;"><strong>Upcoming Release</strong>Episode schedule will appear automatically once airing begins.</div>`;
      return;
    }

    const capped = Math.min(total, 150);
    const rows = [];
    for (let ep = 1; ep <= capped; ep++) {
      const done = watchedArr.includes(ep);
      const cep = cloudByEp.get(ep);
      const dep = dlByEp.get(ep);
      const label = s.format === "MOVIE" ? `${s.name || "Movie"}` : `Episode ${ep}`;
      const subParts = [];
      if (dep) subParts.push("Offline Ready");
      if (cep) subParts.push(cep.isLocked ? "Cloud · Locked" : "Cloud");
      if (!dep && !cep) subParts.push(done ? "Watched" : "Tap check to track");

      rows.push(`
        <div class="ep-row ${done ? "is-watched" : ""}" data-ep-num="${ep}">
          <div class="ep-left">
            <button type="button" class="ep-check-btn ${done ? "watched" : ""}" data-check-ep="${ep}" aria-label="Mark Episode ${ep} watched">✓</button>
            <div class="ep-meta">
              <div class="ep-title">${escHtml(label)}</div>
              <div class="ep-sub">${escHtml(subParts.join(" · "))}</div>
            </div>
          </div>
          <div class="ep-actions">
            ${cep ? `<button type="button" class="ep-icon-btn" data-move-fid="${escHtml(cep.fileId)}" title="Move to another poster/season">⇄</button>` : ""}
            ${cep && !dep ? `<button type="button" class="ep-icon-btn" data-dl-ep="${ep}" title="Download Offline">↓</button>` : ""}
            <button type="button" class="ep-icon-btn play" data-play-ep="${ep}">▶ ${cep || dep ? "Play" : "Watch"}</button>
          </div>
        </div>`);
    }
    body.innerHTML = rows.join("");

    body.querySelectorAll("[data-check-ep]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const ep = Number(btn.dataset.checkEp);
        const nowDone = window.Store.toggleEpisodeWatched(activeAnime.id, activeSeasonIdx, ep);
        window.Bridge.haptic();
        renderEpisodes(root);
        if (nowDone) window.showToast(`Marked Episode ${ep} watched`);
      };
    });

    body.querySelectorAll("[data-play-ep]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        playEpisodeNumber(Number(btn.dataset.playEp));
      };
    });

    body.querySelectorAll("[data-dl-ep]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const ep = Number(btn.dataset.dlEp);
        const cep = cloudByEp.get(ep);
        if (cep) window.Bridge.downloadOffline(cep, activeAnime, activeSeasonIdx);
      };
    });

    body.querySelectorAll("[data-move-fid]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        if (window.Cloud) window.Cloud.openReassign(btn.dataset.moveFid);
      };
    });
  }

  function playEpisodeNumber(epNum) {
    if (!activeAnime) return;
    const detailEl = document.getElementById("detailView");
    // Hide Gallery strictly while playing an episode (P29!)
    if (detailEl) detailEl.classList.add("detail-playing-ep");

    const s = getActiveSeason();
    const ctx = { animeId: activeAnime.id, seasonIdx: activeSeasonIdx, epNum };
    const title = `${activeAnime.title} · ${s.name || "S1"} · EP ${epNum}`;
    const dl = (window.Store.state.downloads || []).find(
      (d) => d.animeId === activeAnime.id && Number(d.seasonIdx) === Number(activeSeasonIdx) && Number(d.epNum) === epNum
    );
    if (dl && dl.localPath) {
      window.Bridge.playLocalPath(dl.localPath, title, ctx);
      return;
    }
    const cep = getCloudEpisodesForActiveSeason().find((e) => Number(e.epNum) === epNum);
    if (cep && cep.fileId) {
      window.Bridge.playDriveEpisode(cep.fileId, title, ctx);
      return;
    }
    window.showToast(`No cloud/offline file linked for EP ${epNum}. Upload to Drive or mark watched.`);
  }

  async function enrichFromAniList(root, mySession) {
    const s = getActiveSeason();
    if (!s || !activeAnime) return;
    try {
      const bundle = await window.Api.fetchDetailBundle(activeAnime, s.anilistId || activeAnime.anilistId, activeCtrl ? activeCtrl.signal : null);
      if (mySession !== sessionId || !bundle) return;
      const m = bundle.media;
      if (m.description && (!activeAnime.synopsis || activeAnime.synopsis.length < 80)) {
        activeAnime.synopsis = cleanSynopsis(m.description, 850);
      }
      if (m.averageScore && !s.score) s.score = Math.round(m.averageScore) / 10;
      if (m.episodes && !s.episodes) s.episodes = m.episodes;
      if (m.bannerImage && !s.banner) s.banner = m.bannerImage;
      if (m.idMal && !s.malId) s.malId = m.idMal;
      if (m.trailer && m.trailer.site === "youtube" && m.trailer.id && !activeAnime.trailerYtId) {
        activeAnime.trailerYtId = m.trailer.id;
      }

      // Merge live franchise relations into Watch Order WITHOUT removing Bleach 2026 (185874) or existing seasons
      if (bundle.relations && bundle.relations.length > 1) {
        const curSeasons = Array.isArray(activeAnime.seasons) ? activeAnime.seasons.slice() : [];
        const haveAl = new Set(curSeasons.map((x) => Number(x.anilistId)).filter(Boolean));
        bundle.relations.forEach((rel) => {
          if (!haveAl.has(Number(rel.anilistId))) {
            haveAl.add(Number(rel.anilistId));
            curSeasons.push({ ...rel, idx: curSeasons.length });
          } else {
            const target = curSeasons.find((x) => Number(x.anilistId) === Number(rel.anilistId));
            if (target) {
              if (!target.poster && rel.poster) target.poster = rel.poster;
              if (!target.episodes && rel.episodes) target.episodes = rel.episodes;
              if (!target.year && rel.year) target.year = rel.year;
              if (!target.score && rel.score) target.score = rel.score;
              if (rel.status) target.status = rel.status;
              if (rel.malId && !target.malId) target.malId = rel.malId;
            }
          }
        });
        if (window.Store.isBleachTitle(activeAnime.title)) window.Store.ensureBleach2026Season(activeAnime);
        activeAnime.seasons = curSeasons.sort((a, b) => (a.year || 9999) - (b.year || 9999)).map((x, i) => ({ ...x, idx: i }));
        // Keep activeSeasonIdx pointing at the same anilistId
        const keepId = Number(s.anilistId);
        if (keepId > 0) {
          const newIdx = activeAnime.seasons.findIndex((x) => Number(x.anilistId) === keepId);
          if (newIdx >= 0) activeSeasonIdx = newIdx;
        }
      }

      renderWatchOrder(root);
      renderEpisodes(root);
    } catch (_) {}
  }

  function open(animeOrId, opts = {}) {
    const anime = window.Store.findAnime(animeOrId);
    if (!anime) {
      window.showToast("Could not load anime details.");
      return;
    }
    if (activeCtrl) activeCtrl.abort();
    activeCtrl = new AbortController();
    const mySession = ++sessionId;

    activeAnime = anime;
    synExpanded = false;
    if (window.Store.isBleachTitle(anime.title)) window.Store.ensureBleach2026Season(anime);
    activeSeasonIdx = (opts.seasonIdx != null && !Number.isNaN(Number(opts.seasonIdx)))
      ? Math.max(0, Math.min(Number(opts.seasonIdx), Math.max(0, (anime.seasons || []).length - 1)))
      : 0;

    const root = document.getElementById("detailView");
    if (!root) return;
    root.classList.remove("hidden", "detail-playing-ep");
    root.scrollTop = 0;

    // Paint immediately (<30ms) with Watch Order -> Gallery -> Episodes!
    renderHeader(root);
    renderWatchOrder(root);
    renderEpisodes(root);
    loadAndRenderGallery(root, mySession);

    // Enrich in background without blocking scroll or taps
    enrichFromAniList(root, mySession);
  }

  function close() {
    if (activeCtrl) {
      activeCtrl.abort();
      activeCtrl = null;
    }
    const root = document.getElementById("detailView");
    if (root) {
      root.classList.add("hidden");
      root.classList.remove("detail-playing-ep");
    }
    activeAnime = null;
  }

  function refreshIfOpen() {
    const root = document.getElementById("detailView");
    if (!root || root.classList.contains("hidden") || !activeAnime) return;
    renderStatusButtons(root);
    renderEpisodes(root);
  }

  window.Store.subscribe((topic) => {
    if (topic === "cloud" || topic === "downloads" || topic === "watched" || topic === "mylist") {
      refreshIfOpen();
    }
  });

  window.Detail = { open, close, refreshIfOpen, playEpisodeNumber };
})();
