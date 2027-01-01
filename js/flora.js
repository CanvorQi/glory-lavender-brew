// Trees, plants, stones, ground and surface textures, ported from Fairy Passions.
// Everything is generated here; there are no image files.
import * as T from '../vendor/three.min.js';
import { room } from './nav.js';

const { sin, cos, PI } = Math;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), scale = (a, k) => a.map(v => v * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => scale(a, 1 / (Math.hypot(...a) || 1));
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- textures ----------
function noiseTexture(size = 256) {
  const out = new Uint8Array(size * size * 4), R = rng(5);
  for (let ch = 0; ch < 3; ch++) {
    const grids = [4, 8, 16, 32, 64].map(n => ({ n, g: Float32Array.from({ length: n * n }, R) })).slice(ch);
    let lo = 9, hi = -9;
    const v = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let s = 0, a = 0.5;
      for (const { n, g } of grids) {
        const u = x / size * n, w = y / size * n, i = Math.floor(u), j = Math.floor(w), p = smooth(0, 1, u - i), q = smooth(0, 1, w - j), i1 = (i + 1) % n, j0 = j * n, j1 = (j + 1) % n * n;
        s += a * lerp(lerp(g[i + j0], g[i1 + j0], p), lerp(g[i + j1], g[i1 + j1], p), q); a *= 0.5;
      }
      v[y * size + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
    }
    v.forEach((s, i) => { out[i * 4 + ch] = (s - lo) / (hi - lo) * 255; });
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return dataTexture(out, size, T.RepeatWrapping);
}
function leafTexture(size = 256) {
  const canvas = document.createElement('canvas'), R = rng(11);
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.translate(size / 2, size / 2);
  for (let k = 0; k < 46; k++) {
    const ring = k / 46, a = k * 2.4 + R() * 0.5, d = size * 0.39 * Math.sqrt(1 - ring) * (0.9 + R() * 0.15), l = size * (0.1 + R() * 0.045), g = Math.round(172 + ring * 70 + R() * 13);
    c.save(); c.translate(cos(a) * d, sin(a) * d); c.rotate(a + (R() - 0.5) * 1.3);
    c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(-l * 0.1, -l * 0.72, l, 0); c.quadraticCurveTo(-l * 0.1, l * 0.72, -l, 0); c.fill();
    c.strokeStyle = 'rgba(110,120,110,.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-l * 0.8, 0); c.lineTo(l * 0.8, 0); c.stroke(); c.restore();
  }
  const d = c.getImageData(0, 0, size, size).data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) d[i] = d[i + 1] = d[i + 2] = 200; // no dark fringe
  const t = dataTexture(new Uint8Array(d.buffer), size, T.ClampToEdgeWrapping);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function dataTexture(data, size, wrap) {
  const t = new T.DataTexture(data, size, size);
  t.wrapS = t.wrapT = wrap;
  t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------- materials ----------
const MASK = 150, MASK_PX = 1536; // metres covered by the ground mask. r: trodden path, g: no grass, b: sand
const maskCanvas = document.createElement('canvas');
maskCanvas.width = maskCanvas.height = MASK_PX;
const mc = maskCanvas.getContext('2d');
mc.fillStyle = '#000'; mc.fillRect(0, 0, MASK_PX, MASK_PX);
mc.setTransform(MASK_PX / MASK, 0, 0, MASK_PX / MASK, MASK_PX / 2, MASK_PX / 2);
mc.globalCompositeOperation = 'lighter'; mc.lineCap = mc.lineJoin = 'round';
const maskTex = new T.CanvasTexture(maskCanvas);
maskTex.flipY = false;
export const paint = {
  path(points, width) { // five strokes make a soft edge
    for (let k = 0; k < 5; k++) {
      mc.strokeStyle = 'rgb(51,51,0)'; mc.lineWidth = width + 0.7 - k * 0.35;
      mc.beginPath(); points.forEach(([x, z], i) => mc[i ? 'lineTo' : 'moveTo'](x, z)); mc.stroke();
    }
  },
  bare(x, z, w, d) { mc.fillStyle = 'rgb(0,255,0)'; mc.fillRect(x - w / 2, z - d / 2, w, d); },
  round(x, z, r, sand) { mc.fillStyle = sand ? 'rgb(0,255,255)' : 'rgb(0,255,0)'; mc.beginPath(); mc.arc(x, z, r, 0, 7); mc.fill(); },
  done() { maskTex.needsUpdate = true; },
};

const U = {
  uNoise: { value: noiseTexture() }, uMask: { value: maskTex }, uTime: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) },
  uCentre: { value: new T.Vector3() }, uWalker: { value: new T.Vector3() }, uRoom: { value: new T.Vector4() }, uSky: { value: new T.Color() },
};
const PARS = `
uniform sampler2D uNoise, uMask; uniform float uTime; uniform vec3 uSun, uCentre, uWalker, uSky; uniform vec4 uRoom;
varying vec3 vWorld, vUpN;
vec3 lin(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(2.2)); }
vec3 meadow(vec2 w) {
  float n = texture2D(uNoise, w * 0.0075 + 0.31).r, k = texture2D(uNoise, w * 0.0055 + 0.67).r, m = texture2D(uNoise, w * 0.013).b;
  vec3 c = mix(vec3(0.4, 0.58, 0.31), vec3(0.62, 0.71, 0.39), smoothstep(0.36, 0.66, n));
  return mix(c, vec3(0.31, 0.53, 0.4), smoothstep(0.5, 0.75, k) * 0.8) * (1.0 - 0.12 * m);
}
`;
const PLACE = `#include <project_vertex>
{ vec4 q = vec4(transformed, 1.0); vec3 on = objectNormal;
#ifdef USE_INSTANCING
  q = instanceMatrix * q; on = mat3(instanceMatrix) * on;
#endif
  vWorld = (modelMatrix * q).xyz; vUpN = mat3(modelMatrix) * on; }`;
/** Adds GLSL to a Lambert material. `keep` leaves normals alone on back faces; `soft` lets light wrap around. */
function patch(m, key, { begin = '', normal, colour = '', end = '', vpars = '', fpars = '', bump = '', keep, soft, lift }) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    let v = PARS + vpars + '\n' + s.vertexShader.replace('#include <project_vertex>', PLACE).replace('#include <begin_vertex>', `#include <begin_vertex>\n${begin}`);
    if (normal) v = v.replace('#include <beginnormal_vertex>', normal);
    if (lift) v = v.replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\nworldPosition.xyz += uSun * 0.7;\n#endif\n#include <shadowmap_vertex>');
    let f = PARS + fpars + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${keep ? 'normal = normalize(vNormal);' : ''}${bump}`)
      .replace('#include <opaque_fragment>', `${end}\n#include <opaque_fragment>`);
    if (soft) f = f.replace('#include <lights_lambert_pars_fragment>', T.ShaderChunk.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', 'smoothstep( -0.35, 0.6, dot( geometryNormal, directLight.direction ) )'));
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `flora-${key}`;
  return m;
}
/** Painted wood, plaster and stone: soft blotches instead of one flat colour. */
export const surface = m => patch(m, 'surface', { colour: 'diffuseColor.rgb *= pow(0.84 + 0.2 * texture2D(uNoise, vWorld.xz * 0.31 + vWorld.y * 0.23).g + 0.1 * texture2D(uNoise, vWorld.xy * 0.9 + vWorld.z * 0.7).b, 2.2);' });

const mossy = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'mossy', { keep: true, colour: `
{ float a = texture2D(uNoise, vWorld.xz * 0.21 + vWorld.y * 0.17).g, b = texture2D(uNoise, vWorld.xy * 0.6 + vWorld.z * 0.4).b;
  diffuseColor.rgb = mix(diffuseColor.rgb * pow(0.76 + a * 0.3 + b * 0.22, 2.2), lin(vec3(0.42, 0.56, 0.3)), smoothstep(0.55, 0.95, normalize(vUpN).y + (a - 0.5) * 0.9) * 0.45); }` });

