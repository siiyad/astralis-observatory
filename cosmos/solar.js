/**
 * ASTRALIS — Scale 1: the living Solar System.
 * Real J2000 Keplerian positions, 96×64 body spheres, Earth shader stack,
 * animated plasma prominences, a 6,000-particle Parker-spiral solar wind,
 * 1P/Halley with anti-sunward ion + dust tails, polar aurora crowns, a live
 * ISS marker and analytic Saturn ring shadows.
 */
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import {
  createEarthMaterial, createAtmosphereMaterial, createSunMaterial,
  createCoronaMaterial, createRingMaterial, createAnnulusGeometry,
  createProminenceMaterial, createSolarWindMaterial, createCometTailMaterial,
  createAuroraMaterial
} from '../shaders.js';
import {
  SUN, PLANETS, MOONS, AU_KM, TAU, J2000, planetPositionAU, julianDate
} from '../ephemeris.js';
import {
  bodyTexture, createRockField, createHitTarget, circleLine, glowSprite,
  mulberry32, randomDirection
} from './common.js';

const SOLAR_UNITS_PER_AU = 32;
const SUN_RADIUS = 7;
const ORBIT_SEGMENTS = 220;
const COMET_VISUAL_FACTOR = 3.6;
const EARTH_RADIUS_KM = 6371;
const ISS_ALTITUDE_KM = 420;

const TRUE_RADIUS = (diameterKm) => Math.max(0.012, SUN_RADIUS * (diameterKm / SUN.diameterKm));
const VECTOR_RENDER = (p, scale = 1, target = new THREE.Vector3()) =>
  target.set(p.x * scale, p.z * scale, -p.y * scale);
const DEG = Math.PI / 180;

function sampleOrbitPath(id, orbitalPeriodDays, segments = ORBIT_SEGMENTS) {
  const arr = new Float32Array(segments * 3);
  const step = orbitalPeriodDays / segments;
  for (let i = 0; i < segments; i++) {
    const p = planetPositionAU(id, J2000 + i * step);
    arr[i * 3] = p.x;
    arr[i * 3 + 1] = p.z;
    arr[i * 3 + 2] = -p.y;
  }
  return arr;
}

function sampleOrbit(planet) {
  return sampleOrbitPath(planet.id, planet.orbitalPeriodDays);
}

function directionsFromAngles(lon, lat, target = new THREE.Vector3()) {
  const c = Math.cos(lat);
  return target.set(c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon));
}

