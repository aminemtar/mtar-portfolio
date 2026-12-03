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
const [HIPS, CHEST, HEAD, , , , , HIP_L, KNEE_L, FOOT_L, HIP_R, KNEE_R, FOOT_R] =
  SKELETON.keys();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* How far the scanned neck can bend and still look natural; the body turns for the rest. */
export const NECK_YAW = 0.45;

/*
 * pose: { time, phase, walk, bodyYaw, headYaw, headPitch, hop }
 * Returns one skinning matrix per bone. The arms are part of the chest on purpose:
 * the scan's sleeves are one surface with the jacket, and bending them distorts the body.
 */
export const solvePose = (o) => {
  const s = Math.sin(o.phase);
  const k = Math.cos(o.phase);
  const w = o.walk;
  const breath = Math.sin(o.time * 2.1) * (1 - w);
  const r = SKELETON.map(() => [0, 0, 0]);

  r[HIPS] = [0, 0.03 * w * s, 0];
  r[CHEST] = [0.025 * w + 0.004 * breath, -0.045 * w * s, 0];
  r[HEAD] = [clamp(o.headPitch, -0.16, 0.12), clamp(o.headYaw, -NECK_YAW, NECK_YAW), 0];

  const legs = [[HIP_L, KNEE_L, FOOT_L, -s, Math.max(0, k)], [HIP_R, KNEE_R, FOOT_R, s, Math.max(0, -k)]];
  for (const [hip, knee, foot, swing, lift] of legs) {
    r[hip][0] = 0.27 * w * swing - 0.02 * w;
    r[knee][0] = w * (0.04 + 0.5 * lift);
    r[foot][0] = -r[hip][0] * 0.4 - w * 0.22 * lift;
  }

  const root = compose([0, o.hop - 0.016 * w * s * s, 0], [0, o.bodyYaw, 0], [1, 1, 1]);
  const world = [];
  SKELETON.forEach(([parent, pivot], i) => {
    const local = multiply(compose(pivot, r[i], [1, 1, 1]), translation(pivot.map((v) => -v)));
    world[i] = multiply(parent < 0 ? root : world[parent], local);
  });
  return world;
};