const WIND = '{ vec4 o = vec4(position, 1.0);\n#ifdef USE_INSTANCING\no = instanceMatrix * o;\n#endif\no = modelMatrix * o;\n';
const leafMap = leafTexture();
const leafMat = color => {
  const m = patch(new T.MeshLambertMaterial({ map: leafMap, alphaTest: 0.42, vertexColors: true, side: T.DoubleSide, color }), 'leaf', { keep: true, soft: true, lift: true,
    begin: `${WIND} transformed += vec3(0.07, 0.02, 0.05) * sin(uTime * 1.3 + o.x * 0.35 + o.z * 0.25) + vec3(0.025, 0.03, -0.02) * sin(uTime * 3.7 + o.y * 2.0 + o.x * 3.0); }` });
  m.userData.tint = true;
  return m;
};
const stemMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'stem', { keep: true, soft: true,
  begin: `${WIND} transformed.xz += position.y * vec2(0.16, 0.1) * sin(uTime * 1.9 + o.x * 0.6 + o.z * 0.4); }` });

export const groundMat = patch(new T.MeshLambertMaterial(), 'ground', { colour: `
{ vec2 w = vWorld.xz;
  float fine = texture2D(uNoise, w * 0.11).g, tiny = texture2D(uNoise, w * 0.47).b;
  vec3 g = meadow(w);
  vec4 m = texture2D(uMask, (w + (vec2(fine, tiny) - 0.5) * 1.1) / ${MASK}.0 + 0.5);
  g = mix(g, vec3(0.74, 0.66, 0.53), smoothstep(0.15, 0.85, m.r) * 0.85);
  g = mix(g, vec3(0.87, 0.8, 0.63), m.b);
  g *= 0.86 + 0.18 * fine + 0.12 * tiny;
  float ring = length(w), soft = fwidth(ring) * 1.5 + 0.03; // the square: rings of cobbles around the well
  if (ring < 9.4) {
    float row = floor(ring / 0.62), count = max(6.0, floor((row + 0.5) * 0.62 * 6.2832 / 0.95)), turn = (atan(w.y, w.x) / 6.2832 + 0.5) * count + row * 0.37, one = fract(sin(row * 41.3 + mod(floor(turn), count) * 17.7) * 4375.5);
    vec2 q = vec2(abs(fract(ring / 0.62) - 0.5) * 0.62, abs(fract(turn) - 0.5) * (row + 0.5) * 0.62 * 6.2832 / count);
    float gap = max(q.x - 0.27, q.y - (row + 0.5) * 0.62 * 3.1416 / count + 0.04), fade = 1.0 - smoothstep(0.1, 0.45, fwidth(ring)), worn = smoothstep(9.2 - fine * 1.8, 7.8 - fine * 1.8, ring);
    vec3 cobble = mix(vec3(0.6, 0.57, 0.52), vec3(0.76, 0.72, 0.64), one) * (0.88 + 0.2 * tiny);
    if (row == 5.0 || row == 10.0) cobble *= vec3(0.78, 0.76, 0.9);
    g = mix(g, mix(mix(vec3(0.66, 0.63, 0.56), cobble, fade), vec3(0.44, 0.47, 0.36), smoothstep(-soft, soft, gap) * 0.8 * fade), worn);
  }
  diffuseColor.rgb = lin(g); }` });

