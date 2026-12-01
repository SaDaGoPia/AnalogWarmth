import { CURVE_RANGE } from './curves.js';

export const dbToGain = (db) => 10 ** (db / 20);

const MAX_DRIVE_DB = 18;
const LOWPASS_OPEN_HZ = 22000;
const LOWPASS_CLOSED_HZ = 9000;

export function mapParams(knobs, character, sampleRate = 48000) {
  const drive = knobs.drive / 100;
  const warmth = knobs.warmth / 100;
  const bright = knobs.bright / 100;
  const glue = knobs.glue / 100;
  const wow = knobs.wow / 100;
  const noise = knobs.noise / 100;

  const driveDb = MAX_DRIVE_DB * drive;
  const bump = character.warmthMode === 'bump';
  const lowpass = bright < 0 ? LOWPASS_OPEN_HZ * (LOWPASS_CLOSED_HZ / LOWPASS_OPEN_HZ) ** -bright : LOWPASS_OPEN_HZ;
  const noiseGain = noise === 0 ? 0 : dbToGain(-70 + 30 * noise);
  const crosstalk = character.crosstalkDb == null ? 0 : dbToGain(character.crosstalkDb);

  return {
    saturation: {
      curve: character.curve,
      preGain: dbToGain(driveDb) / CURVE_RANGE,
      postGain: dbToGain(-0.5 * driveDb),
    },
    tone: {
      warmthType: bump ? 'peaking' : 'lowshelf',
      warmthFreq: bump ? 80 : 200,
      warmthQ: bump ? 0.9 : 0.707,
      warmthGainDb: (bump ? 4 : 3) * warmth,
      shelfGainDb: 6 * bright,
      lowpassHz: Math.min(lowpass, sampleRate / 2 - 100),
    },
    compressor: {
      threshold: -24 * glue,
      ratio: 1.5 + 1.5 * glue,
      attack: 0.03 - 0.02 * glue,
      release: 0.25 - 0.1 * glue,
      knee: 12,
    },
    wow: { wowDepth: 0.0015 * wow, flutterDepth: 0.00015 * wow },
    stereo: {
      width: (knobs.width / 100) * ((1 - crosstalk) / (1 + crosstalk)),
      bassMonoHz: character.bassMonoHz,
    },
    noise: { hissGain: noiseGain * character.hiss, crackleGain: noiseGain * character.crackle },
    output: { gain: dbToGain(knobs.output) },
  };
}

// Equal-gain (linear) law: the dry path is latency-aligned with the wet one, so the two are
// highly correlated and constant-power would be ~+3 dB louder at 50 %.
export function mixGains(mix, active) {
  if (!active) return { dry: 1, wet: 0 };
  return { dry: 1 - mix, wet: mix };
}
