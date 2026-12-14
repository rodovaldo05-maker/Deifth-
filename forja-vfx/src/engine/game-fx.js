// Efeitos das habilidades do FrutoPerdido Arena tocando junto com as animações do jogo no manequim.
//
// O sistema de efeitos do jogo (src/jogo/combat/fx.js) e as pistas por animação (fx-cues.js) são
// usados como vieram. Eles procuram os ossos do personagem pelo nome (hand_L, foot_R, chest...):
// aqui cada nome vira um marcador invisível preso à articulação correspondente do manequim, na
// escala do jogo, então fitas, chamas e anéis saem do membro certo.
//
// Determinismo: os efeitos avançam no mesmo passo de 1/60 s da simulação do Forja e usam um
// gerador com a semente do projeto no lugar de Math.random. Voltar no tempo refaz tudo do início,
// então o scrub mostra sempre o mesmo resultado.

import * as THREE from 'three';
import { FxSystem, FxTrack } from '../jogo/combat/fx.js';
import { animCues } from '../jogo/combat/fx-cues.js';
import { gameAnimClock, GAME_SCALE } from './game-anims.js';
import { isGameAnim } from './game-anim-ids.js';
import { MANNEQUIN_LEGS } from './mannequin.js';
import { createRng, hashSeed } from './rng.js';

const STEP = 1 / 60;
const FX_BRIGHT = 0.8, FX_FLASH = 0.6;

// osso do jogo → [articulação do manequim, posição local em unidades do manequim]
// O lado _L do jogo fica em +x, que é o braço/perna "R" do manequim.
function boneMap(m) {
  const map = {
    root: [m.body, [0, 0, 0]],
    hips: [m.pelvis, [0, 0, 0]],
    spine: [m.upper, [0, 0, 0]], spine1: [m.upper, [0, 0.35, 0]], chest: [m.upper, [0, 0.7, 0]],
    neck: [m.neck, [0, 0, 0]], head: [m.neck, [0, 0.12, 0]], jaw: [m.neck, [0, 0.1, 0.18]],
  };
  for (const [g, arm, leg] of [['L', m.armR, m.legR], ['R', m.armL, m.legL]]) {
    const fore = arm.userData.fore, knee = leg.userData.knee;
    Object.assign(map, {
      ['clavicle_' + g]: [arm, [0, 0, 0]], ['upperArm_' + g]: [arm, [0, 0, 0]],
      ['foreArm_' + g]: [fore, [0, 0, 0]], ['hand_' + g]: [fore, [0, -0.5, 0]],
      ['thigh_' + g]: [leg, [0, 0, 0]], ['shin_' + g]: [knee, [0, 0, 0]],
      ['foot_' + g]: [knee, [0, -0.77, 0.06]], ['toe_' + g]: [knee, [0, -0.9, 0.32]],
    });
  }
  return map;
}

export class GameFx {
  constructor(scene, camera, mannequin) {
    this.scene = scene; this.camera = camera; this.m = mannequin;
    this.fx = null; this.track = null; this.cur = null; this.owners = new Map();
    this.rand = createRng(1); this.seed = 1;
  }

  // criado só na primeira vez que uma animação do jogo pede efeitos (pools de partículas e malhas)
  ensure() {
    if (this.fx) return;
    this.fx = new FxSystem(this.scene, this.camera, { quality: 1 });
    // o jogo usa tone mapping ACES, que comprime os brilhos; o Forja não, então os efeitos entram um pouco mais fracos
    this.fx.setAccess({ bright: FX_BRIGHT, flash: FX_FLASH, shake: 0 });
    const bones = new Map(), k = GAME_SCALE / MANNEQUIN_LEGS.scale;
    for (const [name, [parent, pos]] of Object.entries(boneMap(this.m))) {
      const o = new THREE.Object3D();
      o.name = 'jogo_' + name; o.position.set(...pos); o.scale.setScalar(k);
      parent.add(o); bones.set(name, o);
    }
    // raiz do personagem do jogo: no chão, sob o corpo, olhando para +z (a frente do manequim)
    const root = new THREE.Object3D();
    root.name = 'jogo_personagem';
    root.getObjectByName = n => bones.get(n) || null;
    this.m.root.add(root);
    this.charRoot = root;
    this.m.root.updateMatrixWorld(true); // os marcadores já valem no primeiro passo
    // O Three.js sorteia o uuid de cada objeto novo com Math.random. Objetos que o jogo só cria no
    // primeiro uso (constelação do fatal do Tigre, arcos da onda espiritual) consumiriam números da
    // semente só na primeira passada e mudariam o resto do sorteio: são criados fora dela.
    this.fx.constellation(this.owner('tigre', 'humano'), [], []).kill();
    const real = Math.random, geo = this.fx.geo;
    this.fx.geo = new Proxy(geo, {
      get: (g, key) => {
        if (!(key in g) && typeof key === 'string' && /^arc\d+$/.test(key)) {
          const th = (Number(key.slice(3)) / 10) * Math.PI / 180, r = Math.random;
          Math.random = real;
          try { g[key] = new THREE.CylinderGeometry(1, 1, 1, 36, 6, true, -th, th * 2).translate(0, 0.5, 0); } finally { Math.random = r; }
        }
        return g[key];
      },
    });
  }

  owner(ch, form) {
    const id = ch === 'cavalo' ? form : ch + '_' + form, key = ch + ':' + id;
    if (!this.owners.has(key)) this.owners.set(key, this.fx.owner({ root: this.charRoot, char: ch, id, built: { kind: 'biped' } }, ch));
    return this.owners.get(key);
  }

  run(fn) {
    const r = Math.random;
    Math.random = this.rand;
    try { fn(); } finally { Math.random = r; }
  }

  // volta ao instante zero (o player refaz a simulação a partir daí)
  reset(seed) {
    this.track = null; this.cur = null;
    this.seed = seed >>> 0;
    if (this.fx) {
      this.run(() => this.fx.clear(null, true));
      this.fx.now = 0; this.fx.time = 0;
    }
    // semeado depois da limpeza, para a sequência não depender do que havia antes
    this.rand = createRng(hashSeed('efeitos-do-jogo', this.seed));
  }

  // um passo de 1/60 s no instante t, com o manequim já posado em t
  step(t, def) {
    const id = def?.animation;
    const on = def && def.gameFx !== false && isGameAnim(id);
    if (!on) { if (this.cur) { this.run(() => this.fx.clear(null, true)); this.track = null; this.cur = null; } return; }
    const clk = gameAnimClock(id, t, def.duration || 5);
    if (!clk) return;
    this.ensure();
    const b = this.m.body.position;
    this.charRoot.position.set(b.x, 0, b.z);
    this.charRoot.updateMatrixWorld(true);
    const key = id + '|' + clk.cycle;
    this.run(() => {
      if (key !== this.cur) {
        const cues = animCues(clk.ch, clk.form, clk.anim, clk.item, { preview: true, ticks: clk.ticks });
        this.track = new FxTrack(this.fx, this.owner(clk.ch, clk.form), cues, { land: clk.land });
        this.cur = key;
      }
      this.track.advance(clk.tick);
      this.fx.update(STEP);
    });
  }

  get active() { return !!this.cur; }
  get liveCount() { return this.cur && this.fx ? this.fx.add.n + this.fx.norm.n : 0; }
}
