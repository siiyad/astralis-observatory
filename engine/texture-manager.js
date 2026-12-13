/**
 * ASTRALIS — progressive, tier-aware texture streaming.
 *
 * The GPU is never handed eight 8K bitmaps in one frame. Each JPEG is decoded
 * off the main thread into an ImageBitmap, downscaled to the active quality
 * budget, uploaded exactly once, and then released with bitmap.close(). Earth,
 * the Sun and the skybox hold the door; every outer world streams behind them,
 * one texture at a time, while the visitor is already exploring.
 *
 * Materials are created from stable placeholder Texture objects in `get()`,
 * and those same objects are re-pointed at the real bitmap later. No layer has
 * to know whether its map has arrived yet — it simply renders.
 */
import * as THREE from 'three';

const MANIFEST = {
  'earth-day': {
    file: '4k_earth_daymap.jpg', w: 4096, key: true, srgb: true,
    placeholder: '#194b73'
  },
  'earth-night': {
    file: '4k_earth_nightmap.jpg', w: 4096, key: true, srgb: true,
    placeholder: '#06090d'
  },
  'earth-clouds': {
    file: '4k_earth_clouds.jpg', w: 4096, key: true, srgb: true,
    // Black placeholder means zero cloud alpha until the real map arrives;
    // a white placeholder would wrap the planet in a featureless veil.
    placeholder: '#000000'
  },
  'earth-normal': {
    file: 'earth_normal_2048.jpg', w: 2048, key: true, srgb: false, placeholder: '#8080ff'
  },
  'earth-specular': {
    file: 'earth_specular_2048.jpg', w: 2048, key: true, srgb: false, placeholder: '#ffffff'
  },
  sun: {
    file: '8k_sun.jpg', w: 4096, key: true, srgb: true, placeholder: '#ff9a3c'
  },
  skybox: {
    file: '4k_stars_milky_way.jpg', w: 4096, key: true,
    srgb: true, background: true, placeholder: '#02040a'
  },
  mercury: { file: '4k_mercury.jpg', w: 4096, srgb: true, placeholder: '#8c8781' },
  venus: { file: '4k_venus_atmosphere.jpg', w: 4096, srgb: true, placeholder: '#c9a875' },
  mars: { file: '4k_mars.jpg', w: 4096, srgb: true, placeholder: '#9c5a35' },
  jupiter: { file: '8k_jupiter.jpg', w: 4096, key: false, srgb: true, placeholder: '#b59271' },
  saturn: {
    file: '8k_saturn.jpg', w: 4096, key: true, srgb: true, placeholder: '#c7b083'
  },
  'saturn-ring': {
    file: '8k_saturn_ring_alpha.png', w: 8192, key: true, srgb: true, placeholder: '#c7b083'
  },
  uranus: { file: '2k_uranus.jpg', w: 2048, srgb: true, placeholder: '#8fc7ce' },
  neptune: { file: '2k_neptune.jpg', w: 2048, srgb: true, placeholder: '#3f5fae' },
  moon: { file: '4k_moon.jpg', w: 4096, key: true, srgb: true, placeholder: '#a9a59b' }
};

const TOTAL_TEXTURES = Object.keys(MANIFEST).length;

function normalizeName(name) {
  return MANIFEST[name] ? name : 'earth-day';
}

