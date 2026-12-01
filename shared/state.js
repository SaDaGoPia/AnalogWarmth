import { KNOB_DEFS, PRESET_IDS, clampKnob } from './presets.js';

export const STORAGE_KEY = 'aw:state';

function emptyOverrides() {
  return Object.fromEntries(PRESET_IDS.map((id) => [id, {}]));
}

export function normalizeState(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const overrides = emptyOverrides();
  for (const id of PRESET_IDS) {
    const src = r.overrides?.[id];
    for (const def of KNOB_DEFS) {
      const v = clampKnob(def.id, src?.[def.id]);
      if (v !== null) overrides[id][def.id] = v;
    }
  }
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    bypass: r.bypass === true,
    preset: PRESET_IDS.includes(r.preset) ? r.preset : 'tube',
    overrides,
  };
}

// Key-order independent: storage round-trips do not keep the order of object keys.
export function statesEqual(a, b) {
  const x = normalizeState(a);
  const y = normalizeState(b);
  if (x.enabled !== y.enabled || x.bypass !== y.bypass || x.preset !== y.preset) return false;
  return PRESET_IDS.every((id) => KNOB_DEFS.every((def) => x.overrides[id][def.id] === y.overrides[id][def.id]));
}

export const DEFAULT_STATE = Object.freeze(normalizeState(undefined));

function withPresetOverrides(state, next) {
  return { ...state, overrides: { ...state.overrides, [state.preset]: next } };
}

export function withKnob(state, id, value) {
  const v = clampKnob(id, value);
  if (v === null) return state;
  return withPresetOverrides(state, { ...state.overrides[state.preset], [id]: v });
}

export function withKnobReset(state, id) {
  const next = { ...state.overrides[state.preset] };
  delete next[id];
  return withPresetOverrides(state, next);
}

export function withPresetReset(state) {
  return withPresetOverrides(state, {});
}
