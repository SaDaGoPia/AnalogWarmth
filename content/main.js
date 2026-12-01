import { api, loadState, onStateChange } from '../shared/api.js';
import { captureCheck } from './capturable.js';

const LEVEL_INTERVAL_MS = 33;

let state = await loadState();
let engine = null;
let enginePromise = null;
const unsupported = new WeakSet();
let unsupportedCount = 0;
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

async function tryAttach(el) {
  if (!state.enabled || el.paused || engine?.has(el)) return;
  const check = captureCheck(el, location.origin);
  if (check === 'cross-origin') {
    if (!unsupported.has(el)) {
      unsupported.add(el);
      unsupportedCount += 1;
    }
    return;
  }
  if (check !== 'ok') return;
  try {
    const eng = await getEngine();
    if (!(await eng.ready())) {
      waitForGesture();
      return;
    }
    if (!el.paused && state.enabled) eng.attach(el);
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

function openPort() {
  if (port) return;
  port = api.runtime.connect({ name: 'aw-meter' });
  let id = null;
  const close = () => {
    clearInterval(id);
    port = null;
  };
  const send = () => {
    try {
      port?.postMessage({
        status: status(),
        host: location.hostname,
        top: window === window.top,
        levels: engine ? engine.levels() : [0, 0],
      });
    } catch {
      close();
    }
  };
  port.onDisconnect.addListener(close);
  id = setInterval(send, LEVEL_INTERVAL_MS);
  send();
}

document.addEventListener('play', (e) => {
  if (!isMedia(e.target)) return;
  engine?.setPlaying(e.target, true);
  tryAttach(e.target);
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
