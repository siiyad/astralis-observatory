/**
 * ASTRALIS — procedural fleet.
 *
 * No downloaded models, no network dependency: the ISS, Hubble, Webb, GPS,
 * Starlink and both Voyagers are built from primitives at boot. Every mesh
 * carries a docId so the raycaster can turn a click into a mission dossier.
 */
import * as THREE from 'three';
import { makeGlow } from './shaders.js';

const palette = {
  panel: 0x1d4f9c,
  panelEdge: 0x8fa8c8,
  truss: 0xb9bdc4,
  gold: 0xd8a94a,
  silver: 0xd7dde4,
  dark: 0x22262d,
  radiator: 0xf2f4f6
};

const mats = new Map();
function mat(color, { metalness = 0.55, roughness = 0.45, emissive = 0 } = {}) {
  const key = `${color}:${metalness}:${roughness}:${emissive}`;
  if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: emissive ? new THREE.Color(emissive) : 0x000000,
    emissiveIntensity: emissive ? 0.5 : 0
  });
  mats.set(key, m);
  return m;
}

function tag(object, id) {
  object.traverse((child) => {
    if (child.isMesh) child.userData.docId = id;
  });
  object.userData.docId = id;
  return object;
}

function panel(width, height, depth = 0.018) {
  const g = new THREE.Group();
  const cell = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat(palette.panel, { metalness: 0.65, roughness: 0.3, emissive: 0x0a1b33 }));
  g.add(cell);
  const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 1.01, height * 0.03, depth * 1.6), mat(palette.panelEdge, { metalness: 0.9, roughness: 0.25 }));
  rib.position.z = 0;
  g.add(rib);
  return g;
}

export function buildISS() {
  const g = new THREE.Group();
  const truss = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.11, 0.11), mat(palette.truss, { metalness: 0.8 }));
  g.add(truss);
  const truss2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.5), mat(palette.truss, { metalness: 0.8 }));
  g.add(truss2);

  for (const x of [-1.45, -0.72, 0.72, 1.45]) {
    for (const z of [-1, 1]) {
      const wing = panel(0.48, 1.2);
      wing.position.set(x, 0, z * 0.55);
      wing.rotation.y = Math.PI / 2;
      g.add(wing);
    }
  }

  const moduleMat = mat(palette.silver, { metalness: 0.6, roughness: 0.4 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 16), moduleMat);
  core.rotation.z = Math.PI / 2;
  g.add(core);
  for (let i = 0; i < 3; i++) {
    const mod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 14), moduleMat);
    mod.rotation.z = Math.PI / 2;
    mod.position.set(-0.25 + i * 0.24, 0, 0.17);
    g.add(mod);
  }
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 14), mat(0xe8e3d6, { metalness: 0.25, roughness: 0.7 }));
  lab.rotation.z = Math.PI / 2;
  lab.position.set(0.2, 0.2, 0);
  g.add(lab);

  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.34), mat(palette.radiator, { metalness: 0.1, roughness: 0.85 }));
  radiator.position.set(0.75, -0.06, 0.3);
  g.add(radiator);

  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 10), mat(palette.gold, { metalness: 0.9, roughness: 0.3 }));
  dock.rotation.z = Math.PI / 2;
  dock.position.set(-0.55, 0, 0);
  g.add(dock);

  const glow = makeGlow(0x88c8ff, 0.42, 0.32);
  g.add(glow);
  return tag(g, 'iss');
}

export function buildHubble() {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.5, 24), mat(0xd9dde2, { metalness: 0.75, roughness: 0.3 }));
  tube.rotation.z = Math.PI / 2;
  g.add(tube);
  const aperture = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 24), mat(0x15181d, { metalness: 0.2, roughness: 0.9 }));
  aperture.rotation.z = Math.PI / 2;
  aperture.position.x = -0.77;
  g.add(aperture);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 24), mat(palette.gold, { metalness: 0.9, roughness: 0.25 }));
  ring.rotation.y = Math.PI / 2;
  ring.position.x = -0.72;
  g.add(ring);
  for (const z of [-1, 1]) {
    const wing = panel(0.85, 0.42);
    wing.position.set(0.05, 0, z * 0.5);
    wing.rotation.x = Math.PI / 2;
    wing.rotation.z = Math.PI / 2;
    g.add(wing);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), mat(palette.silver));
  antenna.position.set(0.2, -0.3, 0.15);
  antenna.rotation.z = 0.6;
  g.add(antenna);
  return tag(g, 'hubble');
}

