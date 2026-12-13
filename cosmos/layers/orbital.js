/**
 * SCALE 01 — Earth, Moon, artificial fleet, Apollo archive.
 *
 * Earth's spin is driven by the actual subsolar longitude, so the terminator
 * on screen is the real one. The ISS uses live telemetry when available and
 * a physically scaled fallback propagation otherwise. All satellite models
 * are procedural.
 */
import * as THREE from 'three';
import {
  LUNAR_SITES, solarEphemeris, moonRelativePositionAU, issFallbackGeo
} from '../ephemeris.js';
import {
  createEarthMaterial, createCloudMaterial, createAtmosphereMaterial,
  makeGlow
} from '../shaders.js';
import {
  buildISS, buildHubble, buildJWST, buildGPS, buildVoyager,
  placeOnSphere, createOrbitRing
} from '../satellites.js';
import { label, raDecToRender, tagDoc } from './common.js';
import { makePointsMaterial as pointsMaterial } from '../shaders.js';

const EARTH_R = 1;
const MOON_R = 0.273;
const MOON_DIST = 8.6;
const DEG = Math.PI / 180;

export function createOrbitalLayer({ quality, textures }) {
  const group = new THREE.Group();
  group.name = 'scale-orbital';

  const sunDir = new THREE.Vector3(1, 0, 0);
  const light = new THREE.DirectionalLight(0xfff2df, 2.6);
  light.position.copy(sunDir).multiplyScalar(50);
  group.add(light);
  group.add(new THREE.AmbientLight(0x28384c, 0.6));

  /* ---------------- Earth ---------------- */
  const earthSpin = new THREE.Group();
  group.add(earthSpin);

  const earthMat = createEarthMaterial(textures);
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R, quality.tier.sphereWidth, quality.tier.sphereHeight),
    earthMat
  );
  tagDoc(earth, 'earth');
  earthSpin.add(earth);

  const cloudMat = createCloudMaterial(textures, quality.tier.id === 'LOW' ? 0.4 : 0.52);
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 1.006, Math.max(32, quality.tier.sphereWidth - 8), Math.max(24, quality.tier.sphereHeight - 8)),
    cloudMat
  );
  tagDoc(clouds, 'earth');
  earthSpin.add(clouds);

  const atmoMat = createAtmosphereMaterial({ color: 0x5aa7ff, intensity: 0.9 });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.04, 48, 32), atmoMat);
  tagDoc(atmo, 'earth');
  earthSpin.add(atmo);

  const auroraMat = new THREE.MeshBasicMaterial({
    color: 0x5dffc4, transparent: true, opacity: quality.tier.id === 'LOW' ? 0.1 : 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  for (const pole of [1, -1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.012, 6, 64), auroraMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = pole * 0.963;
    ring.scale.z = 0.55;
    earthSpin.add(ring);
  }

  // Faint atmospheric halo sprite for LOW, where bloom is disabled.
  if (quality.tier.glowSprites) {
    const halo = makeGlow(0x4f9dff, 3.1, 0.16);
    earthSpin.add(halo);
  }

  /* ---------------- Moon and landing pins ---------------- */
  const moonGroup = new THREE.Group();
  group.add(moonGroup);
  const moonMat = new THREE.MeshStandardMaterial({
    map: textures.get('moon'), roughness: 0.96, metalness: 0.0, color: 0xffffff
  });
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_R, quality.tier.sphereWidth, quality.tier.sphereHeight),
    moonMat
  );
  tagDoc(moonMesh, 'moon');
  moonGroup.add(moonMesh);

  const moonOrbit = createOrbitRing(MOON_DIST, { color: 0x7a8ba4, opacity: 0.13, segments: 160 });
  group.add(moonOrbit);

  const sitePins = [];
  const pinMat = new THREE.MeshBasicMaterial({ color: 0xffb35c });
  const pinHitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  for (const site of LUNAR_SITES) {
    const pin = new THREE.Group();
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 10, 8), pinMat);
    pin.add(dot);
    const glow = makeGlow(0xffa94d, 0.075, 0.85);
    pin.add(glow);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), pinHitMat);
    hit.userData.docId = site.id;
    pin.add(hit);
    pin.userData.docId = site.id;
    placeOnSphere(pin, site.lat, site.lon, MOON_R * 1.008);
    moonMesh.add(pin);
    sitePins.push({ site, pin, dot });
  }

  /* ---------------- Artificial fleet ---------------- */
  const fleet = new THREE.Group();
  fleet.name = 'artificial-fleet';
  earthSpin.add(fleet);

  const iss = buildISS();
  iss.scale.setScalar(0.05);
  placeOnSphere(iss, 0, 0, EARTH_R * 1.055);
  fleet.add(iss);

  const hubble = buildHubble();
  hubble.scale.setScalar(0.055);
  placeOnSphere(hubble, 28.5, -95, EARTH_R * 1.085);
  fleet.add(hubble);

  const gps = new THREE.Group();
  const gpsSats = [];
  const gpsCount = 12;
  for (let i = 0; i < gpsCount; i++) {
    const sat = buildGPS();
    sat.scale.setScalar(0.055);
    const plane = Math.floor(i / 3);
    const angle = (i % 3) * (Math.PI * 2 / 3) + plane * 0.6;
    sat.userData.plane = plane;
    sat.userData.angle = angle;
    gpsSats.push(sat);
    gps.add(sat);
  }
  group.add(gps);
  const gpsOrbit = createOrbitRing(2.35, { color: 0x6ea8ff, opacity: 0.1, inclination: 0.96, segments: 180 });
  group.add(gpsOrbit);

  const starlinkCount = quality.particleCount(900);
  const starlinkGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(starlinkCount * 3);
  const sc = new Float32Array(starlinkCount * 3);
  const ss = new Float32Array(starlinkCount);
  const c = new THREE.Color(0x97b8d8);
  for (let i = 0; i < starlinkCount; i++) {
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    const r = 1.33 + Math.random() * 0.12;
    sp[i * 3] = s * Math.cos(theta) * r;
    sp[i * 3 + 1] = u * r;
    sp[i * 3 + 2] = s * Math.sin(theta) * r;
    sc[i * 3] = c.r;
    sc[i * 3 + 1] = c.g;
    sc[i * 3 + 2] = c.b;
    // Screen-space size is multiplied by 240/distance; at orbital range a
    // large value becomes a 20 px blob. Satellites must read as fine points.
    ss[i] = 0.011 + Math.random() * 0.022;
  }
  starlinkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starlinkGeo.setAttribute('aColor', new THREE.BufferAttribute(sc, 3));
  starlinkGeo.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  const starlinkMat = pointsMaterial({ sizeScale: 1.0, opacity: 0.34 });
  const starlink = new THREE.Points(starlinkGeo, starlinkMat);
  starlink.frustumCulled = false;
  group.add(starlink);

  const jwst = new THREE.Group();
  const jwstModel = buildJWST();
  jwstModel.scale.setScalar(0.075);
  jwst.add(jwstModel);
  const jwstHalo = makeGlow(0xffcf8a, 1.1, 0.24);
  jwst.add(jwstHalo);
  group.add(jwst);

  const jwstTrail = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-14, 0, 0)
    ]),
    new THREE.LineDashedMaterial({ color: 0xffc07a, transparent: true, opacity: 0.14, dashSize: 0.35, gapSize: 0.25 })
  );
  jwstTrail.computeLineDistances();
  group.add(jwstTrail);

  const voyagers = [];
  for (const [id, ra, dec, dist] of [
    ['voyager-1', 262.5, 12.3, 54],
    ['voyager-2', 300.2, -52.4, 44]
  ]) {
    const v = buildVoyager(id);
    v.scale.setScalar(0.09);
    raDecToRender(ra, dec, dist, v.position);
    const glow = makeGlow(0x8fc0ff, 0.5, 0.3);
    v.add(glow);
    group.add(v);
    voyagers.push({ id, object: v });
  }

  /* ---------------- Labels ---------------- */
  const labels = [
    label('earth', 'EARTH', 100, new THREE.Vector3(0, 1.35, 0), 'earth'),
    label('moon', 'MOON', 95, new THREE.Vector3(), 'moon'),
    label('iss', 'ISS · LIVE', 82, new THREE.Vector3(), 'iss'),
    label('jwst', 'JWST · L2', 78, new THREE.Vector3(), 'jwst'),
    label('hubble', 'HUBBLE', 68, new THREE.Vector3(), 'hubble'),
    label('gps', 'GPS RING', 44, new THREE.Vector3(), 'gps'),
    label('voyager-1', 'VOYAGER 1', 62, new THREE.Vector3(), 'voyager-1'),
    label('voyager-2', 'VOYAGER 2', 60, new THREE.Vector3(), 'voyager-2')
  ];
  const labelMap = new Map(labels.map((l) => [l.id, l]));

  /* ---------------- Focus ---------------- */
  const worldScratch = new THREE.Vector3();
  const focusTargets = new Map([
    ['earth', { object: earth, radius: 1.3 }],
    ['moon', { object: moonMesh, radius: 0.45 }],
    ['iss', { object: iss, radius: 0.25 }],
    ['hubble', { object: hubble, radius: 0.3 }],
    ['jwst', { object: jwstModel, radius: 1.4 }],
    ['gps', { object: gpsSats[0], radius: 0.6 }],
    ['voyager-1', { object: voyagers[0].object, radius: 0.5 }],
    ['voyager-2', { object: voyagers[1].object, radius: 0.5 }]
  ]);
  for (const site of LUNAR_SITES) {
    const ref = sitePins.find((p) => p.site.id === site.id);
    if (ref) focusTargets.set(site.id, { object: ref.pin, radius: 0.08 });
  }

  const fetchedTelemetry = { at: 0, value: null };
  const moonVec = new THREE.Vector3();
  const issGeo = { latitude: 0, longitude: 0 };

  function update(state) {
    const { date, jd, elapsed, telemetry, camera } = state;
    const sp = solarEphemeris(date);
    const decl = sp.lat * DEG;
    const lon = sp.lon * DEG;
    // The Sun sits on +Z in this scale so the default camera opens on the
    // daylit hemisphere; Earth's spin then puts the true subsolar meridian
    // exactly under the light. Local longitude runs (cos λ, 0, −sin λ), so
    // facing it at +Z needs a −90° − λ turn.
    sunDir.set(0, Math.sin(decl), Math.cos(decl)).normalize();

    earthSpin.rotation.y = -Math.PI / 2 - lon;
    earthMat.uniforms.uSunDir.value.copy(sunDir);
    cloudMat.uniforms.uSunDir.value.copy(sunDir);
    atmoMat.uniforms.uSunDir.value.copy(sunDir);
    light.position.copy(sunDir).multiplyScalar(50);
    clouds.rotation.y = (elapsed * 0.004) % (Math.PI * 2);

    // Moon — real synodic position around Earth.
    const rel = moonRelativePositionAU('moon', jd);
    if (rel) {
      moonVec.set(rel.x, rel.z, -rel.y).normalize().multiplyScalar(MOON_DIST);
      moonGroup.position.copy(moonVec);
      moonMesh.rotation.y = Math.atan2(-moonVec.x, -moonVec.z);
    }
    moonMesh.material.map = textures.get('moon');

    // ISS live or propagated.
    if (telemetry?.iss && state.isRealtime) {
      issGeo.latitude = telemetry.iss.latitude;
      issGeo.longitude = telemetry.iss.longitude;
      fetchedTelemetry.at = telemetry.at || Date.now();
    } else {
      const fallback = issFallbackGeo(date);
      issGeo.latitude = fallback.latitude;
      issGeo.longitude = fallback.longitude;
    }
    placeOnSphere(iss, issGeo.latitude, issGeo.longitude, 1.055);
    if (state.telemetry?.iss && state.isRealtime) {
      const t = telemetry.at || 0;
      labelMap.get('iss').text = Date.now() - t < 180000 ? 'ISS · LIVE' : 'ISS · ORBIT';
    }

    // GPS shell — 12 satellites in six real planes.
    gpsSats.forEach((sat, i) => {
      const plane = sat.userData.plane;
      const angle = sat.userData.angle + (jd / 0.5) * 0.55;
      const inc = 0.96;
      const r = 2.35;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r * Math.cos(inc);
      const y = Math.sin(angle) * r * Math.sin(inc) * (plane % 3 === 0 ? 1 : -1);
      sat.position.set(x, y, z);
      sat.lookAt(0, 0, 0);
      sat.rotateX(Math.PI / 2);
    });
    gps.rotation.y = (state.elapsed * 0.008) % (Math.PI * 2);

    // L2 is directly anti-sunward from Earth.
    jwst.position.copy(sunDir).multiplyScalar(-14);
    jwstModel.rotation.y += 0.0008;
    jwst.lookAt(0, 0, 0);
    jwst.rotateY(Math.PI / 2);
    const trailPos = jwstTrail.geometry.attributes.position;
    trailPos.setXYZ(1, jwst.position.x, jwst.position.y, jwst.position.z);
    trailPos.needsUpdate = true;
    jwstTrail.computeLineDistances();

    starlink.visible = state.showStarlink !== false;
    starlink.rotation.y = state.elapsed * 0.015;

    auroraMat.opacity = (quality.tier.id === 'LOW' ? 0.08 : 0.13) + Math.sin(elapsed * 0.4) * 0.03;

    // Labels.
    labelMap.get('earth').position.set(0, 1.35, 0);
    moonMesh.getWorldPosition(labelMap.get('moon').position);
    labelMap.get('moon').position.y += 0.55;
    iss.getWorldPosition(labelMap.get('iss').position);
    labelMap.get('iss').position.y += 0.22;
    hubble.getWorldPosition(labelMap.get('hubble').position);
    labelMap.get('hubble').position.y += 0.22;
    jwst.getWorldPosition(labelMap.get('jwst').position);
    labelMap.get('jwst').position.y += 0.8;
    gpsSats[0].getWorldPosition(labelMap.get('gps').position);
    gpsSats[0].getWorldPosition(worldScratch);
    voyagers[0].object.getWorldPosition(labelMap.get('voyager-1').position);
    voyagers[1].object.getWorldPosition(labelMap.get('voyager-2').position);

    // Hide satellite labels that would be far off-screen or too tiny.
    if (camera) {
      const dist = camera.position.length();
      labelMap.get('hubble').hidden = dist > 22;
      labelMap.get('gps').hidden = dist > 28;
      labelMap.get('voyager-1').hidden = dist > 90;
      labelMap.get('voyager-2').hidden = dist > 90;
    }
  }

  /** Convert a world-space hit on the Earth sphere to real geographic degrees. */
  function surfacePoint(point) {
    const local = earth.worldToLocal(point.clone());
    const length = local.length() || 1;
    return {
      lat: Math.asin(THREE.MathUtils.clamp(local.y / length, -1, 1)) / DEG,
      lon: Math.atan2(-local.z, local.x) / DEG
    };
  }

  function focus(id) {
    const target = focusTargets.get(id);
    if (target) {
      const p = new THREE.Vector3();
      target.object.getWorldPosition(p);
      return { position: p, radius: target.radius, scale: 'orbital' };
    }
    if (LUNAR_SITES.some((s) => s.id === id)) {
      const site = sitePins.find((s) => s.site.id === id);
      if (site) {
        const p = new THREE.Vector3();
        site.pin.getWorldPosition(p);
        return { position: p, radius: 0.1, scale: 'orbital' };
      }
    }
    return null;
  }

  return { group, update, focus, surfacePoint, labels, scale: 'orbital' };
}
