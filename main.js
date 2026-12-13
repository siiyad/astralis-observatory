/**
 * ASTRALIS — application shell.
 *
 * Wires the engine, the editorial interface and the live feeds together. No
 * framework, no build step, no login: the catalogue is local, the ephemeris is
 * computed in the browser, and only the two serverless routes touch a network
 * service (and never with a key in the client).
 */
import { createQuality } from './engine/quality.js';
import { AstralisEngine } from './engine/engine.js';
import { IntroLoader } from './ui/intro-loader.js';
import { DocumentationDrawer } from './ui/documentation.js';
import { SearchPanel, StoriesPanel, SettingsPanel } from './ui/panels.js';
import { AIInterface } from './ui/ai.js';
import { HUD } from './ui/hud.js';
import {
  SCALES, OBJECT_MAP, getObject, scaleFor
} from './cosmos/ephemeris.js';

const $ = (id) => document.getElementById(id);

function bootstrap() {
  const quality = createQuality();

  const intro = new IntroLoader($('intro'), { onEnter: () => engine?.start() });
  let engine = null;
  let recoveryTimer = null;

  try {
    engine = new AstralisEngine({
      canvas: $('scene-canvas'),
      labelLayer: $('label-layer'),
      quality,
      onSelect: (id) => openDoc(id),
      onSurface: (surface) => hud?.showSurface(surface),
      onScaleChange: (scaleId) => {
        hud?.setActiveScale(scaleId);
        hud?.setSelectedObject(null);
        hud?.hideSurface();
        drawer?.close();
      },
      onModeChange: (mode) => hud?.setFlightMode(mode === 'flight'),
      onContext: (state) => {
        if (state === 'lost') {
          hud?.toast('GPU memory limit reached. Restarting at a safer quality tier…', 9000);
          if (recoveryTimer) return;
          // A lost context cannot always be rebuilt on the same budget. Give
          // the engine five seconds to restore in place, then drop one tier
          // and reload so renderer, composer and materials all rebuild small.
          recoveryTimer = setTimeout(() => {
            recoveryTimer = null;
            const wasLowest = quality.isLowestTier;
            let lowTried = false;
            try { lowTried = sessionStorage.getItem('astralis.low-recovery') === '1'; } catch { /* private mode */ }
            quality.downgradeForRecovery();
            if (wasLowest) {
              if (lowTried) {
                hud?.toast('WebGL could not be restored. Reload the page or try another browser.', 0);
                return;
              }
              try { sessionStorage.setItem('astralis.low-recovery', '1'); } catch { /* private mode */ }
            }
            window.location.reload();
          }, 5000);
        } else {
          if (recoveryTimer) {
            clearTimeout(recoveryTimer);
            recoveryTimer = null;
          }
          hud?.toast('Renderer restored. Textures are streaming back in.', 7000);
        }
      }
    });
  } catch (error) {
    console.error('[ASTRALIS] WebGL initialisation failed', error);
    intro.fail('WEBGL 2 COULD NOT START ON THIS DEVICE');
    return;
  }

  const drawer = new DocumentationDrawer($('drawer'), {
    onClose: () => {
      hud?.setSelectedObject(null);
      hud?.hideSurface();
    }
  });
  drawer.getTelemetry = () => engine.telemetry;

  const ai = new AIInterface({
    bar: $('ai-bar'),
    modal: $('ai-modal'),
    getTarget: () => (engine.selectedId ? getObject(engine.selectedId) : null),
    getTelemetry: () => engine.telemetry
  });

  const hud = new HUD({
    engine,
    ai,
    quality,
    textures: engine.textures,
    actions: {
      setScale: (id) => engine.applyScale(id),
      flight: () => engine.toggleFlight(),
      search: () => search.toggle(),
      stories: () => { closePanels(); stories.open(); },
      settings: () => {
        closePanels();
        settings.setStats({
          renderer: engine.renderer.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1',
          textures: engine.textures.stats
        });
        settings.open();
      },
      fullscreen: () => hud.toggleFullscreen(),
      select: (id) => revealObject(id),
      surface: (surface) => {
        const object = getObject('earth');
        if (object) {
          drawer.openSurface(surface);
          hud.setSelectedObject(object);
        }
      },
      flytoHome: () => engine.applyScale('orbital')
    }
  });

  const search = new SearchPanel($('search-modal'), {
    onSelect: (id) => revealObject(id)
  });

  const stories = new StoriesPanel($('stories-panel'), {
    onSelect: (id) => revealObject(id),
    onClose: () => {}
  });

  const settings = new SettingsPanel($('settings-panel'), {
    quality,
    onQuality: (preference) => {
      quality.set(preference);
      hud.toast(`RENDER BUDGET · ${preference} · RELOADING`);
      setTimeout(() => window.location.reload(), 350);
    },
    onToggleLabels: (enabled) => {
      engine.labels.setEnabled(enabled);
      hud.toast(enabled ? 'LABELS VISIBLE' : 'LABELS HIDDEN');
    },
    onToggleBackground: (enabled) => {
      engine.setBackgroundEnabled(enabled);
      hud.toast(enabled ? 'MILKY WAY SKYBOX ENABLED' : 'MILKY WAY SKYBOX DISABLED');
    },
    onToggleStarlink: (enabled) => {
      engine.showStarlink = enabled;
      hud.toast(enabled ? 'STARLINK SHELL VISIBLE' : 'STARLINK SHELL HIDDEN');
    },
    onFullscreen: () => hud.toggleFullscreen(),
    onResetView: () => {
      engine.applyScale(engine.scaleId);
      settings.close();
      hud.toast('VIEW RESET TO THE DEFAULT FRAMING');
    },
    onClose: () => {}
  });

  function closePanels() {
    if (search.isOpen()) search.close();
    if (stories.isOpen()) stories.close();
    if (settings.isOpen()) settings.close();
  }

  function openDoc(id) {
    const object = getObject(id);
    if (!object) return;
    hud.hideSurface();
    hud.setSelectedObject(object);
    drawer.open(id);
  }

  function revealObject(id) {
    const object = getObject(id);
    if (!object) return;
    closePanels();
    if (drawer.isOpen()) drawer.close();
    hud.hideSurface();
    const scaleId = scaleFor(id);
    if (scaleId !== engine.scaleId) engine.applyScale(scaleId);
    engine.select(id);
    hud.setSelectedObject(object);
    drawer.open(id);
    const scaleIndex = SCALES.findIndex((scale) => scale.id === engine.scaleId);
    if (scaleIndex >= 0) hud.setActiveScale(engine.scaleId);
  }

  // Catalogue count is derived; never a hard-coded marketing number.
  const countEl = $('search-catalog-count');
  if (countEl) countEl.textContent = `${OBJECT_MAP.size.toLocaleString('en-US')} catalogued objects · J2000`;

  /* ------------------------------------------------------------------ *
   *  Live telemetry
   * ------------------------------------------------------------------ */
  let telemetry = null;
  let telemetryInFlight = false;
  let lastTelemetryAt = 0;

  async function loadTelemetry() {
    if (telemetryInFlight || document.hidden) return;
    telemetryInFlight = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const response = await fetch('/api/live-space?mode=telemetry', {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload?.ok) throw new Error('telemetry unavailable');
      telemetry = payload;
      lastTelemetryAt = Date.now();
      engine.setTelemetry(telemetry);
      hud.setTelemetry(telemetry);
      stories.setNews(telemetry.news || []);
      if (drawer.isOpen() && drawer.currentId) {
        const object = getObject(drawer.currentId);
        if (object) drawer.render(object);
      }
    } catch {
      // Keep the last good snapshot; the ephemeris fallback keeps the sky live.
      if (!telemetry) hud.setTelemetry(null);
    } finally {
      clearTimeout(timer);
      telemetryInFlight = false;
    }
  }

  loadTelemetry();
  setInterval(loadTelemetry, 120_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastTelemetryAt > 65_000) loadTelemetry();
  });

  /* ------------------------------------------------------------------ *
   *  Progressive textures — open on a finished Earth
   * ------------------------------------------------------------------ */
  const prettyName = (name) => String(name || '')
    .replace(/-/g, ' ')
    .toUpperCase();

  let openedOnEarth = false;
  const openObservatory = () => {
    if (openedOnEarth) return;
    openedOnEarth = true;
    intro.setProgress(1);
    intro.markReady('earth');
    engine.start();
  };

  engine.textures
    .preloadCore(
      (step, total, name) => intro.setProgress(step / total, `ACQUIRING ${prettyName(name)}`),
      openObservatory
    )
    .then(() => {
      openObservatory();
      engine.textures.streamRemaining();
    })
    .catch((error) => {
      console.warn('[ASTRALIS] texture preload incomplete', error);
      openObservatory();
    });

  // If a decoder stalls, the observatory still opens on placeholders rather
  // than trapping the visitor behind a progress bar.
  setTimeout(openObservatory, 15_000);

  window.addEventListener('pagehide', () => {
    try { engine.dispose(); } catch { /* noop */ }
  }, { once: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
