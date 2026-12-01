import { createChain, wetLatencySamples } from '../../content/dsp/chain.js';
import { COMPENSATION_SEED_DB } from '../../content/dsp/compensation.js';
import { mapParams, mixGains } from '../../content/dsp/params.js';
import { seededRandom, generatePink } from '../../content/dsp/noise-gen.js';
import { PRESETS, PRESET_IDS, resolveKnobs } from '../../shared/presets.js';
import { toneLevelDb, peak, rmsDb } from './analysis.js';

const SR = 48000;
const RATES = [48000, 44100];
const CLEAN = { wow: 0, noise: 0, glue: 0 };
const FLAT = { drive: 0, warmth: 0, bright: 0, glue: 0, wow: 0, noise: 0, width: 100 };
const OCTAVES = [100, 200, 400, 800, 1600, 3200, 6400, 10000];

const sine = (freq, amp) => (n, sr) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / sr));
const multitone = (freqs, amp) => (n, sr) =>
  Float32Array.from({ length: n }, (_, i) => freqs.reduce((s, f) => s + amp * Math.sin((2 * Math.PI * f * i) / sr + f), 0));
const pink = (amp) => (n) => generatePink(n, seededRandom(3)).map((v) => v * amp);
const tail = (x, sr = SR) => x.subarray(Math.round(sr * 0.25));

// `during(ctx, chain)` may schedule suspensions before rendering starts.
async function render({ preset, knobs = {}, signal, seconds = 1, wetOnly = true, compDb = 0, sr = SR, during }) {
  const ctx = new OfflineAudioContext(2, Math.round(sr * seconds), sr);
  const input = signal(ctx.length, sr);
  const buffer = ctx.createBuffer(2, ctx.length, sr);
  buffer.copyToChannel(input, 0);
  buffer.copyToChannel(input, 1);
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const chain = createChain(ctx, source);
  chain.output.connect(ctx.destination);
  const k = { ...resolveKnobs(preset, {}), ...knobs };
  chain.setParams(mapParams(k, PRESETS[preset].character, sr), 0);
  chain.setMix(wetOnly ? { dry: 0, wet: 1 } : mixGains(k.mix / 100, true), 0);
  chain.setPlaying(true, 0);
  chain.setCompensationDb(compDb);
  during?.(ctx, chain);
  source.start();
  const out = await ctx.startRendering();
  return { input, left: out.getChannelData(0), right: out.getChannelData(1) };
}

function bestLag(y, x, maxLag) {
  let best = 0;
  let bestC = -Infinity;
  for (let lag = 0; lag < maxLag; lag++) {
    let c = 0;
    for (let i = 4000; i < x.length - maxLag; i++) c += y[i + lag] * x[i];
    if (c > bestC) [best, bestC] = [lag, c];
  }
  return best;
}

