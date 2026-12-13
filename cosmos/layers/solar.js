/**
 * SCALE 02 — the Solar System.
 *
 * Real J2000 orbital elements drive every planet, moon and Halley's Comet.
 * Distances are compressed with a logarithmic map so Mercury and Pluto can
 * share one walkable scene without losing their order. Orbit lines fade out
 * as the camera approaches a world, and Saturn's rings carry an analytical
 * planet-shadow shader.
 */
import * as THREE from 'three';
import {
  PLANETS, MOONS, HALLEY, planetPositionAU, julianDate
} from '../ephemeris.js';
import {
  createSunMaterial, createRingMaterial, createCometTailMaterial,
  makeGlow, GLSL_HEAD
} from '../shaders.js';
import { buildPoints, tagDoc, label } from './common.js';

const DEG = Math.PI / 180;
const ORBIT_SCALE = 30;
const SUN_RADIUS = 7;

export function orbitRadius(au) {
  return ORBIT_SCALE * Math.log2(1 + Math.max(0, au));
}

export function mapAU(p) {
  if (!p) return new THREE.Vector3();
  const r = Math.hypot(p.x, p.y, p.z);
  if (r < 1e-9) return new THREE.Vector3();
  const visual = orbitRadius(r) / r;
  return new THREE.Vector3(p.x * visual, p.z * visual, -p.y * visual);
}

function ringGeometry(inner, outer, segments = 256, radial = 12) {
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
  geo.computeVertexNormals();
  return geo;
}

function sampleOrbit(id, periodDays, segments = 220) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const jd = julianDate() + (i / segments) * periodDays;
    const p = planetPositionAU(id, jd);
    if (p) points.push(mapAU(p));
  }
  return points;
}

