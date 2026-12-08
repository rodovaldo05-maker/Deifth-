// Ponto de entrada dos personagens: cria Humano, Híbrido e Fera com esqueleto e animações prontos
// para AnimationMixer, exporta GLB e oferece o efeito visual de transformação.
import * as THREE from 'three';
import { buildBiped } from './biped.js';
import { buildBeast } from './beast.js';
import { buildBestaBiped, buildBestaBeast } from './besta.js';
import { buildTigreBiped, buildTigreBeast } from './tigre.js';
import { buildHumano } from './novos-humanos.js';
import { buildFenixHibrido, buildFenixFera, buildYeteFera, buildGuardiaoFera, buildOrientalFera, buildOcidentalFera } from './novos-feras.js';
import { bipedClips, beastClips, CLIP_LABELS } from './anim.js';
import { makeMaterials } from './materials.js';

/** formas de cada personagem; kind decide o esqueleto/animações, form o estilo de garras e cauda */
export const FORMS = {
  humano: { name: 'Humano', char: 'cavalo', form: 'humano', desc: 'Guerreiro de armadura escura com frisos ciano e rachaduras vermelhas' },
  hibrido: { name: 'Híbrido', char: 'cavalo', form: 'hibrido', desc: 'Meio-fera: pele azul, chifres, presas, garras, aura e cauda de chamas' },
  fera: { name: 'Fera', char: 'cavalo', form: 'fera', desc: 'Quadrúpede facetado com crina de chamas ciano e espinhos' },
  besta_humano: { name: 'Humana', char: 'besta', form: 'humano', desc: 'Armadura branca, preta e vermelha, cabelo prateado com pontas vermelhas, gemas vermelhas' },
  besta_hibrido: { name: 'Híbrida', char: 'besta', form: 'hibrido', desc: 'Chifres vermelhos, juba e barba brancas, presas, braços de pelo com garras e cauda com espinhos' },
  besta_fera: { name: 'Completa', char: 'besta', form: 'fera', desc: 'Leão branco com chifres vermelhos, máscara, juba facetada e energia branca e vermelha' },
  tigre_humano: { name: 'Humana', char: 'tigre', form: 'humano', desc: 'Cabelo branco com mechas pretas, regata listrada, cinto de sete estrelas, braçais pretos e calça branca' },
  tigre_hibrido: { name: 'Híbrida', char: 'tigre', form: 'hibrido', desc: 'Homem-tigre branco listrado, juba e barba loiras, garras douradas, pés de fera e cauda listrada' },
  tigre_fera: { name: 'Completa', char: 'tigre', form: 'fera', desc: 'Tigre branco feroz, musculoso, de listras tribais, chifres pretos e garras douradas' },
  // guia V5.1 dos cinco frutos (scale: tamanho da forma gigante; o esqueleto é o mesmo das coreografias)
  yete_humano: { name: 'Humana', char: 'yete', form: 'humano', desc: 'Casaco azul-marinho com gola de pelo branco, cabelo branco espetado, barba curta e braçadeiras de gelo' },
  yete_fera: { name: 'Completa', char: 'yete', form: 'fera', scale: 1.42, desc: 'Gigante azul-marinho de pelo em lascas brancas, chifres azuis curvos, garras e rachaduras de gelo ciano' },
  oriental_humano: { name: 'Humana', char: 'oriental', form: 'humano', desc: 'Túnica vermelha transpassada com gola creme e frisos dourados, cabelo vermelho longo e chifres dourados' },
  oriental_fera: { name: 'Completa', char: 'oriental', form: 'fera', scale: 1.12, desc: 'Dragão serpentino vermelho de ventre creme, crista e chifres dourados, juba carmesim e bigodes longos' },
  ocidental_humano: { name: 'Humana', char: 'ocidental', form: 'humano', desc: 'Armadura negra de placas com frisos e espinhos dourados, cabelo preto com mecha dourada' },
  ocidental_fera: { name: 'Completa', char: 'ocidental', form: 'fera', scale: 1.12, desc: 'Dragão negro de divisas douradas, chifres e espinhos dourados e asas de morcego com membrana negra e ouro' },
  fenix_humano: { name: 'Humana', char: 'fenix', form: 'humano', desc: 'Jaqueta azul com frisos dourados e faixa laranja, cabelo azul com pontas em chama, penas nos ombros' },
  fenix_hibrido: { name: 'Híbrida', char: 'fenix', form: 'hibrido', desc: 'Braços que viram asas de fogo, peito de penas, pernas de ave com garras douradas e cauda de penas' },
  fenix_fera: { name: 'Completa', char: 'fenix', form: 'fera', scale: 1.18, desc: 'Ave bípede de penas azul, violeta, laranja e ouro, bico cinza, crista de chama e cauda longa' },
  guardiao_humano: { name: 'Humana', char: 'guardiao', form: 'humano', desc: 'Túnica verde com tabardo de folhas, braçais de madeira, semente esmeralda e cabelo castanho com folhas' },
  guardiao_fera: { name: 'Guardião Orgânico', char: 'guardiao', form: 'fera', scale: 1.5, desc: 'Colosso de casca com placas douradas, cristais verdes, galhada, folhagem e rachaduras verdes luminosas' },
};
export const CHARACTERS = {
  cavalo: { name: 'Cavalo Demônio', forms: ['humano', 'hibrido', 'fera'], accent: 0x3fe4ff },
  besta: { name: 'Besta', forms: ['besta_humano', 'besta_hibrido', 'besta_fera'], accent: 0xff2d48 },
  tigre: { name: 'Tigre Branco', forms: ['tigre_humano', 'tigre_hibrido', 'tigre_fera'], accent: 0xd7b650 },
  yete: { name: 'Yete', forms: ['yete_humano', 'yete_fera'], accent: 0x7fe8ff },
  oriental: { name: 'Dragão Oriental', forms: ['oriental_humano', 'oriental_fera'], accent: 0xff3a20 },
  ocidental: { name: 'Dragão Ocidental', forms: ['ocidental_humano', 'ocidental_fera'], accent: 0xf2b21c },
  fenix: { name: 'Fênix', forms: ['fenix_humano', 'fenix_hibrido', 'fenix_fera'], accent: 0xff9a20 },
  guardiao: { name: 'Guardião', forms: ['guardiao_humano', 'guardiao_fera'], accent: 0x3cff6a },
};

