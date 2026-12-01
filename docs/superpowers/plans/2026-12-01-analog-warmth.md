# Analog Warmth v1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extensión MV3 para Chrome y Firefox que da color analógico (Tube, Tape, Vinyl, Console) al audio de YouTube y de otras páginas, con un popup estilo frontal hi-fi de los 70.

**Architecture:** Un content script de arranque (clásico) carga módulos ES de la extensión con `import()`. `content/main.js` detecta medios mediante eventos `play` en fase de captura y, al reproducirse uno, `content/engine.js` crea un `AudioContext` por pestaña y una cadena DSP (`content/dsp/chain.js`) por elemento, hecha solo con nodos nativos de Web Audio. El estado vive en `storage.local` bajo una única clave. El popup lo edita y recibe estado y niveles de cada frame mediante puertos `runtime.connect`.

**Tech Stack:** JavaScript puro (módulos ES), Web Audio API, WebExtensions MV3, `node --test` (Node 22) para las pruebas unitarias, y Chromium vía Playwright MCP o un navegador local para el harness DSP. Sin dependencias npm ni bundler.

**Spec:** `docs/superpowers/specs/2026-12-01-analog-warmth-design.md`

## Global Constraints

- Manifest V3; un solo código para Chrome (≥121) y Firefox (≥128); `browser_specific_settings.gecko.id = "analog-warmth@local"`.
- Sin dependencias de npm, sin bundler, sin descargas en tiempo de ejecución. Las fuentes van empaquetadas en `popup/fonts/` (licencia OFL).
- Acceso a la API siempre mediante `const api = globalThis.browser ?? globalThis.chrome;` y con promesas.
- Clave de almacenamiento: `'aw:state'`. Forma del estado: `{ enabled: boolean, bypass: boolean, preset: 'tube'|'tape'|'vinyl'|'console', overrides: { tube:{}, tape:{}, vinyl:{}, console:{} } }`.
- La extensión **nunca** deja una página muda. Ante cualquier error, el audio pasa sin procesar (`source → destination`).
- Todos los cambios de ganancia en tiempo real van con rampas (~20 ms) para evitar clics.
- Textos de la interfaz en español; etiquetas serigrafiadas del frontal en inglés (TUBE, DRIVE, SOURCE…).
- Las animaciones respetan `prefers-reduced-motion`.
- Commits con el trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Al terminar cada tarea: marcar sus checkboxes en este plan y actualizar la sección "Estado actual" de `CLAUDE.md` en el mismo commit.

## Desviaciones respecto al spec (decididas al planificar)

1. **Compensación de ganancia en tiempo de ejecución** en lugar de una fórmula calibrada. Se miden el RMS seco y el procesado y la ganancia del camino procesado converge lentamente (τ = 3 s) a la diferencia. Hace que el A/B sea justo con cualquier ajuste, incluida la ganancia de compensación automática interna de `DynamicsCompressorNode`.
2. **El limitador va solo en el camino procesado**, así que apagado o bypass son transparentes al bit (más el retardo de alineación de 5 ms).
3. **El camino seco se retrasa 5 ms** (el retardo base del wow/flutter) para que la mezcla parcial no produzca filtro peine.
4. **Ruido con compuerta:** el siseo y el crackle se silencian cuando el medio está en pausa.
5. **Nuevo estado `waiting`** ("Haz clic en la página para activar") cuando el `AudioContext` no puede arrancar sin un gesto del usuario. No se captura el elemento hasta que el contexto esté en marcha, para no silenciarlo.
6. **Estructura:** `presets.js` pasa a `shared/` (lo usan el content y el popup); los módulos DSP van planos en `content/dsp/`.

Añadidas en la revisión final (sustituyen al punto 3 donde chocan):

7. **Camino seco alineado con la latencia medida** del procesado, no solo con los 5 ms del wow: WaveShaper 4x (192 muestras) + look-ahead de 6 ms de cada compresor (glue y limitador) + retardo base del wow, todo en muestras enteras (1008 a 48 kHz, 941 a 44,1 kHz; medido en Chromium). Sin interpolación, SOURCE/bypass no pierde agudos.
8. **Mezcla de ganancia igual** (`dry = 1 − mix`, `wet = mix`) en lugar de potencia constante: con los caminos alineados están muy correlados y la potencia constante sumaría +3 dB al 50 %.
9. **Trim fijo tras el limitador** (−0,563 dB) que cancela su ganancia de compensación automática, invisible para la auto-ganancia.
10. **Compensación con semilla:** cada captura o cambio de preset arranca con la compensación medida del preset (tabla en `content/dsp/compensation.js`) y converge con τ = 0,5 s durante 2 s; después, τ = 3 s.
11. **Nunca capturar lo que quedaría mudo:** medios con DRM (`mediaKeys`/`encrypted`) y URLs del mismo origen que redirigen (sondeo `HEAD` con `redirect: 'manual'`) cuentan como "No compatible". Si un elemento ya capturado cambia a una fuente no capturable, se avisa y se marca como no compatible (no se puede deshacer).

## Mapa de archivos

```
analog-warmth/
  manifest.json                 # T9
  background.js                 # T9  atajo A/B
  package.json, .gitignore      # T1
  shared/presets.js             # T1  KNOB_DEFS, PRESETS, clampKnob, resolveKnobs, isModified
  shared/state.js               # T2  estado normalizado e inmutable
  shared/api.js                 # T2  api, loadState, saveState, onStateChange
  content/content.js            # T9  bootstrap clásico → import(main.js)
  content/main.js               # T9  detección de medios, estado, puertos
  content/capturable.js         # T8  captureCheck (CORS, DRM)
  content/probe.js              # revisión final: sondeo HEAD de redirecciones
  content/engine.js             # T8  AudioContext, cadenas, auto-gain
  content/dsp/curves.js         # T3
  content/dsp/params.js         # T4
  content/dsp/autogain.js       # T5
  content/dsp/compensation.js   # revisión final: semillas de compensación por preset
  content/dsp/noise-gen.js      # T5
  content/dsp/ramp.js           # T7
  content/dsp/{saturation,tone,compressor,wowflutter,stereo,noise,output}.js  # T7
  content/dsp/chain.js          # T7
  popup/popup.html|css|js       # T11
  popup/status.js               # T10
  popup/components/knob-math.js, vu-math.js   # T10
  popup/components/knob.js, selector.js, vumeter.js, deco.js  # T11
  popup/fonts/*                 # T11
  icons/icon-{16,32,48,128}.png # T9 (generados)
  tools/serve.mjs               # T6
  tools/make-icons.mjs          # T9
  test/unit/*.test.js           # varias
  test/harness/index.html, harness.js, analysis.js  # T6
  README.md                     # T12
```

---

### Task 1: Andamiaje y presets

**Files:**
- Create: `package.json`, `.gitignore`, `shared/presets.js`
- Test: `test/unit/presets.test.js`

**Interfaces:**
- Produces: `KNOB_DEFS: {id,label,min,max,step,unit}[]`, `PRESET_IDS: string[]`, `PRESETS: {[id]: {label, name, knobs, character}}`, `getKnobDef(id)`, `clampKnob(id, value) → number|null`, `resolveKnobs(presetId, overrides?) → knobs`, `isModified(presetId, overrides?) → boolean`.
- `character = { curve: 'tube'|'tape'|'vinyl'|'console', warmthMode: 'shelf'|'bump', hiss: number, crackle: number, bassMonoHz: number, crosstalkDb: number|null }`.

- [x] **Step 1: Crear `package.json` y `.gitignore`**

`package.json`:
```json
{
  "name": "analog-warmth",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test \"test/unit/**/*.test.js\"",
    "serve": "node tools/serve.mjs",
    "icons": "node tools/make-icons.mjs"
  }
}
```

`.gitignore`:
```
node_modules/
web-ext-artifacts/
*.zip
*.xpi
```

- [x] **Step 2: Escribir el test que falla**

`test/unit/presets.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KNOB_DEFS, PRESET_IDS, PRESETS, clampKnob, resolveKnobs, isModified } from '../../shared/presets.js';

test('every preset defines every knob within range', () => {
  for (const id of PRESET_IDS) {
    for (const def of KNOB_DEFS) {
      const v = PRESETS[id].knobs[def.id];
      assert.equal(typeof v, 'number', `${id}.${def.id}`);
      assert.ok(v >= def.min && v <= def.max, `${id}.${def.id}=${v}`);
    }
  }
});

test('preset base values match the spec table', () => {
  assert.deepEqual(PRESETS.tube.knobs, { drive: 45, warmth: 65, bright: -15, glue: 15, wow: 0, noise: 0, width: 100, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.tape.knobs, { drive: 35, warmth: 60, bright: -30, glue: 40, wow: 15, noise: 10, width: 100, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.vinyl.knobs, { drive: 15, warmth: 50, bright: -25, glue: 20, wow: 5, noise: 25, width: 85, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.console.knobs, { drive: 25, warmth: 30, bright: 0, glue: 60, wow: 0, noise: 0, width: 95, mix: 100, output: 0 });
});

test('every preset has a valid character', () => {
  for (const id of PRESET_IDS) {
    const c = PRESETS[id].character;
    assert.ok(['tube', 'tape', 'vinyl', 'console'].includes(c.curve));
    assert.ok(['shelf', 'bump'].includes(c.warmthMode));
    assert.equal(typeof c.hiss, 'number');
    assert.equal(typeof c.crackle, 'number');
    assert.equal(typeof c.bassMonoHz, 'number');
  }
  assert.equal(PRESETS.tape.character.warmthMode, 'bump');
  assert.equal(PRESETS.vinyl.character.bassMonoHz, 120);
  assert.equal(PRESETS.console.character.crosstalkDb, -30);
});

test('clampKnob clamps, snaps to step and rejects junk', () => {
  assert.equal(clampKnob('drive', 150), 100);
  assert.equal(clampKnob('bright', -140), -100);
  assert.equal(clampKnob('output', 2.26), 2.5);
  assert.equal(clampKnob('drive', 'x'), null);
  assert.equal(clampKnob('drive', undefined), null);
  assert.equal(clampKnob('drive', null), null);
  assert.equal(clampKnob('drive', NaN), null);
  assert.throws(() => clampKnob('nope', 1), /Unknown knob/);
});

test('resolveKnobs merges valid overrides over the base', () => {
  const k = resolveKnobs('tube', { drive: 80, bogus: 3 });
  assert.equal(k.drive, 80);
  assert.equal(k.warmth, 65);
  assert.equal('bogus' in k, false);
  assert.equal(resolveKnobs('tube', { drive: 'loud' }).drive, 45);
  assert.equal(resolveKnobs('tube').drive, 45);
});

test('isModified is true only when an override differs from the base', () => {
  assert.equal(isModified('tube', {}), false);
  assert.equal(isModified('tube', undefined), false);
  assert.equal(isModified('tube', { drive: 45 }), false);
  assert.equal(isModified('tube', { drive: 46 }), true);
});
```

- [x] **Step 3: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/presets.test.js`
Expected: FAIL con `Cannot find module ... shared/presets.js`

- [x] **Step 4: Implementar `shared/presets.js`**

```js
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
```

- [x] **Step 5: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS (6 tests)

- [x] **Step 6: Commit**

```bash
git add package.json .gitignore shared/presets.js test/unit/presets.test.js
git commit -m "feat: add knob definitions and analog presets"
```

---

### Task 2: Estado y acceso al almacenamiento

**Files:**
- Create: `shared/state.js`, `shared/api.js`
- Test: `test/unit/state.test.js`

**Interfaces:**
- Consumes: `PRESET_IDS`, `KNOB_DEFS`, `clampKnob` (Task 1).
- Produces: `STORAGE_KEY = 'aw:state'`, `DEFAULT_STATE`, `normalizeState(raw) → State`, `withKnob(state, id, value) → State`, `withKnobReset(state, id) → State`, `withPresetReset(state) → State`; `api`, `loadState() → Promise<State>`, `saveState(state) → Promise`, `onStateChange(cb) → unsubscribe`.

- [x] **Step 1: Escribir el test que falla**

`test/unit/state.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE, STORAGE_KEY, normalizeState, withKnob, withKnobReset, withPresetReset } from '../../shared/state.js';

const EMPTY = { tube: {}, tape: {}, vinyl: {}, console: {} };

test('storage key is stable', () => {
  assert.equal(STORAGE_KEY, 'aw:state');
});

test('normalizeState fills defaults from nothing', () => {
  assert.deepEqual(normalizeState(undefined), { enabled: true, bypass: false, preset: 'tube', overrides: EMPTY });
  assert.deepEqual(normalizeState(undefined), DEFAULT_STATE);
});

test('normalizeState rejects bad scalar fields', () => {
  const s = normalizeState({ preset: 'bogus', enabled: 'yes', bypass: 1 });
  assert.equal(s.preset, 'tube');
  assert.equal(s.enabled, true);
  assert.equal(s.bypass, false);
  assert.equal(normalizeState({ enabled: false, bypass: true, preset: 'vinyl' }).preset, 'vinyl');
});

test('normalizeState cleans overrides', () => {
  const s = normalizeState({ overrides: { tape: { drive: 300, junk: 1, wow: 'x' }, other: { drive: 1 } } });
  assert.deepEqual(s.overrides.tape, { drive: 100 });
  assert.equal('other' in s.overrides, false);
  assert.deepEqual(s.overrides.tube, {});
});

test('withKnob sets an override on the current preset without mutating', () => {
  const s0 = normalizeState({ preset: 'tape' });
  const s1 = withKnob(s0, 'drive', 70);
  assert.deepEqual(s1.overrides.tape, { drive: 70 });
  assert.deepEqual(s0.overrides.tape, {});
  assert.deepEqual(s1.overrides.tube, {});
  assert.equal(withKnob(s0, 'drive', 'x'), s0);
});

test('withKnobReset removes one override; withPresetReset clears the preset', () => {
  let s = normalizeState({ preset: 'tube' });
  s = withKnob(withKnob(s, 'drive', 70), 'glue', 5);
  assert.deepEqual(withKnobReset(s, 'drive').overrides.tube, { glue: 5 });
  const other = withKnob({ ...s, preset: 'vinyl' }, 'noise', 50);
  const cleared = withPresetReset({ ...other, preset: 'tube' });
  assert.deepEqual(cleared.overrides.tube, {});
  assert.deepEqual(cleared.overrides.vinyl, { noise: 50 });
});
```

- [x] **Step 2: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/state.test.js`
Expected: FAIL con `Cannot find module ... shared/state.js`

