/* BitAnime Pro v176.0 (Build 256) — Search Modal (Top-Corner X = BACK, Direct Detail Open) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  let debounceTimer = null;
  let liveCtrl = null;

  function renderBody(query = "", liveResults = null) {
    const body = document.getElementById("searchBody");
    if (!body) return;
    const q = String(query || "").trim();

    if (!q) {
      const recents = window.Store.state.recentSearches || [];
      const popular = window.Store.state.catalog.slice().sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 12);
      body.innerHTML = `
        ${recents.length ? `
          <div class="section-hdr" style="padding:0 0 8px;">
            <span class="section-title" style="font-size:14px;">Recent Searches</span>
            <button type="button" class="section-link" id="clearAllRecentsBtn">Clear all</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px;">
            ${recents.map((r) => `
              <span class="pill" style="padding-right:6px;">
                <span data-use-recent="${escHtml(r)}">${escHtml(r)}</span>
                <button type="button" data-del-recent="${escHtml(r)}" style="margin-left:4px;color:var(--muted);font-weight:900;">×</button>
              </span>`).join("")}
          </div>` : ""}
        <div class="section-hdr" style="padding:0 0 10px;">
          <span class="section-title" style="font-size:14px;">Popular Now</span>
        </div>
        <div class="poster-grid cols-3" style="padding:0;">
          ${popular.map((a) => window.UI.renderPosterCard(a, { grid: true, showListPill: false })).join("")}
        </div>`;

      const clr = body.querySelector("#clearAllRecentsBtn");
      if (clr) clr.onclick = () => { window.Store.clearRecentSearches(); renderBody(""); };
      body.querySelectorAll("[data-use-recent]").forEach((el) => {
        el.onclick = () => {
          const inp = document.getElementById("searchInput");
          if (inp) { inp.value = el.dataset.useRecent; runSearch(inp.value); }
        };
      });
      body.querySelectorAll("[data-del-recent]").forEach((el) => {
        el.onclick = (e) => { e.stopPropagation(); window.Store.removeRecentSearch(el.dataset.delRecent); renderBody(""); };
      });
      window.Api.hydratePosters(body);
      return;
    }

    const nq = q.toLowerCase();
    const localHits = window.Store.state.catalog.filter((a) =>
      a.title.toLowerCase().includes(nq) || (a.alias || "").toLowerCase().includes(nq) || (a.genres || []).some((g) => g.toLowerCase().includes(nq))
    );
    const seen = new Set(localHits.map((a) => a.id));
    const merged = localHits.slice();
    (liveResults || []).forEach((a) => {
      if (a && !seen.has(a.id)) { seen.add(a.id); merged.push(a); }
    });

    body.innerHTML = merged.length
      ? `<div class="poster-grid cols-3" style="padding:0;">${merged.slice(0, 30).map((a) => window.UI.renderPosterCard(a, { grid: true, showListPill: false })).join("")}</div>`
      : `<div class="empty-state" style="margin:0;"><strong>No results for "${escHtml(q)}"</strong>Searching AniList live...</div>`;

    // Clicking any result opens Detail Page directly & saves recent search
    body.querySelectorAll("[data-open-anime-id]").forEach((el) => {
      el.addEventListener("click", () => {
        window.Store.addRecentSearch(q);
        close();
      }, { capture: true });
    });
    window.Api.hydratePosters(body);
  }

  function runSearch(val) {
    const clearBtn = document.getElementById("searchClearBtn");
    if (clearBtn) clearBtn.classList.toggle("hidden", !val.trim());
    renderBody(val);

    clearTimeout(debounceTimer);
    if (liveCtrl) liveCtrl.abort();
    const q = String(val || "").trim();
    if (q.length < 2) return;

    debounceTimer = setTimeout(async () => {
      liveCtrl = new AbortController();
      try {
        const res = await window.Api.fetchSearch(q, liveCtrl.signal);
        renderBody(q, res);
      } catch (_) {}
    }, 280);
  }

  function open() {
    const modal = document.getElementById("searchModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    const inp = document.getElementById("searchInput");
    if (inp) {
      renderBody(inp.value || "");
      setTimeout(() => inp.focus(), 60);
    }
  }

  // Top-corner X = BACK (returns straight to previous screen — Brief requirement!)
  function close() {
    clearTimeout(debounceTimer);
    if (liveCtrl) liveCtrl.abort();
    const modal = document.getElementById("searchModal");
    if (modal) modal.classList.add("hidden");
  }

  function init() {
    const closeBtn = document.getElementById("searchCloseBtn");
    const clearBtn = document.getElementById("searchClearBtn");
    const inp = document.getElementById("searchInput");
    if (closeBtn) closeBtn.onclick = close;
    if (clearBtn && inp) {
      clearBtn.onclick = () => { inp.value = ""; runSearch(""); inp.focus(); };
    }
    if (inp) {
      inp.oninput = (e) => runSearch(e.target.value);
      inp.onkeydown = (e) => {
        if (e.key === "Enter" && inp.value.trim()) window.Store.addRecentSearch(inp.value.trim());
      };
    }
  }

  window.Search = { init, open, close };
})();
