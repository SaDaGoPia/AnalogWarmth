import { api, loadState, onStateChange, saveState } from '../shared/api.js';
import { KNOB_DEFS, PRESET_IDS, PRESETS, isModified, resolveKnobs } from '../shared/presets.js';
import { statesEqual, withKnob, withKnobReset, withPresetReset } from '../shared/state.js';
import { createDeco } from './components/deco.js';
import { createKnob } from './components/knob.js';
import { createSelector } from './components/selector.js';
import { createVuMeter } from './components/vumeter.js';
import { aggregateLevels, aggregateStatus, statusLine } from './status.js';

const $ = (sel) => document.querySelector(sel);
const HOLD_MS = 300;
// Storage echoes of our own earlier writes arrive after later local changes; ignore them for a bit.
const ECHO_MS = 500;

let state = await loadState();
let saveQueued = false;
let lastSaveAt = -Infinity;

function commit(next) {
  state = next;
  render();
  if (saveQueued) return;
  saveQueued = true;
  requestAnimationFrame(() => {
    saveQueued = false;
    lastSaveAt = performance.now();
    saveState(state);
  });
}

const knobs = new Map();
for (const def of KNOB_DEFS) {
  const knob = createKnob(def, {
    onInput: (v) => commit(withKnob(state, def.id, v)),
    onReset: () => commit(withKnobReset(state, def.id)),
  });
  knobs.set(def.id, knob);
  $('#knobs').append(knob.el);
}
const selector = createSelector(
  $('#selector'),
  PRESET_IDS.map((id) => ({ id, label: PRESETS[id].label })),
  (id) => commit({ ...state, preset: id }),
);
const vuL = createVuMeter($('#vu-l'), 'L');
const vuR = createVuMeter($('#vu-r'), 'R');
const deco = createDeco($('#deco'));

$('#power').addEventListener('click', () => commit({ ...state, enabled: !state.enabled }));
$('#reset').addEventListener('click', () => commit(withPresetReset(state)));

const monitor = $('#monitor');
let press = null;
monitor.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  monitor.setPointerCapture(e.pointerId);
  press = { at: performance.now(), base: state.bypass };
  commit({ ...state, bypass: !press.base });
});
const releaseMonitor = () => {
  if (!press) return;
  if (performance.now() - press.at > HOLD_MS) commit({ ...state, bypass: press.base });
  press = null;
};
monitor.addEventListener('pointerup', releaseMonitor);
monitor.addEventListener('pointercancel', releaseMonitor);
monitor.addEventListener('keydown', (e) => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  commit({ ...state, bypass: !state.bypass });
});

function placeLever() {
  const target = monitor.querySelector(state.bypass ? '.m-source' : '.m-tape');
  monitor.style.setProperty('--lever-w', `${target.offsetWidth}px`);
  monitor.style.setProperty('--lever-x', `${target.offsetLeft}px`);
}

let theme = '';
function render() {
  const overrides = state.overrides[state.preset];
  const base = PRESETS[state.preset].knobs;
  const values = resolveKnobs(state.preset, overrides);
  document.body.dataset.preset = state.preset;
  document.body.classList.toggle('is-off', !state.enabled);
  for (const def of KNOB_DEFS) {
    const knob = knobs.get(def.id);
    knob.setValue(values[def.id]);
    knob.setModified(overrides[def.id] !== undefined && overrides[def.id] !== base[def.id]);
  }
  selector.setValue(state.preset);
  const modified = isModified(state.preset, overrides);
  $('#preset-name').textContent = PRESETS[state.preset].name;
  $('#modified').hidden = !modified;
  $('#reset').disabled = !modified;
  $('#power').setAttribute('aria-checked', String(state.enabled));
  monitor.setAttribute('aria-pressed', String(state.bypass));
  placeLever();
  deco.setWow(values.wow);
  const nextTheme = `${state.preset}:${state.enabled}`;
  if (nextTheme !== theme) {
    theme = nextTheme;
    vuL.refresh(!state.enabled);
    vuR.refresh(!state.enabled);
  }
}

onStateChange((next) => {
  if (saveQueued || performance.now() - lastSaveAt < ECHO_MS) return;
  if (statesEqual(next, state)) return;
  state = next;
  render();
});

// Live status and levels from every frame of the active tab.
const frames = new Map();
let inaccessible = false;
const [tab] = await api.tabs.query({ active: true, currentWindow: true });
api.runtime.onConnect.addListener((port) => {
  if (port.name !== 'aw-meter' || port.sender?.tab?.id !== tab?.id) return;
  const key = port.sender.frameId ?? 0;
  port.onMessage.addListener((msg) => frames.set(key, msg));
  port.onDisconnect.addListener(() => frames.delete(key));
});

let last = performance.now();
let shownStatus = '';
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const list = [...frames.values()];
  const [l, r] = aggregateLevels(list);
  vuL.update(l, dt);
  vuR.update(r, dt);
  deco.update(l, r, dt, state.enabled);
  const s = aggregateStatus(list, { inaccessible });
  const line = statusLine(s);
  if (line !== shownStatus) {
    shownStatus = line;
    $('#status-text').textContent = line;
    $('#status').dataset.status = s.status;
  }
  requestAnimationFrame(frame);
}

await document.fonts.ready;
render();
requestAnimationFrame(frame);

try {
  if (!tab?.id) throw new Error('no active tab');
  await api.tabs.sendMessage(tab.id, { type: 'aw:subscribe' });
} catch {
  inaccessible = true;
}
