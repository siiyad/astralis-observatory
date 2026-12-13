/**
 * ASTRALIS — projected instrument labels.
 * Lightweight DOM labels (no CSS2DRenderer) with density control and
 * per-scale visibility; clicking a label selects the body.
 */
import * as THREE from 'three';
import { OBJECT_MAP } from '../ephemeris.js';

export class LabelLayer {
  constructor(container, { onSelect, density = 'high' } = {}) {
    this.container = container;
    this.onSelect = onSelect;
    this.density = density;
    this.entries = [];
    this.enabled = true;
    this._v = new THREE.Vector3();
    this._cam = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this.rightInset = 0;
  }

  setRightInset(px) {
    this.rightInset = Math.max(0, Number(px) || 0);
  }

  build(descriptors) {
    this.container.innerHTML = '';
    this.entries = descriptors.map((d) => {
      const obj = OBJECT_MAP.get(d.id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `astro-label astro-label--${d.kind || 'object'}`;
      el.dataset.objectId = d.id;
      el.dataset.layer = String(d.layer);
      const tick = document.createElement('span');
      tick.className = 'astro-label__tick';
      const text = document.createElement('span');
      text.className = 'astro-label__text';
      text.textContent = d.name || obj?.name || d.id;
      el.append(tick, text);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onSelect) this.onSelect(d.id);
      });
      this.container.appendChild(el);
      return { descriptor: d, el, text };
    });
    for (const entry of this.entries) {
      const measured = entry.el.offsetWidth;
      if (measured) {
        entry.width = Math.ceil(measured);
        entry.height = Math.ceil(entry.el.offsetHeight) || 14;
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) for (const entry of this.entries) entry.el.classList.remove('visible');
  }

  setDensity(density) {
    this.density = density;
  }

  update(camera, activeLayer) {
    if (!this.enabled) return;
    camera.updateMatrixWorld();
    this._fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const stageW = Math.max(280, w - this.rightInset);
    const candidates = [];

    for (const entry of this.entries) {
      const d = entry.descriptor;
      entry.el.classList.remove('visible');
      if (d.layer !== activeLayer) continue;
      if (this.density === 'off') continue;
      if (this.density === 'key' && (d.priority || 2) > 2) continue;

      d.anchor.updateWorldMatrix(true, false);
      d.anchor.getWorldPosition(this._cam);
      this._v.copy(this._cam).sub(camera.position);
      const dist = this._v.length();
      if (this._v.dot(this._fwd) <= 0.04) continue;
      if (d.kind === 'moon' && dist > 32 && activeLayer === 0) continue;
      if (d.hideWithin && dist < d.hideWithin) continue;

      this._v.copy(this._cam).project(camera);
      if (this._v.z < -1 || this._v.z > 1) continue;
      if (Math.abs(this._v.x) > 1.02 || Math.abs(this._v.y) > 1.02) continue;

      const x = (this._v.x * 0.5 + 0.5) * w;
      const y = (-this._v.y * 0.5 + 0.5) * h;
      if (x < 6 || x > stageW - 6 || y < 46 || y > h - 44) continue;
      if (!entry.width) {
        const chars = Math.max(3, entry.text.textContent.length);
        entry.width = Math.round(chars * 6.05 + 22);
        entry.height = 14;
      }
      candidates.push({ entry, d, x, y, dist });
    }

    const kindRank = (kind) => {
      if (kind === 'structure' || kind === 'blackhole') return 0;
      if (kind === 'galaxy' || kind === 'planet' || kind === 'nebula') return 1;
      if (kind === 'supercluster' || kind === 'void') return 2;
      if (kind === 'star') return 3;
      return 4;
    };

    // The three landmark structures of the cosmic web must remain legible at
    // every camera angle. They claim space first and may step vertically
    // instead of disappearing behind another designation.
    const LANDMARKS = new Set(['laniakea', 'shapley', 'local-group']);

    candidates.sort((a, b) => {
      const asel = a.entry.el.classList.contains('is-selected') ? 0 : 1;
      const bsel = b.entry.el.classList.contains('is-selected') ? 0 : 1;
      if (asel !== bsel) return asel - bsel;
      const al = LANDMARKS.has(a.d.id) ? 0 : 1;
      const bl = LANDMARKS.has(b.d.id) ? 0 : 1;
      if (al !== bl) return al - bl;
      const ap = a.d.priority || 2;
      const bp = b.d.priority || 2;
      if (ap !== bp) return ap - bp;
      const ak = kindRank(a.d.kind);
      const bk = kindRank(b.d.kind);
      if (ak !== bk) return ak - bk;
      return a.dist - b.dist;
    });

    // Greedy screen-space declutter: important labels claim space first and
    // overlapping designations fade instead of piling up at the barycentre.
    const placed = [];
    for (const candidate of candidates) {
      const { entry, d, x, y, dist } = candidate;
      const selected = entry.el.classList.contains('is-selected');
      const landmark = LANDMARKS.has(d.id);
      const rightBound = stageW - 12;
      let leftSide = x + 10 + entry.width > rightBound;
      if (leftSide && x - 10 - entry.width < 12) {
        if (x + 10 + entry.width > rightBound) continue;
        leftSide = false;
      }
      const left = leftSide ? x - 10 - entry.width : x + 10;

      const offsets = landmark ? [0, -20, 20, -40, 40, -60, 60, -80, 80] : [0];
      let chosenTop = null;
      for (const dy of offsets) {
        const top = y + dy - entry.height / 2;
        if (top + entry.height > h - 44 || top < 46) {
          if (landmark) continue;
        }
        const rect = { l: left, t: top, r: left + entry.width, b: top + entry.height };
        let blocked = false;
        for (const p of placed) {
          if (rect.l < p.r + 4 && rect.r > p.l - 4 && rect.t < p.b + 2 && rect.b > p.t - 2) {
            blocked = true;
            break;
          }
        }
        if (!blocked) { chosenTop = top; break; }
      }
      if (chosenTop === null) {
        if (!selected && !landmark) continue;
        if (landmark) chosenTop = y - entry.height / 2;
        else chosenTop = y - entry.height / 2;
      }

      const rect = { l: left, t: chosenTop, r: left + entry.width, b: chosenTop + entry.height };
      placed.push(rect);
      entry.el.classList.toggle('is-left', leftSide);
      const tx = leftSide ? x - 10 : x + 10;
      const ty = chosenTop + entry.height / 2;
      entry.el.style.transform =
        `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) translate(${leftSide ? '-100%' : '0'}, -50%)`;
      entry.el.classList.add('visible');
      entry.el.style.zIndex = String(120 - (d.priority || 2) - (selected ? 40 : 0));
      entry.el.dataset.distance = dist.toFixed(2);
    }
  }
}
