/* A small WebGL renderer for the city: batched static geometry, a sky, and the skinned guide. */
import { multiply, perspective, translation, BONES } from '../guide/gl';

export { multiply, perspective, translation };

export const lookAt = (eye, target) => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm(sub(eye, target));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
};

const STATIC_VERTEX = `
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
uniform mat4 vp;
varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying vec4 vC;
void main() { vN = normal; vW = position; vUv = uv; vC = color; gl_Position = vp * vec4(position, 1.0); }`;

const FOG = `
uniform vec3 fogColor; uniform vec3 cam; uniform float fogNear; uniform float fogFar;
vec3 withFog(vec3 c, vec3 w) { float f = clamp((distance(w, cam) - fogNear) / (fogFar - fogNear), 0.0, 1.0); return mix(c, fogColor, f * f * (3.0 - 2.0 * f)); }`;

const STATIC_FRAGMENT = `
precision mediump float;
uniform sampler2D map; uniform vec3 sun; uniform float flatShade;
uniform vec3 ambLo; uniform vec3 ambHi; uniform vec3 sunCol; uniform float glowBoost; uniform vec3 glowTint;
varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying vec4 vC;
${FOG}
void main() {
  vec3 t = texture2D(map, vUv).rgb;
  vec3 base = t * vC.rgb;
  vec3 n = normalize(vN);
  vec3 ambient = mix(ambLo, ambHi, n.y * 0.5 + 0.5);
  vec3 lit = base * (ambient + max(dot(n, sun), 0.0) * sunCol);
  float glow = vC.a * smoothstep(0.78, 0.92, t.g);
  lit = mix(lit, base * glowTint, clamp(glow * glowBoost, 0.0, 1.0));
  vec3 col = mix(lit, base, flatShade);
  gl_FragColor = vec4(withFog(col, vW), 1.0);
}`;

