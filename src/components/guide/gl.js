/* Tiny WebGL helpers — enough to draw a skinned, textured character without a 3D library. */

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

export const translation = ([x, y, z]) => compose([x, y, z], [0, 0, 0], [1, 1, 1]);

/* ---------- model ---------- */
const STRIDE = 24;

/*
 * amine.bin: "AMN2", vertex count, index count, bounds (6 floats), then per vertex
 * position u16x3 + pad, normal i8x4, uv u16x2, joints u8x4, weights u8x4,
 * followed by u16 triangle indices.
 */
export const loadModel = async (base, signal) => {
  const response = await fetch(`${base}amine.bin`, { signal });
  if (!response.ok) throw new Error(`model: ${response.status}`);
  const data = await response.arrayBuffer();
  const view = new DataView(data);
  if (view.getUint32(0, false) !== 0x414d4e32) throw new Error('model: unknown format');
  const vertexCount = view.getUint32(4, true);
  const indexCount = view.getUint32(8, true);
  const bounds = Array.from({ length: 6 }, (_, i) => view.getFloat32(12 + i * 4, true));
  const image = new Image();
  image.src = `${base}amine.jpg`;
  await image.decode();
  return {
    offset: bounds.slice(0, 3),
    size: bounds.slice(3),
    vertices: new Uint8Array(data, 36, vertexCount * STRIDE),
    indices: new Uint16Array(data, 36 + vertexCount * STRIDE, indexCount),
    image,
  };
};

/* ---------- renderer ---------- */
export const BONES = 22;

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 joint;
attribute vec4 weight;
uniform mat4 viewProjection;
uniform mat4 bones[${BONES}];
uniform vec3 offset;
uniform vec3 size;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  mat4 skin = bones[int(joint.x)] * weight.x + bones[int(joint.y)] * weight.y
    + bones[int(joint.z)] * weight.z + bones[int(joint.w)] * weight.w;
  vNormal = mat3(skin) * normal;
  vUv = uv;
  gl_Position = viewProjection * skin * vec4(offset + position * size, 1.0);
}`;

/* The texture already carries the lighting, so only add a soft form shade and rim. */
const FRAGMENT = `
precision mediump float;
uniform sampler2D map;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vec3 n = normalize(vNormal);
  vec3 color = texture2D(map, vUv).rgb;
  float light = 0.94 + 0.12 * max(dot(n, normalize(vec3(-0.4, 0.55, 0.73))), 0.0);
  float rim = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 3.0);
  gl_FragColor = vec4(color * light + rim * vec3(0.13, 0.11, 0.24), 1.0);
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

  const uniform = (name) => gl.getUniformLocation(program, name);
  const uViewProjection = uniform('viewProjection');
  const uBones = uniform('bones[0]');
  const uOffset = uniform('offset');
  const uSize = uniform('size');
  const buffers = [gl.createBuffer(), gl.createBuffer()];
  const texture = gl.createTexture();
  const palette = new Float32Array(BONES * 16);
  let count = 0;
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  return {
    upload(model) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
      gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
      const layout = [
        ['position', 3, gl.UNSIGNED_SHORT, true, 0],
        ['normal', 3, gl.BYTE, true, 8],
        ['uv', 2, gl.UNSIGNED_SHORT, true, 12],
        ['joint', 4, gl.UNSIGNED_BYTE, false, 16],
        ['weight', 4, gl.UNSIGNED_BYTE, true, 20],
      ];
      for (const [name, length, type, normalized, start] of layout) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, length, type, normalized, STRIDE, start);
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, model.image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.uniform3fv(uOffset, model.offset);
      gl.uniform3fv(uSize, model.size);
      count = model.indices.length;
    },
    render(matrices, width, height) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!count) return;
      const distance = 7;
      const fov = 2 * Math.atan(0.93 / distance);
      const view = translation([0, -0.87, -distance]);
      matrices.forEach((m, i) => palette.set(m, i * 16));
      gl.uniformMatrix4fv(uViewProjection, false, multiply(perspective(fov, width / height, 1, 20), view));
      gl.uniformMatrix4fv(uBones, false, palette);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      buffers.forEach((b) => gl.deleteBuffer(b));
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
};
