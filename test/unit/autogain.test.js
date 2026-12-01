import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTOGAIN, rms, toDb, autoGainStep, autoGainTau } from '../../content/dsp/autogain.js';

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('rms and toDb', () => {
  assert.equal(rms([1, -1, 1, -1]), 1);
  near(toDb(0.1), -20, 1e-9);
  assert.ok(toDb(0) < -200);
});

test('holds when the dry signal is silent', () => {
  assert.equal(autoGainStep(3, 0, 0.1, 0.1), 3);
  assert.equal(autoGainStep(3, 1e-4, 0.1, 0.1), 3);
});

test('holds when the wet signal is silent', () => {
  assert.equal(autoGainStep(-2, 0.1, 0, 0.1), -2);
});

test('one step moves a fraction of the way with tau = 3 s', () => {
  const target = toDb(0.1) - toDb(0.2);
  near(autoGainStep(0, 0.1, 0.2, 0.1), target * (1 - Math.exp(-0.1 / AUTOGAIN.tau)), 1e-9);
});

test('converges to the level difference', () => {
  let g = 0;
  for (let i = 0; i < 300; i++) g = autoGainStep(g, 0.1, 0.2, 0.1);
  near(g, -6.0206, 0.01);
});

test('clamps the target', () => {
  let g = 0;
  for (let i = 0; i < 400; i++) g = autoGainStep(g, 1, 0.001, 0.1);
  near(g, AUTOGAIN.maxDb, 0.01);
});

test('after a seed the step uses the fast tau for seedSeconds, then the slow one', () => {
  assert.equal(AUTOGAIN.seedTau, 0.5);
  assert.equal(autoGainTau(0), AUTOGAIN.seedTau);
  assert.equal(autoGainTau(AUTOGAIN.seedSeconds - 0.01), AUTOGAIN.seedTau);
  assert.equal(autoGainTau(AUTOGAIN.seedSeconds), AUTOGAIN.tau);
  assert.equal(autoGainTau(Infinity), AUTOGAIN.tau);
  const target = toDb(0.1) - toDb(0.2);
  near(autoGainStep(0, 0.1, 0.2, 0.1, AUTOGAIN.seedTau), target * (1 - Math.exp(-0.1 / 0.5)), 1e-9);
});

test('fast phase: a 5 dB seed error is within 0.1 dB of the target after seedSeconds', () => {
  const target = toDb(0.1) - toDb(0.178);
  let g = 0;
  for (let t = 0; t < AUTOGAIN.seedSeconds - 1e-9; t += 0.1) g = autoGainStep(g, 0.1, 0.178, 0.1, autoGainTau(t));
  near(g, target, 0.1);
});
