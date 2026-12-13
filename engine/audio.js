/**
 * ASTRALIS — procedural observatory audio.
 * Two detuned harmonic banks + filtered brown noise, driven by the active
 * cosmic scale. Off by default; starts only from a user gesture.
 */
export class CosmicAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.scaleIndex = 0;
    this.master = null;
    this.droneGain = null;
    this.filter = null;
    this.oscillators = [];
    this.noiseSource = null;
    this.tickGain = null;
  }

  ensureContext() {
    if (this.ctx) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = 0.6;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.16;
    this.filter.connect(this.droneGain);
    this.droneGain.connect(this.master);

    const baseFreqs = [55, 82.5, 110, 164.81];
    baseFreqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 4.5;
      const g = this.ctx.createGain();
      g.gain.value = [0.5, 0.22, 0.14, 0.06][i];
      osc.connect(g);
      g.connect(this.filter);
      osc.start();
      this.oscillators.push(osc);
    });

    // Brown-noise bed for observatory air.
    const seconds = 3;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = buffer;
    this.noiseSource.loop = true;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.018;
    this.noiseSource.connect(noiseGain);
    noiseGain.connect(this.filter);
    this.noiseSource.start();

    this.tickGain = this.ctx.createGain();
    this.tickGain.gain.value = 1.0;
    this.tickGain.connect(this.master);
    return true;
  }

  enable() {
    if (!this.ensureContext()) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.22, now + 1.6);
    this.setScale(this.scaleIndex);
    return true;
  }

  disable() {
    if (!this.ctx) return;
    this.enabled = false;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.0001, now + 0.7);
  }

  setScale(index) {
    this.scaleIndex = index;
    if (!this.ctx || !this.enabled) return;
    const roots = [55, 65.41, 46.25, 36.71];
    const filters = [420, 360, 250, 180];
    const now = this.ctx.currentTime;
    const root = roots[index] || 55;
    const ratios = [1, 1.5, 2, 2.997];
    this.oscillators.forEach((osc, i) => {
      osc.frequency.cancelScheduledValues(now);
      osc.frequency.setTargetAtTime(root * ratios[i], now, 1.4);
    });
    this.filter.frequency.cancelScheduledValues(now);
    this.filter.frequency.setTargetAtTime(filters[index] || 420, now, 1.2);
  }

  tick(freq = 1480, gain = 0.024, duration = 0.045) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.tickGain || this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
