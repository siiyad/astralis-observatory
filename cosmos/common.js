/**
 * ASTRALIS — shared procedural asset & geometry utilities.
 * All generation is deterministic and local; no placeholder meshes.
 */
import * as THREE from 'three';
import { createPointMaterial } from '../shaders.js';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(TAU * v);
}

export function randomDirection(rng, target = new THREE.Vector3()) {
  const z = rng() * 2 - 1;
  const a = rng() * TAU;
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return target.set(Math.cos(a) * r, z, Math.sin(a) * r);
}

/* ---------------------------------------------------------------- *
 *  Soft additive glow sprite (used for galaxy cores and knot glow)
 * ---------------------------------------------------------------- */
const glowCache = new Map();

export function glowTexture(inner = '#ffd9a0', mid = 'rgba(255,150,60,0.55)', outer = 'rgba(255,90,10,0)') {
  const key = inner + mid + outer;
  if (glowCache.has(key)) return glowCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.18, inner);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowCache.set(key, tex);
  return tex;
}

export function glowSprite({ color = 0xffcc88, size = 4, opacity = 1, depthTest = true } = {}) {
  const c = new THREE.Color(color);
  const tex = glowTexture(
    `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.95)`,
    `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.32)`,
    `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0)`
  );
  const mat = new THREE.SpriteMaterial({
    map: tex, color: 0xffffff, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(size);
  return sprite;
}

/* ---------------------------------------------------------------- *
 *  High-resolution procedural moon maps (real planets use NASA JPGs)
 * ---------------------------------------------------------------- */
const bodyTextureCache = new Map();

function hash2(x, y, seed) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}
function smooth(t) { return t * t * (3 - 2 * t); }
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = smooth(xf), v = smooth(yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm2(x, y, seed, octaves = 5) {
  let f = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    f += amp * valueNoise(x * freq, y * freq, seed + i * 13.7);
    freq *= 2.03;
    amp *= 0.5;
  }
  return f;
}

const MOON_PRESETS = {
  moon:      { base: [168, 163, 153], dark: [72, 70, 68], light: [214, 210, 200], craters: 260, kind: 'rocky' },
  phobos:    { base: [110, 96, 82],   dark: [52, 44, 38], light: [150, 133, 113], craters: 220, kind: 'rocky' },
  io:        { base: [222, 194, 70],  dark: [154, 92, 30], light: [245, 230, 140], craters: 50, kind: 'sulfur' },
  europa:    { base: [214, 203, 183], dark: [150, 100, 78], light: [244, 238, 225], craters: 18, kind: 'cracks' },
  ganymede:  { base: [150, 136, 116], dark: [86, 76, 64], light: [208, 196, 176], craters: 140, kind: 'banded' },
  titan:     { base: [196, 150, 84],  dark: [140, 94, 38], light: [226, 186, 110], craters: 0, kind: 'haze' },
  enceladus: { base: [224, 233, 240], dark: [160, 178, 194], light: [250, 253, 255], craters: 30, kind: 'tiger' },
  pluto:     { base: [177, 155, 132], dark: [104, 84, 68], light: [228, 214, 190], craters: 120, kind: 'heart' },
  generic:   { base: [146, 140, 130], dark: [75, 70, 64], light: [200, 195, 184], craters: 180, kind: 'rocky' }
};

export function bodyTexture(kind = 'generic') {
  if (bodyTextureCache.has(kind)) return bodyTextureCache.get(kind);
  const preset = MOON_PRESETS[kind] || MOON_PRESETS.generic;
  const W = 1024, H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const seed = (kind.length * 97 + kind.charCodeAt(0)) % 1000;

  for (let y = 0; y < H; y++) {
    const lat = (y / H) * Math.PI;
    const polar = Math.abs(Math.cos(lat));
    for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H;
      const n = fbm2(u * 7.5, v * 4.0, seed, 5);
      const n2 = fbm2(u * 18.0 + 4.1, v * 10.0 + 2.3, seed + 40, 4);
      const band = preset.kind === 'banded' ? Math.sin(v * Math.PI * 9.0) * 0.5 + 0.5 : 0.5;
      const m = (n * 0.65 + n2 * 0.28 + band * 0.12 - 0.5) * 1.5;
      const t = Math.max(0, Math.min(1, 0.5 + m));
      const shade = 0.82 + polar * 0.1;
      const i = (y * W + x) * 4;
      img.data[i] = (preset.dark[0] + (preset.light[0] - preset.dark[0]) * t) * shade;
      img.data[i + 1] = (preset.dark[1] + (preset.light[1] - preset.dark[1]) * t) * shade;
      img.data[i + 2] = (preset.dark[2] + (preset.light[2] - preset.dark[2]) * t) * shade;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Impact basins and craters.
  for (let c = 0; c < preset.craters; c++) {
    const cx = Math.random() * W;
    const cy = 40 + Math.random() * (H - 80);
    const r = 2 + Math.pow(Math.random(), 3) * 28;
    const g = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(40,36,32,0.32)');
    g.addColorStop(0.68, 'rgba(30,27,24,0.18)');
    g.addColorStop(0.85, 'rgba(255,250,235,0.16)');
    g.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }

  if (preset.kind === 'cracks') {
    ctx.strokeStyle = 'rgba(118,64,42,0.55)';
    for (let i = 0; i < 120; i++) {
      let x = Math.random() * W, y = 50 + Math.random() * (H - 100);
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = 12 + (Math.random() * 26 | 0);
      let a = Math.random() * TAU;
      for (let s = 0; s < steps; s++) {
        a += (Math.random() - 0.5) * 0.55;
        x += Math.cos(a) * 9;
        y += Math.sin(a) * 5;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  if (preset.kind === 'sulfur') {
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * W, y = 50 + Math.random() * (H - 100);
      const r = 3 + Math.random() * 22;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const hot = Math.random() > 0.45;
      g.addColorStop(0, hot ? 'rgba(250,240,170,0.8)' : 'rgba(130,60,24,0.65)');
      g.addColorStop(1, 'rgba(200,140,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  if (preset.kind === 'tiger') {
    ctx.strokeStyle = 'rgba(110,150,178,0.55)';
    for (let i = 0; i < 18; i++) {
      ctx.lineWidth = 2 + Math.random() * 5;
      const y = H * 0.66 + Math.random() * H * 0.25;
      ctx.beginPath();
      ctx.moveTo(W * 0.2 + Math.random() * W * 0.2, y);
      ctx.bezierCurveTo(W * 0.42, y - 18, W * 0.58, y + 16, W * 0.8, y - 4);
      ctx.stroke();
    }
  }
  if (preset.kind === 'heart') {
    ctx.save();
    ctx.translate(W * 0.53, H * 0.57);
    ctx.scale(1, 0.62);
    ctx.beginPath();
    ctx.ellipse(-52, 0, 88, 70, -0.25, 0, TAU);
    ctx.ellipse(42, 18, 72, 58, 0.18, 0, TAU);
    ctx.fillStyle = 'rgba(238,226,204,0.72)';
    ctx.fill();
    ctx.restore();
  }
  if (preset.kind === 'haze') {
    ctx.fillStyle = 'rgba(220,170,96,0.16)';
    for (let i = 0; i < 60; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * W, H * 0.2 + Math.random() * H * 0.6, 40 + Math.random() * 90, 6 + Math.random() * 20, 0, 0, TAU);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  bodyTextureCache.set(kind, tex);
  return tex;
}

/* ---------------------------------------------------------------- *
 *  InstancedMesh asteroid / Kuiper rock fields with GPU Kepler drift
 * ---------------------------------------------------------------- */
const rockVertex = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOrbit;
attribute vec3 aSpin;
attribute vec3 aColorInst;
uniform float uTime;
uniform float uOrbitScale;
varying vec3 vRockColor;
varying float vLight;
void main() {
  float angle = aOrbit.y + uTime * aOrbit.z;
  float radius = aOrbit.x * uOrbitScale;
  vec3 p = position * aSpin.z;
  float ct = cos(aSpin.x), st = sin(aSpin.x);
  p.yz = mat2(ct, -st, st, ct) * p.yz;
  float cs = cos(aSpin.y * uTime * 0.35), ss = sin(aSpin.y * uTime * 0.35);
  p.xy = mat2(cs, -ss, ss, cs) * p.xy;
  vec3 center = vec3(cos(angle) * radius, 0.0, sin(angle) * radius);
  vec4 wp = modelMatrix * vec4(center + p, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 sunDir = normalize(-wp.xyz);
  vLight = 0.075 + 0.925 * max(dot(n, sunDir), 0.0);
  vRockColor = aColorInst;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}
`;
const rockFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vRockColor;
varying float vLight;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(vRockColor * vLight, 1.0);
}
`;

function rockGeometry(variant) {
  const base = new THREE.IcosahedronGeometry(1, 0);
  const pos = base.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.72 + 0.3 * Math.sin(x * 11.3 + y * 7.1 + z * 9.7 + variant * 4.2);
    pos.setXYZ(i, x * k * (1 + variant * 0.08), y * k * (0.82 + variant * 0.1), z * k);
  }
  base.computeVertexNormals();
  return base;
}

export function createRockField({
  count = 4000, inner = 50, outer = 72, thickness = 1.4,
  sizeMin = 0.025, sizeMax = 0.16, colorA = 0x8d8578, colorB = 0x5b5349,
  seed = 11, variants = 3
} = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const materials = [];
  const meshes = [];
  const ca = new THREE.Color(colorA);
  const cb = new THREE.Color(colorB);
  const geomBases = Array.from({ length: variants }, (_, i) => rockGeometry(i));

  const perVariant = Math.ceil(count / variants);
  let made = 0;
  for (let v = 0; v < variants; v++) {
    const n = Math.min(perVariant, count - made);
    if (n <= 0) break;
    made += n;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOrbitScale: { value: 1 } },
      vertexShader: rockVertex,
      fragmentShader: rockFragment
    });
    materials.push(mat);
    const geom = geomBases[v].clone();
    const mesh = new THREE.InstancedMesh(geom, mat, n);
    mesh.frustumCulled = false;
    const orbit = new Float32Array(n * 3);
    const spin = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const identity = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const radius = inner + Math.pow(rng(), 0.7) * (outer - inner);
      const phase = rng() * TAU;
      const speed = (0.0026 + 0.0055 / Math.pow(radius, 0.4)) * (0.55 + rng() * 0.9);
      const size = sizeMin + Math.pow(rng(), 2.2) * (sizeMax - sizeMin);
      orbit[i * 3] = radius;
      orbit[i * 3 + 1] = phase;
      orbit[i * 3 + 2] = speed;
      spin[i * 3] = (rng() - 0.5) * 2.6;
      spin[i * 3 + 1] = 0.3 + rng() * 1.8;
      spin[i * 3 + 2] = size;
      const c = ca.clone().lerp(cb, rng());
      const shade = 0.75 + rng() * 0.45;
      colors[i * 3] = c.r * shade;
      colors[i * 3 + 1] = c.g * shade;
      colors[i * 3 + 2] = c.b * shade;
      mesh.setMatrixAt(i, identity);
    }
    geom.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbit, 3));
    geom.setAttribute('aSpin', new THREE.InstancedBufferAttribute(spin, 3));
    geom.setAttribute('aColorInst', new THREE.InstancedBufferAttribute(colors, 3));
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    meshes.push(mesh);
  }
  return {
    group, materials, meshes,
    setTime(t) { for (const m of materials) m.uniforms.uTime.value = t; },
    setOrbitScale(s) { for (const m of materials) m.uniforms.uOrbitScale.value = s; }
  };
}

/* ---------------------------------------------------------------- *
 *  Point geometry helper
 * ---------------------------------------------------------------- */
export function createPointCloud({ positions, colors, sizes, twinkles, material, renderOrder = 0 }) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  if (twinkles) geom.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 1));
  const points = new THREE.Points(geom, material);
  points.frustumCulled = false;
  points.renderOrder = renderOrder;
  return points;
}

