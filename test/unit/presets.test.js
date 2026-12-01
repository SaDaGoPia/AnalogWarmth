import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KNOB_DEFS, PRESET_IDS, PRESETS, clampKnob, resolveKnobs, isModified } from '../../shared/presets.js';

test('every preset defines every knob within range', () => {
  for (const id of PRESET_IDS) {
    for (const def of KNOB_DEFS) {
      const v = PRESETS[id].knobs[def.id];
      assert.equal(typeof v, 'number', `${id}.${def.id}`);
      assert.ok(v >= def.min && v <= def.max, `${id}.${def.id}=${v}`);
    }
  }
});

test('preset base values match the spec table', () => {
  assert.deepEqual(PRESETS.tube.knobs, { drive: 45, warmth: 65, bright: -15, glue: 15, wow: 0, noise: 0, width: 100, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.tape.knobs, { drive: 35, warmth: 60, bright: -30, glue: 40, wow: 15, noise: 10, width: 100, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.vinyl.knobs, { drive: 15, warmth: 50, bright: -25, glue: 20, wow: 5, noise: 25, width: 85, mix: 100, output: 0 });
  assert.deepEqual(PRESETS.console.knobs, { drive: 25, warmth: 30, bright: 0, glue: 60, wow: 0, noise: 0, width: 95, mix: 100, output: 0 });
});

test('every preset has a valid character', () => {
  for (const id of PRESET_IDS) {
    const c = PRESETS[id].character;
    assert.ok(['tube', 'tape', 'vinyl', 'console'].includes(c.curve));
    assert.ok(['shelf', 'bump'].includes(c.warmthMode));
    assert.equal(typeof c.hiss, 'number');
    assert.equal(typeof c.crackle, 'number');
    assert.equal(typeof c.bassMonoHz, 'number');
  }
  assert.equal(PRESETS.tape.character.warmthMode, 'bump');
  assert.equal(PRESETS.vinyl.character.bassMonoHz, 120);
  assert.equal(PRESETS.console.character.crosstalkDb, -30);
});

test('clampKnob clamps, snaps to step and rejects junk', () => {
  assert.equal(clampKnob('drive', 150), 100);
  assert.equal(clampKnob('bright', -140), -100);
  assert.equal(clampKnob('output', 2.26), 2.5);
  assert.equal(clampKnob('drive', 'x'), null);
  assert.equal(clampKnob('drive', undefined), null);
  assert.equal(clampKnob('drive', null), null);
  assert.equal(clampKnob('drive', NaN), null);
  assert.throws(() => clampKnob('nope', 1), /Unknown knob/);
});

test('resolveKnobs merges valid overrides over the base', () => {
  const k = resolveKnobs('tube', { drive: 80, bogus: 3 });
  assert.equal(k.drive, 80);
  assert.equal(k.warmth, 65);
  assert.equal('bogus' in k, false);
  assert.equal(resolveKnobs('tube', { drive: 'loud' }).drive, 45);
  assert.equal(resolveKnobs('tube').drive, 45);
});

test('isModified is true only when an override differs from the base', () => {
  assert.equal(isModified('tube', {}), false);
  assert.equal(isModified('tube', undefined), false);
  assert.equal(isModified('tube', { drive: 45 }), false);
  assert.equal(isModified('tube', { drive: 46 }), true);
});
