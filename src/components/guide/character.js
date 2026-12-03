/* The walking guide: a stylised, jointed version of Amine, built from code. */
import { blob, lathe, limb, node, part, ribbon, sphere } from './gl';

const C = {
  skin: [0.80, 0.57, 0.43],
  skinShade: [0.72, 0.48, 0.36],
  lip: [0.64, 0.36, 0.32],
  hair: [0.085, 0.07, 0.065],
  beard: [0.14, 0.105, 0.09],
  navy: [0.135, 0.165, 0.31],
  lapel: [0.10, 0.125, 0.245],
  shirt: [0.96, 0.96, 0.98],
  trousers: [0.20, 0.215, 0.28],
  shoe: [0.30, 0.18, 0.12],
  sole: [0.90, 0.87, 0.84],
  white: [0.97, 0.96, 0.95],
  iris: [0.17, 0.09, 0.055],
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (v) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};

/* ---------- head surfaces ---------- */
const HEAD = [0.158, 0.192, 0.168];
const headPoint = (d, grow = 1) => {
  const jaw = 1 - 0.2 * Math.max(0, -d[1]) ** 2.4;
  return [d[0] * HEAD[0] * jaw * grow, d[1] * HEAD[1] * grow, d[2] * HEAD[2] * grow];
};
const onHead = (x, y, lift = 1) => headPoint(unit([x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))]), lift);

/* Shells dip under the skin outside their region, which gives clean hairlines. */
const shell = (field, thickness) =>
  blob((d) => headPoint(d, 1 + clamp(field(d) * 0.7, -0.06, thickness)), 56, 72);

const hairField = ([x, y, z]) => {
  const line = z > 0 ? 0.2 + 0.4 * smooth(z / 0.75) : 0.2 - 0.62 * smooth(-z / 0.8);
  const top = y - line;
  const sideburn = Math.min(Math.abs(x) - 0.84, y + 0.24, 0.48 - z, z - 0.02);
  return Math.max(top, sideburn);
};

const beardField = ([x, y, z]) => {
  const line = -0.39 + 0.3 * smooth((Math.abs(x) - 0.4) / 0.5);
  const mouth = (Math.hypot(x / 0.25, (y + 0.555) / 0.07) - 1) * 0.16;
  return Math.min(line - y, z - 0.04, mouth);
};

