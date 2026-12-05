/*
 * Amine's skeleton and how it moves.
 * walk.json holds the joints and the walk cycle taken from the rigged FBX of his scan;
 * standing, looking around and the gestures are layered on top here.
 */
import { compose, multiply, translation } from './gl';
import clip from './walk.json';

const bone = (name) => clip.names.indexOf(name);
const SPINE = bone('Spine2');
const NECK = bone('Neck');
const HEAD = bone('Head');
const ARMS = [
  [bone('LeftArm'), bone('LeftForeArm'), bone('LeftHand'), 1],
  [bone('RightArm'), bone('RightForeArm'), bone('RightHand'), -1],
];

/* Seconds and metres covered by one full walk cycle (two steps). */
export const CYCLE_SECONDS = clip.duration;
export const STRIDE_METRES = clip.stride;

/* How far the neck can turn and still look natural; the body turns for the rest. */
export const NECK_YAW = 0.45;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- quaternions [x, y, z, w], rotations in the standing pose's world axes ---------- */
const IDENTITY = [0, 0, 0, 1];
const axis = (i, angle) => {
  const q = [0, 0, 0, Math.cos(angle / 2)];
  q[i] = Math.sin(angle / 2);
  return q;
};
const around = (direction, angle) => {
  const s = Math.sin(angle / 2) / Math.hypot(...direction);
  return [direction[0] * s, direction[1] * s, direction[2] * s, Math.cos(angle / 2)];
};
const product = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const blend = (a, b, t) => {
  const sign = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = a.map((v, i) => mix(v, b[i] * sign, t));
  const length = Math.hypot(...q);
  return q.map((v) => v / length);
};
const matrix = ([x, y, z, w]) =>
  new Float32Array([
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ]);

/* The walk cycle at a given phase (radians, 2π per cycle), eased in by `amount`. */
const stride = (phase, amount) => {
  const turns = phase / (2 * Math.PI);
  const at = (turns - Math.floor(turns)) * (clip.frames.length - 1);
  const i = Math.floor(at);
  const t = at - i;
  const [offsetA, a] = clip.frames[i];
  const [offsetB, b] = clip.frames[Math.min(i + 1, clip.frames.length - 1)];
  return {
    offset: offsetA.map((v, k) => mix(v, offsetB[k], t) * amount),
    rotations: clip.names.map((_, j) => {
      const q = blend(a.slice(j * 4, j * 4 + 4), b.slice(j * 4, j * 4 + 4), t);
      return blend(IDENTITY, q, amount);
    }),
  };
};

/*
 * pose: { time, phase, walk, bodyYaw, headYaw, headPitch, hop,
 *         wave, talk, point, pointSide, lift }
 * Returns one skinning matrix per bone.
 */
export const solvePose = (o) => {
  const { offset, rotations: q } = stride(o.phase, o.walk);
  const still = 1 - o.walk;
  const breath = Math.sin(o.time * 2.1) * still;
  const add = (i, extra) => {
    q[i] = product(extra, q[i]);
  };

  add(SPINE, axis(0, 0.006 * breath));
  const yaw = clamp(o.headYaw, -NECK_YAW, NECK_YAW);
  const pitch = clamp(o.headPitch, -0.16, 0.12) + 0.015 * o.talk * Math.sin(o.time * 6.5);
  add(NECK, product(axis(1, yaw * 0.4), axis(0, pitch * 0.4)));
  add(HEAD, product(axis(1, yaw * 0.6), axis(0, pitch * 0.6)));

  for (const [arm, forearm, hand, side] of ARMS) {
    add(arm, axis(0, 0.012 * breath * side));
    const along = clip.pivots[hand].map((v, k) => v - clip.pivots[forearm][k]);
    // shoulder: forward raise, out: away from the body, elbow: bend, turn: palm upward
    const gesture = (amount, shoulder, out, elbow, turn) => {
      if (amount <= 0) return;
      const upper = product(axis(2, side * out), axis(0, shoulder));
      const lower = product(axis(0, elbow), around(along, -side * turn * 0.55));
      q[arm] = blend(q[arm], upper, amount);
      q[forearm] = blend(q[forearm], lower, amount);
      q[hand] = blend(q[hand], around(along, -side * turn * 0.45), amount);
    };
    // Explaining: forearms come up and move with the words.
    const lead = side === o.pointSide ? 1 : 0.45;
    const beat = Math.sin(o.time * 4 + (side > 0 ? 0 : 1.9));
    gesture(o.talk * lead, -0.3 - 0.05 * beat, 0.12, -1.05 - 0.18 * beat, 0.8);
    // Presenting a card: the near arm comes up high, open palm toward what he is showing.
    if (side === o.pointSide) {
      gesture(o.point, -1.22 - 0.35 * (o.lift ?? 0), 0.34, -0.9 + 0.2 * (o.lift ?? 0), 1.4);
    }
    // Waving: right hand up beside the head, rocking from the elbow.
    if (side === -1) gesture(o.wave, -0.7, 0.5 + 0.16 * Math.sin(o.time * 9), -1.9, 0);
  }

  const root = compose([0, o.hop, 0], [0, o.bodyYaw, 0], [1, 1, 1]);
  const world = [];
  clip.parents.forEach((parent, i) => {
    const pivot = clip.pivots[i];
    const moved = parent < 0 ? pivot.map((v, k) => v + offset[k]) : pivot;
    const local = multiply(
      multiply(translation(moved), matrix(q[i])),
      translation(pivot.map((v) => -v)),
    );
    world[i] = multiply(parent < 0 ? root : world[parent], local);
  });
  return world;
};