- [x] **Step 3: Implementar `shared/state.js`**

```js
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
```

- [x] **Step 4: Implementar `shared/api.js`** (sin test unitario: depende de las APIs del navegador; se verifica en las tareas 9 y 11)

```js
import { STORAGE_KEY, normalizeState } from './state.js';

export const api = globalThis.browser ?? globalThis.chrome;

export async function loadState() {
  const got = await api.storage.local.get(STORAGE_KEY);
  return normalizeState(got[STORAGE_KEY]);
}

export function saveState(state) {
  return api.storage.local.set({ [STORAGE_KEY]: state });
}

export function onStateChange(callback) {
  const listener = (changes, area) => {
    if (area === 'local' && STORAGE_KEY in changes) callback(normalizeState(changes[STORAGE_KEY].newValue));
  };
  api.storage.onChanged.addListener(listener);
  return () => api.storage.onChanged.removeListener(listener);
}
```

- [x] **Step 5: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS (todos los tests de presets y state)

- [x] **Step 6: Commit**

```bash
git add shared/state.js shared/api.js test/unit/state.test.js
git commit -m "feat: add persisted state model and storage helpers"
```

---

### Task 3: Curvas de saturación

**Files:**
- Create: `content/dsp/curves.js`
- Test: `test/unit/curves.test.js`

**Interfaces:**
- Produces: `CURVE_RANGE = 8`, `CURVE_TYPES = ['tube','tape','vinyl','console']`, `makeCurve(type, n = 8193) → Float32Array` (cacheada por `type:n`). El índice `i` corresponde a `x = (2i/(n-1) − 1)·CURVE_RANGE`. La pendiente en 0 es 1. Tube es asimétrica (armónicos pares); las demás son impares y simétricas.
- Uso: el WaveShaper recibe la señal multiplicada por `drive/CURVE_RANGE`, así que la salida es `f(señal·drive)` con 18 dB de margen antes del extremo de la curva.

- [x] **Step 1: Escribir el test que falla**

`test/unit/curves.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURVE_RANGE, CURVE_TYPES, makeCurve } from '../../content/dsp/curves.js';

const N = 8193;
const MID = (N - 1) / 2;
const DX = (2 * CURVE_RANGE) / (N - 1);

for (const type of ['tube', 'tape', 'vinyl', 'console']) {
  test(`${type}: finite, zero-centred, unity slope, monotonic`, () => {
    const c = makeCurve(type, N);
    assert.equal(c.length, N);
    assert.ok(c.every(Number.isFinite));
    assert.ok(Math.abs(c[MID]) < 1e-9);
    const slope = (c[MID + 1] - c[MID - 1]) / (2 * DX);
    assert.ok(Math.abs(slope - 1) < 0.02, `slope ${slope}`);
    for (let i = 1; i < N; i++) assert.ok(c[i] >= c[i - 1], `not monotonic at ${i}`);
  });
}

test('tube is asymmetric (even harmonics)', () => {
  const c = makeCurve('tube', N);
  assert.ok(Math.abs(c[0]) - Math.abs(c[N - 1]) > 0.3);
});

test('tape, vinyl and console are odd-symmetric', () => {
  for (const type of ['tape', 'vinyl', 'console']) {
    const c = makeCurve(type, N);
    assert.ok(Math.abs(c[0] + c[N - 1]) < 1e-6, type);
  }
});

test('curves are cached and unknown types throw', () => {
  assert.equal(makeCurve('tape', N), makeCurve('tape', N));
  assert.deepEqual(CURVE_TYPES, ['tube', 'tape', 'vinyl', 'console']);
  assert.throws(() => makeCurve('fuzz'), /Unknown curve/);
});
```

- [x] **Step 2: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/curves.test.js`
Expected: FAIL con `Cannot find module ... curves.js`

- [x] **Step 3: Implementar `content/dsp/curves.js`**

```js
export const CURVE_RANGE = 8;

const TUBE_BIAS = 0.25;
const TUBE_NORM = 1 - Math.tanh(TUBE_BIAS) ** 2;

const SHAPES = {
  tube: (x) => (Math.tanh(x + TUBE_BIAS) - Math.tanh(TUBE_BIAS)) / TUBE_NORM,
  tape: (x) => Math.tanh(x),
  vinyl: (x) => 2 * Math.tanh(x / 2),
  console: (x) => (2 / Math.PI) * Math.atan((Math.PI / 2) * x),
};

export const CURVE_TYPES = Object.freeze(Object.keys(SHAPES));

const cache = new Map();

export function makeCurve(type, n = 8193) {
  const shape = SHAPES[type];
  if (!shape) throw new Error(`Unknown curve: ${type}`);
  const key = `${type}:${n}`;
  if (cache.has(key)) return cache.get(key);
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((2 * i) / (n - 1) - 1) * CURVE_RANGE;
    curve[i] = shape(x);
  }
  cache.set(key, curve);
  return curve;
}
```

- [x] **Step 4: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add content/dsp/curves.js test/unit/curves.test.js
git commit -m "feat: add saturation transfer curves"
```

---

### Task 4: Mapeo de perillas a parámetros DSP

**Files:**
- Create: `content/dsp/params.js`
- Test: `test/unit/params.test.js`

**Interfaces:**
- Consumes: `CURVE_RANGE` (Task 3); `knobs`/`character` (Task 1).
- Produces: `dbToGain(db)`, `mixGains(mix01, active) → {dry, wet}` y `mapParams(knobs, character, sampleRate = 48000) → MappedParams`:
```
{
  saturation: { curve, preGain, postGain },
  tone: { warmthType: 'lowshelf'|'peaking', warmthFreq, warmthQ, warmthGainDb, shelfGainDb, lowpassHz },
  compressor: { threshold, ratio, attack, release, knee },
  wow: { wowDepth, flutterDepth },          // segundos
  stereo: { width, bassMonoHz },
  noise: { hissGain, crackleGain },
  output: { gain },
}
```

- [x] **Step 1: Escribir el test que falla**

`test/unit/params.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapParams, mixGains, dbToGain } from '../../content/dsp/params.js';
import { PRESETS } from '../../shared/presets.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const knobs = (preset, over = {}) => ({ ...PRESETS[preset].knobs, ...over });
const map = (preset, over, sr) => mapParams(knobs(preset, over), PRESETS[preset].character, sr);

test('dbToGain', () => {
  near(dbToGain(0), 1);
  near(dbToGain(-20), 0.1);
});

test('drive maps 0..100 to 0..+18 dB before an 8x-range curve', () => {
  near(map('tube', { drive: 0 }).saturation.preGain, 1 / 8);
  near(map('tube', { drive: 0 }).saturation.postGain, 1);
  near(map('tube', { drive: 100 }).saturation.preGain, dbToGain(18) / 8);
  near(map('tube', { drive: 100 }).saturation.postGain, dbToGain(-9));
  assert.equal(map('vinyl').saturation.curve, 'vinyl');
});

test('warmth: tape uses an 80 Hz bump, others a 200 Hz shelf', () => {
  const tape = map('tape', { warmth: 100 }).tone;
  assert.equal(tape.warmthType, 'peaking');
  assert.equal(tape.warmthFreq, 80);
  near(tape.warmthGainDb, 4);
  const tube = map('tube', { warmth: 100 }).tone;
  assert.equal(tube.warmthType, 'lowshelf');
  assert.equal(tube.warmthFreq, 200);
  near(tube.warmthGainDb, 3);
});

test('brightness shelf and lowpass', () => {
  near(map('console', { bright: 0 }).tone.lowpassHz, 22000);
  near(map('console', { bright: 0 }, 44100).tone.lowpassHz, 21950);
  near(map('console', { bright: -100 }).tone.lowpassHz, 9000, 0.5);
  near(map('console', { bright: 100 }).tone.shelfGainDb, 6);
  near(map('console', { bright: -100 }).tone.shelfGainDb, -6);
});

test('glue compressor ranges', () => {
  const c0 = map('console', { glue: 0 }).compressor;
  near(c0.threshold, 0);
  near(c0.ratio, 1.5);
  const c1 = map('console', { glue: 100 }).compressor;
  near(c1.threshold, -24);
  near(c1.ratio, 3);
  near(c1.attack, 0.01);
  near(c1.release, 0.15);
  assert.equal(c1.knee, 12);
});

test('wow/flutter depths in seconds', () => {
  const w = map('tape', { wow: 100 }).wow;
  near(w.wowDepth, 0.0015, 1e-9);
  near(w.flutterDepth, 0.00015, 1e-9);
  assert.equal(map('tape', { wow: 0 }).wow.wowDepth, 0);
});

test('noise level: 0 is silent, 100 is -40 dBFS scaled by character', () => {
  assert.equal(map('tape', { noise: 0 }).noise.hissGain, 0);
  near(map('tape', { noise: 100 }).noise.hissGain, 0.01, 1e-6);
  assert.equal(map('tape', { noise: 100 }).noise.crackleGain, 0);
  near(map('vinyl', { noise: 100 }).noise.crackleGain, 0.01, 1e-6);
});

test('stereo width folds console crosstalk and keeps vinyl bass mono', () => {
  near(map('tube', { width: 100 }).stereo.width, 1);
  near(map('console', { width: 95 }).stereo.width, 0.8918);
  assert.equal(map('vinyl').stereo.bassMonoHz, 120);
});

test('output gain', () => {
  near(map('tube', { output: -6 }).output.gain, dbToGain(-6));
});

test('mixGains is equal-power and bypass is pure dry', () => {
  for (const m of [0, 0.25, 0.5, 1]) {
    const { dry, wet } = mixGains(m, true);
    near(dry * dry + wet * wet, 1, 1e-9);
  }
  near(mixGains(1, true).dry, 0, 1e-9);
  assert.deepEqual(mixGains(0.7, false), { dry: 1, wet: 0 });
});
```

- [x] **Step 2: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/params.test.js`
Expected: FAIL con `Cannot find module ... params.js`

- [x] **Step 3: Implementar `content/dsp/params.js`**

```js
import { CURVE_RANGE } from './curves.js';

export const dbToGain = (db) => 10 ** (db / 20);

const MAX_DRIVE_DB = 18;
const LOWPASS_OPEN_HZ = 22000;
const LOWPASS_CLOSED_HZ = 9000;

export function mapParams(knobs, character, sampleRate = 48000) {
  const drive = knobs.drive / 100;
  const warmth = knobs.warmth / 100;
  const bright = knobs.bright / 100;
  const glue = knobs.glue / 100;
  const wow = knobs.wow / 100;
  const noise = knobs.noise / 100;

  const driveDb = MAX_DRIVE_DB * drive;
  const bump = character.warmthMode === 'bump';
  const lowpass = bright < 0 ? LOWPASS_OPEN_HZ * (LOWPASS_CLOSED_HZ / LOWPASS_OPEN_HZ) ** -bright : LOWPASS_OPEN_HZ;
  const noiseGain = noise === 0 ? 0 : dbToGain(-70 + 30 * noise);
  const crosstalk = character.crosstalkDb == null ? 0 : dbToGain(character.crosstalkDb);

  return {
    saturation: {
      curve: character.curve,
      preGain: dbToGain(driveDb) / CURVE_RANGE,
      postGain: dbToGain(-0.5 * driveDb),
    },
    tone: {
      warmthType: bump ? 'peaking' : 'lowshelf',
      warmthFreq: bump ? 80 : 200,
      warmthQ: bump ? 0.9 : 0.707,
      warmthGainDb: (bump ? 4 : 3) * warmth,
      shelfGainDb: 6 * bright,
      lowpassHz: Math.min(lowpass, sampleRate / 2 - 100),
    },
    compressor: {
      threshold: -24 * glue,
      ratio: 1.5 + 1.5 * glue,
      attack: 0.03 - 0.02 * glue,
      release: 0.25 - 0.1 * glue,
      knee: 12,
    },
    wow: { wowDepth: 0.0015 * wow, flutterDepth: 0.00015 * wow },
    stereo: {
      width: (knobs.width / 100) * ((1 - crosstalk) / (1 + crosstalk)),
      bassMonoHz: character.bassMonoHz,
    },
    noise: { hissGain: noiseGain * character.hiss, crackleGain: noiseGain * character.crackle },
    output: { gain: dbToGain(knobs.output) },
  };
}

export function mixGains(mix, active) {
  if (!active) return { dry: 1, wet: 0 };
  return { dry: Math.cos((mix * Math.PI) / 2), wet: Math.sin((mix * Math.PI) / 2) };
}
```

- [x] **Step 4: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add content/dsp/params.js test/unit/params.test.js
git commit -m "feat: map knob values to DSP parameters"
```

---

### Task 5: Auto-gain y generadores de ruido

**Files:**
- Create: `content/dsp/autogain.js`, `content/dsp/noise-gen.js`
- Test: `test/unit/autogain.test.js`, `test/unit/noise-gen.test.js`

**Interfaces:**
- Produces: `AUTOGAIN = { tau: 3, minDb: -18, maxDb: 12, silenceDb: -60 }`, `rms(Float32Array|number[]) → number`, `toDb(x) → number`, `autoGainStep(currentDb, dryRms, wetRms, dt) → number`.
- Produces: `seededRandom(seed) → () => number` (mulberry32), `generatePink(length, rand?) → Float32Array` (pico 1), `generateCrackle(length, sampleRate, rand?) → Float32Array` (pico 1, disperso).

- [x] **Step 1: Escribir los tests que fallan**

`test/unit/autogain.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTOGAIN, rms, toDb, autoGainStep } from '../../content/dsp/autogain.js';

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('rms and toDb', () => {
  assert.equal(rms([1, -1, 1, -1]), 1);
  near(toDb(0.1), -20, 1e-9);
  assert.ok(toDb(0) < -200);
});

test('holds when the dry signal is silent', () => {
  assert.equal(autoGainStep(3, 0, 0.1, 0.1), 3);
  assert.equal(autoGainStep(3, 1e-4, 0.1, 0.1), 3);
});

test('holds when the wet signal is silent', () => {
  assert.equal(autoGainStep(-2, 0.1, 0, 0.1), -2);
});

test('one step moves a fraction of the way with tau = 3 s', () => {
  const target = toDb(0.1) - toDb(0.2);
  near(autoGainStep(0, 0.1, 0.2, 0.1), target * (1 - Math.exp(-0.1 / AUTOGAIN.tau)), 1e-9);
});

test('converges to the level difference', () => {
  let g = 0;
  for (let i = 0; i < 300; i++) g = autoGainStep(g, 0.1, 0.2, 0.1);
  near(g, -6.0206, 0.01);
});

test('clamps the target', () => {
  let g = 0;
  for (let i = 0; i < 400; i++) g = autoGainStep(g, 1, 0.001, 0.1);
  near(g, AUTOGAIN.maxDb, 0.01);
});
```

