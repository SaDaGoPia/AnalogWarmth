import { api, loadState, onStateChange } from '../shared/api.js';
import { captureCheck } from './capturable.js';
import { createProbe, needsProbe } from './probe.js';

const LEVEL_INTERVAL_MS = 33;

let state = await loadState();
let engine = null;
let enginePromise = null;
const unsupported = new WeakSet();
// DRM media, or media whose capture went bad: never (re)capture these.
const neverCapture = new WeakSet();
let unsupportedCount = 0;
const probe = createProbe();
let waitingForGesture = false;
let port = null;

const isMedia = (node) => node instanceof HTMLMediaElement;

function getEngine() {
  enginePromise ??= import('./engine.js').then((m) => {
    engine = m.createEngine();
    engine.setState(state);
    return engine;
  });
  return enginePromise;
}

function markUnsupported(el) {
  if (unsupported.has(el)) return;
  unsupported.add(el);
  unsupportedCount += 1;
}

async function checkCapture(el) {
  const check = captureCheck(el, location.origin);
  if (check !== 'ok' || !needsProbe(el, location.origin)) return check;
  return probe(new URL(el.currentSrc || el.src, location.href).href);
}

// A captured element that can no longer be processed plays silence, and that cannot be undone.
function captureWentBad(el, reason) {
  neverCapture.add(el);
  markUnsupported(el);
  console.warn(`[Analog Warmth] el audio de este elemento ya no se puede procesar (${reason}); puede quedar en silencio hasta recargar`, el);
  engine?.detach(el);
}

async function tryAttach(el) {
  if (!state.enabled || el.paused || engine?.has(el) || neverCapture.has(el)) return;
  const src = el.currentSrc || el.src;
  const check = await checkCapture(el);
  // The source changed while probing: decide again for the new one.
  if ((el.currentSrc || el.src) !== src) return tryAttach(el);
  if (check === 'protected') neverCapture.add(el);
  if (check === 'cross-origin' || check === 'protected') {
    markUnsupported(el);
    return;
  }
  if (check !== 'ok') return;
  try {
    const eng = await getEngine();
    if (!(await eng.ready())) {
      waitForGesture();
      return;
    }
    if (!el.paused && state.enabled && !neverCapture.has(el)) eng.attach(el);
  } catch (err) {
    console.warn('[Analog Warmth] no se pudo enganchar el audio', err);
  }
}

function scan() {
  for (const el of document.querySelectorAll('video, audio')) {
    if (!el.paused) tryAttach(el);
  }
}

function waitForGesture() {
  if (waitingForGesture) return;
  waitingForGesture = true;
  const go = () => {
    waitingForGesture = false;
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
    scan();
  };
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
}

function status() {
  if (!state.enabled) return 'off';
  if (engine?.hasChains()) return 'processing';
  if (waitingForGesture) return 'waiting';
  if (unsupportedCount > 0) return 'unsupported';
  return 'none';
}

// Each subscribe (a popup opening) gets a fresh port: a previous one may belong to a popup that
// is gone without its disconnect having arrived yet.
function openPort() {
  if (port) {
    const old = port;
    port = null;
    old.close();
  }
  const p = api.runtime.connect({ name: 'aw-meter' });
  let id = null;
  const close = () => {
    clearInterval(id);
    try {
      p.disconnect();
    } catch {}
    if (port?.raw === p) port = null;
  };
  port = { raw: p, close };
  const send = () => {
    try {
      p.postMessage({
        status: status(),
        host: location.hostname,
        top: window === window.top,
        levels: engine ? engine.levels() : [0, 0],
      });
    } catch {
      close();
    }
  };
  p.onDisconnect.addListener(close);
  id = setInterval(send, LEVEL_INTERVAL_MS);
  send();
}

document.addEventListener('play', (e) => {
  if (!isMedia(e.target)) return;
  engine?.setPlaying(e.target, true);
  tryAttach(e.target);
}, true);

// DRM: mark the element before it plays so it is never captured.
document.addEventListener('encrypted', (e) => {
  if (!isMedia(e.target)) return;
  if (engine?.has(e.target)) captureWentBad(e.target, 'contenido protegido');
  neverCapture.add(e.target);
  markUnsupported(e.target);
}, true);

// The source of a captured element changed: if it is no longer capturable, it is now silent.
document.addEventListener('loadstart', (e) => {
  const el = e.target;
  if (!isMedia(el) || !engine?.has(el)) return;
  checkCapture(el).then((check) => {
    if (engine?.has(el) && (check === 'cross-origin' || check === 'protected')) captureWentBad(el, check);
  });
}, true);

document.addEventListener('volumechange', (e) => {
  if (isMedia(e.target)) engine?.volumeChanged(e.target);
}, true);

for (const type of ['pause', 'ended', 'emptied']) {
  document.addEventListener(type, (e) => {
    if (isMedia(e.target)) engine?.setPlaying(e.target, false);
  }, true);
}

onStateChange((next) => {
  const wasEnabled = state.enabled;
  state = next;
  engine?.setState(next);
  if (next.enabled && !wasEnabled) scan();
});

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'aw:subscribe') return;
  openPort();
  sendResponse({ ok: true });
});

scan();
