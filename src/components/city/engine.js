/* The game loop: walking, collisions, camera, the guide, and which building you are standing at. */
import { createCityRenderer, lookAt, multiply, perspective, translation } from './gl';
import { buildWorld } from './world';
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

export const startCity = ({ onTravel, canvas, minimap, t, copy, onNear, onOpen, onReady, onError }) => {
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
  let waveUntil = 1.2;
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
    const [ix, iz, mag] = input();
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
    const view = lookAt(eye, [tx, ty, tz]);
    const vp = multiply(perspective(0.95, width / Math.max(height, 1), 0.4, 600), view);

    writeShadow(player.x, player.z);
    renderer.updateMesh(shadowMesh, shadowVerts);
    renderer.render({
      vp, cam: eye, world: translation([player.x, 0.1, player.z]), bones,
      sky: { top: [0.55, 0.69, 0.98], bottom: [0.98, 0.89, 0.92] },
      fog: { color: [0.94, 0.89, 0.95], near: 45, far: 230 },
      sun: [0.45, 0.78, 0.43], batches,
    });
    drawMap();
  };

  /* ---------- input ---------- */
  const onKey = (e) => {
    if (e.target?.closest?.('input, textarea')) return;
    if (e.type === 'keydown') {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Enter') { if (near && !e.repeat) onOpen?.(near); }
      if (e.code === 'KeyQ') cam.yaw -= 0.25;
      if (e.code === 'KeyR') cam.yaw += 0.25;
    } else keys.delete(e.code);
    run = e.shiftKey;
  };
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); };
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
    setRun: (v) => { latch = v; },
    setTurn: (v) => { turn = v; },
    setZoom: (v) => { zoom = v; },
    openNear: () => near && onOpen?.(near),
    goTo,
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