`test/unit/noise-gen.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom, generatePink, generateCrackle } from '../../content/dsp/noise-gen.js';

const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rmsOf = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

test('seededRandom is deterministic and in [0,1)', () => {
  const a = seededRandom(7), b = seededRandom(7);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('pink noise is normalised and low-frequency weighted', () => {
  const p = generatePink(48000, seededRandom(1));
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.abs(peak(p) - 1) < 1e-6);
  const diff = p.slice(1).map((v, i) => v - p[i]);
  assert.ok(rmsOf(diff) / rmsOf(p) < 1, 'white noise would be ~1.41');
});

test('crackle is normalised and sparse', () => {
  const sr = 48000;
  const c = generateCrackle(sr * 10, sr, seededRandom(2));
  assert.ok(c.every(Number.isFinite));
  assert.ok(Math.abs(peak(c) - 1) < 1e-6);
  const busy = c.filter((v) => Math.abs(v) > 0.01).length / c.length;
  assert.ok(busy > 0.001 && busy < 0.2, `busy ${busy}`);
});
```

- [x] **Step 2: Ejecutar los tests y comprobar que fallan**

Run: `node --test test/unit/autogain.test.js test/unit/noise-gen.test.js`
Expected: FAIL con `Cannot find module`

- [x] **Step 3: Implementar `content/dsp/autogain.js`**

```js
export const AUTOGAIN = Object.freeze({ tau: 3, minDb: -18, maxDb: 12, silenceDb: -60 });

export function rms(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

export const toDb = (x) => 20 * Math.log10(Math.max(x, 1e-12));

export function autoGainStep(currentDb, dryRms, wetRms, dt) {
  const dryDb = toDb(dryRms);
  const wetDb = toDb(wetRms);
  if (dryDb < AUTOGAIN.silenceDb || wetDb < AUTOGAIN.silenceDb - 20) return currentDb;
  const target = Math.min(AUTOGAIN.maxDb, Math.max(AUTOGAIN.minDb, dryDb - wetDb));
  const alpha = 1 - Math.exp(-dt / AUTOGAIN.tau);
  return currentDb + (target - currentDb) * alpha;
}
```

- [x] **Step 4: Implementar `content/dsp/noise-gen.js`**

```js
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizePeak(a) {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
  if (m > 0) for (let i = 0; i < a.length; i++) a[i] /= m;
  return a;
}

// Paul Kellet's refined pink noise filter.
export function generatePink(length, rand = Math.random) {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const w = rand() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
  }
  return normalizePeak(out);
}

const SMALL_CLICKS_PER_SECOND = 6;
const BIG_POPS_PER_SECOND = 0.3;

export function generateCrackle(length, sampleRate, rand = Math.random) {
  const out = new Float32Array(length);
  const pBig = BIG_POPS_PER_SECOND / sampleRate;
  const pAny = (BIG_POPS_PER_SECOND + SMALL_CLICKS_PER_SECOND) / sampleRate;
  for (let i = 0; i < length; i++) {
    const r = rand();
    if (r >= pAny) continue;
    const amp = r < pBig ? 0.5 + 0.5 * rand() : 0.05 + 0.25 * rand();
    const sign = rand() < 0.5 ? -1 : 1;
    const decay = sampleRate * (0.0003 + 0.0017 * rand());
    const len = Math.min(length - i, Math.ceil(decay * 5));
    for (let k = 0; k < len; k++) out[i + k] += sign * amp * Math.exp(-k / decay) * (0.5 + 0.5 * rand());
  }
  return normalizePeak(out);
}
```

- [x] **Step 5: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 6: Commit**

```bash
git add content/dsp/autogain.js content/dsp/noise-gen.js test/unit/autogain.test.js test/unit/noise-gen.test.js
git commit -m "feat: add loudness auto-gain and noise generators"
```

---

### Task 6: Infraestructura del harness DSP

**Files:**
- Create: `tools/serve.mjs`, `test/harness/analysis.js`, `test/harness/index.html`, `test/harness/harness.js`
- Test: `test/unit/analysis.test.js`

**Interfaces:**
- Produces: `toneLevelDb(samples, freq, sampleRate) → dB` (DFT con ventana Hann en una frecuencia), `peak(samples)`, `rmsDb(samples)`.
- El harness importa `createChain` de `content/dsp/chain.js` (Task 7) y por eso **fallará** al cargarse hasta que exista la Task 7. Es el "test rojo" de la Task 7.
- Contrato del harness: tras ejecutarse, `document.title` es `HARNESS PASS` o `HARNESS FAIL` y `window.__harness` es `[{name, pass, info}]`.

- [x] **Step 1: Escribir el test que falla**

`test/unit/analysis.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toneLevelDb, peak, rmsDb } from '../../test/harness/analysis.js';

const SR = 48000;
const sine = (f, a, n = SR) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));

test('toneLevelDb measures a sine amplitude', () => {
  const s = sine(1000, 0.5);
  assert.ok(Math.abs(toneLevelDb(s, 1000, SR) - -6.0206) < 0.05);
  assert.ok(toneLevelDb(s, 2000, SR) < -80);
});

test('peak and rmsDb', () => {
  const s = sine(1000, 1);
  assert.ok(Math.abs(peak(s) - 1) < 1e-3);
  assert.ok(Math.abs(rmsDb(s) - -3.0103) < 0.01);
});
```

- [x] **Step 2: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/analysis.test.js`
Expected: FAIL con `Cannot find module ... analysis.js`

- [x] **Step 3: Implementar `test/harness/analysis.js`**

```js
export function toneLevelDb(x, freq, sampleRate) {
  const n = x.length;
  let re = 0, im = 0, wsum = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    const ph = (2 * Math.PI * freq * i) / sampleRate;
    re += x[i] * w * Math.cos(ph);
    im -= x[i] * w * Math.sin(ph);
    wsum += w;
  }
  const amp = (2 * Math.hypot(re, im)) / wsum;
  return 20 * Math.log10(Math.max(amp, 1e-12));
}

export function peak(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  return m;
}

export function rmsDb(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return 20 * Math.log10(Math.max(Math.sqrt(s / x.length), 1e-12));
}
```

- [x] **Step 4: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 5: Crear `tools/serve.mjs`** (servidor estático: los módulos ES no cargan desde `file://`)

```js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 8080);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Harness: http://localhost:${port}/test/harness/`);
});
```

- [x] **Step 6: Crear `test/harness/index.html`**

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Analog Warmth — harness</title>
  <style>
    body { font: 14px/1.4 system-ui, sans-serif; margin: 24px; color: #222; }
    table { border-collapse: collapse; }
    td { padding: 4px 12px; border-bottom: 1px solid #eee; }
    .pass { color: #1a7f37; font-weight: 600; }
    .fail { color: #c62828; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Analog Warmth — harness DSP</h1>
  <p id="summary">Ejecutando…</p>
  <table id="results"></table>
  <script type="module" src="harness.js"></script>
</body>
</html>
```

- [x] **Step 7: Crear `test/harness/harness.js`**

```js
import { createChain } from '../../content/dsp/chain.js';
import { mapParams, mixGains } from '../../content/dsp/params.js';
import { seededRandom, generatePink } from '../../content/dsp/noise-gen.js';
import { PRESETS, PRESET_IDS, resolveKnobs } from '../../shared/presets.js';
import { toneLevelDb, peak, rmsDb } from './analysis.js';

const SR = 48000;
const SETTLE = Math.round(SR * 0.25);
const CLEAN = { wow: 0, noise: 0, glue: 0 };

const sine = (freq, amp) => (n) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR));
const pink = (amp) => (n) => generatePink(n, seededRandom(3)).map((v) => v * amp);
const tail = (x) => x.subarray(SETTLE);

async function render({ preset, knobs = {}, signal, seconds = 1, wetOnly = true, compDb = 0 }) {
  const ctx = new OfflineAudioContext(2, Math.round(SR * seconds), SR);
  const input = signal(ctx.length);
  const buffer = ctx.createBuffer(2, ctx.length, SR);
  buffer.copyToChannel(input, 0);
  buffer.copyToChannel(input, 1);
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const chain = createChain(ctx, source);
  chain.output.connect(ctx.destination);
  const k = { ...resolveKnobs(preset, {}), ...knobs };
  chain.setParams(mapParams(k, PRESETS[preset].character, SR), 0);
  chain.setMix(wetOnly ? { dry: 0, wet: 1 } : mixGains(k.mix / 100, true), 0);
  chain.setPlaying(true, 0);
  chain.setCompensationDb(compDb);
  source.start();
  const out = await ctx.startRendering();
  return { input, left: out.getChannelData(0), right: out.getChannelData(1) };
}

const fmt = (x) => x.toFixed(2);

const checks = [
  ['Tube genera 2º armónico (H2 − H1 > −40 dB)', async () => {
    const r = await render({ preset: 'tube', knobs: { ...CLEAN, drive: 100 }, signal: sine(1000, 0.5) });
    const d = toneLevelDb(tail(r.left), 2000, SR) - toneLevelDb(tail(r.left), 1000, SR);
    return { pass: d > -40, info: `H2−H1 = ${fmt(d)} dB` };
  }],
  ['Tape es simétrica (H3 > H2 + 10 dB)', async () => {
    const r = await render({ preset: 'tape', knobs: { ...CLEAN, drive: 100 }, signal: sine(1000, 0.5) });
    const h2 = toneLevelDb(tail(r.left), 2000, SR);
    const h3 = toneLevelDb(tail(r.left), 3000, SR);
    return { pass: h3 > h2 + 10, info: `H2 ${fmt(h2)} · H3 ${fmt(h3)} dB` };
  }],
  ['Brillo −100 atenúa 15 kHz ≥ 8 dB', async () => {
    const base = { ...CLEAN, drive: 0, warmth: 0 };
    const a = await render({ preset: 'console', knobs: { ...base, bright: 0 }, signal: sine(15000, 0.1) });
    const b = await render({ preset: 'console', knobs: { ...base, bright: -100 }, signal: sine(15000, 0.1) });
    const d = toneLevelDb(tail(a.left), 15000, SR) - toneLevelDb(tail(b.left), 15000, SR);
    return { pass: d >= 8, info: `atenuación ${fmt(d)} dB` };
  }],
  ['Calidez de Tape +100 sube 80 Hz ≥ 3 dB', async () => {
    const base = { ...CLEAN, drive: 0, bright: 0 };
    const a = await render({ preset: 'tape', knobs: { ...base, warmth: 0 }, signal: sine(80, 0.1) });
    const b = await render({ preset: 'tape', knobs: { ...base, warmth: 100 }, signal: sine(80, 0.1) });
    const d = toneLevelDb(tail(b.left), 80, SR) - toneLevelDb(tail(a.left), 80, SR);
    return { pass: d >= 3, info: `realce ${fmt(d)} dB` };
  }],
  ['Limitador: pico ≤ 1.02 con drive y salida al máximo', async () => {
    const r = await render({ preset: 'vinyl', knobs: { ...CLEAN, drive: 100, output: 6 }, signal: sine(200, 1) });
    const p = Math.max(peak(tail(r.left)), peak(tail(r.right)));
    return { pass: p <= 1.02, info: `pico ${p.toFixed(3)}` };
  }],
  ['Mezcla 0: salida = entrada retrasada 5 ms', async () => {
    const r = await render({ preset: 'tape', knobs: { mix: 0 }, signal: pink(0.25), wetOnly: false });
    const delay = Math.round(SR * 0.005);
    let maxDiff = 0;
    for (let i = 0; i < r.input.length - delay; i++) maxDiff = Math.max(maxDiff, Math.abs(r.left[i + delay] - r.input[i]));
    return { pass: maxDiff < 1e-4, info: `máx. diferencia ${maxDiff.toExponential(2)}` };
  }],
  ['Sin NaN con todo al máximo en todos los presets', async () => {
    const bad = [];
    for (const preset of PRESET_IDS) {
      const r = await render({ preset, knobs: { drive: 100, warmth: 100, bright: 100, glue: 100, wow: 100, noise: 100, output: 6 }, signal: pink(0.5) });
      if (!r.left.every(Number.isFinite) || !r.right.every(Number.isFinite)) bad.push(preset);
    }
    return { pass: bad.length === 0, info: bad.length ? `NaN en ${bad.join(', ')}` : 'ok' };
  }],
  ['Compensación por preset dentro de [−18, +12] dB e iguala nivel ±1 dB', async () => {
    const notes = [];
    let pass = true;
    for (const preset of PRESET_IDS) {
      const a = await render({ preset, knobs: { noise: 0 }, signal: pink(0.25), seconds: 2 });
      const comp = rmsDb(tail(a.input)) - rmsDb(tail(a.left));
      const b = await render({ preset, knobs: { noise: 0 }, signal: pink(0.25), seconds: 2, compDb: comp });
      const err = rmsDb(tail(b.left)) - rmsDb(tail(b.input));
      const ok = comp >= -18 && comp <= 12 && Math.abs(err) <= 1;
      pass &&= ok;
      notes.push(`${preset} ${fmt(comp)} dB (err ${fmt(err)})`);
    }
    return { pass, info: notes.join(' · ') };
  }],
];

const results = [];
const table = document.getElementById('results');
for (const [name, run] of checks) {
  let result;
  try {
    result = await run();
  } catch (err) {
    result = { pass: false, info: String(err?.stack ?? err) };
  }
  results.push({ name, ...result });
  const row = table.insertRow();
  row.insertCell().textContent = name;
  const cell = row.insertCell();
  cell.textContent = result.pass ? 'PASS' : 'FAIL';
  cell.className = result.pass ? 'pass' : 'fail';
  row.insertCell().textContent = result.info;
}
const allPass = results.every((r) => r.pass);
document.getElementById('summary').textContent = allPass ? 'Todo correcto' : 'Hay fallos';
document.title = allPass ? 'HARNESS PASS' : 'HARNESS FAIL';
window.__harness = results;
```

- [x] **Step 8: Comprobar que el harness falla (todavía no existe `chain.js`)**

