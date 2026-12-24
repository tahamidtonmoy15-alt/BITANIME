/* BitAnime Pro v176.0 (Build 256) — Fast YouTube-Style Trailer Modal (P19-P24, P45, P48, P49, P78-P85) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  let playlist = [];
  let currentIdx = 0;
  let autoNext = true;
  let loadTimer = null;
  let savedScrollY = 0;

  function lockBody() {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.style.top = `-${savedScrollY}px`;
    document.body.classList.add("modal-open");
  }

  function unlockBody() {
    if (!document.body.classList.contains("modal-open")) return;
    document.body.classList.remove("modal-open");
    document.body.style.top = "";
    window.scrollTo(0, savedScrollY);
  }

  function getIframeUrl(ytId) {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
  }

  function getWatchUrl(ytId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`;
  }

  function renderModal() {
    const modal = document.getElementById("trailerModal");
    if (!modal || !playlist.length) return;
    const clip = playlist[currentIdx] || playlist[0];
    if (!clip) return;

    const upNextHtml = playlist.map((item, i) => `
      <div class="upnext-row ${i === currentIdx ? "active" : ""}" data-upnext-idx="${i}">
        <div class="upnext-thumb">
          <img src="${escHtml(item.thumb || `https://i.ytimg.com/vi/${item.ytId}/hqdefault.jpg`)}" alt="${escHtml(item.title)}" loading="lazy" onerror="this.src='${escHtml(item.fallbackThumb || "")}'">
          <span class="upnext-dur">${escHtml(item.duration || "1:45")}</span>
        </div>
        <div class="upnext-info">
          <div class="upnext-title-row">
            <h4 class="upnext-title">${escHtml(item.title)}</h4>
            ${item.isHd ? `<span class="tag-badge">HD</span>` : ""}
          </div>
          <p class="card-sub">${escHtml(item.subtitle || "Official Preview")}</p>
        </div>
        <span style="color:${i === currentIdx ? "var(--pink)" : "var(--muted)"};font-size:11px;text-align:center;">▶</span>
      </div>`).join("");

    // Single fullscreen control (YouTube player's own — no duplicate Full pill — P82)
    // Uniform outline pills for Auto, Prev, Next, Close (P81)
    // Sticky Up Next header with accurate finite count (never contradictory-infinity-badge — P80, P85)
    // Source pill & "Watch on YouTube" button painted immediately (never 23s late or empty white box — P49, P83)
    modal.innerHTML = `
      <div class="trailer-hdr">
        <h3 class="trailer-hdr-title" id="trModalTitle">${escHtml(clip.title)}</h3>
        <div class="trailer-hdr-ctrls">
          <button type="button" class="tr-ctrl-pill ${autoNext ? "active" : ""}" id="trAutoBtn">Auto: ${autoNext ? "ON" : "OFF"}</button>
          <button type="button" class="tr-ctrl-pill" id="trPrevBtn">‹ Prev</button>
          <button type="button" class="tr-ctrl-pill" id="trNextBtn">Next ›</button>
          <button type="button" class="tr-ctrl-pill" id="trCloseBtn" aria-label="Close">×</button>
        </div>
      </div>
      <div class="trailer-player-box">
        <iframe id="trIframe" src="${escHtml(getIframeUrl(clip.ytId))}" title="${escHtml(clip.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
        <div id="trLoader" class="trailer-loader">
          <span class="mini-spinner"></span>
          <span>Starting preview...</span>
        </div>
      </div>
      <div class="trailer-meta-bar">
        <span class="section-badge">YouTube PV (HD)</span>
        <button type="button" class="tr-ctrl-pill" id="trWatchYtBtn">Watch on YouTube ↗</button>
      </div>
      <div class="trailer-upnext-scroll" id="trUpNextScroll">
        <div class="upnext-header">
          <div style="display:flex;align-items:center;gap:7px;">
            <span style="font-size:13px;font-weight:800;color:#fff;">Up Next</span>
            <span class="section-badge">${playlist.length} clips</span>
          </div>
          <span style="font-size:10.5px;color:var(--muted);">Tap to switch</span>
        </div>
        <div class="upnext-list">${upNextHtml}</div>
      </div>`;

    wireLoader();

    modal.querySelector("#trCloseBtn").onclick = close;
    modal.querySelector("#trAutoBtn").onclick = () => {
      autoNext = !autoNext;
      const btn = modal.querySelector("#trAutoBtn");
      btn.classList.toggle("active", autoNext);
      btn.textContent = `Auto: ${autoNext ? "ON" : "OFF"}`;
    };
    modal.querySelector("#trPrevBtn").onclick = () => switchTo(currentIdx - 1);
    modal.querySelector("#trNextBtn").onclick = () => switchTo(currentIdx + 1);
    modal.querySelector("#trWatchYtBtn").onclick = () => window.Bridge.openExternal(getWatchUrl(playlist[currentIdx].ytId));

    // Up Next immediate switch like YouTube (P20!)
    modal.querySelectorAll("[data-upnext-idx]").forEach((row) => {
      row.onclick = () => switchTo(Number(row.dataset.upnextIdx));
    });
  }

  function wireLoader() {
    clearTimeout(loadTimer);
    const iframe = document.getElementById("trIframe");
    const loader = document.getElementById("trLoader");
    if (!loader) return;
    loader.classList.remove("hidden");
    const hide = () => {
      clearTimeout(loadTimer);
      loader.classList.add("hidden");
    };
    if (iframe) iframe.addEventListener("load", hide, { once: true });
    // Hard 1.8s loader dismiss so user never sees a 22s black screen (P19, P22, P45)
    loadTimer = setTimeout(hide, 1800);
  }

  function switchTo(newIdx) {
    if (!playlist.length) return;
    currentIdx = ((newIdx % playlist.length) + playlist.length) % playlist.length;
    const clip = playlist[currentIdx];
    const modal = document.getElementById("trailerModal");
    if (!modal || modal.classList.contains("hidden")) return;

    const titleEl = modal.querySelector("#trModalTitle");
    if (titleEl) titleEl.textContent = clip.title;

    const iframe = modal.querySelector("#trIframe");
    if (iframe) iframe.src = getIframeUrl(clip.ytId);
    wireLoader();

    modal.querySelectorAll("[data-upnext-idx]").forEach((row) => {
      const active = Number(row.dataset.upnextIdx) === currentIdx;
      row.classList.toggle("active", active);
      if (active) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function open(clip, customList) {
    if (!clip || !clip.ytId) {
      window.showToast("Trailer preview unavailable for this title.");
      return;
    }
    const baseList = Array.isArray(customList) && customList.length
      ? customList.slice()
      : (window.Store.state.trailers || []).slice();
    const existingIdx = baseList.findIndex((x) => x.ytId === clip.ytId);
    if (existingIdx >= 0) {
      playlist = baseList;
      currentIdx = existingIdx;
    } else {
      playlist = [clip, ...baseList];
      currentIdx = 0;
    }
    const modal = document.getElementById("trailerModal");
    if (!modal) return;
    lockBody();
    modal.classList.remove("hidden");
    renderModal();
  }

  function close() {
    clearTimeout(loadTimer);
    const modal = document.getElementById("trailerModal");
    if (modal) {
      const iframe = modal.querySelector("#trIframe");
      if (iframe) iframe.src = "about:blank";
      modal.classList.add("hidden");
      modal.innerHTML = "";
    }
    unlockBody();
  }

  window.Trailers = { open, close, switchTo };
})();
