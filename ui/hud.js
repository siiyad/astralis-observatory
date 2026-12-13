/**
 * ASTRALIS — heads-up display.
 *
 * Binds the editorial chrome to the engine: scale transport, UTC clock,
 * subsolar terminator, moon phase, live space weather, Earth surface
 * coordinates, flight instruments and zen/fullscreen modes. It never owns
 * simulation state; it renders what the engine and the live feed report.
 */
import {
  SCALES, getObject, solarEphemeris, moonPhase, dayNightAt,
  formatNumber
} from '../cosmos/ephemeris.js';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const coord = (value, positive, negative) =>
  `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

const clockString = (date) => date.toISOString().slice(11, 19);

export class HUD {
  constructor({
    engine, ai, quality, textures,
    actions = {}
  }) {
    this.engine = engine;
    this.ai = ai;
    this.quality = quality;
    this.textures = textures;
    this.actions = actions;
    this.activeScale = 'orbital';
    this.selected = null;
    this.telemetry = null;
    this.flight = false;
    this.zen = false;
    this.surface = null;
    this.toastTimer = null;
    this.idleHint = 0;

    this.el = {
      topbar: document.getElementById('topbar'),
      scaleNav: document.getElementById('scale-nav'),
      clock: document.getElementById('topbar-clock'),
      live: document.getElementById('live-status'),
      heroKicker: document.getElementById('hero-kicker'),
      heroTitle: document.getElementById('hero-title'),
      heroSub: document.getElementById('hero-sub'),
      heroClock: document.getElementById('hero-clock'),
      heroSubsolar: document.getElementById('hero-subsolar'),
      heroMoon: document.getElementById('hero-moon'),
      heroHumans: document.getElementById('hero-humans'),
      heroKp: document.getElementById('hero-kp'),
      heroNews: document.getElementById('hero-news'),
      transportKicker: document.getElementById('transport-kicker'),
      transportTitle: document.getElementById('transport-title'),
      transportClock: document.getElementById('transport-clock'),
      transportPrev: document.getElementById('transport-prev'),
      transportNext: document.getElementById('transport-next'),
      flightHud: document.getElementById('flight-hud'),
      flightSpeed: document.getElementById('flight-speed'),
      flightThrottle: document.getElementById('flight-throttle'),
      flightThrottleValue: document.getElementById('flight-throttle-value'),
      flightAutopilot: document.getElementById('flight-autopilot'),
      flightExit: document.getElementById('flight-exit'),
      surfaceChip: document.getElementById('surface-chip'),
      surfaceTitle: document.getElementById('surface-title'),
      surfaceBody: document.getElementById('surface-body'),
      surfaceOpen: document.getElementById('surface-open'),
      surfaceClose: document.getElementById('surface-close'),
      toast: document.getElementById('toast'),
      zenHint: document.getElementById('zen-hint'),
      clockLabel: document.getElementById('hero-date'),
      heroActions: document.querySelector('.hero-actions')
    };

    this.bindScaleNav();
    this.bindActions();
    this.bindFlight();
    this.bindSurface();
    this.bindGlobal();
    this.startClock();
    this.setActiveScale('orbital');
  }

  /* ------------------------------------------------------------------ *
   *  Binding
   * ------------------------------------------------------------------ */
  bindScaleNav() {
    this.el.scaleNav?.querySelectorAll('[data-scale]').forEach((button) => {
      button.addEventListener('click', () => this.actions.setScale?.(button.dataset.scale));
    });
    this.el.transportPrev?.addEventListener('click', () => this.stepScale(-1));
    this.el.transportNext?.addEventListener('click', () => this.stepScale(1));
  }

  stepScale(direction) {
    const index = SCALES.findIndex((scale) => scale.id === this.activeScale);
    const next = SCALES[(index + direction + SCALES.length) % SCALES.length];
    if (next) this.actions.setScale?.(next.id);
  }

  bindActions() {
    document.getElementById('btn-search')?.addEventListener('click', () => this.actions.search?.());
    document.getElementById('btn-flight')?.addEventListener('click', () => this.actions.flight?.());
    document.getElementById('btn-stories')?.addEventListener('click', () => this.actions.stories?.());
    document.getElementById('btn-settings')?.addEventListener('click', () => this.actions.settings?.());
    document.getElementById('btn-fullscreen')?.addEventListener('click', () => this.actions.fullscreen?.());
    document.getElementById('btn-zen')?.addEventListener('click', () => this.toggleZen());
    document.getElementById('btn-earth')?.addEventListener('click', () => this.selectObject('earth'));
    document.getElementById('hero-news')?.addEventListener('click', (event) => {
      const url = event.currentTarget.dataset.url;
      if (url) window.open(url, '_blank', 'noopener');
    });
    document.getElementById('topbar-logo')?.addEventListener('click', () => {
      this.actions.setScale?.('orbital');
      this.actions.flytoHome?.();
    });
  }

  bindFlight() {
    this.el.flightThrottle?.addEventListener('input', () => {
      const value = Number(this.el.flightThrottle.value);
      this.engine?.ship.setThrottle(value / 100);
      if (this.el.flightThrottleValue) this.el.flightThrottleValue.textContent = `${Math.round(value)}%`;
    });
    this.el.flightAutopilot?.addEventListener('click', () => {
      const ship = this.engine?.ship;
      if (!ship) return;
      ship.setAutopilot(!ship.autopilot);
      this.updateFlight();
    });
    this.el.flightExit?.addEventListener('click', () => this.actions.flight?.());
  }

  bindSurface() {
    this.el.surfaceClose?.addEventListener('click', () => this.hideSurface());
    this.el.surfaceOpen?.addEventListener('click', () => {
      if (!this.surface) return;
      this.actions.surface?.(this.surface);
      this.hideSurface();
    });
  }

  bindGlobal() {
    document.addEventListener('keydown', (event) => {
      const tag = event.target?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable;
      if (typing) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.actions.search?.();
        return;
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        this.actions.search?.();
        return;
      }
      if (event.key.toLowerCase() === 'h') {
        event.preventDefault();
        this.toggleZen();
        return;
      }
      if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        this.actions.fullscreen?.();
        return;
      }
      if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        this.actions.flight?.();
        return;
      }
      if (event.key >= '1' && event.key <= '5') {
        const scale = SCALES[Number(event.key) - 1];
        if (scale) this.actions.setScale?.(scale.id);
        return;
      }
      if (event.key === 'ArrowLeft') this.stepScale(-1);
      if (event.key === 'ArrowRight') this.stepScale(1);
    });
  }

  /* ------------------------------------------------------------------ *
   *  Public render API
   * ------------------------------------------------------------------ */
  setActiveScale(id) {
    this.activeScale = id;
    const scale = SCALES.find((s) => s.id === id) || SCALES[0];
    if (this.el.heroKicker) this.el.heroKicker.textContent = `${scale.kicker} / ${scale.label}`;
    if (this.el.heroTitle) this.el.heroTitle.textContent = scale.title;
    if (this.el.heroSub) this.el.heroSub.textContent = scale.subtitle;
    if (this.el.transportKicker) this.el.transportKicker.textContent = scale.kicker;
    if (this.el.transportTitle) this.el.transportTitle.textContent = scale.label;
    // The Earth dossier shortcut belongs to the orbital close-up only.
    if (this.el.heroActions) this.el.heroActions.hidden = id !== 'orbital';
    this.el.scaleNav?.querySelectorAll('[data-scale]').forEach((button) => {
      const active = button.dataset.scale === id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'true' : 'false');
      if (active) button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    });
  }

  setSelectedObject(object) {
    this.selected = object || null;
    this.ai?.setTarget(object);
    this.renderHeroTelemetry();
  }

  selectObject(id) {
    this.actions.select?.(id);
  }

  setFlightMode(active) {
    this.flight = !!active;
    document.body.classList.toggle('is-flight', this.flight);
    if (this.el.flightHud) this.el.flightHud.classList.toggle('is-open', this.flight);
    document.getElementById('btn-flight')?.classList.toggle('is-active', this.flight);
    document.getElementById('btn-flight')?.setAttribute('aria-pressed', this.flight ? 'true' : 'false');
    if (this.flight) {
      this.toast('FLIGHT MODE · W/S throttle · A/D yaw · mouse look · Q/E roll · Shift boost · R autopilot');
      this.updateFlight();
    } else {
      this.toast('ORBITAL VIEW RESTORED');
    }
  }

  updateFlight() {
    if (!this.flight || !this.engine?.ship) return;
    const ship = this.engine.ship;
    const speed = ship.speedKms;
    if (this.el.flightSpeed) {
      this.el.flightSpeed.textContent = speed >= 1000
        ? `${formatNumber(speed, 0)} km/s`
        : `${speed.toFixed(1)} km/s`;
    }
    if (this.el.flightThrottle && document.activeElement !== this.el.flightThrottle) {
      this.el.flightThrottle.value = String(Math.round(ship.throttle * 100));
    }
    if (this.el.flightThrottleValue) this.el.flightThrottleValue.textContent = `${Math.round(ship.throttle * 100)}%`;
    if (this.el.flightAutopilot) {
      this.el.flightAutopilot.classList.toggle('is-active', ship.autopilot);
      this.el.flightAutopilot.textContent = ship.autopilot ? 'AUTOPILOT ON' : 'AUTOPILOT';
    }
  }

  setTelemetry(telemetry) {
    this.telemetry = telemetry || null;
    const humans = telemetry?.humans;
    if (this.el.heroHumans) {
      this.el.heroHumans.textContent = Number.isFinite(humans?.number)
        ? `${humans.number} humans in orbit`
        : 'Orbital crew feed unavailable';
    }
    if (this.el.heroKp) {
      const kp = telemetry?.weather?.kp;
      this.el.heroKp.textContent = Number.isFinite(kp?.kp)
        ? `Kp ${kp.kp.toFixed(1)} · ${kp.scale || 'NOAA'}`
        : 'Kp — · NOAA';
    }
    if (this.el.live) {
      const healthy = !!telemetry && !telemetry.degraded;
      this.el.live.classList.toggle('is-off', !healthy);
      this.el.live.textContent = healthy ? 'LIVE' : telemetry ? 'DEGRADED' : 'OFFLINE';
    }
    if (this.el.heroNews && telemetry?.news?.length) {
      const item = telemetry.news[0];
      this.el.heroNews.dataset.url = item.url || '';
      this.el.heroNews.innerHTML = `<span class="ticker-source">${escapeHtml(item.source)}</span><span class="ticker-title">${escapeHtml(item.title)}</span>`;
    }
  }

  startClock() {
    const tick = () => {
      const date = this.engine?.currentDate?.() || new Date();
      const utc = clockString(date);
      if (this.el.clock) this.el.clock.textContent = `${utc} UTC`;
      if (this.el.transportClock) this.el.transportClock.textContent = `${utc} UTC`;
      if (this.el.heroClock) this.el.heroClock.textContent = utc;
      if (this.el.clockLabel) {
        this.el.clockLabel.textContent = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
      }
      const sp = solarEphemeris(date);
      if (this.el.heroSubsolar) {
        this.el.heroSubsolar.textContent = `${coord(sp.lat, 'N', 'S')} ${coord(sp.lon, 'E', 'W')}`;
      }
      if (this.el.heroMoon) {
        const phase = moonPhase(date);
        this.el.heroMoon.textContent = `${(phase.illumination * 100).toFixed(0)}% ${phase.phase.toLowerCase()}`;
      }
      if (this.flight) this.updateFlight();
    };
    tick();
    this.clockTimer = setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------------ *
   *  Surface chip
   * ------------------------------------------------------------------ */
  showSurface(data) {
    this.surface = data;
    if (!this.el.surfaceChip) return;
    const dn = dayNightAt(data.lat, data.lon, data.date || new Date());
    if (this.el.surfaceTitle) this.el.surfaceTitle.textContent = 'SURFACE LOCK';
    if (this.el.surfaceBody) {
      this.el.surfaceBody.innerHTML = `
        <div class="surface-coords">${coord(data.lat, 'N', 'S')} · ${coord(data.lon, 'E', 'W')}</div>
        <div class="surface-meta">
          <span class="${dn.isDay ? 'is-day' : 'is-night'}">${dn.isDay ? 'DAYLIGHT' : 'NIGHT'}</span>
          <span>Sun ${dn.sunAltitudeDeg.toFixed(1)}°</span>
          <span>${Math.floor(dn.solarTime)}:${String(Math.floor((dn.solarTime % 1) * 60)).padStart(2, '0')} LST</span>
        </div>`;
    }
    this.el.surfaceChip.classList.add('is-open');
  }

  hideSurface() {
    this.surface = null;
    this.el.surfaceChip?.classList.remove('is-open');
  }

  /* ------------------------------------------------------------------ *
   *  Chrome modes
   * ------------------------------------------------------------------ */
  toggleZen() {
    this.zen = !this.zen;
    document.body.classList.toggle('is-zen', this.zen);
    document.getElementById('btn-zen')?.setAttribute('aria-pressed', this.zen ? 'true' : 'false');
    if (this.el.zenHint) this.el.zenHint.classList.toggle('is-open', this.zen);
  }

  async toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        this.toast('FULLSCREEN · F TO RELEASE');
      } else {
        await document.exitFullscreen();
      }
    } catch {
      this.toast('Fullscreen is blocked by the browser in this context.');
    }
  }

  toast(message, duration = 4200) {
    const el = this.el.toast;
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-open');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('is-open'), duration);
  }

  renderHeroTelemetry() {
    // The hero copy is scale-led; selection only changes the AI target.
  }

  dispose() {
    clearInterval(this.clockTimer);
    clearTimeout(this.toastTimer);
  }
}
