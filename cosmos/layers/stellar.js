/**
 * SCALE 03 — interstellar neighborhood.
 *
 * Distances are compressed logarithmically so 4 light-years and 8,500
 * light-years coexist in one scene. Nebulae are layered procedural GLSL
 * shells, not billboards; the Oort Cloud is a true particle volume.
 */
import * as THREE from 'three';
import {
  STARS, NEBULAE, EXOPLANETS, raDecToUnit
} from '../ephemeris.js';
import {
  createNebulaMaterial, makeGlow, makePointsMaterial
} from '../shaders.js';
import { buildPoints, tagDoc, label, starColor } from './common.js';
import { createOrbitRing } from '../satellites.js';

export function lyToScene(ly) {
  return 12 * Math.log10(1 + Math.max(0, ly) * 3);
}

function catalogPosition(o) {
  const d = raDecToUnit(o.ra, o.dec);
  const r = lyToScene(o.distanceLy || 1);
  return new THREE.Vector3(d.x, d.z, -d.y).multiplyScalar(r);
}

export function createStellarLayer({ quality, textures }) {
  const group = new THREE.Group();
  group.name = 'scale-stellar';
  group.add(new THREE.AmbientLight(0x8899bb, 0.6));

  const labels = [];
  const works = [];
  const updateMats = [];
  const focusTargets = new Map();

  /* ---------------- the Sun ---------------- */
  const sunGlow = makeGlow(0xffd08a, 3.2, 0.9);
  group.add(sunGlow);
  sunGlow.userData.docId = 'sun';
  labels.push(label('sun', 'SUN', 100, new THREE.Vector3(3.2, 1.4, 0), 'sun'));
  focusTargets.set('sun', { object: sunGlow, radius: 3 });

  /* ---------------- Oort Cloud ---------------- */
  const oortCount = quality.particleCount(4200);
  const oort = buildPoints(oortCount, (i, pos, color) => {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 2.5 + Math.pow(Math.random(), 0.55) * 7.5;
    pos.set(s * Math.cos(th) * r, u * r * 0.8, s * Math.sin(th) * r);
    color.setHSL(0.55 + Math.random() * 0.08, 0.25, 0.62);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.35 + Math.random() * 0.7 };
  }, { sizeScale: 0.7, opacity: 0.42 });
  tagDoc(oort, 'oort-cloud');
  group.add(oort);
  labels.push(label('oort-cloud', 'OORT CLOUD', 55, new THREE.Vector3(0, 9.6, 0), 'oort-cloud'));
  focusTargets.set('oort-cloud', { object: oort, radius: 9 });

  /* ---------------- nearby stars ---------------- */
  for (const star of STARS) {
    const pos = catalogPosition(star);
    const color = starColor(star.spectralClass);
    const lum = Math.log10(Math.max(1, star.luminositySun || 1));
    const size = THREE.MathUtils.clamp(1.3 + lum * 0.45, 1.2, 3.4);
    const holder = new THREE.Group();
    holder.position.copy(pos);
    const sprite = makeGlow(color, size, 0.92);
    tagDoc(sprite, star.id);
    holder.add(sprite);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(size * 0.1, 12, 8),
      new THREE.MeshBasicMaterial({ color })
    );
    tagDoc(core, star.id);
    holder.add(core);
    group.add(holder);
    labels.push(label(star.id, star.name.toUpperCase(), 76, pos.clone().add(new THREE.Vector3(0, size * 0.6 + 0.5, 0)), star.id));
    focusTargets.set(star.id, { object: holder, radius: Math.max(1.2, size) });
    works.push({ object: holder, base: pos, star });
  }

  /* ---------------- nebulae ---------------- */
  const NEBULA_STYLE = {
    'orion-nebula': { radius: 7.2, colors: [0xff4f86, 0x5b8fff], shell: 0.18, spin: 0.012 },
    'carina-nebula': { radius: 10.5, colors: [0xff7a3d, 0x6f7dff], shell: 0.16, spin: -0.008 }
  };
  for (const nebula of NEBULAE) {
    const style = NEBULA_STYLE[nebula.id] || { radius: 7, colors: [0xff6f9d, 0x5f8fff], shell: 0.16 };
    const holder = new THREE.Group();
    holder.position.copy(catalogPosition(nebula));
    const layers = quality.tier.id === 'LOW' ? 2 : 4;
    for (let i = 0; i < layers; i++) {
      const mat = createNebulaMaterial({
        colorA: style.colors[0],
        colorB: style.colors[1],
        seed: 2.1 + i * 3.7,
        opacity: style.shell * (1 - i * 0.12),
        octaves: quality.tier.id === 'LOW' ? 2 : 4
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(style.radius * (0.55 + i * 0.19), quality.tier.id === 'LOW' ? 20 : 36, quality.tier.id === 'LOW' ? 14 : 24),
        mat
      );
      mesh.rotation.y = i * 0.7;
      tagDoc(mesh, nebula.id);
      holder.add(mesh);
      updateMats.push({ mat, speed: 0.12 + i * 0.03 });
    }
    const core = makeGlow(style.colors[1], style.radius * 1.1, 0.28);
    core.position.set(0, 0, 0);
    holder.add(core);
    holder.userData.docId = nebula.id;
    group.add(holder);
    labels.push(label(nebula.id, nebula.name.toUpperCase(), 66, holder.position.clone().add(new THREE.Vector3(0, style.radius * 0.75 + 1.2, 0)), nebula.id));
    focusTargets.set(nebula.id, { object: holder, radius: style.radius });
    works.push({ object: holder, base: holder.position.clone(), nebula, style });
  }

  /* ---------------- exoplanet systems ---------------- */
  const exoDots = [];
  for (const exo of EXOPLANETS) {
    const host = STARS.find((s) => s.id === exo.host);
    const base = host ? catalogPosition(host).clone() : new THREE.Vector3(6, 2, 0);
    base.add(new THREE.Vector3(2.2, 1.4, 0));
    const holder = new THREE.Group();
    holder.position.copy(base);
    const ringRadius = 1.4;
    const orbit = createOrbitRing(ringRadius, { color: 0x8fbcff, opacity: 0.45, segments: 96 });
    orbit.rotation.x = 0.42;
    holder.add(orbit);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xcfe3ff, emissive: 0x254a77, emissiveIntensity: 0.7, roughness: 0.6 })
    );
    tagDoc(planet, exo.id);
    holder.add(planet);
    const halo = makeGlow(0x9fc8ff, 0.9, 0.5);
    planet.add(halo);
    holder.userData.docId = exo.id;
    group.add(holder);
    labels.push(label(exo.id, exo.name.toUpperCase(), 70, base.clone().add(new THREE.Vector3(0, 2.2, 0)), exo.id));
    focusTargets.set(exo.id, { object: holder, radius: 1.5 });
    exoDots.push({ exo, holder, planet, ringRadius, phase: Math.random() * Math.PI * 2 });
    works.push({ object: holder, base, exo });
  }

  /* ---------------- background field ---------------- */
  const fieldCount = quality.particleCount(3200);
  const field = buildPoints(fieldCount, (i, pos, color) => {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 34 + Math.random() * 70;
    pos.set(s * Math.cos(th) * r, u * r, s * Math.sin(th) * r);
    color.setHSL(0.56 + Math.random() * 0.1, 0.2, 0.55 + Math.random() * 0.35);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.35 + Math.random() * 0.9 };
  }, { sizeScale: 0.7, opacity: 0.7 });
  group.add(field);

  const labelMap = new Map(labels.map((l) => [l.id, l]));
  const scratch = new THREE.Vector3();

  function update(state) {
    const { elapsed, camera } = state;
    updateMats.forEach(({ mat, speed }) => { mat.uniforms.uTime.value = elapsed * speed * 6; });
    oort.rotation.y = elapsed * 0.002;
    field.rotation.y = -elapsed * 0.0008;
    for (const { exo, planet, ringRadius, phase } of exoDots) {
      const a = elapsed * 0.35 + phase;
      planet.position.set(Math.cos(a) * ringRadius, Math.sin(a) * ringRadius * 0.42, Math.sin(a) * ringRadius);
      const l = labelMap.get(exo.id);
      if (l) l.position.copy(planet.getWorldPosition(scratch)).add(new THREE.Vector3(0, 0.65, 0));
    }
    for (const w of works) {
      if (w.nebula) w.object.rotation.y = elapsed * (w.style?.spin || 0.008);
    }
    if (camera) {
      labelMap.get('oort-cloud').hidden = camera.position.length() > 110;
    }
  }

  function focus(id) {
    const target = focusTargets.get(id);
    if (target) {
      const p = new THREE.Vector3();
      target.object.getWorldPosition(p);
      return { position: p, radius: target.radius, scale: 'stellar' };
    }
    return null;
  }

  return { group, update, focus, labels, scale: 'stellar' };
}
