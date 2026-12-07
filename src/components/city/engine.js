/* The game loop: walking, collisions, camera, the guide, and which building you are standing at. */
import { createCityRenderer, lookAt, multiply, perspective, translation } from './gl';
import { buildWorld } from './world';
import { MOODS, mixMood } from './mood';
import { loadModel } from '../guide/gl';
import { solvePose } from '../guide/character';
import { STRIDE_METRES } from '../guide/character';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const dampAngle = (a, b, rate, dt) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * (1 - Math.exp(-rate * dt));
};
const RADIUS = 0.55;
const NEAR = 7;

export const startCity = ({ intro = false, mood: initialMood = 'golden', onTravel, canvas, minimap, t, copy, onNear, onOpen, onReady, onError }) => {
  let renderer;
  let world;
  try {
    renderer = createCityRenderer(canvas);
    if (!renderer) return null;
    world = buildWorld(renderer, t, copy);
  } catch (error) {
    onError?.(error);
    return null;
  }
  const abort = new AbortController();
  // the city is shown as soon as it is built; the character appears when his model arrives
  requestAnimationFrame(() => onReady?.());
  loadModel(`${import.meta.env.BASE_URL}guide/`, abort.signal).then((m) => { renderer.setCharacter(m); }).catch(() => {});

  /* soft shadow under the guide */
  const shadowCanvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  { const g = shadowCanvas.getContext('2d'); const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30); grad.addColorStop(0, 'rgb(120,112,140)'); grad.addColorStop(1, 'rgb(255,255,255)'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = grad; g.fillRect(0, 0, 64, 64); }
  const shadowTexture = renderer.makeTexture(shadowCanvas, { repeat: false, mipmap: false });
  const shadowVerts = new Float32Array(72);
  const writeShadow = (x, z) => {
    const r = 0.95; const y = 0.16;
    const c = [[x - r, z + r, 0, 0], [x + r, z + r, 1, 0], [x + r, z - r, 1, 1], [x - r, z - r, 0, 1]];
    let o = 0;
    for (const i of [0, 1, 2, 0, 2, 3]) { const [px, pz, u, v] = c[i]; shadowVerts.set([px, y, pz, 0, 1, 0, u, v, 1, 1, 1, 0], o); o += 12; }
  };
  writeShadow(0, 0);
  const shadowMesh = renderer.makeMesh(shadowVerts.slice());
  const batches = [...world.batches, { mesh: shadowMesh, texture: shadowTexture, flat: true, blend: true }];

  /* ----- light sprites, floating markers and the mood of the day ----- */
  const sprite = (draw) => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const g = c.getContext('2d'); const img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const v = draw(((x + 0.5) / 32 - 1), ((y + 0.5) / 32 - 1));
      const k = Math.round(255 * Math.min(1, Math.max(0, v)));
      img.data.set([k, k, k, 255], (y * 64 + x) * 4);
    }
    g.putImageData(img, 0, 0);
    return renderer.makeTexture(c, { repeat: false, mipmap: false });
  };
  const softTex = sprite((x, y) => { const r = Math.min(1, Math.hypot(x, y)); return (1 - r) * (1 - r) * (1 - r * 0.2); });
  const ringTex = sprite((x, y) => { const r = Math.hypot(x, y); const d = Math.abs(r - 0.72); return Math.max(0, 1 - d / 0.14) * (r < 0.95 ? 1 : 0) + Math.max(0, 0.25 * (1 - r)); });
  const softGlow = renderer.makeGlow(1300);
  const ringGlow = renderer.makeGlow(48);
  const markerMesh = renderer.makeMesh(new Float32Array(world.pois.length * 24 * 12));
  const markerVerts = new Float32Array(world.pois.length * 24 * 12);
  batches.push({ mesh: markerMesh, texture: world.plainTexture, flat: true });
  const hexRgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const brand = new Map(world.pois.map((p) => [p.id, hexRgb(p.color.length === 7 ? p.color : '#7c6bff')]));
  let moodName = MOODS[initialMood] ? initialMood : 'golden';
  let moodFrom = MOODS[moodName]; let moodTo = moodFrom; let moodT = 1; let current = moodFrom;

  const player = { x: 0, z: 13, yaw: Math.PI, speed: 0 };
  const cam = { yaw: 0, pitch: 0.3, dist: 6.5 };
  let camDist = null;
  const pose = { time: 0, phase: 0, walk: 0, bodyYaw: Math.PI, headYaw: 0, headPitch: 0, hop: 0, wave: 0, talk: 0, point: 0, pointSide: 1 };
  const keys = new Set();
  let stick = { x: 0, y: 0 };
  let run = false;
  let latch = false;
  let turn = 0;
  let zoom = 0;
  let near = null;
  let auto = null; // { path, i, poi, stuck }

  /* ----- guided walking: follow the avenues, round the fountain, then up to the door ----- */
  const AXIS = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
  const ORDER = ['north', 'east', 'south', 'west'];
  const ringAngle = (name) => Math.atan2(AXIS[name][0], -AXIS[name][1]);
  const ringPoint = (a, r = 11.5) => [Math.sin(a) * r, -Math.cos(a) * r];
  const avenueOf = (x, z) => {
    if (Math.hypot(x, z) < 17) return null;
    return Math.abs(x) < Math.abs(z) ? (z < 0 ? 'north' : 'south') : (x > 0 ? 'east' : 'west');
  };
  const planPath = (poi) => {
    const path = [];
    const from = avenueOf(player.x, player.z);
    const to = poi.avenue;
    const axial = (name, pt) => (AXIS[name][0] === 0 ? [0, pt[1]] : [pt[0], 0]);
    let startAngle;
    if (from === to) {
      path.push(axial(to, [player.x, player.z]), axial(to, [poi.door.x, poi.door.z]));
    } else {
      if (from) {
        const onAxis = axial(from, [player.x, player.z]);
        path.push(onAxis, ringPoint(ringAngle(from)));
        startAngle = ringAngle(from);
      } else {
        startAngle = Math.atan2(player.x, -player.z);
        path.push(ringPoint(startAngle));
      }
      const endAngle = ringAngle(to);
      let diff = ((endAngle - startAngle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.35));
      for (let k = 1; k <= steps; k += 1) path.push(ringPoint(startAngle + (diff * k) / steps));
      path.push(axial(to, [poi.door.x, poi.door.z]));
    }
    path.push([poi.door.x, poi.door.z]);
    return path;
  };
  const arrive = (poi) => {
    player.yaw = Math.atan2(-poi.facing[0], -poi.facing[1]);
    player.speed = 0;
    waveUntil = time + 1.8;
    auto = null;
    onTravel?.(null);
    findNear();
  };
  const goTo = (id) => {
    const poi = world.pois.find((q) => q.id === id);
    if (!poi) return;
    if (Math.hypot(poi.door.x - player.x, poi.door.z - player.z) < 3) { arrive(poi); return; }
    auto = { path: planPath(poi), i: 0, poi, since: time, lastD: Infinity, lastCheck: time };
    onTravel?.(id);
  };
  const cancelAuto = () => { if (auto) { auto = null; onTravel?.(null); } };
  let waveUntil = intro ? 1e9 : 1.2;
  let introLeave = intro ? 0 : 1;
  let entering = false;
  let time = 0;
  let last = performance.now();
  let frame = 0;
  let stopped = false;

  const resolve = () => {
    for (const c of world.colliders) {
      if (player.x > c.minX - RADIUS && player.x < c.maxX + RADIUS && player.z > c.minZ - RADIUS && player.z < c.maxZ + RADIUS) {
        const left = player.x - (c.minX - RADIUS); const right = c.maxX + RADIUS - player.x;
        const top = player.z - (c.minZ - RADIUS); const bottom = c.maxZ + RADIUS - player.z;
        const m = Math.min(left, right, top, bottom);
        if (m === left) player.x = c.minX - RADIUS; else if (m === right) player.x = c.maxX + RADIUS;
        else if (m === top) player.z = c.minZ - RADIUS; else player.z = c.maxZ + RADIUS;
      }
    }
    player.x = clamp(player.x, -world.bounds, world.bounds);
    player.z = clamp(player.z, -world.bounds, world.bounds);
  };

  const inside = (x, z) => world.colliders.some((c) => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ);

  const input = () => {
    let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    let iz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    ix += stick.x; iz += stick.y;
    const l = Math.hypot(ix, iz);
    if (l > 1) { ix /= l; iz /= l; }
    return [ix, iz, l];
  };

  const findNear = () => {
    let best = null; let bestD = NEAR;
    for (const p of world.pois) {
      const d = Math.hypot(p.door.x - player.x, p.door.z - player.z);
      if (d < bestD) { best = p; bestD = d; }
    }
    if (best !== near) {
      near = best;
      if (near) waveUntil = time + 1.8;
      onNear?.(near);
    }
  };

  const drawMap = () => {
    if (!minimap) return;
    const g = minimap.getContext('2d'); const S = minimap.width; const k = S / (world.bounds * 2 + 24); const c = S / 2;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#dff0e3'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#b9b7c9'; g.fillRect(c - 7 * k, 0, 14 * k, S); g.fillRect(0, c - 7 * k, S, 14 * k);
    g.beginPath(); g.arc(c, c, 17 * k, 0, 7); g.fillStyle = '#ece8f0'; g.fill();
    for (const p of world.pois) {
      g.fillStyle = p === near ? '#14162b' : p.color;
      g.save(); g.translate(c + p.x * k, c + p.z * k); g.rotate(Math.atan2(p.facing[0], p.facing[1]) * -1 + Math.PI);
      g.fillRect(-p.w * k / 2, -p.d * k / 2, p.w * k, p.d * k); g.restore();
    }
    g.save(); g.translate(c + player.x * k, c + player.z * k); g.rotate(-player.yaw + Math.PI);
    g.fillStyle = '#14162b'; g.beginPath(); g.moveTo(0, -6); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); g.restore();
  };

  const tick = (now) => {
    if (stopped) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    if (turn) cam.yaw += turn * 1.8 * dt;
    if (zoom) cam.dist = clamp(cam.dist + zoom * 5 * dt, 3.5, 11);
    if (entering && introLeave < 1) introLeave = Math.min(1, introLeave + dt / 2.8);
    const [ix, iz, mag0] = input();
    const mag = introLeave < 1 ? 0 : mag0;
    if (auto && mag > 0.08) cancelAuto();
    if (auto) {
      const wp = auto.path[auto.i];
      const dx = wp[0] - player.x; const dz = wp[1] - player.z; const d = Math.hypot(dx, dz);
      const finalLeg = auto.i === auto.path.length - 1;
      if (d < (finalLeg ? 0.45 : 1.6)) {
        if (finalLeg) arrive(auto.poi); else { auto.i += 1; auto.lastD = Infinity; auto.lastCheck = time; }
      } else {
        player.speed = damp(player.speed, finalLeg ? clamp(d * 2, 1.8, 8) : 8, 6, dt);
        player.yaw = dampAngle(player.yaw, Math.atan2(dx, dz), 10, dt);
        player.x += Math.sin(player.yaw) * player.speed * dt;
        player.z += Math.cos(player.yaw) * player.speed * dt;
        resolve();
        cam.yaw = dampAngle(cam.yaw, player.yaw + Math.PI, 2.2, dt);
        // if something blocks the way, do not leave him pushing a wall: finish the trip directly
        if (time - auto.lastCheck > 1.2) {
          if (auto.lastD - d < 0.8) { const poi = auto.poi; player.x = poi.door.x; player.z = poi.door.z; arrive(poi); }
          else { auto.lastD = d; auto.lastCheck = time; }
        }
      }
    } else {
      const target = mag > 0.08 ? (run || latch ? 6.6 : 3.6) * Math.min(1, mag) : 0;
      player.speed = damp(player.speed, target, 9, dt);
      if (mag > 0.08) {
        const fx = -Math.sin(cam.yaw); const fz = -Math.cos(cam.yaw);
        const rx = Math.cos(cam.yaw); const rz = -Math.sin(cam.yaw);
        const dx = fx * iz + rx * ix; const dz = fz * iz + rz * ix;
        player.yaw = dampAngle(player.yaw, Math.atan2(dx, dz), 12, dt);
        player.x += dx / Math.hypot(dx, dz) * player.speed * dt;
        player.z += dz / Math.hypot(dx, dz) * player.speed * dt;
        resolve();
      } else if (player.speed > 0.05) {
        player.x += Math.sin(player.yaw) * player.speed * dt;
        player.z += Math.cos(player.yaw) * player.speed * dt;
        resolve();
      }
    }
    findNear();

    const walking = player.speed > 0.4;
    pose.walk = damp(pose.walk, walking ? 1 : 0, 9, dt);
    if (pose.walk > 0.02) pose.phase += (player.speed / STRIDE_METRES) * Math.PI * 2 * dt;
    pose.bodyYaw = player.yaw;
    pose.time = time;
    pose.wave = damp(pose.wave, !walking && time < waveUntil ? 1 : 0, 7, dt);
    const bones = solvePose(pose);

    // camera behind the guide, pulled in when a wall is in the way
    const tx = player.x; const ty = 1.5; const tz = player.z;
    const dir = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)];
    // March out from the guide and stop at the first wall, then ease toward that distance so
    // passing a building never makes the camera snap in and out.
    let free = cam.dist;
    for (let d = 0.8; d <= cam.dist; d += 0.2) {
      if (ty + dir[1] * d < 30 && inside(tx + dir[0] * d, tz + dir[2] * d)) { free = Math.max(1.6, d - 0.5); break; }
    }
    camDist = camDist === null ? free : damp(camDist, free, free < camDist ? 16 : 2.2, dt);
    const dist = camDist;
    const eye = [tx + dir[0] * dist, Math.max(0.7, ty + dir[1] * dist), tz + dir[2] * dist];
    const width = canvas.clientWidth; const height = canvas.clientHeight;
    renderer.resize(width, height);
    const target = [tx, ty, tz];
    if (introLeave < 1) {
      // opening shot: a slow orbit round the fountain, then a swoop down behind the guide
      const e = introLeave * introLeave * (3 - 2 * introLeave);
      const a = 0.5 + time * 0.11;
      const orbitEye = [Math.cos(a) * 15, 8.5 + Math.sin(time * 0.4) * 0.8, Math.sin(a) * 15 + 3];
      const orbitAt = [0, 4.2, 0];
      for (let i = 0; i < 3; i += 1) { eye[i] = orbitEye[i] + (eye[i] - orbitEye[i]) * e; target[i] = orbitAt[i] + (target[i] - orbitAt[i]) * e; }
    }
    const view = lookAt(eye, target);
    const vp = multiply(perspective(0.95, width / Math.max(height, 1), 0.4, 600), view);

    writeShadow(player.x, player.z);
    renderer.updateMesh(shadowMesh, shadowVerts);

    if (moodT < 1) { moodT = Math.min(1, moodT + dt / 1.6); const e = moodT * moodT * (3 - 2 * moodT); current = mixMood(moodFrom, moodTo, e); }
    const view3 = view;
    const right = [view3[0], view3[4], view3[8]]; const upv = [view3[1], view3[5], view3[9]];
    const put = (g, p0, p1, p2, p3, r, gg, b, a) => {
      if (g.vertices + 6 > g.max * 6) return;
      const d = g.data; let o = g.vertices * 9;
      for (const [p, u, v] of [[p0, 0, 0], [p1, 1, 0], [p2, 1, 1], [p0, 0, 0], [p2, 1, 1], [p3, 0, 1]]) {
        d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2]; d[o++] = u; d[o++] = v; d[o++] = r; d[o++] = gg; d[o++] = b; d[o++] = a;
      }
      g.vertices += 6;
    };
    const billboard = (g, x, y, z, size, c, a) => {
      const rx = right[0] * size; const ry = right[1] * size; const rz = right[2] * size;
      const ux = upv[0] * size; const uy = upv[1] * size; const uz = upv[2] * size;
      put(g, [x - rx - ux, y - ry - uy, z - rz - uz], [x + rx - ux, y + ry - uy, z + rz - uz], [x + rx + ux, y + ry + uy, z + rz + uz], [x - rx + ux, y - ry + uy, z - rz + uz], c[0], c[1], c[2], a);
    };
    const flat = (g, x, y, z, size, c, a) => put(g, [x - size, y, z + size], [x + size, y, z + size], [x + size, y, z - size], [x - size, y, z - size], c[0], c[1], c[2], a);
    softGlow.vertices = 0; ringGlow.vertices = 0;
    const lampLevel = current.lamps;
    if (lampLevel > 0.02) {
      for (const [lx, ly, lz] of world.lamps) {
        if (Math.hypot(lx - player.x, lz - player.z) > 105) continue;
        billboard(softGlow, lx, ly, lz, 2.4, [1, 0.8, 0.46], 0.75 * lampLevel);
        billboard(softGlow, lx, ly, lz, 0.55, [1, 0.95, 0.8], lampLevel);
        flat(softGlow, lx, 0.2, lz, 4.8, [1, 0.72, 0.38], 0.32 * lampLevel);
      }
    }
    world.pois.forEach((p, i) => {
      const c = brand.get(p.id);
      const pulse = near === p ? 0.55 + 0.35 * Math.sin(time * 4) : 0;
      flat(softGlow, p.door.x, 0.21, p.door.z, 4.2, c, current.rug + pulse * 0.6);
      billboard(softGlow, p.x, p.h + 4.6 + Math.sin(time * 1.6 + i) * 0.45, p.z, 4.2, c, 0.45 * current.marker);
    });
    if (near) {
      const c = brand.get(near.id); const k = 1 + 0.08 * Math.sin(time * 5);
      flat(ringGlow, near.door.x, 0.24, near.door.z, 3.1 * k, c, 1.3);
    }
    // fountain: a tall jet, arcs spilling from the bowl, jets from the rim, ripples, mist and glints
    {
      const WATER = [0.6, 0.83, 1]; const BOWL = 2.75; const SURF = 0.69;
      const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
      for (let k = 0; k < 34; k++) {
        const u = k / 33; const wob = Math.sin(time * 7 + k * 0.6) * 0.035 * u;
        billboard(softGlow, wob, BOWL + u * 3.4, wob * 0.6, 0.26 * (1 - 0.5 * u) + 0.08, WATER, 0.75 * (1 - 0.4 * u) + 0.12 * Math.sin(time * 9 + k));
      }
      for (let i = 0; i < 12; i++) {
        const u = (time * 1.1 + i / 12) % 1; const ang = i * 0.5236 + time * 0.0;
        billboard(softGlow, Math.cos(ang * 5) * 0.12 * u, BOWL + 3.4 + 0.9 * u - 2.8 * u * u, Math.sin(ang * 5) * 0.12 * u + Math.cos(ang) * 1.1 * u, 0.1, [0.85, 0.95, 1], 0.8);
      }
      for (let a = 0; a < 12; a++) {
        const ang = a * (Math.PI / 6) + 0.12; const reach = 3.5 + 0.35 * Math.sin(a * 2.3);
        for (let k = 0; k < 15; k++) {
          const p = (k / 15 + time * 0.5 + a * 0.083) % 1;
          const r = 1.3 + p * (reach - 1.3); const y = BOWL + 2.4 * p * (1 - p) - (BOWL - SURF) * p * p;
          billboard(softGlow, Math.cos(ang) * r, y, Math.sin(ang) * r, 0.15 + 0.04 * Math.sin(k + time * 6), WATER, 0.62);
        }
        const f = (time * 0.5 + a * 0.083) % 1; const lx = Math.cos(ang) * reach; const lz = Math.sin(ang) * reach;
        flat(ringGlow, lx, SURF + 0.02, lz, 0.25 + f * 0.9, [0.7, 0.9, 1], (1 - f) * 0.55);
        if (f < 0.28) billboard(softGlow, lx, SURF + 0.15, lz, 0.28 * (1 - f * 3), [1, 1, 1], 0.7);
      }
      for (let j = 0; j < 14; j++) {
        const ang = j * (Math.PI * 2 / 14) + 0.2;
        for (let k = 0; k < 8; k++) {
          const p = (k / 8 + time * 0.55 + j * 0.07) % 1;
          const r = 4.5 - p * 1.5; const y = SURF + 4 * p * (1 - p) * 1.7;
          billboard(softGlow, Math.cos(ang) * r, y, Math.sin(ang) * r, 0.12, WATER, 0.6);
        }
        const f = (time * 0.55 + j * 0.07) % 1; const lx = Math.cos(ang) * 3; const lz = Math.sin(ang) * 3;
        flat(ringGlow, lx, SURF + 0.02, lz, 0.2 + f * 0.7, [0.7, 0.9, 1], (1 - f) * 0.4);
      }
      for (let i = 0; i < 10; i++) {
        const u = (time * 0.18 + i * 0.1) % 1; const ang = i * 0.63;
        billboard(softGlow, Math.cos(ang) * 3.4, 0.9 + u * 1.7, Math.sin(ang) * 3.4, 2.2, [0.8, 0.9, 1], 0.045 * (1 - u));
      }
      for (let i = 0; i < 9; i++) {
        const seed = Math.floor(time * 6 + i * 13); const ang = hash(seed) * 6.283; const rr = 0.8 + hash(seed + 7) * 3.7;
        const f = (time * 6 + i * 13) % 1;
        billboard(softGlow, Math.cos(ang) * rr, SURF + 0.06, Math.sin(ang) * rr, 0.2, [1, 1, 1], 0.9 * Math.sin(f * Math.PI));
      }
    }

    // floating diamonds above every building
    let mo = 0;
    world.pois.forEach((p, i) => {
      const c = brand.get(p.id); const cy = p.h + 4.6 + Math.sin(time * 1.6 + i) * 0.45; const rot = time * 1.1 + i;
      const R = 1.15; const H = 1.9;
      const ring = [0, 1, 2, 3].map((k) => [p.x + Math.cos(rot + k * Math.PI / 2) * R, cy, p.z + Math.sin(rot + k * Math.PI / 2) * R]);
      const topP = [p.x, cy + H, p.z]; const botP = [p.x, cy - H, p.z];
      for (let k = 0; k < 4; k++) {
        const a1 = ring[k]; const b1 = ring[(k + 1) % 4];
        const lift = 0.78 + 0.22 * Math.sin(rot + k);
        for (const [x1, x2, x3, n] of [[topP, a1, b1, 1], [botP, b1, a1, -1]]) {
          const shade = n > 0 ? 1.05 * lift : 0.55 * lift;
          for (const q of [x1, x2, x3]) { markerVerts.set([q[0], q[1], q[2], 0, 1, 0, 0.5, 0.5, Math.min(1, c[0] * shade + 0.12), Math.min(1, c[1] * shade + 0.12), Math.min(1, c[2] * shade + 0.12), 0], mo); mo += 12; }
        }
      }
    });
    renderer.updateMesh(markerMesh, markerVerts);

    // where the sun is on screen
    const sx = eye[0] + current.sun[0] * 500; const sy = eye[1] + current.sun[1] * 500; const sz = eye[2] + current.sun[2] * 500;
    const cw = vp[3] * sx + vp[7] * sy + vp[11] * sz + vp[15];
    const sunPos = cw > 0 ? [((vp[0] * sx + vp[4] * sy + vp[8] * sz + vp[12]) / cw) * 0.5 + 0.5, ((vp[1] * sx + vp[5] * sy + vp[9] * sz + vp[13]) / cw) * 0.5 + 0.5] : [0.5, -2];
    const M = { ...current, sunPos, sunK: cw > 0 ? current.sunK : 0, time, yaw: cam.yaw };

    renderer.render({
      vp, cam: eye, world: translation([player.x, 0.1, player.z]), bones,
      mood: M, batches,
      glows: [{ glow: softGlow, texture: softTex }, { glow: ringGlow, texture: ringTex }],
    });
    drawMap();
  };

  /* ---------- input ---------- */
  const onKey = (e) => {
    if (e.target?.closest?.('input, textarea')) return;
    if (e.type === 'keydown') {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Enter') { if (near && !e.repeat && introLeave >= 1) onOpen?.(near); }
      if (e.code === 'KeyQ') cam.yaw -= 0.25;
      if (e.code === 'KeyR') cam.yaw += 0.25;
    } else keys.delete(e.code);
    run = e.shiftKey;
  };
  let drag = null;
  const onDown = (e) => {
    if (introLeave < 1) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    cam.yaw -= (e.clientX - drag.x) * 0.006;
    cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, 0.06, 1.0);
    drag.x = e.clientX; drag.y = e.clientY;
  };
  const onUp = () => { drag = null; };
  const onWheel = (e) => { e.preventDefault(); cam.dist = clamp(cam.dist + e.deltaY * 0.005, 3.5, 11); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  frame = requestAnimationFrame(tick);

  return {
    pois: world.pois,
    setStick: (x, y) => { stick = { x, y }; },
    setMood: (name) => { if (!MOODS[name] || name === moodName) return; moodFrom = current; moodTo = MOODS[name]; moodT = 0; moodName = name; },
    getMood: () => moodName,
    setRun: (v) => { latch = v; },
    setTurn: (v) => { turn = v; },
    setZoom: (v) => { zoom = v; },
    openNear: () => near && onOpen?.(near),
    goTo: (id) => { if (introLeave >= 1) goTo(id); },
    enter: () => { if (entering) return; entering = true; waveUntil = time + 2.4; },
    teleport: (id) => {
      const p = world.pois.find((q) => q.id === id);
      if (!p) return;
      auto = null; player.x = p.door.x + p.facing[0] * 0.6; player.z = p.door.z + p.facing[1] * 0.6;
      player.yaw = Math.atan2(-p.facing[0], -p.facing[1]); player.speed = 0;
      cam.yaw = Math.atan2(p.facing[0], p.facing[1]) + 0.65; cam.pitch = 0.3; cam.dist = Math.max(cam.dist, 7.5);
      waveUntil = time + 1.8; findNear();
    },
    pickFromMap: (nx, nz) => {
      const x = (nx - 0.5) * (world.bounds * 2 + 24); const z = (nz - 0.5) * (world.bounds * 2 + 24);
      let best = null; let bd = 22;
      for (const p of world.pois) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { best = p; bd = d; } }
      return best?.id;
    },
    stop: () => {
      stopped = true;
      cancelAnimationFrame(frame);
      abort.abort();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      renderer.dispose();
    },
  };
};
