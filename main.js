/**
 * ASTRALIS — interface orchestration.
 * Binds the WebGL observatory to the instrument shell: boot telemetry, epoch
 * transport, floating target inspector, range measurement, live space feed
 * (ISS / NOAA / mission news), grounded AI briefings, command palette, tour,
 * 4K capture, audio and keyboard control.
 */
import { AstralisEngine } from './engine.js';
import {
  OBJECT_MAP, SCALE_LAYERS, AU_KM, LY_KM,
  julianDate, searchObjects
} from './ephemeris.js';

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const C_KMS = 299792.458;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const LIVE_URL = '/api/live-space';
const LIVE_RATE_MS = 60_000;

const SCALE_META = [
  { name: 'SOLAR SYSTEM', readout: '0.39 — 48.5 AU · J2000 KEPLER' },
  { name: 'STELLAR NEIGHBORHOOD', readout: '4.2 LY — 8.5 KLY · 8,000 FIELD STARS' },
  { name: 'MILKY WAY', readout: '100,000 LY ACROSS · 130,000 STARS' },
  { name: 'OBSERVABLE UNIVERSE', readout: '93 GLY DIAMETER · 150 CLUSTERS' }
];

const FEATURED = ['earth', 'saturn', 'sgr-a', 'm31', 'bootes-void', 'orion-nebula', 'sun'];

const state = {
  selected: null,
  measure: { a: null, b: null },
  toastTimer: 0,
  paletteOpen: false,
  paletteIndex: 0,
  paletteResults: [],
  tour: false,
  tourTimer: 0,
  booted: false,
  feedOpen: false,
  telemetry: null,
  telemetryAt: 0,
  telemetryLoading: false,
  aiLoading: false,
  aiCache: new Map(),
  glLost: false,
  glReloadTimer: 0
};

/* ════════════════════════════════════════════════════════════════════════ *
 *  Formatting
 * ════════════════════════════════════════════════════════════════════════ */

const pad2 = (n) => String(n).padStart(2, '0');

function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function fmtDistanceKm(km, { short = false } = {}) {
  if (km == null || !Number.isFinite(km)) return '—';
  if (km === 0) return '0 km';
  const au = km / AU_KM;
  const ly = km / LY_KM;
  if (km < 300000) return `${fmtInt(km)} km`;
  if (ly >= 0.02) return `${ly >= 1000 ? fmtInt(ly) : ly.toFixed(ly >= 10 ? 1 : 2)} ly`;
  if (au >= 0.005) return `${au.toFixed(au >= 100 ? 0 : au >= 10 ? 1 : 2)} AU`;
  if (short) return `${(km / 1e6).toFixed(1)} M km`;
  return `${fmtInt(km)} km`;
}

function fmtDiameter(km) {
  if (km == null || !Number.isFinite(km)) return '—';
  if (km >= 0.02 * LY_KM) return `${(km / LY_KM).toFixed(2)} ly`;
  if (km >= 0.05 * AU_KM) return `${(km / AU_KM).toFixed(2)} AU`;
  if (km >= 1e6) return `${(km / 1e6).toFixed(2)} M km`;
  if (km >= 1000) return `${fmtInt(km)} km`;
  return `${km.toFixed(1)} km`;
}

function fmtLightTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  if (seconds < 90) return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
  if (seconds < 5400) return `${(seconds / 60).toFixed(1)} min`;
  if (seconds < 172800) return `${(seconds / 3600).toFixed(2)} h`;
  if (seconds < 3.156e7) return `${(seconds / 86400).toFixed(2)} d`;
  return `${(seconds / 3.156e7).toFixed(2)} yr`;
}

function fmtMeasure(km) {
  if (km == null) return '—';
  if (km < 0.02 * LY_KM) {
    const au = km / AU_KM;
    if (au >= 0.05) return `${au.toFixed(au >= 10 ? 2 : 3)} AU`;
    return `${fmtInt(km)} km`;
  }
  const ly = km / LY_KM;
  if (ly >= 1000) return `${fmtInt(ly)} ly`;
  if (ly >= 1) return `${ly.toFixed(2)} ly`;
  return `${ly.toFixed(4)} ly`;
}

function fmtDays(days) {
  if (!Number.isFinite(days)) return '—';
  if (days < 1) return `${(days * 24).toFixed(1)} h`;
  if (days < 365.25) return `${days.toFixed(days < 10 ? 2 : 0)} d`;
  if (days < 365250) return `${(days / 365.25).toFixed(1)} yr`;
  return `${fmtInt(days / 365.25)} yr`;
}

function fmtVelocity(kms) {
  if (!Number.isFinite(kms) || kms <= 0) return '—';
  if (kms >= 1000) return `${fmtInt(kms)} km/s`;
  if (kms >= 10) return `${kms.toFixed(1)} km/s`;
  return `${kms.toFixed(2)} km/s`;
}

function objName(id) {
  if (!id) return '—';
  const o = OBJECT_MAP.get(id);
  return (o?.name || id).toUpperCase();
}

function objMeta(o) {
  if (!o) return '';
  const bits = [];
  if (o.distanceLabel) bits.push(o.distanceLabel);
  else if (o.diameterKm) bits.push(fmtDiameter(o.diameterKm));
  else bits.push(String(o.type || '').toUpperCase());
  if (o.parent && OBJECT_MAP.get(o.parent)) bits.push(`ORBIT OF ${OBJECT_MAP.get(o.parent).name.toUpperCase()}`);
  return bits.join(' · ');
}

function typeLabel(o) {
  if (!o) return '—';
  return String(o.type || 'object').replace(/-/g, ' ').toUpperCase();
}

function classLabel(o) {
  if (!o) return '—';
  if (o.spectralClass) return o.spectralClass;
  if (Array.isArray(o.composition) && o.composition.length) {
    return o.composition.slice(0, 2).map((c) => c.name).join(' · ');
  }
  if (o.distanceLabel) return o.distanceLabel;
  return typeLabel(o);
}

function utcDateParts(date) {
  return {
    y: date.getUTCFullYear(),
    m: date.getUTCMonth(),
    d: date.getUTCDate(),
    hh: pad2(date.getUTCHours()),
    mm: pad2(date.getUTCMinutes()),
    ss: pad2(date.getUTCSeconds())
  };
}

/* ════════════════════════════════════════════════════════════════════════ *
 *  Toast
 * ════════════════════════════════════════════════════════════════════════ */

