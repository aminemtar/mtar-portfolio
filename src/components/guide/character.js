/* The rig for Amine's scanned model: joint pivots (metres) and how a pose moves them. */
import { compose, multiply, translation } from './gl';

/* [parent, pivot] in the order the vertex weights refer to them */
const SKELETON = [
  [-1, [0, 0.93, 0]],
  [0, [0, 1.04, 0]],
  [1, [0, 1.53, -0.01]],
  [1, [0.18, 1.34, -0.005]],
  [3, [0.197, 1.11, 0]],
  [1, [-0.18, 1.34, -0.005]],
  [5, [-0.197, 1.11, 0]],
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
 *         wave, talk, point, pointSide }
 * Returns one skinning matrix per bone.
 *
 * Shoulders and elbows only swing forward and back. The scan's sleeves were joined to
 * the jacket, so sideways or twisting rotations would bend them like rubber.
 */
export const solvePose = (o) => {
  const s = Math.sin(o.phase);
  const k = Math.cos(o.phase);
  const w = o.walk;
  const still = 1 - w;
  const breath = Math.sin(o.time * 2.1) * still;
  const r = SKELETON.map(() => [0, 0, 0]);

  r[HIPS] = [0, 0.035 * w * s, 0];
  r[CHEST] = [0.025 * w + 0.004 * breath, -0.06 * w * s, 0];
  r[HEAD] = [
    clamp(o.headPitch, -0.16, 0.12) + 0.015 * o.talk * Math.sin(o.time * 6.5),
    clamp(o.headYaw, -NECK_YAW, NECK_YAW),
    0,
  ];

  const legs = [[HIP_L, KNEE_L, FOOT_L, -s, Math.max(0, k)], [HIP_R, KNEE_R, FOOT_R, s, Math.max(0, -k)]];
  for (const [hip, knee, foot, swing, lift] of legs) {
    r[hip][0] = 0.32 * w * swing - 0.02 * w;
    r[knee][0] = w * (0.05 + 0.6 * lift);
    r[foot][0] = -r[hip][0] * 0.4 - w * 0.26 * lift;
  }

  const arms = [[ARM_L, ELBOW_L, 1, s], [ARM_R, ELBOW_R, -1, -s]];
  for (const [shoulder, elbow, side, swing] of arms) {
    // Walking: each arm swings opposite its leg, folding a little on the way forward.
    let rx = 0.27 * w * swing + 0.015 * breath * side;
    let ex = -0.04 - w * (0.14 + 0.24 * Math.max(0, -swing));
    // Explaining: forearms come up and move with the words.
    if (o.talk > 0) {
      const lead = side === o.pointSide ? 1 : 0.45;
      const beat = Math.sin(o.time * 4 + (side > 0 ? 0 : 1.9));
      rx = mix(rx, -0.13 - 0.03 * beat, o.talk * lead);
      ex = mix(ex, -0.75 - 0.16 * beat, o.talk * lead);
    }
    // Presenting a card: the near arm reaches forward, toward where the body faces.
    if (side === o.pointSide && o.point > 0) {
      rx = mix(rx, -0.5, o.point);
      ex = mix(ex, -0.55, o.point);
    }
    // Waving: right hand up by the shoulder, rocking from the elbow.
    if (side === -1 && o.wave > 0) {
      rx = mix(rx, -0.45, o.wave);
      ex = mix(ex, -1.7 + 0.28 * Math.sin(o.time * 9), o.wave);
    }
    r[shoulder] = [rx, 0, 0];
    r[elbow] = [ex, 0, 0];
  }

  const root = compose([0, o.hop - 0.016 * w * s * s, 0], [0, o.bodyYaw, 0], [1, 1, 1]);
  const world = [];
  SKELETON.forEach(([parent, pivot], i) => {
    const local = multiply(compose(pivot, r[i], [1, 1, 1]), translation(pivot.map((v) => -v)));
    world[i] = multiply(parent < 0 ? root : world[parent], local);
  });
  return world;
};
