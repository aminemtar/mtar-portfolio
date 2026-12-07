/* Looks for the city: day, golden hour and night. Everything numeric so two moods can be blended. */
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

export const MOODS = {
  day: {
    sky: { top: [0.42, 0.62, 0.98], mid: [0.72, 0.82, 0.99], bottom: [0.98, 0.92, 0.94] },
    fog: { color: [0.93, 0.9, 0.96], near: 50, far: 240 },
    sun: [0.45, 0.78, 0.43], sunLight: [0.33, 0.29, 0.23], ambLo: [0.48, 0.44, 0.54], ambHi: [0.7, 0.7, 0.8],
    sunGlow: [1.0, 0.92, 0.7], sunK: 0.6, cloudCol: [1, 1, 1], cloudAmt: 0.75, stars: 0,
    glowBoost: 0.45, glowTint: [1.35, 1.2, 0.85], lamps: 0, tone: [1, 1, 1], marker: 0.9, rug: 0.2,
  },
  golden: {
    sky: { top: [0.26, 0.28, 0.58], mid: [0.82, 0.5, 0.62], bottom: [1.0, 0.76, 0.52] },
    fog: { color: [0.98, 0.72, 0.62], near: 40, far: 215 },
    sun: [-0.55, 0.3, -0.78], sunLight: [0.95, 0.58, 0.3], ambLo: [0.46, 0.36, 0.5], ambHi: [0.72, 0.58, 0.74],
    sunGlow: [1.0, 0.6, 0.28], sunK: 1, cloudCol: [1.0, 0.7, 0.62], cloudAmt: 0.8, stars: 0,
    glowBoost: 0.85, glowTint: [1.7, 1.35, 0.8], lamps: 0.55, tone: [1.04, 0.9, 0.86], marker: 1, rug: 0.45,
  },
  night: {
    sky: { top: [0.015, 0.03, 0.14], mid: [0.07, 0.09, 0.3], bottom: [0.3, 0.2, 0.45] },
    fog: { color: [0.11, 0.1, 0.26], near: 30, far: 190 },
    sun: [0.4, 0.75, -0.5], sunLight: [0.1, 0.16, 0.34], ambLo: [0.13, 0.14, 0.29], ambHi: [0.26, 0.29, 0.5],
    sunGlow: [0.5, 0.6, 0.9], sunK: 0.5, cloudCol: [0.25, 0.28, 0.5], cloudAmt: 0.25, stars: 1,
    glowBoost: 1, glowTint: [2.6, 1.9, 0.95], lamps: 1, tone: [0.55, 0.6, 0.9], marker: 1.2, rug: 0.7,
  },
};

const lerp = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => {
  if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i], t));
  if (typeof a === 'number') return lerp(a, b, t);
  return Object.fromEntries(Object.keys(a).map((k) => [k, blend(a[k], b[k], t)]));
};

export const mixMood = (a, b, t) => {
  const m = blend(a, b, t);
  m.sun = norm(m.sun);
  return m;
};