function toast(message, duration = 2600) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), duration);
}

/* ════════════════════════════════════════════════════════════════════════ *
 *  Boot
 * ════════════════════════════════════════════════════════════════════════ */

function setBootProgress(percent, text) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  const bar = $('boot-progress');
  if (bar) bar.style.width = `${pct}%`;
  const pctEl = $('boot-pct');
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (text) {
    const status = $('boot-status');
    if (status) status.textContent = text;
  }
}

function dismissBoot() {
  const boot = $('boot');
  if (!boot || state.booted) return;
  state.booted = true;
  setBootProgress(100, 'Observatory online');
  window.setTimeout(() => {
    boot.classList.add('is-done');
    window.setTimeout(() => { boot.hidden = true; }, 900);
  }, 520);
}

/**
 * A lost GPU context is not always fatal. The engine calls preventDefault()
 * on the event, which asks Chrome to restore the context instead of blocking
 * the page; three.js then rebuilds its GL state and the engine re-uploads
 * every texture one at a time. The boot panel doubles as a readable recovery
 * surface, and a reload is only forced if the browser never restores.
 */
function scheduleContextReload(delay = 15000) {
  window.clearTimeout(state.glReloadTimer);
  state.glReloadTimer = window.setTimeout(() => {
    if (!state.glLost) return;
    // A restore that is still re-uploading textures is healthy progress, not
    // a hang; only fall back to a reload once it has actually stalled.
    if (engine._restoring) {
      scheduleContextReload(6000);
      return;
    }
    let last = 0;
    try { last = Number(window.sessionStorage.getItem('astralis.glLostAt') || 0); } catch (error) { last = 0; }
    // Never trap a genuinely unsupported GPU in a reload loop.
    if (Date.now() - last < 30000) {
      const status = $('boot-status');
      if (status) status.textContent = 'OBSERVATORY PAUSED · RELOAD THE PAGE TO RESUME';
      return;
    }
    try { window.sessionStorage.setItem('astralis.glLostAt', String(Date.now())); } catch (error) { /* storage blocked */ }
    window.location.reload();
  }, delay);
}

function cancelContextReload() {
  window.clearTimeout(state.glReloadTimer);
  state.glReloadTimer = 0;
}

function showContextLost() {
  state.glLost = true;
  const boot = $('boot');
  if (boot) {
    boot.hidden = false;
    boot.classList.remove('is-done');
  }
  setBootProgress(0, 'GPU CONTEXT LOST · REBUILDING RENDERER');
  const status = $('boot-status');
  if (status) status.textContent = 'OBSERVATORY PAUSED · WAITING FOR THE GPU TO RESTORE THE CONTEXT';
  scheduleContextReload();
}

function showContextRestoreStart() {
  cancelContextReload();
  setBootProgress(4, 'GPU CONTEXT RESTORED · REBUILDING TEXTURES');
  const status = $('boot-status');
  if (status) status.textContent = 'OBSERVATORY RECOVERING · RE-UPLOADING TEXTURES SEQUENTIALLY';
}

function showContextRestored() {
  state.glLost = false;
  cancelContextReload();
  setBootProgress(100, 'Observatory online');
  const status = $('boot-status');
  if (status) status.textContent = 'OBSERVATORY ONLINE · GPU CONTEXT RESTORED';
  const boot = $('boot');
  if (boot) {
    boot.classList.add('is-done');
    window.setTimeout(() => { boot.hidden = true; }, 900);
  }
  toast('GPU CONTEXT RESTORED · TEXTURES RE-UPLOADED · RENDERER ONLINE', 4200);
}

function showContextRestoreFailed(error) {
  console.error('[ASTRALIS] context restore failed', error);
  state.glLost = true;
  const boot = $('boot');
  if (boot) {
    boot.hidden = false;
    boot.classList.remove('is-done');
  }
  setBootProgress(0, 'GPU CONTEXT LOST · MANUAL RELOAD REQUIRED');
  const status = $('boot-status');
  if (status) status.textContent = 'OBSERVATORY OFFLINE · RELOAD THE PAGE TO REBUILD THE GPU CONTEXT';
  scheduleContextReload(5000);
}

/* ════════════════════════════════════════════════════════════════════════ *
 *  Engine creation
 * ════════════════════════════════════════════════════════════════════════ */

