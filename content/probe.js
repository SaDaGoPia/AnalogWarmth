// A same-origin URL can redirect to a CDN without CORS; capturing it would make the element
// play silence. captureCheck cannot see redirects, so probe those URLs once before capturing.
export function needsProbe(el, pageOrigin) {
  if (el.crossOrigin != null) return false;
  const src = el.currentSrc || el.src || '';
  if (!src) return false;
  try {
    const url = new URL(src, pageOrigin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === pageOrigin;
  } catch {
    return false;
  }
}

export function createProbe(fetchFn = (...args) => fetch(...args)) {
  const cache = new Map();
  return (url) => {
    if (!cache.has(url)) {
      cache.set(
        url,
        fetchFn(url, { method: 'HEAD', redirect: 'manual', credentials: 'include' }).then(
          (res) => (res.type === 'opaqueredirect' ? 'cross-origin' : 'ok'),
          () => 'cross-origin',
        ),
      );
    }
    return cache.get(url);
  };
}
