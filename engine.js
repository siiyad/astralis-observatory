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

/* ------------------------------------------------------------------ *
 *  Texture budget
 *
 *  The albedo maps are 8K equirectangular JPEGs: decoded they are
 *  8192 x 4096 x 4 bytes = 128 MiB each, ~170 MiB once mipmaps are built.
 *  Uploading a dozen of those in one frame is enough to reset the Windows
 *  GPU driver (TDR); Chrome then blocks the page from creating another
 *  context ("web page caused context loss and was blocked"). Three rules
 *  keep the resident set inside a 4-6 GB GPU:
 *
 *    1. Decode through createImageBitmap() and resize while decoding, so
 *       the full-resolution RGBA buffer never reaches the GPU.
 *    2. Hero maps (Earth, Moon, Saturn, skybox) cap at 4096 px; every other
 *       body caps at 2048 px. Both drop to 2048/1024 when the GPU reports
 *       MAX_TEXTURE_SIZE < 8192.
 *    3. Upload one texture at a time, yielding to the compositor between
 *       uploads, and release the decoded bitmap/canvas immediately after.
 * ------------------------------------------------------------------ */
const MAX_TEXTURE_EDGE = 4096;
const MAX_TEXTURE_EDGE_STANDARD = 2048;
const MAX_PIXEL_RATIO = 1.5;
const TEXTURE_UPLOAD_GAP_MS = 32;

/**
 * `priority: 0` blocks the boot overlay: the scene cannot be assembled
 * without the skybox and the bodies the opening shot looks at. `priority: 1`
 * streams in after the first frame, one at a time.
 *
 * `aliases` keeps the keys the cosmos layers already ask for working while
 * the engine source of truth switches to the lighter 4K originals (the maps
 * are downscaled anyway, so an 8K download only costs bandwidth and decode
 * time, never detail on screen).
 */
const TEXTURE_DEFS = [
  { name: '4k_stars_milky_way.jpg', srgb: true, priority: 0, hero: true },
  { name: '4k_earth_daymap.jpg', srgb: true, priority: 0, hero: true },
  { name: '4k_earth_nightmap.jpg', srgb: true, priority: 0, hero: true, aliases: ['8k_earth_nightmap.jpg'] },
  { name: '4k_earth_clouds.jpg', srgb: true, priority: 0, hero: true, aliases: ['8k_earth_clouds.jpg'] },
  { name: 'earth_normal_2048.jpg', srgb: false, priority: 0, hero: true },
  { name: 'earth_specular_2048.jpg', srgb: false, priority: 0, hero: true },
  { name: '8k_sun.jpg', srgb: true, priority: 0 },
  { name: '4k_moon.jpg', srgb: true, priority: 0, hero: true },
  { name: '8k_saturn.jpg', srgb: true, priority: 1, hero: true },
  { name: '8k_saturn_ring_alpha.png', srgb: true, priority: 1, hero: true },
  { name: '8k_jupiter.jpg', srgb: true, priority: 1 },
  { name: '4k_mercury.jpg', srgb: true, priority: 1 },
  { name: '4k_venus_atmosphere.jpg', srgb: true, priority: 1 },
  { name: '4k_mars.jpg', srgb: true, priority: 1 },
  { name: '2k_uranus.jpg', srgb: true, priority: 1 },
  { name: '2k_neptune.jpg', srgb: true, priority: 1 }
];

const isImageBitmap = (value) =>
  typeof ImageBitmap !== 'undefined' && value instanceof ImageBitmap;

function textureMaxEdgeFor(def, maxTextureSize) {
  const gpuLimit = Number.isFinite(maxTextureSize) && maxTextureSize > 0
    ? maxTextureSize
    : MAX_TEXTURE_EDGE_STANDARD;
  const heroCap = gpuLimit >= 8192 ? MAX_TEXTURE_EDGE : MAX_TEXTURE_EDGE_STANDARD;
  const cap = def.hero ? heroCap : MAX_TEXTURE_EDGE_STANDARD;
  return Math.max(256, Math.min(cap, gpuLimit));
}

