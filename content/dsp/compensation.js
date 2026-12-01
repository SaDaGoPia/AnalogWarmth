// Starting point for the auto-gain on a new capture or a preset change (dB applied to the wet
// path), so A/B is fair from the first second instead of after the slow convergence. Measured
// with the harness ("Compensación…" check: pink noise at −12 dBFS peak, preset defaults, 48 kHz,
// after the latency alignment and the limiter trim). The harness fails if they drift > 0.5 dB.
export const COMPENSATION_SEED_DB = Object.freeze({
  tube: -4.6,
  tape: -4.0,
  vinyl: -1.7,
  console: -5.1,
});

export const compensationSeed = (preset) => COMPENSATION_SEED_DB[preset] ?? 0;
