import { rmsToVu, vuToPosition } from './vu-math.js';

const LEDS = 10;
const SIGNAL_RMS = 0.003;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function createDeco(root) {
  const reels = [...root.querySelectorAll('[data-reel]')];
  const record = root.querySelector('[data-record]');
  const columns = [...root.querySelectorAll('[data-leds]')].map((col) => {
    for (let i = LEDS - 1; i >= 0; i--) {
      const led = document.createElement('i');
      led.className = `led${i >= 8 ? ' led-red' : i >= 5 ? ' led-amber' : ''}`;
      col.append(led);
    }
    return [...col.children].reverse();
  });
  let wow = 0;
  let t = 0;
  let reelAngle = 0;
  let recordAngle = 0;

  return {
    setWow(v) {
      wow = v / 100;
    },
    update(levelL, levelR, dt, active) {
      t += dt;
      columns.forEach((leds, ch) => {
        const lit = Math.round(vuToPosition(rmsToVu(ch === 0 ? levelL : levelR)) * LEDS);
        leds.forEach((led, i) => led.classList.toggle('on', i < lit));
      });
      if (reducedMotion.matches || !active || Math.max(levelL, levelR) < SIGNAL_RMS) return;
      const wobble = wow * (0.35 * Math.sin(2 * Math.PI * 0.5 * t) + 0.08 * Math.sin(2 * Math.PI * 6 * t));
      reelAngle = (reelAngle + dt * 160 * (1 + wobble)) % 360;
      recordAngle = (recordAngle + dt * 200) % 360;
      for (const r of reels) r.setAttribute('transform', `rotate(${reelAngle.toFixed(1)} ${r.dataset.cx} ${r.dataset.cy})`);
      record?.setAttribute('transform', `rotate(${recordAngle.toFixed(1)} 28 28)`);
    },
  };
}
