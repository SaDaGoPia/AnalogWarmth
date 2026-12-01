import { generateCrackle, generatePink } from './noise-gen.js';
import { ramp } from './ramp.js';

const HISS_SECONDS = 4;
const CRACKLE_SECONDS = 13;
const buffers = new WeakMap();

function stereoBuffer(ctx, seconds, generate) {
  const length = Math.round(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  buffer.copyToChannel(generate(length), 0);
  buffer.copyToChannel(generate(length), 1);
  return buffer;
}

function getBuffers(ctx) {
  if (!buffers.has(ctx)) {
    buffers.set(ctx, {
      hiss: stereoBuffer(ctx, HISS_SECONDS, (n) => generatePink(n)),
      crackle: stereoBuffer(ctx, CRACKLE_SECONDS, (n) => generateCrackle(n, ctx.sampleRate)),
    });
  }
  return buffers.get(ctx);
}

export function createNoise(ctx) {
  const { hiss, crackle } = getBuffers(ctx);
  const hissSource = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true });
  const hissHighpass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 2000 });
  const hissLowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 10000 });
  const hissGain = new GainNode(ctx, { gain: 0 });
  const crackleSource = new AudioBufferSourceNode(ctx, { buffer: crackle, loop: true });
  const crackleGain = new GainNode(ctx, { gain: 0 });
  const gate = new GainNode(ctx, { gain: 0 });

  hissSource.connect(hissHighpass).connect(hissLowpass).connect(hissGain).connect(gate);
  crackleSource.connect(crackleGain).connect(gate);
  hissSource.start();
  crackleSource.start();
  let playing = false;
  let level = 1;
  const updateGate = (t) => ramp(ctx, gate.gain, playing ? level : 0, t);

  return {
    output: gate,
    set(p, t) {
      ramp(ctx, hissGain.gain, p.hissGain, t);
      ramp(ctx, crackleGain.gain, p.crackleGain, t);
    },
    setPlaying(on, t) {
      playing = on;
      updateGate(t);
    },
    // Follows the player's volume and mute (0..1).
    setLevel(value, t) {
      level = value;
      updateGate(t);
    },
    dispose() {
      hissSource.stop();
      crackleSource.stop();
      for (const n of [hissSource, hissHighpass, hissLowpass, hissGain, crackleSource, crackleGain, gate]) n.disconnect();
    },
  };
}
