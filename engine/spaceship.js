/**
 * ASTRALIS — flight mode.
 *
 * A procedurally built long-range scout: no model downloads, no assets beyond
 * the engine shader. Physics is arcade-real: throttle-driven forward thrust,
 * local-axis pitch/yaw/roll, a soft world boundary and a chase camera with
 * damping. Autopilot steers for the selected object and parks in orbit.
 */
import * as THREE from 'three';
import { createThrusterMaterial, makeGlow } from '../cosmos/shaders.js';

const MAX_SPEED = 30;
const CHASE_OFFSET = new THREE.Vector3(1.3, 1.5, 8.7);
const CRUISE_KM_S = {
  orbital: 7.66,
  solar: 30,
  stellar: 30000,
  galactic: 220000,
  cosmic: 600000
};

function mergeGeometry(parts) {
  const group = new THREE.Group();
  for (const part of parts) group.add(part);
  return group;
}

export class Spaceship {
  constructor({ scene, camera, canvas, quality }) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.quality = quality;
    this.active = false;
    this.throttle = 0.38;
    this.boost = false;
    this.autopilot = false;
    this.autopilotTarget = new THREE.Vector3();
    this.bound = 120;
    this.scaleId = 'orbital';
    this.velocity = new THREE.Vector3();
    this.angular = new THREE.Vector2();
    this.keys = new Set();
    this.drag = null;
    this.dragging = false;
    this._tmpForward = new THREE.Vector3();
    this._tmpDesired = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpLook = new THREE.Vector3();
    this._chase = new THREE.Vector3();
    this._clock = 0;

    this.group = this.build();
    this.group.visible = false;
    this.scene.add(this.group);