function makeProminence(seed, angle, latitude, height, material) {
  const rng = mulberry32(7000 + seed * 37);
  const span = 0.24 + rng() * 0.22;
  const radius = SUN_RADIUS;
  const pA = directionsFromAngles(angle - span, latitude).multiplyScalar(radius * 0.995);
  const pB = directionsFromAngles(angle + span, latitude).multiplyScalar(radius * 0.995);
  const apexDir = directionsFromAngles(angle, latitude + 0.18 + rng() * 0.10);
  // Prominences are small plasma loops, not solar-system-scale beams: keep the
  // apex within roughly half a solar radius of the photosphere.
  const apex = apexDir.multiplyScalar(radius * (1.18 + height * 0.10));
  const c1 = pA.clone().lerp(apex, 0.48).multiplyScalar(1.025);
  const c2 = pB.clone().lerp(apex, 0.48).multiplyScalar(1.025);
  c1.y += radius * 0.05;
  c2.y += radius * 0.04;
  const curve = new THREE.CatmullRomCurve3([pA, c1, apex, c2, pB], false, 'catmullrom', 0.42);
  const tube = new THREE.TubeGeometry(curve, 52, 0.028 + rng() * 0.032, 6, false);
  const mesh = new THREE.Mesh(tube, material);
  mesh.name = `PROMINENCE_${seed}`;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

function createPointGeometry(count, attrs, rng) {
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  for (const [name, size, fill] of attrs) {
    const array = new Float32Array(count * size);
    for (let i = 0; i < count; i++) fill(array, i, rng);
    geom.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  return geom;
}

export function createSolarLayer({ textures }) {
  const tex = (name) => textures.get(name) || null;
  const group = new THREE.Group();
  group.name = 'ASTRALIS_SOLAR';
  const anchors = {};
  const labels = [];
  const hitTargets = [];
  const sizes = {};
  const atmospheres = [];
  const ringMaterials = [];
  const orbitLines = [];
  const moonMeshes = {};
  const planetMeshes = {};
  const prominenceMaterials = [];
  const auroraMeshes = [];
  let earthMaterial = null;
  let earthClouds = null;
  let earthTiltGroup = null;
  let earthSpin = null;
  let sunMaterial = null;
  let corona = null;
  let sunMesh = null;
  let scaleMixState = 0;
  let lastOrbitMix = -1;
  let belt = null;
  let kuiper = null;
  let grid = null;
  let habitable = null;
  let orbitsRoot = null;
  let solarWind = null;
  let solarWindMat = null;
  let prominences = null;
  let cometGroup = null;
  let cometTailsRoot = null;
  let cometNucleus = null;
  let cometComa = null;
  let cometComaHalo = null;
  let cometIonMat = null;
  let cometDustMat = null;
  let issGroup = null;
  let issMarker = null;
  let issGlow = null;
  let issTrackRing = null;
  let liveIss = null;
  let issAltitudeFactor = 1 + ISS_ALTITUDE_KM / EARTH_RADIUS_KM;

  const lineMaterial = new LineMaterial({
    color: 0x6f7d8c, linewidth: 1.0, transparent: true, opacity: 0.07,
    depthWrite: false, worldUnits: false
  });
  lineMaterial.resolution.set(window.innerWidth, window.innerHeight);

  /* ---------------- Star ---------------- */
  sunMaterial = createSunMaterial(tex('8k_sun.jpg'), 1.28);
  sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), sunMaterial);
  sunMesh.scale.setScalar(SUN_RADIUS);
  sunMesh.name = 'SUN';
  group.add(sunMesh);
  const sunAnchor = new THREE.Object3D();
  sunAnchor.name = 'ANCHOR_SUN';
  group.add(sunAnchor);
  anchors.sun = sunAnchor;
  sizes.sun = SUN_RADIUS;
  const sunHit = createHitTarget('sun', SUN_RADIUS * 1.35);
  sunAnchor.add(sunHit);
  hitTargets.push(sunHit);

  const coronaMat = createCoronaMaterial();
  corona = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), coronaMat);
  corona.scale.setScalar(SUN_RADIUS * 4.0);
  corona.renderOrder = 4;
  group.add(corona);

  // Six looping plasma arcs: each is a real 3D tube advected by a flow shader.
  prominences = new THREE.Group();
  prominences.name = 'SOLAR_PROMINENCES';
  group.add(prominences);
  for (let i = 0; i < 6; i++) {
    const seed = i + 1;
    const mat = createProminenceMaterial(seed, i % 2 === 0 ? 0.72 : 0.5);
    prominenceMaterials.push(mat);
    const angle = (i / 6) * TAU + (i % 3) * 0.21;
    const latitude = (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.17);
    prominences.add(makeProminence(seed, angle, latitude, (i % 4) * 0.34, mat));
  }

  const sunLight = new THREE.PointLight(0xfff1da, 2.6, 0, 0);
  sunLight.name = 'SUN_LIGHT';
  group.add(sunLight);
  group.add(new THREE.AmbientLight(0x60708a, 0.16));

  labels.push({ id: 'sun', anchor: sunAnchor, layer: 0, priority: 1, kind: 'star' });

  /* ---------------- Solar wind: 6,000 GPU parcels ---------------- */
  {
    const rng = mulberry32(515151);
    const COUNT = 6000;
    const geom = createPointGeometry(COUNT, [
      ['aDirection', 3, (arr, i) => {
        const d = randomDirection(rng);
        arr[i * 3] = d.x; arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = d.z;
      }],
      ['aSeed', 1, (arr, i) => { arr[i] = rng(); }],
      ['aSpeed', 1, (arr, i) => { arr[i] = 0.38 + rng() * 0.85; }],
      ['aSize', 1, (arr, i) => { arr[i] = 0.55 + Math.pow(rng(), 2.1) * 1.9; }]
    ], rng);
    solarWindMat = createSolarWindMaterial({ pixelRatio: 1, minRadius: 7.6, maxRadius: 1320, opacity: 0.72 });
    solarWind = new THREE.Points(geom, solarWindMat);
    solarWind.name = 'SOLAR_WIND';
    solarWind.frustumCulled = false;
    solarWind.renderOrder = 2;
    group.add(solarWind);
  }

  /* ---------------- Planets ---------------- */
  const sphereGeometry = new THREE.SphereGeometry(1, 96, 64);
  const planetState = new Map();

  for (const planet of PLANETS) {
    const body = new THREE.Group();
    body.name = `PLANET_${planet.id.toUpperCase()}`;
    group.add(body);
    anchors[planet.id] = body;

    const tilt = new THREE.Group();
    tilt.rotation.z = planet.axialTiltDeg * Math.PI / 180;
    body.add(tilt);
    if (planet.id === 'earth') earthTiltGroup = tilt;

    let material;
    if (planet.id === 'earth') {
      earthMaterial = createEarthMaterial({
        day: tex('4k_earth_daymap.jpg'),
        night: tex('8k_earth_nightmap.jpg') || tex('4k_earth_nightmap.jpg'),
        normal: tex('earth_normal_2048.jpg'),
        specular: tex('earth_specular_2048.jpg'),
        clouds: tex('8k_earth_clouds.jpg') || tex('4k_earth_clouds.jpg')
      });
      material = earthMaterial;
    } else {
      const albedo = tex(planet.texture) || bodyTexture(planet.id === 'pluto' ? 'pluto' : 'generic');
      material = new THREE.MeshStandardMaterial({
        map: albedo, roughness: 0.94, metalness: 0.0,
        bumpMap: albedo, bumpScale: planet.id === 'mercury' || planet.id === 'mars' ? 0.025 : 0.012
      });
      if (planet.id === 'venus') material.color = new THREE.Color(0xfff0d8);
    }

    const mesh = new THREE.Mesh(sphereGeometry, material);
    mesh.name = `MESH_${planet.id.toUpperCase()}`;
    mesh.scale.setScalar(planet.visualRadius);
    tilt.add(mesh);
    planetMeshes[planet.id] = mesh;

    // Obliquity-correct ring system for Saturn.
    if (planet.rings) {
      const ringMat = createRingMaterial(tex('8k_saturn_ring_alpha.png'), { tint: 0xd9c8ab, opacity: 1.0 });
      const ring = new THREE.Mesh(createAnnulusGeometry(1.24, 2.32, 256, 8), ringMat);
      ring.scale.setScalar(planet.visualRadius);
      ring.name = 'SATURN_RINGS';
      tilt.add(ring);
      ringMaterials.push({ mat: ringMat, body, meshScale: () => planetMeshes.saturn.scale.x });
    }

    // Earth's independent cloud deck.
    if (planet.id === 'earth') {
      const cloudMap = tex('8k_earth_clouds.jpg') || tex('4k_earth_clouds.jpg');
      const cloudMat = new THREE.MeshStandardMaterial({
        alphaMap: cloudMap, transparent: true, opacity: 0.9, color: 0xffffff,
        roughness: 1.0, metalness: 0.0, depthWrite: false, alphaTest: 0.015,
        side: THREE.FrontSide
      });
      earthClouds = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), cloudMat);
      earthClouds.name = 'EARTH_CLOUDS';
      earthClouds.scale.setScalar(planet.visualRadius * 1.006);
      tilt.add(earthClouds);
    }

    // Magnetic aurora crowns.
    if (planet.id === 'earth') {
      for (const [intensity, scale] of [[0.92, 1.052], [0.42, 1.082]]) {
        const auroraMat = createAuroraMaterial(intensity);
        const aurora = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 56), auroraMat);
        aurora.name = 'EARTH_AURORA';
        aurora.scale.setScalar(planet.visualRadius * scale);
        aurora.renderOrder = 5;
        tilt.add(aurora);
        auroraMeshes.push({ mesh: aurora, mat: auroraMat, scale });
      }
    }

    // Directional Rayleigh halo (Earth, Mars, Venus) and Titan later.
    if (planet.atmosphere) {
      const cfg = {
        earth: { color: 0x6aa9df, intensity: 1.05, power: 3.7, opacity: 0.56, forwardScatter: 0.62 },
        mars: { color: 0xd9774a, intensity: 0.5, power: 3.8, opacity: 0.30, forwardScatter: 0.35 },
        venus: { color: 0xe6b266, intensity: 0.82, power: 2.6, opacity: 0.55, forwardScatter: 0.42 }
      }[planet.atmosphere];
      const atmoMat = createAtmosphereMaterial(cfg);
      const atmo = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), atmoMat);
      const shell = planet.id === 'earth' ? 1.034 : 1.052;
      atmo.scale.setScalar(planet.visualRadius * shell);
      atmo.name = `ATMO_${planet.id.toUpperCase()}`;
      body.add(atmo);
      atmospheres.push({ mat: atmoMat, anchor: body, mesh: atmo, baseRadius: planet.visualRadius * shell });
    }

    const hit = createHitTarget(planet.id, planet.visualRadius * 2.1);
    body.add(hit);
    hitTargets.push(hit);

    labels.push({
      id: planet.id, anchor: body, layer: 0,
      priority: planet.id === 'earth' ? 1 : 2, kind: 'planet',
      // A planet's own name tag is redundant once the observer is inside the
      // system; it also collides with the live ISS marker during a LOCATE jump.
      hideWithin: planet.visualRadius * 4.5
    });
    sizes[planet.id] = planet.visualRadius;
    planetState.set(planet.id, { body, tilt, mesh, diameterKm: planet.diameterKm });
  }

  /* ---------------- Live ISS marker ---------------- */
  {
    const earthState = planetState.get('earth');
    earthSpin = new THREE.Group();
    earthSpin.name = 'EARTH_SPIN_FRAME';
    earthTiltGroup.add(earthSpin);

    issGroup = new THREE.Group();
    issGroup.name = 'ISS_LIVE';
    issGroup.visible = false;
    earthSpin.add(issGroup);
    anchors.iss = issGroup;

    issMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xd8f5ff, toneMapped: false })
    );
    issMarker.scale.setScalar(0.010);
    issGroup.add(issMarker);

    issGlow = glowSprite({ color: 0x8de6ff, size: 0.16, opacity: 0.38, depthTest: false });
    issGroup.add(issGlow);

    issTrackRing = circleLine(1, 0x73dcff, 0.34, 160);
    issTrackRing.name = 'ISS_GROUND_TRACK';
    issTrackRing.rotation.x = 51.6 * DEG;
    issTrackRing.scale.setScalar(earthState.mesh.scale.x * 1.12);
    earthSpin.add(issTrackRing);
  }

  /* ---------------- Moon system ---------------- */
  const moonSphere = new THREE.SphereGeometry(1, 96, 64);
  for (const moon of MOONS) {
    const moonGroup = new THREE.Group();
    moonGroup.name = `MOON_${moon.id.toUpperCase()}`;
    group.add(moonGroup);
    anchors[moon.id] = moonGroup;

    const hasTexture = moon.texture ? tex(moon.texture) : null;
    const map = hasTexture || bodyTexture(moon.id);
    const material = new THREE.MeshStandardMaterial({
      map, roughness: 0.97, metalness: 0.0,
      bumpMap: map, bumpScale: 0.018
    });
    const mesh = new THREE.Mesh(moonSphere, material);
    mesh.scale.setScalar(moon.visualRadius);
    moonGroup.add(mesh);
    moonMeshes[moon.id] = mesh;

    if (moon.id === 'titan') {
      const cfg = { color: 0xe0a653, intensity: 0.95, power: 2.7, opacity: 0.52, forwardScatter: 0.5 };
      const atmoMat = createAtmosphereMaterial(cfg);
      const atmo = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), atmoMat);
      atmo.scale.setScalar(moon.visualRadius * 1.1);
      moonGroup.add(atmo);
      atmospheres.push({ mat: atmoMat, anchor: moonGroup, mesh: atmo, baseRadius: moon.visualRadius * 1.1 });
    }

    const hit = createHitTarget(moon.id, Math.max(0.22, moon.visualRadius * 3.4));
    moonGroup.add(hit);
    hitTargets.push(hit);
    labels.push({ id: moon.id, anchor: moonGroup, layer: 0, priority: 3, kind: 'moon' });
    sizes[moon.id] = moon.visualRadius;
  }

  /* ---------------- 1P/Halley — comet + anti-sunward tails ---------------- */
  {
    const rng = mulberry32(1986);
    cometGroup = new THREE.Group();
    cometGroup.name = 'COMET_HALLEY';
    group.add(cometGroup);
    anchors['comet-halley'] = cometGroup;

    cometNucleus = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 1),
      new THREE.MeshStandardMaterial({ color: 0x8b8478, roughness: 1.0, metalness: 0.0 })
    );
    cometGroup.add(cometNucleus);

    cometComa = glowSprite({ color: 0x9fe8ff, size: 2.4, opacity: 0.7 });
    cometGroup.add(cometComa);
    cometComaHalo = glowSprite({ color: 0xffdf9e, size: 5.4, opacity: 0.22 });
    cometGroup.add(cometComaHalo);

    cometTailsRoot = new THREE.Group();
    cometTailsRoot.name = 'COMET_TAILS';
    cometGroup.add(cometTailsRoot);

    const makeTail = (count, material) => {
      const geom = createPointGeometry(count, [
        ['aSeed', 1, (arr, i) => { arr[i] = rng(); }],
        ['aSpeed', 1, (arr, i) => { arr[i] = 0.032 + rng() * 0.07; }],
        ['aSpread', 1, (arr, i) => { arr[i] = 0.35 + rng() * 1.25; }],
        ['aSize', 1, (arr, i) => { arr[i] = 0.55 + rng() * 1.5; }]
      ], rng);
      const points = new THREE.Points(geom, material);
      points.frustumCulled = false;
      points.renderOrder = 5;
      return points;
    };

    cometIonMat = createCometTailMaterial({
      length: 24, spread: 1.15, bend: 0.4,
      colorA: 0x3d9dff, colorB: 0xbfe9ff, opacity: 0.95
    });
    cometDustMat = createCometTailMaterial({
      length: 16, spread: 3.4, bend: -5.2,
      colorA: 0xffc46a, colorB: 0xfff0cc, opacity: 0.78
    });
    const ion = makeTail(1000, cometIonMat);
    ion.name = 'COMET_ION_TAIL';
    const dust = makeTail(760, cometDustMat);
    dust.name = 'COMET_DUST_TAIL';
    cometTailsRoot.add(ion, dust);

    const hit = createHitTarget('comet-halley', 1.5);
    cometGroup.add(hit);
    hitTargets.push(hit);
    labels.push({
      id: 'comet-halley', anchor: cometGroup, layer: 0, priority: 2,
      kind: 'comet', name: '1P/HALLEY'
    });
    sizes['comet-halley'] = 0.7;
    void rng;
  }

  /* ---------------- Orbit lines + habitable zone + grid ---------------- */
  orbitsRoot = new THREE.Group();
  orbitsRoot.name = 'ORBIT_LINES';
  group.add(orbitsRoot);

  for (const planet of PLANETS) {
    const base = sampleOrbit(planet);
    const visualFactor = planet.visualOrbit / planet.semiMajorAU;
    const visual = new Float32Array(base.length);
    const truth = new Float32Array(base.length);
    for (let i = 0; i < base.length; i++) {
      visual[i] = base[i] * visualFactor;
      truth[i] = base[i] * SOLAR_UNITS_PER_AU;
    }
    const geom = new LineGeometry();
    geom.setPositions(visual);
    const line = new Line2(geom, lineMaterial);
    line.name = `ORBIT_${planet.id.toUpperCase()}`;
    line.renderOrder = 1;
    orbitsRoot.add(line);
    orbitLines.push({ line, geom, visual, truth });
  }

  // Halley's inclined, retrograde ellipse — sampled from the real elements.
  {
    const base = sampleOrbitPath('comet-halley', 27510, 300);
    const visual = new Float32Array(base.length);
    const truth = new Float32Array(base.length);
    for (let i = 0; i < base.length; i++) {
      visual[i] = base[i] * COMET_VISUAL_FACTOR;
      truth[i] = base[i] * SOLAR_UNITS_PER_AU;
    }
    const geom = new LineGeometry();
    geom.setPositions(visual);
    const line = new Line2(geom, lineMaterial);
    line.name = 'ORBIT_COMET_HALLEY';
    line.renderOrder = 1;
    orbitsRoot.add(line);
    orbitLines.push({ line, geom, visual, truth });
  }

  habitable = new THREE.Group();
  habitable.name = 'HABITABLE_ZONE';
  const hzInner = 0.95 * SOLAR_UNITS_PER_AU;
  const hzOuter = 1.40 * SOLAR_UNITS_PER_AU;
  const hzMesh = new THREE.Mesh(
    new THREE.RingGeometry(hzInner, hzOuter, 192, 1),
    new THREE.MeshBasicMaterial({
      color: 0x4fae7a, transparent: true, opacity: 0.045,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
    })
  );
  hzMesh.rotation.x = -Math.PI / 2;
  habitable.add(hzMesh);
  const hzIn = circleLine(hzInner, 0x63b58a, 0.18);
  const hzOut = circleLine(hzOuter, 0x63b58a, 0.12);
  habitable.add(hzIn, hzOut);
  habitable.visible = false;
  group.add(habitable);

  grid = new THREE.PolarGridHelper(190, 32, 14, 128, 0x26313d, 0x151c24);
  grid.material.transparent = true;
  grid.material.opacity = 0.30;
  grid.material.depthWrite = false;
  grid.position.y = -0.02;
  grid.visible = false;
  group.add(grid);

  /* ---------------- Main asteroid belt ---------------- */
  belt = createRockField({
    count: 4000, inner: 49, outer: 63, sizeMin: 0.012, sizeMax: 0.09,
    colorA: 0x9b9285, colorB: 0x5c5349, seed: 451
  });
  group.add(belt.group);

  kuiper = createRockField({
    count: 3000, inner: 142, outer: 184, sizeMin: 0.02, sizeMax: 0.16,
    colorA: 0x8ea0ad, colorB: 0x4a5660, seed: 892, variants: 2
  });
  group.add(kuiper.group);

  /* ---------------- Live ISS hooks ---------------- */
  function setLiveISS(iss) {
    const lat = Number(iss?.latitude);
    const lon = Number(iss?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
    liveIss = {
      latitude: lat,
      longitude: lon,
      altitudeKm: Number(iss.altitudeKm) || ISS_ALTITUDE_KM,
      velocityKmh: Number(iss.velocityKmh) || null,
      timestamp: iss.timestamp || null
    };
    issAltitudeFactor = 1 + (liveIss.altitudeKm / EARTH_RADIUS_KM);
    issGroup.visible = true;
    positionIss();
    return true;
  }

  function positionIss() {
    if (!liveIss || !issGroup) return;
    const earthR = sizes.earth || 0.6;
    const lat = liveIss.latitude * DEG;
    const lon = liveIss.longitude * DEG;
    const r = earthR * issAltitudeFactor;
    const cl = Math.cos(lat);
    issGroup.position.set(cl * Math.cos(lon) * r, Math.sin(lat) * r, -cl * Math.sin(lon) * r);
    const markerScale = Math.max(0.008, earthR * 0.022);
    issMarker.scale.setScalar(markerScale);
    issGlow.scale.setScalar(Math.max(0.025, earthR * 0.05));
    if (issTrackRing) issTrackRing.scale.setScalar(earthR * 1.12);
  }

  function getEarthSurfaceNormal(lat, lon, target = new THREE.Vector3()) {
    if (!earthTiltGroup) return null;
    const la = Number(lat) * DEG;
    const lo = Number(lon) * DEG;
    const cl = Math.cos(la);
    target.set(cl * Math.cos(lo), Math.sin(la), -cl * Math.sin(lo));
    (earthSpin || earthTiltGroup).updateWorldMatrix(true, false);
    const quat = (earthSpin || earthTiltGroup).getWorldQuaternion(new THREE.Quaternion());
    return target.applyQuaternion(quat).normalize();
  }

  function getISSWorldPosition(target = new THREE.Vector3()) {
    if (!liveIss || !issGroup) return null;
    issGroup.updateWorldMatrix(true, false);
    return issGroup.getWorldPosition(target);
  }

  /* ---------------- Update ---------------- */
  function update({
    jd = julianDate(), elapsed = 0, camera, scaleMix: mix = 0,
    showOrbits = true, showGrid = false, showHabitable = false, orbitFade = 1
  }) {
    scaleMixState = mix;
    const days = jd - J2000;

    sunMaterial.uniforms.uTime.value = elapsed;
    corona.material.uniforms.uTime.value = elapsed;
    if (camera) corona.quaternion.copy(camera.quaternion);
    sunMesh.rotation.y = (days * 24 / SUN.rotationHours) * TAU;
    for (const mat of prominenceMaterials) mat.uniforms.uTime.value = elapsed;
    prominences.rotation.y = elapsed * 0.0045;

    if (solarWindMat) {
      solarWindMat.uniforms.uTime.value = elapsed;
      solarWindMat.uniforms.uMaxRadius.value = 1320 * (1 - mix) + 1240 * mix;
      const fade = THREE.MathUtils.smoothstep(camera ? camera.position.length() : 100, 900, 420);
      solarWindMat.uniforms.uOpacity.value = 0.72 * (0.35 + 0.65 * fade);
    }

    // Planet heliocentric positions and true/visual interpolation.
    for (const planet of PLANETS) {
      const state = planetState.get(planet.id);
      const p = planetPositionAU(planet.id, jd);
      const factor = planet.visualOrbit / planet.semiMajorAU * (1 - mix) + SOLAR_UNITS_PER_AU * mix;
      VECTOR_RENDER(p, factor, state.body.position);

      const visualR = planet.visualRadius;
      const trueR = TRUE_RADIUS(planet.diameterKm);
      const r = visualR * (1 - mix) + trueR * mix;
      state.mesh.scale.setScalar(r);
      state.mesh.rotation.y = (days * 24 / planet.rotationHours) * TAU;
      sizes[planet.id] = r;

      if (planet.id === 'earth' && earthClouds) {
        earthClouds.scale.setScalar(r * 1.008);
        earthClouds.rotation.y = state.mesh.rotation.y * 1.035 + 0.22;
      }

      if (planet.id === 'earth') {
        for (const entry of auroraMeshes) {
          entry.mesh.scale.setScalar(r * entry.scale);
          entry.mat.uniforms.uTime.value = elapsed;
        }
        if (earthSpin) earthSpin.rotation.y = state.mesh.rotation.y;
        if (issTrackRing) issTrackRing.scale.setScalar(r * 1.12);
        positionIss();
      }

      state.body.updateMatrixWorld();
    }

    // Moons — real periods, compressed visual radii in visual mode.
    for (const moon of MOONS) {
      const parent = planetState.get(moon.parent);
      if (!parent) continue;
      const body = anchors[moon.id];
      const m = moonMeshes[moon.id];
      const visualR = moon.visualRadius;
      const parentPlanet = PLANETS.find((p) => p.id === moon.parent);
      const parentVisualR = parentPlanet?.visualRadius || 1;
      const parentTrueR = TRUE_RADIUS(parentPlanet?.diameterKm || 1) || 0.05;
      const trueSize = Math.max(0.008, TRUE_RADIUS(moon.diameterKm));
      const r = visualR * (1 - mix) + trueSize * mix;
      m.scale.setScalar(r);

      const angle = TAU * ((jd - J2000) / moon.orbitalPeriodDays) + (moon.id.length * 0.71);
      const inc = (moon.inclinationDeg || 0) * Math.PI / 180;
      const visualOrbit = parentVisualR * moon.visualOrbitFactor;
      const trueOrbit = Math.max(
        parentTrueR * 1.55,
        (moon.semiMajorKm / AU_KM) * SOLAR_UNITS_PER_AU
      );
      const orbitR = visualOrbit * (1 - mix) + trueOrbit * mix;
      const local = new THREE.Vector3(
        Math.cos(angle) * orbitR,
        Math.sin(angle) * orbitR * Math.sin(inc),
        Math.sin(angle) * orbitR * Math.cos(inc)
      );
      body.position.copy(parent.body.position).add(local);
      body.rotation.y = angle;
      sizes[moon.id] = r;
    }

    // 1P/Halley — position, activity and dynamic anti-sunward tail vectors.
    {
      const p = planetPositionAU('comet-halley', jd);
      const factor = COMET_VISUAL_FACTOR * (1 - mix) + SOLAR_UNITS_PER_AU * mix;
      VECTOR_RENDER(p, factor, cometGroup.position);
      const sunDistanceAU = Math.max(0.35, p.r);
      // Keep a minimum outgassing signature: at Halley's 2026 aphelion a
      // physically inert nucleus would reduce both tails to a shapeless puff,
      // which defeats the purpose of the instrument view.
      const activity = THREE.MathUtils.clamp(3.4 / (sunDistanceAU + 0.35), 0.55, 2.35);
      const antiSun = cometGroup.position.clone();
      if (antiSun.lengthSq() < 1e-6) antiSun.set(0, 1, 0);
      antiSun.normalize();
      cometTailsRoot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), antiSun);
      const tailScale = 1 - mix * 0.80;
      cometTailsRoot.scale.setScalar(tailScale);
      cometIonMat.uniforms.uTime.value = elapsed;
      cometDustMat.uniforms.uTime.value = elapsed;
      cometIonMat.uniforms.uLength.value = 22 * activity;
      cometIonMat.uniforms.uSpread.value = 1.1 * (0.7 + activity * 0.35);
      cometDustMat.uniforms.uLength.value = 14 * activity;
      cometDustMat.uniforms.uSpread.value = 2.8 * (0.8 + activity * 0.3);
      cometDustMat.uniforms.uBend.value = -0.42 * activity;
      cometIonMat.uniforms.uOpacity.value = 0.35 + activity * 0.32;
      cometDustMat.uniforms.uOpacity.value = 0.20 + activity * 0.30;
      cometComa.material.opacity = 0.16 + activity * 0.34;
      cometComaHalo.material.opacity = 0.05 + activity * 0.12;
      cometComa.scale.setScalar((1.6 + activity * 2.2) * (1 - mix * 0.55));
      cometComaHalo.scale.setScalar((4.2 + activity * 5.0) * (1 - mix * 0.55));
      cometNucleus.rotation.y = elapsed * 0.22;
      sizes['comet-halley'] = Math.max(0.4, 0.32 * (1 - mix) + 0.06 * mix);
      cometGroup.updateMatrixWorld();
    }

    // Earth shader sun direction + atmospheres use world-space vectors.
    const earthState = planetState.get('earth');
    if (earthState && earthMaterial) {
      const sunDir = earthState.body.position.clone().negate().normalize();
      earthMaterial.uniforms.uSunDirection.value.copy(sunDir);
      earthMaterial.uniforms.uTime.value = elapsed;
    }
    for (const atmo of atmospheres) {
      const dir = atmo.anchor.position.clone().negate().normalize();
      atmo.mat.uniforms.uSunDirection.value.copy(dir);
    }

    // Saturn's rings need live sun, planet centre and world radius.
    for (const ring of ringMaterials) {
      const u = ring.mat.uniforms;
      u.uPlanetCenter.value.copy(ring.body.position);
      u.uSunDirection.value.copy(ring.body.position).negate().normalize();
      u.uPlanetRadius.value = sizes.saturn || 1;
      u.uTime.value = elapsed;
    }

    // Orbit curve morph (rebuild only while the 1.2 s interpolation runs).
    const orbitMix = Math.round(mix * 1000) / 1000;
    if (orbitMix !== lastOrbitMix) {
      lastOrbitMix = orbitMix;
      for (const o of orbitLines) {
        const out = new Float32Array(o.visual.length);
        for (let i = 0; i < out.length; i++) out[i] = o.visual[i] * (1 - orbitMix) + o.truth[i] * orbitMix;
        o.geom.setPositions(out);
      }
    }
    orbitsRoot.visible = showOrbits;
    lineMaterial.opacity = 0.07 * THREE.MathUtils.clamp(orbitFade, 0, 1);
    grid.visible = showGrid;
    habitable.visible = showHabitable;

    // Belts drift with simulated time; orbital compression expands with true scale.
    belt.setTime(days);
    kuiper.setTime(days);
    belt.setOrbitScale(1 + mix * (80 / 56 - 1));
    kuiper.setOrbitScale(1 + mix * (1280 / 163 - 1));
    void scaleMixState;
  }

  return {
    group, anchors, labels, hitTargets, lineMaterial, sizes,
    update,
    setResolution(w, h) { lineMaterial.resolution.set(w, h); },
    setLiveISS,
    getEarthSurfaceNormal,
    getISSWorldPosition,
    getEarthPosition(target = new THREE.Vector3()) {
      const body = anchors.earth;
      if (!body) return null;
      body.updateWorldMatrix(true, false);
      return body.getWorldPosition(target);
    },
    getEarthRadius() { return sizes.earth || 0.6; },
    get liveISS() { return liveIss; },
    getRadius(id) { return sizes[id] || 1; },
    planetState, moonMeshes
  };
}
