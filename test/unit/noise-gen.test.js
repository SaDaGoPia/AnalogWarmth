import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom, generatePink, generateCrackle } from '../../content/dsp/noise-gen.js';

const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rmsOf = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

test('seededRandom is deterministic and in [0,1)', () => {
  const a = seededRandom(7), b = seededRandom(7);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('pink noise is normalised and low-frequency weighted', () => {
  const p = generatePink(48000, seededRandom(1));
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.abs(peak(p) - 1) < 1e-6);
  const diff = p.slice(1).map((v, i) => v - p[i]);
  assert.ok(rmsOf(diff) / rmsOf(p) < 1, 'white noise would be ~1.41');
});

test('crackle is normalised and sparse', () => {
  const sr = 48000;
  const c = generateCrackle(sr * 10, sr, seededRandom(2));
  assert.ok(c.every(Number.isFinite));
  assert.ok(Math.abs(peak(c) - 1) < 1e-6);
  const busy = c.filter((v) => Math.abs(v) > 0.01).length / c.length;
  assert.ok(busy > 0.001 && busy < 0.2, `busy ${busy}`);
});
