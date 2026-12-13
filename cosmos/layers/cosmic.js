/**
 * SCALE 05 — Local Group and the cosmic web.
 *
 * Andromeda and Triangulum are rendered as real point spirals. The web is a
 * generated dark-matter filament graph anchored to Laniakea, Virgo, Coma,
 * Shapley and Boötes, with pulsating links and screen-space label collision
 * handled upstream.
 */
import * as THREE from 'three';
import { DEEP_SPACE, COSMIC_STRUCTURES, raDecToUnit } from '../ephemeris.js';
import { createGalaxyMaterial, makeGlow, makePointsMaterial } from '../shaders.js';
import { buildPoints, tagDoc, label, gaussian } from './common.js';

const OBSERVABLE_RADIUS = 58;

function cosmicRadius(distanceLy) {
  if (!distanceLy || distanceLy <= 0) return 0;
  return 8 + 14 * Math.log10(1 + distanceLy / 2000000);
}

function positionFor(o) {
  if (!o.distanceLy) return new THREE.Vector3(0, 0, 0);
  const d = raDecToUnit(o.ra || 0, o.dec || 0);
  const r = cosmicRadius(o.distanceLy);
  return new THREE.Vector3(d.x, d.z, -d.y).multiplyScalar(r);
}

function spiralCloud({ count, radius, colors, opacity = 0.8, sizeScale = 1.1 }) {
  const style = colors.map((c) => new THREE.Color(c));
  const points = buildPoints(count, (i, pos, color) => {
    const arm = Math.floor(Math.random() * 3);
    const r = 0.7 + Math.pow(Math.random(), 0.62) * (radius - 0.7);
    const theta = arm * (Math.PI * 2 / 3) + 2.1 * Math.log(r / 1.2) + gaussian() * 0.18;
    const y = gaussian() * 0.12 * radius;
    pos.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    color.copy(style[0]).lerp(style[1], Math.min(1, r / radius + Math.random() * 0.25));
    return {
      x: pos.x, y: pos.y, z: pos.z,
      size: 0.45 + Math.random() * 1.2,
      extras: { aRadius: r, aTheta: theta, aY: y }
    };
  }, { material: createGalaxyMaterial({ sizeScale, opacity }) });
  points.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  points.frustumCulled = false;
  return points;
}

