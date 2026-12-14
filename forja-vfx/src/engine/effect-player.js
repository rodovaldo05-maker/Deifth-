// Reprodutor de efeitos: cria as camadas a partir da definição (JSON),
// controla o tempo e garante navegação previsível: voltar no tempo
// reinicia a simulação e a reconstrói do zero em passos fixos.
// Não conhece a interface do editor.

import * as THREE from 'three';
import { SIM_STEP } from './particle-sim.js';
import { ParticlesLayer } from './layers/particles-layer.js';
import { AuraLayer } from './layers/aura-layer.js';
import { LightningLayer } from './layers/lightning-layer.js';
import { FlameLayer } from './layers/flame-layer.js';
import { CrystalsLayer } from './layers/crystals-layer.js';
import { RibbonsLayer } from './layers/ribbons-layer.js';
import { PoolLayer } from './layers/pool-layer.js';
import { ShockwaveLayer } from './layers/shockwave-layer.js';
import { OrbLayer } from './layers/orb-layer.js';
import { TrailLayer } from './layers/trail-layer.js';
import { BeamLayer } from './layers/beam-layer.js';
import { SlashLayer } from './layers/slash-layer.js';
import { ShieldLayer } from './layers/shield-layer.js';

const FACTORIES = {
  particles: ParticlesLayer, aura: AuraLayer, lightning: LightningLayer,
  flame: FlameLayer, crystals: CrystalsLayer, ribbons: RibbonsLayer,
  pool: PoolLayer, shockwave: ShockwaveLayer, orb: OrbLayer,
  trail: TrailLayer, beam: BeamLayer, slash: SlashLayer, shield: ShieldLayer,
};

export class EffectPlayer {
  // env: { resolveAnchor(name, out[3]), pixelScale(), poseAt?(t) }
  // poseAt posiciona o manequim no instante t, antes de cada passo da
  // simulação: camadas presas às mãos e pés seguem a animação.
  constructor(env) {
    this.poseAt = env.poseAt || (() => {});
    // ganchos opcionais: efeitos fora das camadas (os do jogo) que andam no mesmo passo
    this.onReset = env.onReset || (() => {});
    this.onStep = env.onStep || (() => {});
    this.group = new THREE.Group();
    this.group.name = 'efeito';
    this.instances = new Map(); // id -> { inst, type }
    this.definition = null;
    this.time = 0;
    this.simTime = 0;
    this.playing = false;
    this.ctx = {
      resolveAnchor: env.resolveAnchor,
      pixelScale: env.pixelScale,
      seed: () => this.definition?.seed ?? 1,
    };
  }

  get duration() { return this.definition?.duration ?? 5; }

  // Sincroniza as instâncias com a definição (mantém as que não mudaram de tipo).
  setDefinition(def) {
    const seedChanged = this.definition && this.definition.seed !== def.seed;
    this.definition = def;
    const keep = new Set();
    def.layers.forEach((layer, order) => {
      keep.add(layer.id);
      let entry = this.instances.get(layer.id);
      if (entry && (entry.type !== layer.type || seedChanged)) {
        this.removeInstance(layer.id);
        entry = null;
      }
      if (!entry) {
        const Factory = FACTORIES[layer.type];
        if (!Factory) return;
        const inst = new Factory(layer, this.ctx);
        entry = { inst, type: layer.type };
        this.instances.set(layer.id, entry);
        this.group.add(inst.root);
      } else {
        entry.inst.setLayer(layer);
      }
      entry.inst.root.visible = layer.visible !== false;
      entry.order = order;
    });
    for (const id of [...this.instances.keys()]) if (!keep.has(id)) this.removeInstance(id);
    this.time = Math.min(this.time, this.duration);
    this.invalidate();
  }

  removeInstance(id) {
    const entry = this.instances.get(id);
    if (!entry) return;
    this.group.remove(entry.inst.root);
    entry.inst.dispose();
    this.instances.delete(id);
  }

  clear() {
    for (const id of [...this.instances.keys()]) this.removeInstance(id);
    this.definition = null;
  }

  // Força reconstrução da simulação até o tempo atual (após mudar parâmetros).
  invalidate() { this.simTime = Infinity; }

  play() {
    if (this.time >= this.duration - 1e-6 && !this.definition?.loop) this.seek(0);
    this.playing = true;
  }
  pause() { this.playing = false; }
  restart() { this.seek(0); this.playing = true; }

  seek(t) {
    this.time = Math.max(0, Math.min(this.duration, t));
    this.syncSimulation();
  }

  // Avança o tempo de reprodução (dt real, já limitado pelo chamador).
  advance(dt) {
    if (this.playing && this.definition) {
      this.time += dt;
      if (this.time >= this.duration) {
        if (this.definition.loop) {
          this.time = this.time % this.duration;
          this.invalidate();
        } else {
          this.time = this.duration;
          this.playing = false;
        }
      }
    }
    this.syncSimulation();
  }

  syncSimulation() {
    const target = this.time;
    if (target + 1e-9 < this.simTime) {
      for (const { inst } of this.instances.values()) inst.reset();
      this.simTime = 0;
      this.onReset(this.definition);
    }
    const layers = this.definition?.layers || [];
    while (this.simTime + SIM_STEP <= target + 1e-9) {
      this.poseAt(this.simTime);
      for (const layer of layers) {
        if (layer.visible === false) continue;
        this.instances.get(layer.id)?.inst.step(SIM_STEP, this.simTime);
      }
      this.onStep(this.simTime, this.definition);
      this.simTime += SIM_STEP;
    }
  }

  render() {
    this.poseAt(this.time);
    let particles = 0;
    for (const layer of this.definition?.layers || []) {
      const entry = this.instances.get(layer.id);
      if (!entry) continue;
      if (layer.visible === false) { entry.inst.root.visible = false; continue; }
      entry.inst.root.visible = true;
      entry.inst.render(this.time);
      particles += entry.inst.liveCount;
    }
    return { particles };
  }

  dispose() {
    this.clear();
  }
}