export const soilMat = patch(new T.MeshLambertMaterial(), 'soil', { colour: `
{ float a = texture2D(uNoise, vWorld.xz * 0.23).g, b = texture2D(uNoise, vWorld.xz * 1.1).b, furrow = 0.5 + 0.5 * sin(vWorld.x * 14.0 + a * 2.0);
  diffuseColor.rgb = lin(mix(vec3(0.34, 0.23, 0.16), vec3(0.55, 0.39, 0.27), furrow * 0.6 + b * 0.4) * (0.8 + 0.4 * a)); }` });

/** Floor boards; `color` tints them. */
export const boards = color => patch(new T.MeshLambertMaterial({ color }), 'boards', { colour: `
{ float row = floor(vWorld.z / 0.26), along = vWorld.x / 1.9 + fract(sin(row * 12.9) * 437.5), id = fract(sin(row * 41.3 + floor(along) * 17.7) * 4375.5);
  float grain = texture2D(uNoise, vec2(vWorld.x * 0.16 + id * 7.0, vWorld.z * 1.9 + id)).b, blotch = texture2D(uNoise, vWorld.xz * 0.13 + id).g;
  vec2 e = vec2(min(fract(along), 1.0 - fract(along)) * 1.9, min(fract(vWorld.z / 0.26), 1.0 - fract(vWorld.z / 0.26)) * 0.26);
  float w = fwidth(vWorld.z) + 0.004;
  vec3 c = mix(vec3(0.66, 0.48, 0.33), vec3(0.8, 0.61, 0.43), id) * (0.76 + 0.26 * grain + 0.16 * blotch);
  c *= 1.0 - 0.5 * smoothstep(0.004 + w, 0.004, min(e.x, e.y)) * (1.0 - smoothstep(0.015, 0.07, w));
  diffuseColor.rgb *= lin(c); }` });

