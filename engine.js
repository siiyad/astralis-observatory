/**
 * ASTRALIS — rendering engine, camera orchestration and instrument actions.
 * WebGL2 + ACESfilmic + UnrealBloom, logarithmic depth, real-time J2000
 * ephemeris clock, tracking orbit rig, distance ruler, audio and 4K capture.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Cosmos } from './cosmos-layers.js';
import { CameraRig, CAMERA_PRESETS } from './engine/camera-rig.js';
import { CosmicAudio } from './engine/audio.js';
import { LabelLayer } from './engine/labels.js';
import {
  OBJECT_MAP, AU_KM, LY_KM, julianDate, dateFromJulian,
  distanceKm, scaleLayerFor
} from './ephemeris.js';
import { glowSprite } from './cosmos/common.js';

/* 8K equirectangular maps decode to ~128 MiB each in VRAM (plus mipmaps).
 * Six of them exhausted mid-range GPUs and caused CONTEXT_LOST_WEBGL, which
 * Chrome composites as a white radial blob until the page reloads. Capping
 * every texture at 4K cuts the resident set by roughly 75% with no visible
 * loss: the closest Earth view renders the globe ~250 px wide. */
const MAX_TEXTURE_EDGE = 4096;

const TEXTURE_DEFS = [
  { name: '4k_stars_milky_way.jpg', srgb: true },
  { name: '8k_sun.jpg', srgb: true },
  { name: '4k_mercury.jpg', srgb: true },
  { name: '4k_venus_atmosphere.jpg', srgb: true },
  { name: '4k_earth_daymap.jpg', srgb: true },
  { name: '4k_earth_nightmap.jpg', srgb: true },

  { name: '8k_earth_nightmap.jpg', srgb: true },
  { name: '8k_earth_clouds.jpg', srgb: true },
  { name: 'earth_normal_2048.jpg', srgb: false },
  { name: 'earth_specular_2048.jpg', srgb: false },
  { name: '4k_moon.jpg', srgb: true },
  { name: '4k_mars.jpg', srgb: true },
  { name: '8k_jupiter.jpg', srgb: true },
  { name: '8k_saturn.jpg', srgb: true },
  { name: '8k_saturn_ring_alpha.png', srgb: true },
  { name: '2k_uranus.jpg', srgb: true },
  { name: '2k_neptune.jpg', srgb: true }
];