function makePlaceholder(hex) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = hex || '#222222';
  ctx.fillRect(0, 0, 4, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, 4, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Resize while decoding where the browser supports it; fall back to a
 * canvas pass only when necessary. Returns an ImageBitmap or canvas.
 */
async function decodeImage(url, maxWidth) {
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`texture ${response.status}`);
  const blob = await response.blob();

  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, {
        resizeWidth: Math.max(64, maxWidth),
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'default'
      });
    } catch {
      try {
        const full = await createImageBitmap(blob);
        if (full.width <= maxWidth) return full;
        const ratio = maxWidth / full.width;
        const canvas = document.createElement('canvas');
        canvas.width = maxWidth;
        canvas.height = Math.max(1, Math.round(full.height * ratio));
        canvas.getContext('2d').drawImage(full, 0, 0, canvas.width, canvas.height);
        full.close();
        return canvas;
      } catch { /* fall through to <img> */ }
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = objectUrl;
    });
    if (image.naturalWidth <= maxWidth) return image;
    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = Math.max(1, Math.round(image.naturalHeight * (maxWidth / image.naturalWidth)));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export class TextureManager {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.tier = quality.tier;
    this.textures = new Map();
    this.loading = new Map();
    this.failed = new Set();
    this.loadedNames = [];
    this.bytesApprox = 0;
    this.listeners = new Set();
    this.backgroundStarted = false;
    this.backgroundQueue = [];
    this.backgroundRunning = false;
    this.destroyed = false;

    for (const [name, entry] of Object.entries(MANIFEST)) {
      const tex = makePlaceholder(entry.placeholder);
      tex.name = name;
      tex.colorSpace = entry.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      if (entry.background) tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.anisotropy = Math.min(this.tier.anisotropy, 8);
      this.textures.set(name, tex);
    }
  }

  onProgress(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const total = TOTAL_TEXTURES;
    const done = Math.min(total, this.loadedNames.length);
    for (const fn of this.listeners) {
      try { fn(done / total, this.loadedNames[this.loadedNames.length - 1] || ''); } catch { /* noop */ }
    }
  }

  get(name) {
    return this.textures.get(normalizeName(name));
  }

  maxWidthFor(name) {
    const key = normalizeName(name);
    const entry = MANIFEST[key];
    if (!entry) return this.tier.textureMax;

    let cap = entry.key ? this.tier.keyTextureMax : this.tier.textureMax;
    if (entry.key && this.tier.id !== 'LOW') {
      // Keep one hero Earth map at 4K; the rest of the key set stays at 2K.
      // This removes the wall of 4K allocations that can make ANGLE drop a
      // context on laptops, while keeping the planet's close-up crisp.
      const hero = key === 'earth-day'
        || (key === 'skybox' && this.tier.id === 'ULTRA');
      if (!hero) cap = Math.min(cap, 2048);
    }

    let target = Math.min(cap, entry.w || cap);

    // The decoded-memory ceiling is the last line of defence. Core maps load
    // first, so an outer world absorbs a downscale instead of Earth or the
    // skybox. The estimate assumes a 2:1 equirectangular map.
    const budget = (this.tier.textureBudget || 160) * 1048576;
    const estimate = (width) => width * Math.ceil(width / 2) * 4;
    while (target > 512 && this.bytesApprox + estimate(target) > budget) {
      target = Math.max(512, Math.floor(target / 2));
    }
    return target;
  }

  sourceFor(name) {
    return MANIFEST[normalizeName(name)].file;
  }

  load(name) {
    const key = normalizeName(name);
    if (this.destroyed) return Promise.resolve(null);
    if (this.loading.has(key)) return this.loading.get(key);
    const promise = (async () => {
      const entry = MANIFEST[key];
      if (!entry) return null;
      const url = `./textures/${this.sourceFor(key)}`;
      try {
        const image = await decodeImage(url, this.maxWidthFor(key));
        const tex = this.textures.get(key);
        // Immutable texStorage allocations cannot be enlarged in place. Drop
        // the 4×4 placeholder allocation before pointing the same texture at
        // the decoded map, then upload the real dimensions immediately.
        try { tex.dispose(); } catch { /* noop */ }
        tex.image = image;
        tex.needsUpdate = true;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        this.bytesApprox += Math.round((image.width || 1024) * (image.height || 512) * 4);
        try {
          // Upload immediately, then release the decoded bitmap so the tab
          // never holds two copies of an 8K world in JS + GPU memory.
          this.renderer.initTexture(tex);
        } catch { /* renderer may not be ready yet */ }
        if (typeof image.close === 'function') image.close();
        if (!this.loadedNames.includes(key)) this.loadedNames.push(key);
        this.failed.delete(key);
        this.emit();
        return tex;
      } catch {
        this.failed.add(key);
        this.emit();
        return null;
      } finally {
        this.loading.delete(key);
      }
    })();
    this.loading.set(key, promise);
    return promise;
  }

  /**
   * Earth + Sun + skybox, loaded before the intro overlay is dismissed.
   * `onEarthReady` fires the instant the five Earth maps are resident, so the
   * observatory can open on a finished planet without waiting for the Sun or
   * the panorama to finish decoding.
   */
  async preloadCore(onStep, onEarthReady) {
    const groups = [
      ['earth-day', 'earth-night', 'earth-clouds', 'earth-normal', 'earth-specular'],
      ['sun'],
      ['skybox']
    ];
    const total = groups.reduce((sum, group) => sum + group.length, 0);
    let step = 0;
    for (let index = 0; index < groups.length; index++) {
      for (const name of groups[index]) {
        // One decode at a time: five concurrent 8K JPEGs can exhaust both
        // the JS heap and a shared-memory GPU before the first frame.
        await this.load(name);
        step += 1;
        if (onStep) onStep(step, total, name);
      }
      if (index === 0 && onEarthReady) onEarthReady();
    }
    this.emit();
  }

  /** Queue the long tail; one-at-a-time and interruptible. */
  streamRemaining(order = ['moon', 'mars', 'jupiter', 'saturn', 'saturn-ring', 'venus', 'mercury', 'uranus', 'neptune']) {
    if (this.backgroundStarted) return;
    this.backgroundStarted = true;
    this.backgroundQueue = [...order];
    this.drain();
  }

  async drain() {
    if (this.backgroundRunning) return;
    this.backgroundRunning = true;
    while (this.backgroundQueue.length && !this.destroyed) {
      const name = this.backgroundQueue.shift();
      await this.load(name);
      // Yield to interaction, focus and paint between worlds.
      await new Promise((resolve) => setTimeout(resolve, 90));
    }
    this.backgroundRunning = false;
  }

  /** Re-upload after a context restore; bitmaps were closed on purpose. */
  async reloadAll() {
    this.backgroundStarted = false;
    this.backgroundRunning = false;
    this.loading.clear();
    this.bytesApprox = 0;
    const names = [...this.loadedNames];
    this.loadedNames = [];
    for (const name of names) await this.load(name);
  }

  get stats() {
    return {
      loaded: this.loadedNames.length,
      total: Object.keys(MANIFEST).length,
      mb: Math.round(this.bytesApprox / 1048576),
      budgetMb: this.tier.textureBudget || 0,
      failed: [...this.failed]
    };
  }

  dispose() {
    this.destroyed = true;
    this.listeners.clear();
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
  }
}

export { MANIFEST };