const SKY_VERTEX = `attribute vec2 p; varying vec2 s; void main() { s = p * 0.5 + 0.5; gl_Position = vec4(p, 0.999, 1.0); }`;
const SKY_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
uniform vec2 sunPos; uniform vec3 sunCol; uniform float sunK;
uniform vec3 cloudCol; uniform float cloudAmt; uniform float stars; uniform float time; uniform float yaw; uniform float aspect;
varying vec2 s;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  float h = s.y;
  vec3 col = mix(bottom, mid, smoothstep(0.28, 0.52, h));
  col = mix(col, top, smoothstep(0.5, 1.0, h));
  vec2 d = (s - sunPos) * vec2(aspect, 1.0);
  float r = length(d);
  col += sunCol * sunK * (0.85 * exp(-r * 7.0) + 0.3 * exp(-r * 2.2));
  col = mix(col, vec3(1.0, 0.97, 0.88), sunK * smoothstep(0.05, 0.036, r));
  vec2 cp = vec2((s.x * aspect + yaw * 1.1) * 1.5 + time * 0.012, h * 3.2);
  float c = smoothstep(0.52, 0.8, fbm(cp)) * smoothstep(0.4, 0.58, h) * (1.0 - smoothstep(0.86, 1.0, h));
  col = mix(col, cloudCol, c * cloudAmt);
  vec2 sp = floor(vec2(s.x * aspect + yaw * 1.1, h) * vec2(70.0, 48.0));
  float rnd = hash(sp);
  float star = step(0.987, rnd) * (0.55 + 0.45 * sin(time * 2.0 + rnd * 60.0));
  col += stars * star * smoothstep(0.45, 0.75, h) * (1.0 - c * cloudAmt);
  gl_FragColor = vec4(col, 1.0);
}`;

const GLOW_VERTEX = `
attribute vec3 position; attribute vec2 uv; attribute vec4 color;
uniform mat4 vp; varying vec2 vUv; varying vec4 vC;
void main() { vUv = uv; vC = color; gl_Position = vp * vec4(position, 1.0); }`;
const GLOW_FRAGMENT = `
precision mediump float;
uniform sampler2D map; varying vec2 vUv; varying vec4 vC;
void main() { float a = texture2D(map, vUv).r; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0); }`;

const SKIN_VERTEX = `
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 joint; attribute vec4 weight;
uniform mat4 vp; uniform mat4 world; uniform mat4 bones[${BONES}]; uniform vec3 offset; uniform vec3 size;
varying vec3 vN; varying vec2 vUv; varying vec3 vW;
void main() {
  mat4 skin = bones[int(joint.x)] * weight.x + bones[int(joint.y)] * weight.y + bones[int(joint.z)] * weight.z + bones[int(joint.w)] * weight.w;
  vN = mat3(skin) * normal; vUv = uv;
  vec4 w = world * skin * vec4(offset + position * size, 1.0);
  vW = w.xyz; gl_Position = vp * w;
}`;
const SKIN_FRAGMENT = `
precision mediump float;
uniform sampler2D map; uniform vec3 tone; varying vec3 vN; varying vec2 vUv; varying vec3 vW;
${FOG}
void main() {
  vec3 n = normalize(vN);
  vec3 color = texture2D(map, vUv).rgb;
  float light = 0.94 + 0.12 * max(dot(n, normalize(vec3(-0.4, 0.55, 0.73))), 0.0);
  gl_FragColor = vec4(withFog(color * light * tone, vW), 1.0);
}`;

const compile = (gl, vs, fs) => {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link failed');
  return program;
};

const MODEL_STRIDE = 24;

export const createCityRenderer = (canvas) => {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) return null;
  const staticProgram = compile(gl, STATIC_VERTEX, STATIC_FRAGMENT);
  const skyProgram = compile(gl, SKY_VERTEX, SKY_FRAGMENT);
  const skinProgram = compile(gl, SKIN_VERTEX, SKIN_FRAGMENT);
  const glowProgram = compile(gl, GLOW_VERTEX, GLOW_FRAGMENT);
  const loc = (program, name) => gl.getUniformLocation(program, name);
  const attr = (program, name) => gl.getAttribLocation(program, name);

  const U = {
    vp: loc(staticProgram, 'vp'), map: loc(staticProgram, 'map'), sun: loc(staticProgram, 'sun'), flat: loc(staticProgram, 'flatShade'),
    fogColor: loc(staticProgram, 'fogColor'), cam: loc(staticProgram, 'cam'), fogNear: loc(staticProgram, 'fogNear'), fogFar: loc(staticProgram, 'fogFar'),
    ambLo: loc(staticProgram, 'ambLo'), ambHi: loc(staticProgram, 'ambHi'), sunCol: loc(staticProgram, 'sunCol'), glowBoost: loc(staticProgram, 'glowBoost'), glowTint: loc(staticProgram, 'glowTint'),
  };
  const S = {
    vp: loc(skinProgram, 'vp'), world: loc(skinProgram, 'world'), bones: loc(skinProgram, 'bones[0]'), offset: loc(skinProgram, 'offset'), size: loc(skinProgram, 'size'),
    fogColor: loc(skinProgram, 'fogColor'), cam: loc(skinProgram, 'cam'), fogNear: loc(skinProgram, 'fogNear'), fogFar: loc(skinProgram, 'fogFar'), map: loc(skinProgram, 'map'), tone: loc(skinProgram, 'tone'),
  };
  const sky = Object.fromEntries(['top', 'mid', 'bottom', 'sunPos', 'sunCol', 'sunK', 'cloudCol', 'cloudAmt', 'stars', 'time', 'yaw', 'aspect'].map((n) => [n, loc(skyProgram, n)]));
  const G = { vp: loc(glowProgram, 'vp'), map: loc(glowProgram, 'map') };

  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const palette = new Float32Array(BONES * 16);
  let character = null;
  const disposables = [];
  let disposed = false;

  const makeTexture = (source, { repeat = true, mipmap = true, flip = true } = {}) => {
    const texture = gl.createTexture();
    const upload = () => {
      if (disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      if (mipmap) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    };
    upload();
    disposables.push(() => gl.deleteTexture(texture));
    return { texture, update: upload };
  };

  /* vertices: Float32Array of position(3) normal(3) uv(2) color(4) */
  const makeMesh = (vertices) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    disposables.push(() => gl.deleteBuffer(buffer));
    return { buffer, count: vertices.length / 12 };
  };

  const updateMesh = (mesh, vertices) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
  };

  const FLOATS = 12 * 4;
  const drawMesh = (mesh) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    [['position', 3, 0], ['normal', 3, 12], ['uv', 2, 24], ['color', 4, 32]].forEach(([name, size, offset]) => {
      const l = attr(staticProgram, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, FLOATS, offset);
    });
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  };

  /* additive light sprites: position(3) uv(2) color(4) per vertex, rebuilt by the caller each frame */
  const makeGlow = (maxQuads) => {
    const buffer = gl.createBuffer();
    const data = new Float32Array(maxQuads * 6 * 9);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    disposables.push(() => gl.deleteBuffer(buffer));
    return { buffer, data, vertices: 0, max: maxQuads };
  };
  const drawGlow = (g, texture) => {
    if (!g.vertices) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, g.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.data.subarray(0, g.vertices * 9));
    [['position', 3, 0], ['uv', 2, 12], ['color', 4, 20]].forEach(([name, size, offset]) => {
      const l = attr(glowProgram, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, 36, offset);
    });
    gl.bindTexture(gl.TEXTURE_2D, texture.texture);
    gl.drawArrays(gl.TRIANGLES, 0, g.vertices);
  };

  return {
    gl,
    makeGlow,
    makeTexture,
    makeMesh,
    updateMesh,
    setCharacter(model) {
      const buffers = [gl.createBuffer(), gl.createBuffer()];
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
      gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
      const tex = makeTexture(model.image, { repeat: false, flip: false });
      character = { buffers, tex, model, count: model.indices.length };
    },
    resize(width, height) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    },
    /*
     * frame: { vp, cam, world (character), bones, sky: {top,bottom}, fog: {color,near,far}, sun,
     *          batches: [{mesh, texture, flat}], shadow: {mesh, texture, world} }
     */
    render(frame) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      const M = frame.mood;
      gl.clearColor(...M.sky.bottom, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(skyProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
      const p = attr(skyProgram, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(sky.top, M.sky.top);
      gl.uniform3fv(sky.mid, M.sky.mid);
      gl.uniform3fv(sky.bottom, M.sky.bottom);
      gl.uniform2fv(sky.sunPos, M.sunPos);
      gl.uniform3fv(sky.sunCol, M.sunGlow);
      gl.uniform1f(sky.sunK, M.sunK);
      gl.uniform3fv(sky.cloudCol, M.cloudCol);
      gl.uniform1f(sky.cloudAmt, M.cloudAmt);
      gl.uniform1f(sky.stars, M.stars);
      gl.uniform1f(sky.time, M.time);
      gl.uniform1f(sky.yaw, M.yaw);
      gl.uniform1f(sky.aspect, canvas.width / Math.max(canvas.height, 1));
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(staticProgram);
      gl.uniformMatrix4fv(U.vp, false, frame.vp);
      gl.uniform3fv(U.sun, M.sun);
      gl.uniform3fv(U.ambLo, M.ambLo);
      gl.uniform3fv(U.ambHi, M.ambHi);
      gl.uniform3fv(U.sunCol, M.sunLight);
      gl.uniform1f(U.glowBoost, M.glowBoost);
      gl.uniform3fv(U.glowTint, M.glowTint);
      gl.uniform3fv(U.fogColor, M.fog.color);
      gl.uniform3fv(U.cam, frame.cam);
      gl.uniform1f(U.fogNear, M.fog.near);
      gl.uniform1f(U.fogFar, M.fog.far);
      gl.uniform1i(U.map, 0);
      gl.activeTexture(gl.TEXTURE0);
      for (const b of frame.batches) {
        gl.bindTexture(gl.TEXTURE_2D, b.texture.texture);
        gl.uniform1f(U.flat, b.flat ? 1 : 0);
        if (b.blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false); }
        drawMesh(b.mesh);
        if (b.blend) { gl.disable(gl.BLEND); gl.depthMask(true); }
      }

      if (character) {
        gl.useProgram(skinProgram);
        gl.bindBuffer(gl.ARRAY_BUFFER, character.buffers[0]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, character.buffers[1]);
        [['position', 3, gl.UNSIGNED_SHORT, true, 0], ['normal', 3, gl.BYTE, true, 8], ['uv', 2, gl.UNSIGNED_SHORT, true, 12], ['joint', 4, gl.UNSIGNED_BYTE, false, 16], ['weight', 4, gl.UNSIGNED_BYTE, true, 20]]
          .forEach(([name, size, type, normalized, start]) => {
            const l = attr(skinProgram, name);
            gl.enableVertexAttribArray(l);
            gl.vertexAttribPointer(l, size, type, normalized, MODEL_STRIDE, start);
          });
        gl.bindTexture(gl.TEXTURE_2D, character.tex.texture);
        gl.uniform1i(S.map, 0);
        gl.uniform3fv(S.offset, character.model.offset);
        gl.uniform3fv(S.size, character.model.size);
        gl.uniformMatrix4fv(S.vp, false, frame.vp);
        gl.uniformMatrix4fv(S.world, false, frame.world);
        frame.bones.forEach((m, i) => palette.set(m, i * 16));
        gl.uniformMatrix4fv(S.bones, false, palette);
        gl.uniform3fv(S.tone, M.tone);
        gl.uniform3fv(S.fogColor, M.fog.color);
        gl.uniform3fv(S.cam, frame.cam);
        gl.uniform1f(S.fogNear, M.fog.near);
        gl.uniform1f(S.fogFar, M.fog.far);
        gl.drawElements(gl.TRIANGLES, character.count, gl.UNSIGNED_SHORT, 0);
      }

      if (frame.glows?.length) {
        gl.useProgram(glowProgram);
        gl.uniformMatrix4fv(G.vp, false, frame.vp);
        gl.uniform1i(G.map, 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        for (const { glow, texture } of frame.glows) drawGlow(glow, texture);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    },
    dispose() {
      disposed = true;
      disposables.forEach((fn) => fn());
      if (character) character.buffers.forEach((b) => gl.deleteBuffer(b));
      [staticProgram, skyProgram, skinProgram, glowProgram].forEach((p) => gl.deleteProgram(p));
      gl.deleteBuffer(skyBuffer);
    },
  };
};
