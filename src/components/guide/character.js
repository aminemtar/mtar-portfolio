/* The rig for Amine's scanned model: joint pivots (metres) and how a pose moves them. */
import { compose, multiply, translation } from './gl';

/* [parent, pivot] in the order the vertex weights refer to them */
const SKELETON = [
  [-1, [0, 0.93, 0]],
  [0, [0, 1.04, 0]],
  [1, [0, 1.53, -0.01]],
  [1, [0.172, 1.38, 0]],
  [3, [0.205, 1.11, 0.005]],
  [1, [-0.172, 1.38, 0]],
  [5, [-0.205, 1.11, 0.005]],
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

/*
 * pose: { time, phase, walk, bodyYaw, twist, headYaw, headPitch,
 *         wave, point, pointSide, pointAngle, hop }
 * Returns one skinning matrix per bone.
 */
export const solvePose = (o) => {
  const s = Math.sin(o.phase);
  const k = Math.cos(o.phase);
  const w = o.walk;
  const breath = Math.sin(o.time * 2.1) * (1 - w);
  const r = SKELETON.map(() => [0, 0, 0]);

  r[HIPS] = [0, 0.07 * w * s, 0];
  r[CHEST] = [0.045 * w + 0.006 * breath, o.twist - 0.13 * w * s, 0.01 * Math.sin(o.time * 0.8) * (1 - w)];
  // A scanned collar only tolerates so much neck turn; the chest and body do the rest.
  r[HEAD] = [clamp(o.headPitch, -0.35, 0.28), clamp(o.headYaw, -0.95, 0.95), -o.headYaw * 0.05];

  const legs = [[HIP_L, KNEE_L, FOOT_L, -s, Math.max(0, k)], [HIP_R, KNEE_R, FOOT_R, s, Math.max(0, -k)]];
  for (const [hip, knee, foot, swing, lift] of legs) {
    r[hip][0] = 0.4 * w * swing - 0.03 * w;
    r[knee][0] = w * (0.06 + 0.72 * lift);
    r[foot][0] = -r[hip][0] * 0.35 - w * 0.3 * lift;
  }

  const arms = [[ARM_L, ELBOW_L, 1, s], [ARM_R, ELBOW_R, -1, -s]];
  for (const [shoulder, elbow, side, swing] of arms) {
    let rx = 0.3 * w * swing;
    let rz = side * 0.006 * breath;
    let ex = -0.12 * w * (1 - swing);
    let ez = 0;
    // The scan's sleeves meet the jacket, so gestures stay small and lead with the forearm.
    if (side === o.pointSide && o.point > 0) {
      const raise = clamp((o.pointAngle - 0.65) / 1.45, 0, 1);
      rx = mix(rx, -0.12, o.point);
      rz = mix(rz, side * (0.03 + 0.05 * raise), o.point);
      ex = mix(ex, -0.55, o.point);
      ez = mix(ez, side * (0.18 + 0.32 * raise), o.point);
    }
    if (side === -1 && o.wave > 0) {
      rx = mix(rx, -0.18, o.wave);
      rz = mix(rz, -0.26, o.wave);
      ex = mix(ex, -0.3, o.wave);
      ez = mix(ez, -1.8 + 0.28 * Math.sin(o.time * 10), o.wave);
    }
    r[shoulder] = [rx, 0, rz];
    r[elbow] = [ex, 0, ez];
  }

  const root = compose([0, o.hop - 0.028 * w * s * s, 0], [0, o.bodyYaw, 0], [1, 1, 1]);
  const world = [];
  SKELETON.forEach(([parent, pivot], i) => {
    const local = multiply(compose(pivot, r[i], [1, 1, 1]), translation(pivot.map((v) => -v)));
    world[i] = multiply(parent < 0 ? root : world[parent], local);
  });
  return world;
};
