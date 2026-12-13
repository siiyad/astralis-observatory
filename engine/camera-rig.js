/**
 * ASTRALIS — camera physics.
 * ORBIT  : damped spherical rig with exact moving-anchor tracking.
 * FREE-FLY: quaternion spaceship flight (WASD / QE roll / Shift boost) with
 *           a relativistic throttle ladder driven by the mouse wheel.
 */
import * as THREE from 'three';

export const CAMERA_PRESETS = [
  { min: 1.2, max: 700, preset: 128, theta: 0.82, phi: 1.08 },
  { min: 1.8, max: 780, preset: 218, theta: 0.92, phi: 1.10 },
  { min: 5.0, max: 820, preset: 205, theta: 0.70, phi: 0.92 },
  { min: 8.0, max: 1500, preset: 320, theta: 0.55, phi: 1.02 }
];

const FREE_SPEED_UNITS = [8, 18, 22, 30];

export class CameraRig {
  constructor({
    camera, domElement, getAnchorWorld, onPick, onScaleStep,
    onModeChange, onFocusChange
  }) {
    this.camera = camera;
    this.dom = domElement;
    this.getAnchorWorld = getAnchorWorld;
    this.onPick = onPick;
    this.onScaleStep = onScaleStep;
    this.onModeChange = onModeChange;
    this.onFocusChange = onFocusChange;

    this.mode = 'orbit';
    this.layer = 0;
    this.limits = { min: CAMERA_PRESETS[0].min, max: CAMERA_PRESETS[0].max };
    this.theta = CAMERA_PRESETS[0].theta;
    this.phi = CAMERA_PRESETS[0].phi;
    this.radius = CAMERA_PRESETS[0].preset;
    this.targetRadius = CAMERA_PRESETS[0].preset;
    this.baseTarget = new THREE.Vector3();
    this.panOffset = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.trackedId = null;

    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.throttle = 0.5;
    this.velocity = new THREE.Vector3();
    this.keys = new Set();
    this.shift = false;

    this.pointer = { down: false, id: null, x: 0, y: 0, startX: 0, startY: 0, moved: 0, button: 0, time: 0 };
    this.lastScaleStep = -10;
    this.elapsed = 0;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._wish = new THREE.Vector3();
    this._world = new THREE.Vector3();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.bind();
  }

  bind() {
    const dom = this.dom;
    dom.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    dom.addEventListener('pointermove', (e) => this.onPointerMove(e));
    dom.addEventListener('pointerup', (e) => this.onPointerUp(e));
    dom.addEventListener('pointercancel', (e) => this.onPointerUp(e, true));
    dom.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('blur', () => { this.keys.clear(); this.shift = false; });
  }

  isTyping(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  onKeyDown(e) {
    if (this.isTyping(e)) return;
    const k = e.key.toLowerCase();
    if (k === 'shift') this.shift = true;
    if (this.mode !== 'free-fly') return;
    if (['w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
      this.keys.add(k);
      e.preventDefault();
    }
  }

  onKeyUp(e) {
    const k = e.key.toLowerCase();
    if (k === 'shift') this.shift = false;
    this.keys.delete(k);
  }

  onPointerDown(e) {
    if (e.button !== 0 && e.button !== 2) return;
    this.pointer.down = true;
    this.pointer.id = e.pointerId;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.startX = e.clientX;
    this.pointer.startY = e.clientY;
    this.pointer.moved = 0;
    this.pointer.button = e.button;
    this.pointer.time = performance.now();
    this.dom.setPointerCapture(e.pointerId);
    this.dom.classList.add(this.mode === 'free-fly' ? 'dragging-look' : 'dragging-orbit');
  }

  onPointerMove(e) {
    if (!this.pointer.down || e.pointerId !== this.pointer.id) return;
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.moved += Math.abs(dx) + Math.abs(dy);

    if (this.mode === 'free-fly') {
      this.yaw -= dx * 0.0024;
      this.pitch -= dy * 0.0024;
      this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch));
      return;
    }

    if (this.pointer.button === 2 || e.shiftKey) {
      this.camera.updateMatrixWorld();
      this._right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this._up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const scale = this.radius * 0.0016;
      this.panOffset.addScaledVector(this._right, -dx * scale);
      this.panOffset.addScaledVector(this._up, dy * scale);
    } else {
      this.theta -= dx * 0.0052;
      this.phi -= dy * 0.0048;
      this.phi = Math.max(0.08, Math.min(Math.PI - 0.08, this.phi));
    }
  }

