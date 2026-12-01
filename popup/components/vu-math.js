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
