export const KNOB_DEFS = Object.freeze([
  { id: 'drive', label: 'DRIVE', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'warmth', label: 'WARMTH', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'bright', label: 'BRIGHT', min: -100, max: 100, step: 1, unit: '' },
  { id: 'glue', label: 'GLUE', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'wow', label: 'WOW', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'noise', label: 'NOISE', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'width', label: 'WIDTH', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'mix', label: 'MIX', min: 0, max: 100, step: 1, unit: '%' },
  { id: 'output', label: 'OUTPUT', min: -12, max: 6, step: 0.5, unit: 'dB' },
]);

export const PRESET_IDS = Object.freeze(['tube', 'tape', 'vinyl', 'console']);

export const PRESETS = Object.freeze({
  tube: {
    label: 'TUBE',
    name: 'Válvulas',
    knobs: { drive: 45, warmth: 65, bright: -15, glue: 15, wow: 0, noise: 0, width: 100, mix: 100, output: 0 },
    character: { curve: 'tube', warmthMode: 'shelf', hiss: 0.6, crackle: 0, bassMonoHz: 0, crosstalkDb: null },
  },
  tape: {
    label: 'TAPE',
    name: 'Cinta',
    knobs: { drive: 35, warmth: 60, bright: -30, glue: 40, wow: 15, noise: 10, width: 100, mix: 100, output: 0 },
    character: { curve: 'tape', warmthMode: 'bump', hiss: 1, crackle: 0, bassMonoHz: 0, crosstalkDb: null },
  },
  vinyl: {
    label: 'VINYL',
    name: 'Vinilo',
    knobs: { drive: 15, warmth: 50, bright: -25, glue: 20, wow: 5, noise: 25, width: 85, mix: 100, output: 0 },
    character: { curve: 'vinyl', warmthMode: 'shelf', hiss: 0.25, crackle: 1, bassMonoHz: 120, crosstalkDb: null },
  },
  console: {
    label: 'CONSOLE',
    name: 'Consola',
    knobs: { drive: 25, warmth: 30, bright: 0, glue: 60, wow: 0, noise: 0, width: 95, mix: 100, output: 0 },
    character: { curve: 'console', warmthMode: 'shelf', hiss: 0.4, crackle: 0, bassMonoHz: 0, crosstalkDb: -30 },
  },
});

const DEF_BY_ID = new Map(KNOB_DEFS.map((d) => [d.id, d]));

export function getKnobDef(id) {
  const def = DEF_BY_ID.get(id);
  if (!def) throw new Error(`Unknown knob: ${id}`);
  return def;
}

export function clampKnob(id, value) {
  const def = getKnobDef(id);
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const snapped = Math.round((value - def.min) / def.step) * def.step + def.min;
  return Number(Math.min(def.max, Math.max(def.min, snapped)).toFixed(4));
}

export function resolveKnobs(presetId, overrides = {}) {
  const out = { ...PRESETS[presetId].knobs };
  for (const def of KNOB_DEFS) {
    const v = clampKnob(def.id, overrides?.[def.id]);
    if (v !== null) out[def.id] = v;
  }
  return out;
}

export function isModified(presetId, overrides) {
  const base = PRESETS[presetId].knobs;
  return KNOB_DEFS.some((def) => {
    const v = clampKnob(def.id, overrides?.[def.id]);
    return v !== null && v !== base[def.id];
  });
}