  onPointerUp(e, cancelled = false) {
    if (!this.pointer.down) return;
    const wasClick = !cancelled && this.pointer.moved < 6 && (performance.now() - this.pointer.time) < 650;
    this.pointer.down = false;
    this.dom.classList.remove('dragging-look', 'dragging-orbit');
    if (this.dom.hasPointerCapture(e.pointerId)) this.dom.releasePointerCapture(e.pointerId);
    if (wasClick && this.onPick) this.onPick(e.clientX, e.clientY);
  }

  onWheel(e) {
    e.preventDefault();
    const now = this.elapsed;
    if (this.mode === 'free-fly') {
      this.throttle = Math.max(0, Math.min(1, this.throttle - e.deltaY * 0.0007));
      return;
    }
    const factor = Math.exp(e.deltaY * 0.00115);
    this.targetRadius = Math.max(this.limits.min, Math.min(this.limits.max, this.targetRadius * factor));
    if (now - this.lastScaleStep < 0.75) return;
    if (e.deltaY > 0 && this.targetRadius >= this.limits.max * 0.998) {
      this.lastScaleStep = now;
      if (this.onScaleStep) this.onScaleStep(1);
    } else if (e.deltaY < 0 && this.targetRadius <= this.limits.min * 1.005) {
      this.lastScaleStep = now;
      if (this.onScaleStep) this.onScaleStep(-1);
    }
  }

  setLayer(index, { freeFlyPosition = false } = {}) {
    const p = CAMERA_PRESETS[index] || CAMERA_PRESETS[0];
    this.layer = index;
    this.limits = { min: p.min, max: p.max };
    this.theta = p.theta;
    this.phi = p.phi;
    this.radius = p.preset;
    this.targetRadius = p.preset;
    this.baseTarget.set(0, 0, 0);
    this.panOffset.set(0, 0, 0);
    this.trackedId = null;
    if (this.mode === 'free-fly' || freeFlyPosition) {
      this.placeFreeFly(0);
    }
  }

  placeFreeFly(index) {
    const p = CAMERA_PRESETS[index] || CAMERA_PRESETS[0];
    const r = p.preset;
    this.camera.position.set(
      Math.sin(p.phi) * Math.sin(p.theta) * r,
      Math.cos(p.phi) * r,
      Math.sin(p.phi) * Math.cos(p.theta) * r
    );
    this.camera.lookAt(0, 0, 0);
    this.syncFreeFlyFromCamera();
  }

  focusOn(id, worldPosition, radius) {
    this.trackedId = id;
    this.baseTarget.copy(worldPosition);
    this.panOffset.set(0, 0, 0);
    this.targetRadius = Math.max(this.limits.min, Math.min(this.limits.max, radius));
    if (this.mode === 'free-fly') {
      const dir = worldPosition.clone().sub(this.camera.position);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      dir.normalize();
      this.camera.position.copy(worldPosition).addScaledVector(dir, -radius);
      this.camera.lookAt(worldPosition);
      this.syncFreeFlyFromCamera();
    }
    if (this.onFocusChange) this.onFocusChange(id);
  }

  setTracked(id) {
    this.trackedId = id;
    if (!id) this.baseTarget.copy(this.target);
  }

