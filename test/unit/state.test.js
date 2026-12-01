import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE, STORAGE_KEY, normalizeState, statesEqual, withKnob, withKnobReset, withPresetReset } from '../../shared/state.js';

const EMPTY = { tube: {}, tape: {}, vinyl: {}, console: {} };

test('storage key is stable', () => {
  assert.equal(STORAGE_KEY, 'aw:state');
});

test('normalizeState fills defaults from nothing', () => {
  assert.deepEqual(normalizeState(undefined), { enabled: true, bypass: false, preset: 'tube', overrides: EMPTY });
  assert.deepEqual(normalizeState(undefined), DEFAULT_STATE);
});

test('normalizeState rejects bad scalar fields', () => {
  const s = normalizeState({ preset: 'bogus', enabled: 'yes', bypass: 1 });
  assert.equal(s.preset, 'tube');
  assert.equal(s.enabled, true);
  assert.equal(s.bypass, false);
  assert.equal(normalizeState({ enabled: false, bypass: true, preset: 'vinyl' }).preset, 'vinyl');
});

test('normalizeState cleans overrides', () => {
  const s = normalizeState({ overrides: { tape: { drive: 300, junk: 1, wow: 'x' }, other: { drive: 1 } } });
  assert.deepEqual(s.overrides.tape, { drive: 100 });
  assert.equal('other' in s.overrides, false);
  assert.deepEqual(s.overrides.tube, {});
});

test('withKnob sets an override on the current preset without mutating', () => {
  const s0 = normalizeState({ preset: 'tape' });
  const s1 = withKnob(s0, 'drive', 70);
  assert.deepEqual(s1.overrides.tape, { drive: 70 });
  assert.deepEqual(s0.overrides.tape, {});
  assert.deepEqual(s1.overrides.tube, {});
  assert.equal(withKnob(s0, 'drive', 'x'), s0);
});

test('withKnobReset removes one override; withPresetReset clears the preset', () => {
  let s = normalizeState({ preset: 'tube' });
  s = withKnob(withKnob(s, 'drive', 70), 'glue', 5);
  assert.deepEqual(withKnobReset(s, 'drive').overrides.tube, { glue: 5 });
  const other = withKnob({ ...s, preset: 'vinyl' }, 'noise', 50);
  const cleared = withPresetReset({ ...other, preset: 'tube' });
  assert.deepEqual(cleared.overrides.tube, {});
  assert.deepEqual(cleared.overrides.vinyl, { noise: 50 });
});

test('statesEqual ignores key order and compares normalized values', () => {
  const a = normalizeState({ preset: 'tape', overrides: { tape: { drive: 70, glue: 5 } } });
  const b = { overrides: { console: {}, vinyl: {}, tape: { glue: 5, drive: 70 }, tube: {} }, preset: 'tape', bypass: false, enabled: true };
  assert.notEqual(JSON.stringify(a), JSON.stringify(b));
  assert.equal(statesEqual(a, b), true);
  assert.equal(statesEqual(a, withKnob(a, 'drive', 71)), false);
  assert.equal(statesEqual(a, { ...a, bypass: true }), false);
  assert.equal(statesEqual(a, { ...a, preset: 'tube' }), false);
  assert.equal(statesEqual(a, withKnobReset(a, 'glue')), false);
});
