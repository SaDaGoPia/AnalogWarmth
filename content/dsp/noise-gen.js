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