/** Pond of radius r around x, z. */
export const pondMat = (x, z, r) => patch(new T.MeshLambertMaterial(), 'pond', {
  colour: `
  vec2 pw = vWorld.xz; float depth = (${r.toFixed(2)} - distance(pw, vec2(${x.toFixed(2)}, ${z.toFixed(2)}))) * 0.9;
  vec2 pa = texture2D(uNoise, pw * 0.06 + uTime * vec2(0.013, 0.009)).rg, pb = texture2D(uNoise, pw * 0.13 - uTime * vec2(0.018, 0.024)).gb, pd = texture2D(uNoise, pw * 0.33 + uTime * vec2(-0.04, 0.03)).rb;
  float edge = depth + (pa.x - 0.5) * 0.5, foam = clamp(smoothstep(0.22, 0.02, edge) + smoothstep(0.07, 0.0, abs(edge - 0.45 - 0.15 * sin(uTime * 0.8 + pa.y * 5.0))) * 0.5 * step(0.4, pd.x), 0.0, 1.0);
  diffuseColor.rgb = mix(mix(lin(vec3(0.36, 0.83, 0.77)), lin(vec3(0.12, 0.45, 0.56)), smoothstep(0.1, 2.6, depth)), vec3(0.9), foam * 0.8);`,
  bump: 'vec3 wn = normalize(vec3((pa + pb * 0.8 + pd * 0.5 - 1.15) * 0.42, 1.0).xzy); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);',
  end: `{ vec3 v = normalize(cameraPosition - vWorld), rr = reflect(-v, wn); float fr = 0.03 + 0.75 * pow(1.0 - max(dot(wn, v), 0.0), 4.0);
    outgoingLight = mix(outgoingLight, uSky, fr * (1.0 - foam)) + vec3(1.0, 0.95, 0.8) * smoothstep(0.985, 0.998, dot(rr, uSun)) * 0.8; }`,
});

// ---------- shapes ----------
class Shape {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; }
  tri(a, b, c, col, n = null, uv = [[0, 0], [0, 0], [0, 0]]) {
    const f = n || norm(cross(sub(b, a), sub(c, a)));
    [a, b, c].forEach((v, i) => { this.p.push(...v); this.n.push(...(Array.isArray(f[0]) ? f[i] : f)); this.t.push(...uv[i]); this.c.push(...(Array.isArray(col[0]) ? col[i] : col).map(x => Math.max(0, x) ** 2.2)); });
  }
  quad(a, b, c, d, col, n, uv) {
    const pick = (o, k) => (Array.isArray(o?.[0]) ? k.map(i => o[i]) : o);
    this.tri(a, b, c, pick(col, [0, 1, 2]), pick(n, [0, 1, 2]), uv && pick(uv, [0, 1, 2]));
    this.tri(a, c, d, pick(col, [0, 2, 3]), pick(n, [0, 2, 3]), uv && pick(uv, [0, 2, 3]));
  }
  tube(rings, sides, col, cap = true) { // rings of [x, y, z, radius]
    const P = rings.map(([x, y, z, r]) => Array.from({ length: sides + 1 }, (_, i) => { const a = i / sides * PI * 2; return [x + sin(a) * r, y, z + cos(a) * r]; }));
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
      const nn = k => { const a = k / sides * PI * 2; return norm([sin(a), (rings[j][3] - rings[j + 1][3]) / (Math.abs(rings[j + 1][1] - rings[j][1]) + 0.01) * 0.6, cos(a)]); };
      this.quad(P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i], col, [nn(i), nn(i + 1), nn(i + 1), nn(i)]);
    }
    if (cap) { const t = rings.at(-1), Q = P.at(-1); for (let i = 0; i < sides; i++) this.tri([t[0], t[1], t[2]], Q[i], Q[i + 1], col, [0, 1, 0]); }
  }
  // A cloud of leaf cards around c
  puff(R, c, r, n, squash = 0.8, size = 1) {
    for (let k = 0; k < n; k++) {
      const y = 1 - (k + 0.5) / n * 1.75, a = k * 2.39996 + R() * 0.4, q = Math.sqrt(Math.max(0, 1 - y * y)), d = [cos(a) * q, y, sin(a) * q], at = add(c, [d[0], d[1] * squash, d[2]], r * (0.72 + R() * 0.2));
      const h = r * (0.42 + R() * 0.14) * size, side = norm(cross(d, [0.01, 1, 0.02])), up = cross(side, d), t = R() * 6.28, u = add(scale(side, cos(t)), up, sin(t)), v = add(scale(side, -sin(t)), up, cos(t));
      const lean = norm(add(d, [R() - 0.5, R() - 0.5, R() - 0.5], 0.7)), corner = (i, j) => add(add(add(at, u, i * h), v, j * h), lean, i * j * h * 0.18);
      const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], shade = 0.68 + 0.32 * smooth(-0.9, 0.9, y), nn = pts.map(p => norm(add(norm(sub(p, c)), [0, 0.25, 0])));
      this.quad(...pts, [shade, shade, shade], nn, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  mesh(material, shadow = true) {
    const g = new T.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n));
    const m = new T.Mesh(g, material);
    m.castShadow = shadow; m.receiveShadow = true;
    return m;
  }
}

