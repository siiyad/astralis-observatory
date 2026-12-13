/**
 * ASTRALIS — Scale 2: Interstellar Neighborhood.
 * 8,000 blackbody-coloured field stars, real named stars with diffraction
 * spikes, 35,000-particle inverse-square Oort cloud, layered volumetric
 * nebulae for M42 and the Carina complex.
 */
import * as THREE from 'three';
import {
  createPointMaterial, createStarSpriteMaterial, createNebulaMaterial,
  blackbodyColor
} from '../shaders.js';
import { CATALOG, TAU, julianDate, raDecToUnit } from '../ephemeris.js';
import {
  mulberry32, gaussian, randomDirection, createPointCloud,
  glowSprite, createHitTarget
} from './common.js';

const LY_PER_UNIT = 10;

export function createStellarLayer({ textures: _textures }) {
  const group = new THREE.Group();
  group.name = 'ASTRALIS_STELLAR';
  const anchors = {};
  const labels = [];
  const hitTargets = [];
  const sizes = {};
  const spriteMaterials = [];
  const flareSprites = [];
  const nebulaSheets = [];
  const nebulaMaterials = [];
  const nebulaCores = [];
  const rng = mulberry32(20260214);

  /* ---------------- Field stars: 8,000 ---------------- */
  const FIELD_COUNT = 8000;
  const positions = new Float32Array(FIELD_COUNT * 3);
  const colors = new Float32Array(FIELD_COUNT * 3);
  const starSizes = new Float32Array(FIELD_COUNT);
  const twinkles = new Float32Array(FIELD_COUNT);
  const dir = new THREE.Vector3();

  const spectral = [
    { w: 0.00004, t: 30000 },
    { w: 0.0012, t: 15000 },
    { w: 0.006, t: 9000 },
    { w: 0.030, t: 7100 },
    { w: 0.080, t: 5800 },
    { w: 0.120, t: 4500 },
    { w: 0.763, t: 3100 }
  ];
  const cumulative = [];
  let acc = 0;
  for (const s of spectral) { acc += s.w; cumulative.push(acc); }

  function sampleTemp() {
    const r = rng();
    for (let i = 0; i < cumulative.length; i++) {
      if (r <= cumulative[i]) return spectral[i].t * (0.82 + rng() * 0.36);
    }
    return 3100;
  }

  for (let i = 0; i < FIELD_COUNT; i++) {
    const radius = 8 + 152 * Math.cbrt(rng());
    randomDirection(rng, dir).multiplyScalar(radius);
    // A handful of open-cluster-like clumps break the uniform distribution.
    if (i % 97 === 0) {
      const cx = (rng() - 0.5) * 220;
      const cy = gaussian(rng) * 26;
      const cz = (rng() - 0.5) * 220;
      dir.set(cx + gaussian(rng) * 6, cy + gaussian(rng) * 4, cz + gaussian(rng) * 6);
    }
    positions[i * 3] = dir.x;
    positions[i * 3 + 1] = dir.y;
    positions[i * 3 + 2] = dir.z;
    const c = blackbodyColor(sampleTemp());
    const mag = 0.42 + rng() * 0.58;
    colors[i * 3] = c.r * mag;
    colors[i * 3 + 1] = c.g * mag;
    colors[i * 3 + 2] = c.b * mag;
    starSizes[i] = 0.45 + Math.pow(rng(), 3.2) * 2.8;
    twinkles[i] = rng();
  }
  const fieldMat = createPointMaterial({
    opacity: 0.9, sizeScale: 1.9, twinkle: 0.40, softness: 0.3
  });
  const fieldStars = createPointCloud({
    positions, colors, sizes: starSizes, twinkles, material: fieldMat
  });
  group.add(fieldStars);

  /* ---------------- Oort cloud: 35,000 particles ---------------- */
  const OORT_COUNT = 35000;
  const oortPositions = new Float32Array(OORT_COUNT * 3);
  const oortColors = new Float32Array(OORT_COUNT * 3);
  const oortSizes = new Float32Array(OORT_COUNT);
  const oortTwinkle = new Float32Array(OORT_COUNT);
  const cyan = new THREE.Color(0x9ec7ff);
  const white = new THREE.Color(0xdcecff);
  for (let i = 0; i < OORT_COUNT; i++) {
    // 0.5–1.7 ly at 10 ly/unit. A real Oort Cloud is a small shell around
    // the Sun; it must not enclose Alpha Centauri at 4.37 ly.
    const u = rng();
    const r = 0.05 + (0.17 - 0.05) * Math.pow(u, 0.72);
    randomDirection(rng, dir).multiplyScalar(r);
    oortPositions[i * 3] = dir.x;
    oortPositions[i * 3 + 1] = dir.y * 0.82;
    oortPositions[i * 3 + 2] = dir.z;
    const c = cyan.clone().lerp(white, rng() * 0.7);
    const a = 0.10 + rng() * 0.20;
    oortColors[i * 3] = c.r * a;
    oortColors[i * 3 + 1] = c.g * a;
    oortColors[i * 3 + 2] = c.b * a;
    oortSizes[i] = 0.0025 + rng() * 0.006;
    oortTwinkle[i] = rng();
  }
  const oortMat = createPointMaterial({
    opacity: 0.22, sizeScale: 0.8, twinkle: 0.08, softness: 0.8
  });
  const oort = createPointCloud({
    positions: oortPositions, colors: oortColors, sizes: oortSizes,
    twinkles: oortTwinkle, material: oortMat
  });
  oort.renderOrder = 1;
  group.add(oort);
  const oortAnchor = new THREE.Object3D();
  oortAnchor.position.set(0, 0.24, 0);
  group.add(oortAnchor);
  anchors['oort-cloud'] = oortAnchor;
  labels.push({ id: 'oort-cloud', anchor: oortAnchor, layer: 1, priority: 2, kind: 'structure' });

  /* ---------------- Solar origin marker ---------------- */
  const solarAnchor = new THREE.Object3D();
  group.add(solarAnchor);
  anchors['solar-system'] = solarAnchor;
  labels.push({ id: 'solar-system', anchor: solarAnchor, layer: 1, priority: 1, kind: 'structure' });
  const solGlow = glowSprite({ color: 0xffd9a0, size: 0.05, opacity: 0.55 });
  group.add(solGlow);
  const solHit = createHitTarget('sun', 0.06);
  solarAnchor.add(solHit);
  hitTargets.push(solHit);

  /* ---------------- Named stars with diffraction spikes ---------------- */
  for (const obj of CATALOG) {
    if (obj.type !== 'star') continue;
    const d = raDecToUnit(obj.ra, obj.dec);
    const p = new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(obj.distanceLy / LY_PER_UNIT);
    const anchor = new THREE.Object3D();
    anchor.name = `STAR_${obj.id.toUpperCase()}`;
    anchor.position.copy(p);
    group.add(anchor);
    anchors[obj.id] = anchor;

    const temp = obj.spectralClass && obj.spectralClass.startsWith('M') ? 3300
      : obj.spectralClass && obj.spectralClass.startsWith('K') ? 4600
        : obj.spectralClass && obj.spectralClass.startsWith('A') ? 9500
          : 5800;
    const color = blackbodyColor(temp);
    const lum = Math.log10((obj.luminositySun || 1) + 1);
    const visualScale = 0.018 + Math.min(0.03, lum * 0.006);
    const mat = createStarSpriteMaterial(color, 1.0);
    mat.uniforms.uScale.value = visualScale;
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    sprite.name = `SPRITE_${obj.id.toUpperCase()}`;
    anchor.add(sprite);
    spriteMaterials.push(mat);

    // The four first-magnitude beacons carry a second, larger diffraction
    // flare rotated 45°, so the cross becomes an eight-point airy pattern.
    if (['sirius', 'betelgeuse', 'vega', 'alpha-centauri-a'].includes(obj.id)) {
      const flareMat = createStarSpriteMaterial(color, 0.55);
      flareMat.uniforms.uScale.value = visualScale * 2.15;
      flareMat.uniforms.uRotate.value = Math.PI / 4;
      const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flareMat);
      flare.name = `FLARE_${obj.id.toUpperCase()}`;
      anchor.add(flare);
      flareSprites.push({ mesh: flare, mat: flareMat, base: visualScale * 2.15 });
      spriteMaterials.push(flareMat);
    }

    // A physical point at the anchor keeps raycast/selection stable at distance.
    const hit = createHitTarget(obj.id, Math.max(0.3, visualScale * 0.55));
    anchor.add(hit);
    hitTargets.push(hit);
    sizes[obj.id] = visualScale * 0.5;
    labels.push({ id: obj.id, anchor, layer: 1, priority: 1, kind: 'star' });
  }

  /* ---------------- Volumetric nebulae ---------------- */
  const nebulae = CATALOG.filter((o) => o.type === 'nebula');
  const nebulaConfig = {
    'orion-nebula': {
      layers: 8, baseScale: 2.4, spread: 1.9,
      colors: [
        [0x5a1f47, 0x8d3a76, 0x7fe6ff],
        [0x472045, 0xb04d86, 0x9fefff],
        [0x3a1a3e, 0x7c3368, 0x6ad4f5]
      ],
      coreColors: [0xff9ad5, 0x8ff0ff, 0xffc7a0]
    },
    'carina-nebula': {
      layers: 8, baseScale: 24, spread: 14,
      colors: [
        [0x0f4f52, 0xc08a3e, 0xffe2a8],
        [0x14615f, 0xd8a44c, 0xfff0c8],
        [0x0c4045, 0xa97332, 0xffd48a]
      ],
      coreColors: [0xffd27a, 0x7ff0d8, 0xfff3c9]
    }
  };

  for (const obj of nebulae) {
    const cfg = nebulaConfig[obj.id] || nebulaConfig['orion-nebula'];
    const d = raDecToUnit(obj.ra, obj.dec);
    const p = new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(obj.distanceLy / LY_PER_UNIT);
    const nebulaGroup = new THREE.Group();
    nebulaGroup.name = `NEBULA_${obj.id.toUpperCase()}`;
    nebulaGroup.position.copy(p);
    group.add(nebulaGroup);
    anchors[obj.id] = nebulaGroup;

    for (let i = 0; i < cfg.layers; i++) {
      const palette = cfg.colors[i % cfg.colors.length];
      const mat = createNebulaMaterial({
        colorA: palette[0], colorB: palette[1], colorC: palette[2],
        seed: 11 + i * 17.3, opacity: 0.22 + rng() * 0.16
      });
      nebulaMaterials.push(mat);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      const s = cfg.baseScale * (0.55 + rng() * 0.9);
      sheet.scale.setScalar(s);
      sheet.position.set(
        gaussian(rng) * cfg.spread,
        gaussian(rng) * cfg.spread * 0.65,
        gaussian(rng) * cfg.spread * 0.8
      );
      sheet.rotation.z = rng() * TAU;
      sheet.renderOrder = 6;
      nebulaGroup.add(sheet);
      nebulaSheets.push(sheet);
    }

    // A dispersed star-forming complex: several embedded cores ignite at
    // different phases instead of one uniform glow at the barycentre.
    for (let k = 0; k < 4; k++) {
      const coreColor = cfg.coreColors[k % cfg.coreColors.length];
      // Compact knots, not soft spheres: the volumetric sheets carry the gas
      // and the cores only mark where stars are igniting inside it.
      const core = glowSprite({
        color: coreColor,
        size: cfg.baseScale * (0.10 + rng() * 0.22),
        opacity: 0.22 + rng() * 0.16
      });
      core.position.set(
        gaussian(rng) * cfg.spread * 0.72,
        gaussian(rng) * cfg.spread * 0.5,
        gaussian(rng) * cfg.spread * 0.6
      );
      nebulaGroup.add(core);
      nebulaCores.push({
        sprite: core,
        baseOpacity: core.material.opacity,
        phase: rng() * TAU,
        speed: 0.23 + rng() * 0.34
      });
    }
    const halo = glowSprite({
      color: obj.id === 'carina-nebula' ? 0xffb36b : 0xffb0dc,
      size: cfg.baseScale * 0.95, opacity: 0.32
    });
    nebulaGroup.add(halo);
    const hit = createHitTarget(obj.id, cfg.baseScale * 0.45);
    nebulaGroup.add(hit);
    hitTargets.push(hit);
    sizes[obj.id] = cfg.baseScale * 0.5;
    labels.push({ id: obj.id, anchor: nebulaGroup, layer: 1, priority: 1, kind: 'nebula' });
  }

  /* ---------------- Update ---------------- */
  function update({ elapsed = 0, camera }) {
    fieldMat.uniforms.uTime.value = elapsed;
    oortMat.uniforms.uTime.value = elapsed;
    oort.rotation.y = elapsed * 0.0016;
    oort.rotation.x = Math.sin(elapsed * 0.0004) * 0.05;
    oortMat.uniforms.uOpacity.value = 0.22 * (0.86 + 0.14 * Math.sin(elapsed * 0.09));
    for (const m of spriteMaterials) m.uniforms.uTime.value = elapsed;
    for (const m of nebulaMaterials) m.uniforms.uTime.value = elapsed;
    for (const flare of flareSprites) {
      flare.mat.uniforms.uRotate.value = Math.PI / 4 + Math.sin(elapsed * 0.07) * 0.05;
      flare.mat.uniforms.uIntensity.value = 0.52 + 0.08 * Math.sin(elapsed * 0.31 + flare.base);
    }
    for (const core of nebulaCores) {
      core.sprite.material.opacity =
        core.baseOpacity * (0.62 + 0.38 * Math.sin(elapsed * core.speed + core.phase));
    }
    if (camera) {
      for (const sheet of nebulaSheets) sheet.quaternion.copy(camera.quaternion);
    }
    void julianDate;
  }

  return {
    group, anchors, labels, hitTargets, sizes,
    update,
    setResolution() {},
    getRadius(id) { return sizes[id] || 1; }
  };
}
