const PRIORITY = ['processing', 'waiting', 'unsupported', 'none', 'off'];
const rank = (s) => {
  const i = PRIORITY.indexOf(s);
  return i < 0 ? PRIORITY.length : i;
};

export const STATUS_TEXT = Object.freeze({
  processing: 'Procesando',
  waiting: 'Haz clic en la página para activar',
  unsupported: 'No compatible en esta página',
  none: 'Sin audio detectado',
  off: 'Apagado',
  inaccessible: 'Página no accesible (si acabas de instalar, recarga la pestaña)',
  connecting: 'Conectando…',
});

export function aggregateStatus(frames, { inaccessible = false } = {}) {
  if (inaccessible) return { status: 'inaccessible', host: '' };
  if (frames.length === 0) return { status: 'connecting', host: '' };
  const best = frames.reduce((a, b) => (rank(b.status) < rank(a.status) ? b : a));
  const top = frames.find((f) => f.top) ?? best;
  return { status: best.status, host: (top.host ?? '').replace(/^www\./, '') };
}

export function aggregateLevels(frames) {
  let l = 0;
  let r = 0;
  for (const f of frames) {
    const [a = 0, b = 0] = f.levels ?? [];
    l = Math.max(l, a);
    r = Math.max(r, b);
  }
  return [l, r];
}

const WITH_HOST = ['processing', 'waiting', 'unsupported', 'none'];

export function statusLine({ status, host }) {
  const text = STATUS_TEXT[status] ?? status;
  return host && WITH_HOST.includes(status) ? `${text} · ${host}` : text;
}
