// Capturing a cross-origin media element without CORS makes Web Audio output silence,
// and the capture cannot be undone, so decide before touching the element.
// Encrypted (EME/DRM) media plays from blob: URLs but a MediaElementSource of it outputs silence.
export function captureCheck(el, pageOrigin) {
  if (el.mediaKeys) return 'protected';
  const src = el.currentSrc || el.src || '';
  if (!src) return 'no-source';
  if (src.startsWith('blob:') || src.startsWith('data:')) return 'ok';
  if (el.crossOrigin != null) return 'ok';
  try {
    return new URL(src, pageOrigin).origin === pageOrigin ? 'ok' : 'cross-origin';
  } catch {
    return 'cross-origin';
  }
}
