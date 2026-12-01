export const CURVE_RANGE = 8;

const TUBE_BIAS = 0.25;
const TUBE_NORM = 1 - Math.tanh(TUBE_BIAS) ** 2;

const SHAPES = {
  tube: (x) => (Math.tanh(x + TUBE_BIAS) - Math.tanh(TUBE_BIAS)) / TUBE_NORM,
  tape: (x) => Math.tanh(x),
  vinyl: (x) => 2 * Math.tanh(x / 2),
  console: (x) => (2 / Math.PI) * Math.atan((Math.PI / 2) * x),
};

export const CURVE_TYPES = Object.freeze(Object.keys(SHAPES));

const cache = new Map();

export function makeCurve(type, n = 8193) {
  const shape = SHAPES[type];
  if (!shape) throw new Error(`Unknown curve: ${type}`);
  const key = `${type}:${n}`;
  if (cache.has(key)) return cache.get(key);
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((2 * i) / (n - 1) - 1) * CURVE_RANGE;
    curve[i] = shape(x);
  }
  cache.set(key, curve);
  return curve;
}
