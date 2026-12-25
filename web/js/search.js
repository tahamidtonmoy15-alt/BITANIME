(function initSearch() {
var BA = (window.__BA178 = window.__BA178 || {});
var cfg = BA.config;
var mount = null, input = null, inited = false, openedFrom = "HOME";
function exactResults(q) {
  var out = [];
  BA.catalog.getAllAnime().forEach(function (a) {
    if (BA.catalog.isExactTitleMatch(a, { title: q })) out.push(a);
  });
  return out;
}
function cards(list) {
  return '<div class="ba-row" style="flex-wrap:wrap;overflow:visible">' + list.map(function (a) { return BA.ui.posterCard(a); }).join("\n") + "</div>";
}
function render() {
  if (!mount) return;
  var q = input ? String(input.value || "").trim() : "";
  if (!q) {
    mount.innerHTML = '<p class="shell-card-copy">Type a title to search the catalog.</p>';
    return;
  }
  var exact = exactResults(q);
  var exactIds = {};
  exact.forEach(function (a) { exactIds[a.id] = 1; });
  var rest = BA.catalog.searchCatalog(q).filter(function (a) { return !exactIds[a.id]; });
  if (!exact.length && !rest.length) {
    mount.innerHTML = '<p class="shell-card-copy">No match for &quot;' + cfg.esc(q) + '&quot;.</p>';
    return;
  }
  var html = [];
  if (exact.length) {
    html.push(BA.ui.sectionHead("Exact match", { count: exact.length }));
    html.push(cards(exact));
  }
  if (rest.length) {
    html.push(BA.ui.sectionHead("More results", { count: rest.length }));
    html.push(cards(rest));
  }
  mount.innerHTML = html.join("\n");
}
function open() {
  openedFrom = (BA.state && BA.state.data) ? BA.state.data.activeTab : "HOME";
  if (BA.router) BA.router.openOverlay("searchOverlay");
  render();
  return true;
}
function close() {
  if (input) input.value = "";
  if (BA.router) BA.router.closeOverlay("searchOverlay");
  if (BA.state && BA.state.data && BA.state.data.activeTab !== openedFrom && BA.router) BA.router.switchTab(openedFrom);
  return true;
}
function init() {
  if (inited) return true;
  mount = document.getElementById("searchResultsMount");
  input = document.getElementById("searchInput");
  if (!mount || !input || !BA.catalog || !BA.ui) return false;
  inited = true;
  input.addEventListener("input", render);
  mount.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var card = t.closest("[data-anime-id]");
    if (!card) return;
    var id = card.getAttribute("data-anime-id");
    if (BA.router) BA.router.closeOverlay("searchOverlay");
    BA.ui.openDetail(id);
  });
  var backBtn = document.getElementById("searchBackCloseBtn");
  if (backBtn) backBtn.addEventListener("click", close);
  if (BA.state && BA.state.subscribe) {
    BA.state.subscribe(function (_st, reason) {
      if (reason === "overlay-open:searchOverlay") {
        openedFrom = (BA.state && BA.state.data) ? BA.state.data.activeTab : "HOME";
        render();
      } else if (reason === "overlay-close:searchOverlay") {
        if (input) input.value = "";
      }
    });
  }
  render();
  return true;
}
BA.search = { init: init, render: render, open: open, close: close, getOpenedFrom: function () { return openedFrom; } };
})();