  clearFocus() {
    this.trackedId = null;
    this.baseTarget.copy(this.target);
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === 'free-fly') {
      this.syncFreeFlyFromCamera();
      this.velocity.set(0, 0, 0);
    } else {
      this.theta = Math.atan2(this.camera.position.x - this.target.x, this.camera.position.z - this.target.z);
      const d = this.camera.position.clone().sub(this.target);
      this.radius = Math.max(this.limits.min, Math.min(this.limits.max, d.length()));
      this.targetRadius = this.radius;
      this.phi = Math.acos(Math.max(-1, Math.min(1, d.y / Math.max(this.radius, 1e-6))));
    }
    this.mode = mode;
    if (this.onModeChange) this.onModeChange(mode);
  }

  syncFreeFlyFromCamera() {
    this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.pitch = this._euler.x;
    this.yaw = this._euler.y;
    this.roll = this._euler.z;
  }

  resetView() {
    const p = CAMERA_PRESETS[this.layer];
    this.baseTarget.set(0, 0, 0);
    this.panOffset.set(0, 0, 0);
    this.trackedId = null;
    this.theta = p.theta;
    this.phi = p.phi;
    this.targetRadius = p.preset;
    if (this.mode === 'free-fly') this.placeFreeFly(this.layer);
  }

  update(dt, elapsed) {
    this.elapsed = elapsed;
    if (this.mode === 'orbit') {
      if (this.trackedId) {
        const world = this.getAnchorWorld ? this.getAnchorWorld(this.trackedId) : null;
        if (world) this.baseTarget.copy(world);
      }
      this.target.copy(this.baseTarget).add(this.panOffset);
      const k = 1 - Math.exp(-dt * 11);
      this.radius += (this.targetRadius - this.radius) * k;
      const sp = Math.sin(this.phi);
      this.camera.position.set(
        this.target.x + sp * Math.sin(this.theta) * this.radius,
        this.target.y + Math.cos(this.phi) * this.radius,
        this.target.z + sp * Math.cos(this.theta) * this.radius
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.target);
    } else {
      const speed = FREE_SPEED_UNITS[this.layer] * (0.35 + this.throttle * 2.8) * (this.shift ? 3.4 : 1);
      this._forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this._right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this._wish.set(0, 0, 0);
      if (this.keys.has('w')) this._wish.add(this._forward);
      if (this.keys.has('s')) this._wish.sub(this._forward);
      if (this.keys.has('d')) this._wish.add(this._right);
      if (this.keys.has('a')) this._wish.sub(this._right);
      if (this._wish.lengthSq() > 0) this._wish.normalize().multiplyScalar(speed);
      const vk = 1 - Math.exp(-dt * 4.5);
      this.velocity.lerp(this._wish, vk);
      this.camera.position.addScaledVector(this.velocity, dt);

      if (this.keys.has('q')) this.roll += dt * 1.15;
      if (this.keys.has('e')) this.roll -= dt * 1.15;
      const euler = this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
    }
    this.camera.updateMatrixWorld();
  }

  getTracking() {
    return this.trackedId;
  }

  getSpeedFactor() {
    if (this.mode !== 'free-fly') return 0;
    return Math.min(1, this.throttle * 0.75 + (this.velocity.length() > 0.1 ? 0.25 : 0));
  }

  getFlightSpeedLabel() {
    const t = this.throttle;
    if (this.layer === 0) {
      const kms = Math.pow(10, 1 + t * 4.6);
      return kms > 299792.458 ? `${(kms / 299792.458).toFixed(2)} c` : `${kms.toFixed(0)} km/s`;
    }
    if (this.layer === 1) {
      if (t < 0.45) return `${(0.002 + t * 0.7).toFixed(3)} c`;
      return `${(0.05 + (t - 0.45) * 3.4).toFixed(2)} LY/s`;
    }
    if (this.layer === 2) return `${(0.5 + t * 140).toFixed(1)} LY/s`;
    return `${(0.02 + t * 4.4).toFixed(2)} Mpc/s`;
  }
}