Run: `node tools/serve.mjs` (en segundo plano) y abrir `http://localhost:8080/test/harness/` (Playwright MCP `browser_navigate` o un navegador local).
Expected: error de carga de módulo (404 de `content/dsp/chain.js`), el título sigue siendo "Analog Warmth — harness" y el resumen sigue en "Ejecutando…". Detener el servidor después.

- [x] **Step 9: Commit**

```bash
git add tools/serve.mjs test/harness test/unit/analysis.test.js
git commit -m "test: add offline DSP harness and static dev server"
```

---

### Task 7: Módulos DSP y cadena de señal

**Files:**
- Create: `content/dsp/ramp.js`, `content/dsp/saturation.js`, `content/dsp/tone.js`, `content/dsp/compressor.js`, `content/dsp/wowflutter.js`, `content/dsp/stereo.js`, `content/dsp/noise.js`, `content/dsp/output.js`, `content/dsp/chain.js`
- Test: `test/harness/harness.js` (Task 6)

**Interfaces:**
- Consumes: `makeCurve` (T3), `MappedParams` (T4), `autoGainStep`, `rms` (T5), `generatePink`, `generateCrackle` (T5).
- Each module: `createX(ctx) → { input, output, set(params, rampTime), dispose() }` (noise has no `input`; adds `setPlaying(on, rampTime)`; output adds `setCompensationDb(db, rampTime)`).
- Produces: `createChain(ctx, source) → { output, setParams(mapped, rampTime = 0.02), setMix({dry, wet}, rampTime = 0.02), setPlaying(on, rampTime = 0.05), updateAutoGain(dt) → db, setCompensationDb(db), levels() → [rmsL, rmsR], dispose() }`. `output` is a 2-channel GainNode; the caller connects it to the destination. `dispose()` does **not** disconnect `source` (the engine owns it).

Signal graph:
```
source ─► dryAlign(5 ms) ─► dryGain ───────────────────────────────────────────┐
source ─► dryTap (analyser)                                                     ├─► master ─► (caller: destination)
source ─► saturation ─► tone ─► compressor ─► wow ─► stereo ─┬─► wetTap          │        └─► split ─► meterL / meterR
                                                             └─► output(comp→user→limiter) ─► wetGain ┘
                                                       noise ─────────────────────────────► wetGain
```

- [x] **Step 1: Implementar `content/dsp/ramp.js`**

```js
// Smoothly move an AudioParam. rampTime 0 = immediate.
export function ramp(ctx, param, value, rampTime) {
  const now = ctx.currentTime;
  if (!rampTime) param.setValueAtTime(value, now);
  else param.setTargetAtTime(value, now, rampTime / 3);
}
```

- [x] **Step 2: Implementar `content/dsp/saturation.js`**

```js
import { makeCurve } from './curves.js';
import { ramp } from './ramp.js';

export function createSaturation(ctx) {
  const pre = new GainNode(ctx);
  const shaper = new WaveShaperNode(ctx, { oversample: '4x' });
  const post = new GainNode(ctx);
  const dcBlock = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: 0.707 });
  pre.connect(shaper).connect(post).connect(dcBlock);
  let curveType = null;
  return {
    input: pre,
    output: dcBlock,
    set(p, t) {
      if (p.curve !== curveType) {
        shaper.curve = makeCurve(p.curve);
        curveType = p.curve;
      }
      ramp(ctx, pre.gain, p.preGain, t);
      ramp(ctx, post.gain, p.postGain, t);
    },
    dispose() {
      for (const n of [pre, shaper, post, dcBlock]) n.disconnect();
    },
  };
}
```

- [x] **Step 3: Implementar `content/dsp/tone.js`**

```js
import { ramp } from './ramp.js';

export function createTone(ctx) {
  const warmth = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 200 });
  const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 8000 });
  const lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(22000, ctx.sampleRate / 2 - 100), Q: 0.707 });
  warmth.connect(shelf).connect(lowpass);
  return {
    input: warmth,
    output: lowpass,
    set(p, t) {
      if (warmth.type !== p.warmthType) warmth.type = p.warmthType;
      ramp(ctx, warmth.frequency, p.warmthFreq, t);
      ramp(ctx, warmth.Q, p.warmthQ, t);
      ramp(ctx, warmth.gain, p.warmthGainDb, t);
      ramp(ctx, shelf.gain, p.shelfGainDb, t);
      ramp(ctx, lowpass.frequency, p.lowpassHz, t);
    },
    dispose() {
      for (const n of [warmth, shelf, lowpass]) n.disconnect();
    },
  };
}
```

- [x] **Step 4: Implementar `content/dsp/compressor.js`**

```js
import { ramp } from './ramp.js';

export function createCompressor(ctx) {
  const comp = new DynamicsCompressorNode(ctx);
  return {
    input: comp,
    output: comp,
    set(p, t) {
      ramp(ctx, comp.threshold, p.threshold, t);
      ramp(ctx, comp.ratio, p.ratio, t);
      ramp(ctx, comp.attack, p.attack, t);
      ramp(ctx, comp.release, p.release, t);
      ramp(ctx, comp.knee, p.knee, t);
    },
    dispose() {
      comp.disconnect();
    },
  };
}
```

- [x] **Step 5: Implementar `content/dsp/wowflutter.js`**

```js
import { ramp } from './ramp.js';

export const WOW_BASE_DELAY = 0.005;

export function createWowFlutter(ctx) {
  const delay = new DelayNode(ctx, { maxDelayTime: 0.02, delayTime: WOW_BASE_DELAY });
  const wowLfo = new OscillatorNode(ctx, { frequency: 0.5 });
  const flutterLfo = new OscillatorNode(ctx, { frequency: 6.1 });
  const wowDepth = new GainNode(ctx, { gain: 0 });
  const flutterDepth = new GainNode(ctx, { gain: 0 });
  wowLfo.connect(wowDepth).connect(delay.delayTime);
  flutterLfo.connect(flutterDepth).connect(delay.delayTime);
  wowLfo.start();
  flutterLfo.start();
  return {
    input: delay,
    output: delay,
    set(p, t) {
      ramp(ctx, wowDepth.gain, p.wowDepth, t);
      ramp(ctx, flutterDepth.gain, p.flutterDepth, t);
    },
    dispose() {
      wowLfo.stop();
      flutterLfo.stop();
      for (const n of [delay, wowLfo, flutterLfo, wowDepth, flutterDepth]) n.disconnect();
    },
  };
}
```

- [x] **Step 6: Implementar `content/dsp/stereo.js`** (M/S: `L' = M + w·HP(S)`, `R' = M − w·HP(S)`. El paso alto sobre S deja los graves en mono.)

```js
import { ramp } from './ramp.js';

const BASS_MONO_OFF_HZ = 5;

export function createStereo(ctx) {
  const input = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const lToMid = new GainNode(ctx, { gain: 0.5 });
  const rToMid = new GainNode(ctx, { gain: 0.5 });
  const lToSide = new GainNode(ctx, { gain: 0.5 });
  const rToSide = new GainNode(ctx, { gain: -0.5 });
  const mid = new GainNode(ctx);
  const side = new GainNode(ctx);
  const sideHighpass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: BASS_MONO_OFF_HZ, Q: 0.707 });
  const width = new GainNode(ctx, { gain: 1 });
  const invert = new GainNode(ctx, { gain: -1 });
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });

  input.connect(split);
  split.connect(lToMid, 0).connect(mid);
  split.connect(rToMid, 1).connect(mid);
  split.connect(lToSide, 0).connect(side);
  split.connect(rToSide, 1).connect(side);
  mid.connect(merge, 0, 0);
  mid.connect(merge, 0, 1);
  side.connect(sideHighpass).connect(width);
  width.connect(merge, 0, 0);
  width.connect(invert).connect(merge, 0, 1);

  const nodes = [input, split, lToMid, rToMid, lToSide, rToSide, mid, side, sideHighpass, width, invert, merge];
  return {
    input,
    output: merge,
    set(p, t) {
      ramp(ctx, width.gain, p.width, t);
      ramp(ctx, sideHighpass.frequency, p.bassMonoHz > 0 ? p.bassMonoHz : BASS_MONO_OFF_HZ, t);
    },
    dispose() {
      for (const n of nodes) n.disconnect();
    },
  };
}
```

- [x] **Step 7: Implementar `content/dsp/noise.js`**

```js
import { generateCrackle, generatePink } from './noise-gen.js';
import { ramp } from './ramp.js';

const HISS_SECONDS = 4;
const CRACKLE_SECONDS = 13;
const buffers = new WeakMap();

function stereoBuffer(ctx, seconds, generate) {
  const length = Math.round(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  buffer.copyToChannel(generate(length), 0);
  buffer.copyToChannel(generate(length), 1);
  return buffer;
}

function getBuffers(ctx) {
  if (!buffers.has(ctx)) {
    buffers.set(ctx, {
      hiss: stereoBuffer(ctx, HISS_SECONDS, (n) => generatePink(n)),
      crackle: stereoBuffer(ctx, CRACKLE_SECONDS, (n) => generateCrackle(n, ctx.sampleRate)),
    });
  }
  return buffers.get(ctx);
}

export function createNoise(ctx) {
  const { hiss, crackle } = getBuffers(ctx);
  const hissSource = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true });
  const hissHighpass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 2000 });
  const hissLowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 10000 });
  const hissGain = new GainNode(ctx, { gain: 0 });
  const crackleSource = new AudioBufferSourceNode(ctx, { buffer: crackle, loop: true });
  const crackleGain = new GainNode(ctx, { gain: 0 });
  const gate = new GainNode(ctx, { gain: 0 });

  hissSource.connect(hissHighpass).connect(hissLowpass).connect(hissGain).connect(gate);
  crackleSource.connect(crackleGain).connect(gate);
  hissSource.start();
  crackleSource.start();

  return {
    output: gate,
    set(p, t) {
      ramp(ctx, hissGain.gain, p.hissGain, t);
      ramp(ctx, crackleGain.gain, p.crackleGain, t);
    },
    setPlaying(on, t) {
      ramp(ctx, gate.gain, on ? 1 : 0, t);
    },
    dispose() {
      hissSource.stop();
      crackleSource.stop();
      for (const n of [hissSource, hissHighpass, hissLowpass, hissGain, crackleSource, crackleGain, gate]) n.disconnect();
    },
  };
}
```

- [x] **Step 8: Implementar `content/dsp/output.js`**

```js
import { dbToGain } from './params.js';
import { ramp } from './ramp.js';

export function createOutput(ctx) {
  const compensation = new GainNode(ctx);
  const user = new GainNode(ctx);
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -1, knee: 0, ratio: 20, attack: 0.001, release: 0.1 });
  compensation.connect(user).connect(limiter);
  return {
    input: compensation,
    output: limiter,
    set(p, t) {
      ramp(ctx, user.gain, p.gain, t);
    },
    setCompensationDb(db, t) {
      ramp(ctx, compensation.gain, dbToGain(db), t);
    },
    dispose() {
      for (const n of [compensation, user, limiter]) n.disconnect();
    },
  };
}
```

- [x] **Step 9: Implementar `content/dsp/chain.js`**

```js
import { autoGainStep, rms } from './autogain.js';
import { createCompressor } from './compressor.js';
import { createNoise } from './noise.js';
import { createOutput } from './output.js';
import { ramp } from './ramp.js';
import { createSaturation } from './saturation.js';
import { createStereo } from './stereo.js';
import { createTone } from './tone.js';
import { createWowFlutter, WOW_BASE_DELAY } from './wowflutter.js';

export function createChain(ctx, source) {
  const saturation = createSaturation(ctx);
  const tone = createTone(ctx);
  const compressor = createCompressor(ctx);
  const wow = createWowFlutter(ctx);
  const stereo = createStereo(ctx);
  const noise = createNoise(ctx);
  const output = createOutput(ctx);
  const modules = [saturation, tone, compressor, wow, stereo, noise, output];

  const dryAlign = new DelayNode(ctx, { maxDelayTime: 0.02, delayTime: WOW_BASE_DELAY });
  const dryGain = new GainNode(ctx, { gain: 1 });
  const wetGain = new GainNode(ctx, { gain: 0 });
  const master = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const dryTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const wetTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const meterSplit = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const meterL = new AnalyserNode(ctx, { fftSize: 1024 });
  const meterR = new AnalyserNode(ctx, { fftSize: 1024 });
  const nodes = [dryAlign, dryGain, wetGain, master, dryTap, wetTap, meterSplit, meterL, meterR];

  source.connect(dryAlign).connect(dryGain).connect(master);
  source.connect(dryTap);
  source.connect(saturation.input);
  saturation.output.connect(tone.input);
  tone.output.connect(compressor.input);
  compressor.output.connect(wow.input);
  wow.output.connect(stereo.input);
  stereo.output.connect(wetTap);
  stereo.output.connect(output.input);
  output.output.connect(wetGain);
  noise.output.connect(wetGain);
  wetGain.connect(master);
  master.connect(meterSplit);
  meterSplit.connect(meterL, 0);
  meterSplit.connect(meterR, 1);

  const tapBuffer = new Float32Array(2048);
  const meterBuffer = new Float32Array(1024);
  const readRms = (analyser, buffer) => {
    analyser.getFloatTimeDomainData(buffer);
    return rms(buffer);
  };
  let compensationDb = 0;

  return {
    output: master,
    setParams(p, t = 0.02) {
      saturation.set(p.saturation, t);
      tone.set(p.tone, t);
      compressor.set(p.compressor, t);
      wow.set(p.wow, t);
      stereo.set(p.stereo, t);
      noise.set(p.noise, t);
      output.set(p.output, t);
    },
    setMix({ dry, wet }, t = 0.02) {
      ramp(ctx, dryGain.gain, dry, t);
      ramp(ctx, wetGain.gain, wet, t);
    },
    setPlaying(on, t = 0.05) {
      noise.setPlaying(on, t);
    },
    updateAutoGain(dt) {
      const dry = readRms(dryTap, tapBuffer);
      const wet = readRms(wetTap, tapBuffer);
      compensationDb = autoGainStep(compensationDb, dry, wet, dt);
      output.setCompensationDb(compensationDb, 0.1);
      return compensationDb;
    },
    setCompensationDb(db) {
      compensationDb = db;
      output.setCompensationDb(db, 0);
    },
    levels() {
      return [readRms(meterL, meterBuffer), readRms(meterR, meterBuffer)];
    },
    dispose() {
      for (const m of modules) m.dispose();
      for (const n of nodes) n.disconnect();
    },
  };
}
```

