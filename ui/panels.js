/**
 * ASTRALIS — search, stories and settings.
 *
 * Three focused overlays sharing one visual grammar. Search runs entirely
 * against the local catalogue; stories anchor editorial context to real
 * objects; settings only exposes controls that genuinely change the renderer.
 */
import { searchObjects, SCALES, scaleFor, formatNumber } from '../cosmos/ephemeris.js';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SUGGESTIONS = ['earth', 'iss', 'saturn', 'orion-nebula', 'sgr-a', 'm31'];

/* ------------------------------------------------------------------ *
 *  Search
 * ------------------------------------------------------------------ */
export class SearchPanel {
  constructor(root, { onSelect } = {}) {
    this.root = root;
    this.input = root.querySelector('#search-input');
    this.resultsEl = root.querySelector('#search-results');
    this.emptyEl = root.querySelector('#search-empty');
    this.countEl = root.querySelector('#search-count');
    this.closeBtn = root.querySelector('#search-close');
    this.onSelect = onSelect || (() => {});
    this.results = [];
    this.activeIndex = -1;
    this.timer = null;

    root.querySelectorAll('[data-search-close]').forEach((el) => el.addEventListener('click', () => this.close()));
    this.closeBtn?.addEventListener('click', () => this.close());
    this.input?.addEventListener('input', () => this.schedule());
    this.input?.addEventListener('keydown', (event) => this.onKeyDown(event));
    this.resultsEl?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-result-id]');
      if (button) this.choose(button.dataset.resultId);
    });
    this.resultsEl?.addEventListener('pointermove', (event) => {
      const button = event.target.closest('[data-result-id]');
      if (!button) return;
      const index = Number(button.dataset.index);
      if (Number.isFinite(index) && index !== this.activeIndex) this.setActive(index);
    });
  }

  isOpen() { return this.root.classList.contains('is-open'); }

  open() {
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal');
    this.input.value = '';
    this.render('');
    setTimeout(() => this.input?.focus({ preventScroll: true }), 30);
  }

  close() {
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal');
    this.input?.blur();
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.render(this.input.value), 90);
  }

  render(query) {
    const q = String(query || '').trim();
    const results = q ? searchObjects(q, 26) : SUGGESTIONS.map((id) => searchObjects(id, 1)[0]).filter(Boolean);
    this.results = results;
    this.activeIndex = results.length ? 0 : -1;
    if (this.countEl) this.countEl.textContent = q ? `${results.length} MATCH${results.length === 1 ? '' : 'ES'}` : 'SUGGESTED DESTINATIONS';
    if (this.emptyEl) this.emptyEl.hidden = results.length > 0;
    if (!this.resultsEl) return;
    this.resultsEl.innerHTML = results.map((object, index) => {
      const scale = scaleFor(object.id);
      return `
        <button type="button" class="search-result${index === 0 ? ' is-active' : ''}" data-result-id="${escapeHtml(object.id)}" data-index="${index}" role="option" aria-selected="${index === 0 ? 'true' : 'false'}">
          <span class="result-index">${String(index + 1).padStart(2, '0')}</span>
          <span class="result-main">
            <span class="result-name">${escapeHtml(object.name)}</span>
            <span class="result-meta">${escapeHtml(object.classification || 'OBJECT')}${object.distanceLabel ? ` · ${escapeHtml(object.distanceLabel)}` : ''}</span>
          </span>
          <span class="result-scale">${escapeHtml(scale.toUpperCase())}</span>
        </button>`;
    }).join('');
  }

  setActive(index) {
    if (!this.results.length) return;
    this.activeIndex = (index + this.results.length) % this.results.length;
    this.resultsEl.querySelectorAll('.search-result').forEach((el, i) => {
      const active = i === this.activeIndex;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  }

  onKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.setActive(this.activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.setActive(this.activeIndex - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const result = this.results[this.activeIndex];
      if (result) this.choose(result.id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }

  choose(id) {
    if (!id) return;
    this.close();
    this.onSelect(id);
  }
}

/* ------------------------------------------------------------------ *
 *  Stories
 * ------------------------------------------------------------------ */
const STORIES = [
  {
    id: 'earth',
    kicker: 'SCALE 01 · ORBITAL',
    title: 'The terminator is real',
    text: 'The day–night line on this globe is not a texture. It is computed every frame from the true subsolar point, so the sunrise you are looking at is happening now.',
    proof: 'Click any point on Earth to resolve its latitude, longitude, solar altitude and local solar time.'
  },
  {
    id: 'iss',
    kicker: 'SCALE 01 · HUMAN ORBIT',
    title: 'A station moving at 7.66 km/s',
    text: 'The ISS crosses 90% of Earth’s populated surface and completes 15.5 orbits a day. When the live feed is healthy its marker is placed from fresh orbital telemetry.',
    proof: 'Open the ISS dossier for the live latitude, longitude, altitude and velocity.'
  },
  {
    id: 'saturn',
    kicker: 'SCALE 02 · SOLAR SYSTEM',
    title: 'A clockwork you can read',
    text: 'Every planet is propagated from JPL J2000 elements in the browser. The orbits you see are sampled from the same equations, not traced by hand.',
    proof: 'Watch the outer planets rearrange themselves as the ephemeris clock advances.'
  },
  {
    id: 'orion-nebula',
    kicker: 'SCALE 03 · STELLAR',
    title: 'A nursery 1,344 light-years away',
    text: 'The Orion Nebula is the nearest massive star-forming region. Its Trapezium stars ionise the gas, and the same ultraviolet wind is eroding the pillars around them.',
    proof: 'The nebula is a layered procedural volume, not a photograph pasted on a sphere.'
  },
  {
    id: 'sgr-a',
    kicker: 'SCALE 04 · GALACTIC',
    title: 'The dark centre of the Milky Way',
    text: 'Sagittarius A* holds 4.15 million solar masses inside a horizon smaller than Mercury’s orbit. Stars nearby orbit it at up to 8,000 km/s.',
    proof: 'The accretion ring and polar jets use a live shader; the shadow is rendered as a true black sphere.'
  },
  {
    id: 'observable-universe',
    kicker: 'SCALE 05 · COSMIC',
    title: 'The edge of causal contact',
    text: 'The observable universe is 93 billion light-years across, not 27.6, because space expanded while the light was in transit. Everything you can see is inside that horizon.',
    proof: 'The cosmic web is generated from real supercluster positions and distances, with the Boötes Void left deliberately empty.'
  }
];

export class StoriesPanel {
  constructor(root, { onSelect, onClose } = {}) {
    this.root = root;
    this.bodyEl = root.querySelector('#stories-body');
    this.onSelect = onSelect || (() => {});
    this.onClose = onClose || (() => {});
    this.news = [];
    root.querySelectorAll('[data-stories-close]').forEach((el) => el.addEventListener('click', () => this.close()));
    root.querySelector('#stories-close')?.addEventListener('click', () => this.close());
    if (this.bodyEl) {
      this.bodyEl.addEventListener('click', (event) => {
        const button = event.target.closest('[data-story-id]');
        if (button) {
          this.close();
          this.onSelect(button.dataset.storyId);
        }
      });
    }
  }

  isOpen() { return this.root.classList.contains('is-open'); }

  open() {
    this.render();
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal');
  }

  close() {
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal');
    this.onClose();
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  setNews(news = []) {
    this.news = news.slice(0, 4);
    if (this.isOpen()) this.render();
  }

  render() {
    if (!this.bodyEl) return;
    const stories = STORIES.map((story, index) => `
      <article class="story-card">
        <div class="story-index">${String(index + 1).padStart(2, '0')}</div>
        <div class="story-copy">
          <div class="story-kicker">${escapeHtml(story.kicker)}</div>
          <h3>${escapeHtml(story.title)}</h3>
          <p>${escapeHtml(story.text)}</p>
          <p class="story-proof">${escapeHtml(story.proof)}</p>
        </div>
        <button type="button" class="story-open" data-story-id="${escapeHtml(story.id)}" aria-label="Open ${escapeHtml(story.title)}">
          <span>OPEN</span><span aria-hidden="true">→</span>
        </button>
      </article>`).join('');

    const news = this.news.length ? `
      <div class="story-wire">
        <div class="story-wire-head"><span class="live-dot"></span> LIVE WIRE · SPACEFLIGHT NEWS</div>
        ${this.news.map((item) => `
          <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="wire-item">
            <span class="wire-source">${escapeHtml(item.source)}</span>
            <span class="wire-title">${escapeHtml(item.title)}</span>
            <span class="wire-arrow" aria-hidden="true">↗</span>
          </a>`).join('')}
      </div>` : '';

    this.bodyEl.innerHTML = `<div class="story-list">${stories}</div>${news}`;
  }
}

/* ------------------------------------------------------------------ *
 *  Settings
 * ------------------------------------------------------------------ */
export class SettingsPanel {
  constructor(root, {
    quality,
    onQuality,
    onToggleLabels,
    onToggleBackground,
    onToggleStarlink,
    onFullscreen,
    onResetView,
    onClose
  } = {}) {
    this.root = root;
    this.quality = quality;
    this.onQuality = onQuality || (() => {});
    this.onToggleLabels = onToggleLabels || (() => {});
    this.onToggleBackground = onToggleBackground || (() => {});
    this.onToggleStarlink = onToggleStarlink || (() => {});
    this.onFullscreen = onFullscreen || (() => {});
    this.onResetView = onResetView || (() => {});
    this.onClose = onClose || (() => {});
    this.bodyEl = root.querySelector('#settings-body');
    root.querySelectorAll('[data-settings-close]').forEach((el) => el.addEventListener('click', () => this.close()));
    root.querySelector('#settings-close')?.addEventListener('click', () => this.close());
    this.toggles = { labels: true, background: true, starlink: true };
  }

  isOpen() { return this.root.classList.contains('is-open'); }

  open() {
    this.render();
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal');
  }

  close() {
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal');
    this.onClose();
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  setStats(stats = {}) {
    this.stats = stats;
    const el = this.root.querySelector('#settings-stats');
    if (el && this.isOpen()) el.innerHTML = this.statsMarkup();
  }

  statsMarkup() {
    const s = this.stats || {};
    return `
      <div><span>Quality</span><strong>${escapeHtml(this.quality?.label || 'AUTO')}</strong></div>
      <div><span>Renderer</span><strong>${escapeHtml(s.renderer || 'WebGL 2')}</strong></div>
      <div><span>Textures</span><strong>${s.textures ? `${s.textures.loaded}/${s.textures.total}` : '—'}</strong></div>
      <div><span>Decoded</span><strong>${s.textures?.mb ? `${s.textures.mb} MB` : '—'}</strong></div>`;
  }

  render() {
    if (!this.bodyEl) return;
    const current = this.quality?.preference || 'AUTO';
    const tiers = ['AUTO', 'LOW', 'MED', 'HIGH', 'ULTRA'];
    const tierInfo = this.quality?.tier;
    this.bodyEl.innerHTML = `
      <section class="settings-section">
        <div class="settings-head">
          <span class="overline">RENDER BUDGET</span>
          <span class="settings-hint">${escapeHtml(tierInfo?.blurb || '')}</span>
        </div>
        <div class="tier-row" role="group" aria-label="Quality tier">
          ${tiers.map((tier) => `
            <button type="button" class="tier-btn${tier === current ? ' is-active' : ''}" data-tier="${tier}" aria-pressed="${tier === current}">
              ${tier}${tier === 'AUTO' && tierInfo ? `<small>${tierInfo.id}</small>` : ''}
            </button>`).join('')}
        </div>
        <p class="settings-note">AUTO detects the GPU from live WebGL capabilities. Changing the tier reloads the observatory so geometry, textures and post-processing all rebuild at the new budget.</p>
      </section>

      <section class="settings-section">
        <span class="overline">SCENE LAYERS</span>
        <label class="switch-row">
          <span><strong>Object labels</strong><small>Screen-space names and hit targets</small></span>
          <input type="checkbox" data-toggle="labels" ${this.toggles.labels ? 'checked' : ''} />
        </label>
        <label class="switch-row">
          <span><strong>Milky Way skybox</strong><small>Use the 4K/8K panorama behind the scene</small></span>
          <input type="checkbox" data-toggle="background" ${this.toggles.background ? 'checked' : ''} />
        </label>
        <label class="switch-row">
          <span><strong>Starlink shell</strong><small>Render the low-orbit constellation field</small></span>
          <input type="checkbox" data-toggle="starlink" ${this.toggles.starlink ? 'checked' : ''} />
        </label>
      </section>

      <section class="settings-section">
        <span class="overline">SESSION</span>
        <div class="settings-grid" id="settings-stats">${this.statsMarkup()}</div>
        <div class="settings-actions">
          <button type="button" class="ghost-btn" data-action="reset">RESET VIEW</button>
          <button type="button" class="ghost-btn" data-action="fullscreen">FULLSCREEN</button>
        </div>
      </section>

      <section class="settings-section settings-about">
        <span class="overline">ABOUT ASTRALIS</span>
        <p>An independent, zero-login 3D observatory. Planetary positions come from JPL J2000 elements, Earth's terminator from the true subsolar point, and live telemetry from NOAA, wheretheiss.at and Spaceflight News. AI briefings are generated server-side.</p>
        <p class="settings-version">VERSION 3.0 · PURE HTML / CSS / ES MODULES</p>
      </section>`;

    this.bodyEl.querySelectorAll('[data-tier]').forEach((button) => {
      button.addEventListener('click', () => this.onQuality(button.dataset.tier));
    });
    this.bodyEl.querySelectorAll('[data-toggle]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.toggle;
        this.toggles[key] = input.checked;
        if (key === 'labels') this.onToggleLabels(input.checked);
        if (key === 'background') this.onToggleBackground(input.checked);
        if (key === 'starlink') this.onToggleStarlink(input.checked);
      });
    });
    this.bodyEl.querySelectorAll('[data-action]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.action === 'fullscreen') this.onFullscreen();
        if (button.dataset.action === 'reset') this.onResetView();
      });
    });
  }
}
