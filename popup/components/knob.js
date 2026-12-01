import { dragValue, formatValue, keyValue, valueToAngle } from './knob-math.js';

const TICKS = 11;

function tickRing() {
  const lines = [];
  for (let i = 0; i < TICKS; i++) {
    const a = ((-135 + (270 * i) / (TICKS - 1)) * Math.PI) / 180;
    const p = (r) => [(23 + r * Math.sin(a)).toFixed(2), (23 - r * Math.cos(a)).toFixed(2)];
    const [x1, y1] = p(19);
    const [x2, y2] = p(22);
    lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  return `<svg class="knob-ticks" viewBox="0 0 46 46" aria-hidden="true">${lines.join('')}</svg>`;
}

export function createKnob(def, { onInput, onReset }) {
  const el = document.createElement('div');
  el.className = 'knob';
  el.innerHTML = `
    <div class="knob-dial" role="slider" tabindex="0" aria-label="${def.label}" aria-valuemin="${def.min}" aria-valuemax="${def.max}">
      ${tickRing()}<div class="knob-cap"><span class="knob-pointer"></span></div>
    </div>
    <span class="knob-label">${def.label}</span>
    <output class="knob-value"></output>`;
  const dial = el.querySelector('.knob-dial');
  const out = el.querySelector('.knob-value');
  let value = def.min;
  let drag = null;

  function show(v) {
    value = v;
    const text = formatValue(v, def);
    dial.style.setProperty('--angle', `${valueToAngle(v, def)}deg`);
    dial.setAttribute('aria-valuenow', String(v));
    dial.setAttribute('aria-valuetext', text);
    out.textContent = text;
  }

  function input(v) {
    if (v === null || v === value) return;
    show(v);
    onInput(v);
  }

  dial.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dial.setPointerCapture(e.pointerId);
    drag = { y: e.clientY, start: value, fine: e.shiftKey };
    el.classList.add('is-active');
    dial.focus();
  });
  dial.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (e.shiftKey !== drag.fine) drag = { y: e.clientY, start: value, fine: e.shiftKey };
    input(dragValue(drag.start, e.clientY - drag.y, def, drag.fine));
  });
  const end = () => {
    drag = null;
    el.classList.remove('is-active');
  };
  dial.addEventListener('pointerup', end);
  dial.addEventListener('pointercancel', end);
  dial.addEventListener('wheel', (e) => {
    e.preventDefault();
    input(keyValue(value, e.deltaY < 0 ? 'ArrowUp' : 'ArrowDown', def, e.shiftKey));
  }, { passive: false });
  dial.addEventListener('keydown', (e) => {
    const v = keyValue(value, e.key, def, e.shiftKey);
    if (v === null) return;
    e.preventDefault();
    input(v);
  });
  dial.addEventListener('dblclick', () => onReset());

  return {
    el,
    setValue(v) {
      if (!drag) show(v);
    },
    setModified(on) {
      el.classList.toggle('is-modified', on);
    },
  };
}