export class Character {
  constructor(id, built, clips) {
    this.id = id; this.built = built;
    this.root = built.group; this.meshes = built.meshes; this.mats = built.mats;
    this.tris = built.tris; this.bones = built.bones; this.skeleton = built.skeleton;
    this.clips = clips; this.clipNames = clips.map((c) => c.name);
    this.mixer = new THREE.AnimationMixer(this.root);
    this.cur = null; this.then = null; this.time = 0;
    this.glowBase = { glowC: this.mats.glowC.emissiveIntensity, glowR: this.mats.glowR.emissiveIntensity, eye: this.mats.eye.emissiveIntensity };
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.cur && this.then) { const n = this.then; this.then = null; this.play(n, { fade: 0.35 }); } });
  }
  clipLabel(n) { return CLIP_LABELS[n] || n; }
  clip(name) { return this.clips.find((c) => c.name === name); }
  /** toca uma animação com transição suave; retorna a duração */
  play(name, { fade = 0.25, once, then = null } = {}) {
    const clip = this.clip(name) || this.clip('idle');
    const a = this.mixer.clipAction(clip);
    const loop = once ? false : clip.userData?.loop !== false;
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
    a.setEffectiveWeight(1);
    if (this.cur && this.cur !== a && fade > 0) { a.play(); this.cur.crossFadeTo(a, fade, false); }
    else { if (this.cur && this.cur !== a) this.cur.stop(); a.play(); }
    this.cur = a; this.then = then ?? (loop ? null : (name === 'death' ? null : 'idle'));
    return clip.duration;
  }
  update(dt) {
    this.time += dt;
    this.mixer.update(dt);
    const u = this.mats.flame.userData.uniforms; if (u) u.uTime.value = this.time;
    const p = 0.92 + 0.08 * Math.sin(this.time * 2.3) + 0.03 * Math.sin(this.time * 7.1);
    this.mats.glowC.emissiveIntensity = this.glowBase.glowC * p;
    this.mats.glowR.emissiveIntensity = this.glowBase.glowR * (0.9 + 0.12 * Math.sin(this.time * 1.7 + 1));
    this.mats.eye.emissiveIntensity = this.glowBase.eye * (0.95 + 0.05 * Math.sin(this.time * 3.3));
  }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); for (const m of Object.values(this.mats)) m.dispose(); }
}