const engine = new AstralisEngine({
  canvas: $('scene'),
  labelLayer: $('labels'),
  callbacks: {
    onReady: () => {
      dismissBoot();
      window.setTimeout(() => {
        toast('OBSERVATORY ONLINE · J2000 SYNCED · LIVE SPACE FEED ACQUIRING', 3600);
        flashScale(0);
      }, 900);
    },
    onScaleChange: (index) => setScaleUI(index),
    onContextLost: showContextLost,
    onContextRestoreStart: showContextRestoreStart,
    onContextRestored: showContextRestored,
    onContextRestoreFailed: showContextRestoreFailed,
    onModeChange: (mode) => {
      const btn = $('btn-orbit');
      if (btn) {
        btn.textContent = mode === 'FREE-FLY' ? 'FREE-FLY' : 'ORBIT';
        btn.classList.toggle('is-active', mode === 'FREE-FLY');
        btn.setAttribute('aria-pressed', String(mode === 'FREE-FLY'));
      }
      toast(mode === 'FREE-FLY'
        ? 'FREE FLIGHT · WASD + QE ROLL · SCROLL THROTTLE · SHIFT AFTERBURN'
        : 'ORBIT RIG · DRAG TO ORBIT · SCROLL TO ZOOM');
    },
    onSelect: (id) => applySelection(id),
    onMeasure: (m, pair) => renderMeasurement(m, pair),
    onToast: (message) => toast(message)
  }
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Scale rail
 * ════════════════════════════════════════════════════════════════════════ */

function setScaleUI(index) {
  const meta = SCALE_META[index] || SCALE_META[0];
  $$('.scale-btn').forEach((btn) => {
    const active = Number(btn.dataset.scale) === index;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  $('scale-index').textContent = pad2(index + 1);
  $('scale-name').textContent = meta.name;
  $('scale-readout').textContent = meta.readout;
  if (!state.tour) flashScale(index);
}

function flashScale(index) {
  const el = $('scale-flash');
  if (!el) return;
  el.querySelector('span').textContent = `SCALE ${pad2(index + 1)} · ${SCALE_LAYERS[index]?.label || ''}`;
  el.classList.remove('is-active');
  void el.offsetWidth;
  el.classList.add('is-active');
}

$$('.scale-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (state.tour) stopTour();
    engine.setScale(Number(btn.dataset.scale));
  });
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Floating target inspector
 * ════════════════════════════════════════════════════════════════════════ */

function applySelection(id, { pulse = true } = {}) {
  state.selected = id;
  const inspector = $('inspector');
  const measureBtn = $('btn-measure');
  if (measureBtn) measureBtn.classList.toggle('is-active', Boolean(engine.measureMode));
  if (!id) {
    inspector.classList.remove('is-locked');
    $('chip-target').textContent = 'NONE';
    $('track-state').textContent = 'FREE';
    $('track-state').classList.remove('is-live', 'is-ok');
    $('btn-track').textContent = '[ TRACK ]';
    $('btn-track').classList.remove('is-active');
    resetAiBrief();
    document.title = 'ASTRALIS — Observable Universe Observatory';
    return;
  }
  const o = OBJECT_MAP.get(id);
  if (!o) return;
  inspector.classList.add('is-locked');
  $('chip-target').textContent = o.name.toUpperCase();
  $('tel-name').textContent = o.name;
  $('tel-designation').textContent = (o.designation || o.id || id).toUpperCase();
  $('tel-type').textContent = typeLabel(o);
  $('tel-diameter').textContent = fmtDiameter(o.diameterKm);
  $('tel-class').textContent = classLabel(o);
  $('tel-velocity').textContent = fmtVelocity(o.orbitalVelocityKms);
  $('tel-period').textContent = o.orbitalPeriodDays
    ? fmtDays(o.orbitalPeriodDays)
    : o.rotationHours ? `${o.rotationHours.toFixed(1)} h spin` : '—';
  document.title = `ASTRALIS · ${o.name}`;
  if (pulse) {
    const chip = $('inspector-chip');
    void chip.offsetWidth;
  }
  resetAiBrief();
  renderTrackingState();
  $$('.astro-label').forEach((el) => {
    el.classList.toggle('is-selected', el.dataset.objectId === id);
  });
  refreshDossier();
}

function renderTrackingState() {
  const tracking = Boolean(state.selected) && engine.rig?.trackedId === state.selected;
  const el = $('track-state');
  el.textContent = tracking ? 'TRACKING' : 'FREE';
  el.classList.toggle('is-live', tracking);
  const btn = $('btn-track');
  if (btn) {
    btn.textContent = tracking ? '[ RELEASE ]' : '[ TRACK ]';
    btn.classList.toggle('is-active', tracking);
  }
}

function refreshDossier() {
  if (!state.selected || !engine.renderer) return;
  const t = engine.getObjectTelemetry(state.selected);
  if (!t) return;
  $('tel-sun').textContent = t.object.id === 'sun' ? 'SOLAR ORIGIN' : fmtDistanceKm(t.sunDistanceKm);
  $('tel-earth').textContent = t.object.id === 'earth' ? 'SURFACE' : fmtDistanceKm(t.earthDistanceKm);
  $('tel-light').textContent = t.object.id === 'sun'
    ? '8.32 min to Earth'
    : fmtLightTime(t.lightSeconds);
  $('tel-range').textContent = engine.formatRange(engine.rig ? engine.rig.radius : 0).text;
  renderTrackingState();
}

$('inspector-chip').addEventListener('click', openPalette);

/* ════════════════════════════════════════════════════════════════════════ *
 *  Measurements
 * ════════════════════════════════════════════════════════════════════════ */

function renderMeasurement(m, pair) {
  state.measure = pair || { a: null, b: null };
  const panel = $('measure-panel');
  const has = pair && (pair.a || pair.b);
  panel.hidden = !has;
  const btn = $('btn-measure');
  if (btn) btn.classList.toggle('is-active', Boolean(engine.measureMode));
  if (!has) {
    $('measure-a').textContent = '—';
    $('measure-b').textContent = '—';
    $('measure-value').textContent = '—';
    $('measure-sub').textContent = 'Select two objects to resolve separation.';
    return;
  }
  $('measure-a').textContent = objName(pair.a);
  $('measure-b').textContent = objName(pair.b);
  if (m) {
    $('measure-value').textContent = fmtMeasure(m.km);
    const extras = [];
    if (m.au >= 0.05) extras.push(`${m.au.toFixed(m.au >= 10 ? 2 : 3)} AU`);
    if (m.ly >= 0.01) extras.push(`${m.ly.toFixed(3)} LY`);
    $('measure-sub').textContent =
      `LIGHT TIME ${fmtLightTime(m.lightSeconds)} · VOYAGER 1 ${fmtDays(m.voyagerDays)}${extras.length ? ` · ${extras.join(' · ')}` : ''}`;
  } else {
    $('measure-value').textContent = '—';
    $('measure-sub').textContent = pair.a
      ? 'Origin locked. Select the second object.'
      : 'Select two objects to resolve separation.';
  }
}

function toggleMeasure() {
  const on = engine.setMeasureMode(!engine.measureMode);
  $('btn-measure')?.classList.toggle('is-active', on);
  if (on) {
    toast('RANGE MEASUREMENT · SELECT TWO OBJECTS · SAME SCALE LAYER', 3200);
  } else {
    toast('MEASUREMENT RELEASED');
  }
}

/* ════════════════════════════════════════════════════════════════════════ *
 *  Epoch clock & transport
 * ════════════════════════════════════════════════════════════════════════ */

let lastFpsPaint = 0;
let lastDatePaint = 0;

function refreshClock() {
  if (!engine.renderer) return;
  const snap = engine.getSnapshot();
  const nowMs = performance.now();

  if (nowMs - lastDatePaint > 200) {
    lastDatePaint = nowMs;
    const p = utcDateParts(snap.date);
    $('utc-clock').textContent = `${pad2(p.d)} ${MONTHS[p.m]} ${p.y} · ${p.hh}:${p.mm}:${p.ss} UTC`;
    $('time-state').textContent = snap.paused ? 'HOLD' : 'LIVE';
    $('time-state').classList.toggle('is-live', !snap.paused);
    $('time-state').classList.toggle('is-ok', snap.paused);
    $('btn-pause').textContent = snap.paused ? 'RESUME' : 'PAUSE';
    $('btn-pause').setAttribute('aria-pressed', String(snap.paused));
    syncRateButtons(snap.timeRate);
    renderTrackingState();
  }

  if (nowMs - lastFpsPaint > 320) {
    lastFpsPaint = nowMs;
    $('fps-display').textContent = `${Math.round(snap.fps)} FPS`;
  }

  if (state.selected) refreshDossier();
  if (state.measure.a && state.measure.b && engine.measureMode) {
    const m = engine.getMeasurement();
    if (m) renderMeasurement(m, state.measure);
  }
}

function formatRate(rate) {
  const abs = Math.abs(rate);
  if (Math.abs(abs - 1 / 86400) < 1e-9) return 'REAL-TIME';
  if (abs >= 300) return '1 YR / SEC';
  if (abs >= 1) return `${abs.toFixed(abs % 1 ? 1 : 0)} DAY / SEC`;
  return `${(abs * 86400).toFixed(2)} SEC / SEC`;
}

function syncRateButtons(rate) {
  const reverse = Number(rate) < 0;
  $('btn-reverse').classList.toggle('is-active', reverse);
  $('btn-reverse').setAttribute('aria-pressed', String(reverse));
  $$('#time-rates button').forEach((btn) => {
    const matches = Math.abs(Number(btn.dataset.rate) - Math.abs(rate)) < 1e-6;
    btn.classList.toggle('is-active', matches);
  });
}

$('btn-pause').addEventListener('click', () => {
  const paused = engine.togglePaused();
  toast(paused ? 'EPOCH HELD · SIMULATION PAUSED' : 'EPOCH LIVE · SIMULATION RESUMED');
});

$('btn-now').addEventListener('click', () => {
  engine.jd = julianDate();
  engine.paused = false;
  toast('EPOCH RESET TO UTC NOW');
  refreshClock();
});

$('btn-reverse').addEventListener('click', () => {
  const next = engine.timeRate >= 0 ? -Math.abs(engine.timeRate) : Math.abs(engine.timeRate);
  engine.setTimeRate(next);
  syncRateButtons(next);
  toast(next < 0 ? 'TIME FLOW REVERSED · EPOCH REWINDING' : 'TIME FLOW FORWARD');
});

$$('#time-rates button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const sign = engine.timeRate < 0 ? -1 : 1;
    const rate = Number(btn.dataset.rate) * sign;
    engine.setTimeRate(rate);
    syncRateButtons(rate);
    toast(`TIME RATE · ${formatRate(rate)}${sign < 0 ? ' · REVERSED' : ''}`);
  });
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Action buttons
 * ════════════════════════════════════════════════════════════════════════ */

$('btn-track').addEventListener('click', () => {
  if (!state.selected) { toast('NO TARGET · CLICK A BODY FIRST'); return; }
  const next = engine.rig?.trackedId !== state.selected;
  if (next) {
    engine.setTracking(true);
  } else {
    engine.setTracking(false);
  }
  renderTrackingState();
  toast(next ? `TRACKING ${objName(state.selected)}` : 'TRACKING RELEASED');
});

$('btn-measure').addEventListener('click', toggleMeasure);

$('btn-clear-measure').addEventListener('click', () => {
  engine.clearMeasure();
  toast('MEASUREMENT CLEARED');
});

$('btn-orbit').addEventListener('click', () => {
  engine.setMode(engine.rig?.mode === 'free-fly' ? 'orbit' : 'free-fly');
});

$('btn-reset').addEventListener('click', () => {
  if (state.tour) stopTour();
  engine.resetCamera();
  engine.clearSelection();
  engine.clearMeasure();
  toast('CAMERA RESET · TARGET RELEASED');
});

$('btn-capture').addEventListener('click', async () => {
  const btn = $('btn-capture');
  btn.disabled = true;
  try {
    await engine.capturePNG();
  } catch (error) {
    toast('CAPTURE FAILED · SEE CONSOLE');
    console.error('[ASTRALIS] capture failed', error);
  } finally {
    btn.disabled = false;
  }
});

$('btn-audio').addEventListener('click', () => {
  const enabled = engine.toggleAudio();
  const btn = $('btn-audio');
  btn.classList.toggle('is-active', Boolean(enabled));
  btn.setAttribute('aria-pressed', String(Boolean(enabled)));
});

$('btn-palette').addEventListener('click', openPalette);
$('btn-help').addEventListener('click', openHelp);
$('btn-help-close').addEventListener('click', closeHelp);

/* ════════════════════════════════════════════════════════════════════════ *
 *  Live space feed
 * ════════════════════════════════════════════════════════════════════════ */

function setFeedOpen(open) {
  state.feedOpen = Boolean(open);
  const feed = $('live-feed');
  feed.classList.toggle('is-open', state.feedOpen);
  feed.setAttribute('aria-hidden', String(!state.feedOpen));
  feed.inert = !state.feedOpen;
  $('inspector').classList.toggle('is-suppressed', state.feedOpen);
  const btn = $('btn-live');
  btn.classList.toggle('is-active', state.feedOpen);
  btn.setAttribute('aria-pressed', String(state.feedOpen));
  btn.setAttribute('aria-expanded', String(state.feedOpen));
  if (state.feedOpen) fetchTelemetry();
}

function setStatus(el, text, mode) {
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-live', mode === 'live');
  el.classList.toggle('is-ok', mode === 'ok');
}

function formatCoord(value, positive, negative) {
  if (!Number.isFinite(value)) return '—';
  return `${Math.abs(value).toFixed(4)}° ${value >= 0 ? positive : negative}`;
}

function renderTelemetry() {
  const data = state.telemetry;
  if (!data) return;
  const stamp = data.updatedAt ? new Date(data.updatedAt) : new Date();
  const p = utcDateParts(stamp);
  $('feed-updated').textContent = `SYNC ${p.hh}:${p.mm}:${p.ss} UTC`;
  $('btn-live').classList.add('is-synced');

  const iss = data.iss;
  if (iss) {
    $('iss-lat').textContent = formatCoord(iss.latitude, 'N', 'S');
    $('iss-lon').textContent = formatCoord(iss.longitude, 'E', 'W');
    $('iss-alt').textContent = Number.isFinite(iss.altitudeKm) ? `${fmtInt(iss.altitudeKm)} km` : '—';
    $('iss-vel').textContent = Number.isFinite(iss.velocityKmh) ? `${fmtInt(iss.velocityKmh)} km/h` : '—';
    setStatus($('iss-status'), iss.visibility === 'daylight' ? 'SUNLIT' : 'ECLIPSED', 'live');
    engine.setLiveISS(iss);
  } else {
    setStatus($('iss-status'), 'NO SIGNAL', '');
  }

  const weather = data.weather || {};
  const wind = weather.solarWind;
  const kp = weather.kp;
  if (wind && Number.isFinite(wind.speedKms)) {
    $('solar-wind').textContent = `${wind.speedKms.toFixed(1)} km/s`;
    if (Number.isFinite(wind.densityCm3)) {
      $('wx-note').textContent =
        `DSCOVR/ACE L1 · density ${wind.densityCm3.toFixed(1)} p/cm³ · ${wind.time || 'latest sample'}`;
    }
  } else {
    $('solar-wind').textContent = '—';
  }
  if (kp && Number.isFinite(kp.kp)) {
    $('kp-index').textContent = `${kp.kp.toFixed(2)} · ${kp.scale || ''}`.trim();
    $('kp-bar').style.width = `${Math.min(100, (kp.kp / 9) * 100).toFixed(1)}%`;
    $('kp-bar').classList.toggle('is-storm', kp.kp >= 5);
  } else {
    $('kp-index').textContent = '—';
    $('kp-bar').style.width = '0%';
  }
  setStatus($('wx-status'), data.degraded ? 'PARTIAL' : 'LIVE', data.degraded ? '' : 'live');

  renderNews(data.news || []);
}

function renderNews(items) {
  const list = $('news-list');
  list.innerHTML = '';
  const usable = items.slice(0, 5);
  if (!usable.length) {
    const note = document.createElement('p');
    note.className = 'feed__note';
    note.textContent = 'No headlines returned. The observatory feed will retry in 60 s.';
    list.appendChild(note);
    setStatus($('news-status'), 'NO SIGNAL', '');
    return;
  }
  for (const item of usable) {
    const a = document.createElement('a');
    a.className = 'news__item';
    a.href = item.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const title = document.createElement('strong');
    title.textContent = item.title;
    const meta = document.createElement('span');
    const when = item.publishedAt ? new Date(item.publishedAt) : null;
    const dateText = when && !Number.isNaN(when.getTime())
      ? `${pad2(when.getUTCDate())} ${MONTHS[when.getUTCMonth()]} · `
      : '';
    meta.textContent = `${dateText}${item.source}`;
    a.append(title, meta);
    list.appendChild(a);
  }
  setStatus($('news-status'), `${usable.length} ITEMS`, 'live');
}

async function fetchTelemetry({ force = false } = {}) {
  if (state.telemetryLoading) return;
  if (!force && state.telemetry && Date.now() - state.telemetryAt < LIVE_RATE_MS) {
    renderTelemetry();
    return;
  }
  state.telemetryLoading = true;
  setStatus($('iss-status'), 'SYNCING', '');
  setStatus($('wx-status'), 'SYNCING', '');
  setStatus($('news-status'), 'SYNCING', '');
  try {
    const response = await fetch(`${LIVE_URL}?mode=telemetry`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data || data.ok === false) throw new Error(data?.error || 'Live feed returned no data');
    state.telemetry = data;
    state.telemetryAt = Date.now();
    renderTelemetry();
  } catch (error) {
    console.warn('[ASTRALIS] live telemetry unavailable', error);
    setStatus($('iss-status'), 'OFFLINE', '');
    setStatus($('wx-status'), 'OFFLINE', '');
    setStatus($('news-status'), 'OFFLINE', '');
    $('feed-updated').textContent = 'LINK DOWN · RETRY IN 60 S';
    if (state.feedOpen) toast('LIVE FEED UNREACHABLE · LOCAL OBSERVATORY UNAFFECTED');
  } finally {
    state.telemetryLoading = false;
  }
}

function startLiveFeed() {
  fetchTelemetry();
  window.setInterval(() => {
    if (document.hidden) return;
    fetchTelemetry();
  }, LIVE_RATE_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - state.telemetryAt > LIVE_RATE_MS) fetchTelemetry();
  });
}

