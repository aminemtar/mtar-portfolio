import { Batch, addBox, addCylinder, addGround } from './geometry';
import { COMPANIES, COVERS, LOGOS } from '../../data/brands';

/* ---------- small helpers ---------- */
const hex = (c) => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
const mixColor = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/* ---------- textures drawn on the fly (no image files to ship) ---------- */
const wallCanvas = () => {
  const c = canvas(256, 256); const g = c.getContext('2d'); const r = rng(7);
  g.fillStyle = '#f4f2f8'; g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 64 + 10, y = row * 64 + 12, roll = r();
      g.fillStyle = '#d9d6e4'; g.fillRect(x - 3, y - 3, 50, 46);
      const grad = g.createLinearGradient(x, y, x, y + 40);
      if (roll < 0.26) { grad.addColorStop(0, '#ffe9b0'); grad.addColorStop(1, '#ffc977'); }
      else if (roll < 0.7) { grad.addColorStop(0, '#5d7aa6'); grad.addColorStop(1, '#2d3f63'); }
      else { grad.addColorStop(0, '#a9c4e6'); grad.addColorStop(1, '#6f8fbf'); }
      g.fillStyle = grad; g.fillRect(x, y, 44, 40);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 44, 4);
    }
    g.fillStyle = '#e4e1ee'; g.fillRect(0, row * 64 + 58, 256, 6);
  }
  return c;
};
const plainCanvas = () => { const c = canvas(4, 4); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); return c; };
const roadCanvas = () => {
  const c = canvas(128, 256); const g = c.getContext('2d'); const r = rng(11);
  g.fillStyle = '#5b5f72'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.05})`; g.fillRect(r() * 128, r() * 256, 2, 2); }
  g.fillStyle = '#f1e9c8'; g.fillRect(61, 20, 6, 90);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(4, 0, 3, 256); g.fillRect(121, 0, 3, 256);
  return c;
};
const stoneCanvas = () => {
  const c = canvas(128, 128); const g = c.getContext('2d'); const r = rng(5);
  g.fillStyle = '#ece8f0'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(120,110,150,${0.05 + r() * 0.06})`; g.fillRect(i * 32, j * 32, 32, 32); }
  g.strokeStyle = 'rgba(120,110,150,.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke(); }
  return c;
};
const grassCanvas = () => {
  const c = canvas(128, 128); const g = c.getContext('2d'); const r = rng(3);
  g.fillStyle = '#a9d9b4'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,140,95' : '230,255,230'},${0.05 + r() * 0.1})`; g.fillRect(r() * 128, r() * 128, 2 + r() * 3, 2 + r() * 3); }
  return c;
};

