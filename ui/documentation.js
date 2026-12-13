/**
 * ASTRALIS — object dossier.
 *
 * The right-hand documentation drawer is the editorial core of the site:
 * a NASA/JPL-style overview, a real telemetry table, primary-source links, a
 * NASA Image Library strip and, for the Moon, the full twelve-person
 * Moonwalker archive. It fetches only when opened and caches per object.
 */
import {
  getObject, classificationFor, overviewFor, telemetryRows, linksFor,
  dayNightAt, solarEphemeris, moonPhase, formatNumber, formatScientific
} from '../cosmos/ephemeris.js';
import { MOONWALKERS, SATELLITES } from '../cosmos/encyclopedia.js';

const mediaCache = new Map();

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCoord(value, positive, negative) {
  const dir = value >= 0 ? positive : negative;
  return `${Math.abs(value).toFixed(3)}° ${dir}`;
}

function formatClock(hours) {
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} local solar`;
}

export class DocumentationDrawer {
  constructor(root, { onClose } = {}) {
    this.root = root;
    this.panel = root.querySelector('.drawer-panel');
    this.kickerEl = root.querySelector('#doc-kicker');
    this.titleEl = root.querySelector('#doc-title');
    this.subEl = root.querySelector('#doc-sub');
    this.tabs = [...root.querySelectorAll('[data-doc-tab]')];
    this.panels = [...root.querySelectorAll('[data-doc-panel]')];
    this.overviewEl = root.querySelector('#doc-overview');
    this.telemetryEl = root.querySelector('#doc-telemetry');
    this.learnEl = root.querySelector('#doc-learn');
    this.closeBtn = root.querySelector('#doc-close');
    this.onClose = onClose || (() => {});
    this.currentId = null;
    this.currentTab = 'overview';
    this.surface = null;
    this.mediaToken = 0;
    this.media = [];

    this.closeBtn?.addEventListener('click', () => this.close());
    root.querySelectorAll('[data-doc-close]').forEach((el) => {
      el.addEventListener('click', () => this.close());
    });
    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => this.setTab(tab.dataset.docTab));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen()) this.close();
    });
  }

  isOpen() {
    return this.root.classList.contains('is-open');
  }

  open(id, { tab = 'overview', surface = null } = {}) {
    const object = getObject(id);
    if (!object) return false;
    this.currentId = id;
    this.surface = surface;
    this.root.classList.add('is-open');
    this.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-drawer');
    this.panel?.classList.remove('is-scrolled');
    this.panel?.scrollTo?.({ top: 0 });
    this.render(object);
    this.setTab(tab);
    this.loadMedia(object);
    return true;
  }

  close() {
    if (!this.isOpen()) return;
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-drawer');
    this.currentId = null;
    this.mediaToken += 1;
    this.onClose();
  }

  openSurface(data) {
    this.open('earth', { surface: data });
  }

  setTab(tab) {
    this.currentTab = tab;
    this.tabs.forEach((el) => {
      const active = el.dataset.docTab === tab;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    this.panels.forEach((el) => {
      el.hidden = el.dataset.docPanel !== tab;
    });
    if (tab === 'overview') this.panel?.scrollTo?.({ top: 0, behavior: 'smooth' });
  }

  render(object) {
    const classification = classificationFor(object);
    const meta = [
      object.designation,
      object.mission,
      object.host ? 'EXOPLANET SYSTEM' : null
    ].filter(Boolean);
    if (this.kickerEl) this.kickerEl.textContent = `${classification}${object.scale ? ` · ${object.scale.toUpperCase()}` : ''}`;
    if (this.titleEl) this.titleEl.textContent = object.name;
    if (this.subEl) this.subEl.textContent = meta.join(' · ') || object.distanceLabel || '';
    this.renderOverview(object);
    this.renderTelemetry(object);
    this.renderLearn(object);
  }

  renderOverview(object) {
    if (!this.overviewEl) return;
    const paragraphs = overviewFor(object);
    const facts = [];
    if (object.distanceLabel) facts.push(['DISTANCE', object.distanceLabel]);
    if (object.lightTime) facts.push(['LIGHT TIME', object.lightTime]);
    if (object.orbitalPeriodDays) facts.push(['ORBIT', `${formatNumber(object.orbitalPeriodDays, 2)} days`]);
    if (object.discoveryYear) facts.push(['DISCOVERED', String(object.discoveryYear)]);
    if (object.launch) facts.push(['LAUNCHED', object.launch]);
    if (object.operator) facts.push(['OPERATOR', object.operator]);
    if (!facts.length && object.classification) facts.push(['CLASS', object.classification]);

    let html = '';
    if (this.surface) {
      const dn = dayNightAt(this.surface.lat, this.surface.lon, this.surface.date || new Date());
      html += `
        <div class="surface-card">
          <div class="surface-card-head">
            <span class="overline">SURFACE SELECTION</span>
            <span class="surface-state ${dn.isDay ? 'is-day' : 'is-night'}">${dn.isDay ? 'DAYLIGHT' : 'NIGHT'}</span>
          </div>
          <div class="surface-coords">${formatCoord(this.surface.lat, 'N', 'S')} · ${formatCoord(this.surface.lon, 'E', 'W')}</div>
          <div class="surface-grid">
            <div><span>Sun altitude</span><strong>${dn.sunAltitudeDeg.toFixed(1)}°</strong></div>
            <div><span>Local solar time</span><strong>${formatClock(dn.solarTime)}</strong></div>
            <div><span>Subsolar point</span><strong>${formatCoord(dn.subsolar.lat, 'N', 'S')} ${formatCoord(dn.subsolar.lon, 'E', 'W')}</strong></div>
          </div>
          <p class="surface-note">The terminator is computed from the real subsolar point for ${(this.surface.date || new Date()).toISOString().slice(0, 16).replace('T', ' ')} UTC.</p>
        </div>`;
    }

    const live = this.liveBlock(object);
    if (live) html += live;

    if (paragraphs.length) {
      html += `<div class="doc-prose">${paragraphs.map((p, index) => `<p${index === 0 ? ' class="lead"' : ''}>${escapeHtml(p)}</p>`).join('')}</div>`;
    }

    if (facts.length) {
      html += `<dl class="fact-grid">${facts.slice(0, 6).map(([k, v]) => `
        <div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl>`;
    }

    html += '<div id="doc-media" class="doc-media" aria-live="polite"></div>';

    if (object.id === 'earth' || object.id === 'moon') {
      html += `
        <div class="doc-callout">
          <span class="overline">${object.id === 'earth' ? 'THE LIVE TERMINATOR' : 'THE LUNAR ARCHIVE'}</span>
          <p>${object.id === 'earth'
            ? 'The day–night line on this globe is computed from the real subsolar point, updated every frame from UTC. Click the surface to resolve any latitude and longitude.'
            : 'Six Apollo landing sites and Chandrayaan-3 are pinned on the globe. Open any amber marker to read the mission dossier and the full roster of twelve Moonwalkers.'}</p>
        </div>`;
    }

    this.overviewEl.innerHTML = html;
  }

  liveBlock(object) {
    if (!this.getTelemetry) return '';
    const telemetry = this.getTelemetry();
    if (!telemetry) return '';
    if (object.id === 'iss' && telemetry.iss) {
      const iss = telemetry.iss;
      return `
        <div class="live-block">
          <div class="live-head"><span class="live-dot"></span> LIVE ORBITAL TELEMETRY</div>
          <div class="live-grid">
            <div><span>Latitude</span><strong>${formatCoord(iss.latitude, 'N', 'S')}</strong></div>
            <div><span>Longitude</span><strong>${formatCoord(iss.longitude, 'E', 'W')}</strong></div>
            <div><span>Altitude</span><strong>${iss.altitudeKm ? `${iss.altitudeKm} km` : '418 km'}</strong></div>
            <div><span>Velocity</span><strong>${iss.velocityKmh ? `${formatNumber(iss.velocityKmh)} km/h` : '27,580 km/h'}</strong></div>
          </div>
          <p class="live-note">Source: wheretheiss.at · refreshed every 60 s</p>
        </div>`;
    }
    if (object.id === 'earth' && telemetry.weather?.kp) {
      const kp = telemetry.weather.kp;
      return `
        <div class="live-block">
          <div class="live-head"><span class="live-dot"></span> LIVE SPACE WEATHER</div>
          <div class="live-grid">
            <div><span>Planetary K-index</span><strong>${kp.kp.toFixed(2)}</strong></div>
            <div><span>Geomagnetic state</span><strong>${escapeHtml(kp.scale)}</strong></div>
            <div><span>Solar wind</span><strong>${telemetry.weather.solarWind?.speedKms ? `${telemetry.weather.solarWind.speedKms} km/s` : '—'}</strong></div>
            <div><span>Moon illumination</span><strong>${(moonPhase(new Date()).illumination * 100).toFixed(0)}%</strong></div>
          </div>
          <p class="live-note">Source: NOAA SWPC DSCOVR/ACE</p>
        </div>`;
    }
    return '';
  }

  renderTelemetry(object) {
    if (!this.telemetryEl) return;
    const rows = telemetryRows(object).slice();
    const push = (label, value) => {
      if (value !== undefined && value !== null && value !== '') rows.push({ label, value });
    };
    if (object.type === 'star') {
      push('Spectral class', object.spectralClass);
      push('Distance', object.distanceLy ? `${formatNumber(object.distanceLy, 3)} ly` : null);
      push('Apparent magnitude', object.magnitude);
      push('Luminosity', object.luminositySun ? `${formatNumber(object.luminositySun, 3)} L☉` : null);
    }
    if (object.type === 'exoplanet') {
      push('Radius', object.radiusEarth ? `${object.radiusEarth} R⊕` : null);
      push('Mass', object.massEarth ? `${object.massEarth} M⊕` : null);
      push('Orbital period', object.orbitalPeriodDays ? `${object.orbitalPeriodDays} d` : null);
      push('Semi-major axis', object.semiMajorAU ? `${object.semiMajorAU} AU` : null);
      push('Equilibrium temperature', object.eqTempK ? `${object.eqTempK} K` : null);
      push('Discovery method', object.discoveryMethod);
    }
    if (object.type === 'nebula') {
      push('Diameter', object.diameterLy ? `${formatNumber(object.diameterLy)} ly` : null);
      push('Distance', object.distanceLy ? `${formatNumber(object.distanceLy)} ly` : null);
    }
    if (object.type === 'galaxy' || object.type === 'supercluster' || object.type === 'void' || object.type === 'structure' || object.type === 'blackhole') {
      push('Diameter', object.diameterLy ? `${formatNumber(object.diameterLy)} ly` : null);
      push('Distance', object.distanceLy ? `${formatNumber(object.distanceLy)} ly` : null);
      if (object.starCount) push('Stars', object.starCount);
      if (object.massSolar) push('Mass', `${formatScientific(object.massSolar)} M☉`);
    }
    if (object.type === 'apollo-site') {
      push('Mission', object.mission);
      push('Landing', object.date);
      push('Commander', object.commander);
      push('Lunar module', object.lunarModule);
      push('EVA time', `${object.evaHours} hours`);
      push('Surface stay', `${object.stayHours} hours`);
      push('Samples returned', `${object.samplesKg} kg`);
    }
    if (object.type === 'satellite') {
      push('Operator', object.operator);
      push('Launch', object.launch);
      push('Orbit', object.orbit);
      push('Altitude', object.altitudeKm ? `${formatNumber(object.altitudeKm)} km` : null);
      push('Period', object.periodMin ? `${object.periodMin} min` : null);
      push('Speed', object.velocityKms ? `${object.velocityKms} km/s` : null);
      push('Dimensions', object.dimensions);
      push('Crew', object.crew);
    }
    if (object.parent) {
      const parent = getObject(object.parent);
      if (parent) push('Parent body', parent.name);
    }
    if (object.composition?.length) {
      push('Composition', object.composition.map((c) => `${c.name} ${c.pct}%`).join(' · '));
    }
    const unique = [];
    const seen = new Set();
    for (const row of rows) {
      if (seen.has(row.label)) continue;
      seen.add(row.label);
      unique.push(row);
    }
    if (!unique.length) {
      this.telemetryEl.innerHTML = '<p class="doc-empty">Telemetry for this object is still being catalogued. The live sky continues to update.</p>';
      return;
    }
    this.telemetryEl.innerHTML = `
      <table class="telemetry-table">
        <tbody>${unique.map((row) => `
          <tr><th scope="row">${escapeHtml(row.label)}</th><td>${escapeHtml(row.value)}</td></tr>`).join('')}
        </tbody>
      </table>
      <p class="telemetry-source">Source: NASA/JPL Solar System Dynamics, IAU, mission archives. Distances rounded for legibility.</p>`;
  }

  renderLearn(object) {
    if (!this.learnEl) return;
    const links = linksFor(object);
    let html = '';
    if (links.length) {
      html += `<div class="learn-block"><span class="overline">PRIMARY SOURCES</span><div class="link-list">${links.map((link) => `
        <a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">
          <span>${escapeHtml(link.label)}</span><span class="link-arrow">↗</span>
        </a>`).join('')}</div></div>`;
    }

    if (object.type === 'apollo-site') {
      const crew = new Set(object.crew || []);
      html += `
        <div class="learn-block">
          <span class="overline">CREW · ${(object.crew || []).length} ASTRONAUTS</span>
          <ul class="crew-list">${(object.crew || []).map((name) => `<li>${escapeHtml(name)}</li>`).join('')}</ul>
          <p class="learn-note">${escapeHtml(object.highlights || '')}</p>
        </div>`;
      html += this.moonwalkerSection(crew);
    } else if (object.type === 'satellite') {
      html += `
        <div class="learn-block">
          <span class="overline">MISSION PROFILE</span>
          <dl class="fact-grid compact">
            <div><dt>Class</dt><dd>${escapeHtml(object.classification)}</dd></div>
            <div><dt>Operator</dt><dd>${escapeHtml(object.operator || '—')}</dd></div>
            <div><dt>Launch</dt><dd>${escapeHtml(object.launch || '—')}</dd></div>
            <div><dt>Orbit</dt><dd>${escapeHtml(object.orbit || '—')}</dd></div>
          </dl>
        </div>`;
    } else if (object.type === 'moon') {
      html += this.moonwalkerSection();
    }

    if (object.notes && !object.type?.includes('apollo')) {
      html += `<div class="learn-block"><span class="overline">FIELD NOTE</span><p class="learn-note">${escapeHtml(object.notes)}</p></div>`;
    }

    html += `<div class="learn-block"><span class="overline">DATA LINEAGE</span>
      <p class="learn-note">Positions are computed in the browser from JPL J2000 approximate Keplerian elements. Earth's terminator uses the true subsolar point. Deep-sky coordinates are J2000 RA/Dec with distances from Gaia, Hubble and published surveys. ASTRALIS is an independent observatory interface and is not affiliated with NASA.</p></div>`;

    this.learnEl.innerHTML = html;
  }

  moonwalkerSection(highlightCrew = new Set()) {
    const items = MOONWALKERS.map((person) => {
      const highlight = highlightCrew.has(person.name) ? ' is-highlight' : '';
      return `
        <li class="moonwalker${highlight}">
          <span class="moonwalker-order">${String(person.order).padStart(2, '0')}</span>
          <div>
            <div class="moonwalker-name">${escapeHtml(person.name)}</div>
            <div class="moonwalker-meta">${escapeHtml(person.mission)} · ${escapeHtml(person.eva)}</div>
            <blockquote>${escapeHtml(person.quote || '')}</blockquote>
          </div>
        </li>`;
    }).join('');
    return `
      <div class="learn-block">
        <span class="overline">THE TWELVE · LUNAR EVA ARCHIVE</span>
        <ol class="moonwalker-list">${items}</ol>
      </div>`;
  }

  async loadMedia(object) {
    const token = ++this.mediaToken;
    const query = object.searchQuery || object.name;
    let media = mediaCache.get(query);
    if (!media) {
      mediaCache.set(query, []);
      try {
        const response = await fetch(`/api/nasa-media?q=${encodeURIComponent(query)}`, {
          headers: { Accept: 'application/json' }
        });
        const payload = await response.json();
        media = Array.isArray(payload.images) ? payload.images.slice(0, 4) : [];
        mediaCache.set(query, media);
      } catch {
        media = [];
        mediaCache.delete(query);
      }
    }
    if (token !== this.mediaToken || !this.isOpen() || this.currentId !== object.id) return;
    this.media = media;
    this.renderMedia(media);
  }

  renderMedia(media) {
    const host = this.overviewEl?.querySelector('#doc-media');
    if (!host) return;
    if (!media.length) {
      host.innerHTML = '';
      return;
    }
    const strip = media;
    host.innerHTML = `
      <div class="nasa-strip-head">
        <span class="overline">NASA IMAGE LIBRARY</span>
        <span class="nasa-credit">Public domain · NASA</span>
      </div>
      <div class="nasa-strip">
        ${strip.map((image) => `
          <a class="nasa-tile" href="${escapeHtml(image.page || image.thumb)}" target="_blank" rel="noopener noreferrer">
            <img src="${escapeHtml(image.thumb)}" alt="${escapeHtml(image.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
            <span>${escapeHtml(image.title)}</span>
          </a>`).join('')}
      </div>`;
    host.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.closest('.nasa-tile')?.remove();
      });
    });
  }
}