export function createSolarLayer({ quality, textures }) {
  const group = new THREE.Group();
  group.name = 'scale-solar';

  group.add(new THREE.AmbientLight(0x7a8ca8, 0.22));
  const sunLight = new THREE.PointLight(0xfff0d2, 3.4, 0, 0);
  sunLight.position.set(0, 0, 0);
  group.add(sunLight);

  /* ---------------- Sun ---------------- */
  const sunMat = createSunMaterial(textures.get('sun'));
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_RADIUS, quality.tier.sphereWidth, quality.tier.sphereHeight),
    sunMat
  );
  tagDoc(sunMesh, 'sun');
  group.add(sunMesh);
  const sunGlowA = makeGlow(0xff9b3f, 34, 0.55);
  group.add(sunGlowA);
  const sunGlowB = makeGlow(0xffd28c, 68, 0.22);
  group.add(sunGlowB);

  const prominenceMat = new THREE.MeshBasicMaterial({
    color: 0xff7a2a, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  for (let i = 0; i < (quality.tier.id === 'LOW' ? 3 : 6); i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(SUN_RADIUS * (1.02 + i * 0.035), 0.11 + i * 0.015, 6, 40, Math.PI * (0.4 + Math.random() * 0.8)),
      prominenceMat
    );
    arc.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    arc.position.set(0, (Math.random() - 0.5) * 4, 0);
    group.add(arc);
  }

  // Solar wind — radial in the vertex shader, never whiteout.
  const windCount = quality.particleCount(1400);
  const windGeo = new THREE.BufferGeometry();
  const wPos = new Float32Array(windCount * 3);
  const wDir = new Float32Array(windCount * 3);
  const wCol = new Float32Array(windCount * 3);
  const wSize = new Float32Array(windCount);
  const wSpeed = new Float32Array(windCount);
  for (let i = 0; i < windCount; i++) {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const dir = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
    wPos[i * 3] = dir.x * SUN_RADIUS * 1.05;
    wPos[i * 3 + 1] = dir.y * SUN_RADIUS * 1.05;
    wPos[i * 3 + 2] = dir.z * SUN_RADIUS * 1.05;
    wDir[i * 3] = dir.x;
    wDir[i * 3 + 1] = dir.y;
    wDir[i * 3 + 2] = dir.z;
    wCol[i * 3] = 1.0;
    wCol[i * 3 + 1] = 0.68 + Math.random() * 0.2;
    wCol[i * 3 + 2] = 0.34 + Math.random() * 0.2;
    wSize[i] = 0.5 + Math.random() * 1.3;
    wSpeed[i] = 2.2 + Math.random() * 3.6;
  }
  windGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  windGeo.setAttribute('aDir', new THREE.BufferAttribute(wDir, 3));
  windGeo.setAttribute('aColor', new THREE.BufferAttribute(wCol, 3));
  windGeo.setAttribute('aSize', new THREE.BufferAttribute(wSize, 1));
  windGeo.setAttribute('aSpeed', new THREE.BufferAttribute(wSpeed, 1));
  const windMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: `
      attribute vec3 aDir;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec3 p = position + aDir * mod(uTime * aSpeed, 52.0);
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.001);
        float travel = length(p);
        gl_PointSize = clamp(aSize * uPixelRatio * (220.0 / dist), 1.0, 22.0);
        vFade = smoothstep(0.5, 2.0, dist) * (1.0 - smoothstep(22.0, 52.0, travel));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vFade;
      ${GLSL_HEAD}
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float r2 = dot(c, c);
        if (r2 > 0.25) discard;
        float alpha = smoothstep(0.25, 0.0, r2) * vFade * 0.75;
        gl_FragColor = vec4(clampRGB(vColor), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const solarWind = new THREE.Points(windGeo, windMat);
  solarWind.frustumCulled = false;
  group.add(solarWind);

  /* ---------------- Planets ---------------- */
  const planets = new Map();
  const orbitLines = [];
  const labels = [
    label('sun', 'SUN', 100, new THREE.Vector3(0, SUN_RADIUS + 3, 0), 'sun'),
    label('comet-halley', '1P/HALLEY', 40, new THREE.Vector3(), 'comet-halley')
  ];

  const moonLabels = new Set(['ganymede', 'europa', 'titan', 'enceladus', 'triton', 'phobos']);

  for (const planet of PLANETS) {
    const pivot = new THREE.Group();
    pivot.name = planet.id;
    group.add(pivot);

    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = (planet.axialTiltDeg || 0) * DEG;
    pivot.add(tiltGroup);

    const material = new THREE.MeshStandardMaterial({
      map: planet.texture ? textures.get(planet.texture) : null,
      color: planet.texture ? 0xffffff : planet.tint || 0xaaaaaa,
      roughness: 0.88,
      metalness: 0.02
    });
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(planet.visualRadius, quality.tier.sphereWidth, quality.tier.sphereHeight),
      material
    );
    tagDoc(mesh, planet.id);
    tiltGroup.add(mesh);

    let ring = null;
    if (planet.rings) {
      const ringMat = createRingMaterial(textures.get('saturn-ring'));
      ringMat.uniforms.uPlanetRadius.value = planet.visualRadius;
      ringMat.uniforms.uPlanetCenter.value = new THREE.Vector3();
      ring = new THREE.Mesh(
        ringGeometry(planet.visualRadius * 1.35, planet.visualRadius * 2.35, quality.tier.id === 'LOW' ? 128 : 256, 10),
        ringMat
      );
      tiltGroup.add(ring);
    }

    const moons = [];
    for (const moon of MOONS.filter((m) => m.parent === planet.id)) {
      const moonPivot = new THREE.Group();
      pivot.add(moonPivot);
      const moonMat = new THREE.MeshStandardMaterial({
        map: moon.texture ? textures.get(moon.texture) : null,
        color: moon.texture ? 0xffffff : moon.tint || 0xbfb8ae,
        roughness: 0.95,
        metalness: 0
      });
      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.045, moon.visualRadius), quality.tier.id === 'LOW' ? 20 : 32, quality.tier.id === 'LOW' ? 14 : 24),
        moonMat
      );
      tagDoc(moonMesh, moon.id);
      moonPivot.add(moonMesh);
      const orbit = moon.orbitFactor
        ? planet.visualRadius * moon.orbitFactor + 0.15
        : planet.visualRadius * 2.4 + 0.15;
      moons.push({ data: moon, pivot: moonPivot, mesh: moonMesh, orbit, phase: moon.id.charCodeAt(0) * 0.7 });
      if (moonLabels.has(moon.id)) {
        labels.push(label(moon.id, moon.name.toUpperCase(), 38, new THREE.Vector3(), moon.id));
      }
    }

    // Real sampled orbit line.
    const orbitColor = new THREE.Color(planet.tint || 0x6b84a8).lerp(new THREE.Color(0x7e97b8), 0.5);
    const orbitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(sampleOrbit(planet.id, planet.orbitalPeriodDays, quality.tier.id === 'LOW' ? 100 : 220)),
      new THREE.LineBasicMaterial({ color: orbitColor, transparent: true, opacity: 0.2 })
    );
    group.add(orbitLine);
    orbitLines.push({ id: planet.id, line: orbitLine, baseOpacity: 0.2 });

    labels.push(label(planet.id, planet.name.toUpperCase(), planet.id === 'earth' ? 98 : 80, new THREE.Vector3(), planet.id));
    planets.set(planet.id, { data: planet, pivot, mesh, tiltGroup, ring, moons, orbitLine, worldPos: new THREE.Vector3() });
  }

  /* ---------------- Belts ---------------- */
  const asteroidColor = new THREE.Color(0x8b7d6b);
  const asteroidCount = quality.particleCount(2600);
  const asteroids = buildPoints(asteroidCount, (i, pos, color) => {
    const au = 2.1 + Math.pow(Math.random(), 0.65) * 1.25;
    const a = Math.random() * Math.PI * 2;
    const r = orbitRadius(au);
    pos.set(Math.cos(a) * r, (Math.random() - 0.5) * (1.6 + au), Math.sin(a) * r);
    color.copy(asteroidColor).offsetHSL(0, 0, (Math.random() - 0.5) * 0.25);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.45 + Math.random() * 1.4 };
  }, { sizeScale: 0.9, opacity: 0.9 });
  group.add(asteroids);

  const kuiperCount = quality.particleCount(2200);
  const kuiper = buildPoints(kuiperCount, (i, pos, color) => {
    const au = 30 + Math.pow(Math.random(), 0.7) * 20;
    const a = Math.random() * Math.PI * 2;
    const r = orbitRadius(au);
    pos.set(Math.cos(a) * r, (Math.random() - 0.5) * 10, Math.sin(a) * r);
    color.setHSL(0.58 + Math.random() * 0.08, 0.18, 0.55);
    return { x: pos.x, y: pos.y, z: pos.z, size: 0.35 + Math.random() * 0.9 };
  }, { sizeScale: 0.8, opacity: 0.62 });
  group.add(kuiper);

  /* ---------------- Halley ---------------- */
  const comet = new THREE.Group();
  const cometNucleus = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.35, 1),
    new THREE.MeshStandardMaterial({ color: 0xb9c2c9, roughness: 0.95, flatShading: true })
  );
  tagDoc(cometNucleus, 'comet-halley');
  comet.add(cometNucleus);
  comet.add(makeGlow(0xa9d8ff, 1.6, 0.55));
  const cometTail = new THREE.Group();
  const ionTail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 1.05, 13, 16, 1, true),
    createCometTailMaterial(0x7fb9ff, 0.5)
  );
  ionTail.geometry.translate(0, -6.5, 0);
  cometTail.add(ionTail);
  const dustTail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 1.9, 8.5, 16, 1, true),
    createCometTailMaterial(0xffb56a, 0.34)
  );
  dustTail.geometry.translate(0, -4.25, 0);
  dustTail.rotation.x = 0.35;
  cometTail.add(dustTail);
  comet.add(cometTail);
  group.add(comet);
  const cometOrbit = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(sampleOrbit('comet-halley', HALLEY.orbitalPeriodDays, 260)),
    new THREE.LineBasicMaterial({ color: 0x7f9fca, transparent: true, opacity: 0.16 })
  );
  group.add(cometOrbit);

  const sunLabel = labels[0];
  const cometLabel = labels[1];
  const focusTargets = new Map();
  focusTargets.set('sun', { object: sunMesh, radius: SUN_RADIUS });
  focusTargets.set('comet-halley', { object: comet, radius: 1 });
  for (const [id, p] of planets) {
    focusTargets.set(id, { object: p.mesh, radius: p.data.visualRadius });
    for (const moon of p.moons) focusTargets.set(moon.data.id, { object: moon.mesh, radius: Math.max(0.08, moon.data.visualRadius) });
  }

  const labelMap = new Map(labels.map((l) => [l.id, l]));
  const temp = new THREE.Vector3();
  const sunWorld = new THREE.Vector3();
  const antiSun = new THREE.Vector3();

  function update(state) {
    const { jd, date, elapsed, camera } = state;

    sunMat.uniforms.uTime.value = elapsed * 0.4;
    windMat.uniforms.uTime.value = elapsed * 0.75;
    sunMesh.rotation.y = (jd % 27) * 0.17;
    const pulse = 1 + Math.sin(elapsed * 0.25) * 0.018;
    sunGlowA.scale.setScalar(34 * pulse);
    sunGlowB.scale.setScalar(68 * pulse);

    for (const [id, p] of planets) {
      const au = planetPositionAU(id, jd);
      if (!au) continue;
      p.pivot.position.copy(mapAU(au));
      p.worldPos.copy(p.pivot.position);
      const spin = (jd * 86400 / ((p.data.rotationHours || 24) * 3600)) * Math.PI * 2;
      p.mesh.rotation.y = Number.isFinite(spin) ? spin % (Math.PI * 2) : 0;

      for (const moon of p.moons) {
        const period = Math.abs(moon.data.orbitalPeriodDays) || 1;
        const sign = moon.data.orbitalPeriodDays < 0 ? -1 : 1;
        const angle = sign * (jd / period) * Math.PI * 2 + moon.phase;
        const inc = (moon.data.inclinationDeg || 0) * DEG * 0.6;
        moon.pivot.position.set(
          Math.cos(angle) * moon.orbit,
          Math.sin(angle) * moon.orbit * Math.sin(inc),
          Math.sin(angle) * moon.orbit * Math.cos(inc)
        );
        moon.mesh.rotation.y = angle;
      }

      if (p.ring) {
        p.ring.material.uniforms.uPlanetCenter.value.copy(p.pivot.position);
        antiSun.copy(p.pivot.position).multiplyScalar(-1);
        if (antiSun.lengthSq() < 1e-6) antiSun.set(1, 0, 0);
        p.ring.material.uniforms.uSunDir.value.copy(antiSun.normalize());
      }

      // Orbit lines dissolve as the camera closes in on a planet.
      if (camera) {
        const dist = camera.position.distanceTo(p.pivot.position);
        const near = Math.max(1, p.data.visualRadius * 5);
        const far = Math.max(4, p.data.visualRadius * 20);
        const fade = THREE.MathUtils.smoothstep(dist, near, far);
        p.orbitLine.material.opacity = 0.2 * fade;
        p.orbitLine.visible = fade > 0.01;
      }

      const pl = labelMap.get(id);
      if (pl) {
        pl.position.copy(p.pivot.position);
        pl.position.y += p.data.visualRadius + 1.4;
      }
      for (const moon of p.moons) {
        const ml = labelMap.get(moon.data.id);
        if (ml) {
          moon.mesh.getWorldPosition(ml.position);
          ml.position.y += Math.max(0.35, moon.data.visualRadius + 0.4);
        }
      }
    }

    // Halley
    const h = planetPositionAU('comet-halley', jd);
    if (h) {
      comet.position.copy(mapAU(h));
      antiSun.copy(comet.position).multiplyScalar(-1).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), antiSun);
      cometTail.quaternion.copy(q);
      const activity = THREE.MathUtils.clamp(1.6 / Math.max(0.4, h.r), 0.2, 1.6);
      cometTail.scale.setScalar(activity);
      cometTail.visible = activity > 0.22;
      cometLabel.position.copy(comet.position);
      cometLabel.position.y += 1.0;
    }

    sunWorld.set(0, 0, 0);
    sunLabel.position.set(0, SUN_RADIUS + 3.2, 0);
    if (camera) {
      sunLabel.hidden = camera.position.length() > 340;
    }
  }

  function focus(id) {
    const target = focusTargets.get(id);
    if (target) {
      const p = new THREE.Vector3();
      target.object.getWorldPosition(p);
      return { position: p, radius: target.radius, scale: 'solar' };
    }
    return null;
  }

  return { group, update, focus, labels, scale: 'solar' };
}
