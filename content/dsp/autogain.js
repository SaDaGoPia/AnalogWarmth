export const AUTOGAIN = Object.freeze({ tau: 3, seedTau: 0.5, seedSeconds: 2, minDb: -18, maxDb: 12, silenceDb: -60 });

export function rms(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

export const toDb = (x) => 20 * Math.log10(Math.max(x, 1e-12));

// Right after a seed (new capture or preset change) converge fast, then settle to the slow tau.
export const autoGainTau = (secondsSinceSeed) => (secondsSinceSeed < AUTOGAIN.seedSeconds ? AUTOGAIN.seedTau : AUTOGAIN.tau);

export function autoGainStep(currentDb, dryRms, wetRms, dt, tau = AUTOGAIN.tau) {
  const dryDb = toDb(dryRms);
  const wetDb = toDb(wetRms);
  if (dryDb < AUTOGAIN.silenceDb || wetDb < AUTOGAIN.silenceDb - 20) return currentDb;
  const target = Math.min(AUTOGAIN.maxDb, Math.max(AUTOGAIN.minDb, dryDb - wetDb));
  const alpha = 1 - Math.exp(-dt / tau);
  return currentDb + (target - currentDb) * alpha;
}