function tree(kind) {
  const s = new Shape(), leaves = new Shape(), R = rng({ oak: 3, pine: 8, blossom: 21 }[kind]), bark = { oak: [0.45, 0.34, 0.26], pine: [0.36, 0.27, 0.23], blossom: [0.36, 0.27, 0.29] }[kind];
  if (kind === 'pine') {
    s.tube([[0, 0, 0, 0.32], [0, 0.5, 0, 0.2], [0.03, 3, 0, 0.14], [0, 6.6, 0, 0.03]], 7, bark);
    for (let k = 0; k < 6; k++) { const y = 1.7 + k * 0.92, r = lerp(1.75, 0.42, k / 5); for (let i = 0; i < 5 - (k > 3 ? 1 : 0); i++) { const a = i * 1.2566 + k * 0.8; leaves.puff(R, [sin(a) * r * 0.52, y - 0.12, cos(a) * r * 0.52], r * 0.62, 9, 0.5, 1.15); } }
    leaves.puff(R, [0, 6.55, 0], 0.42, 8, 1.5);
  } else {
    const h = kind === 'oak' ? 2.5 : 2.1, bend = kind === 'oak' ? 0.18 : 0.45;
    s.tube([[0, -0.1, 0, 0.48], [0.02, 0.28, 0, 0.29], [bend * 0.5, h * 0.5, 0.05, 0.22], [bend, h, 0, 0.19], [bend * 0.7, h * 1.45, 0.1, 0.1]], 8, bark);
    const blobs = kind === 'oak' ? [[0, 4.3, 0, 1.5], [1.25, 3.55, 0.3, 1.1], [-1.1, 3.7, 0.5, 1.15], [0.1, 3.45, -1.25, 1.1], [0.2, 3.35, 1.3, 1], [-0.7, 4.75, -0.6, 1]] : [[0.3, 3.7, 0, 1.25], [1.6, 3.2, 0.2, 0.95], [-1.15, 3.15, 0.5, 1], [0.4, 3.05, -1.4, 0.95], [0.5, 2.9, 1.45, 0.9]];
    for (const [x, y, z, r] of blobs) { s.tube([[bend, h * 0.92, 0, 0.13], [lerp(bend, x, 0.5), lerp(h, y, 0.4), z * 0.4, 0.09], [x * 0.9, y - 0.2, z * 0.9, 0.04]], 5, bark, false); leaves.puff(R, [x, y, z], r, Math.round(30 * r), 0.78); }
  }
  return [s.mesh(mossy), leaves.mesh(leafMat(0xffffff))];
}

function bush(blobs, color, seed) {
  const s = new Shape(), R = rng(seed);
  for (const [x, y, z, r] of blobs) s.puff(R, [x, y, z], r, Math.round(16 + 14 * r), 0.85, 1.1);
  return [s.mesh(leafMat(color))];
}