export function buildJWST() {
  const g = new THREE.Group();

  // 18-segment gold mirror: a center hexagon ringed by two hexagonal bands.
  const mirror = new THREE.Group();
  const hexGeo = new THREE.CircleGeometry(0.27, 6);
  const gold = new THREE.MeshStandardMaterial({
    color: 0xd7a542, metalness: 1, roughness: 0.18,
    emissive: 0x3a2205, emissiveIntensity: 0.35, side: THREE.DoubleSide
  });
  const ringOuter = 0.78;
  let placed = 0;
  for (let ring = 0; ring < 3 && placed < 18; ring++) {
    if (ring === 0) {
      const center = new THREE.Mesh(hexGeo, gold);
      mirror.add(center);
      placed++;
      continue;
    }
    const count = ring * 6;
    for (let i = 0; i < count && placed < 18; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = ringOuter * (ring === 1 ? 0.48 : 0.95);
      const seg = new THREE.Mesh(hexGeo, gold);
      seg.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      seg.rotation.z = a;
      mirror.add(seg);
      placed++;
    }
  }
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = 0.55;
  g.add(mirror);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), mat(palette.dark));
  boom.position.y = 0.05;
  g.add(boom);
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.36), mat(palette.silver, { metalness: 0.7 }));
  bus.position.y = -0.36;
  g.add(bus);

  // Five-layer sunshield as a diamond kite.
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.5);
  shape.lineTo(0.78, 0);
  shape.lineTo(0, -1.5);
  shape.lineTo(-0.78, 0);
  shape.closePath();
  const shieldGeo = new THREE.ShapeGeometry(shape);
  for (let i = 0; i < 5; i++) {
    const layer = new THREE.Mesh(shieldGeo, new THREE.MeshStandardMaterial({
      color: i % 2 ? 0xe7c9a0 : 0xcfae83,
      metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide,
      transparent: i > 0, opacity: 0.92 - i * 0.1
    }));
    layer.rotation.x = -Math.PI / 2;
    layer.rotation.z = Math.PI / 4;
    layer.position.set(0, -0.46 - i * 0.045, 0.02);
    g.add(layer);
  }

  const shieldGlow = makeGlow(0xffd28a, 1.5, 0.18);
  shieldGlow.position.y = -0.3;
  g.add(shieldGlow);

  return tag(g, 'jwst');
}

export function buildGPS() {
  const g = new THREE.Group();
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.34), mat(0xc8ccd2, { metalness: 0.7, roughness: 0.35 }));
  g.add(bus);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 12), mat(palette.gold, { metalness: 0.9, roughness: 0.25 }));
  antenna.position.y = 0.23;
  g.add(antenna);
  for (const x of [-1, 1]) {
    const wing = panel(0.52, 0.28);
    wing.position.set(x * 0.46, 0, 0);
    wing.rotation.y = Math.PI / 2;
    g.add(wing);
  }
  return tag(g, 'gps');
}

export function buildStarlink() {
  const g = new THREE.Group();
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.34), mat(0x9ea4ac, { metalness: 0.65, roughness: 0.4 }));
  g.add(bus);
  const wing = panel(0.6, 0.26);
  wing.position.y = 0.045;
  g.add(wing);
  return tag(g, 'starlink');
}

export function buildVoyager(id = 'voyager-1') {
  const g = new THREE.Group();
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), mat(0xb9b0a2, { metalness: 0.6, roughness: 0.5 }));
  g.add(bus);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshStandardMaterial({
    color: 0xe5e1d6, metalness: 0.25, roughness: 0.7, side: THREE.DoubleSide
  }));
  dish.rotation.x = Math.PI / 2;
  dish.position.y = 0.12;
  g.add(dish);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.9), mat(palette.dark));
  boom.position.z = -0.55;
  g.add(boom);
  for (const x of [-0.09, 0.09, 0.27]) {
    const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), mat(0x2b2b2b, { metalness: 0.4, roughness: 0.8 }));
    rtg.rotation.z = Math.PI / 2;
    rtg.position.set(x, -0.16, 0);
    g.add(rtg);
  }
  const glow = makeGlow(0x9fc7ff, 0.24, 0.18);
  g.add(glow);
  return tag(g, id);
}

const BUILDERS = {
  iss: buildISS,
  hubble: buildHubble,
  jwst: buildJWST,
  gps: buildGPS,
  starlink: buildStarlink,
  'voyager-1': () => buildVoyager('voyager-1'),
  'voyager-2': () => buildVoyager('voyager-2')
};

export function buildSatellite(id) {
  const fn = BUILDERS[id];
  if (!fn) return null;
  return fn();
}

/* ------------------------------------------------------------------ *
 *  Geographic helpers
 * ------------------------------------------------------------------ */
export function latLonToVector3(latDeg, lonDeg, radius, target = new THREE.Vector3()) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  target.set(
    cosLat * Math.cos(lon) * radius,
    Math.sin(lat) * radius,
    -cosLat * Math.sin(lon) * radius
  );
  return target;
}

export function vector3ToLatLon(local, target = {}) {
  const r = Math.max(1e-9, local.length());
  target.lat = THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, local.y / r))));
  target.lon = THREE.MathUtils.radToDeg(Math.atan2(-local.z, local.x));
  return target;
}

export function placeOnSphere(object, latDeg, lonDeg, radius) {
  const normal = latLonToVector3(latDeg, lonDeg, 1);
  object.position.copy(latLonToVector3(latDeg, lonDeg, radius));
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  return object;
}

export function createOrbitRing(radius, { color = 0x62a8ff, opacity = 0.22, inclination = 0, segments = 128, dashed = false } = {}) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const matLine = dashed
    ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.18, gapSize: 0.12 })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const line = new THREE.Line(geo, matLine);
  if (dashed) line.computeLineDistances();
  line.rotation.x = inclination;
  return line;
}

export function createLaunchTrajectory(from, to, color = 0x7fb8ff) {
  const mid = from.clone().add(to).multiplyScalar(0.5);
  mid.multiplyScalar(0.65);
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(64));
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.18 }));
}
