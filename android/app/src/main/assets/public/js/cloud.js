/* BitAnime Pro v176.1 (Build 257) — BitAnime Cloud (P38-P40, P60, P70, P87 + Direct Hybrid Cloud Streaming) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  let filterGenre = "ALL";
  let filterText = "";
  let reassignFileId = "";

  function fmtSize(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n >= 1024 ** 4) return (n / 1024 ** 4).toFixed(2) + " TB";
    if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(2) + " GB";
    if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return "0 B";
  }

  function groupCloudByPoster() {
    const map = new Map();
    (window.Store.state.cloudEpisodes || []).forEach((ep) => {
      const aId = ep.assignedAnimeId || ep.animeTitle || "unknown";
      const sIdx = Number(ep.assignedSeasonIdx) || 0;
      const key = `${aId}__s${sIdx}`;
      if (!map.has(key)) {
        const anime = window.Store.findAnime(aId) || { id: aId, title: ep.assignedAnimeTitle || ep.animeTitle || "Cloud Anime", genres: [], poster: "" };
        const sObj = (anime.seasons && anime.seasons[sIdx]) || null;
        map.set(key, {
          key,
          anime,
          seasonIdx: sIdx,
          seasonName: (sObj && sObj.name) || `Season ${sIdx + 1}`,
          poster: (sObj && sObj.poster) || anime.poster || "",
          episodes: [],
          totalBytes: 0,
        });
      }
      const grp = map.get(key);
      grp.episodes.push(ep);
      grp.totalBytes += Number(ep.size) || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.episodes.length - a.episodes.length);
  }

  function renderProfileCard() {
    const ds = window.Store.state.driveStatus;
    if (!ds.connected) {
      return `
        <div class="cloud-card">
          <div class="cloud-profile-row">
            <div class="cloud-avatar-wrap">
              <div class="cloud-avatar">B</div>
            </div>
            <div class="cloud-profile-meta">
              <div class="cloud-name">BitAnime Cloud</div>
              <div class="cloud-email">Stream &amp; back up your private Google Drive anime vault</div>
              <div class="cloud-folder">Folder: ${escHtml(ds.rootFolder || "BITANIME CLOUD")}</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:14px;">
            <button type="button" class="btn-pink" id="cloudConnectBtn" style="flex:1;">Connect Google Drive</button>
            <button type="button" class="btn-dark" id="cloudScanLocalBtn">Scan Vault</button>
          </div>
        </div>`;
    }

    const initial = (ds.displayName || ds.accountEmail || "U").trim().charAt(0).toUpperCase();
    // P38: user email WITH Google profile picture + Google Drive-style connected tick badge!
    // P60: strict pink accent (NO green dot!)
    // P70: email and folder on separate lines (NO trailing "·"!)
    return `
      <div class="cloud-card">
        <div class="cloud-profile-top">
          <div class="cloud-avatar-wrap">
            <div class="cloud-avatar">
              ${ds.photoUrl ? `<img src="${escHtml(ds.photoUrl)}" alt="${escHtml(ds.displayName || "Profile")}" referrerpolicy="no-referrer" onerror="this.remove()">` : escHtml(initial)}
            </div>
            <span class="cloud-connected-tick" title="Connected">✓</span>
          </div>
          <div class="cloud-profile-name-col">
            <div class="cloud-name">${escHtml(ds.displayName || "Google Drive")}</div>
            <div style="font-size:10.5px;color:var(--pink-light);font-weight:600;">Google Drive Vault</div>
          </div>
          <span class="cloud-badge">Connected ✓</span>
        </div>
        <div class="cloud-account-lines">
          <div class="cloud-email">${escHtml(ds.accountEmail || "")}</div>
          <div class="cloud-folder">Folder: ${escHtml(ds.rootFolder || "BITANIME CLOUD")}</div>
        </div>
        <div class="cloud-actions-row">
          <button type="button" class="btn-pink" id="cloudUploadBtn">↑ Upload</button>
          <button type="button" class="btn-dark" id="cloudSyncBtn">${ds.syncing ? "Syncing..." : "↻ Sync"}</button>
          <button type="button" class="btn-dark" id="cloudScanBtn">⚡ Scan</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:9px;border-top:1px solid var(--border);">
          <div style="display:flex;gap:10px;">
            <button type="button" class="section-link" id="cloudBackupBtn">Back up Sync</button>
            <button type="button" class="section-link" id="cloudRestoreBtn">Restore Sync</button>
          </div>
          <button type="button" class="section-meta" id="cloudDisconnectBtn" style="padding:3px 6px;">Disconnect</button>
        </div>
      </div>`;
  }

  // Exact proportional storage bar matching legend colors 1:1 (P87!)
  function renderStorageCard() {
    const dq = window.Store.state.driveQuota;
    const limit = Number(dq.limit) || 0;
    const usage = Number(dq.usage) || 0;
    const bitanime = Number(dq.bitanimeBytes) || 0;
    if (limit <= 0 && bitanime <= 0) return "";

    const effLimit = limit > 0 ? limit : Math.max(usage, bitanime, 15 * 1024 ** 3);
    const other = Math.max(0, usage - bitanime);
    const free = Math.max(0, effLimit - Math.max(usage, bitanime));
    const usedTotal = Math.min(effLimit, Math.max(usage, bitanime));
    const pctTotal = ((usedTotal / effLimit) * 100);
    const pctBa = (Math.min(bitanime, effLimit) / effLimit) * 100;
    const pctOther = (Math.min(other, effLimit) / effLimit) * 100;

    return `
      <div class="storage-card">
        <div class="storage-hdr">
          <span style="display:inline-flex;align-items:center;gap:6px;"><span class="legend-dot" style="background:var(--pink);"></span>Google Drive Storage</span>
          <span style="color:var(--text-2);">${fmtSize(usedTotal)} / ${fmtSize(effLimit)} (${pctTotal.toFixed(pctTotal < 1 ? 1 : 0)}%)</span>
        </div>
        <div class="storage-bar-track">
          <div class="storage-seg-bitanime" style="width:${pctBa.toFixed(3)}%;${bitanime > 0 ? "min-width:2px;" : ""}"></div>
          <div class="storage-seg-other" style="width:${pctOther.toFixed(3)}%;${other > 0 ? "min-width:2px;" : ""}"></div>
          <div class="storage-seg-free"></div>
        </div>
        <div class="storage-legend">
          <span class="legend-item"><span class="legend-dot" style="background:var(--pink);"></span>BitAnime: ${fmtSize(bitanime)}</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--pink-other);"></span>Other Drive: ${fmtSize(other)}</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--card-3);"></span>Free: ${fmtSize(free)}</span>
        </div>
      </div>`;
  }

  function renderUploadQueue() {
    const uq = window.Store.state.uploadQueue;
    if (!uq || uq.state === "idle") return "";
    return `
      <div class="queue-panel">
        <div class="settings-row">
          <strong style="font-size:13px;">Upload Queue · ${escHtml(uq.state)}</strong>
          <span class="section-badge">${Math.round(uq.percent || 0)}%</span>
        </div>
        <div class="storage-bar-track" style="margin-top:8px;height:6px;">
          <div class="storage-seg-bitanime" style="width:${Math.min(100, Math.max(0, uq.percent || 0))}%;"></div>
        </div>
        ${uq.message ? `<div class="card-sub" style="margin-top:6px;">${escHtml(uq.message)}</div>` : ""}
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button type="button" class="pill" id="uqRetryBtn">Retry</button>
          <button type="button" class="pill" id="uqClearBtn">Clear</button>
        </div>
      </div>`;
  }

  function render() {
    const view = document.getElementById("view-cloud");
    if (!view) return;
    const groups = groupCloudByPoster();
    const totalEps = (window.Store.state.cloudEpisodes || []).length;
    const totalBytes = Number(window.Store.state.driveQuota.bitanimeBytes) || 0;

    // Collect genre counts
    const gMap = new Map();
    groups.forEach((g) => {
      ((g.anime && g.anime.genres) || []).forEach((gen) => {
        gMap.set(gen, (gMap.get(gen) || 0) + 1);
      });
    });
    const genrePills = [{ key: "ALL", label: "All", count: groups.length }]
      .concat(Array.from(gMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g, c]) => ({ key: g, label: g, count: c })));

    const filtered = groups.filter((g) => {
      if (filterGenre !== "ALL" && !(g.anime.genres || []).includes(filterGenre)) return false;
      if (filterText && !(`${g.anime.title} ${g.seasonName}`).toLowerCase().includes(filterText.toLowerCase())) return false;
      return true;
    });

    view.innerHTML = `
      ${renderProfileCard()}
      <div class="cloud-stats-row">
        <div class="stat-box"><div class="stat-num">${totalEps}</div><div class="stat-lbl">Cloud Episodes</div></div>
        <div class="stat-box"><div class="stat-num">${groups.length}</div><div class="stat-lbl">Anime Posters</div></div>
        <div class="stat-box"><div class="stat-num">${fmtSize(totalBytes)}</div><div class="stat-lbl">BitAnime Used</div></div>
      </div>
      ${renderUploadQueue()}
      ${renderStorageCard()}
      <div class="search-input-wrap">
        <input type="search" id="cloudFilterInput" class="text-input" placeholder="Filter cloud library..." value="${escHtml(filterText)}">
      </div>
      <div class="pill-row no-scrollbar">
        ${genrePills.map((p) => `<button type="button" class="pill ${filterGenre === p.key ? "active" : ""}" data-cl-genre="${escHtml(p.key)}">${escHtml(p.label)} (${p.count})</button>`).join("")}
      </div>
      ${filtered.length
        ? `<div class="poster-grid">${filtered.map((g) => {
            const epNums = g.episodes.map((e) => Number(e.epNum) || 1).sort((a, b) => a - b);
            const watched = window.Store.getWatched(g.anime.id, g.seasonIdx);
            const nextCloudEp = epNums.find((n) => !watched.includes(n)) ?? epNums[0] ?? 1;
            return `
            <article class="grid-card" data-open-anime-id="${escHtml(g.anime.id)}" data-open-season-idx="${g.seasonIdx}">
              <div class="poster-frame ${g.poster ? "is-loading" : "is-fallback"}">
                ${g.poster ? `<img src="${escHtml(g.poster)}" alt="${escHtml(g.anime.title)}" data-title="${escHtml(g.anime.title)}" loading="lazy">` : ""}
                <div class="card-bot-left"><span class="tag-badge">☁ ${g.episodes.length} EP${g.episodes.length === 1 ? "" : "s"}</span></div>
                <div class="card-bot-right"><button type="button" class="cloud-play-pill" data-cloud-play-id="${escHtml(g.anime.id)}" data-cloud-play-sidx="${g.seasonIdx}" data-cloud-play-ep="${nextCloudEp}">▶ Play</button></div>
                <div class="card-top-right"><button type="button" class="list-pill" data-reassign-fid="${escHtml(g.episodes[0].fileId)}">⇄ Move</button></div>
              </div>
              <h3 class="card-title">${escHtml(g.anime.title)}</h3>
              <p class="card-sub">${escHtml(g.seasonName)} · ${fmtSize(g.totalBytes)}</p>
            </article>`;
          }).join("")}</div>`
        : `<div class="empty-state"><strong>${totalEps ? "No matches for this filter" : "Your Cloud vault is empty"}</strong>${totalEps ? "Try clearing the search filter above." : "Connect Google Drive and tap Sync or Upload to organize episodes automatically."}</div>`
      }
      ${window.UI.renderExploreAndStudioFooter()}
    `;

    // Wire events
    const connBtn = view.querySelector("#cloudConnectBtn");
    if (connBtn) connBtn.onclick = () => window.Bridge.connectDrive();
    const discBtn = view.querySelector("#cloudDisconnectBtn");
    if (discBtn) discBtn.onclick = () => window.Bridge.disconnectDrive();
    const syncBtn = view.querySelector("#cloudSyncBtn");
    if (syncBtn) syncBtn.onclick = () => window.Bridge.syncLibrary(false);
    const upBtn = view.querySelector("#cloudUploadBtn");
    if (upBtn) upBtn.onclick = () => window.Bridge.pickAndUpload();
    const scanFn = () => {
      window.Store.reconcileCloudEpisodes();
      window.Store.persistOverridesAtomic();
      window.Store.persist();
      render();
      window.showToast(`Scanner verified ${window.Store.state.cloudEpisodes.length} episode(s) (Bleach 2026 & locks enforced)`);
    };
    const scanBtn = view.querySelector("#cloudScanBtn");
    if (scanBtn) scanBtn.onclick = scanFn;
    const scanLocal = view.querySelector("#cloudScanLocalBtn");
    if (scanLocal) scanLocal.onclick = scanFn;
    const bk = view.querySelector("#cloudBackupBtn");
    if (bk) bk.onclick = () => window.Bridge.backupUserSync();
    const rs = view.querySelector("#cloudRestoreBtn");
    if (rs) rs.onclick = () => window.Bridge.restoreUserSync();
    const uqR = view.querySelector("#uqRetryBtn");
    if (uqR) uqR.onclick = () => window.Bridge.retryUploads();
    const uqC = view.querySelector("#uqClearBtn");
    if (uqC) uqC.onclick = () => window.Bridge.clearFinishedUploads();

    view.querySelectorAll("[data-cl-genre]").forEach((btn) => {
      btn.onclick = () => { filterGenre = btn.dataset.clGenre; render(); };
    });
    const fi = view.querySelector("#cloudFilterInput");
    if (fi) {
      fi.oninput = (e) => {
        filterText = e.target.value;
        const pos = fi.selectionStart;
        render();
        const ni = document.getElementById("cloudFilterInput");
        if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} }
      };
    }
    view.querySelectorAll("[data-reassign-fid]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openReassign(btn.dataset.reassignFid);
      };
    });
    view.querySelectorAll("[data-cloud-play-id]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const aId = btn.dataset.cloudPlayId;
        const sIdx = Number(btn.dataset.cloudPlaySidx) || 0;
        const epNum = Number(btn.dataset.cloudPlayEp) || 1;
        if (window.Detail) {
          window.Detail.open(aId, { seasonIdx: sIdx, autoPlayEp: epNum });
        }
      };
    });

    window.Api.hydratePosters(view);
  }

  function openReassign(fileId) {
    reassignFileId = fileId;
    const ep = (window.Store.state.cloudEpisodes || []).find((e) => e.fileId === fileId);
    const modal = document.getElementById("reassignModal");
    const body = document.getElementById("reassignBody");
    if (!modal || !body || !ep) return;
    modal.classList.remove("hidden");

    const drawList = (q = "") => {
      const nq = q.toLowerCase().trim();
      const matches = window.Store.state.catalog
        .filter((a) => !nq || a.title.toLowerCase().includes(nq) || (a.alias || "").toLowerCase().includes(nq))
        .slice(0, 30);
      body.querySelector("#reList").innerHTML = matches.map((a) => {
        const seasons = a.seasons || [{ idx: 0, name: "Season 1", year: a.year }];
        return `
          <div class="settings-group" style="margin-bottom:8px;">
            <strong style="font-size:13.5px;">${escHtml(a.title)}</strong>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${seasons.map((s, sIdx) => `
                <button type="button" class="pill" data-re-anime="${escHtml(a.id)}" data-re-sidx="${sIdx}">
                  ${escHtml(s.name)}${s.year > 1960 ? ` (${s.year})` : ""}
                </button>`).join("")}
            </div>
          </div>`;
      }).join("");
      body.querySelectorAll("[data-re-anime]").forEach((btn) => {
        btn.onclick = () => {
          const target = window.Store.findAnime(btn.dataset.reAnime);
          const sIdx = Number(btn.dataset.reSidx) || 0;
          if (!target) return;
          window.Store.setCloudOverride(reassignFileId, target, sIdx);
          closeReassign();
          window.showToast(`Permanently moved to ${target.title} · ${(target.seasons[sIdx] && target.seasons[sIdx].name) || "S" + (sIdx + 1)}`);
        };
      });
    };

    body.innerHTML = `
      <div class="settings-group">
        <div style="font-size:12px;color:var(--muted);">Moving episode permanently:</div>
        <strong style="font-size:13.5px;">${escHtml(ep.fileName || ep.animeTitle)}</strong>
      </div>
      <div style="margin-bottom:12px;">
        <input type="search" id="reSearchInput" class="text-input" placeholder="Search target anime / season...">
      </div>
      <div id="reList"></div>`;
    drawList("");
    body.querySelector("#reSearchInput").oninput = (e) => drawList(e.target.value);
  }

  function closeReassign() {
    const modal = document.getElementById("reassignModal");
    if (modal) modal.classList.add("hidden");
    reassignFileId = "";
  }

  window.Store.subscribe((topic) => {
    if (["cloud", "drive-status", "drive-quota", "upload-progress", "sync"].includes(topic)) {
      if (window.Store.state.activeTab === "cloud") render();
    }
  });

  window.Cloud = { render, openReassign, closeReassign };
})();
