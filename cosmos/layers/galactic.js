/**
 * SCALE 04 — the Milky Way.
 *
 * 100k-ish additive points in four logarithmic arms, with differential
 * rotation computed on the GPU. Sagittarius A* carries a relativistic
 * accretion disk and polar jets. SOL sits on the Orion Spur where it belongs.
 */
import * as THREE from 'three';
import { createGalaxyMaterial, createAccretionMaterial, makeGlow, makePointsMaterial } from '../shaders.js';
import { buildPoints, tagDoc, label } from './common.js';

const GALAXY_RADIUS = 62;
const SUN_RADIUS_GALACTIC = 29;

function accretionRing(inner, outer, segments = 160, radial = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= radial; j++) {
    const t = j / radial;
    const r = inner + (outer - inner) * t;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uvs.push(t, i / segments);
    }
  }
  for (let j = 0; j < radial; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i;
      const b = a + segments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createGalacticLayer({ quality, textures }) {
  const group = new THREE.Group();
  group.name = 'scale-galactic';
  group.add(new THREE.AmbientLight(0x7a8aa8, 0.5));

  const count = quality.particleCount(90000);
  const core = new THREE.Color(0xffd7a0);
  const armColor = new THREE.Color(0x8fb8ff);
  const pink = new THREE.Color(0xff7ba8);
  const white = new THREE.Color(0xf5f2ea);

  const galaxy = buildPoints(count, (i, pos, color) => {
    const roll = Math.random();
    let r;
    let theta;
    let y;
    let size;
    if (roll < 0.16) {
      // central bar / bulge
      r = Math.pow(Math.random(), 0.7) * 12;
      theta = Math.random() * Math.PI * 2;
      y = (Math.random() - 0.5) * (2.6 + 2.2 / (1 + r * 0.25));
      color.copy(core).lerp(white, Math.random() * 0.25);
      size = 0.55 + Math.random() * 1.5;
    } else if (roll < 0.32) {
      // H II nurseries along the arms
      const arm = Math.floor(Math.random() * 4);
      r = 10 + Math.pow(Math.random(), 0.55) * (GALAXY_RADIUS - 10);
      theta = arm * (Math.PI / 2) + 1.62 * Math.log(r / 5) + (Math.random() - 0.5) * 0.5;
      y = (Math.random() - 0.5) * (0.7 + 1.4 / (1 + r * 0.12));
      color.copy(pink).lerp(new THREE.Color(0xffc1a0), Math.random() * 0.4);
      size = 1.0 + Math.random() * 1.6;
    } else {
      // spiral arms
      const arm = Math.floor(Math.random() * 4);
      r = 7 + Math.pow(Math.random(), 0.6) * (GALAXY_RADIUS - 7);
      const spread = 0.34 + 2.4 / (1 + r * 0.28);
      theta = arm * (Math.PI / 2) + 1.62 * Math.log(r / 5) + (Math.random() - 0.5) * spread;
      y = (Math.random() - 0.5) * (0.7 + 2.0 / (1 + r * 0.13));
      color.copy(armColor).lerp(core, Math.max(0, 1 - r / 42) * 0.55);
      size = 0.4 + Math.random() * 1.2;
    }
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    pos.set(x, y, z);
    return {
      x, y, z, size,
      extras: { aRadius: r, aTheta: theta, aY: y }
    };
  }, {
    material: createGalaxyMaterial({ sizeScale: 0.95, opacity: 0.52 })
  });
  galaxy.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2) * Math.min(quality.tier.pixelRatio, 2);
  group.add(galaxy);

  // Outer halo and a few globular clusters.
  const haloCount = quality.particleCount(2600);
  const halo = buildPoints(haloCount, (i, pos, color) => {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 18 + Math.random() * 38;
    pos.set(s * Math.cos(th) * r, u * r * 0.5, s * Math.sin(th) * r);
    color.setHSL(0.6 + Math.random() * 0.06, 0.18, 0.55);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.4 + Math.random() * 0.9 };
  }, { sizeScale: 0.8, opacity: 0.3 });
  group.add(halo);

  /* ---------------- Sagittarius A* ---------------- */
  const sgr = new THREE.Group();
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  tagDoc(horizon, 'sgr-a');
  sgr.add(horizon);

  const disk = new THREE.Mesh(accretionRing(1.9, 6.8, 192, 10), createAccretionMaterial());
  tagDoc(disk, 'sgr-a');
  sgr.add(disk);

  const jetMat = new THREE.MeshBasicMaterial({
    color: 0x9fc8ff, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const jetGeo = new THREE.CylinderGeometry(0.08, 1.1, 22, 16, 1, true);
  const jetTop = new THREE.Mesh(jetGeo, jetMat);
  jetTop.position.y = 12;
  sgr.add(jetTop);
  const jetBottom = new THREE.Mesh(jetGeo, jetMat);
  jetBottom.position.y = -12;
  jetBottom.rotation.z = Math.PI;
  sgr.add(jetBottom);
  const sgrGlow = makeGlow(0xffb36a, 9, 0.18);
  sgr.add(sgrGlow);
  sgr.rotation.z = 0.2;
  group.add(sgr);

  /* ---------------- SOL locator ---------------- */
  const sunAngle = 2.35;
  const sol = new THREE.Group();
  sol.position.set(Math.cos(sunAngle) * SUN_RADIUS_GALACTIC, 0, Math.sin(sunAngle) * SUN_RADIUS_GALACTIC);
  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(0.85, 0.08, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xffc576, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  marker.rotation.x = Math.PI / 2;
  tagDoc(marker, 'milky-way');
  sol.add(marker);
  const solGlow = makeGlow(0xffd28c, 4.2, 0.45);
  tagDoc(solGlow, 'milky-way');
  sol.add(solGlow);
  group.add(sol);

  const labels = [
    label('milky-way', 'SOL · ORION SPUR', 96, sol.position.clone().add(new THREE.Vector3(0, 3, 0)), 'milky-way'),
    label('sgr-a', 'SAGITTARIUS A*', 90, new THREE.Vector3(0, 4.2, 0), 'sgr-a')
  ];
  const labelMap = new Map(labels.map((l) => [l.id, l]));

  const focusTargets = new Map([
    ['milky-way', { object: sol, radius: 8 }],
    ['sgr-a', { object: sgr, radius: 10 }]
  ]);

  function update(state) {
    const { elapsed, jd } = state;
    galaxy.material.uniforms.uTime.value = state.elapsed * 0.15;
    disk.material.uniforms.uTime.value = elapsed * 0.35;
    sgr.rotation.y = elapsed * 0.04;
    jetMat.opacity = 0.16 + Math.sin(elapsed * 0.7) * 0.05;
    halo.rotation.y = -elapsed * 0.002;
    labelMap.get('sgr-a').position.set(0, 4.2, 0);
    labelMap.get('milky-way').position.copy(sol.position).add(new THREE.Vector3(0, 3, 0));
  }

  function focus(id) {
    const target = focusTargets.get(id);
    if (target) {
      const p = new THREE.Vector3();
      target.object.getWorldPosition(p);
      return { position: p, radius: target.radius, scale: 'galactic' };
    }
    return null;
  }

  return { group, update, focus, labels, scale: 'galactic' };
}
