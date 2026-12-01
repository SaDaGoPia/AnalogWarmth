import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VU_REF_DBFS, rmsToVu, vuToPosition, vuStep } from '../../popup/components/vu-math.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('rmsToVu references -18 dBFS and clamps', () => {
  assert.equal(VU_REF_DBFS, -18);
  near(rmsToVu(10 ** (-18 / 20)), 0);
  assert.equal(rmsToVu(0), -20);
  assert.equal(rmsToVu(1), 3);
});

test('vuToPosition follows the voltage-linear VU scale', () => {
  near(vuToPosition(-20), 0);
  near(vuToPosition(3), 1);
  near(vuToPosition(0), 0.6857);
});

test('vuStep integrates with tau', () => {
  near(vuStep(0, 1, 0.1, 0.1), 1 - Math.exp(-1));
  assert.equal(vuStep(0.5, 0.5, 0.1), 0.5);
});
