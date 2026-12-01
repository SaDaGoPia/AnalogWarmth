import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapParams, mixGains, dbToGain } from '../../content/dsp/params.js';
import { PRESETS } from '../../shared/presets.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const knobs = (preset, over = {}) => ({ ...PRESETS[preset].knobs, ...over });
const map = (preset, over, sr) => mapParams(knobs(preset, over), PRESETS[preset].character, sr);

test('dbToGain', () => {
  near(dbToGain(0), 1);
  near(dbToGain(-20), 0.1);
});

test('drive maps 0..100 to 0..+18 dB before an 8x-range curve', () => {
  near(map('tube', { drive: 0 }).saturation.preGain, 1 / 8);
  near(map('tube', { drive: 0 }).saturation.postGain, 1);
  near(map('tube', { drive: 100 }).saturation.preGain, dbToGain(18) / 8);
  near(map('tube', { drive: 100 }).saturation.postGain, dbToGain(-9));
  assert.equal(map('vinyl').saturation.curve, 'vinyl');
});

test('warmth: tape uses an 80 Hz bump, others a 200 Hz shelf', () => {
  const tape = map('tape', { warmth: 100 }).tone;
  assert.equal(tape.warmthType, 'peaking');
  assert.equal(tape.warmthFreq, 80);
  near(tape.warmthGainDb, 4);
  const tube = map('tube', { warmth: 100 }).tone;
  assert.equal(tube.warmthType, 'lowshelf');
  assert.equal(tube.warmthFreq, 200);
  near(tube.warmthGainDb, 3);
});

test('brightness shelf and lowpass', () => {
  near(map('console', { bright: 0 }).tone.lowpassHz, 22000);
  near(map('console', { bright: 0 }, 44100).tone.lowpassHz, 21950);
  near(map('console', { bright: -100 }).tone.lowpassHz, 9000, 0.5);
  near(map('console', { bright: 100 }).tone.shelfGainDb, 6);
  near(map('console', { bright: -100 }).tone.shelfGainDb, -6);
});

test('glue compressor ranges', () => {
  const c0 = map('console', { glue: 0 }).compressor;
  near(c0.threshold, 0);
  near(c0.ratio, 1.5);
  const c1 = map('console', { glue: 100 }).compressor;
  near(c1.threshold, -24);
  near(c1.ratio, 3);
  near(c1.attack, 0.01);
  near(c1.release, 0.15);
  assert.equal(c1.knee, 12);
});

test('wow/flutter depths in seconds', () => {
  const w = map('tape', { wow: 100 }).wow;
  near(w.wowDepth, 0.0015, 1e-9);
  near(w.flutterDepth, 0.00015, 1e-9);
  assert.equal(map('tape', { wow: 0 }).wow.wowDepth, 0);
});

test('noise level: 0 is silent, 100 is -40 dBFS scaled by character', () => {
  assert.equal(map('tape', { noise: 0 }).noise.hissGain, 0);
  near(map('tape', { noise: 100 }).noise.hissGain, 0.01, 1e-6);
  assert.equal(map('tape', { noise: 100 }).noise.crackleGain, 0);
  near(map('vinyl', { noise: 100 }).noise.crackleGain, 0.01, 1e-6);
});

test('stereo width folds console crosstalk and keeps vinyl bass mono', () => {
  near(map('tube', { width: 100 }).stereo.width, 1);
  near(map('console', { width: 95 }).stereo.width, 0.8918);
  assert.equal(map('vinyl').stereo.bassMonoHz, 120);
});

test('output gain', () => {
  near(map('tube', { output: -6 }).output.gain, dbToGain(-6));
});

test('mixGains is equal-gain (linear) because dry and wet are aligned and correlated; bypass is pure dry', () => {
  for (const m of [0, 0.25, 0.5, 1]) {
    const { dry, wet } = mixGains(m, true);
    near(dry + wet, 1, 1e-9);
    near(wet, m, 1e-9);
  }
  assert.deepEqual(mixGains(0.5, true), { dry: 0.5, wet: 0.5 });
  near(mixGains(1, true).dry, 0, 1e-9);
  assert.deepEqual(mixGains(0.7, false), { dry: 1, wet: 0 });
});
