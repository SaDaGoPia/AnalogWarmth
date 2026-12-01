import { autoGainStep, rms } from './autogain.js';
import { createCompressor } from './compressor.js';
import { createNoise } from './noise.js';
import { createOutput } from './output.js';
import { ramp } from './ramp.js';
import { createSaturation } from './saturation.js';
import { createStereo } from './stereo.js';
import { createTone } from './tone.js';
import { createWowFlutter, WOW_BASE_DELAY } from './wowflutter.js';

export function createChain(ctx, source) {
  const saturation = createSaturation(ctx);
  const tone = createTone(ctx);
  const compressor = createCompressor(ctx);
  const wow = createWowFlutter(ctx);
  const stereo = createStereo(ctx);
  const noise = createNoise(ctx);
  const output = createOutput(ctx);
  const modules = [saturation, tone, compressor, wow, stereo, noise, output];

  const dryAlign = new DelayNode(ctx, { maxDelayTime: 0.02, delayTime: WOW_BASE_DELAY });
  const dryGain = new GainNode(ctx, { gain: 1 });
  const wetGain = new GainNode(ctx, { gain: 0 });
  const master = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const dryTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const wetTap = new AnalyserNode(ctx, { fftSize: 2048 });
  const meterSplit = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const meterL = new AnalyserNode(ctx, { fftSize: 1024 });
  const meterR = new AnalyserNode(ctx, { fftSize: 1024 });
  const nodes = [dryAlign, dryGain, wetGain, master, dryTap, wetTap, meterSplit, meterL, meterR];

  source.connect(dryAlign).connect(dryGain).connect(master);
  source.connect(dryTap);
  source.connect(saturation.input);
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

  return {
    output: master,
    setParams(p, t = 0.02) {
      saturation.set(p.saturation, t);
      tone.set(p.tone, t);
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
    updateAutoGain(dt) {
      const dry = readRms(dryTap, tapBuffer);
      const wet = readRms(wetTap, tapBuffer);
      compensationDb = autoGainStep(compensationDb, dry, wet, dt);
      output.setCompensationDb(compensationDb, 0.1);
      return compensationDb;
    },
    setCompensationDb(db) {
      compensationDb = db;
      output.setCompensationDb(db, 0);
    },
    levels() {
      return [readRms(meterL, meterBuffer), readRms(meterR, meterBuffer)];
    },
    dispose() {
      for (const m of modules) m.dispose();
      for (const n of nodes) n.disconnect();
    },
  };
}
