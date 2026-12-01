import { dbToGain } from './params.js';
import { ramp } from './ramp.js';

// DynamicsCompressorNode applies its own automatic makeup gain, (1 / gain at 0 dBFS)^0.6.
// For this limiter it is +0.562 dB at 48 kHz and +0.565 dB at 44.1 kHz (measured in Chromium
// with pink noise at −26/−40 dBFS, well below the threshold). It sits after the auto-gain tap,
// so the auto-gain cannot see it: cancel it with a fixed trim.
export const LIMITER_MAKEUP_DB = 0.563;

export function createOutput(ctx) {
  const compensation = new GainNode(ctx);
  const user = new GainNode(ctx);
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -1, knee: 0, ratio: 20, attack: 0.001, release: 0.1 });
  const trim = new GainNode(ctx, { gain: dbToGain(-LIMITER_MAKEUP_DB) });
  compensation.connect(user).connect(limiter).connect(trim);
  return {
    input: compensation,
    output: trim,
    set(p, t) {
      ramp(ctx, user.gain, p.gain, t);
    },
    setCompensationDb(db, t) {
      ramp(ctx, compensation.gain, dbToGain(db), t);
    },
    dispose() {
      for (const n of [compensation, user, limiter, trim]) n.disconnect();
    },
  };
}