function fitTextureImage(image, maxEdge = MAX_TEXTURE_EDGE) {
  const w = image?.width || image?.naturalWidth || 0;
  const h = image?.height || image?.naturalHeight || 0;
  if (!w || !h || Math.max(w, h) <= maxEdge) return image;
  const ratio = maxEdge / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const C = 299792.458;
const FOCUS_RADIUS = {
  sun: 40, mercury: 2.2, venus: 2.6, earth: 4.4, mars: 2.8,
  jupiter: 9, saturn: 8, uranus: 5, neptune: 5, pluto: 2.2,
  moon: 1.5, phobos: 0.6, io: 1.0, europa: 0.9, ganymede: 1.2,
  titan: 1.1, enceladus: 0.7,
  // Halley's ion tail runs well past the nucleus; frame the tail, not the rock.
  'comet-halley': 16,
  // Frame the 6.2-unit accretion disk with room for the photon ring.
  'sgr-a': 34
};

const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export class AstralisEngine {
  constructor({ canvas, labelLayer, callbacks = {} }) {
    this.canvas = canvas;
    this.labelContainer = labelLayer;
    this.callbacks = callbacks;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.composer = null;
    this.cosmos = null;
    this.audio = new CosmicAudio();
    this.textures = new Map();

    this.jd = julianDate(new Date());
    this.paused = false;
    this.timeRate = 1 / 86400; // real-time
    this.elapsed = 0;
    this.lastFrame = 0;
    this.fps = 60;
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.renderScale = 1;
    this.qualityClock = 0;

    this.activeScale = 0;
    this.selectedId = null;
    this.measureMode = false;
    this.measure = { a: null, b: null };
    this.trueScale = false;
    this.trueScaleMix = 0;
    this.showOrbits = true;
    this.showHabitable = false;
    this.showGrid = false;
    this.labelsEnabled = true;
    this.labelDensity = 'high';
    this.capturing = false;
    this.started = false;

    this._vec = new THREE.Vector3();
    this._vec2 = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._tempColor = new THREE.Color();

    this.animate = this.animate.bind(this);
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
  }

  /* ================================================================ *
   *  Boot
   * ================================================================ */
  async init(onProgress = () => {}) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false
    });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio * this.renderScale);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Exposure above 1.0 pushed the Sun and city lights past the bloom
    // threshold; 1.0 keeps Earth crisp against a deep, near-black sky.
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x02040a, 1);

    // A lost GPU context is not a shader bug, but Chrome leaves the canvas
    // showing a white radial smear. Trap it, stop the render loop and surface
    // a dark, readable recovery state instead of the whiteout.
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.contextLost = true;
      this.started = false;
      if (this.callbacks.onContextLost) this.callbacks.onContextLost();
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = true;
      window.location.reload();
    }, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(
      42, window.innerWidth / window.innerHeight, 0.01, 1.0e7
    );
    this.camera.position.set(0, 20, 60);
    this.scene.add(this.camera);

    this.composer = new EffectComposer(this.renderer);
    if (this.composer.setPixelRatio) this.composer.setPixelRatio(this.pixelRatio);
    this.renderPass = new RenderPass(this.scene, this.camera);
    // Strength/radius/threshold: only genuine HDR highlights (Sun, beacons)
    // bloom; the diffuse scene stays below 0.92 so a single frame cannot be
    // washed out by additive particle overdraw.
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.35, 0.92
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    onProgress(2, 'Initialising WebGL2 context');
    await this.loadTextures(onProgress);
    onProgress(92, 'Compiling shaders and assembling the observable universe');

    this.cosmos = new Cosmos({
      scene: this.scene, textures: this.textures, pixelRatio: this.pixelRatio
    });

    this.labelLayer = new LabelLayer(this.labelContainer, {
      onSelect: (id) => this.focusObject(id)
    });
    this.labelLayer.build(this.cosmos.labels);
    this.cosmos.setResolution(window.innerWidth * this.pixelRatio, window.innerHeight * this.pixelRatio);

    this.createMeasureRig();
    this.createStarStreaks();

    this.rig = new CameraRig({
      camera: this.camera,
      domElement: this.canvas,
      getAnchorWorld: (id) => this.cosmos.getWorldPosition(id, this._vec),
      onPick: (x, y) => this.pickAt(x, y),
      onScaleStep: (dir) => {
        const n = this.activeScale + dir;
        if (n >= 0 && n <= 3) this.setScale(n);
      },
      onModeChange: (mode) => {
        const m = mode === 'free-fly' ? 'FREE-FLY' : 'ORBIT';
        if (this.callbacks.onModeChange) this.callbacks.onModeChange(m);
        this.audio.tick(mode === 'free-fly' ? 1720 : 1180, 0.03);
      },
      onFocusChange: (id) => { this.trackedId = id; }
    });

    this.cosmos.update({
      dt: 0, elapsed: 0, jd: this.jd, camera: this.camera,
      scaleMix: 0, showOrbits: true, showGrid: false, showHabitable: false
    });
    this.applyInitialView();
    this.resize();
    this.started = true;
    this.lastFrame = performance.now();
    requestAnimationFrame(this.animate);

    onProgress(100, 'Observatory online');
    if (this.callbacks.onScaleChange) this.callbacks.onScaleChange(0);
    if (this.callbacks.onReady) this.callbacks.onReady();
    return this;
  }

  async loadTextures(onProgress) {
    const loader = new THREE.TextureLoader();
    const total = TEXTURE_DEFS.length;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    for (let i = 0; i < total; i++) {
      const def = TEXTURE_DEFS[i];
      const pct = 4 + (i / total) * 86;
      onProgress(pct, `Streaming ${def.name}  ·  ${i + 1}/${total}`);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => {
        loader.load(
          `./textures/${def.name}`,
          (texture) => {
            const source = texture.image;
            const fitted = fitTextureImage(source);
            if (fitted !== source) {
              texture.image = fitted;
              texture.needsUpdate = true;
            }
            texture.colorSpace = def.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            texture.anisotropy = maxAniso;
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = true;
            this.textures.set(def.name, texture);
            resolve();
          },
          (xhr) => {
            if (xhr.total) {
              const frac = Math.min(1, xhr.loaded / xhr.total);
              onProgress(4 + ((i + frac) / total) * 86, `Streaming ${def.name}  ·  ${Math.round(frac * 100)}%`);
            }
          },
          (err) => {
            console.warn(`[ASTRALIS] texture unavailable: ${def.name}`, err);
            resolve();
          }
        );
      });
      onProgress(4 + ((i + 1) / total) * 86, `${def.name} resident`);
    }
  }

  applyInitialView() {
    const earth = this.cosmos.getWorldPosition('earth', this._vec2);
    if (!earth) return;
    const sunDir = earth.clone().negate().normalize(); // Earth → Sun
    const anti = sunDir.clone().negate();             // Sun → Earth
    const offsetDir = anti.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.88).normalize();
    offsetDir.y += 0.34;
    offsetDir.normalize();
    const radius = 4.6;
    this.rig.setLayer(0);
    this.rig.trackedId = 'earth';
    this.rig.baseTarget.copy(earth);
    this.rig.panOffset.set(0, 0, 0);
    this.rig.radius = radius;
    this.rig.targetRadius = radius;
    this.rig.theta = Math.atan2(offsetDir.x, offsetDir.z);
    this.rig.phi = Math.acos(Math.max(-1, Math.min(1, offsetDir.y)));
    this.rig.update(0.016, 0);
    this.selectObject('earth', { focus: false, silent: true });
  }

  /* ================================================================ *
   *  Textures / environment / post
   * ================================================================ */
  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pr = this.pixelRatio * this.renderScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      if (this.composer.setPixelRatio) this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) this.bloomPass.setSize(w, h);
    if (this.cosmos) this.cosmos.setResolution(w * pr, h * pr);
  }

  /**
   * Dynamic resolution governor. Trading fill rate for frame rate beats
   * dropping frames on a thermally limited laptop GPU, and the step is small
   * enough that the loss of sharpness is not perceptible while moving.
   */
  setRenderScale(scale) {
    const next = Math.round(THREE.MathUtils.clamp(scale, 0.68, 1) * 100) / 100;
    if (Math.abs(next - this.renderScale) < 0.015) return;
    this.renderScale = next;
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = this.pixelRatio * next;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, true);
    if (this.composer) {
      if (this.composer.setPixelRatio) this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.cosmos) this.cosmos.setResolution(w * pr, h * pr);
  }

  setExposure(value) {
    this.renderer.toneMappingExposure = value;
  }

  setBloom(value) {
    this.bloomPass.strength = value;
  }

  /* ================================================================ *
   *  Scale changes & selection
   * ================================================================ */
  setScale(index, { silent = false } = {}) {
    const i = Math.max(0, Math.min(3, index));
    if (i === this.activeScale && silent) return;
    this.activeScale = i;
    this.cosmos.setActiveLayer(i);
    this.rig.setLayer(i);
    this.audio.setScale(i);
    if (!silent) {
      const sel = this.selectedId;
      if (sel && this.cosmos.getLayerIndexFor(sel) !== i) {
        this.selectedId = null;
        this.measure.a = null;
        this.measure.b = null;
        if (this.callbacks.onSelect) this.callbacks.onSelect(null);
        if (this.callbacks.onMeasure) this.callbacks.onMeasure(null, { a: null, b: null });
      }
      this.audio.tick(1560, 0.026);
      if (this.callbacks.onScaleChange) this.callbacks.onScaleChange(i);
    }
  }

  focusObject(id, { silent = false } = {}) {
    const obj = OBJECT_MAP.get(id);
    if (!obj) return false;
    const targetLayer = this.cosmos.getLayerIndexFor(id);
    if (this.measureMode && targetLayer === this.activeScale) {
      this.selectObject(id, { focus: false, silent });
      this.setMeasurePoint(id);
      return true;
    }
    if (targetLayer !== this.activeScale) {
      this.setScale(targetLayer, { silent: true });
      if (this.callbacks.onScaleChange) this.callbacks.onScaleChange(targetLayer);
    }
    this.selectObject(id, { focus: true, silent });
    return true;
  }

  selectObject(id, { focus = false, silent = false } = {}) {
    if (id && !OBJECT_MAP.get(id)) return;
    this.selectedId = id;
    if (!silent && this.callbacks.onSelect) this.callbacks.onSelect(id);
    if (!focus || !id) return;
    const world = this.cosmos.getWorldPosition(id, this._vec);
    if (!world) return;
    const layer = this.cosmos.getLayerIndexFor(id);
    const obj = OBJECT_MAP.get(id);
    let radius = FOCUS_RADIUS[id];
    if (!radius) {
      const bodyRadius = this.cosmos.getRadius(id);
      if (layer === 0) radius = Math.max(bodyRadius * 6, 1.2);
      else if (layer === 1) {
        radius = obj.type === 'nebula'
          ? Math.max(12, bodyRadius * 8)
          : obj.type === 'star' ? 2.6 : 4;
      }
      else if (layer === 2) radius = id === 'milky-way' ? 130 : 14;
      else radius = 34;
    }
    if (this.rig.mode === 'orbit') {
      this.rig.focusOn(id, world, radius);
      this.trackedId = id;
    } else {
      this.rig.focusOn(id, world, Math.max(radius, 2));
    }
    this.audio.tick(1320, 0.022);
  }

  clearSelection() {
    this.selectedId = null;
    this.rig.clearFocus();
    if (this.callbacks.onSelect) this.callbacks.onSelect(null);
  }

  setTracking(on) {
    if (on && this.selectedId) {
      const world = this.cosmos.getWorldPosition(this.selectedId, this._vec);
      if (world) {
        this.rig.trackedId = this.selectedId;
        this.rig.baseTarget.copy(world);
        this.trackedId = this.selectedId;
        this.rig.panOffset.set(0, 0, 0);
      }
    } else {
      this.rig.setTracked(null);
      this.trackedId = null;
    }
  }

  get isTracking() { return Boolean(this.rig?.trackedId); }

  setLiveISS(iss) {
    const applied = this.cosmos ? this.cosmos.setLiveISS(iss) : false;
    if (applied && this.callbacks.onISS) this.callbacks.onISS(this.cosmos.getISSWorldPosition());
    return applied;
  }

  /**
   * Cinematic jump from any scale onto the live ISS marker: switch to the
   * Solar layer, then frame the station from just outside its orbital shell
   * with Earth filling the background.
   */
  locateISS() {
    if (!this.cosmos) return false;
    const world = this.cosmos.getISSWorldPosition(this._vec);
    if (!world) return false;
    if (this.activeScale !== 0) {
      this.setScale(0, { silent: true });
      if (this.callbacks.onScaleChange) this.callbacks.onScaleChange(0);
    }
    const earth = this.cosmos.getWorldPosition('earth', this._vec2);
    if (!earth) return false;
    const normal = world.clone().sub(earth).normalize();
    if (this.rig.mode !== 'orbit') this.setMode('orbit');
    // Hold the station slightly outward along its own surface normal so Earth
    // fills the frame behind it instead of sliding off to one limb.
    const radius = 1.7;
    this.rig.focusOn('iss', world, radius);
    // A jump should land immediately, not glide for several seconds.
    this.rig.radius = radius;
    this.rig.targetRadius = radius;
    this.rig.theta = Math.atan2(normal.x, normal.z);
    this.rig.phi = Math.acos(THREE.MathUtils.clamp(normal.y, -0.995, 0.995));
    this.rig.target.copy(world);
    this.rig.update(0.016, 0);
    this.audio.tick(1980, 0.03);
    return true;
  }

  resetCamera() {
    this.rig.resetView();
    this.audio.tick(980, 0.03);
  }

  setMode(mode) {
    this.rig.setMode(mode);
  }

  /* ================================================================ *
   *  Rendering
   * ================================================================ */
  animate(now) {
    if (!this.started || this.contextLost) return;
    requestAnimationFrame(this.animate);
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.06, Math.max(0.0001, rawDt));
    this.elapsed += dt;

    // Clamp the instantaneous reading to the 144 Hz design ceiling. Occluded
    // tabs can run rAF back-to-back and report four-digit FPS, which reads as
    // instrument noise rather than useful telemetry.
    const instFps = Math.min(144, 1 / Math.max(dt, 1 / 144));
    this.fps = this.fps * 0.92 + instFps * 0.08;

    // Hold the frame budget first: step the internal resolution down only
    // after a full two-second window below 54 fps, and recover it slowly once
    // there is comfortable headroom again.
    this.qualityClock += dt;
    if (this.qualityClock >= 2 && !this.capturing) {
      this.qualityClock = 0;
      if (this.fps < 54 && this.renderScale > 0.68) {
        this.setRenderScale(this.renderScale - 0.08);
      } else if (this.fps > 74 && this.renderScale < 1) {
        this.setRenderScale(this.renderScale + 0.04);
      }
    }

    if (!this.paused) this.jd += dt * this.timeRate;

    const targetMix = this.trueScale ? 1 : 0;
    const dm = targetMix - this.trueScaleMix;
    const step = Math.min(1, dt / 1.2);
    this.trueScaleMix += Math.sign(dm) * Math.min(Math.abs(dm), step * 1.05);

    // Orbital paths dissolve as the observer dives inside three radii of the
    // locked body, then return as the camera pulls back out.
    let orbitFade = 1;
    if (this.selectedId && this.activeScale === 0) {
      const focusWorld = this.cosmos.getWorldPosition(this.selectedId, this._vec);
      if (focusWorld) {
        const focusRadius = Math.max(0.2, this.cosmos.getRadius(this.selectedId));
        const cameraDistance = this.camera.position.distanceTo(focusWorld);
        orbitFade = THREE.MathUtils.smoothstep(cameraDistance, focusRadius * 3, focusRadius * 6);
      }
    }

    this.cosmos.update({
      dt, elapsed: this.elapsed, jd: this.jd, camera: this.camera,
      scaleMix: this.trueScaleMix,
      showOrbits: this.showOrbits,
      showGrid: this.showGrid,
      showHabitable: this.showHabitable && this.activeScale === 0,
      orbitFade
    });
    this.rig.update(dt, this.elapsed);
    this.labelLayer.update(this.camera, this.activeScale);
    this.updateMeasureRig();
    this.updateStarStreaks(dt);

    if (!this.capturing) this.composer.render();
  }

  /* ================================================================ *
   *  Picking
   * ================================================================ */
  pickAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this._pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObjects(this.cosmos.getHitTargets(), false);
    if (!hits.length) return;
    const id = hits[0].object.userData.objectId;
    if (!id) return;
    if (this.measureMode) {
      this.setMeasurePoint(id);
      this.selectObject(id, { focus: false });
    } else {
      this.focusObject(id);
    }
  }

  /* ================================================================ *
   *  Distance ruler
   * ================================================================ */
  createMeasureRig() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.measureMaterial = new THREE.LineDashedMaterial({
      color: 0xffffff, dashSize: 0.6, gapSize: 0.35, transparent: true,
      opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false
    });
    this.measureLine = new THREE.Line(geom, this.measureMaterial);
    this.measureLine.renderOrder = 30;
    this.measureLine.frustumCulled = false;
    this.measureLine.visible = false;
    this.scene.add(this.measureLine);

    this.measureMarkerA = glowSprite({ color: 0xffd08a, size: 1, opacity: 0.9, depthTest: false });
    this.measureMarkerB = glowSprite({ color: 0xffffff, size: 1, opacity: 0.9, depthTest: false });
    this.measureMarkerA.renderOrder = 31;
    this.measureMarkerB.renderOrder = 31;
    this.measureMarkerA.visible = false;
    this.measureMarkerB.visible = false;
    this.scene.add(this.measureMarkerA, this.measureMarkerB);
  }

  updateMeasureRig() {
    const { a, b } = this.measure;
    const anchorA = a ? this.cosmos.getAnchorInLayer(a, this.activeScale) : null;
    const anchorB = b ? this.cosmos.getAnchorInLayer(b, this.activeScale) : null;
    if (!a || !b || !anchorA || !anchorB) {
      this.measureLine.visible = false;
      this.measureMarkerA.visible = false;
      this.measureMarkerB.visible = false;
      return;
    }
    anchorA.updateWorldMatrix(true, false);
    anchorB.updateWorldMatrix(true, false);
    const pa = anchorA.getWorldPosition(new THREE.Vector3());
    const pb = anchorB.getWorldPosition(new THREE.Vector3());
    const pos = this.measureLine.geometry.attributes.position;
    pos.setXYZ(0, pa.x, pa.y, pa.z);
    pos.setXYZ(1, pb.x, pb.y, pb.z);
    pos.needsUpdate = true;
    this.measureLine.geometry.computeBoundingSphere();
    const dist = pa.distanceTo(pb);
    const camDist = this.camera.position.distanceTo(pa);
    this.measureMaterial.dashSize = Math.max(0.18, camDist * 0.018);
    this.measureMaterial.gapSize = this.measureMaterial.dashSize * 0.55;
    this.measureLine.computeLineDistances();
    this.measureLine.visible = true;
    const markerSize = Math.max(0.22, this.camera.position.distanceTo(pa) * 0.014);
    this.measureMarkerA.position.copy(pa);
    this.measureMarkerB.position.copy(pb);
    this.measureMarkerA.scale.setScalar(markerSize);
    this.measureMarkerB.scale.setScalar(markerSize);
    this.measureMarkerA.visible = true;
    this.measureMarkerB.visible = true;
    void dist;
  }

  setMeasureMode(on) {
    this.measureMode = Boolean(on);
    if (this.measureMode) {
      this.measure.a = this.selectedId || null;
      this.measure.b = null;
      if (this.callbacks.onMeasure) this.callbacks.onMeasure(null, { a: this.measure.a, b: null });
    } else {
      // Dropping out of measure mode must also discard the pending origin and
      // collapse the inspector's range card.
      this.clearMeasure();
    }
    this.audio.tick(this.measureMode ? 1880 : 1240, 0.03);
    return this.measureMode;
  }

  setMeasurePoint(id) {
    if (!OBJECT_MAP.get(id)) return;
    this.measureMode = true;
    if (!this.measure.a || (this.measure.a && this.measure.b)) {
      this.measure.a = id;
      this.measure.b = null;
    } else if (id !== this.measure.a) {
      this.measure.b = id;
    }
    const m = this.getMeasurement();
    if (this.callbacks.onMeasure) this.callbacks.onMeasure(m, { a: this.measure.a, b: this.measure.b });
    if (this.callbacks.onToast) {
      this.callbacks.onToast(m
        ? `RANGE LOCKED · ${this.measure.a.toUpperCase()} → ${this.measure.b.toUpperCase()}`
        : `ORIGIN SET · ${id.toUpperCase()} · select a second object`);
    }
    this.audio.tick(2100, 0.026);
  }

  clearMeasure() {
    this.measure.a = null;
    this.measure.b = null;
    this.measureMode = false;
    this.measureLine.visible = false;
    this.measureMarkerA.visible = false;
    this.measureMarkerB.visible = false;
    if (this.callbacks.onMeasure) this.callbacks.onMeasure(null, { a: null, b: null });
  }

  getMeasurement() {
    const { a, b } = this.measure;
    if (!a || !b) return null;
    const km = distanceKm(a, b, this.jd);
    if (km == null) return null;
    return {
      a, b, km, au: km / AU_KM, ly: km / LY_KM,
      lightSeconds: km / C,
      voyagerDays: km / 17 / 86400,
      tenthCDays: km / (0.1 * C) / 86400
    };
  }

  /* ================================================================ *
   *  Time controls
   * ================================================================ */
  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  togglePaused() {
    this.paused = !this.paused;
    return this.paused;
  }

  setTimeRate(daysPerSecond) {
    this.timeRate = daysPerSecond;
    this.paused = false;
  }

  stepTime(days) {
    this.jd += days;
  }

  /* ================================================================ *
   *  Visual toggles
   * ================================================================ */
  setTrueScale(on) {
    this.trueScale = Boolean(on);
    this.audio.tick(this.trueScale ? 1620 : 1120, 0.028);
  }

  setOrbits(on) { this.showOrbits = Boolean(on); }
  setHabitable(on) { this.showHabitable = Boolean(on); }
  setGrid(on) { this.showGrid = Boolean(on); }
  setLabels(on) { this.labelsEnabled = Boolean(on); this.labelLayer.setEnabled(this.labelsEnabled); }
  setLabelDensity(density) { this.labelDensity = density; this.labelLayer.setDensity(density); }

  /* ================================================================ *
   *  Velocity star streaks
   * ================================================================ */
  createStarStreaks() {
    const COUNT = 280;
    const positions = new Float32Array(COUNT * 6);
    for (let i = 0; i < COUNT; i++) {
      const x = (Math.random() * 2 - 1) * 1.8;
      const y = (Math.random() * 2 - 1) * 1.1;
      const z = -1.2 - Math.random() * 5.0;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.streakGeom = geom;
    this.streakMat = new THREE.LineBasicMaterial({
      color: 0xcfe2ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    this.streaks = new THREE.LineSegments(geom, this.streakMat);
    this.streaks.renderOrder = 20;
    this.streaks.frustumCulled = false;
    this.camera.add(this.streaks);
    this.streakCount = COUNT;
  }

  updateStarStreaks(dt) {
    if (!this.streaks) return;
    const free = this.rig && this.rig.mode === 'free-fly';
    const speed = free ? this.rig.velocity.length() : 0;
    const targetOpacity = free ? Math.min(0.8, speed * 0.045) : 0;
    this.streakMat.opacity += (targetOpacity - this.streakMat.opacity) * Math.min(1, dt * 5);
    const stretch = free ? Math.min(2.6, speed * 0.12) : 0.02;
    const pos = this.streakGeom.attributes.position;
    for (let i = 0; i < this.streakCount; i++) {
      const z = pos.getZ(i * 2);
      pos.setZ(i * 2 + 1, z + stretch);
    }
    pos.needsUpdate = true;
    this.streaks.visible = this.streakMat.opacity > 0.008;
  }

  /* ================================================================ *
   *  Snapshot / telemetry
   * ================================================================ */
  formatRange(units) {
    if (!Number.isFinite(units)) return { value: 0, unit: 'km', text: '0 km' };
    let value, unit;
    if (this.activeScale === 0) {
      const km = units * (AU_KM / 32);
      if (km >= 0.01 * AU_KM) { value = km / AU_KM; unit = 'AU'; }
      else if (km >= 1e4) { value = km / 1000; unit = 'thousand km'; }
      else { value = km; unit = 'km'; }
    } else if (this.activeScale === 1) {
      const ly = units * 10;
      if (ly >= 1000) { value = ly / 1000; unit = 'kly'; }
      else { value = ly; unit = 'ly'; }
    } else if (this.activeScale === 2) {
      const ly = units * 1000;
      if (ly >= 1e8) { value = ly / 1e8; unit = '100 Mly'; }
      else if (ly >= 1e6) { value = ly / 1e6; unit = 'Mly'; }
      else { value = ly / 1000; unit = 'kly'; }
    } else {
      const mly = units * 10;
      if (mly >= 1000) { value = mly / 1000; unit = 'Gly'; }
      else { value = mly; unit = 'Mly'; }
    }
    const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
    const textValue = unit === 'km'
      ? Math.round(value).toLocaleString('en-US')
      : unit === 'ly' && value >= 1000
        ? Math.round(value).toLocaleString('en-US')
        : value.toFixed(digits);
    return { value, unit, text: `${textValue} ${unit}` };
  }

  getSnapshot() {
    const date = dateFromJulian(this.jd);
    const ra = this.rig ? this.rig.radius : 0;
    return {
      scaleIndex: this.activeScale,
      mode: this.rig ? this.rig.mode : 'orbit',
      jd: this.jd,
      date,
      paused: this.paused,
      timeRate: this.timeRate,
      range: this.formatRange(ra),
      fps: this.fps,
      flightSpeed: this.rig && this.rig.mode === 'free-fly' ? this.rig.getFlightSpeedLabel() : null,
      selectedId: this.selectedId,
      trackedId: this.rig ? this.rig.trackedId : null,
      measureMode: this.measureMode,
      trueScale: this.trueScale,
      labels: this.labelsEnabled,
      exposure: this.renderer.toneMappingExposure,
      bloom: this.bloomPass.strength,
      starCount: this.cosmos ? this.cosmos.stats.galaxyStars : 0,
      audio: this.audio.enabled
    };
  }

  getObjectTelemetry(id) {
    const object = OBJECT_MAP.get(id);
    if (!object) return null;
    const earthDistanceKm = id === 'earth' ? 0 : distanceKm(id, 'earth', this.jd);
    const sunDistanceKm = id === 'sun' ? 0 : distanceKm(id, 'sun', this.jd);
    return {
      object,
      earthDistanceKm,
      sunDistanceKm,
      lightSeconds: earthDistanceKm == null ? null : earthDistanceKm / C,
      epoch: dateFromJulian(this.jd).toISOString()
    };
  }

  /* ================================================================ *
   *  Audio
   * ================================================================ */
  enableAudio() {
    const ok = this.audio.enable();
    this.audio.setScale(this.activeScale);
    if (ok && this.callbacks.onToast) this.callbacks.onToast('AUDIO ONLINE · procedural harmonic field');
    return ok;
  }

  disableAudio() {
    this.audio.disable();
    if (this.callbacks.onToast) this.callbacks.onToast('AUDIO MUTED');
  }

  toggleAudio() {
    if (this.audio.enabled) { this.disableAudio(); return false; }
    return this.enableAudio();
  }

  tick() { this.audio.tick(1560, 0.02); }

  /* ================================================================ *
   *  4K capture
   * ================================================================ */
  async capturePNG() {
    if (this.capturing) return;
    this.capturing = true;
    const W = 3840, H = 2160;
    const oldAspect = this.camera.aspect;
    const oldPR = this.pixelRatio;
    let target = null;
    try {
      // Render the frame into an offscreen 4K target and read it back. The
      // visible canvas is never resized, so there is no HUD reflow, no bloom
      // mip explosion and no dependency on the default framebuffer surviving
      // the async toBlob call (WebGL clears it after the JS task ends).
      target = new THREE.WebGLRenderTarget(W, H, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false
      });
      target.texture.colorSpace = THREE.SRGBColorSpace;
      this.camera.aspect = W / H;
      this.camera.updateProjectionMatrix();
      this.cosmos.setResolution(W, H);
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.camera);
      const pixels = new Uint8Array(W * H * 4);
      this.renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
      this.renderer.setRenderTarget(null);
      this.cosmos.setResolution(window.innerWidth * oldPR * this.renderScale, window.innerHeight * oldPR * this.renderScale);
      this.camera.aspect = oldAspect;
      this.camera.updateProjectionMatrix();

      // WebGL rows run bottom-up; flip into a 2D canvas for a well-formed PNG.
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const ctx = out.getContext('2d');
      const image = ctx.createImageData(W, H);
      const row = W * 4;
      for (let y = 0; y < H; y++) {
        const src = (H - 1 - y) * row;
        image.data.set(pixels.subarray(src, src + row), y * row);
      }
      ctx.putImageData(image, 0, 0);
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG encode returned no data');
      const a = document.createElement('a');
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = URL.createObjectURL(blob);
      a.download = `astralis_${ts}_4k.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (this.callbacks.onToast) this.callbacks.onToast('4K FRAME CAPTURED · 3840 × 2160 PNG');
    } finally {
      if (target) {
        this.renderer.setRenderTarget(null);
        target.dispose();
      }
      this.camera.aspect = oldAspect;
      this.camera.updateProjectionMatrix();
      this.cosmos.setResolution(window.innerWidth * oldPR * this.renderScale, window.innerHeight * oldPR * this.renderScale);
      this.capturing = false;
      this.audio.tick(2260, 0.04, 0.08);
    }
  }
}

export { CAMERA_PRESETS, easeInOut, scaleLayerFor };