function fitDimensions(width, height, maxEdge) {
  const edge = Math.max(width, height);
  if (!edge || edge <= maxEdge) return { width, height, scaled: false };
  const ratio = maxEdge / edge;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    scaled: true
  };
}

function drawToCappedCanvas(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // alpha must stay enabled: the Saturn ring map is a cut-out PNG.
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Release the CPU-side copy of a texture once the GPU owns the pixels.
 * `ImageBitmap.close()` is required — GC alone can keep the decoded buffer
 * alive for the lifetime of the tab.
 */
function releaseTextureSource(source) {
  if (!source) return;
  if (isImageBitmap(source)) {
    source.close();
    return;
  }
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    source.width = 1;
    source.height = 1;
  }
}

/**
 * Fetch + decode a texture and bring it inside the VRAM budget before it is
 * ever handed to WebGL. Resolves to `{ image, width, height, release }`,
 * where `image` is a canvas (flipY behaves identically in every browser)
 * already capped at `maxEdge`.
 */
async function decodeTextureImage(url, maxEdge) {
  if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
    let decoded = null;
    try {
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      decoded = await createImageBitmap(blob);
      const dims = fitDimensions(decoded.width, decoded.height, maxEdge);

      let resized = decoded;
      if (dims.scaled) {
        try {
          // Chrome/Edge resize inside the decoder, so the 128 MiB RGBA
          // buffer is never materialised at full size.
          resized = await createImageBitmap(decoded, {
            resizeWidth: dims.width,
            resizeHeight: dims.height,
            resizeQuality: 'high'
          });
        } catch (error) {
          resized = decoded;
        }
      }

      const canvas = drawToCappedCanvas(
        resized, dims.width, dims.height
      );
      if (!canvas) throw new Error(`Could not resize ${url}`);
      if (resized !== decoded) resized.close();
      decoded.close();
      return {
        image: canvas,
        width: canvas.width,
        height: canvas.height,
        release() { releaseTextureSource(canvas); }
      };
    } catch (error) {
      if (decoded) {
        try { decoded.close(); } catch (closeError) { /* already released */ }
      }
      console.warn(`[ASTRALIS] bitmap decode failed for ${url}; retrying via <img>`, error);
    }
  }
  return decodeViaImageElement(url, maxEdge);
}

function decodeViaImageElement(url, maxEdge) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) {
        reject(new Error(`Empty image: ${url}`));
        return;
      }
      const dims = fitDimensions(width, height, maxEdge);
      const canvas = dims.scaled
        ? drawToCappedCanvas(image, dims.width, dims.height)
        : drawToCappedCanvas(image, width, height);
      if (!canvas) {
        reject(new Error(`Could not draw ${url}`));
        return;
      }
      image.onload = null;
      image.onerror = null;
      resolve({
        image: canvas,
        width: canvas.width,
        height: canvas.height,
        release() { releaseTextureSource(canvas); }
      });
    };
    image.onerror = () => reject(new Error(`Image decode failed: ${url}`));
    image.src = url;
  });
}

function configureTexture(texture, def, anisotropy) {
  texture.colorSpace = def.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = Math.max(1, anisotropy);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
}

function createPlaceholderTexture(def) {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = def.srgb ? '#252a33' : '#808080';
    ctx.fillRect(0, 0, 2, 2);
  }
  const texture = new THREE.Texture(canvas);
  configureTexture(texture, def, 1);
  texture.needsUpdate = true;
  texture.userData.astralisPlaceholder = true;
  return texture;
}

function estimateTextureBytes(width, height) {
  return Math.round(width * height * 4 * (4 / 3));
}