const fmt = (x) => x.toFixed(2);
const khz = (sr) => `${sr / 1000} kHz`;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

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
  ...RATES.map((sr) => [`Latencia medida del camino procesado = wetLatencySamples (${khz(sr)})`, async () => {
    const r = await render({ preset: 'tape', knobs: FLAT, signal: pink(0.05), sr });
    const lag = bestLag(r.left, r.input, 2000);
    const expected = wetLatencySamples(sr);
    return { pass: lag === expected, info: `medida ${lag} muestras (${fmt((lag / sr) * 1000)} ms) · esperada ${expected}` };
  }]),
  ...RATES.map((sr) => [`Mezcla 0: salida = entrada retrasada la latencia, en muestras enteras (${khz(sr)})`, async () => {
    const r = await render({ preset: 'tape', knobs: { mix: 0 }, signal: pink(0.25), wetOnly: false, sr });
    const delay = wetLatencySamples(sr);
    let maxDiff = 0;
    for (let i = 0; i < r.input.length - delay; i++) maxDiff = Math.max(maxDiff, Math.abs(r.left[i + delay] - r.input[i]));
    return { pass: maxDiff < 1e-4, info: `retardo ${delay} muestras · máx. diferencia ${maxDiff.toExponential(2)}` };
  }]),
  ...RATES.map((sr) => [`Mezcla 50 es plana: sin muescas > 1 dB de 100 Hz a 10 kHz (${khz(sr)})`, async () => {
    const r = await render({ preset: 'tape', knobs: { ...FLAT, mix: 50 }, signal: multitone(OCTAVES, 0.02), wetOnly: false, sr, seconds: 1.5 });
    const levels = OCTAVES.map((f) => toneLevelDb(tail(r.left, sr), f, sr) - toneLevelDb(tail(r.input, sr), f, sr));
    const worst = Math.min(...levels);
    const spread = Math.max(...levels) - worst;
    const info = `${OCTAVES.map((f, i) => `${f} Hz ${fmt(levels[i])}`).join(' · ')} dB (rango ${fmt(spread)})`;
    return { pass: worst >= -1 && spread <= 1, info };
  }]),
  ['Sin NaN con todo al máximo en todos los presets', async () => {
    const bad = [];
    for (const preset of PRESET_IDS) {
      const r = await render({ preset, knobs: { drive: 100, warmth: 100, bright: 100, glue: 100, wow: 100, noise: 100, output: 6 }, signal: pink(0.5) });
      if (!r.left.every(Number.isFinite) || !r.right.every(Number.isFinite)) bad.push(preset);
    }
    return { pass: bad.length === 0, info: bad.length ? `NaN en ${bad.join(', ')}` : 'ok' };
  }],
  // Runs the real auto-gain (chain.updateAutoGain reads the dry/wet taps; a huge dt jumps to
  // each instantaneous target) from 0.5 s to 2.5 s, applies the average, and then checks the
  // level AFTER the whole output stage (limiter + trim) against the input.
  ['Compensación por preset en [−18, +12] dB, nivel igualado tras la salida ±0.5 dB y semilla ±0.5 dB', async () => {
    const notes = [];
    let pass = true;
    for (const preset of PRESET_IDS) {
      const targets = [];
      const during = (ctx, chain) => {
        for (let i = 0; i < 40; i++) {
          ctx.suspend(0.5 + i * 0.05).then(() => {
            targets.push(chain.updateAutoGain(1e6));
            ctx.resume();
          });
        }
        ctx.suspend(2.5).then(() => {
          chain.setCompensationDb(mean(targets));
          ctx.resume();
        });
      };
      const r = await render({ preset, knobs: { noise: 0 }, signal: pink(0.25), seconds: 4, during });
      const comp = mean(targets);
      const from = Math.round(SR * 2.6);
      const err = rmsDb(r.left.subarray(from)) - rmsDb(r.input.subarray(from));
      const seed = COMPENSATION_SEED_DB[preset];
      const ok = comp >= -18 && comp <= 12 && Math.abs(err) <= 0.5 && Math.abs(seed - comp) <= 0.5;
      pass &&= ok;
      notes.push(`${preset} ${fmt(comp)} dB (err ${fmt(err)}, semilla ${fmt(seed)})`);
    }
    return { pass, info: notes.join(' · ') };
  }],
  // Tube → Tape swaps both the curve and the warmth filter type mid-signal. The chain defers the
  // swap with a main-thread timer, so the render is held at T + 30 ms while the timer fires.
  ['Cambio de preset sin clic (Tube → Tape)', async () => {
    const T = 0.5;
    const tapeKnobs = { ...resolveKnobs('tape', {}), ...CLEAN };
    const run = (rampTime) => render({
      preset: 'tube',
      knobs: CLEAN,
      signal: sine(100, 0.5),
      during: (ctx, chain) => {
        ctx.suspend(T).then(() => {
          chain.setParams(mapParams(tapeKnobs, PRESETS.tape.character, SR), rampTime);
          ctx.resume();
        });
        ctx.suspend(T + 0.03).then(() => setTimeout(() => ctx.resume(), 60));
      },
    });
    const clickRatio = (y) => {
      const d2 = (i) => Math.abs(y[i + 1] - 2 * y[i] + y[i - 1]);
      let steady = 0;
      for (let i = Math.round(SR * 0.3); i < Math.round(SR * 0.45); i++) steady = Math.max(steady, d2(i));
      for (let i = Math.round(SR * 0.75); i < Math.round(SR * 0.95); i++) steady = Math.max(steady, d2(i));
      let around = 0;
      for (let i = Math.round(SR * (T - 0.01)); i < Math.round(SR * (T + 0.1)); i++) around = Math.max(around, d2(i));
      return around / steady;
    };
    const ducked = clickRatio((await run(0.02)).left);
    const hard = clickRatio((await run(0)).left);
    // The residual with the fade (~12×) sits where the signal comes back from silence, ~28 dB
    // below the hard swap; the hard swap's step is what clicks.
    return { pass: ducked < 20 && ducked < hard / 10, info: `pico de 2ª diferencia / régimen: con fundido ${fmt(ducked)} · cambio en seco ${fmt(hard)}` };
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