function rock(seed) {
  const s = new Shape(), R = rng(seed), grey = [0.62, 0.6, 0.6], n = 12, cuts = Array.from({ length: 13 }, () => ({ n: norm([R() - 0.5, (R() - 0.35) * 0.9, R() - 0.5]), d: 0.66 + R() * 0.24 }));
  const at = (i, j) => { // a sphere trimmed by random planes gives clean chiselled faces
    const a = i / n * PI * 2, e = (j / 8 - 0.5) * PI, d = [cos(a) * cos(e), sin(e), sin(a) * cos(e)];
    let r = 1;
    for (const c of cuts) { const k = d[0] * c.n[0] + d[1] * c.n[1] + d[2] * c.n[2]; if (k > 0) r = Math.min(r, c.d / k); }
    return [d[0] * r, d[1] * r * 0.85, d[2] * r];
  };
  for (let j = 0; j < 8; j++) for (let i = 0; i < n; i++) { const p = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; if (j) s.tri(p[0], p[1], p[3], grey); if (j < 7) s.tri(p[1], p[2], p[3], grey); if (!j) s.tri(p[0], p[1], p[2], grey); }
  return [s.mesh(mossy)];
}

const GREEN = [0.33, 0.58, 0.3], UP = [0, 1, 0];
function stem(s, x, z, y, w = 0.007) {
  s.quad([x - w, 0, z], [x + w, 0, z], [x + w * 0.7, y, z], [x - w * 0.7, y, z], GREEN, UP);
  s.tri([x, 0.02, z], [x + 0.07, 0.1, z + 0.03], [x + 0.02, 0.05, z + 0.04], GREEN, UP);
}
function flower(kind) {
  const s = new Shape(), petals = [6, 5, 8, 5][kind], h = [0.34, 0.28, 0.4, 0.3][kind], col = [[0.98, 0.97, 0.93], [0.55, 0.62, 0.98], [0.99, 0.8, 0.35], [0.97, 0.6, 0.66]][kind];
  for (const [x, z, k] of [[0, 0, 1], [0.12, 0.07, 0.75], [-0.09, 0.1, 0.62], [0.03, -0.12, 0.84]]) {
    const y = h * k;
    stem(s, x, z, y);
    for (let p = 0; p < petals; p++) {
      const a = p / petals * PI * 2, r = 0.05 * k + 0.012, d = [sin(a), 0, cos(a)], e = [cos(a), 0, -sin(a)], c = [x, y, z], w = r * (kind === 2 ? 0.3 : 0.5), tip = add(add(c, d, r), UP, r * 0.35), mid = add(add(c, d, r * 0.6), UP, r * 0.36);
      s.quad(c, add(mid, e, w), tip, add(mid, e, -w), [scale(col, 0.8), col, col, col], UP);
    }
    s.tri([x - 0.012, y + 0.008, z - 0.009], [x, y + 0.01, z + 0.014], [x + 0.012, y + 0.008, z - 0.009], kind === 2 ? [0.6, 0.36, 0.2] : [0.98, 0.82, 0.35], UP);
  }
  return [s.mesh(stemMat, false)];
}
/** Lavender sprigs or ears of wheat: whorls of small leaves up a stalk. */
function spikes(count, spread, height, stalk, from, to, seed) {
  const s = new Shape(), R = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, d = spread * Math.sqrt((i + 0.4) / count), x = cos(a) * d, z = sin(a) * d, y = height * (0.72 + R() * 0.28), lx = x * 0.35, lz = z * 0.35;
    s.quad([x - 0.007, 0, z], [x + 0.007, 0, z], [x + lx + 0.005, y, z + lz], [x + lx - 0.005, y, z + lz], stalk, UP);
    s.tri([x, 0, z], [x + cos(a) * 0.09, y * 0.4, z + sin(a) * 0.09], [x + 0.014, 0.02, z + 0.014], stalk, UP);
    for (let j = 0; j < 7; j++) {
      const t = 0.56 + j * 0.068, c = from.map((v, k) => lerp(v, to[k], j / 6 * (0.7 + R() * 0.3))), r = 0.034 * (1 - j * 0.085), px = x + lx * t, pz = z + lz * t;
      for (let k = 0; k < 3; k++) { const b = k * 2.094 + j * 0.9; s.tri([px, y * t, pz], [px + cos(b - 0.5) * r, y * (t + 0.05), pz + sin(b - 0.5) * r], [px + cos(b + 0.5) * r, y * (t + 0.075), pz + sin(b + 0.5) * r], c, UP); }
    }
  }
  return [s.mesh(stemMat, false)];
}

