/**
 * ASTRALIS — shared layer helpers.
 */
import * as THREE from 'three';
import { makePointsMaterial } from '../shaders.js';

export const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function renderDirectionFromEcliptic(x, y, z) {
  // J2000 ecliptic (z north) → render space (y up).
  return new THREE.Vector3(x, z, -y);
}

export function eclipticToRender(x, y, z, scale = 1, target = new THREE.Vector3()) {
  return target.set(x * scale, z * scale, -y * scale);
}

export function equatorialToRender(x, y, z, scale = 1, target = new THREE.Vector3()) {
  return target.set(x * scale, z * scale, -y * scale);
}

export function raDecToRender(ra, dec, distance, target = new THREE.Vector3()) {
  const a = THREE.MathUtils.degToRad(ra || 0);
  const d = THREE.MathUtils.degToRad(dec || 0);
  const x = Math.cos(d) * Math.cos(a) * distance;
  const y = Math.cos(d) * Math.sin(a) * distance;
  const z = Math.sin(d) * distance;
  return target.set(x, z, -y);
}

export function gaussian() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function label(id, text, priority, position, docId = id, meta = {}) {
  return {
    id, text, priority, docId,
    position: position.clone ? position.clone() : position,
    ...meta
  };
}

export function tagDoc(object, docId) {
  object.userData.docId = docId;
  object.traverse((child) => {
    if (child.isMesh || child.isSprite || child.isLine) child.userData.docId = docId;
  });
  return object;
}

/**
 * Build an additive point cloud from a generator callback. Each point gets
 * position, colour and size; the shader clamps size and fades close points.
 */
export function buildPoints(count, generator, { sizeScale = 1, opacity = 0.9, material } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const extra = {};
  const scratch = new THREE.Vector3();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const p = generator(i, scratch, color);
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    sizes[i] = p.size || 1;
    if (p.extras) {
      for (const [key, value] of Object.entries(p.extras)) {
        if (!extra[key]) extra[key] = new Float32Array(count);
        extra[key][i] = value;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  for (const [key, arr] of Object.entries(extra)) {
    geo.setAttribute(key, new THREE.BufferAttribute(arr, 1));
  }
  geo.computeBoundingSphere();
  const mat = material || makePointsMaterial({ sizeScale, opacity });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

export function spherePoint(radius, rng = Math.random) {
  const u = rng() * 2 - 1;
  const theta = rng() * Math.PI * 2;
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  return new THREE.Vector3(s * Math.cos(theta) * radius, u * radius, s * Math.sin(theta) * radius);
}

export function starColor(spectral = '') {
  const s = String(spectral).toUpperCase();
  if (s.startsWith('O') || s.startsWith('B')) return 0x9fc4ff;
  if (s.startsWith('A')) return 0xdbe8ff;
  if (s.startsWith('F')) return 0xfff3d6;
  if (s.startsWith('G')) return 0xffe6a8;
  if (s.startsWith('K')) return 0xffbe7a;
  if (s.startsWith('M')) return 0xff8a66;
  return 0xffd9a0;
}

/** Add a soft sprite halo without depending on bloom. */
export function halo(color, size, opacity = 0.6) {
  return null; // imported lazily by layers that need it
}

export function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}