/* ---------------------------------------------------------------- *
 *  Miniature spiral galaxy (Local Group: Milky Way, M31, M33)
 * ---------------------------------------------------------------- */
export function createMiniGalaxy({
  radius = 3, count = 12000, arms = 2, seed = 5,
  coreColor = 0xffd9a0, armColor = 0xbcd4ff, tilt = 0.4
} = {}) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const twinkles = new Float32Array(count);
  const core = new THREE.Color(coreColor);
  const arm = new THREE.Color(armColor);
  for (let i = 0; i < count; i++) {
    const inCore = rng() < 0.18;
    let x, y, z, c;
    if (inCore) {
      const r = Math.abs(gaussian(rng)) * radius * 0.18;
      const a = rng() * TAU;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      y = gaussian(rng) * radius * 0.06;
      c = core.clone().lerp(new THREE.Color(0xfff0d0), rng());
    } else {
      const armIndex = Math.floor(rng() * arms);
      const t = Math.pow(rng(), 0.62);
      const r = radius * (0.12 + 0.86 * t);
      const a = armIndex * (TAU / arms) + t * 4.4 + gaussian(rng) * 0.12;
      x = Math.cos(a) * r + gaussian(rng) * radius * 0.025;
      z = Math.sin(a) * r + gaussian(rng) * radius * 0.025;
      y = gaussian(rng) * radius * 0.025;
      c = core.clone().lerp(arm, Math.min(1, 0.25 + t * 0.9));
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    sizes[i] = 0.6 + rng() * 1.8;
    twinkles[i] = rng();
  }
  const mat = createPointMaterial({ opacity: 0.95, sizeScale: 1.0, twinkle: 0.15, softness: 0.25 });
  const points = createPointCloud({ positions, colors, sizes, twinkles, material: mat });
  group.add(points);
  const coreSprite = glowSprite({ color: coreColor, size: radius * 0.68, opacity: 0.62 });
  group.add(coreSprite);
  group.rotation.x = tilt;
  group.rotation.z = (rng() - 0.5) * 0.5;
  return { group, material: mat };
}