function mushrooms() {
  const s = new Shape();
  for (const [x, z, k] of [[0, 0, 1], [0.13, 0.05, 0.65], [-0.08, 0.11, 0.5]]) {
    s.tube([[x, 0, z, 0.035 * k], [x, 0.15 * k, z, 0.024 * k]], 7, [0.93, 0.88, 0.78], false);
    s.tube([[x, 0.13 * k, z, 0.03 * k], [x, 0.14 * k, z, 0.1 * k], [x, 0.19 * k, z, 0.08 * k], [x, 0.225 * k, z, 0.035 * k]], 9, [0.8, 0.34, 0.27]);
  }
  return [s.mesh(tileMat, false)];
}

const MAKERS = {
  Mushroom: mushrooms,
  Oak: () => tree('oak'), Pine: () => tree('pine'), Blossom: () => tree('blossom'),
  Stone_1: () => rock(2), Stone_2: () => rock(9), Stone_3: () => rock(16),
  Daisy: () => flower(0), Bluebell: () => flower(1), Sunflower: () => flower(2), Rose: () => flower(3),
  // These names are used by the crops in data.js
  Bush: () => bush([[0, 0.42, 0, 0.5], [0.4, 0.32, 0.14, 0.36], [-0.36, 0.33, 0.2, 0.38], [0.04, 0.3, -0.38, 0.36]], 0x8fbf62, 5),
  Plant_2: () => bush([[0, 0.3, 0, 0.36], [0.26, 0.22, 0.12, 0.26], [-0.24, 0.24, -0.1, 0.27]], 0x9dbb95, 12),
  Plant_3: () => bush([[0, 0.32, 0, 0.36], [0, 0.66, 0, 0.27], [0.18, 0.24, 0.14, 0.26]], 0xb3cf5a, 14),
  Flowers_1: () => flower(0),
  Flowers_2: () => spikes(17, 0.2, 0.48, [0.45, 0.6, 0.42], [0.45, 0.33, 0.72], [0.74, 0.6, 0.95], 4),
  Grass_Big: () => spikes(22, 0.26, 0.85, [0.72, 0.65, 0.34], [0.84, 0.68, 0.32], [0.95, 0.82, 0.48], 6),
};
export function makePlants(prefabs) {
  for (const [name, make] of Object.entries(MAKERS)) { const g = new T.Group(); g.add(...make()); prefabs[name] = g; }
}
const TINTS = { Oak: [[0.43, 0.63, 0.32], [0.6, 0.7, 0.35]], Pine: [[0.22, 0.5, 0.36], [0.3, 0.57, 0.36]], Blossom: [[0.98, 0.68, 0.8], [0.86, 0.74, 0.98]] };
export const treeTint = (kind, t) => new T.Color().setRGB(...TINTS[kind][0].map((c, k) => lerp(c, TINTS[kind][1][k], t)), T.SRGBColorSpace);

/** Overlapping roof tiles on a gable whose ridge runs along x; y = 0 is the top of the walls. */
export function roofTiles(hx, hz, rise, color) {
  const s = new Shape(), R = rng(31), k = rise / hz, L = Math.hypot(1, k), rows = Math.round(hz * L / 0.36), cols = Math.round(hx * 2 / 0.42), base = new T.Color(color).getRGB({}, T.SRGBColorSpace), col = [base.r, base.g, base.b];
  for (const f of [1, -1]) for (let j = 0; j < rows; j++) {
    const at = (u, lift) => [u * hz, rise - u * hz * k + lift], [z0, y0] = at(j / rows, 0.12), [z1, y1] = at((j + 1.12) / rows, 0.17);
    for (let i = 0; i <= cols; i++) {
      const shift = j % 2 ? 0.5 : 0, x = v => clamp(-hx + (v - shift) / cols * 2 * hx, -hx, hx), a = x(i), b = x(i + 1);
      if (b - a < 0.03) continue;
      const c = scale(col, 0.84 + R() * 0.3), A = [a, y0, f * z0], B = [b, y0, f * z0], C = [b - 0.012, y1, f * z1], D = [a + 0.012, y1, f * z1];
      s.quad(A, B, C, D, c, [0, 1 / L, f * k / L]); s.quad(D, C, add(C, UP, -0.05), add(D, UP, -0.05), scale(c, 0.7), [0, 0, f]);
    }
  }
  return s.mesh(tileMat);
}
const tileMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'tile', { keep: true });

