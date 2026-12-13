/**
 * ASTRALIS — multi-scale universe orchestrator.
 * Builds and owns all four cosmic layers plus the local Milky Way skybox.
 * Only the active scale is rendered, so 180k galaxy stars, 45k cosmic-web
 * particles and the full solar system never fight for the same frame.
 */
import * as THREE from 'three';
import { SCALE_LAYERS, OBJECT_MAP } from './ephemeris.js';
import { createSolarLayer } from './cosmos/solar.js';
import { createStellarLayer } from './cosmos/stellar.js';
import { createGalacticLayer } from './cosmos/galactic.js';
import { createCosmicLayer } from './cosmos/cosmic.js';

export class Cosmos {
  constructor({ scene, textures, pixelRatio = 1 }) {
    this.scene = scene;
    this.textures = textures;
    this.pixelRatio = pixelRatio;
    this.activeLayer = 0;

    const skyTex = textures?.get('4k_stars_milky_way.jpg') || null;
    // A texture object can exist as a boot placeholder before its pixels
    // arrive; only tint the skybox when an actual image is bound.
    const hasSkyImage = Boolean(skyTex && skyTex.image);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      color: hasSkyImage ? 0x707070 : 0x05070b,
      fog: false
    });
    this.skybox = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 32), skyMat);
    this.skybox.name = 'MILKY_WAY_SKYBOX';
    this.skybox.rotation.y = Math.PI * 0.16;
    this.skybox.rotation.z = Math.PI * 0.08;
    this.skybox.renderOrder = -10;
    scene.add(this.skybox);

    this.layers = [
      createSolarLayer({ textures }),
      createStellarLayer({ textures }),
      createGalacticLayer({ textures }),
      createCosmicLayer({ textures })
    ];

    for (const layer of this.layers) {
      layer.group.visible = false;
      scene.add(layer.group);
    }
    this.layers[0].group.visible = true;

    this.labels = this.layers.flatMap((layer) => layer.labels);
    this.stats = {
      solarBodies: 17,
      fieldStars: 8000,
      oortParticles: 35000,
      galaxyStars: this.layers[2].starCount,
      cosmicNodes: this.layers[3].nodeCount,
      filamentParticles: 45000,
      filamentStrands: this.layers[3].strandCount
    };
  }

  setActiveLayer(index) {
    const i = Math.max(0, Math.min(this.layers.length - 1, index));
    this.activeLayer = i;
    this.layers.forEach((layer, j) => { layer.group.visible = j === i; });
  }

  getActiveLayer() {
    return this.layers[this.activeLayer];
  }

  getActiveIndex() {
    return this.activeLayer;
  }

  layerLabel(index = this.activeLayer) {
    return SCALE_LAYERS[index]?.label || '';
  }

  getAnchor(id) {
    const active = this.layers[this.activeLayer];
    if (active.anchors[id]) return active.anchors[id];
    for (const layer of this.layers) if (layer.anchors[id]) return layer.anchors[id];
    return null;
  }

  getAnchorInLayer(id, layerIndex) {
    return this.layers[layerIndex]?.anchors[id] || null;
  }

  getLayerIndexFor(id) {
    const obj = OBJECT_MAP.get(id);
    if (obj && Number.isInteger(obj.scaleLayer)) return obj.scaleLayer;
    for (let i = 0; i < this.layers.length; i++) if (this.layers[i].anchors[id]) return i;
    return 0;
  }

  getRadius(id) {
    const layerIndex = this.getLayerIndexFor(id);
    return this.layers[layerIndex]?.getRadius(id) ?? 1;
  }

  getHitTargets() {
    return this.getActiveLayer().hitTargets;
  }

  getLayerLabels(index = this.activeLayer) {
    return this.layers[index]?.labels || [];
  }

  getWorldPosition(id, target = new THREE.Vector3()) {
    const anchor = this.getAnchor(id);
    if (!anchor) return null;
    anchor.updateWorldMatrix(true, false);
    return anchor.getWorldPosition(target);
  }

  setLiveISS(iss) {
    return this.layers[0].setLiveISS?.(iss) || false;
  }

  getISSWorldPosition(target = new THREE.Vector3()) {
    return this.layers[0].getISSWorldPosition?.(target) || null;
  }

  update(ctx) {
    const layer = this.getActiveLayer();
    layer.update(ctx);
    if (this.skybox && ctx.camera) {
      this.skybox.position.copy(ctx.camera.position);
      this.skybox.rotation.y += (ctx.dt || 0) * 0.00035;
    }
  }

  setResolution(width, height) {
    for (const layer of this.layers) layer.setResolution(width, height);
  }

  dispose() {
    // Textures come from the engine and are disposed there; anything created
    // inside a layer (glow sprites, procedural fallbacks) is owned here.
    const sharedTextures = new Set();
    if (this.textures && typeof this.textures.values === 'function') {
      for (const texture of this.textures.values()) sharedTextures.add(texture);
    }

    const geometries = new Set();
    const materials = new Set();
    const collect = (root) => {
      if (!root) return;
      root.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          const list = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of list) materials.add(material);
        }
      });
    };
    collect(this.skybox);
    for (const layer of this.layers) collect(layer.group);

    for (const geometry of geometries) geometry.dispose();

    const textureSlots = [
      'map', 'alphaMap', 'bumpMap', 'normalMap', 'roughnessMap',
      'metalnessMap', 'emissiveMap', 'aoMap', 'specularMap'
    ];
    for (const material of materials) {
      for (const slot of textureSlots) {
        const texture = material[slot];
        if (texture && !sharedTextures.has(texture)) texture.dispose();
      }
      material.dispose();
    }

    if (this.skybox) {
      this.scene?.remove(this.skybox);
      this.skybox = null;
    }
    for (const layer of this.layers) this.scene?.remove(layer.group);
    this.layers.length = 0;
    this.labels = [];
    this.stats = {};
  }
}

export { SCALE_LAYERS };
