/**
 * ASTRALIS — Scale 4: Local Group & observable cosmic web.
 * 150 supercluster nodes, 45,000 multi-strand filament particles, carved
 * cosmic voids, and resolved miniatures of the Milky Way, M31 and M33.
 */
import * as THREE from 'three';
import { createPointMaterial, createWebMaterial } from '../shaders.js';
import { CATALOG, TAU, raDecToUnit } from '../ephemeris.js';
import {
  mulberry32, gaussian, createPointCloud, glowSprite, createHitTarget,
  circleLine, createMiniGalaxy
} from './common.js';

const NODE_COUNT = 150;
const FILAMENT_PARTICLES = 45000;
const UNIT_LY = 10e6; // 1 visual unit = 10 million light-years

const violet = new THREE.Color(0x6c5bd4);
const indigo = new THREE.Color(0x3d3a86);
const gold = new THREE.Color(0xffcf86);
const whiteGold = new THREE.Color(0xfff0c8);

export function createCosmicLayer({ textures: _textures }) {
  const group = new THREE.Group();
  group.name = 'ASTRALIS_COSMIC';
  const anchors = {};
  const labels = [];
  const hitTargets = [];
  const sizes = {};
  const spriteMaterials = [];
  const miniMaterials = [];
  const nodeGlows = [];
  const rng = mulberry32(90317);

  /* ---------------- named structures ---------------- */
  const named = CATALOG.filter((o) => o.type === 'supercluster');
  const nodes = [];
  for (const obj of named) {
    const d = raDecToUnit(obj.ra, obj.dec);
    const p = new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(obj.distanceLy / UNIT_LY);
    nodes.push({ obj, pos: p, named: true, size: 4.2 + rng() * 1.4 });
  }

  /* ---------------- cosmic voids ---------------- */
  const bootes = CATALOG.find((o) => o.id === 'bootes-void');
  const bootesDir = raDecToUnit(bootes.ra, bootes.dec);
  const bootesPos = new THREE.Vector3(bootesDir.x, bootesDir.y, bootesDir.z)
    .multiplyScalar(bootes.distanceLy / UNIT_LY);
  const voidDefs = [
    {
      id: 'bootes-void', name: 'BOÖTES VOID',
      pos: bootesPos,
      radius: 13
    },
    {
      id: 'local-void', name: 'LOCAL VOID',
      pos: new THREE.Vector3(-24, 18, 34), radius: 11
    },
    {
      id: 'eridanus-void', name: 'ERIDANUS VOID',
      pos: new THREE.Vector3(46, -22, -48), radius: 10
    }
  ];

  function insideVoid(p, margin = 1.0) {
    for (const v of voidDefs) if (p.distanceTo(v.pos) < v.radius * margin) return true;
    return false;
  }

  /* ---------------- random nodes ---------------- */
  let attempts = 0;
  while (nodes.length < NODE_COUNT && attempts < 6000) {
    attempts++;
    let p;
    if (rng() < 0.62) {
      const seedNode = nodes[Math.floor(rng() * Math.min(nodes.length, named.length))];
      p = seedNode.pos.clone().add(new THREE.Vector3(
        gaussian(rng) * (7 + rng() * 14),
        gaussian(rng) * (5 + rng() * 11),
        gaussian(rng) * (7 + rng() * 14)
      ));
    } else {
      const r = 16 + Math.pow(rng(), 0.55) * 95;
      const z = rng() * 2 - 1;
      const a = rng() * TAU;
      const rho = Math.sqrt(Math.max(0, 1 - z * z));
      p = new THREE.Vector3(Math.cos(a) * rho * r, z * r * 0.55, Math.sin(a) * rho * r);
    }
    if (p.length() < 3) continue;
    if (p.length() > 118) continue;
    if (insideVoid(p, 1.18)) continue;
    nodes.push({ pos: p, named: false, size: 1.2 + Math.pow(rng(), 1.4) * 3.1 });
  }

  /* ---------------- connections: multi-strand filaments ---------------- */
  const connections = [];
  const seen = new Set();
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const nearest = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const d = a.pos.distanceTo(nodes[j].pos);
      if (d < 52) nearest.push({ j, d });
    }
    nearest.sort((x, y) => x.d - y.d);
    for (const n of nearest.slice(0, 3)) {
      const key = i < n.j ? `${i}:${n.j}` : `${n.j}:${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const b = nodes[n.j];
      const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
      if (insideVoid(mid, 1.05)) continue;
      connections.push({ a, b, i, j: n.j });
    }
  }

  const strands = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const conn of connections) {
    const len = conn.a.pos.distanceTo(conn.b.pos);
    for (let s = 0; s < 3; s++) {
      const dir = conn.b.pos.clone().sub(conn.a.pos).normalize();
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      const lift = new THREE.Vector3().crossVectors(dir, side).normalize();
      const off = side.clone().multiplyScalar((s - 1) * len * 0.055 * (0.5 + rng()));
      off.add(lift.clone().multiplyScalar((rng() - 0.5) * len * 0.13));
      const mid = conn.a.pos.clone().add(conn.b.pos).multiplyScalar(0.5)
        .add(off)
        .add(side.clone().multiplyScalar(gaussian(rng) * len * 0.09))
        .add(lift.clone().multiplyScalar(gaussian(rng) * len * 0.18));
      const q1 = conn.a.pos.clone().lerp(mid, 0.34).add(side.clone().multiplyScalar(gaussian(rng) * len * 0.04));
      const q2 = conn.a.pos.clone().lerp(mid, 0.68).add(lift.clone().multiplyScalar(gaussian(rng) * len * 0.06));
      const q3 = mid.clone().lerp(conn.b.pos, 0.34).add(side.clone().multiplyScalar(gaussian(rng) * len * 0.04));
      const q4 = mid.clone().lerp(conn.b.pos, 0.72).add(lift.clone().multiplyScalar(gaussian(rng) * len * 0.05));
      const curve = new THREE.CatmullRomCurve3([conn.a.pos.clone(), q1, q2, mid, q3, q4, conn.b.pos.clone()], false, 'catmullrom', 0.4);
      strands.push({ curve, length: len * 1.1, endA: conn.a, endB: conn.b });
    }
  }

  /* ---------------- luminous web strands ---------------- */
  const linePositions = [];
  const lineColors = [];
  const lineFlow = [];
  const linePhase = [];
  const cA = new THREE.Color();
  let strandIndex = 0;
  for (const strand of strands) {
    const phase = (strandIndex * 0.6180339) % 1;
    strandIndex++;
    const pts = strand.curve.getPoints(22);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      linePositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      for (let k = 0; k < 2; k++) {
        const t = (i + k) / (pts.length - 1);
        const endWeight = Math.pow(Math.abs(t - 0.5) * 2, 2.4);
        cA.copy(indigo).lerp(violet, 0.45 + 0.3 * Math.sin(t * Math.PI));
        cA.lerp(gold, endWeight);
        lineColors.push(cA.r, cA.g, cA.b);
        lineFlow.push(t);
        linePhase.push(phase);
      }
    }
  }
  const lineGeom = new THREE.BufferGeometry();
  lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  lineGeom.setAttribute('aColor', new THREE.Float32BufferAttribute(lineColors, 3));
  lineGeom.setAttribute('aFlow', new THREE.Float32BufferAttribute(lineFlow, 1));
  lineGeom.setAttribute('aPhase', new THREE.Float32BufferAttribute(linePhase, 1));
  const lineMat = createWebMaterial({ opacity: 0.55 });
  const webLines = new THREE.LineSegments(lineGeom, lineMat);
  webLines.name = 'COSMIC_WEB_STRANDS';
  webLines.renderOrder = 1;
  group.add(webLines);

  /* ---------------- 45,000 filament particles ---------------- */
  const particlePos = new Float32Array(FILAMENT_PARTICLES * 3);
  const particleCol = new Float32Array(FILAMENT_PARTICLES * 3);
  const particleSize = new Float32Array(FILAMENT_PARTICLES);
  const particleTwinkle = new Float32Array(FILAMENT_PARTICLES);
  const totalLength = strands.reduce((s, x) => s + x.length, 0);
  const prefix = [];
  let acc = 0;
  for (const s of strands) { acc += s.length; prefix.push(acc); }
  function pickStrand(r) {
    const target = r * totalLength;
    let lo = 0, hi = prefix.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (prefix[mid] < target) lo = mid + 1; else hi = mid;
    }
    return strands[lo];
  }
  for (let i = 0; i < FILAMENT_PARTICLES; i++) {
    const strand = pickStrand(rng());
    const t = rng();
    const p = strand.curve.getPoint(t);
    p.x += gaussian(rng) * 0.36;
    p.y += gaussian(rng) * 0.36;
    p.z += gaussian(rng) * 0.36;
    particlePos[i * 3] = p.x;
    particlePos[i * 3 + 1] = p.y;
    particlePos[i * 3 + 2] = p.z;
    const endWeight = Math.pow(Math.abs(t - 0.5) * 2, 2.2);
    const c = violet.clone().lerp(gold, endWeight);
    const tw = 0.45 + rng() * 0.55;
    particleCol[i * 3] = c.r * tw;
    particleCol[i * 3 + 1] = c.g * tw;
    particleCol[i * 3 + 2] = c.b * tw;
    particleSize[i] = 0.4 + Math.pow(rng(), 2.0) * 1.5;
    particleTwinkle[i] = rng();
  }
  const particleMat = createPointMaterial({
    opacity: 0.82, sizeScale: 2.3, twinkle: 0.35, softness: 0.5
  });
  const filamentParticles = createPointCloud({
    positions: particlePos, colors: particleCol, sizes: particleSize,
    twinkles: particleTwinkle, material: particleMat
  });
  filamentParticles.name = 'COSMIC_FILAMENTS';
  group.add(filamentParticles);

  /* ---------------- supercluster nodes ---------------- */
  const nodePos = new Float32Array(nodes.length * 3);
  const nodeCol = new Float32Array(nodes.length * 3);
  const nodeSize = new Float32Array(nodes.length);
  const nodeTwinkle = new Float32Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    nodePos[i * 3] = n.pos.x;
    nodePos[i * 3 + 1] = n.pos.y;
    nodePos[i * 3 + 2] = n.pos.z;
    const heat = n.named ? 0.85 : Math.max(0.16, 1 - n.pos.length() / 140);
    const c = violet.clone().lerp(gold, heat);
    const val = n.named ? 1.0 : 0.75;
    nodeCol[i * 3] = c.r * val;
    nodeCol[i * 3 + 1] = c.g * val;
    nodeCol[i * 3 + 2] = c.b * val;
    nodeSize[i] = n.size;
    nodeTwinkle[i] = rng();

    const anchor = new THREE.Object3D();
    anchor.position.copy(n.pos);
    group.add(anchor);

    if (n.named) {
      const obj = n.obj;
      anchors[obj.id] = anchor;
      labels.push({ id: obj.id, anchor, layer: 3, priority: 1, kind: 'supercluster' });
      sizes[obj.id] = n.size;
      const glow = glowSprite({ color: 0xffcf8c, size: n.size * 2.4, opacity: 0.55 });
      anchor.add(glow);
      nodeGlows.push({ sprite: glow, base: 0.55, phase: rng() * TAU, speed: 0.18 + rng() * 0.22 });
      const hit = createHitTarget(obj.id, Math.max(2.2, n.size * 0.9));
      anchor.add(hit);
      hitTargets.push(hit);
    } else {
      n.pos = n.pos; // keep reference
    }
  }
  const nodeMat = createPointMaterial({
    opacity: 0.98, sizeScale: 3.6, twinkle: 0.28, softness: 0.35
  });
  const nodePoints = createPointCloud({
    positions: nodePos, colors: nodeCol, sizes: nodeSize, twinkles: nodeTwinkle,
    material: nodeMat
  });
  nodePoints.name = 'SUPERCLUSTER_NODES';
  group.add(nodePoints);

  /* ---------------- voids ---------------- */
  for (const v of voidDefs) {
    const vg = new THREE.Group();
    vg.position.copy(v.pos);
    const r1 = circleLine(v.radius, 0x3b4361, 0.10, 96);
    r1.rotation.x = Math.PI / 2;
    const r2 = circleLine(v.radius, 0x343b58, 0.07, 96);
    r2.rotation.y = Math.PI / 2;
    const r3 = circleLine(v.radius * 0.98, 0x2c334d, 0.06, 96);
    r3.rotation.z = Math.PI / 2.4;
    vg.add(r1, r2, r3);
    group.add(vg);
    const va = new THREE.Object3D();
    va.position.copy(v.pos);
    group.add(va);
    if (v.id === 'bootes-void') {
      anchors['bootes-void'] = va;
      labels.push({ id: 'bootes-void', anchor: va, layer: 3, priority: 1, kind: 'void' });
      const hit = createHitTarget('bootes-void', v.radius);
      va.add(hit);
      hitTargets.push(hit);
    }
    sizes[v.id] = v.radius;
  }

  /* ---------------- Local Group miniatures ---------------- */
  const localGroup = new THREE.Group();
  localGroup.name = 'LOCAL_GROUP';
  group.add(localGroup);

  const mw = createMiniGalaxy({
    radius: 2.6, count: 14000, arms: 2, seed: 41,
    coreColor: 0xffd9a5, armColor: 0xb7d2ff, tilt: 0.35
  });
  mw.group.position.set(0, 0, 0);
  localGroup.add(mw.group);
  miniMaterials.push(mw.material);

  const m31 = createMiniGalaxy({
    radius: 4.4, count: 22000, arms: 2, seed: 77,
    coreColor: 0xffe1b0, armColor: 0xa8c7ff, tilt: 0.9
  });
  m31.group.position.set(-8.5, 2.4, -6.0);
  m31.group.rotation.y = 0.6;
  localGroup.add(m31.group);
  miniMaterials.push(m31.material);

  const m33 = createMiniGalaxy({
    radius: 2.1, count: 8000, arms: 2, seed: 90,
    coreColor: 0xffe6c1, armColor: 0xbcd8ff, tilt: 0.2
  });
  m33.group.position.set(6.4, -1.8, 7.2);
  m33.group.rotation.y = 1.0;
  localGroup.add(m33.group);
  miniMaterials.push(m33.material);

  const lgAnchor = new THREE.Object3D();
  lgAnchor.position.set(0, 4.2, 0);
  localGroup.add(lgAnchor);
  anchors['local-group'] = lgAnchor;
  labels.push({ id: 'local-group', anchor: lgAnchor, layer: 3, priority: 1, kind: 'structure' });

  const mwAnchor = new THREE.Object3D();
  mwAnchor.position.copy(mw.group.position);
  localGroup.add(mwAnchor);
  anchors['milky-way'] = mwAnchor;
  labels.push({ id: 'milky-way', anchor: mwAnchor, layer: 3, priority: 2, kind: 'galaxy' });
  const mwHit = createHitTarget('milky-way', 3.2);
  mwAnchor.add(mwHit);
  hitTargets.push(mwHit);
  sizes['milky-way'] = 2.6;

  const m31Anchor = new THREE.Object3D();
  m31Anchor.position.copy(m31.group.position);
  localGroup.add(m31Anchor);
  anchors['m31'] = m31Anchor;
  labels.push({ id: 'm31', anchor: m31Anchor, layer: 3, priority: 1, kind: 'galaxy' });
  const m31Hit = createHitTarget('m31', 5.0);
  m31Anchor.add(m31Hit);
  hitTargets.push(m31Hit);
  sizes.m31 = 4.4;

  const m33Anchor = new THREE.Object3D();
  m33Anchor.position.copy(m33.group.position);
  localGroup.add(m33Anchor);
  anchors['m33'] = m33Anchor;
  labels.push({ id: 'm33', anchor: m33Anchor, layer: 3, priority: 2, kind: 'galaxy' });
  const m33Hit = createHitTarget('m33', 2.7);
  m33Anchor.add(m33Hit);
  hitTargets.push(m33Hit);
  sizes.m33 = 2.1;

  /* ---------------- observable horizon label ---------------- */
  const horizonAnchor = new THREE.Object3D();
  horizonAnchor.position.set(0, 115, 0);
  group.add(horizonAnchor);
  anchors['observable-universe'] = horizonAnchor;
  labels.push({
    id: 'observable-universe', anchor: horizonAnchor, layer: 3, priority: 2,
    kind: 'structure', name: 'PARTICLE HORIZON · 46.5 GLY'
  });

  /* ---------------- update ---------------- */
  function update({ elapsed = 0 }) {
    lineMat.uniforms.uTime.value = elapsed;
    nodeMat.uniforms.uTime.value = elapsed;
    particleMat.uniforms.uTime.value = elapsed;
    for (const m of miniMaterials) m.uniforms.uTime.value = elapsed;
    for (const glow of nodeGlows) {
      glow.sprite.material.opacity =
        glow.base * (0.72 + 0.28 * Math.sin(elapsed * glow.speed + glow.phase));
    }
    group.rotation.y = elapsed * 0.00032;
    localGroup.rotation.y = elapsed * 0.0006;
  }

  return {
    group, anchors, labels, hitTargets, sizes,
    update,
    setResolution() {},
    getRadius(id) { return sizes[id] || 2; },
    get nodeCount() { return nodes.length; },
    get strandCount() { return strands.length; }
  };
}
