/**
 * ASTRALIS — screen-space label field.
 *
 * DOM labels rather than sprites: crisp type at any DPR, real hit targets and
 * accessible buttons. Each label is positioned from a live 3D vector, then a
 * priority sort with a cheap collision pass decides what survives on screen.
 * The tier cap comes from the quality governor, so a phone gets eight labels
 * and a desktop gets twenty-eight.
 */
export class LabelSystem {
  constructor(container, { onSelect } = {}) {
    this.container = container;
    this.onSelect = onSelect || (() => {});
    this.entries = [];
    this.elements = new Map();
    this.enabled = true;
    this.limit = 20;
    this.projected = [];
    this.rects = [];
    this.lastSignature = '';
    this.frame = 0;
    this._onClick = (event) => {
      const button = event.currentTarget;
      const id = button?.dataset?.docid;
      if (id) this.onSelect(id);
    };
  }

  setLabels(labels) {
    const signature = labels.map((l) => l.id).join('|');
    if (signature !== this.lastSignature) {
      this.lastSignature = signature;
      for (const { el } of this.elements.values()) el.remove();
      this.elements.clear();
      for (const label of labels) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'sky-label';
        el.dataset.id = label.id;
        el.dataset.docid = label.docId || label.id;
        el.innerHTML = '<span class="sky-label-pip"></span><span class="sky-label-text"></span>';
        el.querySelector('.sky-label-text').textContent = label.text;
        el.addEventListener('click', this._onClick);
        this.container.appendChild(el);
        this.elements.set(label.id, { el, label, shown: false });
      }
    }
    this.entries = labels;
    for (const label of labels) {
      const entry = this.elements.get(label.id);
      if (entry && entry.label.text !== label.text) {
        entry.label = label;
        entry.el.querySelector('.sky-label-text').textContent = label.text;
      }
    }
  }

  setLimit(limit) {
    this.limit = Math.max(0, limit | 0);
  }

  setActive(id) {
    for (const [key, entry] of this.elements) {
      entry.el.classList.toggle('is-active', key === id);
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (!this.enabled) {
      for (const { el } of this.elements.values()) el.classList.add('is-hidden');
    }
  }

  update(camera, width, height) {
    if (!this.entries.length) return;
    this.frame += 1;
    const projected = this.projected;
    projected.length = 0;

    for (const label of this.entries) {
      const entry = this.elements.get(label.id);
      if (!entry) continue;
      const world = label.position;
      const view = camera.worldToLocal ? camera.worldToLocal(world.clone()) : world.clone().applyMatrix4(camera.matrixWorldInverse);
      if (view.z > -0.08) {
        entry.shown = false;
        entry.el.classList.add('is-hidden');
        continue;
      }
      const p = world.clone().project(camera);
      if (p.z < -1 || p.z > 1 || p.x < -1.08 || p.x > 1.08 || p.y < -1.08 || p.y > 1.08) {
        entry.shown = false;
        entry.el.classList.add('is-hidden');
        continue;
      }
      projected.push({
        id: label.id,
        entry,
        x: (p.x * 0.5 + 0.5) * width,
        y: (-p.y * 0.5 + 0.5) * height,
        z: p.z,
        priority: label.priority || 0,
        hidden: !!label.hidden
      });
    }

    projected.sort((a, b) => b.priority - a.priority || a.z - b.z);
    const rects = this.rects;
    rects.length = 0;
    let shownCount = 0;

    for (const item of projected) {
      const { entry } = item;
      if (!this.enabled || item.hidden || shownCount >= this.limit) {
        entry.shown = false;
        entry.el.classList.add('is-hidden');
        continue;
      }
      const text = entry.label.text || '';
      const w = Math.min(190, 26 + text.length * 7.1);
      const h = 20;
      const left = item.x - 10;
      const top = item.y - h / 2;
      let collides = false;
      for (const r of rects) {
        if (left < r.right + 6 && left + w > r.left - 6 && top < r.bottom + 2 && top + h > r.top - 2) {
          collides = true;
          break;
        }
      }
      if (collides && item.priority < 90) {
        entry.shown = false;
        entry.el.classList.add('is-hidden');
        continue;
      }
      rects.push({ left, right: left + w, top, bottom: top + h });
      shownCount += 1;
      entry.shown = true;
      entry.el.classList.remove('is-hidden');
      entry.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0)`;
      // Fade the far shell of labels so the centre of attention stays loud.
      entry.el.style.opacity = String(Math.max(0.34, 1 - Math.max(0, item.z) * 0.35));
    }
  }

  dispose() {
    for (const { el } of this.elements.values()) {
      el.removeEventListener('click', this._onClick);
      el.remove();
    }
    this.elements.clear();
    this.entries = [];
  }
}
