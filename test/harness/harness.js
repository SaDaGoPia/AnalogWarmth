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