$('btn-live').addEventListener('click', () => setFeedOpen(!state.feedOpen));
$('btn-feed-close').addEventListener('click', () => setFeedOpen(false));

$('btn-locate-iss').addEventListener('click', () => {
  const located = engine.locateISS();
  if (located) {
    toast('ISS LOCATED · LOW EARTH ORBIT · LIVE GROUND TRACK', 3400);
    if (window.innerWidth <= 760) setFeedOpen(false);
  } else {
    toast('ISS NOT ACQUIRED · WAITING FOR THE NEXT TELEMETRY SYNC');
    fetchTelemetry({ force: true });
  }
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Grounded AI briefings
 * ════════════════════════════════════════════════════════════════════════ */

function currentTargetName() {
  if (state.selected) return OBJECT_MAP.get(state.selected)?.name || state.selected;
  return `${SCALE_META[engine.activeScale]?.name || 'OBSERVABLE UNIVERSE'} observatory view`;
}

function providerName(provider) {
  if (!provider) return 'LIVE AI';
  if (String(provider).includes('gemini')) return 'GEMINI 2.5';
  if (String(provider).includes('nvidia') || String(provider).includes('meta/')) return 'NVIDIA NIM';
  return String(provider).toUpperCase().slice(0, 22);
}

function setProvider(provider, offline = false) {
  const text = offline ? 'OFFLINE' : providerName(provider);
  for (const el of [$('ai-provider'), $('feed-provider')]) {
    if (!el) continue;
    el.textContent = text;
    el.classList.toggle('is-live', !offline);
    el.classList.toggle('is-ok', offline);
  }
}

function renderSources(container, sources) {
  container.innerHTML = '';
  if (!Array.isArray(sources) || !sources.length) return;
  for (const source of sources.slice(0, 5)) {
    if (!source?.url) continue;
    const a = document.createElement('a');
    a.href = source.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = source.title || source.url;
    container.appendChild(a);
  }
}

function resetAiBrief() {
  $('ai-brief').classList.remove('is-visible', 'is-loading', 'is-ready');
  $('ai-text').textContent = '';
  $('ai-sources').innerHTML = '';
  $('ai-provider').textContent = 'STANDBY';
  $('ai-provider').classList.remove('is-live', 'is-ok');
}

function showBriefLoading(into, targetName) {
  if (into === 'inspector') {
    const panel = $('ai-brief');
    panel.classList.add('is-visible', 'is-loading');
    panel.classList.remove('is-ready');
    $('ai-provider').textContent = 'THINKING';
    $('ai-provider').classList.add('is-live');
    $('ai-text').textContent = `Acquiring a live, sourced briefing on ${targetName}…`;
    $('ai-sources').innerHTML = '';
  } else {
    $('feed-brief').textContent = `Acquiring a live, sourced briefing on ${targetName}…`;
    $('feed-sources').innerHTML = '';
    $('feed-provider').textContent = 'THINKING';
    $('feed-provider').classList.add('is-live');
  }
}

function showBriefOffline(message, into) {
  const text = message || 'Add GEMINI_API_KEY or NVIDIA_API_KEY in .env or Vercel Environment Variables to enable live AI briefings.';
  setProvider(null, true);
  if (into === 'inspector') {
    const panel = $('ai-brief');
    panel.classList.add('is-visible');
    panel.classList.remove('is-loading', 'is-ready');
    $('ai-text').textContent = text;
    $('ai-sources').innerHTML = '';
    $('ai-provider').textContent = 'OFFLINE';
    $('ai-provider').classList.add('is-ok');
  } else {
    $('feed-brief').textContent = text;
    $('feed-sources').innerHTML = '';
    $('feed-provider').textContent = 'OFFLINE';
    $('feed-provider').classList.add('is-ok');
  }
}

function renderBrief(data, into) {
  setProvider(data.provider, false);
  if (into === 'inspector') {
    const panel = $('ai-brief');
    panel.classList.add('is-visible', 'is-ready');
    panel.classList.remove('is-loading');
    $('ai-text').textContent = data.text;
    renderSources($('ai-sources'), data.sources);
  } else {
    $('feed-brief').textContent = data.text;
    renderSources($('feed-sources'), data.sources);
  }
}

async function requestBriefing({ query = '', targetName = currentTargetName(), into = 'inspector' } = {}) {
  const cacheKey = `${targetName}|${query}|${engine.activeScale}`;
  const cached = state.aiCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 45_000) {
    renderBrief(cached.value, into);
    return cached.value;
  }
  if (state.aiLoading) { toast('AI BRIEFING ALREADY IN FLIGHT'); return null; }
  state.aiLoading = true;
  showBriefLoading(into, targetName);
  const body = { query, targetName };
  if (state.telemetry) {
    body.telemetry = {
      updatedAt: state.telemetry.updatedAt,
      iss: state.telemetry.iss,
      weather: state.telemetry.weather
    };
  }
  try {
    const response = await fetch(LIVE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data.ok || data.offline) {
      showBriefOffline(data.message, into);
      return null;
    }
    state.aiCache.set(cacheKey, { value: data, at: Date.now() });
    renderBrief(data, into);
    return data;
  } catch (error) {
    console.warn('[ASTRALIS] AI briefing unavailable', error);
    showBriefOffline('Live AI is unreachable right now. The observatory and telemetry remain fully operational; retry shortly.', into);
    return null;
  } finally {
    state.aiLoading = false;
  }
}

$('btn-ai-brief').addEventListener('click', () => {
  if (!state.selected) {
    toast('NO TARGET LOCKED · OPEN THE CATALOG TO ACQUIRE');
    openPalette();
    return;
  }
  requestBriefing({ into: 'inspector' });
});

$('btn-feed-brief').addEventListener('click', () => {
  setFeedOpen(true);
  requestBriefing({ into: 'feed' });
});

$('ask-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('ask-input');
  const query = input.value.trim();
  if (!query) { toast('ENTER A QUESTION FOR ASTRALIS AI'); return; }
  input.value = '';
  requestBriefing({ query, into: 'feed' });
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Auto tour
 * ════════════════════════════════════════════════════════════════════════ */

const TOUR_STOPS = [
  { id: 'sun', dwell: 9000 },
  { id: 'earth', dwell: 12000 },
  { id: 'saturn', dwell: 12000 },
  { id: 'alpha-centauri-a', dwell: 11000 },
  { id: 'orion-nebula', dwell: 12000 },
  { id: 'carina-nebula', dwell: 11000 },
  { id: 'sgr-a', dwell: 14000 },
  { id: 'm31', dwell: 12000 },
  { id: 'local-group', dwell: 11000 },
  { id: 'bootes-void', dwell: 12000 }
];

function startTour() {
  if (state.tour) return;
  state.tour = true;
  const btn = $('btn-tour');
  btn.classList.add('is-active');
  btn.setAttribute('aria-pressed', 'true');
  btn.textContent = 'STOP TOUR';
  toast('AUTO TOUR ENGAGED · TEN STATIONS · INTERACT TO RELEASE', 3600);
  runTour(0);
}

function runTour(index) {
  if (!state.tour) return;
  const stop = TOUR_STOPS[index % TOUR_STOPS.length];
  const veil = $('veil');
  veil.classList.add('is-active');
  window.setTimeout(() => {
    if (!state.tour) { veil.classList.remove('is-active'); return; }
    engine.focusObject(stop.id);
    refreshClock();
    veil.classList.remove('is-active');
  }, 560);
  state.tourTimer = window.setTimeout(() => runTour(index + 1), stop.dwell);
}

function stopTour(silent = false) {
  if (!state.tour) return;
  state.tour = false;
  window.clearTimeout(state.tourTimer);
  $('veil').classList.remove('is-active');
  const btn = $('btn-tour');
  btn.classList.remove('is-active');
  btn.setAttribute('aria-pressed', 'false');
  btn.textContent = 'TOUR';
  if (!silent) toast('AUTO TOUR RELEASED');
}

$('btn-tour').addEventListener('click', () => {
  if (state.tour) stopTour();
  else startTour();
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Command palette
 * ════════════════════════════════════════════════════════════════════════ */

const COMMANDS = [
  { id: 'scale-0', name: 'Scale 01 — Solar System', meta: 'SCALE · KEPLERIAN PLANETS, MOONS, BELTS', run: () => engine.setScale(0) },
  { id: 'scale-1', name: 'Scale 02 — Stellar Neighbourhood', meta: 'SCALE · 8,000 STARS, OORT CLOUD, NEBULAE', run: () => engine.setScale(1) },
  { id: 'scale-2', name: 'Scale 03 — Milky Way', meta: 'SCALE · 130,000 STARS, SGR A*', run: () => engine.setScale(2) },
  { id: 'scale-3', name: 'Scale 04 — Observable Universe', meta: 'SCALE · COSMIC WEB, LOCAL GROUP', run: () => engine.setScale(3) },
  { id: 'flight', name: 'Toggle free flight', meta: 'CAMERA · WASD + QE, SHIFT AFTERBURN', run: () => engine.setMode(engine.rig?.mode === 'free-fly' ? 'orbit' : 'free-fly') },
  { id: 'tour', name: 'Auto tour', meta: 'CINEMATIC · TEN STATIONS ACROSS FOUR SCALES', run: () => (state.tour ? stopTour() : startTour()) },
  { id: 'measure', name: 'Range measurement', meta: 'INSTRUMENT · SELECT TWO OBJECTS', run: toggleMeasure },
  { id: 'truescale', name: 'Toggle true scale', meta: 'OPTICS · PHYSICAL RADII & ORBITAL RATIOS', run: toggleTrueScale },
  { id: 'orbits', name: 'Toggle orbit curves', meta: 'OVERLAY · NASA/JPL ELLIPSES', run: toggleOrbits },
  { id: 'labels', name: 'Toggle labels', meta: 'OVERLAY · PROJECTED DESIGNATIONS', run: toggleLabels },
  { id: 'grid', name: 'Toggle polar grid', meta: 'OVERLAY · ECLIPTIC REFERENCE', run: toggleGrid },
  { id: 'habitable', name: 'Habitable zone', meta: 'OVERLAY · SOLAR SYSTEM ONLY', run: toggleHabitable },
  { id: 'reset', name: 'Reset camera', meta: 'CAMERA · RETURN TO DEFAULT ORBIT', run: () => { engine.resetCamera(); engine.clearSelection(); } },
  { id: 'capture', name: 'Capture 4K frame', meta: 'OUTPUT · 3840 × 2160 PNG', run: () => engine.capturePNG() },
  { id: 'audio', name: 'Observatory audio', meta: 'AUDIO · PROCEDURAL HARMONIC FIELD', run: () => { const on = engine.toggleAudio(); $('btn-audio').classList.toggle('is-active', Boolean(on)); } },
  { id: 'live', name: 'Live space feed', meta: 'TELEMETRY · ISS, NOAA WEATHER, NEWS, AI', run: () => setFeedOpen(true) },
  { id: 'brief', name: 'Generate live AI briefing', meta: 'AI · GROUNDED IN LIVE TELEMETRY', run: () => requestBriefing({ into: 'feed' }) },
  { id: 'help', name: 'Keyboard shortcuts', meta: 'MANUAL · NAVIGATION & OPTICS', run: openHelp }
];

function paletteEntries(query) {
  const q = query.trim().toLowerCase();
  const entries = [];
  const matchedCommands = COMMANDS.filter((c) => !q || c.name.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q));
  if (matchedCommands.length) {
    entries.push({ section: 'COMMANDS' });
    for (const c of matchedCommands) {
      entries.push({ label: c.name, meta: c.meta, kind: 'CMD', run: c.run });
    }
  }
  let objects;
  if (q) {
    objects = searchObjects(query, 20);
  } else {
    objects = FEATURED.map((id) => OBJECT_MAP.get(id)).filter(Boolean);
  }
  if (objects.length) {
    entries.push({ section: q ? 'MATCHING OBJECTS' : 'FEATURED TARGETS' });
    for (const o of objects) {
      entries.push({
        label: o.name,
        meta: objMeta(o),
        kind: `SCALE ${pad2((o.scaleLayer ?? 0) + 1)}`,
        run: () => engine.focusObject(o.id)
      });
    }
  }
  return entries;
}

function renderPalette(query = '') {
  const list = $('palette-list');
  const entries = paletteEntries(query);
  state.paletteResults = entries.filter((e) => !e.section);
  state.paletteIndex = Math.min(state.paletteIndex, Math.max(0, state.paletteResults.length - 1));
  list.innerHTML = '';
  let itemIndex = -1;
  for (const entry of entries) {
    if (entry.section) {
      const header = document.createElement('div');
      header.className = 'palette__section';
      header.textContent = entry.section;
      list.appendChild(header);
      continue;
    }
    itemIndex += 1;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette__item';
    btn.setAttribute('role', 'option');
    const active = itemIndex === state.paletteIndex;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.innerHTML = '';
    const main = document.createElement('span');
    main.className = 'palette__item-main';
    const name = document.createElement('span');
    name.className = 'palette__item-name';
    name.textContent = entry.label;
    const meta = document.createElement('span');
    meta.className = 'palette__item-meta';
    meta.textContent = entry.meta || '';
    main.append(name, meta);
    const kind = document.createElement('span');
    kind.className = 'palette__item-kind';
    kind.textContent = entry.kind || '';
    btn.append(main, kind);
    const idx = itemIndex;
    btn.addEventListener('mouseenter', () => {
      state.paletteIndex = idx;
      $$('.palette__item', list).forEach((el, i) => {
        el.classList.toggle('is-active', i === idx);
        el.setAttribute('aria-selected', String(i === idx));
      });
    });
    btn.addEventListener('click', () => executePalette(idx));
    list.appendChild(btn);
    if (active) {
      window.requestAnimationFrame(() => btn.scrollIntoView({ block: 'nearest' }));
    }
  }
  if (!state.paletteResults.length) {
    const empty = document.createElement('div');
    empty.className = 'palette__empty';
    empty.textContent = 'NO MATCH — TRY “EARTH”, “SGR A*”, “M31” OR A SCALE';
    list.appendChild(empty);
  }
  $('palette-count').textContent = `${state.paletteResults.length} RESULTS`;
}

function executePalette(index) {
  const entry = state.paletteResults[index];
  if (!entry) return;
  closePalette();
  entry.run();
}

function openPalette() {
  if (state.paletteOpen) { closePalette(); return; }
  state.paletteOpen = true;
  state.paletteIndex = 0;
  $('palette').hidden = false;
  const input = $('palette-input');
  input.value = '';
  renderPalette('');
  window.setTimeout(() => input.focus(), 20);
}

function closePalette() {
  state.paletteOpen = false;
  $('palette').hidden = true;
  $('palette-input').blur();
}

$('palette-input').addEventListener('input', (e) => {
  state.paletteIndex = 0;
  renderPalette(e.target.value);
});

$('palette-input').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = state.paletteResults.length;
    if (!n) return;
    state.paletteIndex = (state.paletteIndex + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    renderPalette(e.target.value);
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    executePalette(state.paletteIndex);
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closePalette();
  }
});

$('palette').addEventListener('pointerdown', (e) => {
  if (e.target === $('palette')) closePalette();
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Help
 * ════════════════════════════════════════════════════════════════════════ */

function openHelp() {
  if (state.paletteOpen) closePalette();
  $('help-layer').hidden = false;
}

function closeHelp() {
  $('help-layer').hidden = true;
}

$('help-layer').addEventListener('pointerdown', (e) => {
  if (e.target === $('help-layer')) closeHelp();
});

/* ════════════════════════════════════════════════════════════════════════ *
 *  Visual toggles
 * ════════════════════════════════════════════════════════════════════════ */

function toggleTrueScale() {
  engine.setTrueScale(!engine.trueScale);
  toast(`TRUE SCALE ${engine.trueScale ? 'ENGAGED' : 'RELEASED'} · ${engine.trueScale ? 'PHYSICAL RATIOS' : 'VISUAL COMPRESSION'}`);
}

function toggleOrbits() {
  engine.setOrbits(!engine.showOrbits);
  toast(`ORBIT CURVES ${engine.showOrbits ? 'ON' : 'OFF'}`);
}

function toggleLabels() {
  engine.setLabels(!engine.labelsEnabled);
  toast(`LABELS ${engine.labelsEnabled ? 'ON' : 'OFF'}`);
}

function toggleGrid() {
  engine.setGrid(!engine.showGrid);
  toast(`POLAR GRID ${engine.showGrid ? 'ON' : 'OFF'}`);
}

function toggleHabitable() {
  if (engine.activeScale !== 0) {
    engine.setScale(0);
    window.setTimeout(() => { engine.setHabitable(true); toast('HABITABLE ZONE · 0.95 — 1.40 AU'); }, 400);
    return;
  }
  engine.setHabitable(!engine.showHabitable);
  toast(`HABITABLE ZONE ${engine.showHabitable ? 'ON' : 'OFF'}`);
}

/* ════════════════════════════════════════════════════════════════════════ *
 *  Keyboard
 * ════════════════════════════════════════════════════════════════════════ */

function isTyping(e) {
  const t = e.target;
  return Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.paletteOpen) { closePalette(); return; }
    if (!$('help-layer').hidden) { closeHelp(); return; }
    if (state.feedOpen) { setFeedOpen(false); return; }
    if (engine.measureMode) { engine.clearMeasure(); toast('MEASUREMENT CLEARED'); return; }
    if (state.tour) { stopTour(); return; }
    engine.clearSelection();
    return;
  }

  if (isTyping(e)) return;

  const meta = e.metaKey || e.ctrlKey;
  if (meta && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
    return;
  }
  if (state.paletteOpen || !$('help-layer').hidden) return;

  const key = e.key.toLowerCase();
  if (['1', '2', '3', '4'].includes(key)) {
    if (state.tour) stopTour();
    engine.setScale(Number(key) - 1);
    return;
  }
  if (key === 'f') { engine.setMode(engine.rig?.mode === 'free-fly' ? 'orbit' : 'free-fly'); return; }
  if (key === 't') { if (state.tour) stopTour(); else startTour(); return; }
  if (key === 'm') { toggleMeasure(); return; }
  if (key === 'r') { engine.resetCamera(); engine.clearSelection(); toast('CAMERA RESET'); return; }
  if (key === 'c') { $('btn-capture').click(); return; }
  if (key === 'a') { $('btn-audio').click(); return; }
  if (key === 'l') { toggleLabels(); return; }
  if (key === 'o') { toggleOrbits(); return; }
  if (key === 'g') { toggleGrid(); return; }
  if (key === 'h') { toggleHabitable(); return; }
  if (key === 'v') { setFeedOpen(!state.feedOpen); return; }
  if (e.key === '?') { openHelp(); return; }
  if (key === ' ' || e.code === 'Space') {
    e.preventDefault();
    engine.togglePaused();
    return;
  }
  if (key === '[') { engine.stepTime(-1); toast('EPOCH −1 DAY'); return; }
  if (key === ']') { engine.stepTime(1); toast('EPOCH +1 DAY'); }
});