const BUILDERS = {
  humano: (m) => buildBiped('humano', m), hibrido: (m) => buildBiped('hibrido', m), fera: (m) => buildBeast(m),
  besta_humano: (m) => buildBestaBiped('humano', m), besta_hibrido: (m) => buildBestaBiped('hibrido', m), besta_fera: (m) => buildBestaBeast(m),
  tigre_humano: (m) => buildTigreBiped('humano', m), tigre_hibrido: (m) => buildTigreBiped('hibrido', m), tigre_fera: (m) => buildTigreBeast(m),
  yete_humano: (m) => buildHumano('yete', m), yete_fera: buildYeteFera,
  oriental_humano: (m) => buildHumano('oriental', m), oriental_fera: buildOrientalFera,
  ocidental_humano: (m) => buildHumano('ocidental', m), ocidental_fera: buildOcidentalFera,
  fenix_humano: (m) => buildHumano('fenix', m), fenix_hibrido: buildFenixHibrido, fenix_fera: buildFenixFera,
  guardiao_humano: (m) => buildHumano('guardiao', m), guardiao_fera: buildGuardiaoFera,
};

/** cria o personagem pronto para animar. opts.clips = false pula o cozimento das animações (combate) */
export function createCharacter(id, { clips: withClips = true } = {}) {
  const f = FORMS[id]; if (!f) throw new Error('forma inexistente: ' + id);
  const mats = makeMaterials(f.char);
  const built = BUILDERS[id](mats);
  if (f.scale) built.group.scale.setScalar(f.scale); // formas gigantes: o esqueleto todo cresce junto
  const clips = !withClips ? [] : built.kind === 'quad' ? beastClips(built.rest) : bipedClips(built.rest, f.form);
  const c = new Character(id, built, clips);
  c.char = f.char; c.form = f.form; c.scale = f.scale || 1;
  return c;
}

/** exporta personagem (malhas + esqueleto + todas as animações) para GLB */
export async function exportGLB(c) {
  const { GLTFExporter } = await import('../vendor/three/addons/exporters/GLTFExporter.js');
  const was = c.root.position.clone(), wr = c.root.rotation.clone(), ws = c.root.scale.clone();
  c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0); c.root.scale.setScalar(c.scale || 1);
  c.mixer.stopAllAction(); c.skeleton.pose();
  const out = await new GLTFExporter().parseAsync(c.root, { binary: true, animations: c.clips, onlyVisible: true });
  c.root.position.copy(was); c.root.rotation.copy(wr); c.root.scale.copy(ws);
  c.play('idle', { fade: 0 });
  return new Blob([out], { type: 'model/gltf-binary' });
}

