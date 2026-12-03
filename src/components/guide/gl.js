/* Tiny WebGL helpers — enough to draw a jointed character without a 3D library. */

/* ---------- 4x4 matrices (column-major) ---------- */
export const multiply = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
};

/* translate * rotateY * rotateX * rotateZ * scale */
export const compose = (p, r, s) => {
  const cx = Math.cos(r[0]), sx = Math.sin(r[0]);
  const cy = Math.cos(r[1]), sy = Math.sin(r[1]);
  const cz = Math.cos(r[2]), sz = Math.sin(r[2]);
  return new Float32Array([
    (cy * cz + sy * sx * sz) * s[0], cx * sz * s[0], (-sy * cz + cy * sx * sz) * s[0], 0,
    (-cy * sz + sy * sx * cz) * s[1], cx * cz * s[1], (sy * sz + cy * sx * cz) * s[1], 0,
    sy * cx * s[2], -sx * s[2], cy * cx * s[2], 0,
    p[0], p[1], p[2], 1,
  ]);
};

export const perspective = (fovY, aspect, near, far) => {
  const f = 1 / Math.tan(fovY / 2);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
};

/* ---------- geometry ---------- */
const withNormals = (positions, indices) => {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]);
    const v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const j of [a, b, c]) for (let k = 0; k < 3; k++) normals[j + k] += n[k];
  }
  return { positions: new Float32Array(positions), normals, indices: new Uint16Array(indices) };
};

/* Rings of equal vertex count, stitched into a surface */
const stitch = (rows, cols, point, closed = true) => {
  const positions = [];
  const indices = [];
  const stride = closed ? cols : cols + 1;
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < stride; j++) positions.push(...point(i / rows, j / cols));
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j;
      const b = i * stride + ((j + 1) % stride);
      indices.push(a, b, a + stride, b, b + stride, a + stride);
    }
  }
  return withNormals(positions, indices);
};

/* A deformable sphere: map(direction) returns the surface point */
export const blob = (map, rows = 24, cols = 32) =>
  stitch(rows, cols, (v, u) => {
    const lat = (v - 0.5) * Math.PI;
    const lon = u * Math.PI * 2;
    return map([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]);
  });

export const sphere = () => blob((d) => d, 16, 20);

/* Surface of revolution from a [radius, y] profile listed bottom to top */
export const lathe = (profile, depth = 1, cols = 24) =>
  stitch(profile.length - 1, cols, (v, u) => {
    const [r, y] = profile[Math.round(v * (profile.length - 1))];
    return [Math.sin(u * Math.PI * 2) * r, y, Math.cos(u * Math.PI * 2) * r * depth];
  });

/* A rounded, tapered limb hanging down from its joint at the origin */
export const limb = (length, top, bottom) => {
  const profile = [];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
    profile.push([Math.cos(a) * bottom, -length + Math.sin(a) * bottom]);
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    profile.push([Math.cos(a) * top, Math.sin(a) * top]);
  }
  return lathe(profile);
};

/* A ribbon: edges(v) returns [leftPoint, rightPoint] */
export const ribbon = (edges, rows = 14, cols = 8) =>
  stitch(rows, cols, (v, u) => {
    const [a, b] = edges(v);
    return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u);
  }, false);

/* ---------- scene graph ---------- */
export const node = (p = [0, 0, 0], parts = [], children = []) => ({
  p, r: [0, 0, 0], s: [1, 1, 1], parts, children,
});

export const part = (geometry, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], shine = 0.08) => ({
  geometry, color, shine, matrix: compose(p, r, s),
});

/* ---------- renderer ---------- */
const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
uniform mat4 viewProjection;
uniform mat4 model;
varying vec3 vNormal;
void main() {
  // Parts are non-uniformly scaled, so rebuild the inverse-transpose from the columns.
  mat3 m = mat3(model);
  vec3 s = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
  vNormal = m * (normal / s);
  gl_Position = viewProjection * model * vec4(position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
uniform vec3 color;
uniform float shine;
varying vec3 vNormal;
void main() {
  vec3 n = normalize(vNormal);
  vec3 key = normalize(vec3(-0.45, 0.65, 0.65));
  float diffuse = max(dot(n, key) * 0.75 + 0.25, 0.0);
  vec3 ambient = mix(vec3(0.42, 0.36, 0.44), vec3(0.62, 0.64, 0.74), n.y * 0.5 + 0.5);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
  float spec = pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 28.0);
  vec3 lit = color * (ambient + diffuse * vec3(0.62, 0.58, 0.54));
  lit += rim * vec3(0.30, 0.24, 0.55) * 0.55 + spec * shine;
  gl_FragColor = vec4(lit, 1.0);
}`;

export const createRenderer = (canvas) => {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const position = gl.getAttribLocation(program, 'position');
  const normal = gl.getAttribLocation(program, 'normal');
  const uniform = (name) => gl.getUniformLocation(program, name);
  const uViewProjection = uniform('viewProjection');
  const uModel = uniform('model');
  const uColor = uniform('color');
  const uShine = uniform('shine');
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(normal);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  const buffers = new Map();
  const upload = (geometry) => {
    let b = buffers.get(geometry);
    if (b) return b;
    const make = (target, data) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      return buffer;
    };
    b = {
      positions: make(gl.ARRAY_BUFFER, geometry.positions),
      normals: make(gl.ARRAY_BUFFER, geometry.normals),
      indices: make(gl.ELEMENT_ARRAY_BUFFER, geometry.indices),
    };
    buffers.set(geometry, b);
    return b;
  };

  const draw = (item, parent) => {
    const world = multiply(parent, compose(item.p, item.r, item.s));
    for (const piece of item.parts) {
      const b = upload(piece.geometry);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.positions);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.normals);
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.indices);
      gl.uniformMatrix4fv(uModel, false, multiply(world, piece.matrix));
      gl.uniform3fv(uColor, piece.color);
      gl.uniform1f(uShine, piece.shine);
      gl.drawElements(gl.TRIANGLES, piece.geometry.indices.length, gl.UNSIGNED_SHORT, 0);
    }
    for (const child of item.children) draw(child, world);
  };

  return {
    render(root, width, height) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const distance = 7;
      const fov = 2 * Math.atan(1.07 / distance);
      const view = compose([0, -0.96, -distance], [0, 0, 0], [1, 1, 1]);
      gl.uniformMatrix4fv(uViewProjection, false, multiply(perspective(fov, width / height, 1, 20), view));
      draw(root, compose([0, 0, 0], [0, 0, 0], [1, 1, 1]));
    },
    dispose() {
      for (const b of buffers.values()) Object.values(b).forEach((x) => gl.deleteBuffer(x));
      gl.deleteProgram(program);
    },
  };
};
