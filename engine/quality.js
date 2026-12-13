/**
 * ASTRALIS — universal quality governor.
 *
 * One place decides how much GPU the observatory is allowed to touch. The
 * tier is detected once at boot from live WebGL capabilities (not user-agent
 * guesswork) and can be overridden from Settings. Every renderer setting,
 * texture budget, particle count and geometry resolution derives from here,
 * which is how a 2019 budget Android phone and an RTX 4050 see the same sky
 * without either one losing its WebGL context.
 */

export const TIER_ORDER = ['AUTO', 'LOW', 'MED', 'HIGH', 'ULTRA'];
export const ADAPTIVE_TIERS = ['LOW', 'MED', 'HIGH', 'ULTRA'];

const STORAGE_KEY = 'astralis.quality.v3';

/**
 * Full capability envelope per tier. `keyTextureMax` applies to the objects a
 * visitor actually looks at first (Earth, Moon, Saturn, skybox); everything
 * else is capped at `textureMax`.
 */
export const TIERS = {
  LOW: {
    id: 'LOW',
    label: 'Low',
    blurb: 'Phones & integrated graphics · additive glow, no post-processing',
    pixelRatio: 1.0,
    textureMax: 1024,
    keyTextureMax: 1024,
    anisotropy: 2,
    sphereWidth: 48,
    sphereHeight: 32,
    particles: 0.25,
    bloom: false,
    bloomStrength: 0,
    shadows: false,
    antialias: false,
    labels: 8,
    starfield: false,
    composerScale: 0.5,
    glowSprites: true,
    maxPixelRatio: 1.0,
    textureBudget: 48
  },
  MED: {
    id: 'MED',
    label: 'Medium',
    blurb: 'Standard laptops · 2K key textures, soft bloom, 50% density',
    pixelRatio: 1.25,
    textureMax: 1024,
    keyTextureMax: 2048,
    anisotropy: 4,
    sphereWidth: 64,
    sphereHeight: 48,
    particles: 0.5,
    bloom: true,
    bloomStrength: 0.42,
    shadows: false,
    antialias: true,
    labels: 14,
    starfield: true,
    composerScale: 0.6,
    glowSprites: true,
    maxPixelRatio: 1.25,
    textureBudget: 80
  },
  HIGH: {
    id: 'HIGH',
    label: 'High',
    blurb: 'Dedicated GPU · 4K Earth, 2K worlds, full bloom, 100% density',
    pixelRatio: 1.5,
    textureMax: 1024,
    keyTextureMax: 4096,
    anisotropy: 8,
    sphereWidth: 96,
    sphereHeight: 64,
    particles: 1,
    bloom: true,
    bloomStrength: 0.52,
    shadows: true,
    antialias: true,
    labels: 20,
    starfield: true,
    composerScale: 0.7,
    glowSprites: true,
    maxPixelRatio: 1.5,
    textureBudget: 132
  },
  ULTRA: {
    id: 'ULTRA',
    label: 'Ultra',
    blurb: 'High-end GPU · 4K Earth & skybox, deep bloom, full density',
    pixelRatio: 1.5,
    textureMax: 2048,
    keyTextureMax: 4096,
    anisotropy: 12,
    sphereWidth: 96,
    sphereHeight: 64,
    particles: 1,
    bloom: true,
    bloomStrength: 0.72,
    shadows: true,
    antialias: true,
    labels: 28,
    starfield: true,
    composerScale: 0.8,
    glowSprites: true,
    maxPixelRatio: 1.5,
    textureBudget: 176
  }
};

/**
 * A lost context must never repeat on the next boot. The recovery path drops
 * one tier and stores the ceiling for this tab only; a manual tier choice in
 * Settings clears it.
 */
const SAFE_KEY = 'astralis.safe-tier.v1';

function readSafeTier() {
  try {
    const value = sessionStorage.getItem(SAFE_KEY);
    return value && TIERS[value] ? value : null;
  } catch {
    return null;
  }
}

function clearSafeTier() {
  try { sessionStorage.removeItem(SAFE_KEY); } catch { /* private mode */ }
}

function readPreference() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return TIER_ORDER.includes(raw) ? raw : 'AUTO';
  } catch {
    return 'AUTO';
  }
}

export function savePreference(value) {
  if (!TIER_ORDER.includes(value)) return 'AUTO';
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode */ }
  return value;
}

function readRenderer(gl) {
  if (!gl) return { vendor: '', renderer: '', maxTexture: 0 };
  let renderer = '';
  let vendor = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '');
    }
  } catch { /* privacy-hardened browsers expose nothing */ }
  if (!renderer) {
    try { renderer = String(gl.getParameter(gl.RENDERER) || ''); } catch { /* ignore */ }
  }
  let maxTexture = 0;
  try { maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0; } catch { /* ignore */ }
  return { vendor, renderer, maxTexture };
}

function probeWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
      || canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) return null;
    const info = readRenderer(gl);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return info;
  } catch {
    return null;
  }
}

/**
 * Decide a tier from real signals. Deliberately conservative: it is much
 * cheaper to add ULTRA in Settings than to recover a lost context.
 */
