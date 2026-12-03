/* The rig for Amine's scanned model: joint pivots (metres) and how a pose moves them. */
import { compose, multiply, translation } from './gl';

/* [parent, pivot] in the order the vertex weights refer to them */
const SKELETON = [
  [-1, [0, 0.93, 0]],
  [0, [0, 1.04, 0]],
  [1, [0, 1.53, -0.01]],
  [1, [0.175, 1.345, -0.004]],
  [3, [0.198, 1.11, 0.005]],
  [1, [-0.175, 1.345, -0.004]],
  [5, [-0.198, 1.11, 0.005]],
  [0, [0.085, 0.9, 0]],
  [7, [0.105, 0.5, 0]],
  [8, [0.125, 0.09, -0.02]],
  [0, [-0.085, 0.9, 0]],
  [10, [-0.105, 0.5, 0]],
  [11, [-0.125, 0.09, -0.02]],
];
const [HIPS, CHEST, HEAD, ARM_L, ELBOW_L, ARM_R, ELBOW_R, HIP_L, KNEE_L, FOOT_L, HIP_R, KNEE_R, FOOT_R] =
  SKELETON.keys();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;

/* How far the scanned neck can bend and still look natural; the body turns for the rest. */
export const NECK_YAW = 0.45;

/*
 * pose: { time, phase, walk, bodyYaw, headYaw, headPitch, hop,
 *         wave, talk, point, pointSide, pointAngle }
 * Returns one skinning matrix per bone.
 */
export const solvePose = (o) => {
  const s = Math.sin(o.phase);
  const k = Math.cos(o.phase);
  const w = o.walk;
  const still = 1 - w;
  const breath = Math.sin(o.time * 2.1) * still;
  const sway = Math.sin(o.time * 0.9) * still;
  const r = SKELETON.map(() => [0, 0, 0]);

  r[HIPS] = [0, 0.06 * w * s, 0.012 * sway];
  r[CHEST] = [0.035 * w + 0.007 * breath, -0.12 * w * s, -0.016 * sway];
  r[HEAD] = [
    clamp(o.headPitch, -0.16, 0.12) + 0.018 * o.talk * Math.sin(o.time * 6.5),
    clamp(o.headYaw, -NECK_YAW, NECK_YAW),
    0.012 * sway,
  ];

  const legs = [[HIP_L, KNEE_L, FOOT_L, -s, Math.max(0, k)], [HIP_R, KNEE_R, FOOT_R, s, Math.max(0, -k)]];
  for (const [hip, knee, foot, swing, lift] of legs) {
    r[hip][0] = 0.36 * w * swing - 0.025 * w;
    r[hip][2] = -0.012 * sway;
    r[knee][0] = w * (0.06 + 0.7 * lift);
    r[foot][0] = -r[hip][0] * 0.38 - w * 0.28 * lift;
  }

  const arms = [[ARM_L, ELBOW_L, 1, s], [ARM_R, ELBOW_R, -1, -s]];
  for (const [shoulder, elbow, side, swing] of arms) {
    // Walking: opposite arm to leg, elbow folding as the arm comes forward.
    let rx = 0.36 * w * swing + 0.025 * breath * side;
    let rz = side * (0.012 + 0.01 * breath);
    let ex = -0.1 - w * (0.2 + 0.28 * Math.max(0, -swing)) - 0.025 * sway * side;
    let ez = 0;
    // Talking: hands come up and move with the words.
    if (o.talk > 0) {
      const beat = Math.sin(o.time * 4.2 + (side > 0 ? 0 : 1.9));
      const lead = side === o.pointSide ? 1 : 0.55;
      rx = mix(rx, -0.2 - 0.05 * beat, o.talk * lead);
      rz = mix(rz, side * 0.09, o.talk * lead);
      ex = mix(ex, -1.05 - 0.2 * beat, o.talk * lead);
      ez = mix(ez, -side * (0.12 - 0.14 * beat), o.talk * lead);
    }
    // Pointing: the whole arm reaches toward the card.
    if (side === o.pointSide && o.point > 0) {
      rx = mix(rx, -0.38, o.point);
      rz = mix(rz, side * clamp(o.pointAngle * 0.55, 0.35, 1.0), o.point);
      ex = mix(ex, -0.3, o.point);
      ez = mix(ez, side * 0.3, o.point);
    }
    // Waving: right hand up, forearm swinging from the elbow.
    if (side === -1 && o.wave > 0) {
      rx = mix(rx, -0.22, o.wave);
      rz = mix(rz, -0.55, o.wave);
      ex = mix(ex, -0.25, o.wave);
      ez = mix(ez, -1.95 + 0.34 * Math.sin(o.time * 9), o.wave);
    }
    r[shoulder] = [rx, 0, rz];
    r[elbow] = [ex, 0, ez];
  }

  const root = compose([0, o.hop - 0.024 * w * s * s, 0], [0, o.bodyYaw, 0], [1, 1, 1]);
  const world = [];
  SKELETON.forEach(([parent, pivot], i) => {
    const local = multiply(compose(pivot, r[i], [1, 1, 1]), translation(pivot.map((v) => -v)));
    world[i] = multiply(parent < 0 ? root : world[parent], local);
  });
  return world;
};
