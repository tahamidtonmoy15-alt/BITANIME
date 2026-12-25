(function initMyList() {
var BA = (window.__BA178 = window.__BA178 || {});
var cfg = BA.config;
var mount = null, inited = false;
function statusLabel(s) {
  if (s === "COMPLETED") return "Completed";
  if (s === "PLAN") return "Plan to Watch";
  return "Watching";
}
function listItems() {
  var out = [];
  BA.catalog.getAllAnime().forEach(function (a) {
    var rec = BA.catalog.getLibraryRecord(a.id);
    if (rec && rec.listStatus) out.push(a);
  });
  return out;
}
function updateBadge() {
  var b = document.getElementById("badgeMyList");
  if (!b) return;
  var n = listItems().length;
  b.textContent = String(n);
  b.hidden = n === 0;
}
function labelFor(id) {
  var rec = BA.catalog.getLibraryRecord(id);
  return rec && rec.listStatus ? "Watching" : "+ List";
}
function toggleList(id) {
  var rec = BA.catalog.getLibraryRecord(String(id || ""));
  var next = rec && rec.listStatus ? "" : "WATCHING";
  BA.catalog.setLibraryRecord(String(id || ""), { listStatus: next });
  render();
  updateBadge();
  if (cfg) cfg.showToast(next ? "Added to My List" : "Removed from My List");
  return next;
}
function removeFromList(id) {
  BA.catalog.setLibraryRecord(String(id || ""), { listStatus: "" });
  render();
  updateBadge();
  if (cfg) cfg.showToast("Removed from My List");
  return true;
}
function render() {
  if (!mount) return;
  var items = listItems();
  if (!items.length) {
    mount.innerHTML = '<section class="ba-home-sec" aria-label="My List">' + BA.ui.sectionHead("My List", { count: 0 }) + '<p class="shell-card-copy">Nothing in your list yet. Tap + List on any title to add it.</p></section>';
    updateBadge();
    return;
  }
  var html = '<section class="ba-home-sec" aria-label="My List">' + BA.ui.sectionHead("My List", { count: items.length }) + '<div class="ba-row" style="flex-wrap:wrap;overflow:visible">';
  html += items.map(function (a, i) {
    var rec = BA.catalog.getLibraryRecord(a.id);
    return BA.ui.posterCard(a, { sub: statusLabel(rec.listStatus), loading: i < 10 ? "eager" : "lazy" });
  }).join("\n");
  html += "</div></section>";
  mount.innerHTML = html;
  mount.querySelectorAll(".ba-card").forEach(function (card) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "search-clear-btn";
    b.textContent = "×";
    b.setAttribute("aria-label", "Remove from My List");
    b.setAttribute("data-remove-id", card.getAttribute("data-anime-id"));
    b.style.cssText = "position:absolute;top:6px;right:6px;z-index:3";
    card.style.position = "relative";
    card.appendChild(b);
  });
  updateBadge();
}
function init() {
  if (inited) return true;
  mount = document.getElementById("mylistMount");
  if (!mount || !BA.catalog || !BA.ui) return false;
  inited = true;
  mount.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    var rm = t.closest("[data-remove-id]");
    if (rm) { removeFromList(rm.getAttribute("data-remove-id")); return; }
    var card = t.closest("[data-anime-id]");
    if (card) BA.ui.openDetail(card.getAttribute("data-anime-id"));
  });
  if (BA.state && BA.state.subscribe) {
    BA.state.subscribe(function (_st, reason) {
      if (reason === "tab:MYLIST" || (reason && reason.indexOf("library:") === 0)) render();
    });
  }
  render();
  return true;
}
BA.mylist = {
  init: init,
  render: render,
  getList: listItems,
  toggleList: toggleList,
  removeFromList: removeFromList,
  labelFor: labelFor,
  updateBadge: updateBadge
};
})();
