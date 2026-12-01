import { ramp } from './ramp.js';

export const WOW_BASE_DELAY = 0.005;

// Whole samples: a fractional delay makes DelayNode interpolate linearly, which dulls the highs.
export const wowBaseDelaySamples = (sampleRate) => Math.round(WOW_BASE_DELAY * sampleRate);

export function createWowFlutter(ctx) {
  const delay = new DelayNode(ctx, { maxDelayTime: 0.02, delayTime: wowBaseDelaySamples(ctx.sampleRate) / ctx.sampleRate });
  const wowLfo = new OscillatorNode(ctx, { frequency: 0.5 });
  const flutterLfo = new OscillatorNode(ctx, { frequency: 6.1 });
  const wowDepth = new GainNode(ctx, { gain: 0 });
  const flutterDepth = new GainNode(ctx, { gain: 0 });
  wowLfo.connect(wowDepth).connect(delay.delayTime);
  flutterLfo.connect(flutterDepth).connect(delay.delayTime);
  wowLfo.start();
  flutterLfo.start();
  return {
    input: delay,
    output: delay,
    set(p, t) {
      ramp(ctx, wowDepth.gain, p.wowDepth, t);
      ramp(ctx, flutterDepth.gain, p.flutterDepth, t);
    },
    dispose() {
      wowLfo.stop();
      flutterLfo.stop();
      for (const n of [delay, wowLfo, flutterLfo, wowDepth, flutterDepth]) n.disconnect();
    },
  };
}
