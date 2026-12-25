// BitAnime Pro v178.0 (Build 260) — Trailer Player (YouTube PV, instant Up Next switching)
(function initTrailers() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;
  const store = BA.state;

  let trailerQueue = [];
  let activeTrailerId = "";
  let loaderTimer = 0;

  function clearLoaderTimer() {
    if (loaderTimer) {
      clearTimeout(loaderTimer);
      loaderTimer = 0;
    }
  }

  function fadeLoader(box) {
    if (!box) return;
    const loader = box.querySelector(".ba-trailer-loader");
    if (loader) loader.classList.add("is-faded");
  }

  function renderTrailerModalContent(anime) {
    const head = document.getElementById("trailerHeaderTitle");
    const mount = document.getElementById("trailerMount");
    if (!mount || !anime) return;

    clearLoaderTimer();
    activeTrailerId = anime.id;
    if (head) head.textContent = anime.title;

    const yt = String(anime.trailerYtId || "").trim();
    const thumbUrl = yt ? "https://i.ytimg.com/vi/" + encodeURIComponent(yt) + "/hqdefault.jpg" : (anime.banner || anime.poster);
    const metaSub = [anime.year > 0 ? String(anime.year) : "", anime.format ? String(anime.format).toUpperCase() : "", anime.hindiDub ? "Hindi Dub | Sub" : "Sub"]
      .filter(Boolean)
      .join(" \u00b7 ");

    const stageFallback = anime.banner || anime.poster || "";
    const stageHtml = yt
      ? [
          '<div class="ba-trailer-stage" id="trailerStageBox" data-yt-id="' + cfg.esc(yt) + '">',
          '  <img class="ba-trailer-fallback-img" src="' + cfg.esc(thumbUrl) + '" data-fallback="' + cfg.esc(stageFallback) + '" alt="' + cfg.esc(anime.title) + '" loading="eager" decoding="async" referrerpolicy="no-referrer">',
          '  <span class="ba-trailer-hd-pill">YouTube PV (HD)</span>',
          '  <div class="ba-trailer-fallback">',
          '    <div class="ba-trailer-fallback-inner">',
          '      <button id="trailerPlayNowBtn" type="button" class="btn-pink">' + cfg.esc("▶ Play Official Trailer") + '</button>',
          '      <span class="ba-trailer-item-sub">Official PV \u00b7 Tap to stream inline</span>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join("\n")
      : [
          '<div class="ba-trailer-stage">',
          '  <div class="ba-trailer-fallback">',
          '    <img class="ba-trailer-fallback-img" src="' + cfg.esc(stageFallback) + '" alt="' + cfg.esc(anime.title) + '" loading="eager" decoding="async" referrerpolicy="no-referrer">',
          '    <div class="ba-trailer-fallback-inner">',
          '      <strong style="color:#FFFFFF;font-size:15px;">' + cfg.esc(anime.title) + "</strong>",
          '      <span class="ba-trailer-item-sub">Preview artwork \u00b7 Select an Official PV below</span>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join("\n");

    const upNextHtml = trailerQueue.map((item) => {
      const isAct = item.id === anime.id;
      const fallbackArt = item.banner || item.poster || "";
      const itemThumb = item.trailerYtId
        ? "https://i.ytimg.com/vi/" + encodeURIComponent(item.trailerYtId) + "/mqdefault.jpg"
        : fallbackArt;
      const sub = [item.year > 0 ? String(item.year) : "", "Official PV"].filter(Boolean).join(" \u00b7 ");
      return [
        '<button type="button" class="ba-trailer-item' + (isAct ? " is-active" : "") + '" data-trailer-id="' + cfg.esc(item.id) + '">',
        '  <img class="ba-trailer-thumb" src="' + cfg.esc(itemThumb) + '" data-fallback="' + cfg.esc(fallbackArt) + '" alt="' + cfg.esc(item.title) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">',
        '  <span class="ba-trailer-item-copy">',
        '    <span class="ba-trailer-item-title">' + cfg.esc(item.title) + "</span>",
        '    <span class="ba-trailer-item-sub">' + cfg.esc(sub) + "</span>",
        '  </span>',
        "</button>"
      ].join("\n");
    }).join("\n");

    mount.setAttribute("data-anime-id", anime.id);
    mount.innerHTML = [
      '<div class="ba-trailer-wrap">',
      stageHtml,
      '  <div class="ba-trailer-meta">',
      '    <h3 class="ba-trailer-meta-title">' + cfg.esc(anime.title) + "</h3>",
      '    <p class="ba-trailer-meta-sub">' + cfg.esc(metaSub) + "</p>",
      "  </div>",
      '  <h4 class="ba-trailer-upnext-head">Up Next \u00b7 Official PVs</h4>',
      '  <div class="ba-trailer-upnext" id="trailerUpNextList">' + upNextHtml + "</div>",
      "</div>"
    ].join("\n");

    mount.querySelectorAll("img[data-fallback]").forEach((im) => {
      im.addEventListener("error", () => {
        const fb = im.getAttribute("data-fallback");
        if (fb && im.getAttribute("src") !== fb) {
          im.removeAttribute("data-fallback");
          im.src = fb;
        }
      });
    });

    const playBtn = document.getElementById("trailerPlayNowBtn");
    if (playBtn && yt) {
      playBtn.addEventListener("click", () => {
        const box = document.getElementById("trailerStageBox");
        if (!box) return;
        const embedUrl = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(yt) + "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
        box.innerHTML = '<div class="ba-trailer-loader" aria-hidden="true"></div><iframe class="ba-trailer-iframe" src="' + cfg.esc(embedUrl) + '" title="' + cfg.esc(anime.title + " Trailer") + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
        const frame = box.querySelector("iframe");
        if (frame) {
          frame.addEventListener("load", () => fadeLoader(box), { once: true });
        }
        clearLoaderTimer();
        loaderTimer = setTimeout(() => fadeLoader(box), 900);
      });
    }

    const listEl = document.getElementById("trailerUpNextList");
    if (listEl) {
      listEl.addEventListener("click", (e) => {
        const btn = e.target && e.target.closest ? e.target.closest(".ba-trailer-item[data-trailer-id]") : null;
        if (!btn) return;
        const nextId = btn.getAttribute("data-trailer-id");
        const nextAnime = BA.catalog.getAnimeById(nextId);
        if (BA.catalog.verifyRenderTarget(nextId, nextAnime)) {
          renderTrailerModalContent(nextAnime);
        }
      });
    }
  }

  function open(animeId) {
    if (!BA.catalog) return false;
    const anime = BA.catalog.getAnimeById(animeId);
    if (!BA.catalog.verifyRenderTarget(animeId, anime)) return false;

    const pool = BA.catalog.getTrailersPool();
    const seen = new Set([anime.id]);
    trailerQueue = [anime];
    for (let i = 0; i < pool.length && trailerQueue.length < 7; i += 1) {
      if (!seen.has(pool[i].id)) {
        seen.add(pool[i].id);
        trailerQueue.push(pool[i]);
      }
    }

    renderTrailerModalContent(anime);
    return BA.router.openOverlay("trailerModal");
  }

  function init() {
    if (store && typeof store.subscribe === "function") {
      store.subscribe((_st, reason) => {
        if (reason === "overlay-close:trailerModal") {
          clearLoaderTimer();
          const tm = document.getElementById("trailerMount");
          if (tm) tm.innerHTML = "";
          activeTrailerId = "";
        }
      });
    }
  }

  BA.trailers = {
    init,
    open,
    render: renderTrailerModalContent,
    getActiveId: () => activeTrailerId,
    getQueue: () => trailerQueue.slice()
  };
})();