export function createCosmicLayer({ quality, textures }) {
  const group = new THREE.Group();
  group.name = 'scale-cosmic';
  group.add(new THREE.AmbientLight(0xa0b0cc, 0.5));

  const labels = [];
  const focusTargets = new Map();
  const galaxyMats = [];
  const nodeMap = new Map();

  /* ---------------- the observer's own galaxy ---------------- */
  const milkyWay = spiralCloud({ count: quality.particleCount(2600), radius: 6.5, colors: [0xffd9a0, 0x9ec8ff], opacity: 0.5, sizeScale: 0.8 });
  milkyWay.rotation.x = 0.4;
  tagDoc(milkyWay, 'milky-way');
  group.add(milkyWay);
  const mwGlow = makeGlow(0xffd39a, 11, 0.28);
  mwGlow.userData.docId = 'milky-way';
  group.add(mwGlow);
  galaxyMats.push(milkyWay.material);
  labels.push(label('milky-way', 'MILKY WAY', 80, new THREE.Vector3(0, 2.8, 0), 'milky-way'));
  focusTargets.set('milky-way', { object: milkyWay, radius: 8 });

  /* ---------------- Local Group spirals ---------------- */
  for (const galaxy of DEEP_SPACE.filter((o) => o.type === 'galaxy' && o.id !== 'milky-way')) {
    const pos = positionFor(galaxy);
    const m31 = galaxy.id === 'm31';
    const cloud = spiralCloud({
      count: quality.particleCount(m31 ? 4200 : 1800),
      radius: m31 ? 9.5 : 5.2,
      colors: m31 ? [0xffe2b0, 0x8fb4ff] : [0xcfe0ff, 0x8fb4ff],
      opacity: 0.72,
      sizeScale: 0.95
    });
    cloud.position.copy(pos);
    cloud.rotation.set(0.7, 1.1, 0.3);
    if (!m31) cloud.rotation.set(-0.4, 0.6, 0.2);
    tagDoc(cloud, galaxy.id);
    group.add(cloud);
    galaxyMats.push(cloud.material);
    const glow = makeGlow(m31 ? 0xffd9a0 : 0xbfd6ff, m31 ? 15 : 8, 0.24);
    glow.position.copy(pos);
    glow.userData.docId = galaxy.id;
    group.add(glow);
    labels.push(label(galaxy.id, galaxy.name.toUpperCase(), 82, pos.clone().add(new THREE.Vector3(0, m31 ? 6.5 : 4.2, 0)), galaxy.id));
    focusTargets.set(galaxy.id, { object: cloud, radius: m31 ? 10 : 6 });
  }

  /* ---------------- cosmic web nodes ---------------- */
  const majors = COSMIC_STRUCTURES.filter((o) => o.id !== 'observable-universe');
  for (const structure of majors) {
    const p = positionFor(structure);
    nodeMap.set(structure.id, { structure, position: p });
    const glowColor = structure.id === 'bootes-void' ? 0x7f6bff : 0xa8c0ff;
    const size = structure.id === 'bootes-void' ? 5.5 : 3.2;
    const glow = makeGlow(glowColor, size, structure.id === 'bootes-void' ? 0.1 : 0.32);
    glow.position.copy(p);
    tagDoc(glow, structure.id);
    group.add(glow);
    // A few cluster members around each node.
    if (structure.id !== 'bootes-void' && structure.id !== 'observable-universe') {
      const members = buildPoints(quality.particleCount(220), (i, pos, color) => {
        const u = Math.random() * 2 - 1;
        const th = Math.random() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const r = Math.random() * 1.3;
        pos.set(s * Math.cos(th) * r, u * r, s * Math.sin(th) * r).add(p);
        color.setHSL(0.58, 0.15, 0.65);
        return { x: pos.x, y: pos.y, z: pos.z, size: 0.35 + Math.random() * 0.6 };
      }, { sizeScale: 0.55, opacity: 0.55 });
      members.position.copy(p);
      members.position.set(0, 0, 0);
      members.geometry.translate(0, 0, 0);
      group.add(members);
    }
    if (['laniakea', 'virgo-supercluster', 'coma-supercluster', 'shapley', 'bootes-void', 'perseus-pisces', 'local-group'].includes(structure.id)) {
      labels.push(label(structure.id, structure.name.toUpperCase(), structure.id === 'bootes-void' ? 88 : 78, p.clone().add(new THREE.Vector3(0, 3.4, 0)), structure.id));
    }
    focusTargets.set(structure.id, { object: glow, radius: structure.id === 'bootes-void' ? 8 : size });
  }

  /* ---------------- dark-matter filaments ---------------- */
  const nodes = [...nodeMap.values()].filter((n) => n.structure.id !== 'bootes-void');
  const filaments = [];
  const seen = new Set();
  for (const node of nodes) {
    const nearest = nodes
      .filter((n) => n !== node)
      .map((n) => ({ n, d: node.position.distanceTo(n.position) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    for (const { n } of nearest) {
      const key = [node.structure.id, n.structure.id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const mid = node.position.clone().add(n.position).multiplyScalar(0.5);
      mid.add(new THREE.Vector3(gaussian() * 2.4, gaussian() * 1.8, gaussian() * 2.4));
      const curve = new THREE.QuadraticBezierCurve3(node.position.clone(), mid, n.position.clone());
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(64));
      const mat = new THREE.LineBasicMaterial({
        color: 0x6f8fd8, transparent: true, opacity: 0.13,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      group.add(line);
      filaments.push({ line, mat, phase: Math.random() * Math.PI * 2 });
    }
  }

  // Intergalactic medium: a sparse field, plus the dark Boötes bubble.
  const fieldCount = quality.particleCount(3400);
  const field = buildPoints(fieldCount, (i, pos, color) => {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 6 + Math.random() * 50;
    pos.set(s * Math.cos(th) * r, u * r * 0.7, s * Math.sin(th) * r);
    color.setHSL(0.6 + Math.random() * 0.05, 0.12, 0.45);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.3 + Math.random() * 0.6 };
  }, { sizeScale: 0.55, opacity: 0.45 });
  group.add(field);

  const voidNode = nodeMap.get('bootes-void');
  if (voidNode) {
    const voidShell = buildPoints(quality.particleCount(500), (i, pos, color) => {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const r = 6.2 + Math.random() * 0.6;
      pos.set(s * Math.cos(th) * r, u * r, s * Math.sin(th) * r).add(voidNode.position);
      color.setHSL(0.72, 0.45, 0.35);
      return { x: pos.x, y: pos.y, z: pos.z, size: 0.35 + Math.random() * 0.8 };
    }, { sizeScale: 0.8, opacity: 0.22 });
    group.add(voidShell);
  }

  /* ---------------- observable horizon ---------------- */
  const horizonCount = quality.particleCount(4200);
  const horizon = buildPoints(horizonCount, (i, pos, color) => {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = OBSERVABLE_RADIUS + Math.random() * 0.7;
    pos.set(s * Math.cos(th) * r, u * r, s * Math.sin(th) * r);
    color.setHSL(0.64 + Math.random() * 0.04, 0.4, 0.5);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.3 + Math.random() * 0.8 };
  }, { sizeScale: 0.7, opacity: 0.3 });
  group.add(horizon);
  labels.push(label('observable-universe', 'OBSERVABLE UNIVERSE', 100, new THREE.Vector3(0, OBSERVABLE_RADIUS + 2, 0), 'observable-universe'));
  focusTargets.set('observable-universe', { object: horizon, radius: OBSERVABLE_RADIUS });

  const labelMap = new Map(labels.map((l) => [l.id, l]));

  function update(state) {
    const { elapsed, camera } = state;
    for (const mat of galaxyMats) {
      if (mat.uniforms?.uTime) mat.uniforms.uTime.value = elapsed * 0.12;
    }
    milkyWay.rotation.y = elapsed * 0.006;
    filaments.forEach(({ mat, phase }) => {
      mat.opacity = 0.08 + Math.sin(elapsed * 0.45 + phase) * 0.035;
    });
    // The void label stays with its geometric center.
    if (voidNode) {
      const l = labelMap.get('bootes-void');
      if (l) l.position.copy(voidNode.position).add(new THREE.Vector3(0, 7.2, 0));
    }
    if (camera) {
      const far = camera.position.length() > 240;
      labelMap.get('observable-universe').hidden = false;
    }
  }

  function focus(id) {
    const target = focusTargets.get(id);
    if (target) {
      const p = new THREE.Vector3();
      target.object.getWorldPosition(p);
      return { position: p, radius: target.radius, scale: 'cosmic' };
    }
    return null;
  }

  return { group, update, focus, labels, scale: 'cosmic' };
}
