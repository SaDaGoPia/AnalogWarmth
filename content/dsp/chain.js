import { autoGainStep, autoGainTau, rms } from './autogain.js';
import { createCompressor } from './compressor.js';
import { createNoise } from './noise.js';
import { createOutput } from './output.js';
import { ramp } from './ramp.js';
import { createSaturation } from './saturation.js';
import { createStereo } from './stereo.js';
import { createTone } from './tone.js';
import { createWowFlutter, wowBaseDelaySamples } from './wowflutter.js';

// Wet-path latency, measured in Chromium with the harness (cross-correlation of pink noise,
// wow 0): WaveShaperNode with 4x oversampling adds 192 samples at any rate; each
// DynamicsCompressorNode (glue + limiter) adds a 6 ms look-ahead truncated to whole samples
// (288 at 48 kHz, 264 at 44.1 kHz); plus the wow base delay. Total: 1008 samples (21.0 ms) at
// 48 kHz, 940 samples (21.3 ms) at 44.1 kHz. The harness checks this against a measurement.
const SHAPER_LATENCY_SAMPLES = 192;
const COMPRESSOR_LOOKAHEAD = 0.006;
const COMPRESSORS_IN_WET_PATH = 2;

export const wetLatencySamples = (sampleRate) =>
  wowBaseDelaySamples(sampleRate) + SHAPER_LATENCY_SAMPLES + COMPRESSORS_IN_WET_PATH * Math.floor(COMPRESSOR_LOOKAHEAD * sampleRate);

// Swapping the saturation curve or the warmth filter type is a discontinuity: fade the wet path's
// input out, swap while the shaper sees silence and the filters have rung down, fade back in.
// (Ducking at the output instead would let the click through: it reaches the output one wet-path
// latency after the swap.)
const SWAP_FADE = 0.015;
const SWAP_WAIT_MS = 25;

export function createChain(ctx, source) {
  const saturation = createSaturation(ctx);
  const tone = createTone(ctx);
  const compressor = createCompressor(ctx);
  const wow = createWowFlutter(ctx);
  const stereo = createStereo(ctx);
  const noise = createNoise(ctx);
  const output = createOutput(ctx);
  const modules = [saturation, tone, compressor, wow, stereo, noise, output];

  // Whole samples, so the dry path (also SOURCE/bypass) is a pure delay without interpolation.
  const dryAlign = new DelayNode(ctx, { maxDelayTime: 0.1, delayTime: wetLatencySamples(ctx.sampleRate) / ctx.sampleRate });
  const dryGain = new GainNode(ctx, { gain: 1 });
  const swapGain = new GainNode(ctx, { gain: 1 });
  const wetGain = new GainNode(ctx, { gain: 0 });
  const master = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const dryTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const wetTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const meterSplit = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const meterL = new AnalyserNode(ctx, { fftSize: 1024 });
  const meterR = new AnalyserNode(ctx, { fftSize: 1024 });
  const nodes = [dryAlign, dryGain, swapGain, wetGain, master, dryTap, wetTap, meterSplit, meterL, meterR];

  source.connect(dryAlign).connect(dryGain).connect(master);
  source.connect(dryTap);
  source.connect(swapGain).connect(saturation.input);
  saturation.output.connect(tone.input);
  tone.output.connect(compressor.input);
  compressor.output.connect(wow.input);
  wow.output.connect(stereo.input);
  stereo.output.connect(wetTap);
  stereo.output.connect(output.input);
  output.output.connect(wetGain);
  noise.output.connect(wetGain);
  wetGain.connect(master);
  master.connect(meterSplit);
  meterSplit.connect(meterL, 0);
  meterSplit.connect(meterR, 1);

  const tapBuffer = new Float32Array(2048);
  const meterBuffer = new Float32Array(1024);
  const readRms = (analyser, buffer) => {
    analyser.getFloatTimeDomainData(buffer);
    return rms(buffer);
  };
  let compensationDb = 0;
  let sinceSeed = Infinity;
  let curve = null;
  let warmthType = null;
  let pending = null;
  let swapTimer = null;

  function setColour(p, t) {
    saturation.set(p.saturation, t);
    tone.set(p.tone, t);
    curve = p.saturation.curve;
    warmthType = p.tone.warmthType;
  }

  return {
    output: master,
    setParams(p, t = 0.02) {
      const swap = p.saturation.curve !== curve || p.tone.warmthType !== warmthType;
      if (pending) pending = p;
      else if (swap && t > 0 && curve !== null) {
        pending = p;
        ramp(ctx, swapGain.gain, 0, SWAP_FADE);
        swapTimer = setTimeout(() => {
          swapTimer = null;
          setColour(pending, 0);
          pending = null;
          ramp(ctx, swapGain.gain, 1, SWAP_FADE);
        }, SWAP_WAIT_MS);
      } else setColour(p, t);
      compressor.set(p.compressor, t);
      wow.set(p.wow, t);
      stereo.set(p.stereo, t);
      noise.set(p.noise, t);
      output.set(p.output, t);
    },
    setMix({ dry, wet }, t = 0.02) {
      ramp(ctx, dryGain.gain, dry, t);
      ramp(ctx, wetGain.gain, wet, t);
    },
    setPlaying(on, t = 0.05) {
      noise.setPlaying(on, t);
    },
    // Player volume/mute (0..1): the noise is generated here, so it must follow the player.
    setNoiseLevel(level, t = 0.05) {
      noise.setLevel(level, t);
    },
    updateAutoGain(dt) {
      const dry = readRms(dryTap, tapBuffer);
      const wet = readRms(wetTap, tapBuffer);
      compensationDb = autoGainStep(compensationDb, dry, wet, dt, autoGainTau(sinceSeed));
      sinceSeed += dt;
      output.setCompensationDb(compensationDb, 0.1);
      return compensationDb;
    },
    setCompensationDb(db) {
      compensationDb = db;
      output.setCompensationDb(db, 0);
    },
    // Start from a measured estimate and converge fast for a while (see autoGainTau).
    seedCompensation(db, t = 0) {
      compensationDb = db;
      sinceSeed = 0;
      output.setCompensationDb(db, t);
    },
    levels() {
      return [readRms(meterL, meterBuffer), readRms(meterR, meterBuffer)];
    },
    dispose() {
      clearTimeout(swapTimer);
      for (const m of modules) m.dispose();
      for (const n of nodes) n.disconnect();
    },
  };
}