/* A banner: logo, name and a line of detail, in the building's colour */
const drawSign = (c, { title, subtitle, color, logo, glyph }) => {
  const g = c.getContext('2d'); const W = c.width, H = c.height;
  const dark = hex(color).map((v) => Math.round(v * 255 * 0.55));
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, color); grad.addColorStop(1, `rgb(${dark.join(',')})`);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10);
  const box = H - 56;
  g.save(); g.beginPath(); g.roundRect(34, 28, box, box, 26); g.clip();
  g.fillStyle = '#fff'; g.fillRect(34, 28, box, box);
  if (logo) {
    const k = Math.min(box / logo.width, box / logo.height);
    g.drawImage(logo, 34 + (box - logo.width * k) / 2, 28 + (box - logo.height * k) / 2, logo.width * k, logo.height * k);
  } else {
    g.fillStyle = color; g.font = `800 ${box * 0.6}px Inter, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(glyph, 34 + box / 2, 28 + box / 2 + 4);
  }
  g.restore();
  const left = 34 + box + 36; const room = W - left - 34;
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  let size = 84; g.font = `800 ${size}px Inter, Arial, sans-serif`;
  while (g.measureText(title).width > room && size > 34) { size -= 3; g.font = `800 ${size}px Inter, Arial, sans-serif`; }
  g.fillText(title, left, H / 2 + 6);
  let sub = 38; g.font = `500 ${sub}px Inter, Arial, sans-serif`; g.fillStyle = 'rgba(255,255,255,.82)';
  while (g.measureText(subtitle).width > room && sub > 22) { sub -= 2; g.font = `500 ${sub}px Inter, Arial, sans-serif`; }
  g.fillText(subtitle, left, H / 2 + 6 + sub + 16);
};

const loadImage = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src;
});

/* ---------- colours per place ---------- */
const COLORS = {
  smartchef: '#2f6b50', aura: '#2456d6', documind: '#2147d8', masrouf: '#1d4fd0', noma: '#3b3a86', kalimap: '#1f9d8a', caseline: '#4a403a',
  smart: '#e31e26', orange: '#fe6600', ooredoo: '#d4141e', cloud: '#169bd7', devops: '#5b4fb0', artie: '#7a6ad8', clothy: '#9a8160',
};
const projectColor = (p) => COLORS[p.id] || '#6f5cf0';

const projectLogo = (p) => {
  const cover = COVERS[p.id];
  if (cover?.icon) return cover.icon;
  if (cover?.logo) return LOGOS[cover.logo];
  return typeof p.iconImage === 'string' ? p.iconImage : null;
};

const AVENUES = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const ROAD_HALF = 7; // road plus pavement

/* ---------- the city ---------- */
export const buildWorld = (renderer, t, copy) => {
  const walls = new Batch(); const plain = new Batch(); const roads = new Batch(); const stone = new Batch(); const grass = new Batch();
  const doorBatch = new Batch();
  const ao = new Batch(); const lamps = [];
  const colliders = []; const pois = []; const signs = []; const sy = [];
  const random = rng(42);

  /* ----- which places go where ----- */
  const place = [];
  const byGroup = (g) => t.projects.filter((p) => p.group === g);
  const rows = {
    experience: { avenue: 'north', rows: [30, 30, 56, 56], sides: [-1, 1, -1, 1], size: [[13, 14, 34], [13, 14, 28], [13, 14, 24], [13, 14, 26]] },
    products: { avenue: 'east', rows: [30, 30, 54, 54, 78], sides: [-1, 1, -1, 1, -1], size: [[16, 15, 22], [16, 15, 20], [16, 15, 18], [16, 15, 19], [16, 15, 17]] },
    work: { avenue: 'west', rows: [30, 30, 56, 56], sides: [-1, 1, -1, 1], size: [[13, 13, 18], [13, 13, 17], [13, 13, 16], [13, 13, 15]] },
    campus: { avenue: 'south', rows: [28, 28, 50, 50, 72, 72], sides: [-1, 1, -1, 1, -1, 1], size: [[11, 11, 11], [11, 11, 12], [11, 11, 10], [12, 12, 13], [12, 12, 12], [12, 12, 14]] },
  };
  t.experience.forEach((e, i) => place.push({ kind: 'experience', ref: e, lay: rows.experience, i, id: `exp-${i}`, title: e.company, subtitle: `${e.role} · ${e.period.split('·')[0].trim()}`, color: COMPANIES[e.company]?.accent || '#6f5cf0', logo: LOGOS[COMPANIES[e.company]?.id] }));
  byGroup('products').forEach((p, i) => place.push({ kind: 'project', ref: p, lay: rows.products, i, id: p.id, title: p.title.split(' — ')[0], subtitle: p.type, color: projectColor(p), logo: projectLogo(p) }));
  byGroup('work').forEach((p, i) => place.push({ kind: 'project', ref: p, lay: rows.work, i, id: p.id, title: p.title.split(' — ')[0], subtitle: p.title.split(' — ')[1] || p.type, color: projectColor(p), logo: projectLogo(p) }));
  [...byGroup('lab'), ...byGroup('school')].forEach((p, i) => place.push({ kind: 'project', ref: p, lay: rows.campus, i, id: p.id, title: p.title.split(' — ')[0], subtitle: p.type, color: projectColor(p), logo: projectLogo(p) }));
  place.push({ kind: 'contact', lay: { avenue: 'north', rows: [94], sides: [0], size: [[15, 15, 18]] }, i: 0, id: 'contact', title: copy.contactTitle, subtitle: copy.contactSub, color: '#6f5cf0', glyph: '@' });
  place.push({ kind: 'education', ref: t.education.esprit, lay: { avenue: 'west', rows: [94], sides: [0], size: [[17, 15, 20]] }, i: 0, id: 'esprit', title: t.education.esprit.school, subtitle: t.education.esprit.note, color: '#d1344b', logo: LOGOS.esprit });

  /* ----- ground ----- */
  const white = [1, 1, 1, 0];
  addGround(grass, { x: 0, z: 0, w: 700, d: 700, y: 0, color: white, tile: 8 });
  addGround(stone, { x: 0, z: 0, w: ROAD_HALF * 2, d: 230, y: 0.05, color: white, tile: 4 });
  addGround(stone, { x: 0, z: 0, w: ROAD_HALF * 2, d: 230, y: 0.05, color: white, tile: 4, yaw: Math.PI / 2 });
  addGround(roads, { x: 0, z: 0, w: 8, d: 230, y: 0.08, color: white, tile: 8 });
  addGround(roads, { x: 0, z: 0, w: 8, d: 230, y: 0.08, color: white, tile: 8, yaw: Math.PI / 2 });
  addCylinder(stone, { x: 0, y: 0, z: 0, r: 17, h: 0.12, seg: 40, color: white });
  addCylinder(stone, { x: 0, y: 0.1, z: 0, r: 5.4, h: 0.55, seg: 24, color: [0.88, 0.86, 0.95, 0] });
  addCylinder(plain, { x: 0, y: 0.55, z: 0, r: 4.7, h: 0.08, seg: 32, color: [0.2, 0.62, 0.95, 1] });
  addCylinder(plain, { x: 0, y: 0.1, z: 0, r: 0.55, h: 2.15, seg: 16, color: [0.85, 0.83, 0.92, 0] });
  addCylinder(plain, { x: 0, y: 2.2, z: 0, r: 0.5, rTop: 1.55, h: 0.5, seg: 24, color: [0.88, 0.86, 0.95, 0] });
  addCylinder(plain, { x: 0, y: 2.66, z: 0, r: 1.35, h: 0.05, seg: 24, color: [0.3, 0.7, 0.98, 1] });
  colliders.push({ minX: -5.4, maxX: 5.4, minZ: -5.4, maxZ: 5.4 });

  /* ----- buildings ----- */
  place.forEach((p) => {
    const [dx, dz] = AVENUES[p.lay.avenue];
    const [W, D, H] = p.lay.size[p.i];
    const row = p.lay.rows[p.i]; const side = p.lay.sides[p.i];
    const perp = [-dz, dx];
    let cx; let cz; let f;
    if (side === 0) { cx = dx * (row + D / 2); cz = dz * (row + D / 2); f = [-dx, -dz]; }
    else { const off = ROAD_HALF + 1 + D / 2; cx = dx * row + perp[0] * side * off; cz = dz * row + perp[1] * side * off; f = [-perp[0] * side, -perp[1] * side]; }
    const yaw = Math.atan2(f[0], f[1]);
    const base = hex(p.color);
    const wall = [...mixColor(base, [1, 1, 1], 0.78), 0.7];
    const trim = [...mixColor(base, [0.1, 0.1, 0.18], 0.35), 0];
    const accent = [...base, 0];
    const tall = H > 22;
    const lower = tall ? 12 : H;
    addBox(walls, { x: cx, z: cz, w: W, d: D, h: lower, yaw, color: wall, tile: 8 });
    if (tall) {
      const shift = D * 0.08;
      addBox(walls, { x: cx - f[0] * shift, z: cz - f[1] * shift, w: W * 0.78, d: D * 0.8, y: lower, h: H - lower, yaw, color: wall, tile: 8 });
    }
    const at = (lx, lz) => [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    const roofTop = tall ? [W * 0.78 + 0.5, D * 0.8 + 0.5] : [W + 0.6, D + 0.6];
    const roofAt = tall ? at(0, -D * 0.08) : [cx, cz];
    addBox(plain, { x: roofAt[0], z: roofAt[1], y: H, w: roofTop[0], d: roofTop[1], h: 0.7, yaw, color: trim });
    const unit = at(W * 0.18, -D * 0.12);
    addBox(plain, { x: unit[0], z: unit[1], y: H + 0.7, w: 2.6, d: 2.2, h: 1.4, yaw, color: [0.78, 0.78, 0.84, 0] });
    addBox(plain, { x: cx, z: cz, w: W + 0.7, d: D + 0.7, h: 0.9, yaw, color: trim });
    const door = at(0, D / 2 + 0.12);
    addBox(doorBatch, { x: door[0], z: door[1], w: 3, d: 0.3, h: 3.5, yaw, color: [1, 1, 1, 0.55], tile: 0, top: false });
    const canopy = at(0, D / 2 + 1.3);
    addBox(plain, { x: canopy[0] - (canopy[0] - cx) * 0.25, z: canopy[1] - (canopy[1] - cz) * 0.25, y: 3.6, w: 4.4, d: 1.5, h: 0.22, yaw, color: accent });
    // banner above the entrance
    const bw = Math.min(W * 0.92, 12.5); const bh = bw / 4;
    const bp = at(0, D / 2 + 0.1);
    const signCanvas = canvas(1024, 256);
    const sign = { poi: p, canvas: signCanvas };
    const draw = (logo) => drawSign(signCanvas, { title: p.title, subtitle: p.subtitle, color: p.color, logo, glyph: p.title[0] });
    draw(null);
    const signBatch = new Batch();
    addBox(signBatch, { x: bp[0], z: bp[1], y: 4.5, w: bw, d: 0.14, h: bh, yaw, color: [1, 1, 1, 0], tile: 0, top: false });
    sy.push({ batch: signBatch, canvas: signCanvas, draw, logo: p.logo });
    colliders.push((() => {
      const corners = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(([a, b]) => at(a, b));
      return { minX: Math.min(...corners.map((c) => c[0])) - 0.1, maxX: Math.max(...corners.map((c) => c[0])) + 0.1, minZ: Math.min(...corners.map((c) => c[1])) - 0.1, maxZ: Math.max(...corners.map((c) => c[1])) + 0.1 };
    })());
    pois.push({ ...p, avenue: p.lay.avenue, x: cx, z: cz, w: W, d: D, h: H, facing: f, door: { x: cx + f[0] * (D / 2 + 1.6), z: cz + f[1] * (D / 2 + 1.6) } });
    {
      const aw = W + 10; const ad = D + 10;
      const q = (lx, lz) => [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), 0.17, cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
      ao.quad([q(-aw / 2, ad / 2), q(aw / 2, ad / 2), q(aw / 2, -ad / 2), q(-aw / 2, -ad / 2)], [0, 1, 0], 1, 1, [1, 1, 1, 0]);
    }
    void sign;
  });

  /* ----- district gates over each avenue ----- */
  const gateText = copy.districts;
  Object.entries(AVENUES).forEach(([name, [dx, dz]]) => {
    const perp = [-dz, dx];
    const gx = dx * 21; const gz = dz * 21;
    const yaw = Math.atan2(-dx, -dz);
    for (const s of [-1, 1]) addBox(plain, { x: gx + perp[0] * s * 6.2, z: gz + perp[1] * s * 6.2, w: 0.8, d: 0.8, h: 8.5, yaw, color: [0.35, 0.3, 0.55, 0] });
    addBox(plain, { x: gx, z: gz, y: 8.2, w: 13, d: 0.9, h: 0.6, yaw, color: [0.35, 0.3, 0.55, 0] });
    const c = canvas(1024, 256); const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 1024, 0); grad.addColorStop(0, '#6f5cf0'); grad.addColorStop(1, '#b45ad8');
    g.fillStyle = grad; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 0, 1024, 12); g.fillRect(0, 244, 1024, 12);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 96px Inter, Arial, sans-serif';
    g.fillText(gateText[name][0], 512, 108);
    g.font = '500 44px Inter, Arial, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(gateText[name][1], 512, 190);
    const b = new Batch();
    addBox(b, { x: gx, z: gz, y: 5.4, w: 12, d: 0.2, h: 3, yaw, color: [1, 1, 1, 0], tile: 0, top: false });
    sy.push({ batch: b, canvas: c, draw: null });
  });

  /* ----- trees and lamps ----- */
  const blocked = (x, z, pad) => colliders.some((c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad);
  let planted = 0;
  for (let tries = 0; tries < 900 && planted < 120; tries++) {
    const x = (random() - 0.5) * 220; const z = (random() - 0.5) * 220;
    if (Math.abs(x) < ROAD_HALF + 2 || Math.abs(z) < ROAD_HALF + 2 || Math.hypot(x, z) < 22 || blocked(x, z, 4)) continue;
    const s = 0.8 + random() * 0.7; const g = 0.55 + random() * 0.25;
    addCylinder(plain, { x, z, r: 0.22 * s, h: 1.7 * s, seg: 6, color: [0.45, 0.33, 0.28, 0] });
    addCylinder(plain, { x, z, y: 1.3 * s, r: 1.7 * s, rTop: 0.15, h: 3.4 * s, seg: 8, color: [0.32, g, 0.45, 0] });
    addCylinder(plain, { x, z, y: 2.8 * s, r: 1.2 * s, rTop: 0.1, h: 2.5 * s, seg: 8, color: [0.4, g + 0.1, 0.5, 0] });
    { const r2 = 2.4 * s; ao.quad([[x - r2, 0.17, z + r2], [x + r2, 0.17, z + r2], [x + r2, 0.17, z - r2], [x - r2, 0.17, z - r2]], [0, 1, 0], 1, 1, [1, 1, 1, 0]); }
    planted++;
  }
  Object.values(AVENUES).forEach(([dx, dz]) => {
    for (let dist = 24; dist < 100; dist += 14) {
      for (const s of [-1, 1]) {
        const x = dx * dist + -dz * s * 5.9; const z = dz * dist + dx * s * 5.9;
        addCylinder(plain, { x, z, r: 0.09, h: 5, seg: 6, color: [0.3, 0.28, 0.4, 0] });
        addBox(plain, { x, z, y: 5, w: 0.7, d: 0.7, h: 0.35, color: [1, 0.92, 0.62, 1] });
        lamps.push([x, 5.2, z]);
      }
    }
  });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + random() * 0.2; const r = 205 + random() * 25; const h = 40 + random() * 55;
    addCylinder(plain, { x: Math.cos(a) * r, z: Math.sin(a) * r, r: 45 + random() * 30, rTop: 3, h, seg: 6, color: [0.78, 0.76, 0.93, 0], cap: false });
  }

  /* ----- upload ----- */
  const T = {
    wall: renderer.makeTexture(wallCanvas()), plain: renderer.makeTexture(plainCanvas()), road: renderer.makeTexture(roadCanvas()),
    stone: renderer.makeTexture(stoneCanvas()), grass: renderer.makeTexture(grassCanvas()),
  };
  const doorCanvas = canvas(128, 256);
  (() => {
    const g = doorCanvas.getContext('2d');
    g.fillStyle = '#2a2540'; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#c9b8ff'; g.fillRect(6, 6, 116, 244);
    const glass = g.createLinearGradient(0, 0, 0, 256);
    glass.addColorStop(0, '#ffe9b8'); glass.addColorStop(1, '#ffb877');
    for (const x of [12, 68]) { g.fillStyle = '#2a2540'; g.fillRect(x - 2, 12, 52, 232); g.fillStyle = glass; g.fillRect(x, 14, 48, 228); }
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (const x of [18, 74]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 14, 20); g.lineTo(x + 4, 110); g.lineTo(x - 10, 110); g.fill(); }
    g.fillStyle = '#2a2540'; g.fillRect(58, 120, 4, 30); g.fillRect(66, 120, 4, 30);
    g.fillStyle = '#fff'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.fillText('OPEN', 64, 32);
  })();
  const aoCanvas = canvas(64, 64);
  (() => {
    const g = aoCanvas.getContext('2d'); const img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const u = Math.abs((x + 0.5) / 32 - 1); const v = Math.abs((y + 0.5) / 32 - 1);
      const d = Math.max(u, v); const e = Math.min(1, Math.max(0, (d - 0.55) / 0.45)); const k = e * e * (3 - 2 * e);
      const val = Math.round(255 * (0.48 + 0.52 * k));
      img.data.set([val, val, val, 255], (y * 64 + x) * 4);
    }
    g.putImageData(img, 0, 0);
  })();
  const batches = [
    { mesh: renderer.makeMesh(grass.mesh), texture: T.grass }, { mesh: renderer.makeMesh(stone.mesh), texture: T.stone },
    { mesh: renderer.makeMesh(roads.mesh), texture: T.road }, { mesh: renderer.makeMesh(walls.mesh), texture: T.wall },
    { mesh: renderer.makeMesh(plain.mesh), texture: T.plain },
  ];
  batches.push({ mesh: renderer.makeMesh(ao.mesh), texture: renderer.makeTexture(aoCanvas, { repeat: false, mipmap: false }), flat: true, blend: true });
  batches.push({ mesh: renderer.makeMesh(doorBatch.mesh), texture: renderer.makeTexture(doorCanvas, { repeat: false }), flat: true });
  const signTextures = sy.map((s) => {
    const texture = renderer.makeTexture(s.canvas, { repeat: false });
    batches.push({ mesh: renderer.makeMesh(s.batch.mesh), texture, flat: true });
    return { s, texture };
  });
  signTextures.forEach(({ s, texture }) => {
    if (!s.draw || !s.logo) return;
    loadImage(s.logo).then((img) => { if (!img) return; s.draw(img); texture.update(); });
  });

  return { batches, colliders, pois, lamps, plainTexture: T.plain, shadowTexture: null, bounds: 108 };
};