- [x] **Step 10: Ejecutar el harness y comprobar que pasa**

Run: `node tools/serve.mjs` (en segundo plano), abrir `http://localhost:8080/test/harness/` y esperar a que el título cambie.
Expected: título `HARNESS PASS` y las 8 filas en PASS. Anotar en el mensaje del commit los dB de compensación por preset que muestra la última fila. Si una comprobación falla, depurar con superpowers:systematic-debugging; no relajar los umbrales sin justificarlo en el commit.

- [x] **Step 11: Ejecutar los tests unitarios**

Run: `npm test`
Expected: PASS

- [x] **Step 12: Commit**

```bash
git add content/dsp
git commit -m "feat: build analog DSP chain from native Web Audio nodes"
```

---

### Task 8: Comprobación de captura y motor de audio

**Files:**
- Create: `content/capturable.js`, `content/engine.js`
- Test: `test/unit/capturable.test.js`

**Interfaces:**
- Consumes: `createChain` (T7), `mapParams`, `mixGains` (T4), `PRESETS`, `resolveKnobs` (T1).
- Produces: `captureCheck(el, pageOrigin) → 'ok'|'cross-origin'|'no-source'`.
- Produces: `createEngine() → { ready() → Promise<boolean>, attach(el) → chain|null, setState(state), setPlaying(el, playing), levels() → [l, r], has(el), hasChains() }`.
- Reglas: `createMediaElementSource` se llama una sola vez por elemento (`WeakMap`). Al liberar una cadena (el elemento sale del DOM estando en pausa), la fuente se reconecta directamente a `destination`. Si falla la construcción, el audio pasa sin procesar.

- [x] **Step 1: Escribir el test que falla**

`test/unit/capturable.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureCheck } from '../../content/capturable.js';

const PAGE = 'https://www.youtube.com';

test('blob and data sources are capturable', () => {
  assert.equal(captureCheck({ currentSrc: 'blob:https://www.youtube.com/0f9e', crossOrigin: null }, PAGE), 'ok');
  assert.equal(captureCheck({ currentSrc: 'data:audio/wav;base64,AAAA', crossOrigin: null }, PAGE), 'ok');
});

test('same-origin sources are capturable, including relative URLs', () => {
  assert.equal(captureCheck({ currentSrc: 'https://www.youtube.com/a.mp3', crossOrigin: null }, PAGE), 'ok');
  assert.equal(captureCheck({ currentSrc: '', src: '/a.mp3', crossOrigin: null }, PAGE), 'ok');
});

test('cross-origin sources need a crossOrigin attribute', () => {
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3', crossOrigin: null }, PAGE), 'cross-origin');
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3' }, PAGE), 'cross-origin');
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3', crossOrigin: 'anonymous' }, PAGE), 'ok');
});

test('no source yet', () => {
  assert.equal(captureCheck({ currentSrc: '', src: '', crossOrigin: null }, PAGE), 'no-source');
});
```

- [x] **Step 2: Ejecutar el test y comprobar que falla**

Run: `node --test test/unit/capturable.test.js`
Expected: FAIL con `Cannot find module ... capturable.js`

- [x] **Step 3: Implementar `content/capturable.js`**

```js
// Capturing a cross-origin media element without CORS makes Web Audio output silence,
// and the capture cannot be undone, so decide before touching the element.
export function captureCheck(el, pageOrigin) {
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
```

- [x] **Step 4: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 5: Implementar `content/engine.js`** (depende del navegador; se verifica en la Task 9)

```js
import { PRESETS, resolveKnobs } from '../shared/presets.js';
import { createChain } from './dsp/chain.js';
import { mapParams, mixGains } from './dsp/params.js';

const TICK_SECONDS = 0.1;
const RESUME_TIMEOUT_MS = 300;
const RAMP = 0.02;

export function createEngine() {
  let ctx = null;
  let state = null;
  let timer = null;
  const sources = new WeakMap();
  const chains = new Map();

  function context() {
    if (!ctx) ctx = new AudioContext();
    return ctx;
  }

  async function ready() {
    const c = context();
    if (c.state !== 'running') {
      await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, RESUME_TIMEOUT_MS))]);
    }
    return c.state === 'running';
  }

  function apply(chain, rampTime) {
    if (!state) return;
    const knobs = resolveKnobs(state.preset, state.overrides[state.preset]);
    chain.setParams(mapParams(knobs, PRESETS[state.preset].character, ctx.sampleRate), rampTime);
    chain.setMix(mixGains(knobs.mix / 100, state.enabled && !state.bypass), rampTime);
  }

  function startTimer() {
    if (!timer) timer = setInterval(tick, TICK_SECONDS * 1000);
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  function release(el, chain) {
    chain.dispose();
    chains.delete(el);
    const source = sources.get(el);
    source.disconnect();
    source.connect(ctx.destination);
  }

  function tick() {
    for (const [el, chain] of chains) {
      if (!el.isConnected && el.paused) {
        release(el, chain);
        continue;
      }
      chain.updateAutoGain(TICK_SECONDS);
    }
    if (chains.size === 0) stopTimer();
  }

  function attach(el) {
    if (chains.has(el)) return chains.get(el);
    const c = context();
    let source = sources.get(el);
    if (!source) {
      source = c.createMediaElementSource(el);
      sources.set(el, source);
    }
    source.disconnect();
    let chain = null;
    try {
      chain = createChain(c, source);
      chain.output.connect(c.destination);
    } catch (err) {
      console.warn('[Analog Warmth] no se pudo crear la cadena; el audio sigue sin procesar', err);
      try {
        chain?.dispose();
      } catch {}
      source.disconnect();
      source.connect(c.destination);
      return null;
    }
    chains.set(el, chain);
    apply(chain, 0);
    chain.setPlaying(!el.paused, 0);
    startTimer();
    return chain;
  }

  return {
    ready,
    attach,
    setState(next) {
      state = next;
      for (const chain of chains.values()) apply(chain, RAMP);
    },
    setPlaying(el, playing) {
      chains.get(el)?.setPlaying(playing);
    },
    levels() {
      let l = 0;
      let r = 0;
      for (const chain of chains.values()) {
        const [a, b] = chain.levels();
        l = Math.max(l, a);
        r = Math.max(r, b);
      }
      return [l, r];
    },
    has: (el) => chains.has(el),
    hasChains: () => chains.size > 0,
  };
}
```

- [x] **Step 6: Commit**

```bash
git add content/capturable.js content/engine.js test/unit/capturable.test.js
git commit -m "feat: add media capture guard and per-tab audio engine"
```

---

### Task 9: Manifest, content script, background e iconos (la extensión funciona sin popup)

**Files:**
- Create: `manifest.json`, `background.js`, `content/content.js`, `content/main.js`, `tools/make-icons.mjs`, `icons/icon-{16,32,48,128}.png` (generados)
- Create (provisional, se reemplaza en la T11): `popup/popup.html`

**Interfaces:**
- Consumes: `api`, `loadState`, `onStateChange` (T2), `captureCheck`, `createEngine` (T8).
- Protocolo con el popup (lo consume la T11):
  - El popup envía `tabs.sendMessage(tabId, { type: 'aw:subscribe' })`. Cada frame responde `{ ok: true }` y abre `runtime.connect({ name: 'aw-meter' })`.
  - Cada frame publica cada 33 ms `{ status: 'processing'|'waiting'|'unsupported'|'none'|'off', host: string, top: boolean, levels: [l, r] }` hasta que el puerto se desconecta.
- Atajo: el comando `toggle-ab` alterna `bypass` en el estado guardado.

- [x] **Step 1: Crear `manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "Analog Warmth",
  "version": "0.1.0",
  "description": "Color analógico (válvulas, cinta, vinilo, consola) para el audio de YouTube y otras páginas.",
  "permissions": ["storage"],
  "background": {
    "service_worker": "background.js",
    "scripts": ["background.js"]
  },
  "action": {
    "default_popup": "popup/popup.html",
    "default_title": "Analog Warmth",
    "default_icon": { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png" }
  },
  "icons": { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" },
  "commands": {
    "toggle-ab": {
      "suggested_key": { "default": "Alt+Shift+A" },
      "description": "Alternar A/B (original / procesado)"
    }
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content/content.js"],
      "run_at": "document_idle",
      "all_frames": true
    }
  ],
  "web_accessible_resources": [
    {
      "resources": ["content/*.js", "content/dsp/*.js", "shared/*.js"],
      "matches": ["<all_urls>"]
    }
  ],
  "browser_specific_settings": {
    "gecko": { "id": "analog-warmth@local", "strict_min_version": "128.0" }
  }
}
```

Nota: Chrome avisa (sin error) de las claves `background.scripts` y `browser_specific_settings`; Firefox ignora `service_worker`. Es lo esperado.

- [x] **Step 2: Crear `background.js`** (script clásico: el atajo alterna `bypass`)

```js
const api = globalThis.browser ?? globalThis.chrome;
const KEY = 'aw:state';

api.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-ab') return;
  const stored = (await api.storage.local.get(KEY))[KEY] ?? {};
  await api.storage.local.set({ [KEY]: { ...stored, bypass: !stored.bypass } });
});
```

- [x] **Step 3: Crear `content/content.js`** (bootstrap clásico)

```js
(() => {
  if (window.__analogWarmthLoaded) return;
  window.__analogWarmthLoaded = true;
  const api = globalThis.browser ?? globalThis.chrome;
  import(api.runtime.getURL('content/main.js')).catch((err) => {
    console.warn('[Analog Warmth] no se pudo cargar', err);
  });
})();
```

- [x] **Step 4: Crear `content/main.js`**

```js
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
```

- [x] **Step 5: Crear `tools/make-icons.mjs`** (codificador PNG sin dependencias: perilla ámbar sobre fondo carbón)

```js
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const outDir = resolve(import.meta.dirname, '..', 'icons');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, pixel) {
  const SS = 4;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
        }
      }
      const o = y * stride + 1 + x * 4;
      raw[o] = a ? Math.round(r / a) : 0;
      raw[o + 1] = a ? Math.round(g / a) : 0;
      raw[o + 2] = a ? Math.round(b / a) : 0;
      raw[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#1c1612');
const AMBER = hex('#f2a33a');
const CREAM = hex('#f3e6cf');

function inRoundRect(u, v, r) {
  const dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0);
  const dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0);
  return dx * dx + dy * dy <= r * r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

const POINTER_ANGLE = (-45 * Math.PI) / 180;
const tipX = 0.5 + 0.24 * Math.sin(POINTER_ANGLE);
const tipY = 0.5 - 0.24 * Math.cos(POINTER_ANGLE);

function pixel(u, v) {
  if (!inRoundRect(u, v, 0.2)) return [0, 0, 0, 0];
  const d = Math.hypot(u - 0.5, v - 0.5);
  if (d <= 0.34) {
    if (distToSegment(u, v, 0.5, 0.5, tipX, tipY) < 0.045) return [...BG, 1];
    return [...AMBER, 1];
  }
  if (d >= 0.37 && d <= 0.41) return [...CREAM, 1];
  return [...BG, 1];
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), png(size, pixel));
  console.log(`icons/icon-${size}.png`);
}
```

- [x] **Step 6: Generar los iconos y revisarlos**

Run: `node tools/make-icons.mjs`
Expected: se imprimen 4 rutas. Abrir `icons/icon-128.png` con la herramienta Read para comprobarlo visualmente: perilla ámbar con aro crema y marca oscura hacia arriba a la izquierda, sobre un cuadrado redondeado oscuro.

- [x] **Step 7: Crear un popup provisional `popup/popup.html`** (para que el manifest sea válido; la T11 lo reemplaza)

```html
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Analog Warmth</title></head>
<body style="width:240px;font:13px system-ui;padding:12px">Analog Warmth — interfaz en construcción.</body></html>
```

- [ ] **Step 8: Prueba manual en el navegador (sin popup; preset por defecto Tube, encendido)**

1. Chrome: `chrome://extensions` → Modo desarrollador → "Cargar descomprimida" → carpeta del proyecto. Firefox: `about:debugging#/runtime/this-firefox` → "Cargar complemento temporal" → `manifest.json`. En Firefox, si en `about:addons` → Analog Warmth → Permisos aparece desactivado "Acceder a tus datos de todos los sitios web", activarlo.
2. Abrir un vídeo de YouTube (recargar la pestaña si ya estaba abierta) y reproducirlo.
3. En la consola de la pestaña (contexto del content script "Analog Warmth" en Chrome) no deben aparecer advertencias `[Analog Warmth]`.
4. Escuchar: el sonido debe ser algo más cálido y redondo, sin cortes.
5. Pulsar `Alt+Shift+A` varias veces: debe alternar entre original y procesado sin clics y con un volumen parecido (la compensación tarda unos segundos en asentarse).
6. Pasar al siguiente vídeo sin recargar: el procesado continúa.
7. Si aparece "suspendido" (pestaña abierta en segundo plano), hacer clic en la página y comprobar que el procesado arranca.

Expected: los 7 puntos se cumplen. Si alguno falla, depurar con superpowers:systematic-debugging antes de continuar.

- [x] **Step 9: Ejecutar los tests unitarios**

Run: `npm test`
Expected: PASS

- [x] **Step 10: Commit**

```bash
git add manifest.json background.js content/content.js content/main.js tools/make-icons.mjs icons popup/popup.html
git commit -m "feat: wire content script, background shortcut and icons"
```

---

### Task 10: Lógica pura del popup (perillas, vúmetro y estado)

**Files:**
- Create: `popup/components/knob-math.js`, `popup/components/vu-math.js`, `popup/status.js`
- Test: `test/unit/knob-math.test.js`, `test/unit/vu-math.test.js`, `test/unit/status.test.js`

**Interfaces:**
- Consumes: `clampKnob`, `getKnobDef` (T1).
- Produces: `DRAG_PIXELS = 200`, `dragValue(start, deltaY, def, fine?)`, `coarseStep(def)`, `keyValue(value, key, def, fine?) → number|null`, `valueToAngle(value, def) → deg`, `formatValue(value, def) → string`.
- Produces: `VU_REF_DBFS = -18`, `rmsToVu(rms) → [-20, 3]`, `vuToPosition(vu) → [0, 1]`, `vuStep(prev, target, dt, tau = 0.1)`.
- Produces: `STATUS_TEXT`, `aggregateStatus(frames, {inaccessible}) → {status, host}`, `aggregateLevels(frames) → [l, r]`, `statusLine({status, host}) → string`.

