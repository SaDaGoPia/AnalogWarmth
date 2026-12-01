import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURVE_RANGE, CURVE_TYPES, makeCurve } from '../../content/dsp/curves.js';

const N = 8193;
const MID = (N - 1) / 2;
const DX = (2 * CURVE_RANGE) / (N - 1);

for (const type of ['tube', 'tape', 'vinyl', 'console']) {
  test(`${type}: finite, zero-centred, unity slope, monotonic`, () => {
    const c = makeCurve(type, N);
    assert.equal(c.length, N);
    assert.ok(c.every(Number.isFinite));
    assert.ok(Math.abs(c[MID]) < 1e-9);
    const slope = (c[MID + 1] - c[MID - 1]) / (2 * DX);
    assert.ok(Math.abs(slope - 1) < 0.02, `slope ${slope}`);
    for (let i = 1; i < N; i++) assert.ok(c[i] >= c[i - 1], `not monotonic at ${i}`);
  });
}

test('tube is asymmetric (even harmonics)', () => {
  const c = makeCurve('tube', N);
  assert.ok(Math.abs(c[0]) - Math.abs(c[N - 1]) > 0.3);
});

test('tape, vinyl and console are odd-symmetric', () => {
  for (const type of ['tape', 'vinyl', 'console']) {
    const c = makeCurve(type, N);
    assert.ok(Math.abs(c[0] + c[N - 1]) < 1e-6, type);
  }
});

test('curves are cached and unknown types throw', () => {
  assert.equal(makeCurve('tape', N), makeCurve('tape', N));
  assert.deepEqual(CURVE_TYPES, ['tube', 'tape', 'vinyl', 'console']);
  assert.throws(() => makeCurve('fuzz'), /Unknown curve/);
});