// ---------- grass ----------
// Tufts live on a grid that wraps around the camera; the mask decides where they may grow.
const TUFTS = 26000, RANGE = 46;
let grass;
export function makeGrass() {
  const blades = [], R = rng(3), rand = rng(99);
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566 + R(), d = 0.03 + R() * 0.12, x = sin(a) * d, z = cos(a) * d, t = R() * 3.14, w = 0.018 + R() * 0.009, h = 0.7 + R() * 0.45, p = (o, y) => [x + cos(t) * o + sin(a) * y * y * 0.13, y * h, z + sin(t) * o + cos(a) * y * y * 0.13];
    blades.push(p(-w, 0), p(w, 0), p(w * 0.75, 0.55), p(-w, 0), p(w * 0.75, 0.55), p(-w * 0.75, 0.55), p(-w * 0.75, 0.55), p(w * 0.75, 0.55), p(0, 1));
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(blades.flat(), 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(blades.flatMap(() => UP), 3)); // three.js shades flat without it
  g.setAttribute('iA',new T.InstancedBufferAttribute(new Float32Array(TUFTS * 4).map(() => rand()), 4));
  grass = new T.Mesh(g, patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), 'grass', { keep: true, soft: true, normal: 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);',
    vpars: 'attribute vec4 iA; varying vec3 vTuft;', fpars: 'varying vec3 vTuft;', colour: 'diffuseColor.rgb = vTuft;', begin: `
  vec2 b = iA.xy * ${RANGE}.0; b += floor((uCentre.xz - b) / ${RANGE}.0 + 0.5) * ${RANGE}.0;
  vec4 mk = texture2D(uMask, b / ${MASK}.0 + 0.5); float thick = mix(0.55, 1.0, smoothstep(0.3, 0.55, texture2D(uNoise, b * 0.0075 + 0.31).r));
  float keep = smoothstep(0.0, 0.25, thick * (1.0 - mk.g) - iA.z * 0.8) * (1.0 - smoothstep(0.72, 1.0, length(b - uCentre.xz) / ${RANGE / 2}.0));
  if (b.x > uRoom.x && b.x < uRoom.y && b.y > uRoom.z && b.y < uRoom.w) keep = 0.0;
  float ang = iA.w * 6.283, hh = position.y * (0.2 + 0.24 * iA.z + 0.16 * texture2D(uNoise, b * 0.02).r) * keep;
  vec2 q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * position.xz * step(0.05, keep);
  float gust = texture2D(uNoise, b * 0.011 - uTime * vec2(0.035, 0.022)).r;
  vec2 bend = vec2(0.9, 0.55) * (gust - 0.38) * 1.5 + 0.12 * vec2(sin(uTime * 2.6 + b.x * 1.7), cos(uTime * 2.2 + b.y * 1.9));
  vec2 dw = b + q - uWalker.xz; bend += normalize(dw + 0.001) * max(0.0, 0.75 - length(dw)) * 2.4;
  transformed = vec3(b.x + q.x, 0.0, b.y + q.y); transformed.xz += bend * hh * position.y; transformed.y = hh * (1.0 - 0.35 * min(1.0, dot(bend, bend)));
  vTuft = lin(meadow(b) * mix(vec3(0.8, 0.86, 0.8), vec3(1.06, 1.05, 0.95), position.y)) * (1.0 + (gust - 0.4) * 0.7 * position.y);` }));
  grass.frustumCulled = false; grass.receiveShadow = true;
  grassQuality(grassQuality.high);
  return grass;
}
export function grassQuality(high) {
  grassQuality.high = high;
  if (grass) grass.geometry.instanceCount = high ? TUFTS : 8000;
}

export function updateFlora(time, focus, eye, sun, sky) {
  U.uTime.value = time; U.uSun.value.copy(sun).normalize(); U.uSky.value.copy(sky); U.uWalker.value.copy(focus);
  U.uCentre.value.copy(focus).sub(eye).setY(0).normalize().multiplyScalar(6).add(focus);
  if (room) U.uRoom.value.set(room.x0 - 0.3, room.x1 + 0.3, room.z0 - 0.3, room.z1 + 0.3);
}
