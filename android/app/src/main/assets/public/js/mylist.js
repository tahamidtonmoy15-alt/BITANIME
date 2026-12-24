/* BitAnime Pro v176.0 (Build 256) — My List Tab (P31, P32, P64, P67) */
(function () {
  "use strict";

  let activeFilter = "all"; // all | watching | completed | plan | hindi | <genre>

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
      { key: "completed", label: "Completed", count: completed },
      { key: "plan", label: "Plan", count: plan },
      { key: "hindi", label: "Hindi Dub", count: hindi },
      { key: "action", label: "Action", count: 0 },
      { key: "fantasy", label: "Fantasy", count: 0 },
      { key: "romance", label: "Romance", count: 0 },
    ];

    const shown = getFiltered();

    view.innerHTML = `
      <div class="section-hdr" style="padding-top:4px;">
        <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">My List</h2></div>
        <span class="section-meta">${all.length} saved</span>
      </div>
      <div class="pill-row no-scrollbar">
        ${pills.map((p) => `<button type="button" class="pill ${activeFilter === p.key ? "active" : ""}" data-ml-filter="${p.key}">${p.label}${p.count > 0 ? ` <span class="pill-count">${p.count}</span>` : ""}</button>`).join("")}
      </div>
      ${shown.length
        ? `<div class="poster-grid">${shown.map(({ item, anime }) => {
            const watched = window.Store.getWatched(anime.id || item.animeId, 0).length;
            const total = Number(anime.episodes || item.episodes) || 0;
            const sub = `${item.status[0].toUpperCase() + item.status.slice(1)}${total > 0 ? ` · ${watched}/${total}` : ""}`;
            return window.UI.renderPosterCard(
              { ...anime, id: anime.id || item.animeId, title: anime.title || item.title },
              { grid: true, showRemove: true, removeScope: "mylist", subText: sub }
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
