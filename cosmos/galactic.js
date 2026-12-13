/**
 * ASTRALIS — Scale 3: Milky Way.
 * 130,000 GPU stars in a barred four-arm logarithmic spiral with a dense
 * golden bulge, blue-white outer arms, pink H-II knots and absorbing dust.
 * Sagittarius A* carries a lensed photon ring and Doppler-beamed disk.
 */
import * as THREE from 'three';
import {
  createPointMaterial, createAccretionMaterial, createPhotonRingMaterial,
  createAnnulusGeometry, createGalaxyMaterial, createJetMaterial, blackbodyColor
} from '../shaders.js';
import { TAU } from '../ephemeris.js';
import {
  mulberry32, gaussian, createPointCloud, glowSprite, crosshair,
  createHitTarget, circleLine
} from './common.js';

const N_BULGE = 26000;
const N_BAR = 10000;
const N_ARMS = 82000;
const N_HII = 6000;
const N_HALO = 6000;
const N_STARS = N_BULGE + N_BAR + N_ARMS + N_HII + N_HALO; // 130,000
const N_DUST = 14000;

const ARM_PHASES = [0.15, Math.PI * 0.5 + 0.15, Math.PI + 0.15, Math.PI * 1.5 + 0.15];
const GALAXY_RADIUS = 50;
const SOL_GALACTOCENTRIC = 26.67;