- [x] **Step 1: Escribir los tests que fallan**

`test/unit/knob-math.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getKnobDef } from '../../shared/presets.js';
import { dragValue, coarseStep, keyValue, valueToAngle, formatValue } from '../../popup/components/knob-math.js';

const drive = getKnobDef('drive');
const bright = getKnobDef('bright');
const output = getKnobDef('output');

test('dragging up increases; 200 px covers the full range; shift is 10x finer', () => {
  assert.equal(dragValue(50, -100, drive), 100);
  assert.equal(dragValue(50, 100, drive), 0);
  assert.equal(dragValue(50, -100, drive, true), 55);
  assert.equal(dragValue(0, 10, output), -1);
});

test('coarse steps', () => {
  assert.equal(coarseStep(drive), 2);
  assert.equal(coarseStep(bright), 4);
  assert.equal(coarseStep(output), 0.5);
});

test('keyboard values', () => {
  assert.equal(keyValue(50, 'ArrowUp', drive), 52);
  assert.equal(keyValue(50, 'ArrowRight', drive, true), 51);
  assert.equal(keyValue(50, 'ArrowDown', drive), 48);
  assert.equal(keyValue(50, 'PageUp', drive), 60);
  assert.equal(keyValue(99, 'PageUp', drive), 100);
  assert.equal(keyValue(50, 'Home', drive), 0);
  assert.equal(keyValue(50, 'End', bright), 100);
  assert.equal(keyValue(50, 'a', drive), null);
});

test('angles span -135..135', () => {
  assert.equal(valueToAngle(0, drive), -135);
  assert.equal(valueToAngle(100, drive), 135);
  assert.equal(valueToAngle(0, bright), 0);
});

test('formatting', () => {
  assert.equal(formatValue(45, drive), '45%');
  assert.equal(formatValue(-15, bright), '-15');
  assert.equal(formatValue(15, bright), '+15');
  assert.equal(formatValue(-3, output), '-3.0 dB');
  assert.equal(formatValue(2.5, output), '+2.5 dB');
  assert.equal(formatValue(0, output), '0.0 dB');
});
```

`test/unit/vu-math.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VU_REF_DBFS, rmsToVu, vuToPosition, vuStep } from '../../popup/components/vu-math.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('rmsToVu references -18 dBFS and clamps', () => {
  assert.equal(VU_REF_DBFS, -18);
  near(rmsToVu(10 ** (-18 / 20)), 0);
  assert.equal(rmsToVu(0), -20);
  assert.equal(rmsToVu(1), 3);
});

test('vuToPosition follows the voltage-linear VU scale', () => {
  near(vuToPosition(-20), 0);
  near(vuToPosition(3), 1);
  near(vuToPosition(0), 0.6857);
});

test('vuStep integrates with tau', () => {
  near(vuStep(0, 1, 0.1, 0.1), 1 - Math.exp(-1));
  assert.equal(vuStep(0.5, 0.5, 0.1), 0.5);
});
```

`test/unit/status.test.js`:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_TEXT, aggregateStatus, aggregateLevels, statusLine } from '../../popup/status.js';

test('inaccessible and connecting', () => {
  assert.deepEqual(aggregateStatus([], { inaccessible: true }), { status: 'inaccessible', host: '' });
  assert.deepEqual(aggregateStatus([]), { status: 'connecting', host: '' });
});

test('most important frame status wins; host comes from the top frame', () => {
  const frames = [
    { status: 'none', host: 'www.example.com', top: true },
    { status: 'processing', host: 'www.youtube.com', top: false },
  ];
  assert.deepEqual(aggregateStatus(frames), { status: 'processing', host: 'example.com' });
  assert.equal(aggregateStatus([{ status: 'weird', host: 'a' }, { status: 'off', host: 'a' }]).status, 'off');
  assert.equal(aggregateStatus([{ status: 'unsupported', host: 'a' }, { status: 'waiting', host: 'a' }]).status, 'waiting');
});

test('levels are the per-channel max', () => {
  assert.deepEqual(aggregateLevels([{ levels: [0.1, 0.4] }, { levels: [0.3, 0.2] }, {}]), [0.3, 0.4]);
  assert.deepEqual(aggregateLevels([]), [0, 0]);
});

test('status line', () => {
  assert.equal(statusLine({ status: 'processing', host: 'youtube.com' }), `${STATUS_TEXT.processing} · youtube.com`);
  assert.equal(statusLine({ status: 'off', host: 'youtube.com' }), STATUS_TEXT.off);
  assert.equal(statusLine({ status: 'connecting', host: '' }), STATUS_TEXT.connecting);
});
```

- [x] **Step 2: Ejecutar los tests y comprobar que fallan**

Run: `node --test test/unit/knob-math.test.js test/unit/vu-math.test.js test/unit/status.test.js`
Expected: FAIL con `Cannot find module`

- [x] **Step 3: Implementar `popup/components/knob-math.js`**

```js
import { clampKnob } from '../../shared/presets.js';

export const DRAG_PIXELS = 200;

export function dragValue(start, deltaY, def, fine = false) {
  const pixels = fine ? DRAG_PIXELS * 10 : DRAG_PIXELS;
  return clampKnob(def.id, start - (deltaY * (def.max - def.min)) / pixels);
}

export function coarseStep(def) {
  return Math.max(def.step, Math.round((def.max - def.min) / 50 / def.step) * def.step);
}

export function keyValue(value, key, def, fine = false) {
  const step = fine ? def.step : coarseStep(def);
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return clampKnob(def.id, value + step);
    case 'ArrowDown':
    case 'ArrowLeft':
      return clampKnob(def.id, value - step);
    case 'PageUp':
      return clampKnob(def.id, value + step * 5);
    case 'PageDown':
      return clampKnob(def.id, value - step * 5);
    case 'Home':
      return def.min;
    case 'End':
      return def.max;
    default:
      return null;
  }
}

export function valueToAngle(value, def) {
  return -135 + (270 * (value - def.min)) / (def.max - def.min);
}

export function formatValue(value, def) {
  const sign = value > 0 && def.min < 0 ? '+' : '';
  if (def.unit === 'dB') return `${sign}${value.toFixed(1)} dB`;
  if (def.unit === '%') return `${value}%`;
  return `${sign}${value}`;
}
```

- [x] **Step 4: Implementar `popup/components/vu-math.js`**

```js
export const VU_REF_DBFS = -18;

export function rmsToVu(rms) {
  const db = 20 * Math.log10(Math.max(rms, 1e-9));
  return Math.min(3, Math.max(-20, db - VU_REF_DBFS));
}

// Classic VU scales are roughly linear in voltage: -20 VU at the left stop, +3 at the right.
export function vuToPosition(vu) {
  return (10 ** (vu / 20) - 0.1) / (10 ** (3 / 20) - 0.1);
}

export function vuStep(prev, target, dt, tau = 0.1) {
  return prev + (target - prev) * (1 - Math.exp(-dt / tau));
}
```

- [x] **Step 5: Implementar `popup/status.js`**

```js
const PRIORITY = ['processing', 'waiting', 'unsupported', 'none', 'off'];
const rank = (s) => {
  const i = PRIORITY.indexOf(s);
  return i < 0 ? PRIORITY.length : i;
};

export const STATUS_TEXT = Object.freeze({
  processing: 'Procesando',
  waiting: 'Haz clic en la página para activar',
  unsupported: 'No compatible en esta página',
  none: 'Sin audio detectado',
  off: 'Apagado',
  inaccessible: 'Página no accesible · recarga la pestaña',
  connecting: 'Conectando…',
});

export function aggregateStatus(frames, { inaccessible = false } = {}) {
  if (inaccessible) return { status: 'inaccessible', host: '' };
  if (frames.length === 0) return { status: 'connecting', host: '' };
  const best = frames.reduce((a, b) => (rank(b.status) < rank(a.status) ? b : a));
  const top = frames.find((f) => f.top) ?? best;
  return { status: best.status, host: (top.host ?? '').replace(/^www\./, '') };
}

export function aggregateLevels(frames) {
  let l = 0;
  let r = 0;
  for (const f of frames) {
    const [a = 0, b = 0] = f.levels ?? [];
    l = Math.max(l, a);
    r = Math.max(r, b);
  }
  return [l, r];
}

const WITH_HOST = ['processing', 'waiting', 'unsupported', 'none'];