    this.onKeyDown = this.handleKeyDown.bind(this);
    this.onKeyUp = this.handleKeyUp.bind(this);
    this.onPointerDown = this.handlePointerDown.bind(this);
    this.onPointerMove = this.handlePointerMove.bind(this);
    this.onPointerUp = this.handlePointerUp.bind(this);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  /* ------------------------------------------------------------------ *
   *  Model
   * ------------------------------------------------------------------ */
  build() {
    const root = new THREE.Group();
    root.name = 'astralis-scout';
    const model = new THREE.Group();
    root.add(model);

    // There is no environment map in flight, so high metalness would render
    // the hull almost black against space. A semi-metal finish keeps it lit
    // by the ship's own fill light without losing the brushed look.
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xdfe6ee, metalness: 0.45, roughness: 0.34
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1b2530, metalness: 0.32, roughness: 0.5
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xff9b3f, metalness: 0.35, roughness: 0.4,
      emissive: 0x7a3208, emissiveIntensity: 0.8
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8fe0ff, metalness: 0.3, roughness: 0.05,
      emissive: 0x2b7ea8, emissiveIntensity: 0.65,
      transparent: true, opacity: 0.92
    });

    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.95, 8, 16), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.z = 0.05;
    model.add(hull);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.72, 18), hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -0.78;
    model.add(nose);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 1.1), accentMat);
    spine.position.set(0, 0.16, 0.02);
    model.add(spine);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), glassMat);
    cockpit.rotation.x = -Math.PI / 2;
    cockpit.position.set(0, 0.14, -0.34);
    model.add(cockpit);

    // Swept wings built from three tapered slabs per side.
    for (const side of [-1, 1]) {
      const wingRoot = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.035, 0.5), hullMat);
      wingRoot.position.set(side * 0.48, -0.02, 0.28);
      wingRoot.rotation.y = side * 0.28;
      wingRoot.rotation.z = side * -0.08;
      model.add(wingRoot);
      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.3), darkMat);
      wingTip.position.set(side * 0.96, -0.02, 0.47);
      wingTip.rotation.y = side * 0.46;
      model.add(wingTip);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.3), accentMat);
      fin.position.set(side * 0.72, 0.2, 0.56);
      fin.rotation.z = side * -0.28;
      model.add(fin);
    }

    // Twin engine nacelles and their thruster plumes.
    this.thrusterMaterials = [];
    this.thrusterGlows = [];
    for (const side of [-1, 1]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 0.62, 14), darkMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(side * 0.3, -0.03, 0.52);
      model.add(nacelle);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.014, 6, 18), accentMat);
      ring.position.set(side * 0.3, -0.03, 0.83);
      model.add(ring);

      const plumeMat = createThrusterMaterial(0x7fc4ff);
      const plume = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.05, 0.9, 12, 1, true),
        plumeMat
      );
      plume.rotation.x = Math.PI / 2;
      plume.position.set(side * 0.3, -0.03, 1.18);
      model.add(plume);
      this.thrusterMaterials.push(plumeMat);

      const glow = makeGlow(0x8fd0ff, 0.5, 0.35);
      glow.position.set(side * 0.3, -0.03, 0.95);
      model.add(glow);
      this.thrusterGlows.push(glow);
    }

    const engineLight = new THREE.PointLight(0x8fc8ff, 0.85, 5, 2);
    engineLight.position.set(0, 0, 1.0);
    model.add(engineLight);

    // A soft cabin fill from above the nose so the operator can actually read
    // the silhouette against a black sky or a sunlit planet.
    const fillLight = new THREE.PointLight(0xbfd9ff, 1.15, 7, 2);
    fillLight.position.set(0, 2.2, -2.4);
    model.add(fillLight);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), hullMat);
    antenna.position.set(0, 0.35, -0.1);
    antenna.rotation.x = 0.35;
    model.add(antenna);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), hullMat);
    dish.position.set(0, 0.58, -0.18);
    dish.rotation.x = Math.PI * 0.62;
    model.add(dish);

    const markerLight = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff6a4a }));
    markerLight.position.set(0, -0.16, -0.6);
    model.add(markerLight);

    this.model = model;
    this.engineLight = engineLight;
    return root;
  }

  /* ------------------------------------------------------------------ *
   *  Lifecycle
   * ------------------------------------------------------------------ */
  enter({ scaleId = 'orbital', bound = 120, focus = null } = {}) {
    this.active = true;
    this.scaleId = scaleId;
    this.bound = bound;
    this.throttle = 0.15;
    this.velocity.set(0, 0, 0);
    this.keys.clear();
    this.autopilot = false;
    this.group.visible = true;

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    // Never drop the scout through the world it is parked above: short hops
    // near a planet, a longer lead when the camera is already in deep space.
    const lead = THREE.MathUtils.clamp(this.camera.position.length() * 0.35, 2.2, 9);
    this.group.position.copy(this.camera.position).add(forward.clone().multiplyScalar(lead));
    this.group.quaternion.copy(this.camera.quaternion);
    if (focus && focus.isVector3) this.autopilotTarget.copy(focus);
    else this.autopilotTarget.set(0, 0, 0);
    const chase = CHASE_OFFSET.clone().applyQuaternion(this.group.quaternion);
    this.camera.position.copy(this.group.position).add(chase);
    this.camera.lookAt(this.group.position.clone().addScaledVector(forward, 6));
    return this.group.position.clone();
  }

  exit() {
    this.active = false;
    this.group.visible = false;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.autopilot = false;
  }

  setEnvironment(scaleId, bound) {
    this.scaleId = scaleId;
    this.bound = bound;
  }

  setThrottle(value) {
    this.throttle = THREE.MathUtils.clamp(value, 0, 1);
  }

  setAutopilot(enabled, target = null) {
    this.autopilot = !!enabled;
    if (target && target.isVector3) this.autopilotTarget.copy(target);
  }

  get speed() { return this.velocity.length(); }

  get speedKms() {
    return (this.speed / MAX_SPEED) * (CRUISE_KM_S[this.scaleId] || 1000);
  }

  /* ------------------------------------------------------------------ *
   *  Input
   * ------------------------------------------------------------------ */
  isTyping(event) {
    const tag = event.target?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable;
  }

  handleKeyDown(event) {
    if (!this.active || this.isTyping(event)) return;
    const code = event.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyX', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'KeyR'].includes(code)) {
      this.keys.add(code);
      if (code !== 'ShiftLeft' && code !== 'ShiftRight') event.preventDefault();
      if (code === 'KeyX') this.throttle = 0;
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.boost = true;
      if (code === 'KeyR') this.setAutopilot(!this.autopilot);
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.boost = false;
  }

  handlePointerDown(event) {
    if (!this.active) return;
    if (event.target !== this.canvas) return;
    this.dragging = true;
    this.drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    this.canvas.setPointerCapture?.(event.pointerId);
  }

  handlePointerMove(event) {
    if (!this.active || !this.dragging || !this.drag) return;
    if (event.pointerId !== this.drag.id) return;
    const dx = event.clientX - this.drag.x;
    const dy = event.clientY - this.drag.y;
    this.drag.x = event.clientX;
    this.drag.y = event.clientY;
    this.angular.x += dx * 0.0016;
    this.angular.y += dy * 0.0016;
    this.autopilot = false;
  }

  handlePointerUp(event) {
    if (this.drag && event.pointerId === this.drag.id) {
      this.dragging = false;
      this.drag = null;
      if (this.canvas.hasPointerCapture?.(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   *  Per-frame
   * ------------------------------------------------------------------ */
  update(dt, state = {}) {
    if (!this.active) return false;
    const d = Math.min(dt, 0.05);
    this._clock += d;

    // Keyboard flight surfaces.
    let yaw = 0;
    let pitch = 0;
    let roll = 0;
    if (this.keys.has('KeyA')) yaw += 1;
    if (this.keys.has('KeyD')) yaw -= 1;
    if (this.keys.has('KeyQ')) roll += 1;
    if (this.keys.has('KeyE')) roll -= 1;
    if (this.keys.has('ArrowUp')) pitch += 1;
    if (this.keys.has('ArrowDown')) pitch -= 1;
    if (this.keys.has('KeyW')) this.throttle = Math.min(1, this.throttle + d * 0.65);
    if (this.keys.has('KeyS')) this.throttle = Math.max(0, this.throttle - d * 0.9);

    // Mouse/touch deltas are accumulated by the pointer handlers.
    yaw += this.angular.x * 45 * d;
    pitch += this.angular.y * 45 * d;
    this.angular.multiplyScalar(0.82);
    if (Math.abs(this.angular.x) < 1e-4) this.angular.x = 0;
    if (Math.abs(this.angular.y) < 1e-4) this.angular.y = 0;

    this._tmpQuat.setFromEuler(new THREE.Euler(pitch * d * 1.25, yaw * d * 1.25, roll * d * 1.6, 'YXZ'));
    this.group.quaternion.multiply(this._tmpQuat).normalize();

    // Autopilot: approach the target, then settle into a slow orbit.
    if (this.autopilot && state.focusPoint) this.autopilotTarget.copy(state.focusPoint);
    if (this.autopilot) {
      const toTarget = this._tmpDesired.copy(this.autopilotTarget).sub(this.group.position);
      const distance = toTarget.length();
      if (distance > 0.001) {
        if (distance < 16 && state.focusPoint) {
          const tangent = new THREE.Vector3().crossVectors(toTarget, new THREE.Vector3(0, 1, 0)).normalize();
          toTarget.copy(tangent);
        }
        const desiredQuat = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().lookAt(new THREE.Vector3(), toTarget, new THREE.Vector3(0, 1, 0))
        );
        this.group.quaternion.slerp(desiredQuat, Math.min(1, d * (distance > 24 ? 1.15 : 0.55)));
      }
      this.throttle = Math.max(this.throttle, 0.22);
      this.throttle = Math.min(this.throttle, 0.5);
    }

    // Soft boundary: turn the ship back toward the centre before it leaves.
    const radius = this.group.position.length();
    if (radius > this.bound) {
      const inward = this._tmpDesired.copy(this.group.position).multiplyScalar(-1).normalize();
      const desiredQuat = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(new THREE.Vector3(), inward, new THREE.Vector3(0, 1, 0))
      );
      this.group.quaternion.slerp(desiredQuat, Math.min(1, d * 1.6));
      this.throttle = Math.min(this.throttle, 0.3);
      if (radius > this.bound * 1.25) {
        this.group.position.multiplyScalar(this.bound / radius);
        this.velocity.multiplyScalar(0.4);
      }
    }

    const forward = this._tmpForward.set(0, 0, -1).applyQuaternion(this.group.quaternion);
    const targetSpeed = this.throttle * MAX_SPEED * (this.boost ? 2.6 : 1);
    const desiredVelocity = forward.clone().multiplyScalar(targetSpeed);
    this.velocity.lerp(desiredVelocity, 1 - Math.pow(0.002, d));
    this.group.position.addScaledVector(this.velocity, d);

    // Visual engine response.
    const power = THREE.MathUtils.clamp(this.throttle + (this.boost ? 0.6 : 0), 0, 1.4);
    for (const mat of this.thrusterMaterials) {
      mat.uniforms.uTime.value = this._clock;
      mat.uniforms.uPower.value = 0.16 + power * 0.55;
    }
    for (const glow of this.thrusterGlows) {
      glow.material.opacity = 0.1 + power * 0.32;
      glow.scale.setScalar(0.3 + power * 0.34);
    }
    if (this.engineLight) this.engineLight.intensity = 0.35 + power * 1.2;

    // Subtle bank into turns, applied to the model rather than the flight frame.
    const bank = THREE.MathUtils.clamp(-yaw * 0.12 - this.angular.x * 1.4, -0.35, 0.35);
    this.model.rotation.z += (bank - this.model.rotation.z) * Math.min(1, d * 4);
    this.model.rotation.x = Math.sin(this._clock * 0.7) * 0.012;

    // Chase camera with critically damped follow. Portrait screens get a
    // narrower shoulder offset so the scout stays in frame instead of drifting
    // to the left edge of a phone.
    const offset = CHASE_OFFSET.clone();
    if (this.camera.aspect < 0.8) offset.x *= 0.45;
    offset.applyQuaternion(this.group.quaternion);
    const desired = this.group.position.clone().add(offset);
    this.camera.position.lerp(desired, 1 - Math.pow(0.0007, d));
    this._tmpLook.copy(this.group.position).addScaledVector(forward, 7);
    this.camera.lookAt(this._tmpLook);
    return true;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.scene.remove(this.group);
  }
}

export const SPACESHIP_BOUNDS = {
  orbital: 70,
  solar: 320,
  stellar: 130,
  galactic: 190,
  cosmic: 220
};