/* Stop a tour when the observer takes the controls. */
$('scene').addEventListener('pointerdown', () => { if (state.tour) stopTour(true); }, { passive: true });
$('scene').addEventListener('wheel', () => { if (state.tour) stopTour(true); }, { passive: true });

/* ════════════════════════════════════════════════════════════════════════ *
 *  Boot & main loop
 * ════════════════════════════════════════════════════════════════════════ */

async function start() {
  try {
    await engine.init((pct, message) => setBootProgress(pct, message));
    state.glLost = false;
    setBootProgress(100, 'Observatory online');
    if (engine.selectedId) applySelection(engine.selectedId, { pulse: false });
    syncRateButtons(engine.timeRate);
    refreshClock();
    startLiveFeed();
    window.setInterval(refreshClock, 250);
    if (engine.debug) {
      console.info(
        `[ASTRALIS] renderer ready · composer ${engine.composerType} · ` +
        `pixel ratio ${engine._effectivePixelRatio().toFixed(2)} · ` +
        `MAX_TEXTURE_SIZE ${engine.maxTextureSize}`
      );
      engine.whenIdle().then(() => {
        const snap = engine.getSnapshot();
        console.info(
          `[ASTRALIS] texture residency ≈ ${snap.textureMb} MiB · ` +
          `${engine.renderer?.info.memory.textures} textures · ` +
          `${engine.renderer?.info.memory.geometries} geometries`
        );
      });
    }
  } catch (error) {
    setBootProgress(0, 'INITIALISATION FAILED — WEBGL2 OR TEXTURE ACCESS UNAVAILABLE');
    const status = $('boot-status');
    if (status) status.textContent = `OBSERVATORY OFFLINE · ${error.message}`;
    console.error('[ASTRALIS] boot failure', error);
  }
}

start();

if (location.search.includes('debug')) window.__ASTRALIS__ = engine;
