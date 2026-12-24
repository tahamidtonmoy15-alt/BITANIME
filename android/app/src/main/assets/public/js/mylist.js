/* BitAnime Pro v176.1 (Build 257) — My List Tab (PDF pages 42 & 45 parity, P31, P32, P64, P67) */
(function () {
  "use strict";

  let activeFilter = "all";

  function getFiltered() {
    const all = (window.Store.state.myList || []).map((item) => {
      const a = window.Store.findAnime(item.animeId) || item;
      return { item, anime: a };
    });
    if (activeFilter === "all") return all;
    if (activeFilter === "watching" || activeFilter === "completed" || activeFilter === "plan") {
      return all.filter((x) => x.item.status === activeFilter);
    }
    if (activeFilter === "hindi") {
      return all.filter((x) => x.anime.hindiDub || x.item.hindiDub);
    }
    return all.filter((x) => (x.anime.genres || []).some((g) => g.toLowerCase() === activeFilter));
  }

  function render() {
    const view = document.getElementById("view-mylist");
    if (!view) return;
    const all = window.Store.state.myList || [];
    const watching = all.filter((x) => x.status === "watching").length;
    const completed = all.filter((x) => x.status === "completed").length;
    const plan = all.filter((x) => x.status === "plan").length;
    const hindi = all.filter((x) => {
      const a = window.Store.findAnime(x.animeId);
      return (a && a.hindiDub) || x.hindiDub;
    }).length;

    const pills = [
      { key: "all", label: "All", count: all.length },
      { key: "watching", label: "Watching", count: watching },
      { key: "completed", label: "Done", count: completed },
      { key: "plan", label: "Plan", count: plan },
      { key: "hindi", label: "Hindi", count: hindi },
    ];

    const shown = getFiltered();

    view.innerHTML = `
      <div class="section-hdr" style="padding-top:4px;">
        <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">My List</h2></div>
        <span class="section-meta">${all.length} saved</span>
      </div>
      <div class="pill-fit-row">
        ${pills.map((p) => `<button type="button" class="pill ${activeFilter === p.key ? "active" : ""}" data-ml-filter="${p.key}">${p.label}${p.count > 0 ? ` <span class="pill-count">${p.count}</span>` : ""}</button>`).join("")}
      </div>
      ${shown.length
        ? `<div class="poster-grid">${shown.map(({ item, anime }) => {
            const watched = window.Store.getWatched(anime.id || item.animeId, 0).length;
            const total = Number(anime.episodes || item.episodes) || 12;
            const st = item.status || "watching";
            const dayShort = (anime.defaultDay || "").slice(0, 3);
            return window.UI.renderPosterCard(
              { ...anime, id: anime.id || item.animeId, title: anime.title || item.title },
              {
                variant: "mylist",
                seasonLabel: (anime.seasons && anime.seasons[0] && anime.seasons[0].name) || "Season 1",
                ratioText: `${watched}/${total}`,
                statusLabel: st[0].toUpperCase() + st.slice(1),
                dayLabel: dayShort,
              }
            );
          }).join("")}</div>`
        : `<div class="empty-state"><strong>Your list is empty</strong>Tap "+ List" on any anime poster or save titles from the Detail page.</div>`
      }
      ${window.UI.renderExploreAndStudioFooter()}
    `;

    view.querySelectorAll("[data-ml-filter]").forEach((btn) => {
      btn.onclick = () => {
        activeFilter = btn.dataset.mlFilter;
        render();
      };
    });

    window.Api.hydratePosters(view);
  }

  window.Store.subscribe((topic) => {
    if (topic === "mylist" && window.Store.state.activeTab === "mylist") render();
  });

  window.MyList = { render };
})();
