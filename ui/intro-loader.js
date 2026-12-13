/**
 * ASTRALIS — cinematic entry sequence.
 *
 * A 2D-canvas sunrise over Earth's limb: parallax stars, orbital arcs and a
 * slow amber corona. It exists so the first WebGL frame is never a blank sky;
 * the overlay dismisses when the Earth textures are resident, then hands the
 * screen to the observatory. No external media, no video download.
 */
const FACTS = [
  'The ISS circles Earth 15.5 times a day at 7.66 km/s.',
  'Sunlight takes 8 minutes 20 seconds to reach Earth.',
  'The Milky Way holds 100–400 billion stars.',
  'Voyager 1 is over 24 billion km away and still transmitting.',
  'The observable universe spans 93 billion light-years.',
  'The Moon recedes from Earth by 3.8 cm every year.',
  'Jupiter’s Great Red Spot has raged for at least 190 years.',
  'Twelve humans have walked on the Moon. All of them between 1969 and 1972.'
];

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class IntroLoader {
  constructor(root, { onEnter } = {}) {
    this.root = root;
    this.canvas = root.querySelector('#intro-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.factEl = root.querySelector('#intro-fact');
    this.barEl = root.querySelector('#intro-bar-fill');
    this.percentEl = root.querySelector('#intro-percent');
    this.statusEl = root.querySelector('#intro-status');
    this.enterBtn = root.querySelector('#intro-enter');
    this.kickerEl = root.querySelector('#intro-kicker');
    this.onEnter = onEnter || (() => {});
    this.entered = false;
    this.ready = false;
    this.failed = false;
    this.progress = 0;
    this.factIndex = 0;
    this.elapsed = 0;
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.stars = [];
    this.raf = null;
    this.autoTimer = null;
    this.failsafe = null;
    this.factTimer = null;
    this.reduced = prefersReducedMotion();
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.buildStars();
    this.resize = this.resize.bind(this);
    this.draw = this.draw.bind(this);
    this.handlePointer = this.handlePointer.bind(this);
    this.enter = this.enter.bind(this);
    window.addEventListener('resize', this.resize, { passive: true });
    window.addEventListener('pointermove', this.handlePointer, { passive: true });
    this.enterBtn?.addEventListener('click', this.enter);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.enter();
      }
    });
    this.resize();
    this.startFacts();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.draw);
    // Never trap a visitor behind a slow texture: the button is live at once,
    // and a failsafe releases the intro even if a decode stalls.
    this.failsafe = setTimeout(() => this.markReady('fallback'), 14000);
  }

  buildStars() {
    const count = this.reduced ? 70 : 170;
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random() * 0.82,
      r: Math.random() * 1.4 + 0.2,
      a: 0.18 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      speed: 0.2 + Math.random() * 0.9
    }));
  }

  handlePointer(event) {
    if (this.reduced) return;
    this.pointer.tx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    this.pointer.ty = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }

  startFacts() {
    if (this.factEl) {
      this.factEl.textContent = FACTS[0];
      if (this.enterBtn) {
        this.enterBtn.innerHTML = '<span class="intro-enter-label">ENTER OBSERVATORY</span><span class="intro-enter-arrow">→</span>';
      }
    }
    this.factTimer = setInterval(() => {
      this.factIndex = (this.factIndex + 1) % FACTS.length;
      if (!this.factEl) return;
      this.factEl.classList.add('is-fading');
      setTimeout(() => {
        this.factEl.textContent = FACTS[this.factIndex];
        this.factEl.classList.remove('is-fading');
      }, 380);
    }, 3500);
  }

  setProgress(value, label = '') {
    if (this.failed) return;
    this.progress = Math.max(this.progress, Math.min(1, value));
    const pct = Math.round(this.progress * 100);
    if (this.barEl) this.barEl.style.transform = `scaleX(${this.progress})`;
    if (this.percentEl) this.percentEl.textContent = String(pct).padStart(2, '0') + '%';
    if (this.statusEl && label) this.statusEl.textContent = label;
  }

  fail(message = 'THIS DEVICE CANNOT START THE 3D OBSERVATORY') {
    if (this.entered) return;
    this.failed = true;
    clearTimeout(this.autoTimer);
    clearTimeout(this.failsafe);
    clearInterval(this.factTimer);
    this.autoTimer = null;
    this.failsafe = null;
    this.factTimer = null;
    if (this.statusEl) this.statusEl.textContent = message;
    if (this.percentEl) this.percentEl.textContent = '—';
    if (this.kickerEl) this.kickerEl.textContent = 'WEBGL 2 REQUIRED';
    if (this.enterBtn) {
      this.enterBtn.disabled = true;
      this.enterBtn.innerHTML = '<span class="intro-enter-label">RENDERER UNAVAILABLE</span>';
    }
    this.root.classList.add('is-failed');
  }

  markReady(reason = 'ready') {
    if (this.ready || this.failed) return;
    this.ready = true;
    this.setProgress(1);
    if (this.statusEl) {
      this.statusEl.textContent = reason === 'fallback'
        ? 'ORBITAL PARAMETERS CACHED · ENTER WHEN READY'
        : 'EARTH RESIDENT · SYSTEM READY';
    }
    if (this.kickerEl) this.kickerEl.textContent = 'LIVE UNIVERSE · ASTRONOMY IN THREE DIMENSIONS';
    this.root.classList.add('is-ready');
    clearTimeout(this.failsafe);
    this.failsafe = null;
    const delay = this.reduced ? 900 : 1900;
    this.autoTimer = setTimeout(() => this.enter(), delay);
  }

  enter() {
    if (this.entered || this.failed) return;
    this.entered = true;
    clearTimeout(this.autoTimer);
    clearTimeout(this.failsafe);
    this.autoTimer = null;
    this.failsafe = null;
    this.root.classList.add('is-leaving');
    this.root.setAttribute('aria-hidden', 'true');
    try { this.onEnter(); } catch (error) { console.error('[ASTRALIS] entry failed', error); }
    const cleanup = () => {
      this.stop();
      this.root.removeEventListener('pointermove', this.handlePointer);
      this.root.classList.add('is-gone');
      if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
    };
    if (this.reduced) cleanup();
    else setTimeout(cleanup, 1050);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    clearInterval(this.factTimer);
    this.factTimer = null;
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.handlePointer);
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  draw(now) {
    if (!this.root || !this.root.isConnected) return;
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.elapsed += dt;
    this.pointer.x += (this.pointer.tx - this.pointer.x) * Math.min(1, dt * 2.2);
    this.pointer.y += (this.pointer.ty - this.pointer.y) * Math.min(1, dt * 2.2);

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = this.elapsed;

    // Deep space gradient with a faint warm lift at the horizon.
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.66, 0, w * 0.5, h * 0.66, Math.max(w, h) * 0.85);
    bg.addColorStop(0, '#0a1220');
    bg.addColorStop(0.38, '#050a14');
    bg.addColorStop(1, '#010207');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Parallax stars.
    for (const star of this.stars) {
      const sx = star.x * w + this.pointer.x * 14 * (star.r + 0.4);
      const sy = star.y * h + this.pointer.y * 8 * (star.r + 0.4);
      const twinkle = this.reduced ? star.a : star.a * (0.68 + 0.32 * Math.sin(t * star.speed + star.phase));
      ctx.beginPath();
      ctx.fillStyle = `rgba(214, 230, 255, ${twinkle.toFixed(3)})`;
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const earthR = Math.min(w * 0.82, h * 1.35) * 0.62;
    const cx = w * 0.5;
    const limbY = h * (w < 720 ? 0.68 : 0.63);
    const cy = limbY + earthR;
    const sunX = cx + Math.sin(t * 0.05) * w * 0.006;
    const sunY = limbY + earthR * 0.1;
    const sunR = earthR * 0.42;

    // Solar corona, drawn behind the planet.
    const corona = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 4.6);
    corona.addColorStop(0, 'rgba(255, 206, 138, 0.72)');
    corona.addColorStop(0.12, 'rgba(255, 158, 74, 0.42)');
    corona.addColorStop(0.34, 'rgba(255, 122, 46, 0.15)');
    corona.addColorStop(1, 'rgba(255, 122, 46, 0)');
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, w, h);

    // Sun disc.
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    sun.addColorStop(0, '#fff8e8');
    sun.addColorStop(0.42, '#ffd9a0');
    sun.addColorStop(0.86, '#ffb066');
    sun.addColorStop(1, 'rgba(255, 150, 66, 0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Orbital rings — faint arcs above the limb.
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 3; i++) {
      const rr = earthR * (1.09 + i * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * 0.34, -0.16 + i * 0.08, Math.PI * 1.04, Math.PI * 1.96);
      ctx.strokeStyle = `rgba(255, 190, 120, ${0.11 - i * 0.025})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Earth's night hemisphere.
    const earth = ctx.createRadialGradient(cx - earthR * 0.32, cy - earthR * 0.42, earthR * 0.08, cx, cy, earthR);
    earth.addColorStop(0, '#16334f');
    earth.addColorStop(0.44, '#0b1d31');
    earth.addColorStop(0.82, '#050d18');
    earth.addColorStop(1, '#02060b');
    ctx.fillStyle = earth;
    ctx.beginPath();
    ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
    ctx.fill();

    // A suggestion of continents and cloud bands in the lit crescent.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 5; i++) {
      const bandY = cy - earthR * (0.34 + i * 0.11);
      const grad = ctx.createLinearGradient(cx - earthR, bandY, cx + earthR, bandY);
      grad.addColorStop(0, 'rgba(90, 140, 180, 0)');
      grad.addColorStop(0.45, `rgba(96, 150, 196, ${0.05 + i * 0.012})`);
      grad.addColorStop(0.8, 'rgba(140, 190, 225, 0.035)');
      grad.addColorStop(1, 'rgba(140, 190, 225, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx + Math.sin(t * 0.08 + i) * 30, bandY, earthR * 0.92, earthR * 0.045, 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Atmospheric rim.
    const rim = ctx.createRadialGradient(cx, cy, earthR * 0.965, cx, cy, earthR * 1.055);
    rim.addColorStop(0, 'rgba(96, 180, 255, 0)');
    rim.addColorStop(0.45, 'rgba(110, 190, 255, 0.5)');
    rim.addColorStop(0.62, 'rgba(255, 190, 116, 0.42)');
    rim.addColorStop(1, 'rgba(255, 160, 72, 0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, earthR * 1.06, 0, Math.PI * 2);
    ctx.fill();

    // A single satellite crossing the terminator.
    if (!this.reduced) {
      const orbitA = t * 0.22;
      const satX = cx + Math.cos(orbitA) * earthR * 1.14;
      const satY = cy - earthR * 0.32 + Math.sin(orbitA) * earthR * 0.16;
      ctx.fillStyle = 'rgba(255, 206, 140, 0.85)';
      ctx.beginPath();
      ctx.arc(satX, satY, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 196, 120, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, earthR * 1.14, orbitA - 0.22, orbitA);
      ctx.stroke();
    }

    // Bottom scrim so the type always reads.
    const scrim = ctx.createLinearGradient(0, h * 0.42, 0, h);
    scrim.addColorStop(0, 'rgba(1, 2, 7, 0)');
    scrim.addColorStop(0.55, 'rgba(1, 2, 7, 0.34)');
    scrim.addColorStop(1, 'rgba(1, 2, 7, 0.9)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.42, w, h * 0.58);

    this.raf = requestAnimationFrame(this.draw);
  }
}
