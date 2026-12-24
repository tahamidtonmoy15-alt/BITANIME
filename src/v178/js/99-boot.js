// BitAnime Pro v178.0 (Build 260) — Application Entry Point
(function bootBitAnimeV178() {
  const BA = (window.__BA178 = window.__BA178 || {});

  function start() {
    BA.state.init();
    BA.bridge.installGlobalCallbacks();
    BA.router.bindNavigation();

    // Reflect live runtime status in M1 shell indicators (real runtime values, zero fake placeholders)
    const schemaEl = document.getElementById("m1SchemaStatus");
    if (schemaEl) schemaEl.textContent = BA.config.STATE_SCHEMA_VERSION;

    const bridgeEl = document.getElementById("m1BridgeStatus");
    if (bridgeEl) bridgeEl.textContent = BA.bridge.isNative() ? "Native Connected" : "Web Preview";

    window.__BITANIME_V178_READY = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
