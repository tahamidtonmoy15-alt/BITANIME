(function initDownloads() {
var BA = (window.__BA178 = window.__BA178 || {});
var cfg = BA.config;
var mount = null, inited = false;
function render() {
  if (!mount) return;
  var drive = null;
  try { drive = BA.bridge ? BA.bridge.getDriveStatus() : null; } catch (_) { drive = null; }
  var html = '<section class="ba-home-sec" aria-label="Downloads">' + BA.ui.sectionHead("Downloads", { count: 0 });
  html += '<p class="shell-card-copy">No downloads yet. Episodes you download will appear here.</p>';
  if (drive && drive.connected) {
    html += '<p class="shell-card-copy">Cloud connected' + (drive.accountEmail ? ": " + cfg.esc(drive.accountEmail) : "") + ".</p>";
  }
  html += "</section>";
  mount.innerHTML = html;
  var b = document.getElementById("badgeDownloads");
  if (b) b.hidden = true;
}
function init() {
  if (inited) return true;
  mount = document.getElementById("downloadsMount");
  if (!mount || !BA.ui) return false;
  inited = true;
  if (BA.state && BA.state.subscribe) {
    BA.state.subscribe(function (_st, reason) {
      if (reason === "tab:DOWNLOADS") render();
    });
  }
  render();
  return true;
}
BA.downloads = { init: init, render: render };
})();
