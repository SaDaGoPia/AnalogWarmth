import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getKnobDef } from '../../shared/presets.js';
import { dragValue, coarseStep, keyValue, valueToAngle, formatValue } from '../../popup/components/knob-math.js';

const drive = getKnobDef('drive');
const bright = getKnobDef('bright');
const output = getKnobDef('output');

test('dragging up increases; 200 px covers the full range; shift is 10x finer', () => {
  assert.equal(dragValue(50, -100, drive), 100);
  assert.equal(dragValue(50, 100, drive), 0);
  assert.equal(dragValue(50, -100, drive, true), 55);
  assert.equal(dragValue(0, 10, output), -1);
});

test('coarse steps', () => {
  assert.equal(coarseStep(drive), 2);
  assert.equal(coarseStep(bright), 4);
  assert.equal(coarseStep(output), 0.5);
});

test('keyboard values', () => {
  assert.equal(keyValue(50, 'ArrowUp', drive), 52);
  assert.equal(keyValue(50, 'ArrowRight', drive, true), 51);
  assert.equal(keyValue(50, 'ArrowDown', drive), 48);
  assert.equal(keyValue(50, 'PageUp', drive), 60);
  assert.equal(keyValue(99, 'PageUp', drive), 100);
  assert.equal(keyValue(50, 'Home', drive), 0);
  assert.equal(keyValue(50, 'End', bright), 100);
  assert.equal(keyValue(50, 'a', drive), null);
});

test('angles span -135..135', () => {
  assert.equal(valueToAngle(0, drive), -135);
  assert.equal(valueToAngle(100, drive), 135);
  assert.equal(valueToAngle(0, bright), 0);
});

test('formatting', () => {
  assert.equal(formatValue(45, drive), '45%');
  assert.equal(formatValue(-15, bright), '-15');
  assert.equal(formatValue(15, bright), '+15');
  assert.equal(formatValue(-3, output), '-3.0 dB');
  assert.equal(formatValue(2.5, output), '+2.5 dB');
  assert.equal(formatValue(0, output), '0.0 dB');
});
