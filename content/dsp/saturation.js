import { makeCurve } from './curves.js';
import { ramp } from './ramp.js';

export function createSaturation(ctx) {
  const pre = new GainNode(ctx);
  const shaper = new WaveShaperNode(ctx, { oversample: '4x' });
  const post = new GainNode(ctx);
  const dcBlock = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: 0.707 });
  pre.connect(shaper).connect(post).connect(dcBlock);
  let curveType = null;
  return {
    input: pre,
    output: dcBlock,
    set(p, t) {
      if (p.curve !== curveType) {
        shaper.curve = makeCurve(p.curve);
        curveType = p.curve;
      }
      ramp(ctx, pre.gain, p.preGain, t);
      ramp(ctx, post.gain, p.postGain, t);
    },
    dispose() {
      for (const n of [pre, shaper, post, dcBlock]) n.disconnect();
    },
  };
}
