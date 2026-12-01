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
