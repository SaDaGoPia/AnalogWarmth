import { rmsToVu, vuStep, vuToPosition } from './vu-math.js';

const MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
const LABELS = new Map([[-20, '20'], [-10, '10'], [-7, '7'], [-5, '5'], [-3, '3'], [0, '0'], [3, '3']]);
const SPAN_DEG = 42;

export function createVuMeter(canvas, channel) {
  const g = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  let face = null;
  let needle = '#000';
  let pos = 0;
  let W = 0;
  let H = 0;

  const geom = () => ({ px: W / 2, py: H * 1.32, r: H * 1.02 });
  const angle = (p) => ((-SPAN_DEG + 2 * SPAN_DEG * p) * Math.PI) / 180;
  const point = (a, radius, { px, py }) => [px + radius * Math.sin(a), py - radius * Math.cos(a)];

  function draw() {
    if (!face) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(face, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gm = geom();
    const [x, y] = point(angle(pos), gm.r + 4, gm);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,.18)';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(gm.px + 1.5, gm.py); g.lineTo(x + 1.5, y + 1); g.stroke();
    g.strokeStyle = needle;
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(gm.px, gm.py); g.lineTo(x, y); g.stroke();
    g.fillStyle = 'rgba(20,14,10,.9)';
    g.fillRect(W / 2 - 12, H - 6, 24, 6);
  }

  function refresh(off) {
    const rect = canvas.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    face = document.createElement('canvas');
    face.width = canvas.width;
    face.height = canvas.height;
    const f = face.getContext('2d');
    f.scale(dpr, dpr);
    const cs = getComputedStyle(document.body);
    const v = (name) => cs.getPropertyValue(name).trim();
    const ink = v('--meter-ink');
    const red = v('--meter-red');
    needle = v('--needle');

    const bg = f.createRadialGradient(W / 2, H * 0.75, 4, W / 2, H * 0.75, W * 0.75);
    bg.addColorStop(0, v('--meter-face-1'));
    bg.addColorStop(1, v('--meter-face-2'));
    f.fillStyle = bg;
    f.fillRect(0, 0, W, H);

    const gm = geom();
    const zero = angle(vuToPosition(0));
    f.lineWidth = 1;
    f.strokeStyle = ink;
    f.beginPath(); f.arc(gm.px, gm.py, gm.r, angle(0) - Math.PI / 2, zero - Math.PI / 2); f.stroke();
    f.lineWidth = 3;
    f.strokeStyle = red;
    f.beginPath(); f.arc(gm.px, gm.py, gm.r + 1, zero - Math.PI / 2, angle(1) - Math.PI / 2); f.stroke();

    f.textAlign = 'center';
    f.textBaseline = 'middle';
    f.font = `500 7px ${v('--mono')}`;
    for (const m of MARKS) {
      const a = angle(vuToPosition(m));
      const major = LABELS.has(m);
      f.strokeStyle = m > 0 ? red : ink;
      f.lineWidth = major ? 1.2 : 0.8;
      const [x1, y1] = point(a, gm.r - (major ? 5 : 3), gm);
      const [x2, y2] = point(a, gm.r + 2, gm);
      f.beginPath(); f.moveTo(x1, y1); f.lineTo(x2, y2); f.stroke();
      if (major) {
        f.fillStyle = m > 0 ? red : ink;
        const [tx, ty] = point(a, gm.r + 8, gm);
        f.fillText(LABELS.get(m), tx, ty);
      }
    }
    f.fillStyle = ink;
    f.font = `italic 600 13px ${v('--display')}`;
    f.fillText('VU', W / 2, H * 0.66);
    f.textAlign = 'left';
    f.font = `500 7px ${v('--mono')}`;
    f.fillText(channel, 5, H - 7);
    if (off) {
      f.fillStyle = 'rgba(18,12,8,.6)';
      f.fillRect(0, 0, W, H);
    }
    draw();
  }

  return {
    refresh,
    update(rms, dt) {
      pos = vuStep(pos, vuToPosition(rmsToVu(rms)), dt);
      draw();
    },
  };
}
