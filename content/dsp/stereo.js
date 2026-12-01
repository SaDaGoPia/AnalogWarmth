import { ramp } from './ramp.js';

const BASS_MONO_OFF_HZ = 5;

export function createStereo(ctx) {
  const input = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const lToMid = new GainNode(ctx, { gain: 0.5 });
  const rToMid = new GainNode(ctx, { gain: 0.5 });
  const lToSide = new GainNode(ctx, { gain: 0.5 });
  const rToSide = new GainNode(ctx, { gain: -0.5 });
  const mid = new GainNode(ctx);
  const side = new GainNode(ctx);
  const sideHighpass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: BASS_MONO_OFF_HZ, Q: 0.707 });
  const width = new GainNode(ctx, { gain: 1 });
  const invert = new GainNode(ctx, { gain: -1 });
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });

  input.connect(split);
  split.connect(lToMid, 0).connect(mid);
  split.connect(rToMid, 1).connect(mid);
  split.connect(lToSide, 0).connect(side);
  split.connect(rToSide, 1).connect(side);
  mid.connect(merge, 0, 0);
  mid.connect(merge, 0, 1);
  side.connect(sideHighpass).connect(width);
  width.connect(merge, 0, 0);
  width.connect(invert).connect(merge, 0, 1);

  const nodes = [input, split, lToMid, rToMid, lToSide, rToSide, mid, side, sideHighpass, width, invert, merge];
  return {
    input,
    output: merge,
    set(p, t) {
      ramp(ctx, width.gain, p.width, t);
      ramp(ctx, sideHighpass.frequency, p.bassMonoHz > 0 ? p.bassMonoHz : BASS_MONO_OFF_HZ, t);
    },
    dispose() {
      for (const n of nodes) n.disconnect();
    },
  };
}
