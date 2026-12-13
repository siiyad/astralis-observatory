/**
 * ASTRALIS — live AI briefing.
 *
 * The bar is deliberately inline and quiet; the answer arrives in an editorial
 * panel with sources. The API key lives only on the server. The prompt carries
 * the selected object and a compact live telemetry context, and the server
 * injects the real UTC/subsolar state before calling Gemini or NVIDIA.
 */
const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class AIInterface {
  constructor({ bar, modal, getTarget, getTelemetry } = {}) {
    this.bar = bar;
    this.input = bar?.querySelector('#ai-input');
    this.form = bar;
    this.contextEl = bar?.querySelector('#ai-context');
    this.modal = modal;
    this.answerEl = modal?.querySelector('#ai-answer');
    this.titleEl = modal?.querySelector('#ai-title');
    this.metaEl = modal?.querySelector('#ai-meta');
    this.closeBtn = modal?.querySelector('#ai-close');
    this.getTarget = getTarget || (() => null);
    this.getTelemetry = getTelemetry || (() => null);
    this.targetId = null;
    this.loading = false;

    this.form?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.ask(this.input.value);
    });
    this.closeBtn?.addEventListener('click', () => this.close());
    modal?.querySelectorAll('[data-ai-close]').forEach((el) => el.addEventListener('click', () => this.close()));
    this.input?.addEventListener('focus', () => bar.classList.add('is-focused'));
    this.input?.addEventListener('blur', () => bar.classList.remove('is-focused'));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.modal?.classList.contains('is-open')) this.close();
    });
  }

  setTarget(object) {
    this.targetId = object?.id || null;
    if (this.contextEl) {
      const label = object ? object.name : 'THE UNIVERSE';
      this.contextEl.textContent = label.toUpperCase();
      this.contextEl.classList.toggle('is-live', !!object);
    }
    if (this.input && object) {
      this.input.placeholder = `Ask about ${object.name}…`;
    } else if (this.input) {
      this.input.placeholder = 'Ask ASTRALIS anything about the sky…';
    }
  }

  compactTelemetry() {
    const telemetry = this.getTelemetry?.();
    if (!telemetry) return null;
    return {
      kp: telemetry.weather?.kp?.kp ?? null,
      solarWindKms: telemetry.weather?.solarWind?.speedKms ?? null,
      iss: telemetry.iss
        ? { latitude: telemetry.iss.latitude, longitude: telemetry.iss.longitude, altitudeKm: telemetry.iss.altitudeKm }
        : null,
      humansInSpace: telemetry.humans?.number ?? null
    };
  }

  open() {
    this.modal?.classList.add('is-open');
    this.modal?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal');
  }

  close() {
    this.modal?.classList.remove('is-open');
    this.modal?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal');
  }

  async ask(rawQuery) {
    const query = String(rawQuery || '').trim().slice(0, 240);
    if (!query || this.loading) return;
    this.loading = true;
    this.input.value = '';
    this.input.blur();
    this.open();
    const target = this.getTarget?.() || null;
    if (this.titleEl) this.titleEl.textContent = target ? `BRIEFING · ${target.name}` : 'BRIEFING · LOCAL UNIVERSE';
    if (this.metaEl) this.metaEl.textContent = 'CONNECTING TO LIVE SPACE INTELLIGENCE…';
    if (this.answerEl) {
      this.answerEl.innerHTML = `
        <div class="ai-loading" role="status">
          <span class="ai-pulse"></span><span class="ai-pulse"></span><span class="ai-pulse"></span>
          <p>Cross-checking the question against live orbital and space-weather context.</p>
        </div>`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
    try {
      const response = await fetch('/api/live-space', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query,
          targetName: target?.name || 'the observable universe',
          telemetry: this.compactTelemetry()
        }),
        signal: controller.signal
      });
      const payload = await response.json();
      this.render(payload, query);
    } catch (error) {
      const aborted = error?.name === 'AbortError';
      this.render({
        ok: false,
        offline: true,
        message: aborted
          ? 'The live briefing timed out. The observatory is still running; try a shorter question.'
          : 'Live AI is unreachable from this session. The observatory remains fully operational.'
      }, query);
    } finally {
      clearTimeout(timer);
      this.loading = false;
    }
  }

  render(payload, query) {
    if (!this.answerEl) return;
    if (this.metaEl) {
      const bits = [];
      if (payload?.provider) bits.push(payload.provider.toUpperCase());
      if (payload?.grounded) bits.push('GOOGLE SEARCH GROUNDED');
      if (payload?.offline) bits.push('OFFLINE');
      bits.push(`${new Date().toISOString().slice(11, 16)} UTC`);
      this.metaEl.textContent = bits.join(' · ');
    }
    if (!payload?.ok || !payload.text) {
      this.answerEl.innerHTML = `
        <div class="ai-offline">
          <span class="ai-overline">NO LIVE PROVIDER</span>
          <p>${escapeHtml(payload?.message || 'The live briefing service is temporarily unavailable.')}</p>
          <p class="ai-small">Add <code>GEMINI_API_KEY</code> or <code>NVIDIA_API_KEY</code> in Vercel → Settings → Environment Variables to enable grounded briefings. Nothing is exposed to the browser.</p>
        </div>`;
      return;
    }
    const paragraphs = String(payload.text).split(/\n{2,}/).filter(Boolean);
    this.answerEl.innerHTML = `
      <div class="ai-question">${escapeHtml(query)}</div>
      <div class="ai-prose">${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}</div>
      ${payload.sources?.length ? `
        <div class="ai-sources">
          <span class="ai-overline">SOURCES</span>
          ${payload.sources.map((source) => `
            <a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">
              <span>${escapeHtml(source.title)}</span><span aria-hidden="true">↗</span>
            </a>`).join('')}
        </div>` : ''}
      <p class="ai-disclaimer">AI-generated briefing. Verify mission-critical details against the primary sources above.</p>`;
  }
}
