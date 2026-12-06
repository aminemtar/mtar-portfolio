/* Geometry that is baked on the CPU into big vertex arrays, so the whole city is a handful of draw calls. */

export class Batch {
  constructor() { this.v = []; }

  vertex(p, n, u, v, c) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, c[0], c[1], c[2], c[3]); }

  /* corners are world positions in order; uv extents in the units the caller wants */
  quad(c, n, uMax, vMax, color) {
    const uv = [[0, 0], [uMax, 0], [uMax, vMax], [0, vMax]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vertex(c[i], n, uv[i][0], uv[i][1], color);
  }

  get mesh() { return new Float32Array(this.v); }
}

const turn = (x, z, yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];

/*
 * An upright box, base at y, centred on (x, z), turned by yaw about the vertical axis.
 * tile: metres per texture repeat (0 = stretch the texture over each face once).
 */
export const addBox = (batch, { x = 0, y = 0, z = 0, w, h, d, yaw = 0, color = [1, 1, 1, 0], tile = 4, top = true }) => {
  const place = (lx, ly, lz) => { const [rx, rz] = turn(lx, lz, yaw); return [x + rx, y + ly, z + rz]; };
  const dir = (nx, nz) => { const [rx, rz] = turn(nx, nz, yaw); return [rx, 0, rz]; };
  const hw = w / 2, hd = d / 2;
  const ext = (a, b) => (tile ? [a / tile, b / tile] : [1, 1]);
  const faces = [
    [[-hw, 0, hd], [hw, 0, hd], [hw, h, hd], [-hw, h, hd], dir(0, 1), ext(w, h)],
    [[hw, 0, -hd], [-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd], dir(0, -1), ext(w, h)],
    [[hw, 0, hd], [hw, 0, -hd], [hw, h, -hd], [hw, h, hd], dir(1, 0), ext(d, h)],
    [[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd], dir(-1, 0), ext(d, h)],
  ];
  for (const [a, b, c, e, n, [u, v]] of faces) batch.quad([place(...a), place(...b), place(...c), place(...e)], n, u, v, color);
  if (top) {
    const [u, v] = ext(w, d);
    batch.quad([place(-hw, h, hd), place(hw, h, hd), place(hw, h, -hd), place(-hw, h, -hd)], [0, 1, 0], u, v, color);
  }
};

/* A flat horizontal rectangle (ground, roads) */
export const addGround = (batch, { x, z, w, d, y = 0, color, tile = 4, yaw = 0 }) => {
  const place = (lx, lz) => { const [rx, rz] = turn(lx, lz, yaw); return [x + rx, y, z + rz]; };
  batch.quad([place(-w / 2, d / 2), place(w / 2, d / 2), place(w / 2, -d / 2), place(-w / 2, -d / 2)], [0, 1, 0], w / tile, d / tile, color);
};

/* Cylinder or cone, upright, base at y */
export const addCylinder = (batch, { x, y = 0, z, r, rTop = r, h, seg = 10, color, cap = true }) => {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a, rad, yy) => [x + Math.cos(a) * rad, y + yy, z + Math.sin(a) * rad];
    const am = (a0 + a1) / 2;
    const n = [Math.cos(am), (r - rTop) / Math.max(h, 0.001) * 0.5, Math.sin(am)];
    batch.quad([p(a0, r, 0), p(a1, r, 0), p(a1, rTop, h), p(a0, rTop, h)], n, 1, 1, color);
    if (cap && rTop > 0) {
      for (const [pa, pb] of [[a0, a1]]) {
        const pa3 = p(pa, rTop, h); const pb3 = p(pb, rTop, h);
        batch.vertex([x, y + h, z], [0, 1, 0], x / 4, z / 4, color);
        batch.vertex(pa3, [0, 1, 0], pa3[0] / 4, pa3[2] / 4, color);
        batch.vertex(pb3, [0, 1, 0], pb3[0] / 4, pb3[2] / 4, color);
      }
    }
  }
};