export function createGalacticLayer({ textures: _textures }) {
  const group = new THREE.Group();
  group.name = 'ASTRALIS_GALACTIC';
  const anchors = {};
  const labels = [];
  const hitTargets = [];
  const sizes = {};
  const rng = mulberry32(77411);

  const positions = new Float32Array(N_STARS * 3);
  const colors = new Float32Array(N_STARS * 3);
  const starSizes = new Float32Array(N_STARS);
  const twinkles = new Float32Array(N_STARS);

  const innerWarm = new THREE.Color(0xffd39a);
  const gold = new THREE.Color(0xffc270);
  const outerBlue = new THREE.Color(0xaecbff);
  const youngBlue = new THREE.Color(0x84b4ff);
  const pink = new THREE.Color(0xff6f9e);
  let idx = 0;

  function setStar(i, x, y, z, color, size, twinkle = 0.2) {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    starSizes[i] = size;
    twinkles[i] = twinkle;
  }

  /* ---------------- central bulge ---------------- */
  for (let i = 0; i < N_BULGE; i++) {
    const r = Math.abs(gaussian(rng)) * 3.4;
    const a = rng() * TAU;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = gaussian(rng) * (1.7 - r * 0.16);
    const t = rng();
    const c = innerWarm.clone().lerp(gold, t * 0.8);
    setStar(idx, x, y, z, c, 0.45 + rng() * 1.1, rng());
    idx++;
  }

  /* ---------------- stellar bar ---------------- */
  for (let i = 0; i < N_BAR; i++) {
    const x = (rng() * 2 - 1) * 8.2 + gaussian(rng) * 0.8;
    const z = gaussian(rng) * (1.5 + Math.abs(x) * 0.07);
    const y = gaussian(rng) * 0.75;
    const c = gold.clone().lerp(innerWarm, rng());
    setStar(idx, x, y, z, c, 0.4 + rng() * 1.2, rng());
    idx++;
  }

  /* ---------------- four logarithmic arms ---------------- */
  function sampleArm(armIndex) {
    const t = Math.pow(rng(), 0.72);
    const theta = t * 5.2;
    const r = 8.0 * Math.exp(0.36 * theta) + gaussian(rng) * (0.5 + t * 2.1);
    const angle = ARM_PHASES[armIndex] + theta + gaussian(rng) * 0.06;
    const rr = Math.max(4.5, Math.min(GALAXY_RADIUS * 1.04, r));
    const x = Math.cos(angle) * rr + gaussian(rng) * (0.35 + t * 1.15);
    const z = Math.sin(angle) * rr + gaussian(rng) * (0.35 + t * 1.15);
    const y = gaussian(rng) * (0.22 + t * 0.5);
    return { x, y, z, t, r: rr, angle };
  }

  for (let i = 0; i < N_ARMS; i++) {
    let x, y, z, t, r;
    if (i % 11 === 0) {
      // Inter-arm disk field population.
      r = 12 + Math.pow(rng(), 0.85) * 38;
      const a = rng() * TAU;
      x = Math.cos(a) * r + gaussian(rng) * 1.1;
      z = Math.sin(a) * r + gaussian(rng) * 1.1;
      y = gaussian(rng) * 0.38;
      t = (r - 12) / 38;
    } else {
      const p = sampleArm(Math.floor(rng() * 4));
      x = p.x; y = p.y; z = p.z; t = p.t; r = p.r;
    }
    const c = t < 0.18
      ? innerWarm.clone().lerp(gold, 0.4 + rng() * 0.6)
      : t < 0.55
        ? gold.clone().lerp(outerBlue, (t - 0.18) / 0.37)
        : outerBlue.clone().lerp(youngBlue, rng() * 0.55);
    setStar(idx, x, y, z, c, 0.38 + rng() * 1.25, rng());
    idx++;
  }

  /* ---------------- H-II emission knots ---------------- */
  for (let i = 0; i < N_HII; i++) {
    const p = sampleArm(Math.floor(rng() * 4));
    const cluster = 1 + Math.floor(rng() * 9);
    const spread = 0.35 + rng() * 0.9;
    const c = pink.clone().lerp(new THREE.Color(0xffb0c8), rng() * 0.5);
    for (let k = 0; k < cluster && i < N_HII; k++, i++) {
      setStar(
        idx,
        p.x + gaussian(rng) * spread,
        p.y + gaussian(rng) * spread * 0.4,
        p.z + gaussian(rng) * spread,
        c, 1.1 + rng() * 2.4, rng()
      );
      idx++;
    }
  }
  while (idx < N_BULGE + N_BAR + N_ARMS + N_HII) {
    const p = sampleArm(Math.floor(rng() * 4));
    setStar(idx, p.x, p.y, p.z, pink, 1.0, rng());
    idx++;
  }

  /* ---------------- old halo ---------------- */
  for (let i = 0; i < N_HALO; i++) {
    const r = 18 + Math.pow(rng(), 0.6) * 48;
    const z = rng() * 2 - 1;
    const a = rng() * TAU;
    const rho = Math.sqrt(Math.max(0, 1 - z * z));
    const x = Math.cos(a) * rho * r;
    const zz = Math.sin(a) * rho * r;
    const y = z * r * 0.55;
    setStar(idx, x, y, zz, gold.clone().lerp(new THREE.Color(0xffe2b5), rng()), 0.35 + rng() * 0.8, rng());
    idx++;
  }

  const starMat = createGalaxyMaterial({
    pixelRatio: 1, opacity: 0.94, sizeScale: 1.6, twinkle: 0.22, softness: 0.25, spin: 1
  });
  // H-II nurseries pulse; everything else follows the differential-rotation
  // vertex shader. aKind = 1 marks the pink star-forming knots.
  const kinds = new Float32Array(N_STARS);
  const hiiStart = N_BULGE + N_BAR + N_ARMS;
  for (let i = hiiStart; i < hiiStart + N_HII; i++) kinds[i] = 1;
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  starGeom.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeom.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 1));
  starGeom.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  const stars = new THREE.Points(starGeom, starMat);
  stars.name = 'GALAXY_STARS';
  stars.frustumCulled = false;
  stars.renderOrder = 2;
  group.add(stars);

  /* ---------------- absorbing dust lanes ---------------- */
  const dustPos = new Float32Array(N_DUST * 3);
  const dustCol = new Float32Array(N_DUST * 3);
  const dustSize = new Float32Array(N_DUST);
  const dustTwinkle = new Float32Array(N_DUST);
  const dustColor = new THREE.Color(0x1a110b);
  for (let i = 0; i < N_DUST; i++) {
    const arm = Math.floor(rng() * 4);
    const t = Math.pow(rng(), 0.65);
    const theta = t * 5.2;
    const r = 8 * Math.exp(0.36 * theta) * (0.92 + rng() * 0.06);
    const angle = ARM_PHASES[arm] + theta - 0.055 + gaussian(rng) * 0.018;
    dustPos[i * 3] = Math.cos(angle) * r + gaussian(rng) * 0.35;
    dustPos[i * 3 + 1] = gaussian(rng) * 0.18;
    dustPos[i * 3 + 2] = Math.sin(angle) * r + gaussian(rng) * 0.35;
    const a = 0.35 + rng() * 0.45;
    dustCol[i * 3] = dustColor.r * a;
    dustCol[i * 3 + 1] = dustColor.g * a;
    dustCol[i * 3 + 2] = dustColor.b * a;
    dustSize[i] = 1.2 + rng() * 2.8;
    dustTwinkle[i] = 0;
  }
  const dustMat = createPointMaterial({
    opacity: 0.62, sizeScale: 2.0, twinkle: 0.0, softness: 0.85, additive: false
  });
  const dust = createPointCloud({
    positions: dustPos, colors: dustCol, sizes: dustSize, twinkles: dustTwinkle,
    material: dustMat, renderOrder: 3
  });
  dust.name = 'GALAXY_DUST';
  group.add(dust);

  /* ---------------- galactic core glow ---------------- */
  const coreGlow = glowSprite({ color: 0xffcf8f, size: 30, opacity: 0.34 });
  coreGlow.position.set(0, 0, 0);
  group.add(coreGlow);
  const coreGlow2 = glowSprite({ color: 0xffc277, size: 62, opacity: 0.12 });
  group.add(coreGlow2);

  /* ---------------- Sagittarius A* ---------------- */
  const bh = new THREE.Group();
  bh.name = 'SGR_A_STAR';
  group.add(bh);
  anchors['sgr-a'] = bh;
  // The shadow must fill the disk's inner hole; a 0.9-radius sphere left a
  // mottled ring of background stars between the hole and the photon ring.
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 64, 48),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  horizon.name = 'EVENT_HORIZON';
  bh.add(horizon);

  const diskMat = createAccretionMaterial();
  const disk = new THREE.Mesh(createAnnulusGeometry(1.45, 6.2, 256, 10), diskMat);
  disk.rotation.x = 0.92;
  disk.rotation.z = 0.32;
  disk.renderOrder = 7;
  bh.add(disk);

  const photonMat = createPhotonRingMaterial();
  const photon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), photonMat);
  photon.scale.setScalar(5.4);
  photon.renderOrder = 8;
  bh.add(photon);

  // Twin polar jets: two crossed additive planes per jet carry a relativistic
  // beam shader along ±Y. They align with the accretion disk's pole.
  const jetMaterials = [];
  for (const sign of [1, -1]) {
    for (let k = 0; k < 2; k++) {
      const jetMat = createJetMaterial({ radius: 1.15, intensity: 0.9 });
      const jet = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 17, 1, 40), jetMat);
      jet.position.y = sign * 8.5;
      jet.rotation.y = k * Math.PI / 2;
      if (sign < 0) jet.rotation.z = Math.PI;
      jet.renderOrder = 9;
      jet.frustumCulled = false;
      bh.add(jet);
      jetMaterials.push(jetMat);
    }
  }

  const sgrHit = createHitTarget('sgr-a', 4.5);
  bh.add(sgrHit);
  hitTargets.push(sgrHit);
  labels.push({ id: 'sgr-a', anchor: bh, layer: 2, priority: 1, kind: 'blackhole' });
  sizes['sgr-a'] = 2.2;

  /* ---------------- Milky Way label anchor ---------------- */
  const mwAnchor = new THREE.Object3D();
  mwAnchor.position.set(0, 9, 0);
  group.add(mwAnchor);
  anchors['milky-way'] = mwAnchor;
  labels.push({ id: 'milky-way', anchor: mwAnchor, layer: 2, priority: 2, kind: 'galaxy' });

  /* ---------------- SOL / Orion Spur crosshair ---------------- */
  const solAnchor = new THREE.Object3D();
  solAnchor.position.set(SOL_GALACTOCENTRIC, 0.1, 0);
  group.add(solAnchor);
  const solMarker = crosshair(1.7, 0xffffff, 0.95);
  solAnchor.add(solMarker);
  const solRing = circleLine(1.0, 0xffffff, 0.35, 64);
  solRing.rotation.x = Math.PI / 2;
  solAnchor.add(solRing);
  const solDot = glowSprite({ color: 0xffe7b0, size: 1.5, opacity: 0.95 });
  solAnchor.add(solDot);
  labels.push({ id: 'sun', anchor: solAnchor, layer: 2, priority: 1, kind: 'structure', name: 'SOL / ORION SPUR' });
  const solHit = createHitTarget('sun', 2.0);
  solAnchor.add(solHit);
  hitTargets.push(solHit);
  sizes.sun = 1.2;

  /* ---------------- update ---------------- */
  function update({ elapsed = 0, camera }) {
    starMat.uniforms.uTime.value = elapsed;
    dustMat.uniforms.uTime.value = elapsed;
    diskMat.uniforms.uTime.value = elapsed;
    photonMat.uniforms.uTime.value = elapsed;
    for (const m of jetMaterials) {
      m.uniforms.uTime.value = elapsed;
      if (camera) {
        const nearCore = THREE.MathUtils.smoothstep(camera.position.length(), 7, 30);
        m.uniforms.uIntensity.value = 0.85 * nearCore;
      }
    }
    if (camera) {
      // The 180k-star galaxy is a model seen from the outside. Close to the
      // core it surrounds the camera and saturates into a white wall, hiding
      // Sgr A*. Fade the galactic field, dust and core glow on approach.
      const coreDistance = camera.position.length();
      const field = THREE.MathUtils.smoothstep(coreDistance, 40, 120);
      starMat.uniforms.uOpacity.value = 0.94 * field;
      dustMat.uniforms.uOpacity.value = 0.62 * field;
      coreGlow.material.opacity = 0.34 * field;
      coreGlow2.material.opacity = 0.12 * field;
      // Photon ring stays circular in the observer's image plane.
      photon.quaternion.copy(camera.quaternion);
    }
    // Differential spiral rotation runs in the star vertex shader; dust and
    // the halo core follow the same clock at a slower apparent rate.
    dust.rotation.y = elapsed * 0.00042;
    coreGlow.rotation.y = elapsed * 0.00042;
    void SOL_GALACTOCENTRIC;
  }

  return {
    group, anchors, labels, hitTargets, sizes,
    update,
    setResolution() {},
    getRadius(id) { return sizes[id] || 1; },
    get starCount() { return N_STARS; }
  };
}