const nextFrame = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 16);
});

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
    this.textureBytes = 0;
    this.debug = typeof location !== 'undefined' && location.search.includes('debug');

    this.contextLost = false;
    this.contextCreationError = null;
    this.disposed = false;
    this._booted = false;
    this._initPromise = null;
    this._rafId = 0;
    this._resizeTimer = 0;
    this._restoreGeneration = 0;
    this._restoring = false;
    this._composerPixelRatio = 0;
    this._textureBytes = new Map();
    this._textureStreamPromise = null;
    this._contextBanner = null;
    this._onContextLost = null;
    this._onContextRestored = null;
    this._onContextCreationError = null;
    this.maxTextureSize = MAX_TEXTURE_EDGE_STANDARD;
    this.maxAnisotropy = 1;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);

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
  /**
   * Idempotent boot. A second call — React StrictMode, a hot reload, a
   * retry after a transient failure — joins the in-flight promise instead of
   * building a second WebGLRenderer (and a second set of GPU buffers) on the
   * same canvas.
   */
  init(onProgress = () => {}) {
    if (this._booted) return Promise.resolve(this);
    if (!this._initPromise) {
      this._initPromise = this._boot(onProgress)
        .then(() => {
          this._booted = true;
          return this;
        })
        .catch((error) => {
          this._initPromise = null;
          throw error;
        });
    }
    return this._initPromise;
  }

  async _boot(onProgress = () => {}) {
    if (!this.renderer) this._createRenderer();
    this._applyViewport();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(
      42, window.innerWidth / window.innerHeight, 0.01, 1.0e7
    );
    this.camera.position.set(0, 20, 60);
    this.scene.add(this.camera);

    this._createComposer();
    this._applyViewport();

    onProgress(2, 'Initialising WebGL2 context');
    this._createTexturePlaceholders();
    // Only the opening shot blocks the boot overlay. Every other map streams
    // in one at a time once the first frame is on screen.
    const critical = TEXTURE_DEFS.filter((def) => def.priority === 0);
    await this.loadTextures(onProgress, critical, 4, 82);
    onProgress(86, 'Compiling shaders and assembling the observable universe');

    this.cosmos = new Cosmos({
      scene: this.scene, textures: this.textures, pixelRatio: this.pixelRatio
    });

    this.labelLayer = new LabelLayer(this.labelContainer, {
      onSelect: (id) => this.focusObject(id)
    });
    this.labelLayer.build(this.cosmos.labels);
    const pr = this._effectivePixelRatio();
    this.cosmos.setResolution(window.innerWidth * pr, window.innerHeight * pr);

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
    this._applyViewport();
    this.started = true;
    this.lastFrame = performance.now();
    this.resumeAnimationLoop();

    onProgress(100, 'Observatory online');
    if (this.callbacks.onScaleChange) this.callbacks.onScaleChange(0);
    if (this.callbacks.onReady) this.callbacks.onReady();

    // Let the opening frame land before the first deferred upload competes
    // with the boot-out animation for main-thread time.
    this._textureStreamPromise = this._streamDeferredTextures();
    return this;
  }

  _createRenderer() {
    this._onContextCreationError = (event) => {
      this.contextCreationError = event?.statusMessage || 'WebGL context creation failed';
      console.error(`[ASTRALIS] WebGL context creation error: ${this.contextCreationError}`);
    };
    this._onContextLost = (event) => {
      // preventDefault() is what asks Chrome to restore the context instead of
      // permanently blocking this page's GPU access.
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      if (this.disposed) return;
      this.contextLost = true;
      this.pauseAnimationLoop();
      this.showContextLostBanner();
      if (this.callbacks.onContextLost) this.callbacks.onContextLost(event);
    };
    this._onContextRestored = () => {
      if (this.disposed) return;
      if (this.callbacks.onContextRestoreStart) this.callbacks.onContextRestoreStart();
      this.restoreContext().catch((error) => {
        console.error('[ASTRALIS] GPU context restore failed', error);
        if (this.callbacks.onContextRestoreFailed) this.callbacks.onContextRestoreFailed(error);
      });
    };

    this.canvas.addEventListener('webglcontextcreationerror', this._onContextCreationError, false);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        logarithmicDepthBuffer: true,
        powerPreference: 'high-performance',
        alpha: false,
        stencil: false,
        depth: true,
        // Never hold an extra full-resolution colour buffer every frame.
        // Captures re-render synchronously right before readback instead.
        preserveDrawingBuffer: false
      });
    } catch (error) {
      throw new Error(
        this.contextCreationError || `WebGL2 context unavailable: ${error.message}`
      );
    }

    // Register AFTER the renderer: WebGLRenderer installs its own restored
    // listener in the constructor, and three.js must rebuild its GL state
    // before `restoreContext()` starts re-uploading textures.
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(this._effectivePixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight, true);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Exposure above 1.0 pushed the Sun and city lights past the bloom
    // threshold; 1.0 keeps Earth crisp against a deep, near-black sky.
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x02040a, 1);

    const gl = this.renderer.getContext();
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || MAX_TEXTURE_EDGE_STANDARD;
    // Anisotropy above 4 buys nothing for globes that are rarely wider than
    // 600 px on screen and costs transform samples on every fragment.
    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
  }

  _supportsHalfFloatTargets() {
    if (!this.renderer) return false;
    try {
      return this.renderer.extensions.has('EXT_color_buffer_float') ||
        this.renderer.extensions.has('EXT_color_buffer_half_float');
    } catch (error) {
      return false;
    }
  }

  _createComposer() {
    if (!this.renderer || !this.scene || !this.camera) return;
    if (this.composer) {
      // After a context loss the old render targets reference GL objects that
      // belonged to the destroyed context; deleting them against the new one
      // only produces INVALID_OPERATION warnings. Drop the wrapper and let GC
      // reclaim it — the GPU objects died with the context.
      if (!this.contextLost) {
        try { this.composer.dispose(); } catch (error) { /* already lost */ }
      }
      this.composer = null;
    }

    // EffectComposer defaults to HalfFloatType, which is silently incomplete
    // on GPUs without extended colour-buffer support. Probe once and fall
    // back to an 8-bit target rather than rendering to an incomplete FBO.
    const halfFloat = this._supportsHalfFloatTargets();
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false
    });
    target.texture.name = 'astralis.composer';

    this.composer = new EffectComposer(this.renderer, target);
    this.renderPass = new RenderPass(this.scene, this.camera);
    // Strength/radius/threshold: only genuine HDR highlights (Sun, beacons)
    // bloom; the diffuse scene stays below 0.92 so a single frame cannot be
    // washed out by additive particle overdraw.
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.35, 0.92);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
    this.composer.setPixelRatio(this._effectivePixelRatio());
    this._composerPixelRatio = this._effectivePixelRatio();
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composerType = halfFloat ? 'HalfFloat' : 'UnsignedByte';
    if (!halfFloat) {
      console.info('[ASTRALIS] half-float render targets unavailable · using 8-bit composer targets');
    }
  }

  _createTexturePlaceholders() {
    for (const def of TEXTURE_DEFS) {
      if (this.textures.has(def.name)) continue;
      const texture = createPlaceholderTexture(def);
      this.textures.set(def.name, texture);
      for (const alias of def.aliases || []) this.textures.set(alias, texture);
    }
  }

  async loadTextures(onProgress = () => {}, defs = TEXTURE_DEFS, startPct = 4, endPct = 96) {
    if (!this.renderer) return;
    const total = Math.max(1, defs.length);
    for (let i = 0; i < defs.length; i++) {
      if (this.disposed) return;
      if (this.contextLost && !this._restoring) return;
      const def = defs[i];
      const pct = startPct + (i / total) * (endPct - startPct);
      onProgress(pct, `Streaming ${def.name}  ·  ${i + 1}/${total}`);
      // Sequential by design: one decode, one GPU upload, one yield. A burst
      // of 8K uploads in a single frame is exactly what trips TDR.
      // eslint-disable-next-line no-await-in-loop
      await this._loadTextureDef(def);
      onProgress(startPct + ((i + 1) / total) * (endPct - startPct), `${def.name} resident`);
      // eslint-disable-next-line no-await-in-loop
      await this._yieldToCompositor();
    }
  }

  async _loadTextureDef(def) {
    const texture = this.textures.get(def.name);
    if (!texture || this.disposed) return;
    const maxEdge = textureMaxEdgeFor(def, this.maxTextureSize);
    let decoded = null;
    try {
      decoded = await decodeTextureImage(`./textures/${def.name}`, maxEdge);
      if (this.disposed) return;
      configureTexture(texture, def, this.maxAnisotropy);
      texture.image = decoded.image;
      texture.needsUpdate = true;
      texture.userData.astralisPlaceholder = false;
      texture.userData.astralisWidth = decoded.width;
      texture.userData.astralisHeight = decoded.height;
      this._textureBytes.set(def.name, estimateTextureBytes(decoded.width, decoded.height));
      this.textureBytes = Array.from(this._textureBytes.values())
        .reduce((sum, bytes) => sum + bytes, 0);
      // Upload now, while the pixels are hot, then let the decoded canvas go.
      // While a restore is rebuilding the GPU, the browser has already handed
      // three.js a live context even though `contextLost` stays true until the
      // last texture is resident; uploads are safe and keep the rebuild
      // staggered instead of bursting on the first frame.
      if (!this.contextLost || this._restoring) this.renderer.initTexture(texture);
    } catch (error) {
      texture.userData.astralisError = true;
      console.warn(`[ASTRALIS] texture unavailable: ${def.name}`, error);
    } finally {
      if (decoded) decoded.release();
    }
  }

  async _streamDeferredTextures() {
    const deferred = TEXTURE_DEFS.filter((def) => def.priority > 0);
    if (!deferred.length || this.disposed) return;
    await new Promise((resolve) => setTimeout(resolve, 900));
    if (this.disposed || this.contextLost) return;
    await this.loadTextures((pct, message) => {
      if (this.callbacks.onTextureProgress) this.callbacks.onTextureProgress(pct, message);
    }, deferred, 0, 100);
    if (this.disposed) return;
    if (this.debug) {
      console.info(
        `[ASTRALIS] GPU texture residency ≈ ${this.textureMb} MiB · ` +
        `${this.renderer.info.memory.textures} textures · ` +
        `${this.renderer.info.memory.geometries} geometries`
      );
    }
  }

  _yieldToCompositor() {
    return new Promise((resolve) => {
      const raf = typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (cb) => setTimeout(cb, 16);
      raf(() => setTimeout(resolve, TEXTURE_UPLOAD_GAP_MS));
    });
  }

  whenIdle() {
    return (this._textureStreamPromise || Promise.resolve()).then(() => this);
  }

  get textureMb() {
    return Math.round(this.textureBytes / (1024 * 1024));
  }

  /* ================================================================ *
   *  Context loss / restore
   * ================================================================ */
  pauseAnimationLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
  }

  resumeAnimationLoop() {
    if (this.disposed || this.contextLost || !this.started || this._rafId) return;
    this.lastFrame = performance.now();
    this._rafId = requestAnimationFrame(this.animate);
  }

  showContextLostBanner() {
    if (this.callbacks.onContextLost) return; // host UI owns the message
    if (!this._contextBanner && typeof document !== 'undefined') {
      const banner = document.createElement('div');
      banner.setAttribute('role', 'status');
      banner.textContent = 'GPU CONTEXT LOST · REBUILDING RENDERER';
      banner.style.cssText = [
        'position:fixed', 'inset-inline:0', 'top:0', 'z-index:2147483000',
        'padding:12px 20px', 'text-align:center',
        'font:500 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace',
        'letter-spacing:.16em', 'color:#ffd08a',
        'background:rgba(4,7,12,.94)',
        'border-bottom:1px solid rgba(224,138,61,.45)'
      ].join(';');
      document.body.appendChild(banner);
      this._contextBanner = banner;
    }
    if (this._contextBanner) this._contextBanner.style.display = 'block';
  }

  hideContextLostBanner() {
    if (this._contextBanner) this._contextBanner.style.display = 'none';
  }

  /**
   * Three.js rebuilds its GL state on `webglcontextrestored`; everything the
   * engine owns has to be rebuilt too. Stay paused while the composer and
   * every texture are recreated so Chrome never sees a fresh burst of uploads.
   */
  async restoreContext() {
    if (this.disposed || !this.renderer) return;
    const generation = ++this._restoreGeneration;
    this.contextLost = true;
    this._restoring = true;
    this.pauseAnimationLoop();
    this.showContextLostBanner();
    this._restoreGeneration = generation;
    await nextFrame();
    if (this.disposed || generation !== this._restoreGeneration) return;

    this._createComposer();
    this._applyViewport();
    await this.loadTextures(() => {}, TEXTURE_DEFS, 0, 100);
    if (this.disposed || generation !== this._restoreGeneration) return;

    this._restoring = false;
    this.contextLost = false;
    this.hideContextLostBanner();
    this.started = true;
    this.lastFrame = performance.now();
    this.resumeAnimationLoop();
    if (this.callbacks.onContextRestored) this.callbacks.onContextRestored();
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
  _effectivePixelRatio() {
    const base = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    return Math.max(0.5, base * this.renderScale);
  }

  _applyViewport() {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const pr = this._effectivePixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, true);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.composer) {
      if (this.composer.setPixelRatio && this._composerPixelRatio !== pr) {
        this.composer.setPixelRatio(pr);
        this._composerPixelRatio = pr;
      }
      // composer.setSize() already forwards the drawing-buffer size to every
      // pass (bloom included). Resizing the bloom pass again with CSS pixels
      // would halve its mip chain and its memory accounting.
      this.composer.setSize(w, h);
    }
    if (this.cosmos) this.cosmos.setResolution(w * pr, h * pr);
  }

  /**
   * Window drags fire hundreds of resize events. Reallocating the composer's
   * half-float targets on each one spikes VRAM by hundreds of megabytes, so
   * the viewport settles once the drag pauses.
   */
  resize() {
    if (!this.renderer) return;
    window.clearTimeout(this._resizeTimer);
    this._resizeTimer = window.setTimeout(() => {
      this._resizeTimer = 0;
      this._applyViewport();
    }, 160);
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
    this._applyViewport();
  }

  setExposure(value) {
    if (this.renderer) this.renderer.toneMappingExposure = value;
  }

  setBloom(value) {
    if (this.bloomPass) this.bloomPass.strength = value;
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
    this._rafId = 0;
    if (!this.started || this.contextLost || this.disposed) return;
    this._rafId = requestAnimationFrame(this.animate);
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

    if (!this.capturing) {
      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    }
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
      exposure: this.renderer ? this.renderer.toneMappingExposure : 1,
      bloom: this.bloomPass ? this.bloomPass.strength : 0,
      starCount: this.cosmos ? this.cosmos.stats.galaxyStars : 0,
      audio: this.audio.enabled,
      contextLost: Boolean(this.contextLost),
      textureMb: this.textureMb,
      composerType: this.composerType || null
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
    if (this.capturing || !this.renderer || this.contextLost || !this.cosmos) return;
    this.capturing = true;
    const W = 3840, H = 2160;
    const oldAspect = this.camera.aspect;
    let target = null;
    try {
      // Render the frame into a short-lived 4K target and read it back. The
      // visible canvas is never resized, so there is no HUD reflow, no bloom
      // mip explosion and no dependency on the default framebuffer surviving
      // the async toBlob call (WebGL clears it after the JS task ends with
      // preserveDrawingBuffer:false). The target is disposed immediately.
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
      out.width = 1;
      out.height = 1;
      if (!blob) throw new Error('PNG encode returned no data');
      this._downloadBlob(blob, this._captureName('4k'));
      if (this.callbacks.onToast) this.callbacks.onToast('4K FRAME CAPTURED · 3840 × 2160 PNG');
    } catch (error) {
      // A 4K target needs ~66 MiB of transient VRAM. On a GPU that is already
      // close to its budget, fall back to the visible frame instead of
      // risking another context loss.
      console.warn('[ASTRALIS] 4K capture unavailable · falling back to viewport PNG', error);
      const dataUrl = this.captureFrameDataURL();
      if (dataUrl) {
        this._downloadDataURL(dataUrl, this._captureName('frame'));
        if (this.callbacks.onToast) this.callbacks.onToast('FRAME CAPTURED · VIEWPORT PNG');
      }
    } finally {
      if (target) {
        this.renderer.setRenderTarget(null);
        target.dispose();
      }
      const pr = this._effectivePixelRatio();
      this.camera.aspect = oldAspect;
      this.camera.updateProjectionMatrix();
      this.cosmos.setResolution(window.innerWidth * pr, window.innerHeight * pr);
      this.capturing = false;
      this.audio.tick(2260, 0.04, 0.08);
    }
  }

  /**
   * Viewport snapshot. With preserveDrawingBuffer:false the drawing buffer is
   * discarded as soon as the task yields, so the frame has to be rendered and
   * encoded synchronously — no extra GPU buffer is held between frames.
   */
  captureFrameDataURL(mime = 'image/png') {
    if (!this.renderer || !this.scene || !this.camera || this.contextLost) return null;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL(mime);
  }

  _captureName(suffix) {
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return `astralis_${ts}_${suffix}.png`;
  }

  _downloadBlob(blob, filename) {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(anchor.href), 4000);
  }

  _downloadDataURL(dataUrl, filename) {
    if (!dataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = filename;
    anchor.click();
  }

  /* ================================================================ *
   *  Teardown
   * ================================================================ */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.started = false;
    this.contextLost = true;
    this.pauseAnimationLoop();
    window.clearTimeout(this._resizeTimer);
    window.removeEventListener('resize', this.resize);

    if (this.canvas) {
      if (this._onContextLost) this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
      if (this._onContextRestored) this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);
      if (this._onContextCreationError) this.canvas.removeEventListener('webglcontextcreationerror', this._onContextCreationError, false);
    }

    if (this.cosmos) {
      this.cosmos.dispose();
      this.cosmos = null;
    }
    if (this.labelContainer) this.labelContainer.replaceChildren();
    this.labelLayer = null;

    if (this.measureLine) {
      this.measureLine.geometry.dispose();
      this.measureMaterial.dispose();
      this.scene?.remove(this.measureLine);
      this.measureLine = null;
    }
    for (const marker of [this.measureMarkerA, this.measureMarkerB]) {
      if (!marker) continue;
      if (marker.material) {
        if (marker.material.map) marker.material.map.dispose();
        marker.material.dispose();
      }
      this.scene?.remove(marker);
    }
    this.measureMarkerA = null;
    this.measureMarkerB = null;

    if (this.streaks) {
      this.camera?.remove(this.streaks);
      if (this.streakGeom) this.streakGeom.dispose();
      if (this.streakMat) this.streakMat.dispose();
      this.streaks = null;
    }

    if (this.composer) {
      try { this.composer.dispose(); } catch (error) { /* already lost */ }
      this.composer = null;
    }

    const textures = new Set(this.textures.values());
    for (const texture of textures) texture.dispose();
    this.textures.clear();
    this._textureBytes.clear();
    this.textureBytes = 0;

    if (this._contextBanner) {
      this._contextBanner.remove();
      this._contextBanner = null;
    }

    if (this.rig && typeof this.rig.dispose === 'function') this.rig.dispose();
    this.rig = null;
    if (this.audio && typeof this.audio.dispose === 'function') this.audio.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      // Drop the underlying GPU context too; the canvas is about to be
      // discarded, and leaving a 500 MB context attached is a leak.
      if (this.renderer.forceContextLoss) this.renderer.forceContextLoss();
      this.renderer = null;
    }

    if (this.scene) {
      if (this.camera) this.scene.remove(this.camera);
      this.scene.clear();
      this.scene = null;
    }
    this.camera = null;
    this._initPromise = null;
    this._booted = false;
  }
}

export { CAMERA_PRESETS, easeInOut, scaleLayerFor };
