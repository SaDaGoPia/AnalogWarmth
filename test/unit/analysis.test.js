import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toneLevelDb, peak, rmsDb } from '../../test/harness/analysis.js';

const SR = 48000;
const sine = (f, a, n = SR) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));

test('toneLevelDb measures a sine amplitude', () => {
  const s = sine(1000, 0.5);
  assert.ok(Math.abs(toneLevelDb(s, 1000, SR) - -6.0206) < 0.05);
  assert.ok(toneLevelDb(s, 2000, SR) < -80);
});

test('peak and rmsDb', () => {
  const s = sine(1000, 1);
  assert.ok(Math.abs(peak(s) - 1) < 1e-3);
  assert.ok(Math.abs(rmsDb(s) - -3.0103) < 0.01);
});
