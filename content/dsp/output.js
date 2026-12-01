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