/** ZIP sem compressão (armazenado) com os arquivos dados: [{ name, data: Uint8Array }] */
export function zipStore(files) {
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = crcT[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [8, 0, 2], [14, crc, 4], [18, n, 4], [22, n, 4], [26, name.length, 2]].forEach(([o, v, b]) => (b === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [16, crc, 4], [20, n, 4], [24, n, 4], [28, name.length, 2], [42, off, 4]].forEach(([o, v, b]) => (b === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + n;
  }
  const cdSize = central.reduce((t, x) => t + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, cdSize, 4], [16, off, 4]].forEach(([o, v, b]) => (b === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true)));
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

/** efeito de transformação: carga de energia (anel + faíscas subindo) e explosão de estilhaços */
export class TransformFX {
  /** cor do efeito: ciano (Cavalo Demônio) ou vermelho (Besta) */
  setColor(hex) {
    const c = new THREE.Color(hex);
    this.mat.color.copy(c).multiplyScalar(3); this.ringMat.color.copy(c).multiplyScalar(2.5); this.light.color.copy(c);
  }
  constructor(scene) {
    this.scene = scene;
    const shardGeo = new THREE.TetrahedronGeometry(0.035, 0);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fe4ff).multiplyScalar(3), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    this.N = 160;
    this.shards = new THREE.InstancedMesh(shardGeo, this.mat, this.N); this.shards.frustumCulled = false; this.shards.visible = false;
    scene.add(this.shards);
    this.ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fe4ff).multiplyScalar(2.5), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), this.ringMat); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; scene.add(this.ring);
    this.light = new THREE.PointLight(0x48dcff, 0, 8, 1.5); scene.add(this.light);
    this.p = []; this.charging = 0; this.boom = 0; this.center = new THREE.Vector3();
    this.dummy = new THREE.Object3D();
  }
  charge(pos, dur) {
    this.center.copy(pos); this.charging = 0.0001; this.chargeDur = dur; this.boom = 0;
    this.p = Array.from({ length: this.N }, () => ({ a: Math.random() * Math.PI * 2, r: 0.5 + Math.random() * 0.6, y: Math.random() * 0.2, v: 0.6 + Math.random() * 1.2, s: Math.random(), mode: 0 }));
    this.shards.visible = true; this.ring.visible = true;
  }
  burst(pos) {
    this.center.copy(pos); this.charging = 0; this.boom = 0.0001;
    for (const p of this.p) { p.mode = 1; const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.2) * 1.4; p.vel = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.4, Math.sin(a) * Math.cos(e)).multiplyScalar(2.5 + Math.random() * 3.5); p.pos = new THREE.Vector3(Math.cos(a) * 0.2, 0.6 + Math.random() * 1.2, Math.sin(a) * 0.2); p.rot = Math.random() * 6; }
  }
  update(dt) {
    const d = this.dummy;
    if (this.charging > 0) {
      this.charging += dt; const k = Math.min(1, this.charging / this.chargeDur);
      this.p.forEach((p, i) => { p.a += dt * (1.5 + p.s * 2) * (0.5 + k); p.y += dt * p.v * (0.4 + k); if (p.y > 2.3) p.y = 0; const r = p.r * (1 - 0.6 * k);
        d.position.set(this.center.x + Math.cos(p.a) * r, this.center.y + p.y, this.center.z + Math.sin(p.a) * r); d.rotation.set(p.a, p.a * 2, 0); d.scale.setScalar(0.5 + k); d.updateMatrix(); this.shards.setMatrixAt(i, d.matrix); });
      this.shards.instanceMatrix.needsUpdate = true; this.mat.opacity = 0.4 + 0.6 * k;
      this.ring.position.set(this.center.x, 0.01, this.center.z); this.ring.scale.setScalar(1.6 - 0.9 * k); this.ringMat.opacity = k;
      this.light.position.set(this.center.x, 1.2, this.center.z + 0.4); this.light.intensity = 6 * k;
    } else if (this.boom > 0) {
      this.boom += dt; const k = this.boom;
      this.p.forEach((p, i) => { p.vel.y -= 6 * dt; p.vel.multiplyScalar(1 - 1.5 * dt); p.pos.addScaledVector(p.vel, dt); p.rot += dt * 8;
        d.position.copy(this.center).add(p.pos); d.rotation.set(p.rot, p.rot * 1.3, 0); d.scale.setScalar(Math.max(0, 1.6 - k)); d.updateMatrix(); this.shards.setMatrixAt(i, d.matrix); });
      this.shards.instanceMatrix.needsUpdate = true; this.mat.opacity = Math.max(0, 1 - k / 1.4);
      this.ring.scale.setScalar(1 + k * 5); this.ringMat.opacity = Math.max(0, 1 - k * 1.2);
      this.light.intensity = Math.max(0, 30 * (1 - k * 1.6));
      if (k > 1.5) { this.boom = 0; this.shards.visible = false; this.ring.visible = false; this.light.intensity = 0; }
    }
  }
}