export function statusLine({ status, host }) {
  const text = STATUS_TEXT[status] ?? status;
  return host && WITH_HOST.includes(status) ? `${text} · ${host}` : text;
}
```

- [x] **Step 6: Ejecutar los tests y comprobar que pasan**

Run: `npm test`
Expected: PASS

- [x] **Step 7: Commit**

```bash
git add popup/components/knob-math.js popup/components/vu-math.js popup/status.js test/unit/knob-math.test.js test/unit/vu-math.test.js test/unit/status.test.js
git commit -m "feat: add popup knob, VU and status logic"
```

---

### Task 11: Popup hi-fi con microtemas

**Files:**
- Create: `popup/fonts/` (Fraunces 700, Fraunces 600 italic, IBM Plex Mono 500 + `OFL-*.txt`), `popup/popup.css`, `popup/popup.js`, `popup/components/knob.js`, `popup/components/selector.js`, `popup/components/vumeter.js`, `popup/components/deco.js`
- Modify: `popup/popup.html` (reemplazo completo del provisional de la T9)

**Interfaces:**
- Consumes: todo lo de T1, T2 y T10; el protocolo de puertos de T9.
- Produces: `createKnob(def, {onInput, onReset}) → {el, setValue(v), setModified(bool)}` (`setValue` se ignora mientras se arrastra), `createSelector(container, [{id,label}], onChange) → {setValue(id)}`, `createVuMeter(canvas, channel) → {refresh(off), update(rms, dt)}`, `createDeco(root) → {setWow(v), update(l, r, dt, active)}`.

- [x] **Step 1: Descargar las fuentes (OFL) y sus licencias**

```bash
mkdir -p popup/fonts
curl -fsSL -o popup/fonts/fraunces-700.woff2 https://cdn.jsdelivr.net/fontsource/fonts/fraunces@latest/latin-700-normal.woff2
curl -fsSL -o popup/fonts/fraunces-600-italic.woff2 https://cdn.jsdelivr.net/fontsource/fonts/fraunces@latest/latin-600-italic.woff2
curl -fsSL -o popup/fonts/ibm-plex-mono-500.woff2 https://cdn.jsdelivr.net/fontsource/fonts/ibm-plex-mono@latest/latin-500-normal.woff2
curl -fsSL -o popup/fonts/OFL-Fraunces.txt https://raw.githubusercontent.com/google/fonts/main/ofl/fraunces/OFL.txt
curl -fsSL -o popup/fonts/OFL-IBMPlexMono.txt https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/OFL.txt
head -c 4 popup/fonts/*.woff2 | cat -v
```
Expected: cada `.woff2` empieza por `wOF2` y pesa más de 10 KB; los `.txt` contienen "SIL OPEN FONT LICENSE". Si alguna descarga falla, continuar: el CSS tiene alternativas del sistema (Georgia y Consolas). Anotarlo en el commit.

- [x] **Step 2: Reemplazar `popup/popup.html`**

```html
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Analog Warmth</title>
  <link rel="stylesheet" href="popup.css">
</head>
<body data-preset="tube">
  <div class="unit">
    <div class="cheek" aria-hidden="true"></div>
    <main class="faceplate">
      <header class="brand-row">
        <h1 class="brand">Analog <em>Warmth</em></h1>
        <button id="power" class="power" type="button" role="switch" aria-checked="true">
          <span class="pilot" aria-hidden="true"></span>POWER
        </button>
      </header>

      <section class="meters" aria-label="Vúmetros">
        <div class="meter"><canvas id="vu-l"></canvas></div>
        <div id="deco" class="deco" aria-hidden="true">
          <svg class="deco-tube" viewBox="0 0 40 70" width="40" height="70">
            <defs>
              <radialGradient id="tube-glow" cx="50%" cy="58%" r="48%">
                <stop offset="0" style="stop-color: var(--glow); stop-opacity: .95"/>
                <stop offset="1" style="stop-color: var(--glow); stop-opacity: 0"/>
              </radialGradient>
            </defs>
            <path d="M8 58 V20 a12 12 0 0 1 24 0 V58 Z" fill="rgba(255,240,220,.16)" stroke="rgba(40,25,15,.55)"/>
            <ellipse class="filament" cx="20" cy="38" rx="11" ry="17" fill="url(#tube-glow)"/>
            <rect x="13" y="24" width="14" height="26" rx="1.5" fill="none" stroke="rgba(40,25,15,.6)"/>
            <line class="filament" x1="20" y1="28" x2="20" y2="46" style="stroke: var(--glow)" stroke-width="1.4"/>
            <rect x="6" y="58" width="28" height="9" rx="2" fill="#1d1611"/>
          </svg>
          <svg class="deco-tape" viewBox="0 0 52 34" width="52" height="34">
            <rect x="1" y="1" width="50" height="32" rx="3" fill="rgba(28,20,14,.88)" stroke="rgba(0,0,0,.6)"/>
            <rect x="5" y="4" width="42" height="7" rx="1" style="fill: var(--accent)"/>
            <rect x="9" y="14" width="34" height="14" rx="7" fill="rgba(255,226,180,.22)"/>
            <g data-reel data-cx="17" data-cy="21">
              <circle cx="17" cy="21" r="5" fill="#f3e6cf"/>
              <path d="M17 17v8M13 21h8" stroke="#1d1611" stroke-width="1.3"/>
            </g>
            <g data-reel data-cx="35" data-cy="21">
              <circle cx="35" cy="21" r="5" fill="#f3e6cf"/>
              <path d="M35 17v8M31 21h8" stroke="#1d1611" stroke-width="1.3"/>
            </g>
          </svg>
          <svg class="deco-vinyl" viewBox="0 0 56 56" width="54" height="54">
            <g data-record>
              <circle cx="28" cy="28" r="27" fill="#120d0a"/>
              <circle cx="28" cy="28" r="23" fill="none" stroke="rgba(255,255,255,.07)"/>
              <circle cx="28" cy="28" r="19" fill="none" stroke="rgba(255,255,255,.06)"/>
              <circle cx="28" cy="28" r="15" fill="none" stroke="rgba(255,255,255,.07)"/>
              <circle cx="28" cy="28" r="9" style="fill: var(--accent)"/>
              <path d="M28 21 a7 7 0 0 1 6 3.5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2"/>
              <circle cx="28" cy="28" r="1.4" fill="#e6dccb"/>
            </g>
            <path d="M8 18 A23 23 0 0 1 22 6" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="3"/>
          </svg>
          <div class="deco-console"><div class="led-col" data-leds></div><div class="led-col" data-leds></div></div>
        </div>
        <div class="meter"><canvas id="vu-r"></canvas></div>
      </section>

      <section id="selector" aria-label="Preset"></section>

      <div class="preset-row">
        <p class="preset-name"><span id="preset-name"></span> <span id="modified" hidden>(modificado)</span></p>
        <button id="reset" class="reset" type="button">RESET</button>
      </div>

      <section id="knobs" class="knobs" aria-label="Controles"></section>

      <footer class="footer">
        <button id="monitor" class="monitor" type="button" aria-pressed="false"
                title="Mantén pulsado para oír el original · clic para fijarlo">
          <span class="m-source">SOURCE</span><span class="m-tape">TAPE MONITOR</span>
        </button>
        <p id="status" class="status" data-status="connecting" role="status">
          <span class="status-dot" aria-hidden="true"></span><span id="status-text">Conectando…</span>
        </p>
      </footer>
    </main>
    <div class="cheek" aria-hidden="true"></div>
  </div>
  <div class="grain" aria-hidden="true"></div>
  <script type="module" src="popup.js"></script>
</body>
</html>
```

- [x] **Step 3: Crear `popup/popup.css`**

```css
@font-face { font-family: 'Fraunces'; src: url('fonts/fraunces-700.woff2') format('woff2'); font-weight: 700; font-style: normal; }
@font-face { font-family: 'Fraunces'; src: url('fonts/fraunces-600-italic.woff2') format('woff2'); font-weight: 600; font-style: italic; }
@font-face { font-family: 'Plex Mono'; src: url('fonts/ibm-plex-mono-500.woff2') format('woff2'); font-weight: 500; }

:root {
  --walnut-1: #5a3219; --walnut-2: #3a1d0c; --walnut-3: #24110a;
  --plate-hi: #e6dccb; --plate-lo: #bfb19a;
  --ink: #241a12; --ink-soft: #5b4b3c;
  --cream: #f3e6cf; --orange: #e0582a; --amber: #f2a33a;
  --glow: #ffae4a; --accent: #e0582a;
  --meter-face-1: #ffd27e; --meter-face-2: #ee8a2c;
  --meter-ink: #2a1a0e; --meter-red: #c8331d; --needle: #1b120c;
  --display: 'Fraunces', Georgia, serif;
  --mono: 'Plex Mono', Consolas, monospace;
}
body[data-preset="tape"] { --glow: #ffc861; --accent: #d8352a; --meter-face-1: #ffe2a0; --meter-face-2: #f4a944; }
body[data-preset="vinyl"] { --glow: #f5dcae; --accent: #e0582a; --meter-face-1: #fbeed2; --meter-face-2: #e9c995; }
body[data-preset="console"] { --glow: #e4ece6; --accent: #4fc364; --meter-face-1: #f4f6f1; --meter-face-2: #c9d2cb; --meter-red: #d23a2a; }

* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  width: 360px;
  background: var(--walnut-3);
  color: var(--ink);
  font: 500 11px/1.2 var(--mono);
  -webkit-font-smoothing: antialiased;
  user-select: none;
}
button { font: inherit; color: inherit; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.unit { display: grid; grid-template-columns: 14px 1fr 14px; }
.cheek {
  background:
    repeating-linear-gradient(92deg, rgba(0,0,0,.18) 0 1px, transparent 1px 4px),
    repeating-linear-gradient(88deg, rgba(255,200,150,.06) 0 2px, transparent 2px 7px),
    linear-gradient(90deg, var(--walnut-2), var(--walnut-1) 45%, var(--walnut-2));
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.4);
}
.faceplate {
  display: flex; flex-direction: column; gap: 10px;
  padding: 12px 14px 10px;
  background:
    repeating-linear-gradient(0deg, rgba(255,255,255,.08) 0 1px, rgba(0,0,0,.035) 1px 2px),
    linear-gradient(180deg, var(--plate-hi), var(--plate-lo));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.6), inset 0 -2px 0 rgba(0,0,0,.25);
}

.brand-row { display: flex; align-items: center; justify-content: space-between; }
.brand { margin: 0; font: 700 21px/1 var(--display); letter-spacing: .01em; color: var(--ink); }
.brand em { font-style: italic; font-weight: 600; color: var(--orange); }
.power {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 8px; border: 1px solid rgba(0,0,0,.35); border-radius: 3px;
  font-size: 10px; letter-spacing: .14em; cursor: pointer;
  background: linear-gradient(#f4ecdf, #cfc2ac);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.6), 0 1px 2px rgba(0,0,0,.25);
}
.power:active { transform: translateY(1px); }
.pilot { width: 8px; height: 8px; border-radius: 50%; background: #5a1a10; box-shadow: inset 0 1px 1px rgba(0,0,0,.6); transition: background .2s, box-shadow .2s; }
.power[aria-checked="true"] .pilot { background: #ff3b1f; box-shadow: 0 0 6px 2px rgba(255,70,30,.7), inset 0 -1px 1px rgba(0,0,0,.3); }

.meters { display: grid; grid-template-columns: 1fr 56px 1fr; gap: 8px; align-items: center; }
.meter {
  position: relative; height: 76px; padding: 3px; border-radius: 4px;
  background: linear-gradient(#2a211a, #120d0a);
  box-shadow: inset 0 1px 3px rgba(0,0,0,.8), 0 1px 0 rgba(255,255,255,.5);
}
.meter canvas { display: block; width: 100%; height: 100%; border-radius: 2px; }
.meter::after {
  content: ''; position: absolute; inset: 3px; border-radius: 2px; pointer-events: none;
  box-shadow: inset 0 0 18px 2px color-mix(in srgb, var(--glow) 55%, transparent);
}
body.is-off .meter::after { box-shadow: none; }

.deco { height: 76px; display: grid; place-items: center; }
.deco > * { display: none; }
body[data-preset="tube"] .deco-tube,
body[data-preset="tape"] .deco-tape,
body[data-preset="vinyl"] .deco-vinyl { display: block; }
body[data-preset="console"] .deco-console { display: flex; }
.filament { animation: flicker 3.2s ease-in-out infinite; }
@keyframes flicker { 0%, 100% { opacity: .85; } 45% { opacity: 1; } 52% { opacity: .78; } 60% { opacity: .95; } }
body.is-off .filament { opacity: .15; animation: none; }
.deco-console { gap: 6px; padding: 5px 7px; border-radius: 3px; background: #15100c; box-shadow: inset 0 1px 3px rgba(0,0,0,.8); }
.led-col { display: flex; flex-direction: column; gap: 2px; }
.led { width: 10px; height: 4px; border-radius: 1px; background: #1f3322; }
.led.on { background: #5ad16a; box-shadow: 0 0 4px #5ad16a; }
.led-amber { background: #3a2e12; }
.led-amber.on { background: #f2b33a; box-shadow: 0 0 4px #f2b33a; }
.led-red { background: #3a1712; }
.led-red.on { background: #ff4a2a; box-shadow: 0 0 4px #ff4a2a; }

.selector {
  display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 4px;
  background: rgba(0,0,0,.05); box-shadow: inset 0 1px 2px rgba(0,0,0,.18);
}
.selector-knob {
  --sel-angle: -60deg;
  position: relative; flex: none; width: 34px; height: 34px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #4a3d33, #1d1611 60%, #0f0b08);
  box-shadow: 0 2px 3px rgba(0,0,0,.5), 0 0 0 2px #a79a86, 0 0 0 3px rgba(0,0,0,.35);
  transform: rotate(var(--sel-angle));
  transition: transform .28s cubic-bezier(.34, 1.4, .5, 1);
}
.selector-options { display: flex; flex: 1; justify-content: space-between; }
.sel-opt {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 2px 4px; border: 0; background: none; cursor: pointer;
  font-size: 10px; letter-spacing: .14em; color: var(--ink-soft);
}
.sel-opt .lamp { width: 6px; height: 6px; border-radius: 50%; background: rgba(0,0,0,.25); transition: background .2s, box-shadow .2s; }
.sel-opt[aria-checked="true"] { color: var(--ink); }
.sel-opt[aria-checked="true"] .lamp { background: var(--accent); box-shadow: 0 0 6px var(--accent); }

.preset-row { display: flex; align-items: baseline; justify-content: space-between; }
.preset-name { margin: 0; font: 700 15px/1 var(--display); }
#modified { font: italic 600 12px var(--display); color: var(--accent); }
.reset {
  padding: 4px 6px; border: 1px solid rgba(0,0,0,.3); border-radius: 3px; background: none;
  font-size: 9px; letter-spacing: .14em; cursor: pointer;
}
.reset:disabled { opacity: .35; cursor: default; }

.knobs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 4px; }
.knob { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.knob-dial { --angle: 0deg; position: relative; width: 46px; height: 46px; border-radius: 50%; cursor: ns-resize; touch-action: none; }
.knob-dial:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.knob-ticks { position: absolute; inset: 0; stroke: var(--ink-soft); stroke-width: 1.2; stroke-linecap: round; }
.knob-cap {
  position: absolute; inset: 7px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #4a3d33, #1d1611 60%, #0f0b08);
  box-shadow: 0 2px 3px rgba(0,0,0,.5), 0 0 0 2px #a79a86, 0 0 0 3px rgba(0,0,0,.35), inset 0 1px 1px rgba(255,255,255,.15);
  transform: rotate(var(--angle));
}
.knob-pointer { position: absolute; left: 50%; top: 4px; width: 2px; height: 9px; margin-left: -1px; border-radius: 1px; background: var(--cream); }
.knob.is-active .knob-cap { box-shadow: 0 2px 3px rgba(0,0,0,.5), 0 0 0 2px var(--accent), 0 0 0 3px rgba(0,0,0,.35), inset 0 1px 1px rgba(255,255,255,.15); }
.knob-label { font-size: 9px; letter-spacing: .16em; }
.knob.is-modified .knob-label::after { content: '•'; margin-left: 2px; color: var(--accent); }
.knob-value { min-height: 10px; font-size: 10px; color: var(--ink-soft); font-variant-numeric: tabular-nums; }

.footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 6px; border-top: 1px solid rgba(0,0,0,.15); }
.monitor {
  position: relative; display: inline-grid; grid-template-columns: auto auto; padding: 3px; border: 0; border-radius: 4px;
  background: linear-gradient(#1d1611, #2c231c); box-shadow: inset 0 1px 3px rgba(0,0,0,.7);
  font-size: 9px; letter-spacing: .12em; cursor: pointer; touch-action: none;
}
.monitor::before {
  content: ''; position: absolute; top: 3px; bottom: 3px; left: var(--lever-x, 3px); width: var(--lever-w, 50%); border-radius: 3px;
  background: linear-gradient(#f4ecdf, #c8baa2); box-shadow: 0 1px 2px rgba(0,0,0,.5);
  transition: left .14s cubic-bezier(.3, .7, .4, 1), width .14s cubic-bezier(.3, .7, .4, 1);
}
.monitor span { position: relative; z-index: 1; padding: 7px 8px; color: rgba(243,230,207,.45); transition: color .14s; }
.monitor[aria-pressed="true"] .m-source, .monitor[aria-pressed="false"] .m-tape { color: var(--ink); }
.status { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 9.5px; color: var(--ink-soft); text-align: right; }
.status-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: #8a7d6c; }
.status[data-status="processing"] .status-dot { background: var(--accent); box-shadow: 0 0 5px var(--accent); }
.status[data-status="waiting"] .status-dot { background: var(--amber); }
.status[data-status="unsupported"] .status-dot,
.status[data-status="inaccessible"] .status-dot { background: #c8331d; }

body.is-off .knobs, body.is-off .selector, body.is-off .preset-row { opacity: .55; filter: saturate(.6); }

.grain {
  position: fixed; inset: 0; z-index: 10; pointer-events: none; opacity: .16; mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .1  0 0 0 0 .07  0 0 0 0 .04  0 0 0 .9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
body::after {
  content: ''; position: fixed; inset: 0; z-index: 9; pointer-events: none;
  background: radial-gradient(ellipse at 50% 40%, transparent 55%, rgba(60,25,5,.28) 100%);
}

@media (prefers-reduced-motion: reduce) {
  .filament { animation: none; }
  .selector-knob, .monitor::before, .monitor span, .pilot, .sel-opt .lamp { transition: none; }
}
```

La posición y el ancho de la palanca del monitor (`--lever-x`, `--lever-w`) los fija `popup.js` (Step 8), porque las dos etiquetas tienen anchos distintos.

- [x] **Step 4: Crear `popup/components/knob.js`**

```js
import { dragValue, formatValue, keyValue, valueToAngle } from './knob-math.js';

const TICKS = 11;

function tickRing() {
  const lines = [];
  for (let i = 0; i < TICKS; i++) {
    const a = ((-135 + (270 * i) / (TICKS - 1)) * Math.PI) / 180;
    const p = (r) => [(23 + r * Math.sin(a)).toFixed(2), (23 - r * Math.cos(a)).toFixed(2)];
    const [x1, y1] = p(19);
    const [x2, y2] = p(22);
    lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  return `<svg class="knob-ticks" viewBox="0 0 46 46" aria-hidden="true">${lines.join('')}</svg>`;
}

export function createKnob(def, { onInput, onReset }) {
  const el = document.createElement('div');
  el.className = 'knob';
  el.innerHTML = `
    <div class="knob-dial" role="slider" tabindex="0" aria-label="${def.label}" aria-valuemin="${def.min}" aria-valuemax="${def.max}">
      ${tickRing()}<div class="knob-cap"><span class="knob-pointer"></span></div>
    </div>
    <span class="knob-label">${def.label}</span>
    <output class="knob-value"></output>`;
  const dial = el.querySelector('.knob-dial');
  const out = el.querySelector('.knob-value');
  let value = def.min;
  let drag = null;

  function show(v) {
    value = v;
    const text = formatValue(v, def);
    dial.style.setProperty('--angle', `${valueToAngle(v, def)}deg`);
    dial.setAttribute('aria-valuenow', String(v));
    dial.setAttribute('aria-valuetext', text);
    out.textContent = text;
  }

  function input(v) {
    if (v === null || v === value) return;
    show(v);
    onInput(v);
  }

  dial.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dial.setPointerCapture(e.pointerId);
    drag = { y: e.clientY, start: value, fine: e.shiftKey };
    el.classList.add('is-active');
    dial.focus();
  });
  dial.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (e.shiftKey !== drag.fine) drag = { y: e.clientY, start: value, fine: e.shiftKey };
    input(dragValue(drag.start, e.clientY - drag.y, def, drag.fine));
  });
  const end = () => {
    drag = null;
    el.classList.remove('is-active');
  };
  dial.addEventListener('pointerup', end);
  dial.addEventListener('pointercancel', end);
  dial.addEventListener('wheel', (e) => {
    e.preventDefault();
    input(keyValue(value, e.deltaY < 0 ? 'ArrowUp' : 'ArrowDown', def, e.shiftKey));
  }, { passive: false });
  dial.addEventListener('keydown', (e) => {
    const v = keyValue(value, e.key, def, e.shiftKey);
    if (v === null) return;
    e.preventDefault();
    input(v);
  });
  dial.addEventListener('dblclick', () => onReset());

  return {
    el,
    setValue(v) {
      if (!drag) show(v);
    },
    setModified(on) {
      el.classList.toggle('is-modified', on);
    },
  };
}
```

- [x] **Step 5: Crear `popup/components/selector.js`**

```js
const ANGLES = [-60, -20, 20, 60];

export function createSelector(container, options, onChange) {
  container.classList.add('selector');
  container.innerHTML = `
    <div class="selector-knob" aria-hidden="true"><span class="knob-pointer"></span></div>
    <div class="selector-options" role="radiogroup" aria-label="Preset">
      ${options.map((o) => `<button type="button" class="sel-opt" role="radio" data-id="${o.id}" aria-checked="false" tabindex="-1"><span class="lamp"></span>${o.label}</button>`).join('')}
    </div>`;
  const knob = container.querySelector('.selector-knob');
  const group = container.querySelector('.selector-options');
  const buttons = [...container.querySelectorAll('.sel-opt')];
  let current = options[0].id;

  for (const b of buttons) b.addEventListener('click', () => onChange(b.dataset.id));
  group.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.id === current);
    const next = options[(i + dir + options.length) % options.length].id;
    onChange(next);
    buttons.find((b) => b.dataset.id === next).focus();
  });

  return {
    setValue(id) {
      current = id;
      const i = options.findIndex((o) => o.id === id);
      knob.style.setProperty('--sel-angle', `${ANGLES[i]}deg`);
      for (const b of buttons) {
        const on = b.dataset.id === id;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
    },
  };
}
```

- [x] **Step 6: Crear `popup/components/vumeter.js`**

```js
import { rmsToVu, vuStep, vuToPosition } from './vu-math.js';

const MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
const LABELS = new Map([[-20, '20'], [-10, '10'], [-7, '7'], [-5, '5'], [-3, '3'], [0, '0'], [3, '3']]);
const SPAN_DEG = 42;

export function createVuMeter(canvas, channel) {
  const g = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  let face = null;
  let needle = '#000';
  let pos = 0;
  let W = 0;
  let H = 0;

  const geom = () => ({ px: W / 2, py: H * 1.32, r: H * 1.02 });
  const angle = (p) => ((-SPAN_DEG + 2 * SPAN_DEG * p) * Math.PI) / 180;
  const point = (a, radius, { px, py }) => [px + radius * Math.sin(a), py - radius * Math.cos(a)];

  function draw() {
    if (!face) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(face, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gm = geom();
    const [x, y] = point(angle(pos), gm.r + 4, gm);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,.18)';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(gm.px + 1.5, gm.py); g.lineTo(x + 1.5, y + 1); g.stroke();
    g.strokeStyle = needle;
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(gm.px, gm.py); g.lineTo(x, y); g.stroke();
    g.fillStyle = 'rgba(20,14,10,.9)';
    g.fillRect(W / 2 - 12, H - 6, 24, 6);
  }

  function refresh(off) {
    const rect = canvas.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    face = document.createElement('canvas');
    face.width = canvas.width;
    face.height = canvas.height;
    const f = face.getContext('2d');
    f.scale(dpr, dpr);
    const cs = getComputedStyle(document.body);
    const v = (name) => cs.getPropertyValue(name).trim();
    const ink = v('--meter-ink');
    const red = v('--meter-red');
    needle = v('--needle');

    const bg = f.createRadialGradient(W / 2, H * 0.75, 4, W / 2, H * 0.75, W * 0.75);
    bg.addColorStop(0, v('--meter-face-1'));
    bg.addColorStop(1, v('--meter-face-2'));
    f.fillStyle = bg;
    f.fillRect(0, 0, W, H);

    const gm = geom();
    const zero = angle(vuToPosition(0));
    f.lineWidth = 1;
    f.strokeStyle = ink;
    f.beginPath(); f.arc(gm.px, gm.py, gm.r, angle(0) - Math.PI / 2, zero - Math.PI / 2); f.stroke();
    f.lineWidth = 3;
    f.strokeStyle = red;
    f.beginPath(); f.arc(gm.px, gm.py, gm.r + 1, zero - Math.PI / 2, angle(1) - Math.PI / 2); f.stroke();

    f.textAlign = 'center';
    f.textBaseline = 'middle';
    f.font = `500 7px ${v('--mono')}`;
    for (const m of MARKS) {
      const a = angle(vuToPosition(m));
      const major = LABELS.has(m);
      f.strokeStyle = m > 0 ? red : ink;
      f.lineWidth = major ? 1.2 : 0.8;
      const [x1, y1] = point(a, gm.r - (major ? 5 : 3), gm);
      const [x2, y2] = point(a, gm.r + 2, gm);
      f.beginPath(); f.moveTo(x1, y1); f.lineTo(x2, y2); f.stroke();
      if (major) {
        f.fillStyle = m > 0 ? red : ink;
        const [tx, ty] = point(a, gm.r + 8, gm);
        f.fillText(LABELS.get(m), tx, ty);
      }
    }
    f.fillStyle = ink;
    f.font = `italic 600 13px ${v('--display')}`;
    f.fillText('VU', W / 2, H * 0.66);
    f.textAlign = 'left';
    f.font = `500 7px ${v('--mono')}`;
    f.fillText(channel, 5, H - 7);
    if (off) {
      f.fillStyle = 'rgba(18,12,8,.6)';
      f.fillRect(0, 0, W, H);
    }
    draw();
  }

  return {
    refresh,
    update(rms, dt) {
      pos = vuStep(pos, vuToPosition(rmsToVu(rms)), dt);
      draw();
    },
  };
}
```

- [x] **Step 7: Crear `popup/components/deco.js`**

```js
import { rmsToVu, vuToPosition } from './vu-math.js';

const LEDS = 10;
const SIGNAL_RMS = 0.003;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function createDeco(root) {
  const reels = [...root.querySelectorAll('[data-reel]')];
  const record = root.querySelector('[data-record]');
  const columns = [...root.querySelectorAll('[data-leds]')].map((col) => {
    for (let i = LEDS - 1; i >= 0; i--) {
      const led = document.createElement('i');
      led.className = `led${i >= 8 ? ' led-red' : i >= 5 ? ' led-amber' : ''}`;
      col.append(led);
    }
    return [...col.children].reverse();
  });
  let wow = 0;
  let t = 0;
  let reelAngle = 0;
  let recordAngle = 0;

  return {
    setWow(v) {
      wow = v / 100;
    },
    update(levelL, levelR, dt, active) {
      t += dt;
      columns.forEach((leds, ch) => {
        const lit = Math.round(vuToPosition(rmsToVu(ch === 0 ? levelL : levelR)) * LEDS);
        leds.forEach((led, i) => led.classList.toggle('on', i < lit));
      });
      if (reducedMotion.matches || !active || Math.max(levelL, levelR) < SIGNAL_RMS) return;
      const wobble = wow * (0.35 * Math.sin(2 * Math.PI * 0.5 * t) + 0.08 * Math.sin(2 * Math.PI * 6 * t));
      reelAngle = (reelAngle + dt * 160 * (1 + wobble)) % 360;
      recordAngle = (recordAngle + dt * 200) % 360;
      for (const r of reels) r.setAttribute('transform', `rotate(${reelAngle.toFixed(1)} ${r.dataset.cx} ${r.dataset.cy})`);
      record?.setAttribute('transform', `rotate(${recordAngle.toFixed(1)} 28 28)`);
    },
  };
}
```

- [x] **Step 8: Crear `popup/popup.js`**

```js
import { api, loadState, onStateChange, saveState } from '../shared/api.js';
import { KNOB_DEFS, PRESET_IDS, PRESETS, isModified, resolveKnobs } from '../shared/presets.js';
import { withKnob, withKnobReset, withPresetReset } from '../shared/state.js';
import { createDeco } from './components/deco.js';
import { createKnob } from './components/knob.js';
import { createSelector } from './components/selector.js';
import { createVuMeter } from './components/vumeter.js';
import { aggregateLevels, aggregateStatus, statusLine } from './status.js';

const $ = (sel) => document.querySelector(sel);
const HOLD_MS = 300;

let state = await loadState();
let saveQueued = false;

function commit(next) {
  state = next;
  render();
  if (saveQueued) return;
  saveQueued = true;
  requestAnimationFrame(() => {
    saveQueued = false;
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
  if (JSON.stringify(next) === JSON.stringify(state)) return;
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
```

- [ ] **Step 9: Prueba manual dentro de la extensión (Chrome y Firefox)**

1. Recargar la extensión. Abrir YouTube, reproducir un vídeo y abrir el popup.
2. Comprobar:
   - El estado muestra "Procesando · youtube.com" y las agujas se mueven con la música.
   - Cambiar de preset cambia el microtema: válvula encendida (Tube), cassette con carretes girando y titubeando al subir WOW (Tape), disco girando (Vinyl), LEDs verde/ámbar/rojo (Console).
   - Perillas: arrastrar en vertical, rueda, flechas (Shift = fino), doble clic para volver al valor del preset, punto ámbar junto a la etiqueta modificada, "(modificado)" y RESET.
   - SOURCE/TAPE MONITOR: clic corto lo fija; mantener pulsado más de 300 ms vuelve al soltar; sin clics audibles.
   - POWER apaga (frontal atenuado, vúmetros oscurecidos, sonido original) y vuelve a encender.
   - Cerrar y reabrir el popup conserva el preset y los ajustes.
   - En `chrome://extensions` u otra página interna el estado dice "Página no accesible · recarga la pestaña".
3. Hacer una captura del popup (Read de la imagen) y compararla con la maqueta del spec §6.

Expected: todo lo anterior se cumple. Ajustar el CSS si algo desborda los 600 px de alto o se ve desalineado.

- [x] **Step 10: Ejecutar los tests unitarios**

Run: `npm test`
Expected: PASS

- [x] **Step 11: Commit**

```bash
git add popup
git commit -m "feat: add hi-fi faceplate popup with per-preset themes"
```

---

### Task 12: README, verificación final y cierre

**Files:**
- Create: `README.md`
- Modify: `CLAUDE.md` (Estado actual), `docs/superpowers/specs/2026-12-01-analog-warmth-design.md` (estado del spec)

- [x] **Step 1: Crear `README.md`**

```markdown
# Analog Warmth

Extensión para Chrome y Firefox que da color analógico (válvulas, cinta, vinilo, consola) al audio de YouTube y de otras páginas con `<video>`/`<audio>`.

## Instalar (modo desarrollo)

**Chrome:** `chrome://extensions` → activar *Modo de desarrollador* → *Cargar descomprimida* → elegir esta carpeta.

**Firefox (128+):** `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal…* → elegir `manifest.json`. Si el audio no se procesa, en `about:addons` → Analog Warmth → *Permisos*, activar el acceso a todos los sitios.

Recarga las pestañas que ya estaban abiertas.

## Uso

- **POWER:** enciende o apaga el procesado.
- **Selector:** TUBE · TAPE · VINYL · CONSOLE.
- **Perillas:** arrastrar en vertical o usar la rueda (Shift = ajuste fino), flechas del teclado, doble clic para volver al valor del preset. RESET restaura el preset entero.
- **SOURCE / TAPE MONITOR:** mantener pulsado para oír el original; clic para fijarlo. Atajo global: `Alt+Shift+A` (configurable en `chrome://extensions/shortcuts` o en `about:addons` → engranaje → *Gestionar atajos*).
- El volumen se iguala solo entre original y procesado (tarda unos segundos), para que la comparación A/B sea justa.

## Desarrollo

- Tests unitarios: `npm test` (Node 22, sin dependencias).
- Harness DSP: `npm run serve` y abrir `http://localhost:8080/test/harness/`.
- Iconos: `npm run icons`.
- Diseño: `docs/superpowers/specs/2026-12-01-analog-warmth-design.md`. Plan: `docs/superpowers/plans/2026-12-01-analog-warmth.md`.

## Limitaciones conocidas

- Medios de otro origen sin CORS no se procesan (la página sigue sonando normal).
- Medios dentro de Shadow DOM no se detectan.
- Si la pestaña no ha recibido ningún clic, el navegador no deja arrancar el audio: el estado dice "Haz clic en la página para activar".
```

- [ ] **Step 2: Verificación completa**

1. `npm test` → PASS.
2. Harness (`npm run serve` + navegador) → `HARNESS PASS`.
3. Lista manual de la Task 9 (Step 8) y de la Task 11 (Step 9) en Chrome **y** Firefox, más:
   - Una página con `<audio>` simple (por ejemplo, Bandcamp) se procesa.
   - Una página con audio de otro origen sin CORS sigue sonando y el estado dice "No compatible en esta página".
   - YouTube: anuncios, minirreproductor y pantalla completa siguen sonando.

Expected: todo correcto. Anotar en `CLAUDE.md` cualquier problema conocido que quede.

- [x] **Step 3: Actualizar `CLAUDE.md` y el estado del spec**

- En `CLAUDE.md`, sección "Estado actual": marcar la ejecución del plan como completada, con la fecha, y poner como siguiente paso las ideas de "Futuro" del spec §8.
- En el spec, cambiar la línea `Estado:` a `Estado: implementado (v1)`.

- [x] **Step 4: Commit**

```bash
git add README.md CLAUDE.md docs/superpowers/specs/2026-12-01-analog-warmth-design.md
git commit -m "docs: add README and mark v1 complete"
```