export function detectTier() {
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const memory = Number(navigator.deviceMemory) || 4;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touch = navigator.maxTouchPoints > 0 || coarse;
  const width = Math.min(window.screen?.width || 1280, window.screen?.height || 800);
  const gl = probeWebGL();
  const renderer = (gl?.renderer || '').toLowerCase();
  const vendor = (gl?.vendor || '').toLowerCase();
  const maxTexture = gl?.maxTexture || 4096;

  const mobile = touch && Math.min(window.innerWidth || width, width) <= 1024;
  const apple = /apple|metal/.test(renderer) || /apple/.test(vendor);
  const adreno = /adreno/.test(renderer);
  const mali = /mali/.test(renderer);
  const powerVr = /powervr/.test(renderer);
  const intel = /intel/.test(renderer);
  const software = /swiftshader|llvmpipe|software|basic render/.test(renderer);
  const dedicated = /(nvidia|geforce|rtx|quadro|radeon rx|radeon pro|arc a|arc b)/.test(renderer)
    && !/intel/.test(renderer);
  const highEndGpu = /rtx\s?(40|50)\d\d|rx\s?(7|9)\d\d\d|arc\s?b\d/.test(renderer);
  const lowMobileGpu = /adreno\s?[1-6]\d\d|mali-[gt][1-7]\d|powervr\s?(sgx|ge8)/.test(renderer);

  if (software || maxTexture < 2048) return 'LOW';

  if (mobile || touch) {
    if (lowMobileGpu && cores <= 8) return 'LOW';
    if ((adreno && cores >= 8) || (apple && !/iphone|ipad/.test(navigator.userAgent) === false) || highEndGpu) {
      return 'MED';
    }
    if (adreno && cores >= 8 && width >= 800) return 'MED';
    return 'LOW';
  }

  // HIGH is only handed out when the renderer string proves a dedicated GPU.
  // Browsers that hide the renderer (privacy hardening, some VMs) look like
  // "8 cores, 8 GB" and would otherwise receive 400 MB of textures on an
  // integrated chip. AUTO never assigns ULTRA: even a proven laptop GPU can
  // hit a browser or driver texture ceiling, and ULTRA stays one click away
  // in Settings for anyone who wants the deepest budget.
  if (dedicated && cores >= 8 && memory >= 8 && maxTexture >= 8192) {
    return 'HIGH';
  }
  if (intel || cores >= 4) return 'MED';
  return 'LOW';
}

export function resolveTier(preference = readPreference()) {
  let tier = preference !== 'AUTO' && TIERS[preference]
    ? TIERS[preference]
    : (TIERS[detectTier()] || TIERS.MED);
  const safe = readSafeTier();
  if (safe && TIER_ORDER.indexOf(tier.id) > TIER_ORDER.indexOf(safe)) tier = TIERS[safe];
  return tier;
}

/**
 * Clamp an arbitrary tier to the hard ceiling its GPU reports. A LOW phone
 * must never receive 4096 textures even if the visitor picks ULTRA.
 */
export function clampTier(tier, glMaxTexture = 4096) {
  const clone = { ...tier };
  if (glMaxTexture && glMaxTexture < 4096) {
    clone.keyTextureMax = Math.min(clone.keyTextureMax, glMaxTexture);
    clone.textureMax = Math.min(clone.textureMax, glMaxTexture);
  }
  clone.pixelRatio = Math.max(0.75, Math.min(tier.pixelRatio, window.devicePixelRatio || 1));
  return clone;
}

export class QualityController {
  constructor() {
    // A recovery reload pins AUTO to a safe ceiling; otherwise the visitor's
    // saved preference wins.
    this.preference = readSafeTier() ? 'AUTO' : readPreference();
    this.detected = detectTier();
    this.tier = clampTier(resolveTier(this.preference));
    this.gl = readRenderer(null);
  }

  get isAuto() { return this.preference === 'AUTO'; }
  get label() { return this.isAuto ? `AUTO · ${this.tier.id}` : this.tier.label; }
  get isLowestTier() { return this.tier.id === 'LOW'; }

  set(preference) {
    // An explicit choice is the visitor overriding our safety guess.
    clearSafeTier();
    this.preference = savePreference(preference);
    this.tier = clampTier(resolveTier(this.preference));
    return this.tier;
  }

  /**
   * Called after a lost context. Drops one tier, pins that ceiling for this
   * tab and returns the new id. The caller reloads so the renderer, composer,
   * materials and geometry are all rebuilt at the smaller budget.
   */
  downgradeForRecovery() {
    const order = ['LOW', 'MED', 'HIGH', 'ULTRA'];
    const current = Math.max(0, order.indexOf(this.tier.id));
    const next = order[Math.max(0, current - 1)];
    try { sessionStorage.setItem(SAFE_KEY, next); } catch { /* private mode */ }
    this.preference = 'AUTO';
    this.tier = clampTier(TIERS[next]);
    return next;
  }

  /** Replace this.tier's texture caps with the real GL ceiling. */
  applyGlLimits(renderer) {
    try {
      const gl = renderer.getContext();
      const max = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
      this.tier = clampTier(this.tier, max);
    } catch { /* defaults are already safe */ }
    return this.tier;
  }

  particleCount(fullCount) {
    return Math.max(24, Math.round(fullCount * this.tier.particles));
  }
}

/** Convenience for consumers that only need the current tier. */
export function createQuality() {
  return new QualityController();
}
