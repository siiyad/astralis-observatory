/**
 * ASTRALIS — scale orchestrator.
 *
 * Owns one layer per scale and swaps them as a unit. Only the active layer
 * updates, which keeps the per-frame cost flat no matter how much catalogue
 * data exists further out. The engine talks to this module, never to a layer.
 */
import { SCALES, scaleFor } from './ephemeris.js';
import { createOrbitalLayer } from './layers/orbital.js';
import { createSolarLayer } from './layers/solar.js';
import { createStellarLayer } from './layers/stellar.js';
import { createGalacticLayer } from './layers/galactic.js';
import { createCosmicLayer } from './layers/cosmic.js';

const FACTORIES = {
  orbital: createOrbitalLayer,
  solar: createSolarLayer,
  stellar: createStellarLayer,
  galactic: createGalacticLayer,
  cosmic: createCosmicLayer
};

export class CosmosLayers {
  constructor({ scene, quality, textures }) {
    this.scene = scene;
    this.quality = quality;
    this.layers = new Map();
    this.activeId = null;
    this.active = null;
    for (const scale of SCALES) {
      const layer = FACTORIES[scale.id]({ quality, textures });
      layer.group.visible = false;
      scene.add(layer.group);
      this.layers.set(scale.id, layer);
    }
  }

  get current() { return this.active; }

  setScale(id) {
    const layer = this.layers.get(id);
    if (!layer || id === this.activeId) return this.active;
    if (this.active) this.active.group.visible = false;
    this.activeId = id;
    this.active = layer;
    layer.group.visible = true;
    return layer;
  }

  update(state) {
    if (this.active) this.active.update({ ...state, scale: this.activeId });
  }

  labels() {
    return this.active ? this.active.labels : [];
  }

  focus(id) {
    if (!this.active) return null;
    return this.active.focus(id);
  }

  /** Which scale a catalogue object should be viewed in. */
  scaleFor(id) {
    return scaleFor(id);
  }

  setVisibility(layerId, visible) {
    const layer = this.layers.get(layerId);
    if (layer && layerId !== this.activeId) layer.group.visible = !!visible;
  }

  dispose() {
    for (const layer of this.layers.values()) {
      this.scene.remove(layer.group);
      layer.group.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((m) => m.dispose());
        }
      });
    }
    this.layers.clear();
    this.active = null;
  }
}
