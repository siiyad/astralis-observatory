/**
 * ASTRALIS — WebGL engine.
 *
 * Owns the renderer, camera, composer, picking, the quality budget and the
 * flight camera. Everything is disposable and context-loss aware: if the GPU
 * drops the context the render loop parks, the decoded bitmaps are reloaded
 * when WebGL returns, and the scene comes back without a page refresh.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CosmosLayers } from '../cosmos/cosmos-layers.js';
import { SCALES, OBJECT_MAP, julianDate } from '../cosmos/ephemeris.js';
import { buildPoints } from '../cosmos/layers/common.js';
import { LabelSystem } from './labels.js';
import { Spaceship, SPACESHIP_BOUNDS } from './spaceship.js';
import { TextureManager } from './texture-manager.js';

const DEFAULT_VIEWS = {
  // 37° off the subsolar meridian: the day side dominates while the true
  // terminator and a wedge of city lights stay visible on the limb.
  orbital: { position: [2.9, 1.7, 3.85], target: [0, 0, 0] },
  solar: { position: [58, 44, 104], target: [26, 0, 0] },
  stellar: { position: [0, 30, 68], target: [0, 0, 0] },
  galactic: { position: [0, 118, 76], target: [0, -4, 0] },
  cosmic: { position: [0, 52, 112], target: [0, 0, 0] }
};

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function smoothstep(min, max, value) {
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return t * t * (3 - 2 * t);
}

export class AstralisEngine {
  constructor({ canvas, labelLayer, quality, textures, onSelect, onSurface, onScaleChange, onModeChange, onContext }) {
    this.canvas = canvas;
    this.labelLayer = labelLayer;
    this.quality = quality;
    this.tier = quality.tier;
    this.externalTextures = textures || null;
    this.onSelect = onSelect || (() => {});
    this.onSurface = onSurface || (() => {});
    this.onScaleChange = onScaleChange || (() => {});
    this.onModeChange = onModeChange || (() => {});
    this.onContext = onContext || (() => {});

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x010207);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.04, 6000);
    const view = DEFAULT_VIEWS.orbital;
    this.camera.position.set(...view.position);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !!this.tier.antialias,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false
    });
    // The real GL texture ceiling can be lower than the tier asks for. Clamp
    // before a single map is decoded, then adopt the corrected tier.
    this.quality.applyGlLimits(this.renderer);
    this.tier = this.quality.tier;
    this.textures = this.externalTextures || new TextureManager(this.renderer, this.quality);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.tier.id === 'LOW' ? 1.15 : 1.02;
    this.renderer.shadowMap.enabled = !!this.tier.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = true;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.55;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.28;
    this.controls.maxDistance = this.tier.id === 'LOW' ? 340 : 720;
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    this.layers = new CosmosLayers({ scene: this.scene, quality, textures: this.textures });
    this.labels = new LabelSystem(labelLayer, {
      onSelect: (id) => {
        // A label is for reading, not for a surprise camera flight. Highlight
        // it and open the dossier; search results are the place that flies.
        this.select(id, { focus: false });
        this.onSelect(id);
      }
    });
    this.labels.setLimit(this.tier.labels);

    this.ship = new Spaceship({ scene: this.scene, camera: this.camera, canvas, quality });

    this.scaleId = 'orbital';
    this.mode = 'orbit';
    this.telemetry = null;
    this.timeOffsetMs = 0;
    this.elapsed = 0;
    this.selectedId = null;
    this.tween = null;
    this.preFlight = null;
    this.running = false;
    this.contextLost = false;
    this.lastFrame = performance.now();
    this.hoverAt = 0;
    this.pointer = { x: 0, y: 0, downX: 0, downY: 0, down: 0, moved: 0 };
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 0.4;
    this.ndc = new THREE.Vector2();
    this._tmp = new THREE.Vector3();

    this.buildStarfield();
    this.attachEvents();
    this.applyScale('orbital', { instant: true, silent: true });
    this.labels.setLabels(this.layers.labels());

    this.resize = this.resize.bind(this);
    this.animate = this.animate.bind(this);
    window.addEventListener('resize', this.resize, { passive: true });
    window.addEventListener('orientationchange', this.resize, { passive: true });
  }

  pixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.tier.maxPixelRatio || this.tier.pixelRatio, 2);
  }

  /* ------------------------------------------------------------------ *
   *  Scene dressing
   * ------------------------------------------------------------------ */
  buildStarfield() {
    const count = this.tier.starfield ? this.quality.particleCount(4200) : 0;
    if (!count) return;
    this.starfield = buildPoints(count, (i, pos, color) => {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const r = 620 + Math.random() * 480;
      pos.set(s * Math.cos(th) * r, u * r, s * Math.sin(th) * r);
      const tint = Math.random();
      if (tint > 0.82) color.setHSL(0.09, 0.35, 0.82);
      else if (tint > 0.66) color.setHSL(0.58, 0.4, 0.75);
      else color.setHSL(0.6, 0.08, 0.72 + Math.random() * 0.24);
      return { x: pos.x, y: pos.y, z: pos.z, size: 0.55 + Math.random() * 1.5 };
    }, { sizeScale: 1.1, opacity: 0.85 });
    this.starfield.name = 'starfield';
    this.scene.add(this.starfield);
  }

  refreshBackground() {
    if (this.textures.failed?.has('skybox')) return;
    const tex = this.textures.get('skybox');
    if (!tex || !tex.image) return;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.background = tex;
    this.scene.backgroundIntensity = this.tier.id === 'LOW' ? 0.28 : this.tier.id === 'MED' ? 0.42 : 0.56;
    this.scene.backgroundBlurriness = 0;
  }

  setBackgroundEnabled(enabled) {
    this.backgroundEnabled = !!enabled;
    if (!enabled) this.scene.background = new THREE.Color(0x010207);
    else this.refreshBackground();
  }

  /* ------------------------------------------------------------------ *
   *  Composer
   * ------------------------------------------------------------------ */
  buildComposer() {
    if (!this.tier.bloom) {
      this.composer = null;
      this.bloomPass = null;
      return;
    }
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.pixelRatio());
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        this.tier.bloomStrength,
        this.tier.id === 'ULTRA' ? 0.85 : 0.7,
        this.tier.id === 'MED' ? 0.9 : 0.82
      );
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch (error) {
      console.warn('[ASTRALIS] post-processing unavailable, rendering direct', error);
      this.composer = null;
      this.bloomPass = null;
    }
  }

  rebuildComposer() {
    if (this.composer) {
      try { this.composer.dispose(); } catch { /* noop */ }
    }
    this.buildComposer();
  }

  /* ------------------------------------------------------------------ *
   *  Scale and focus
   * ------------------------------------------------------------------ */
  defaultView(scaleId) {
    const preset = DEFAULT_VIEWS[scaleId] || DEFAULT_VIEWS.orbital;
    return {
      position: new THREE.Vector3(...preset.position),
      target: new THREE.Vector3(...preset.target)
    };
  }

  applyScale(scaleId, { instant = false, silent = false } = {}) {
    if (!SCALES.some((s) => s.id === scaleId)) return;
    if (this.mode === 'flight') this.exitFlight({ instant: true });
    this.scaleId = scaleId;
    const layer = this.layers.setScale(scaleId);
    this.selectedId = null;
    this.labels.setLabels(this.layers.labels());
    this.labels.setActive?.(null);
    this.ship.setEnvironment(scaleId, SPACESHIP_BOUNDS[scaleId] || 160);
    this.applyShadows();
    const view = this.defaultView(scaleId);
    if (instant) {
      this.controls.enabled = true;
      this.tween = null;
      this.camera.position.copy(view.position);
      this.controls.target.copy(view.target);
      this.controls.update();
    } else {
      this.flyTo(view.position, view.target, 1.25);
    }
    if (!silent) this.onScaleChange(scaleId, layer, view);
    return layer;
  }

  applyShadows() {
    if (!this.tier.shadows) return;
    const layer = this.layers.current;
    if (!layer) return;
    layer.group.traverse((object) => {
      if (object.isDirectionalLight) {
        object.castShadow = true;
        object.shadow.mapSize.set(1024, 1024);
        object.shadow.camera.near = 1;
        object.shadow.camera.far = 90;
        object.shadow.camera.left = -8;
        object.shadow.camera.right = 8;
        object.shadow.camera.top = 8;
        object.shadow.camera.bottom = -8;
        object.shadow.bias = -0.0006;
        object.shadow.normalBias = 0.02;
      }
      if (object.isMesh && !object.material?.transparent && object.geometry?.attributes?.position) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }

  select(id, { focus = true } = {}) {
    if (!OBJECT_MAP.has(id)) return null;
    this.selectedId = id;
    this.labels.setActive?.(id);
    if (focus) return this.focus(id);
    return null;
  }

  focus(id) {
    // A scale swap happens in the same tick as the search selection, before
    // the next animation frame. Solve the layer once so the target's world
    // position is real, not the origin it was built at.
    this.syncLayerState();
    const target = this.layers.focus(id);
    if (!target) return null;
    if (this.mode === 'flight') {
      this.ship.setAutopilot(true, target.position);
      this.ship.setThrottle(Math.max(this.ship.throttle, 0.35));
      return target;
    }
    const radius = Math.max(0.06, target.radius || 1);
    // Solar-system worlds need extra room for rings and moons; the orbital
    // close-up can sit tighter once it clears Earth's atmosphere.
    const factor = this.scaleId === 'solar' ? 4.4 : 3.4;
    let distance = THREE.MathUtils.clamp(radius * factor, 0.55, 260);
    if (this.scaleId === 'orbital' && target.position.length() < 3) {
      distance = Math.max(distance, 2.15);
    }
    let direction = this.camera.position.clone().sub(this.controls.target);
    if (direction.lengthSq() < 1e-6) direction.set(0.6, 0.35, 1);
    direction.normalize();
    if (this.scaleId === 'solar') {
      // Approach from above the ecliptic so ring systems read as rings.
      direction.y = Math.max(direction.y, 0.42);
      direction.normalize();
    }
    const position = target.position.clone().add(direction.multiplyScalar(distance));
    this.flyTo(position, target.position, 1.35);
    return target;
  }

  /** Solve the active layer once with the current clock and telemetry. */
  syncLayerState() {
    const date = this.currentDate();
    this.layers.update({
      date,
      jd: julianDate(date),
      elapsed: this.elapsed,
      camera: this.camera,
      telemetry: this.telemetry,
      showStarlink: this.showStarlink !== false,
      isRealtime: Math.abs(this.timeOffsetMs) < 1500,
      scale: this.scaleId
    });
  }

  flyTo(position, target, duration = 1.2) {
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: position.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      startedAt: performance.now(),
      duration: duration * 1000
    };
    this.controls.enabled = false;
  }

  /* ------------------------------------------------------------------ *
   *  Flight mode
   * ------------------------------------------------------------------ */
  enterFlight() {
    if (this.mode === 'flight') return;
    this.preFlight = {
      position: this.camera.position.clone(),
      target: this.controls.target.clone()
    };
    this.mode = 'flight';
    this.controls.enabled = false;
    this.tween = null;
    const focus = this.selectedId ? this.layers.focus(this.selectedId) : null;
    this.ship.enter({
      scaleId: this.scaleId,
      bound: SPACESHIP_BOUNDS[this.scaleId] || 160,
      focus: focus?.position || null
    });
    this.onModeChange('flight');
  }

  exitFlight({ instant = false } = {}) {
    if (this.mode !== 'flight') return;
    this.ship.exit();
    this.mode = 'orbit';
    this.controls.enabled = false;
    const restore = this.preFlight || this.defaultView(this.scaleId);
    if (instant) {
      this.camera.position.copy(restore.position);
      this.controls.target.copy(restore.target);
      this.controls.enabled = true;
      this.controls.update();
    } else {
      this.flyTo(restore.position, restore.target, 0.95);
    }
    this.onModeChange('orbit');
  }

  toggleFlight() {
    if (this.mode === 'flight') this.exitFlight();
    else this.enterFlight();
  }

  /* ------------------------------------------------------------------ *
   *  Live data
   * ------------------------------------------------------------------ */
  setTelemetry(telemetry) {
    this.telemetry = telemetry || null;
  }

  currentDate() {
    return new Date(Date.now() + this.timeOffsetMs);
  }

  /* ------------------------------------------------------------------ *
   *  Picking
   * ------------------------------------------------------------------ */
  findDocId(object) {
    let node = object;
    while (node) {
      if (node.userData?.docId) return node.userData.docId;
      node = node.parent;
    }
    return null;
  }

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const layer = this.layers.current;
    if (!layer) return null;
    const hits = this.raycaster.intersectObject(layer.group, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      if (hit.object.material?.opacity === 0) continue;
      const docId = this.findDocId(hit.object);
      if (docId) return { docId, hit };
    }
    return null;
  }

  handlePick(clientX, clientY) {
    if (this.mode === 'flight') return;
    const result = this.pick(clientX, clientY);
    if (!result) return;
    const { docId, hit } = result;
    const layer = this.layers.current;
    if (docId === 'earth' && layer?.surfacePoint) {
      // Resolve against the visible globe itself, never the cloud or
      // atmosphere shell the ray may have struck first.
      const geo = layer.surfacePoint(hit.point);
      this.select('earth', { focus: false });
      this.onSurface({ lat: geo.lat, lon: geo.lon, date: this.currentDate() });
      return;
    }
    this.select(docId, { focus: false });
    this.onSelect(docId);
  }

  attachEvents() {
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      this.pointer.down = performance.now();
      this.pointer.downX = event.clientX;
      this.pointer.downY = event.clientY;
      this.pointer.moved = 0;
    });
    this.canvas.addEventListener('pointermove', (event) => {
      this.pointer.moved = Math.max(
        this.pointer.moved,
        Math.abs(event.clientX - this.pointer.downX) + Math.abs(event.clientY - this.pointer.downY)
      );
      const now = performance.now();
      if (this.mode === 'orbit' && !this.pointer.down && now - this.hoverAt > 140) {
        this.hoverAt = now;
        const hovered = this.pick(event.clientX, event.clientY);
        this.canvas.style.cursor = hovered ? 'pointer' : 'grab';
      }
    });
    this.canvas.addEventListener('pointerup', (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const elapsed = performance.now() - this.pointer.down;
      if (this.pointer.down && elapsed < 700 && this.pointer.moved < 7) {
        this.handlePick(event.clientX, event.clientY);
      }
      this.pointer.down = 0;
      this.canvas.style.cursor = 'grab';
    });
    this.canvas.addEventListener('pointercancel', () => {
      this.pointer.down = 0;
    });

    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.contextLost = true;
      this.stop();
      this.onContext('lost');
    }, false);

    this.canvas.addEventListener('webglcontextrestored', async () => {
      this.contextLost = false;
      this.onContext('restored');
      try {
        this.rebuildComposer();
        await this.textures.reloadAll();
        this.refreshBackground();
        this.applyShadows();
      } catch (error) {
        console.warn('[ASTRALIS] context restore incomplete', error);
      }
      if (!this.running) {
        this.lastFrame = performance.now();
        this.start();
      }
    }, false);
  }

  /* ------------------------------------------------------------------ *
   *  Loop
   * ------------------------------------------------------------------ */
  start() {
    if (this.running || this.contextLost) return;
    this.running = true;
    this.lastFrame = performance.now();
    if (!this.composer && this.tier.bloom) this.buildComposer();
    this.resize();
    requestAnimationFrame(this.animate);
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio());
      this.composer.setSize(width, height);
      if (this.bloomPass) this.bloomPass.setSize(width, height);
    }
  }

  animate(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000 || 0.016);
    this.lastFrame = now;
    this.elapsed += dt;

    if (this.tween) {
      const t = Math.min(1, (now - this.tween.startedAt) / this.tween.duration);
      const e = easeInOutCubic(t);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      this.camera.lookAt(this.controls.target);
      if (t >= 1) {
        this.tween = null;
        this.controls.enabled = this.mode === 'orbit';
        this.controls.update();
      }
    } else if (this.mode === 'orbit') {
      this.controls.update();
    }

    const date = this.currentDate();
    const jd = julianDate(date);
    const isRealtime = Math.abs(this.timeOffsetMs) < 1500;
    const state = {
      date,
      jd,
      elapsed: this.elapsed,
      camera: this.camera,
      telemetry: this.telemetry,
      showStarlink: this.showStarlink !== false,
      isRealtime,
      scale: this.scaleId
    };

    this.layers.update(state);
    this.labels.update(this.camera, window.innerWidth, window.innerHeight);

    if (this.mode === 'flight') {
      let focusPoint = null;
      if (this.selectedId) {
        const target = this.layers.focus(this.selectedId);
        if (target) focusPoint = target.position;
      }
      this.ship.update(dt, { focusPoint, state });
    }

    if (this.starfield) {
      this.starfield.rotation.y = this.elapsed * 0.0009;
      this.starfield.rotation.x = Math.sin(this.elapsed * 0.02) * 0.008;
    }

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    this.labels.dispose();
    this.ship.dispose();
    this.layers.dispose();
    if (!this.externalTextures) this.textures.dispose();
    if (this.starfield) {
      this.starfield.geometry.dispose();
      this.starfield.material.dispose();
    }
    if (this.composer) this.composer.dispose();
    this.renderer.dispose();
  }
}
