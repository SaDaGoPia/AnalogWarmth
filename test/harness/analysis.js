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
