(() => {
  if (window.__analogWarmthLoaded) return;
  window.__analogWarmthLoaded = true;
  const api = globalThis.browser ?? globalThis.chrome;
  import(api.runtime.getURL('content/main.js')).catch((err) => {
    console.warn('[Analog Warmth] no se pudo cargar', err);
  });
})();