export const createCharacter = () => {
  const ball = sphere();
  const oval = (color, p, s, r, shine) => part(ball, color, p, s, r, shine);

  /* ---------- head ---------- */
  const eyes = [-1, 1].map((side) => {
    const at = onHead(side * 0.37, 0.03, 0.985);
    const pupil = node([0, 0, 0.009], [
      oval(C.iris, [0, 0, 0], [0.0125, 0.0135, 0.007], [0, 0, 0], 0.5),
      oval(C.white, [0.004, 0.005, 0.006], [0.003, 0.003, 0.002]),
    ]);
    const eye = node(at, [oval(C.white, [0, 0, 0], [0.028, 0.0175, 0.012])], [pupil]);
    return { eye, pupil };
  });

  const face = [
    part(blob((d) => headPoint(d), 36, 48), C.skin),
    part(shell(hairField, 0.075), C.hair, [0, 0.003, 0], [1, 1.015, 1], [0, 0, 0], 0.04),
    part(shell(beardField, 0.05), C.beard, [0, 0, 0], [1, 1, 1], [0, 0, 0], 0.02),
    // brows
    ...[-1, 1].map((s) => oval(C.hair, onHead(s * 0.37, 0.22, 1.02), [0.043, 0.0095, 0.012], [0, s * 0.35, -s * 0.07])),
    // nose
    oval(C.skin, onHead(0, -0.07, 0.99), [0.017, 0.047, 0.022], [-0.28, 0, 0]),
    oval(C.skinShade, onHead(0, -0.25, 1.045), [0.029, 0.021, 0.027]),
    // moustache and smile
    ...[-1, 1].map((s) => oval(C.beard, onHead(s * 0.13, -0.435, 1.045), [0.035, 0.012, 0.012], [0, s * 0.2, -s * 0.2])),
    oval(C.lip, onHead(0, -0.555, 1.012), [0.034, 0.0085, 0.009]),
    ...[-1, 1].map((s) => oval(C.lip, onHead(s * 0.2, -0.535, 1.012), [0.016, 0.0065, 0.007], [0, s * 0.25, s * 0.45])),
    // ears
    ...[-1, 1].map((s) => oval(C.skin, [s * 0.158, -0.012, -0.008], [0.022, 0.044, 0.028], [0, s * 0.3, -s * 0.12])),
  ];
  const head = node([0, 0.235, 0.012], face, eyes.map((e) => e.eye));
  head.s = [1.16, 1.14, 1.16];
  const neck = node([0, 0.535, 0], [part(limb(0.1, 0.062, 0.068), C.skin, [0, 0.11, 0])], [head]);

  /* ---------- torso ---------- */
  const jacket = [
    [0, -0.07], [0.12, -0.06], [0.163, -0.025], [0.158, 0.06], [0.15, 0.14], [0.163, 0.24],
    [0.188, 0.34], [0.205, 0.43], [0.19, 0.49], [0.13, 0.535], [0.07, 0.557], [0, 0.56],
  ];
  const DEPTH = 0.66;
  const radiusAt = (y) => {
    const i = Math.max(1, jacket.findIndex(([, h]) => h >= y));
    const [r0, y0] = jacket[i - 1];
    const [r1, y1] = jacket[i];
    return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  };
  const chest = (x, y, lift) => {
    const r = radiusAt(y);
    return [x, y, DEPTH * Math.sqrt(Math.max(0, r * r - x * x)) + lift];
  };
  const opening = (v) => 0.004 + 0.07 * v ** 0.9;
  const band = (from, to, lift, y0 = 0.17, y1 = 0.545) =>
    ribbon((v) => {
      const y = y0 + (y1 - y0) * v;
      return [chest(from(v), y, lift), chest(to(v), y, lift)];
    });

  const torsoParts = [
    part(lathe(jacket, DEPTH, 32), C.navy),
    part(band((v) => -opening(v), opening, 0.006), C.shirt),
    ...[-1, 1].map((s) => {
      const inner = (v) => s * opening(v);
      const outer = (v) => s * (opening(v) + 0.008 + 0.028 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.8));
      return part(s < 0 ? band(outer, inner, 0.012) : band(inner, outer, 0.012), C.lapel);
    }),
    // open collar: a notch of skin with a flap lying along each side
    part(ribbon((v) => {
      const y = 0.475 + 0.075 * v;
      return [chest(-0.028 * v, y, 0.01), chest(0.028 * v, y, 0.01)];
    }), C.skin),
    ...[-1, 1].map((s) => part(ribbon((v) => {
      const y = 0.462 + 0.093 * v;
      const inner = 0.004 + 0.032 * v;
      const edges = [chest(s * inner, y, 0.016), chest(s * (inner + 0.004 + 0.026 * Math.sin(v * 2.4)), y, 0.016)];
      return s < 0 ? edges.reverse() : edges;
    }), C.shirt)),
    ...[0.27, 0.35, 0.43].map((y) => oval([0.75, 0.75, 0.8], chest(0, y, 0.011), [0.0065, 0.0065, 0.004])),
    oval(C.lapel, chest(0, 0.135, 0.002), [0.012, 0.012, 0.008]),
  ];

  /* ---------- arms ---------- */
  const arm = (side) => {
    const hand = node([0, -0.245, 0], [
      oval(C.skin, [0, -0.045, 0.004], [0.027, 0.05, 0.036]),
      oval(C.skin, [-side * 0.012, -0.03, 0.033], [0.012, 0.027, 0.013], [-0.5, 0, 0]),
    ]);
    const elbow = node([0, -0.255, 0], [
      part(limb(0.225, 0.05, 0.042), C.navy),
      part(limb(0.012, 0.037, 0.036), C.shirt, [0, -0.255, 0]),
    ], [hand]);
    const shoulder = node([side * 0.198, 0.44, 0], [
      oval(C.navy, [-side * 0.03, -0.012, 0], [0.068, 0.058, 0.062]),
      part(limb(0.255, 0.062, 0.049), C.navy),
    ], [elbow]);
    return { shoulder, elbow, hand };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const torso = node([0, 0.015, 0], torsoParts, [neck, armL.shoulder, armR.shoulder]);

  /* ---------- legs ---------- */
  const leg = (side) => {
    const foot = node([0, -0.415, 0], [
      oval(C.shoe, [0, -0.025, 0.048], [0.065, 0.05, 0.125], [0, 0, 0], 0.3),
      oval(C.sole, [0, -0.058, 0.048], [0.069, 0.019, 0.13]),
    ]);
    const knee = node([0, -0.42, 0], [part(limb(0.39, 0.067, 0.05), C.trousers)], [foot]);
    const hip = node([side * 0.082, 0, 0], [part(limb(0.42, 0.083, 0.067), C.trousers)], [knee]);
    return { hip, knee, foot };
  };
  const legL = leg(1);
  const legR = leg(-1);

  const hips = node([0, 0.91, 0], [oval(C.trousers, [0, -0.015, 0], [0.145, 0.09, 0.1])], [torso, legL.hip, legR.hip]);
  const root = node([0, 0, 0], [], [hips]);

  return { root, hips, torso, neck, head, eyes, armL, armR, legL, legR };
};