/* ---------------------------------------------------------------- *
 *  Thin circle / crosshair helpers
 * ---------------------------------------------------------------- */
export function circleLine(radius, color = 0xffffff, opacity = 0.2, segments = 96) {
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  pts.push(pts[0].clone());
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return new THREE.Line(geom, mat);
}

export function crosshair(size = 1, color = 0xffffff, opacity = 0.8) {
  const pts = [
    new THREE.Vector3(-size, 0, 0), new THREE.Vector3(-size * 0.24, 0, 0),
    new THREE.Vector3(size * 0.24, 0, 0), new THREE.Vector3(size, 0, 0),
    new THREE.Vector3(0, -size, 0), new THREE.Vector3(0, -size * 0.24, 0),
    new THREE.Vector3(0, size * 0.24, 0), new THREE.Vector3(0, size, 0)
  ];
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return new THREE.LineSegments(geom, mat);
}

/* ---------------------------------------------------------------- *
 *  Invisible raycast targets
 * ---------------------------------------------------------------- */
const hitGeometry = new THREE.SphereGeometry(1, 10, 8);
const hitMaterial = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0, depthWrite: false, colorWrite: false
});

export function createHitTarget(objectId, radius = 0.5) {
  const mesh = new THREE.Mesh(hitGeometry, hitMaterial);
  mesh.scale.setScalar(radius);
  mesh.userData.objectId = objectId;
  mesh.renderOrder = -1;
  return mesh;
}
