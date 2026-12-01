import { clampKnob } from '../../shared/presets.js';

export const DRAG_PIXELS = 200;

export function dragValue(start, deltaY, def, fine = false) {
  const pixels = fine ? DRAG_PIXELS * 10 : DRAG_PIXELS;
  return clampKnob(def.id, start - (deltaY * (def.max - def.min)) / pixels);
}

export function coarseStep(def) {
  return Math.max(def.step, Math.round((def.max - def.min) / 50 / def.step) * def.step);
}

export function keyValue(value, key, def, fine = false) {
  const step = fine ? def.step : coarseStep(def);
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return clampKnob(def.id, value + step);
    case 'ArrowDown':
    case 'ArrowLeft':
      return clampKnob(def.id, value - step);
    case 'PageUp':
      return clampKnob(def.id, value + step * 5);
    case 'PageDown':
      return clampKnob(def.id, value - step * 5);
    case 'Home':
      return def.min;
    case 'End':
      return def.max;
    default:
      return null;
  }
}

export function valueToAngle(value, def) {
  return -135 + (270 * (value - def.min)) / (def.max - def.min);
}

export function formatValue(value, def) {
  const sign = value > 0 && def.min < 0 ? '+' : '';
  if (def.unit === 'dB') return `${sign}${value.toFixed(1)} dB`;
  if (def.unit === '%') return `${value}%`;
  return `${sign}${value}`;
}