/* ---------- animation ---------- */
const mix = (a, b, t) => a + (b - a) * t;

/*
 * pose: { time, phase, walk, bodyYaw, twist, headYaw, headPitch, eyeX, eyeY,
 *         blink, wave, point, pointSide, pointAngle, hop }
 */
export const applyPose = (c, o) => {
  const s = Math.sin(o.phase);
  const k = Math.cos(o.phase);
  const w = o.walk;
  const breath = Math.sin(o.time * 2.1) * (1 - w);

  c.root.r[1] = o.bodyYaw;
  c.root.p[1] = o.hop;
  c.hips.p[1] = 0.91 - 0.045 * w * s * s + 0.004 * breath;
  c.hips.r[1] = 0.09 * w * s;
  c.torso.r = [0.07 * w + 0.008 * breath, o.twist - 0.17 * w * s, 0.015 * Math.sin(o.time * 0.8) * (1 - w)];

  c.neck.r = [o.headPitch * 0.35, o.headYaw * 0.4 + 0.06 * w * s, 0];
  c.head.r = [o.headPitch * 0.65, o.headYaw * 0.6, -o.headYaw * 0.07];

  for (const { eye, pupil } of c.eyes) {
    eye.s[1] = 1 - 0.9 * o.blink;
    pupil.p[0] = o.eyeX * 0.009;
    pupil.p[1] = -o.eyeY * 0.005;
  }

  const legs = [[c.legL, -s, Math.max(0, k)], [c.legR, s, Math.max(0, -k)]];
  for (const [leg, swing, lift] of legs) {
    leg.hip.r[0] = 0.52 * w * swing - 0.04 * w;
    leg.knee.r[0] = w * (0.1 + 0.95 * lift);
    leg.foot.r[0] = -leg.hip.r[0] * 0.35 - w * 0.4 * lift;
  }

  const arms = [[c.armL, 1, s], [c.armR, -1, -s]];
  for (const [arm, side, swing] of arms) {
    let rx = 0.48 * w * swing;
    let rz = side * (0.1 + 0.012 * breath);
    let ex = -0.18 - 0.28 * w * (1 - swing * 0.5);
    let ez = 0;
    if (side === o.pointSide && o.point > 0) {
      rx = mix(rx, -0.38, o.point);
      rz = mix(rz, side * o.pointAngle, o.point);
      ex = mix(ex, -0.12, o.point);
    }
    if (side === -1 && o.wave > 0) {
      rx = mix(rx, -0.22, o.wave);
      rz = mix(rz, -1.75, o.wave);
      ex = mix(ex, -0.1, o.wave);
      ez = mix(ez, -1.15 + 0.42 * Math.sin(o.time * 10), o.wave);
    }
    arm.shoulder.r = [rx, 0, rz];
    arm.elbow.r = [ex, 0, ez];
  }
};
