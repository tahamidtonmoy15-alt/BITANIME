/* BitAnime Pro v176.0 (Build 256) — Offline Downloads Tab */
(function () {
  "use strict";

  const { escHtml } = window.Store;

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(2) + " GB";
    if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  }

  function render() {
    const view = document.getElementById("view-downloads");
    if (!view) return;
    const active = Object.values(window.Store.state.downloadProgress || {});
    const done = window.Store.state.downloads || [];
    const totalBytes = done.reduce((s, d) => s + (Number(d.size) || 0), 0);

    const activeHtml = active.length ? `
      <div class="section-hdr"><div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Active Downloads</h2></div></div>
      ${active.map((p) => `
        <div class="queue-panel">
          <div class="settings-row">
            <strong style="font-size:13px;">${escHtml(p.animeTitle)} · EP ${p.epNum}</strong>
            <span class="section-badge">${Math.round(p.percent || 0)}%</span>
          </div>
          <div class="storage-bar-track" style="margin-top:8px;height:6px;">
            <div class="storage-seg-bitanime" style="width:${Math.min(100, Math.max(2, p.percent || 0))}%;"></div>
          </div>
          <div class="card-sub" style="margin-top:6px;">${escHtml(p.message || "Downloading...")}</div>
        </div>`).join("")}` : "";

    const doneHtml = done.length ? `
      <div class="weekly-list">
        ${done.map((d, i) => `
          <div class="ep-row">
            <div class="ep-left" style="cursor:pointer;" data-dl-play="${i}">
              <div class="ep-meta">
                <div class="ep-title">${escHtml(d.animeTitle)} · EP ${d.epNum}</div>
                <div class="ep-sub">${escHtml(d.seasonName || `Season ${d.seasonNum || 1}`)} · ${fmtBytes(d.size)}</div>
              </div>
            </div>
            <div class="ep-actions">
              <button type="button" class="ep-icon-btn play" data-dl-play="${i}">▶ Play</button>
              <button type="button" class="ep-icon-btn" data-dl-del="${i}">×</button>
            </div>
          </div>`).join("")}
      </div>` : `<div class="empty-state"><strong>No offline episodes yet</strong>Open any episode from your Cloud library and tap ↓ to save it for offline playback.</div>`;

    view.innerHTML = `
      <div class="section-hdr" style="padding-top:4px;">
        <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Downloads</h2></div>
        <span class="section-meta">${done.length} saved · ${fmtBytes(totalBytes)}</span>
      </div>
      ${activeHtml}
      ${doneHtml}
      ${window.UI.renderExploreAndStudioFooter()}
    `;

    view.querySelectorAll("[data-dl-play]").forEach((el) => {
      el.onclick = () => {
        const d = done[Number(el.dataset.dlPlay)];
        if (d) {
          window.Bridge.playLocalPath(d.localPath, `${d.animeTitle} · EP ${d.epNum}`, {
            animeId: d.animeId,
            seasonIdx: Number(d.seasonIdx) || 0,
            epNum: Number(d.epNum) || 1,
          });
        }
      };
    });
    view.querySelectorAll("[data-dl-del]").forEach((el) => {
      el.onclick = () => {
        const d = done[Number(el.dataset.dlDel)];
        if (d) window.Bridge.deleteLocalVaultFile(d.localPath, d.fileId);
      };
    });
  }

  window.Store.subscribe((topic) => {
    if (topic === "downloads" && window.Store.state.activeTab === "downloads") render();
  });

  window.Downloads = { render };
})();
