// Lightning Engine: arcos ramificados com núcleo claro e halo, renderizados
// como faixas voltadas para a câmera. A forma é regenerada só quando a
// "janela" de tempo do arco muda (frequência = flicker), com semente fixa.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { RibbonGeometry, makeRibbonMaterial } from '../ribbon.js';
import { GroundRing } from '../ground-ring.js';
import { boltTiming, boltShape, maxPointsPerBolt } from '../lightning-gen.js';
import { hashSeed } from '../rng.js';

export class LightningLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'lightning:' + layer.id;
    this.ribbon = new RibbonGeometry(256);
    this.glowMat = makeRibbonMaterial(false);
    this.coreMat = makeRibbonMaterial(true);
    this.glow = new THREE.Mesh(this.ribbon.geometry, this.glowMat);
    this.core = new THREE.Mesh(this.ribbon.geometry, this.coreMat);
    this.glow.frustumCulled = this.core.frustumCulled = false;
    this.glow.renderOrder = 5; this.core.renderOrder = 6;
    this.ring = new GroundRing();
    this.root.add(this.ring.mesh, this.glow, this.core);
    this.cache = [];
    this.setLayer(layer);
  }

  setLayer(layer) {
    super.setLayer(layer);
    this.cache = []; // a forma depende dos parâmetros: regenerar
    const p = layer.params;
    const cap = Math.round(p.bolts) * maxPointsPerBolt(Math.round(p.detail), Math.round(p.branches));
    if (this.ribbon.ensure(cap)) {
      this.glow.geometry = this.ribbon.geometry;
      this.core.geometry = this.ribbon.geometry;
    }
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, p.fadeIn, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const pos = this.updateAnchor();
    this.root.position.set(pos[0], pos[1], pos[2]);
    const seed = hashSeed(this.ctx.seed(), L.id);
    const tau = t - L.start;
    const n = Math.round(p.bolts);
    const rb = this.ribbon;
    rb.begin();
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const { slot, alpha } = boltTiming(seed, i, tau, p.flicker);
      if (alpha <= 0.01) continue;
      let c = this.cache[i];
      if (!c || c.slot !== slot) {
        c = this.cache[i] = { slot, strips: boltShape(seed, i, slot, p) };
      }
      for (const s of c.strips) rb.addStrip(s.pts, s.w, alpha);
      energy += alpha;
    }
    rb.end();

    for (const [mat, widthScale] of [[this.glowMat, p.width * p.glow], [this.coreMat, p.width]]) {
      const u = mat.uniforms;
      u.uWidthScale.value = widthScale;
      u.uColor.value.set(p.color);
      u.uCoreColor.value.set(p.coreColor);
      u.uIntensity.value = p.intensity;
      u.uOpacity.value = p.opacity * env;
    }
    this.ring.mesh.visible = !!p.ring;
    if (p.ring) {
      const flash = 0.65 + 0.5 * Math.min(1, energy / Math.max(1, n * 0.5));
      this.ring.set(p.ringSize, p.color, p.coreColor, p.intensity * flash, p.opacity * env, t, seed);
    }
  }

  dispose() {
    this.ribbon.dispose();
    this.glowMat.dispose();
    this.coreMat.dispose();
    this.ring.dispose();
  }
}
