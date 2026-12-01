import { ramp } from './ramp.js';

export function createTone(ctx) {
  const warmth = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 200 });
  const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 8000 });
  const lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(22000, ctx.sampleRate / 2 - 100), Q: 0.707 });
  warmth.connect(shelf).connect(lowpass);
  return {
    input: warmth,
    output: lowpass,
    set(p, t) {
      if (warmth.type !== p.warmthType) warmth.type = p.warmthType;
      ramp(ctx, warmth.frequency, p.warmthFreq, t);
      ramp(ctx, warmth.Q, p.warmthQ, t);
      ramp(ctx, warmth.gain, p.warmthGainDb, t);
      ramp(ctx, shelf.gain, p.shelfGainDb, t);
      ramp(ctx, lowpass.frequency, p.lowpassHz, t);
    },
    dispose() {
      for (const n of [warmth, shelf, lowpass]) n.disconnect();
    },
  };
}
