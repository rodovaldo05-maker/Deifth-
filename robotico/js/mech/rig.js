// Rig mecânico modular: esqueleto (root -> pelve -> coluna segmentada -> tórax -> pescoço -> cabeça;
// clavículas -> ombros -> braços -> cotovelos -> antebraços -> punhos -> dedos; quadris -> coxas ->
// joelhos -> canelas -> tornozelos -> pés segmentados) com peças rígidas independentes por osso.
// Geometria construída a partir das referências aprovadas (ver AssetRegistry). Peças estáticas de
// um mesmo osso/material são mescladas (menos draw calls); mecanismos ficam separados.
import * as THREE from 'three';
import * as G from '../render/geo.js';
import { mechMaterials, glowMaterial } from '../render/materials.js';
import { Piston, MidPlate, DrivenPlate, GearPair, Fan, Louvers, Thruster, SpringLink, Cable } from './mechanisms.js';
import { buildCoreEmitter } from './cores3d.js';
import { V3 } from '../core/math.js';
import { buildVanguard } from './models/vanguard.js';
import { buildRazor } from './models/razor.js';
import { buildBastion } from './models/bastion.js';

const DEDICATED = { vanguard: buildVanguard, razor: buildRazor, bastion: buildBastion };
// grupo de condição (dano por parte) a partir do nome do osso
export function partGroup(bone) {
  const S = /_R\b|_R_/.test(bone) ? 'R' : 'L';
  if (/^(pelvis|spine|chest)/.test(bone)) return 'torso';
  if (/^(neck|head)/.test(bone)) return 'cabeca';
  if (/^(clavicle|upperArm|foreArm|hand|grip|f_|t_)/.test(bone)) return 'braco_' + S;
  if (/^(thigh|shin|foot|toe)/.test(bone)) return 'perna_' + S;
  return 'torso';
}

// segmento do membro (unidade que pode ser danificada, arrancada ou trocada)
export function segOfBone(bone) {
  if (!bone) return null;
  if (/^pelvis/.test(bone)) return 'pelve';
  if (/^spine/.test(bone)) return 'abdomen';
  if (/^chest/.test(bone)) return 'torax';
  if (/^(neck|head)/.test(bone)) return 'cabeca';
  if (/^clavicle/.test(bone)) return 'ombro';
  if (/^upperArm/.test(bone)) return 'braco';
  if (/^foreArm/.test(bone)) return 'antebraco';
  if (/^(hand|grip|f_|t_)/.test(bone)) return 'mao';
  if (/^thigh/.test(bone)) return 'coxa';
  if (/^shin/.test(bone)) return 'canela';
  if (/^(foot|toe)/.test(bone)) return 'pe';
  return 'torax';
}
// cadeias de segmentos por membro (da raiz para a ponta): arrancar um segmento leva os seguintes
export const LIMB_CHAINS = {
  cabeca: ['cabeca'],
  braco_L: ['ombro', 'braco', 'antebraco', 'mao'], braco_R: ['ombro', 'braco', 'antebraco', 'mao'],
  perna_L: ['coxa', 'canela', 'pe'], perna_R: ['coxa', 'canela', 'pe'],
  torso: ['pelve', 'abdomen', 'torax'],
};

const PI = Math.PI;
export const FINGERS = 4;

export function computeDims(ch) {
  const d = { ...ch.dims };
  if (!ch.model) { d.chestH = ch.dims.chestH * 1.25; d.spine = ch.dims.spine.map((v) => v * 0.8); }
  d.shin = d.hip - d.thigh - d.ankle;
  d.pelvisUp = 0.06;
  d.pelvisY = d.hip + d.pelvisUp;
  d.chestY = d.pelvisY + d.spine[0] + d.spine[1] + d.spine[2];
  d.neckY = d.chestY + d.chestH;
  d.headY = d.neckY + d.neck;
  d.shY = d.chestY + d.chestH * 0.78;
  d.legLen = d.thigh + d.shin;
  d.armLen = d.upperArm + d.foreArm;
  return d;
}

function mirrorGeo(g) {
  const o = g.clone();
  const p = o.attributes.position, n = o.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  const pa = p.array, na = n.array, ua = o.attributes.uv.array;
  for (let i = 0; i < p.count; i += 3) {
    for (let j = 0; j < 3; j++) { let t = pa[(i + 1) * 3 + j]; pa[(i + 1) * 3 + j] = pa[(i + 2) * 3 + j]; pa[(i + 2) * 3 + j] = t; t = na[(i + 1) * 3 + j]; na[(i + 1) * 3 + j] = na[(i + 2) * 3 + j]; na[(i + 2) * 3 + j] = t; }
    for (let j = 0; j < 2; j++) { const t = ua[(i + 1) * 2 + j]; ua[(i + 1) * 2 + j] = ua[(i + 2) * 2 + j]; ua[(i + 2) * 2 + j] = t; }
  }
  return o;
}
const flipSide = (name) => name.replace(/_L(\b|_)/, '_R$1');
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

export class MechRig {
  constructor(ch, core, opts = {}) {
    this.ch = ch; this.core = core;
    this.dims = computeDims(ch);
    this.scale = ch.dims.height / 2.55;
    this.root = new THREE.Group(); this.root.name = 'mech_' + ch.id;
    this.bones = {}; this.rest = {};
    this.mats = mechMaterials(ch.colors, core.color, { hero: !!ch.model });
    this.parts = []; this._mirrors = {};
    this.mechs = []; this.pistons = []; this.fans = []; this.louvers = []; this.thrusters = []; this.aero = []; this.anchors = [];
    this.sockets = {};
    this._geo = new Map();
    this.restPelvisY = this.dims.pelvisY;
    this.lowDetail = !!opts.lowDetail;
    this._skeleton();
    const dedicated = ch.model && DEDICATED[ch.model];
    if (dedicated) { this.model = dedicated(this) || {}; }
    else { this._kit(); this._finalize(); }
    const coreScale = this.model?.coreScale ?? (ch.bulk.torso > 1.3 ? 1.45 : 1.15) * (ch.extras.includes('chestCore') ? 1 : 0.9);
    this.coreEmitter = buildCoreEmitter(core, coreScale, this.mats);
    const cs = this.sockets.core; cs.add(this.coreEmitter.group);
    if (this.sockets.backCore) { this.backEmitter = buildCoreEmitter(core, this.model?.backCoreScale ?? 1.9, this.mats); this.sockets.backCore.add(this.backEmitter.group); }
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  }
  // ---------- esqueleto ----------
  _bone(name, parent, pos) {
    const b = new THREE.Object3D(); b.name = name;
    const pr = parent ? this.rest[parent] : new V3();
    b.position.set(pos.x - pr.x, pos.y - pr.y, pos.z - pr.z);
    (parent ? this.bones[parent] : this.root).add(b);
    this.bones[name] = b; this.rest[name] = pos.clone();
    return b;
  }
  restWorld(bone, off) { return this.rest[bone].clone().add(off); }
  _skeleton() {
    const d = this.dims, v = (x, y, z) => new V3(x, y, z);
    this._bone('pelvis', null, v(0, d.pelvisY, 0));
    this._bone('spine1', 'pelvis', v(0, d.pelvisY + d.spine[0], -0.01));
    this._bone('spine2', 'spine1', v(0, d.pelvisY + d.spine[0] + d.spine[1], -0.015));
    this._bone('chest', 'spine2', v(0, d.chestY, -0.01));
    this._bone('neck', 'chest', v(0, d.neckY, -0.02));
    this._bone('head', 'neck', v(0, d.headY, 0.0));
    for (const s of [1, -1]) {
      const S = s > 0 ? 'L' : 'R';
      this._bone('clavicle_' + S, 'chest', v(0.07 * s, d.shY, -0.01));
      this._bone('upperArm_' + S, 'clavicle_' + S, v(d.shoulderW * s, d.shY, -0.01));
      this._bone('foreArm_' + S, 'upperArm_' + S, v(d.shoulderW * s, d.shY - d.upperArm, -0.01));
      const wy = d.shY - d.armLen;
      this._bone('hand_' + S, 'foreArm_' + S, v(d.shoulderW * s, wy, -0.01));
      const h = d.hand, palm = h * 0.5;
      for (let i = 0; i < FINGERS; i++) {
        const z = (0.032 - i * 0.021) * (h / 0.17);
        this._bone(`f_${S}_${i}_0`, 'hand_' + S, v(d.shoulderW * s + 0.004 * s, wy - palm, z - 0.01));
        this._bone(`f_${S}_${i}_1`, `f_${S}_${i}_0`, v(d.shoulderW * s + 0.004 * s, wy - palm - h * 0.26, z - 0.01));
      }
      this._bone(`t_${S}_0`, 'hand_' + S, v(d.shoulderW * s - 0.03 * s, wy - palm * 0.35, 0.045 * (h / 0.17) - 0.01));
      this._bone(`t_${S}_1`, `t_${S}_0`, v(d.shoulderW * s - 0.04 * s, wy - palm * 0.35 - h * 0.22, 0.06 * (h / 0.17) - 0.01));
      this._bone('grip_' + S, 'hand_' + S, v(d.shoulderW * s - 0.01 * s, wy - palm * 0.75, -0.01));
      this._bone('thigh_' + S, 'pelvis', v(d.hipW * s, d.hip, 0));
      this._bone('shin_' + S, 'thigh_' + S, v(d.hipW * s, d.hip - d.thigh, 0));
      this._bone('foot_' + S, 'shin_' + S, v(d.hipW * s, d.ankle, 0));
      this._bone('toe_' + S, 'foot_' + S, v(d.hipW * s, d.ankle * 0.4, d.foot * 0.55));
    }
    this.fingerBones = { L: [], R: [] };
    for (const S of ['L', 'R']) { for (let i = 0; i < FINGERS; i++) this.fingerBones[S].push([this.bones[`f_${S}_${i}_0`], this.bones[`f_${S}_${i}_1`]]); this.fingerBones[S].push([this.bones[`t_${S}_0`], this.bones[`t_${S}_1`]]); }
    // soquetes
    const sock = (name, bone, pos, rot) => { const o = new THREE.Object3D(); o.name = name; o.position.copy(pos).sub(this.rest[bone]); if (rot) o.rotation.set(...rot); this.bones[bone].add(o); this.sockets[name] = o; return o; };
    const CD = this.ch.bulk.chestD * 1.15;
    sock('core', 'chest', v(0, d.chestY + d.chestH * 0.46, 0.155 * CD + 0.022));
    // soquetes sem rotação: a orientação da arma guardada vem de STOW (direção/dorso no espaço do soquete)
    sock('stowBack', 'chest', v(-0.1, d.chestY + d.chestH * 0.55, -0.3 * CD));
    sock('stowBack2', 'chest', v(0.12, d.chestY + d.chestH * 0.37, -0.44 * CD));
    sock('stowHip', 'pelvis', v(-(d.hipW + 0.25 * this.ch.bulk.thigh), d.pelvisY - 0.02, -0.05));
    sock('eye', 'head', v(0, d.headY + d.head * 0.42, d.head * 0.45));
    if (this.ch.extras.includes('backCore')) sock('backCore', 'chest', v(0, d.chestY + d.chestH * 0.5, -0.155 * CD - 0.03), [0, PI, 0]);
  }
  // ---------- montagem de peças ----------
  add(bone, mat, geo, mirror = false) {
    if (!geo) return;
    const r = this.rest[bone];
    const g = geo.clone ? geo : geo;
    g.translate(-r.x, -r.y, -r.z);
    const key = bone + '|' + mat;
    if (!this._geo.has(key)) this._geo.set(key, []);
    this._geo.get(key).push(g);
    if (mirror) {
      const m = mirrorGeo(g.clone().translate(r.x, r.y, r.z));
      this.add(flipSide(bone), mat, m, false);
    }
  }
  addLR(bone, mat, geo) { this.add(bone, mat, geo, true); }
  _finalize() {
    for (const [key, list] of this._geo) {
      const [bone, mat] = key.split('|');
      const g = G.merge(list);
      if (!g) continue;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.mats[mat]);
      mesh.name = key;
      this.bones[bone].add(mesh);
    }
    this._geo.clear();
  }
  // ---------- peças individuais (modelos dedicados) ----------
  // Cada peça é uma malha própria com pivô no próprio centro, registrada em this.parts com o grupo
  // de condição. Peças do lado direito usam um nó espelhado (escala X = -1) sob o osso _R, que
  // compartilha a geometria autorada para o lado esquerdo.
  mirrorNode(bone) {
    const rb = flipSide(bone);
    if (!this._mirrors[rb]) { const n = new THREE.Object3D(); n.name = 'mirror_' + rb; n.scale.x = -1; this.bones[rb].add(n); this._mirrors[rb] = n; }
    return this._mirrors[rb];
  }
  // geo: centrada (pos = centro em coordenadas de repouso do modelo) ou, com pos nulo, em coordenadas
  // do modelo (é recentralizada). o: { sym, parent, order, q, group, shadow }
  part(name, bone, mat, geo, pos = null, rot = null, o = {}) {
    if (!geo) return null;
    let p = pos ? new V3(...pos) : null;
    if (!p && !o.parent) { geo.computeBoundingBox(); p = geo.boundingBox.getCenter(new V3()); geo.translate(-p.x, -p.y, -p.z); }
    if (!p) p = new V3();
    const material = typeof mat === 'string' ? this.mats[mat] : mat;
    const group = o.group || partGroup(bone);
    const make = (parent, nm, grp) => {
      const m = new THREE.Mesh(geo, material); m.name = nm;
      if (o.parent) m.position.copy(p); else m.position.copy(p).sub(this.rest[bone]);
      if (o.q) m.quaternion.copy(o.q); else if (rot) { m.rotation.order = o.order || 'YXZ'; m.rotation.set(rot[0], rot[1], rot[2]); }
      m.castShadow = o.shadow !== false; m.receiveShadow = true;
      parent.add(m);
      const pb = parent === this.bones[bone] || o.parent ? bone : flipSide(bone);
      this.parts.push({ name: nm, bone: pb, group: grp, seg: segOfBone(pb), mesh: m, mat: typeof mat === 'string' ? mat : 'custom' });
      return m;
    };
    if (o.parent) {
      const m = make(o.parent, name, group);
      return m;
    }
    const L = make(this.bones[bone], name, group);
    if (o.sym) { const R = make(this.mirrorNode(bone), flipSide(name), group.replace(/_L$/, '_R')); L.userData.twin = R; R.userData.twin = L; }
    return L;
  }
  // filho de outra peça (coordenadas locais da peça-mãe); com sym, replica no gêmeo espelhado
  child(parentPart, name, mat, geo, pos = [0, 0, 0], rot = null, o = {}) {
    const m = this.part(name, null, mat, geo, pos, rot, { ...o, parent: parentPart, group: o.group || this._groupOf(parentPart) });
    this._inherit(m, parentPart);
    if (parentPart.userData.twin) { const t = this.part(flipSide(name), null, mat, geo, pos, rot, { ...o, parent: parentPart.userData.twin, group: this._groupOf(parentPart.userData.twin) }); this._inherit(t, parentPart.userData.twin); m.userData.twin = t; t.userData.twin = m; }
    return m;
  }
  // Repintura por regras de nome (esquema de cores por chassis/versão sem tocar nos módulos de membro):
  // rules = [[RegExp, de|null, para], ...]; a primeira regra que casar decide. Retorna nº de peças alteradas.
  repaint(rules) {
    let n = 0;
    for (const p of this.parts) {
      for (const [re, from, to] of rules) {
        if (!re.test(p.name) || (from && p.mat !== from)) continue;
        if (this.mats[to] && p.mat !== to) { p.mesh.material = this.mats[to]; p.mat = to; n++; }
        break;
      }
    }
    return n;
  }
  // Volume extra num segmento (coxa mais robusta etc.): escala X/Z das peças presas direto ao osso do segmento
  bulk(seg, kx, kz = kx) {
    for (const p of this.parts) {
      if (p.seg !== seg || p.parentPart) continue;
      if (/pistao|cabo/.test(p.name)) continue; // mecanismos se reposicionam sozinhos
      const par = p.mesh.parent; if (par !== this.bones[p.bone] && par !== this._mirrors[p.bone]) continue;
      p.mesh.position.x *= kx; p.mesh.position.z *= kz; p.mesh.scale.x *= kx; p.mesh.scale.z *= kz;
    }
  }
  _entry(mesh) { return this._entryMap?.get(mesh) || this.parts.find((p) => p.mesh === mesh); }
  _groupOf(mesh) { const e = this._entry(mesh); return e ? e.group : 'torso'; }
  _inherit(mesh, parentMesh) { const e = this._entry(mesh), pe = this._entry(parentMesh); if (e && pe) { e.bone = pe.bone; e.seg = pe.seg; e.parentPart = parentMesh; } }
  groupOfBone(bone) { return partGroup(bone); }
  segOf(bone) { return segOfBone(bone); }

  // ================= membros: dano, arrancar e restaurar =================
  // peças de um grupo (cabeca, braco_L, perna_R, torso), opcionalmente a partir de um segmento da cadeia
  partsOf(group, fromSeg = null) {
    const chain = LIMB_CHAINS[group] || [];
    const i0 = fromSeg ? Math.max(0, chain.indexOf(fromSeg)) : 0, segs = new Set(chain.slice(i0));
    return this.parts.filter((p) => p.group === group && (!fromSeg || segs.has(p.seg)));
  }
  // Arranca o membro a partir de um segmento: as peças originais somem do robô e cópias (mesma
  // geometria/material) são devolvidas em coordenadas de mundo, agrupadas por segmento, para virar
  // destroços físicos. this.missing guarda o que foi arrancado (para restaurar na manutenção).
  detachSegment(group, fromSeg = null) {
    this.root.updateMatrixWorld(true);
    const list = this.partsOf(group, fromSeg).filter((p) => p.mesh.visible && !p.mesh.userData.detached);
    const bySeg = {};
    for (const p of list) {
      const m = p.mesh, c = new THREE.Mesh(m.geometry, m.material);
      m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.castShadow = true; c.name = p.name;
      (bySeg[p.seg] ||= []).push(c);
      m.visible = false; m.userData.detached = true;
    }
    (this.missing ||= new Set()).add(group + ':' + (fromSeg || '*'));
    return bySeg;
  }
  // Dano visual por grupo (0 intacto … 1 destruído): placas chamuscadas, placas tortas e, no fim,
  // placas de blindagem soltas (devolvidas como cópias para virar destroços). Determinístico por nome.
  setDamage(group, level) {
    const key = Math.round(Math.min(1, Math.max(0, level)) * 4);
    this._dmg ||= {};
    if (this._dmg[group] === key) return [];
    this._dmg[group] = key;
    const loose = [];
    this.root.updateMatrixWorld(true);
    for (const p of this.parts) {
      if (p.group !== group || p.mesh.userData.detached) continue;
      const m = p.mesh, armor = p.mat === 'main' || p.mat === 'sec' || p.mat === 'gray';
      if (!armor) continue;
      const h = hash(p.name);
      if (!m.userData.dmg0) m.userData.dmg0 = { mat: m.material, q: m.quaternion.clone(), p: m.position.clone() };
      const o = m.userData.dmg0;
      m.material = key >= 2 && h < 0.45 ? this._burnt(p.mat) : o.mat;
      m.quaternion.copy(o.q); m.position.copy(o.p);
      if (key >= 3 && h > 0.7) { m.rotateX((h - 0.85) * 0.5); m.rotateZ((h - 0.8) * 0.4); }
      const shed = key >= 4 && h > 0.78 && !p.parentPart && p.mat !== 'gray';
      if (shed && m.visible) { const c = new THREE.Mesh(m.geometry, m.material); m.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.castShadow = true; loose.push(c); m.visible = false; m.userData.shed = true; }
      else if (!shed && m.userData.shed) { m.visible = true; m.userData.shed = false; }
    }
    return loose;
  }
  _burnt(mat) {
    this._burntMats ||= {};
    if (!this._burntMats[mat]) {
      const src = this.mats[mat], b = src.clone();
      b.onBeforeCompile = src.onBeforeCompile; b.customProgramCacheKey = src.customProgramCacheKey;
      b.color = src.color.clone().multiplyScalar(0.32).lerp(new THREE.Color(0x241a14), 0.35);
      b.roughness = Math.min(1, (src.roughness ?? 0.5) + 0.35); b.metalness = (src.metalness ?? 0.3) * 0.6;
      this._burntMats[mat] = b;
    }
    return this._burntMats[mat];
  }
  // restaura tudo (manutenção): membros arrancados voltam, dano visual zera
  restoreLimbs() {
    for (const p of this.parts) {
      const m = p.mesh, o = m.userData.dmg0;
      if (o) { m.material = o.mat; m.quaternion.copy(o.q); m.position.copy(o.p); }
      if (m.userData.detached || m.userData.shed) { m.visible = true; m.userData.detached = false; m.userData.shed = false; }
    }
    this._dmg = {}; this.missing = new Set();
  }
  isMissing(group, seg) { if (!this.missing) return false; const chain = LIMB_CHAINS[group] || []; for (const k of this.missing) { const [g, s] = k.split(':'); if (g !== group) continue; if (s === '*' || chain.indexOf(seg) >= chain.indexOf(s)) return true; } return false; }
  // nó de articulação para placas intermediárias (MidPlate) / pivôs: origem em coordenadas do modelo
  jointGroup(name, side = 1) { const g = new THREE.Group(); g.name = name; if (side < 0) g.scale.x = -1; return g; }

  // mesh avulsa ligada a um osso (para mecanismos) a partir de coordenadas de repouso
  attachMesh(bone, mesh, posM) { mesh.position.copy(posM).sub(this.rest[bone]); this.bones[bone].add(mesh); return mesh; }
  pivotAt(bone, posM) { const o = new THREE.Object3D(); o.position.copy(posM).sub(this.rest[bone]); this.bones[bone].add(o); return o; }

  // ---------- kit visual ----------
  _kit() {
    const ch = this.ch, d = this.dims, B = ch.bulk, X = ch.extras;
    const tw = B.torso * 1.3, cd = B.chestD * 1.15, sides = B.sides;
    const M = 'main', S = 'sec', T = 'struct', JT = 'joint', DK = 'dark', E = 'emis', CR = 'chrome', EX = 'extra', RB = 'rubber';
    const P = (g, pos, rot, scl) => G.place(g, pos, rot, scl);
    const angular = ['vanguard', 'razor', 'aerion', 'specter'].includes(ch.id);
    const heavy = ['bastion', 'ravager'].includes(ch.id);
    const bev = heavy ? 0.025 : 0.012;

    // ===== PELVE =====
    const py = d.pelvisY;
    this.add('pelvis', T, P(G.bevelBox(0.3 * tw, 0.17, 0.22 * cd, 0.02), [0, py - 0.01, -0.01]));
    this.add('pelvis', JT, P(G.cyl(0.07 * B.thigh, 0.07 * B.thigh, d.hipW * 2 + 0.06, 12), [0, d.hip, 0], [0, 0, PI / 2]));
    // cinturão e placa frontal
    this.add('pelvis', T, P(G.bevelBox(0.34 * tw, 0.06, 0.25 * cd, 0.015), [0, py + 0.07, -0.01]));
    this.add('pelvis', S, P(G.plate(G.chamferRect(0.15 * tw, 0.17, [0.01, 0.01, 0.06, 0.06]), 0.04, { taper: 1.25 }), [0, py - 0.08, 0.12 * cd], [-0.12, 0, 0]));
    this.add('pelvis', M, P(G.plate(G.chamferRect(0.26 * tw, 0.07, [0, 0, 0.02, 0.02]), 0.03), [0, py + 0.05, 0.125 * cd], [-0.05, 0, 0]));
    this.add('pelvis', M, P(G.plate(G.chamferRect(0.24 * tw, 0.12, 0.02), 0.03), [0, py, -0.125 * cd], [0.1, 0, 0]));
    this.add('pelvis', E, P(G.bevelBox(0.05 * tw, 0.012, 0.01, 0.003), [0, py + 0.05, 0.142 * cd]));
    // saias laterais acionadas pela coxa (placas deslizam para liberar a articulação)
    if (X.includes('hipSkirt') || heavy || ch.id === 'specter') {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const piv = this.pivotAt('pelvis', new V3((d.hipW + 0.08 * B.thigh) * s, py + 0.06, 0.0));
        const g = G.plate(G.chamferRect(0.2 * B.thigh, 0.22, [0.02, 0.02, 0.07, 0.03]), 0.03, { curve: 0.02 });
        G.place(g, [0, -0.1, 0.02], [0, PI / 2 * s, 0]);
        const mesh = new THREE.Mesh(s > 0 ? g : mirrorGeo(G.place(g.clone(), [0, 0, 0], [0, 0, 0])), this.mats[M]);
        if (s < 0) { mesh.geometry = G.place(G.plate(G.chamferRect(0.2 * B.thigh, 0.22, [0.02, 0.02, 0.03, 0.07]), 0.03, { curve: 0.02 }), [0, -0.1, 0.02], [0, -PI / 2, 0]); }
        piv.add(mesh);
        const trim = new THREE.Mesh(G.place(G.bevelBox(0.012, 0.16, 0.05, 0.004), [0.018 * s, -0.1, 0.07]), this.mats[S]); piv.add(trim);
        // gira para fora conforme a coxa abre/avança
        this.mechs.push(new DrivenPlate(piv, this.bones['thigh_' + side], new V3(1, 0, 0), new V3(1, 0, 0), -0.55, -0.9, 0.25));
        const piv2 = this.pivotAt('pelvis', new V3(d.hipW * s * 0.6, py - 0.02, 0.12 * cd));
        const fg = G.place(G.plate(G.chamferRect(0.1 * tw, 0.16, [0.01, 0.01, 0.04, 0.03]), 0.025, { taper: 0.8 }), [0, -0.08, 0.015], [-0.1, 0, 0]);
        piv2.add(new THREE.Mesh(fg, this.mats[angular ? M : S]));
        this.mechs.push(new DrivenPlate(piv2, this.bones['thigh_' + side], new V3(1, 0, 0), new V3(1, 0, 0), -0.7, -1.2, 0.2));
      }
    }
    // ===== COLUNA / ABDÔMEN (segmentos escalonados) =====
    const s1y = this.rest.spine1.y, s2y = this.rest.spine2.y, cy = d.chestY;
    this.add('spine1', T, P(G.bevelBox(0.22 * tw, d.spine[0] * 0.8, 0.16 * cd, 0.02), [0, s1y - d.spine[0] * 0.15, -0.02]));
    this.add('spine1', DK, P(G.cyl(0.05, 0.05, d.spine[0] * 1.2, 10), [0, s1y - d.spine[0] * 0.3, -0.07 * cd]));
    this.add('spine2', T, P(G.bevelBox(0.25 * tw, d.spine[1] * 0.85, 0.18 * cd, 0.02), [0, s2y - d.spine[1] * 0.2, -0.02]));
    for (let i = 0; i < 3; i++) {
      const y = s1y - d.spine[0] * 0.5 + i * (d.spine[0] + d.spine[1]) / 3.2;
      const bone = i < 2 ? 'spine1' : 'spine2';
      this.add(bone, angular ? T : M, P(G.plate(G.chamferRect(0.13 * tw - i * 0.005, 0.045, [0.012, 0.012, 0.012, 0.012]), 0.03), [0, y, 0.085 * cd + i * 0.004], [-0.08, 0, 0]));
    }
    // tiras emissivas laterais do abdômen
    this.addLR('spine2', E, P(G.bevelBox(0.012, d.spine[1] * 0.9, 0.03, 0.004), [0.13 * tw, s2y - d.spine[1] * 0.3, 0.02]));
    this.addLR('spine1', T, P(G.bevelBox(0.05, d.spine[0] * 0.9, 0.12 * cd, 0.01), [0.12 * tw, s1y - d.spine[0] * 0.2, -0.01]));
    // pistões abdominais pelve -> tórax (comprimem ao inclinar)
    for (const s of [1, -1]) this.pistons.push(new Piston(this, 'pelvis', new V3(0.09 * tw * s, 0.07, 0.07 * cd), 'chest', new V3(0.1 * tw * s, 0.04, 0.08 * cd), 0.016 * Math.sqrt(tw), this.mats));
    this.pistons.push(new Piston(this, 'pelvis', new V3(0, 0.08, -0.1 * cd), 'chest', new V3(0, 0.03, -0.11 * cd), 0.02 * Math.sqrt(tw), this.mats));

    // ===== TÓRAX =====
    const ch_h = d.chestH, cym = cy + ch_h * 0.5;
    this.add('chest', T, P(G.bevelBox(0.36 * tw, ch_h * 0.92, 0.25 * cd, 0.03), [0, cym, -0.01]));
    this.add('chest', M, P(G.plate(G.poly([[-1, 1], [1, 1], [0.8, -0.2], [0.35, -1], [-0.35, -1], [-0.8, -0.2]], 0.3 * tw, ch_h * 0.45), 0.03), [0, cy + ch_h * 0.27, 0.13 * cd], [0.12, 0, 0]));
    this.add('chest', T, P(G.plate(G.chamferRect(0.05 * tw, ch_h * 0.3, 0.01), 0.02), [0, cy + ch_h * 0.2, 0.145 * cd + 0.01], [0.12, 0, 0]));
    // peitorais (escudos angulares) e placas superiores
    for (const s of [1, -1]) {
      const shield = angular ? [[-1, 0.7], [-0.6, 1], [1, 1], [1, -0.2], [0.3, -1], [-1, -0.6]] : [[-1, 0.9], [-0.8, 1], [1, 1], [1, -0.4], [0.5, -1], [-1, -0.8]];
      const pts = G.poly(shield.map(([x, y]) => [x * s, y]), 0.19 * tw, ch_h * 0.62);
      const g = G.plate(s > 0 ? pts : pts.slice().reverse(), 0.045 * (heavy ? 1.4 : 1), { curve: 0.015 });
      this.add('chest', M, P(g, [0.105 * tw * s, cy + ch_h * 0.6, 0.135 * cd + 0.012], [-0.12, 0.18 * s, 0]));
      this.add('chest', T, P(G.plate(G.chamferRect(0.17 * tw, ch_h * 0.3, [0.0, 0.0, 0.04, 0.0]), 0.03), [0.09 * tw * s, cy + ch_h * 0.2, 0.13 * cd], [0.15, 0.1 * s, 0]));
      const up = G.plate(G.chamferRect(0.13 * tw, 0.05, [0.0, 0.03, 0.0, 0.0]), 0.03);
      this.add('chest', ch.id === 'vanguard' || ch.id === 'aerion' || ch.id === 'specter' ? S : M, P(up, [0.11 * tw * s, cy + ch_h * 0.93, 0.08 * cd], [-0.5, 0.1 * s, 0]));
      // costelas laterais com tira emissiva
      this.add('chest', M, P(G.plate(G.chamferRect(0.16 * cd, ch_h * 0.55, [0.02, 0.0, 0.03, 0.0]), 0.03), [0.18 * tw * s, cy + ch_h * 0.42, 0.0], [0, PI / 2 * s, 0]));
      this.add('chest', E, P(G.bevelBox(0.01, ch_h * 0.32, 0.018, 0.003), [0.196 * tw * s, cy + ch_h * 0.4, 0.045 * cd]));
      // placas dorsais
      this.add('chest', M, P(G.plate(G.chamferRect(0.16 * tw, ch_h * 0.7, [0.04, 0.0, 0.0, 0.03]), 0.035), [0.09 * tw * s, cy + ch_h * 0.55, -0.135 * cd], [0.08, -0.15 * s, 0]));
    }
    // carcaça do núcleo
    this.add('chest', DK, P(G.cyl(0.1 * (heavy ? 1.3 : 1), 0.1 * (heavy ? 1.3 : 1), 0.06, 8), [0, cy + ch_h * 0.46, 0.13 * cd], [PI / 2, 0, PI / 8]));
    this.add('chest', ch.id === 'vanguard' ? S : EX === 'extra' && heavy ? S : M, P(G.ringDisc(0.125 * (heavy ? 1.3 : 1), 0.1 * (heavy ? 1.3 : 1), 0.035), [0, cy + ch_h * 0.46, 0.155 * cd]));
    // gola
    this.add('chest', T, P(G.torus(0.09, 0.025, 14, 6), [0, cy + ch_h * 0.98, -0.02], [PI / 2, 0, 0]));
    this.add('chest', E, P(G.bevelBox(0.07 * tw, 0.01, 0.012, 0.003), [0, cy + ch_h * 0.2, 0.15 * cd]));
    // dutos de ventilação nas costas (aletas animadas pelo calor)
    if (X.includes('backVents') || X.includes('shoulderVents') || ch.id === 'vanguard' || ch.id === 'ravager') {
      const fins = [];
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
        const piv = this.pivotAt('chest', new V3(0.07 * tw * s, cy + ch_h * (0.25 + i * 0.09), -0.155 * cd));
        const f = new THREE.Mesh(G.place(G.bevelBox(0.09 * tw, 0.018, 0.012, 0.003), [0, -0.009, 0]), this.mats[T]);
        piv.add(f); f.userData.dir = 1; fins.push(piv);
      }
      this.louvers.push(new Louvers(fins, 'x', -0.9));
    }

    // ===== PESCOÇO =====
    for (let i = 0; i < 3; i++) this.add('neck', T, P(G.cyl(0.045 - i * 0.004, 0.05 - i * 0.004, d.neck * 0.32, 8), [0, d.neckY + d.neck * (0.15 + i * 0.32), 0]));
    this.add('neck', DK, P(G.cyl(0.03, 0.03, d.neck * 1.1, 8), [0, d.neckY + d.neck * 0.5, -0.03]));
    for (const s of [1, -1]) this.pistons.push(new Piston(this, 'chest', new V3(0.045 * s, ch_h * 0.95, 0.02), 'head', new V3(0.04 * s, 0.03, -0.02), 0.008, this.mats));

    // ===== CABEÇA =====
    this._head(ch.head);

    // ===== BRAÇOS =====
    this._arms();
    // ===== PERNAS =====
    this._legs();
    // ===== EXTRAS POR CHASSIS =====
    this._extras();
  }

  _head(type) {
    const d = this.dims, hy = d.headY, H = d.head;
    const M = 'main', S = 'sec', T = 'struct', JT = 'joint', DK = 'dark', E = 'emis', V = 'visor', EX = 'extra';
    const P = (g, pos, rot, scl) => G.place(g, pos, rot, scl);
    const add = (mat, g) => this.add('head', mat, g);
    const cy = hy + H * 0.45;
    // crânio base (estrutura)
    add(T, P(G.bevelBox(0.17, H * 0.6, 0.2, 0.03), [0, hy + H * 0.35, -0.01]));
    if (type === 'vanguard') {
      // capacete: placas laterais, topo, crista vermelha, chifres varridos
      add(M, P(G.plate(G.poly([[-1, -0.6], [-0.2, -1], [1, -0.7], [1, 0.5], [0.4, 1], [-0.7, 0.9]], 0.24, H * 0.75), 0.03), [0.095, cy, -0.0], [0, PI / 2, 0]));
      add(M, P(G.plate(G.poly([[1, -0.6], [0.2, -1], [-1, -0.7], [-1, 0.5], [-0.4, 1], [0.7, 0.9]], 0.24, H * 0.75), 0.03), [-0.095, cy, -0.0], [0, PI / 2, 0]));
      add(M, P(G.plate(G.chamferRect(0.18, 0.24, [0.05, 0.05, 0.02, 0.02]), 0.03, { curve: 0.03 }), [0, hy + H * 0.86, -0.01], [-PI / 2 + 0.15, 0, 0]));
      add(S, P(G.plate(G.poly([[-1, -1], [1, -1], [0.6, 0.4], [0, 1], [-0.6, 0.4]], 0.06, 0.2), 0.04), [0, hy + H * 0.98, 0.04], [-0.9, 0, 0]));
      // testa e máscara escura
      add(M, P(G.plate(G.poly([[-1, -0.2], [0, -1], [1, -0.2], [0.8, 1], [-0.8, 1]], 0.17, 0.09), 0.03), [0, hy + H * 0.7, 0.1], [-0.25, 0, 0]));
      add(T, P(G.plate(G.poly([[-1, 1], [1, 1], [0.7, -0.4], [0, -1], [-0.7, -0.4]], 0.13, 0.1), 0.03), [0, hy + H * 0.38, 0.1], [0.1, 0, 0]));
      // visor em V
      for (const s of [1, -1]) add(V, P(G.plate(G.poly([[-1, 0.0], [-0.2, 0.6], [1, 1], [0.9, 0.0], [-0.4, -1]].map(([x, y]) => [x * s, y]), 0.075, 0.04), 0.014), [0.04 * s, hy + H * 0.54, 0.118], [-0.1, 0.3 * s, 0]));
      add(DK, P(G.bevelBox(0.15, 0.06, 0.03, 0.01), [0, hy + H * 0.54, 0.1]));
      // queixo
      add(M, P(G.plate(G.poly([[-1, 1], [1, 1], [0.4, -1], [-0.4, -1]], 0.09, 0.05), 0.03), [0, hy + H * 0.22, 0.09], [0.3, 0, 0]));
      // chifres
      for (const s of [1, -1]) {
        const horn = G.plate(G.poly([[-0.3, -1], [0.4, -1], [0.25, 0.2], [-0.05, 1], [-0.4, 0.1]], 0.07, 0.34), 0.03, { bevel: 0.006 });
        this.add('head', S, P(horn, [0.07 * s, hy + H * 1.1, -0.0], [-0.55, 0, -0.3 * s]));
        this.add('head', M, P(G.plate(G.poly([[-0.4, -1], [0.4, -1], [0.1, 1]], 0.05, 0.18), 0.025), [0.09 * s, hy + H * 0.98, -0.04], [-0.75, 0, -0.45 * s]));
      }
    } else if (type === 'razor') {
      add(M, P(G.plate(G.poly([[-1, -0.8], [1, -1], [1, 0.4], [0.2, 1], [-1, 0.7]], 0.26, H * 0.8), 0.17, { bevel: 0.015 }), [0, cy, 0.0], [0, PI / 2, 0]));
      add(S, P(G.plate(G.poly([[-1, -1], [1, -1], [0, 1]], 0.07, 0.4), 0.03), [0, hy + H * 1.05, -0.02], [-0.9, 0, 0]));
      for (const s of [1, -1]) add(S, P(G.plate(G.poly([[-0.3, -1], [0.3, -1], [0, 1]], 0.05, 0.28), 0.02), [0.08 * s, hy + H * 0.95, -0.05], [-0.8, 0, -0.5 * s]));
      add(V, P(G.plate(G.poly([[-1, 0.4], [1, 0.4], [0.7, -0.6], [-0.7, -0.6]], 0.14, 0.03), 0.012), [0, hy + H * 0.52, 0.125], [-0.15, 0, 0]));
      add(DK, P(G.plate(G.poly([[-1, 1], [1, 1], [0.2, -1], [-0.2, -1]], 0.12, 0.11), 0.03), [0, hy + H * 0.33, 0.11], [0.25, 0, 0]));
      for (const s of [1, -1]) add(JT, P(G.cyl(0.035, 0.035, 0.03, 12), [0.1 * s, hy + H * 0.5, 0], [0, 0, PI / 2]));
    } else if (type === 'bastion' || type === 'ravager') {
      const big = type === 'bastion' ? 1.08 : 1.0;
      add(M, P(G.bevelBox(0.21 * big, H * 0.62, 0.23 * big, 0.05), [0, cy + 0.01, 0]));
      add(type === 'bastion' ? S : EX === 'extra' ? S : S, P(G.plate(G.chamferRect(0.08, 0.2, [0.02, 0.02, 0.0, 0.0]), 0.05), [0, hy + H * 0.86, 0.04], [-1.2, 0, 0]));
      add(DK, P(G.plate(G.poly([[-1, 1], [1, 1], [0.8, -0.3], [0, -1], [-0.8, -0.3]], 0.17, 0.13), 0.04), [0, hy + H * 0.42, 0.115 * big], [0.05, 0, 0]));
      add(V, P(G.plate(G.poly([[-1, 0.5], [-0.3, 0.2], [0, -0.3], [0.3, 0.2], [1, 0.5], [1, -0.2], [0, -1], [-1, -0.2]], 0.15, 0.04), 0.012), [0, hy + H * 0.53, 0.135 * big], [-0.05, 0, 0]));
      add(type === 'ravager' ? S : M, P(G.plate(G.poly([[-1, 1], [1, 1], [0.5, -1], [-0.5, -1]], 0.12, 0.08), 0.04), [0, hy + H * 0.22, 0.11 * big], [0.25, 0, 0]));
      for (const s of [1, -1]) { add(JT, P(G.cyl(0.05, 0.05, 0.04, 14), [0.115 * big * s, hy + H * 0.48, -0.01], [0, 0, PI / 2])); add(T, P(G.bevelBox(0.03, 0.1, 0.1, 0.01), [0.12 * big * s, hy + H * 0.62, -0.06])); }
      add(T, P(G.bevelBox(0.05, 0.04, 0.12, 0.01), [0, hy + H * 0.97, -0.02]));
    } else if (type === 'specter') {
      add(EX === 'extra' ? S : S, P(G.plate(G.poly([[-1, -1], [1, -0.6], [1, 0.6], [-0.2, 1], [-1, 0.5]], 0.27, H * 0.7), 0.15, { bevel: 0.012 }), [0, cy, -0.01], [0, PI / 2, 0]));
      add(M, P(G.plate(G.poly([[-1, -1], [1, -1], [0, 1]], 0.06, 0.24), 0.03), [0.03, hy + H * 1.0, -0.04], [-0.9, 0, -0.2]));
      add(T, P(G.cyl(0.004, 0.004, 0.2, 5), [-0.06, hy + H * 1.1, -0.03], [-0.3, 0, 0.2]));
      add(T, P(G.cyl(0.004, 0.004, 0.16, 5), [0.07, hy + H * 1.05, -0.04], [-0.3, 0, -0.3]));
      // aglomerado de sensores ópticos
      const lenses = [[0.04, 0.55, 0.11, 0.028], [-0.04, 0.55, 0.11, 0.022], [0.075, 0.42, 0.1, 0.018], [-0.07, 0.4, 0.1, 0.016], [0.0, 0.36, 0.12, 0.014], [0.09, 0.62, 0.06, 0.026]];
      for (const [x, y, z, r] of lenses) { add(JT, P(G.cyl(r * 1.35, r * 1.35, 0.03, 12), [x, hy + H * y, z], [PI / 2, 0, 0])); add(V, P(G.cyl(r, r, 0.034, 12), [x, hy + H * y, z + 0.004], [PI / 2, 0, 0])); }
      add(DK, P(G.plate(G.poly([[-1, 1], [1, 1], [0, -1]], 0.08, 0.12), 0.03), [0, hy + H * 0.2, 0.08], [0.25, 0, 0]));
    } else if (type === 'glacier') {
      add(M, P(G.bevelBox(0.19, H * 0.6, 0.21, 0.04), [0, cy, 0]));
      add(M, P(G.plate(G.chamferRect(0.06, 0.18, [0.02, 0.02, 0, 0]), 0.04), [0, hy + H * 0.85, 0.03], [-1.1, 0, 0]));
      add(DK, P(G.plate(G.chamferRect(0.16, 0.12, [0.0, 0.0, 0.05, 0.05]), 0.03), [0, hy + H * 0.42, 0.105], [0.05, 0, 0]));
      add(V, P(G.plate(G.poly([[-1, 0.4], [1, 0.4], [0.8, -0.5], [0, -1], [-0.8, -0.5]], 0.15, 0.05), 0.012), [0, hy + H * 0.52, 0.12], [-0.05, 0, 0]));
      for (const s of [1, -1]) { add(S, P(G.plate(G.poly([[-0.4, -1], [0.4, -1], [0.1, 1]], 0.04, 0.16), 0.02), [0.1 * s, hy + H * 0.8, -0.04], [-0.5, 0, -0.2 * s])); add(JT, P(G.cyl(0.045, 0.045, 0.035, 14), [0.105 * s, hy + H * 0.48, -0.01], [0, 0, PI / 2])); }
    } else if (type === 'aerion') {
      add(M, P(G.plate(G.poly([[-1, -0.7], [0.3, -1], [1, -0.5], [1, 0.5], [0.3, 1], [-0.8, 0.8]], 0.26, H * 0.78), 0.18, { bevel: 0.016 }), [0, cy, 0], [0, PI / 2, 0]));
      add(S, P(G.plate(G.poly([[-1, -1], [1, -1], [0.7, 0.5], [0, 1], [-0.7, 0.5]], 0.12, 0.2), 0.035), [0, hy + H * 0.62, 0.105], [-0.2, 0, 0]));
      add(V, P(G.plate(G.poly([[-1, 0.4], [-0.2, 0.0], [0, -0.4], [0.2, 0.0], [1, 0.4], [0.6, -0.6], [-0.6, -0.6]], 0.13, 0.035), 0.012), [0, hy + H * 0.5, 0.128], [-0.1, 0, 0]));
      for (const s of [1, -1]) { add(M, P(G.plate(G.poly([[-0.3, -1], [0.4, -1], [0.1, 1]], 0.05, 0.24), 0.02), [0.1 * s, hy + H * 0.95, -0.03], [-0.5, 0, -0.35 * s])); add(JT, P(G.cyl(0.04, 0.04, 0.035, 14), [0.1 * s, hy + H * 0.5, -0.01], [0, 0, PI / 2])); }
      add(DK, P(G.plate(G.poly([[-1, 1], [1, 1], [0.3, -1], [-0.3, -1]], 0.1, 0.09), 0.03), [0, hy + H * 0.27, 0.1], [0.25, 0, 0]));
    } else { // atlas
      add(T, P(G.bevelBox(0.2, H * 0.55, 0.22, 0.03), [0, cy, 0]));
      add(EX === 'extra' ? S : S, P(G.plate(G.chamferRect(0.19, 0.22, [0.04, 0.04, 0.02, 0.02]), 0.03), [0, hy + H * 0.82, 0.0], [-PI / 2 + 0.2, 0, 0]));
      add(DK, P(G.plate(G.chamferRect(0.15, 0.1, [0.0, 0.0, 0.04, 0.04]), 0.03), [0, hy + H * 0.42, 0.11], [0.05, 0, 0]));
      add(V, P(G.plate(G.poly([[-1, 0.5], [1, 0.5], [0.6, -0.5], [-0.6, -0.5]], 0.12, 0.035), 0.012), [0, hy + H * 0.54, 0.123], [0, 0, 0]));
      for (const s of [1, -1]) { add(JT, P(G.cyl(0.05, 0.05, 0.035, 14), [0.11 * s, hy + H * 0.5, -0.01], [0, 0, PI / 2])); add(E, P(G.cyl(0.004, 0.004, 0.12, 5), [0.08 * s, hy + H * 0.95, -0.06], [-0.3, 0, 0])); }
    }
    // discos auriculares com anel emissivo
    if (this.ch.extras.includes('earDiscs')) for (const s of [1, -1]) { add(JT, P(G.cyl(0.04, 0.04, 0.035, 16), [0.105 * s, hy + H * 0.45, -0.01], [0, 0, PI / 2])); add(E, P(G.ringDisc(0.032, 0.022, 0.012), [0.124 * s, hy + H * 0.45, -0.01], [0, PI / 2, 0])); }
  }

  _arms() {
    const ch = this.ch, d = this.dims, B = ch.bulk, X = ch.extras;
    const M = 'main', S = 'sec', T = 'struct', JT = 'joint', DK = 'dark', E = 'emis', CR = 'chrome', EX = 'extra';
    const P = (g, pos, rot, scl) => G.place(g, pos, rot, scl);
    const sw = d.shoulderW, shy = d.shY, ua = d.upperArm, fa = d.foreArm;
    const bu = B.upperArm * 1.22, bf = B.foreArm * 1.22, bsh = B.shoulder * 1.1, sides = B.sides;
    const angular = ['vanguard', 'razor', 'aerion', 'specter'].includes(ch.id);
    const heavy = ['bastion', 'ravager'].includes(ch.id);
    // clavícula: ligação estrutural
    this.addLR('clavicle_L', T, P(G.bevelBox(sw - 0.1, 0.07, 0.09, 0.015), [0.07 + (sw - 0.1) / 2, shy, -0.01]));
    this.addLR('clavicle_L', JT, P(G.cyl(0.06 * bsh, 0.06 * bsh, 0.05, 12), [sw - 0.06, shy, -0.01], [0, 0, PI / 2]));
    // ombro (rótula) e braço
    this.addLR('upperArm_L', JT, P(G.sphere(0.075 * bu, 12, 8), [sw, shy, -0.01]));
    this.addLR('upperArm_L', T, P(G.prism(0.045 * bu, 0.05 * bu, ua * 0.85, 6), [sw, shy - ua * 0.5, -0.01]));
    this.addLR('upperArm_L', M, P(G.shell(0.07 * bu, 0.08 * bu, ua * 0.5, 2.6, 0.025, sides), [sw, shy - ua * 0.5, -0.01]));
    this.addLR('upperArm_L', angular ? M : S, P(G.shell(0.065 * bu, 0.072 * bu, ua * 0.35, 1.6, 0.02, sides, PI / 2), [sw + 0.005, shy - ua * 0.72, -0.01]));
    // cotovelo
    this.addLR('foreArm_L', JT, P(G.cyl(0.055 * bu, 0.055 * bu, 0.12 * bu, 14), [sw, shy - ua, -0.01], [0, 0, PI / 2]));
    this.addLR('foreArm_L', T, P(G.prism(0.04 * bf, 0.05 * bf, fa * 0.9, 6), [sw, shy - ua - fa * 0.5, -0.01]));
    // antebraço blindado
    const fy = shy - ua - fa * 0.52;
    this.addLR('foreArm_L', M, P(G.shell(0.075 * bf, 0.09 * bf, fa * 0.62, 3.3, 0.028, sides), [sw, fy, -0.012]));
    this.addLR('foreArm_L', ch.id === 'vanguard' || ch.id === 'ravager' ? S : M, P(G.plate(G.chamferRect(0.07 * bf, fa * 0.45, [0.02, 0.0, 0.03, 0.0]), 0.03), [sw + 0.085 * bf, fy + fa * 0.04, -0.01], [0, PI / 2, 0]));
    this.addLR('foreArm_L', E, P(G.bevelBox(0.01, fa * 0.3, 0.014, 0.003), [sw + 0.06 * bf, fy - fa * 0.05, 0.055 * bf]));
    this.addLR('foreArm_L', T, P(G.torus(0.05 * bf, 0.014, 12, 5), [sw, shy - d.armLen + 0.03, -0.01], [PI / 2, 0, 0]));
    // placa do cotovelo (intermediária)
    for (const s of [1, -1]) {
      const side = s > 0 ? 'L' : 'R';
      const g = G.plate(G.poly([[-1, 1], [1, 1], [0.8, -0.4], [0, -1], [-0.8, -0.4]], 0.09 * bu, 0.11), 0.025, { curve: 0.01 });
      const mesh = new THREE.Mesh(G.place(g, [0, 0, -0.06 * bu], [0, PI, 0]), this.mats.joint);
      this.mechs.push(new MidPlate(this, 'upperArm_' + side, 'foreArm_' + side, 0.5, mesh, 'foreArm_' + side));
      // engrenagens do cotovelo (lado externo)
      const g1 = new THREE.Mesh(G.gear(14, 0.045 * bu, 0.039 * bu, 0.012), this.mats.chrome);
      const g2 = new THREE.Mesh(G.gear(8, 0.028 * bu, 0.023 * bu, 0.012), this.mats.chrome);
      const p1 = this.pivotAt('upperArm_' + side, new V3((sw + 0.066 * bu) * s, shy - ua, -0.01)); p1.rotation.y = PI / 2; p1.add(g1);
      const p2 = this.pivotAt('upperArm_' + side, new V3((sw + 0.066 * bu) * s, shy - ua + 0.07 * bu, -0.035)); p2.rotation.y = PI / 2; p2.add(g2);
      this.mechs.push(new GearPair(g1, g2, this.bones['foreArm_' + side], new V3(1, 0, 0), 1.0, 14, 8));
      // pistão bíceps
      const pr = X.includes('armPistons') ? 0.026 : 0.014;
      this.pistons.push(new Piston(this, 'upperArm_' + side, new V3(0.0, -ua * 0.15, 0.07 * bu), 'foreArm_' + side, new V3(0.0, -fa * 0.28, 0.06 * bf), pr * Math.sqrt(bu), this.mats));
      if (X.includes('armPistons')) {
        this.pistons.push(new Piston(this, 'upperArm_' + side, new V3(0.05 * s, -ua * 0.2, -0.06), 'foreArm_' + side, new V3(0.05 * s, -fa * 0.35, -0.07), 0.022, this.mats));
        this.pistons.push(new Piston(this, 'foreArm_' + side, new V3(-0.07 * s, -fa * 0.1, 0.03), 'hand_' + side, new V3(-0.04 * s, -0.03, 0.03), 0.018, this.mats));
      }
      if (X.includes('armPistonsThin')) this.pistons.push(new Piston(this, 'upperArm_' + side, new V3(-0.04 * s, -ua * 0.1, -0.04), 'foreArm_' + side, new V3(-0.045 * s, -fa * 0.6, -0.03), 0.009, this.mats));
      // ombreira (segue parcialmente o braço)
      const pauld = new THREE.Group();
      const top = G.plate(G.chamferRect(0.2 * bsh, 0.22 * bsh, [0.05, 0.03, 0.03, 0.05]), 0.035 * (heavy ? 1.5 : 1), { curve: 0.03 });
      pauld.add(new THREE.Mesh(G.place(top, [0.02 * s * bsh, 0.085 * bsh, 0], [-PI / 2, 0, -0.25 * s]), this.mats.main));
      const outer = G.plate(G.poly(angular ? [[-1, 1], [1, 1], [1, -0.3], [0.2, -1], [-1, -0.6]] : [[-1, 1], [1, 1], [1, -0.7], [0.6, -1], [-0.6, -1], [-1, -0.7]], 0.22 * bsh, 0.2 * bsh), 0.03 * (heavy ? 1.5 : 1));
      pauld.add(new THREE.Mesh(G.place(s > 0 ? outer : mirrorGeo(outer), [0.11 * bsh * s, 0.0, 0.0], [0, PI / 2 * s, 0]), this.mats.main));
      const trim = G.plate(G.chamferRect(0.2 * bsh, 0.035, 0.008), 0.02);
      pauld.add(new THREE.Mesh(G.place(trim, [0.125 * bsh * s, -0.085 * bsh, 0], [0, PI / 2 * s, 0]), this.mats.sec));
      if (X.includes('shoulderEmblem')) {
        // emblema estilizado (asas/chama) — referência: folha do jogador
        const em = G.plate(G.poly([[0, 1], [0.35, 0.2], [1, 0.5], [0.45, -0.25], [0.6, -1], [0, -0.45], [-0.6, -1], [-0.45, -0.25], [-1, 0.5], [-0.35, 0.2]], 0.1 * bsh, 0.1 * bsh), 0.012, { bevel: 0.003 });
        pauld.add(new THREE.Mesh(G.place(em, [0.128 * bsh * s, 0.01, 0.0], [0, PI / 2 * s, 0]), this.mats.sec));
      }
      if (heavy || X.includes('heavyPauldrons')) {
        pauld.add(new THREE.Mesh(G.place(G.bevelBox(0.16 * bsh, 0.07, 0.24 * bsh, 0.025), [0.05 * s, 0.13 * bsh, 0]), this.mats[ch.id === 'bastion' ? 'sec' : 'sec']));
        pauld.add(new THREE.Mesh(G.place(G.bevelBox(0.06, 0.05, 0.16 * bsh, 0.015), [0.06 * s, 0.17 * bsh, -0.02]), this.mats.struct));
      }
      if (X.includes('shoulderFins')) pauld.add(new THREE.Mesh(G.place(G.plate(G.poly([[-1, -1], [1, -0.5], [0.2, 1]], 0.22, 0.12), 0.02), [0.08 * s, 0.13, -0.05], [0, PI / 2 * s, 0.4 * s]), this.mats.sec));
      if (X.includes('shoulderVents')) pauld.add(new THREE.Mesh(G.place(G.bevelBox(0.03, 0.06, 0.1, 0.008), [0.0, 0.13 * bsh, -0.02]), this.mats.struct));
      this.mechs.push(new MidPlate(this, 'clavicle_' + side, 'upperArm_' + side, 0.42, pauld, 'upperArm_' + side));
      // mão
      this._hand(side, s);
    }
  }

  _hand(side, s) {
    const ch = this.ch, d = this.dims, h = d.hand, B = ch.bulk;
    const hb = 'hand_' + side;
    const wr = this.rest[hb];
    const P = (g, pos, rot) => G.place(g, pos, rot);
    const k = h / 0.17;
    const claw = ch.extras.includes('clawHands');
    this.add(hb, 'struct', P(G.bevelBox(0.05 * k, h * 0.5, 0.085 * k, 0.012), [wr.x, wr.y - h * 0.26, wr.z]));
    this.add(hb, 'main', P(G.plate(G.chamferRect(0.08 * k, h * 0.38, [0.015, 0.015, 0.0, 0.0]), 0.022), [wr.x + 0.028 * s * k, wr.y - h * 0.27, wr.z], [0, PI / 2 * s, 0]));
    this.add(hb, 'joint', P(G.cyl(0.03 * k, 0.03 * k, 0.07 * k, 10), [wr.x, wr.y - 0.005, wr.z], [PI / 2, 0, 0]));
    for (let i = 0; i < FINGERS; i++) {
      const b0 = `f_${side}_${i}_0`, b1 = `f_${side}_${i}_1`, r0 = this.rest[b0], r1 = this.rest[b1];
      const fw = 0.017 * k * (claw ? 1.15 : 1);
      this.add(b0, 'struct', P(G.prism(fw * 0.75, fw * 0.8, h * 0.24, 6), [r0.x, r0.y - h * 0.12, r0.z]));
      this.add(b0, 'joint', P(G.cyl(fw * 0.7, fw * 0.7, fw * 1.8, 8), [r0.x, r0.y, r0.z], [PI / 2, 0, 0]));
      this.add(b0, i % 2 ? 'main' : 'extra', P(G.bevelBox(fw * 1.2, h * 0.13, fw * 1.3, 0.003), [r0.x + 0.006 * s, r0.y - h * 0.08, r0.z]));
      if (claw) this.add(b1, 'chrome', P(G.cone(fw * 0.7, h * 0.3, 5), [r1.x, r1.y - h * 0.15, r1.z], [PI, 0, 0]));
      else this.add(b1, 'struct', P(G.prism(fw * 0.6, fw * 0.72, h * 0.2, 6), [r1.x, r1.y - h * 0.1, r1.z]));
    }
    const t0 = this.rest[`t_${side}_0`], t1 = this.rest[`t_${side}_1`];
    this.add(`t_${side}_0`, 'struct', P(G.prism(0.013 * k, 0.016 * k, h * 0.22, 6), [(t0.x + t1.x) / 2, (t0.y + t1.y) / 2, (t0.z + t1.z) / 2], [0.4, 0, 0.3 * s]));
    this.add(`t_${side}_1`, claw ? 'chrome' : 'struct', P(claw ? G.cone(0.012 * k, h * 0.22, 5) : G.prism(0.01 * k, 0.013 * k, h * 0.18, 6), [t1.x, t1.y - h * 0.09, t1.z + 0.01], [claw ? PI + 0.3 : 0.3, 0, 0.2 * s]));
  }

  _legs() {
    const ch = this.ch, d = this.dims, B = ch.bulk, X = ch.extras;
    const M = 'main', S = 'sec', T = 'struct', JT = 'joint', DK = 'dark', E = 'emis', RB = 'rubber', EX = 'extra';
    const P = (g, pos, rot, scl) => G.place(g, pos, rot, scl);
    const hw = d.hipW, hip = d.hip, th = d.thigh, sh = d.shin, an = d.ankle, ft = d.foot;
    const bt = B.thigh * 1.25, bs = B.shin * 1.22, bft = B.foot * 1.15, sides = B.sides;
    const angular = ['vanguard', 'razor', 'aerion', 'specter'].includes(ch.id);
    const heavy = ['bastion', 'ravager'].includes(ch.id);
    const ky = hip - th, tyc = hip - th / 2, syc = ky - sh / 2;
    // ---- coxa
    this.addLR('thigh_L', JT, P(G.sphere(0.08 * bt, 12, 8), [hw, hip, 0]));
    this.addLR('thigh_L', T, P(G.prism(0.06 * bt, 0.07 * bt, th * 0.9, 6), [hw, tyc, 0]));
    this.addLR('thigh_L', M, P(G.shell(0.1 * bt, 0.125 * bt, th * 0.7, 2.4, 0.032, sides), [hw, tyc + 0.03, 0.0]));
    this.addLR('thigh_L', M, P(G.shell(0.095 * bt, 0.115 * bt, th * 0.55, 1.6, 0.028, sides, PI * 0.62), [hw + 0.006, tyc + 0.02, -0.005]));
    this.addLR('thigh_L', angular ? S : M, P(G.plate(G.chamferRect(0.07 * bt, th * 0.32, [0.03, 0.0, 0.0, 0.02]), 0.025), [hw + 0.118 * bt, tyc + th * 0.2, 0.01], [0, PI / 2, 0]));
    this.addLR('thigh_L', E, P(G.bevelBox(0.01, th * 0.32, 0.016, 0.003), [hw + 0.11 * bt, tyc - th * 0.1, 0.05 * bt]));
    this.addLR('thigh_L', T, P(G.bevelBox(0.08 * bt, th * 0.5, 0.05, 0.01), [hw, tyc, -0.08 * bt]));
    // ---- joelho
    this.addLR('shin_L', JT, P(G.cyl(0.07 * bt, 0.07 * bt, 0.17 * bt, 14), [hw, ky, 0], [0, 0, PI / 2]));
    this.addLR('shin_L', DK, P(G.cyl(0.04 * bt, 0.04 * bt, 0.18 * bt, 10), [hw, ky, 0], [0, 0, PI / 2]));
    // ---- canela
    this.addLR('shin_L', T, P(G.prism(0.05 * bs, 0.06 * bs, sh * 0.9, 6), [hw, syc, -0.01]));
    this.addLR('shin_L', M, P(G.shell(0.09 * bs, 0.115 * bs, sh * 0.78, 2.5, 0.032, sides), [hw, syc + 0.02, 0.012]));
    this.addLR('shin_L', M, P(G.shell(0.085 * bs, 0.105 * bs, sh * 0.5, 2.2, 0.028, sides, PI), [hw, syc + sh * 0.14, -0.012]));
    this.addLR('shin_L', E, P(G.bevelBox(0.01, sh * 0.35, 0.014, 0.003), [hw + 0.06 * bs, syc - sh * 0.05, 0.095 * bs]));
    this.addLR('shin_L', E, P(G.bevelBox(0.01, sh * 0.35, 0.014, 0.003), [hw - 0.06 * bs, syc - sh * 0.05, 0.095 * bs]));
    this.addLR('shin_L', angular ? S : M, P(G.plate(G.chamferRect(0.06 * bs, sh * 0.25, [0.02, 0.0, 0.02, 0.0]), 0.025), [hw + 0.1 * bs, syc + sh * 0.25, 0.0], [0, PI / 2, 0]));
    // ---- tornozelo e pé
    this.addLR('foot_L', JT, P(G.cyl(0.05 * bft, 0.05 * bft, 0.13 * bft, 12), [hw, an, 0], [0, 0, PI / 2]));
    this.addLR('foot_L', M, P(G.bevelBox(0.13 * bft, an * 0.95, ft * 0.62, bev(heavy)), [hw, an * 0.55, ft * 0.12]));
    this.addLR('foot_L', angular ? S : M, P(G.plate(G.chamferRect(0.1 * bft, ft * 0.35, [0.02, 0.02, 0.01, 0.01]), 0.03), [hw, an * 1.05, ft * 0.2], [-PI / 2 + 0.35, 0, 0]));
    this.addLR('foot_L', T, P(G.bevelBox(0.11 * bft, an * 0.9, 0.08, 0.012), [hw, an * 0.5, -ft * 0.28]));
    this.addLR('foot_L', RB, P(G.bevelBox(0.135 * bft, 0.022, ft * 0.75, 0.006), [hw, 0.011, ft * 0.05]));
    this.addLR('toe_L', M, P(G.bevelBox(0.13 * bft, an * 0.55, ft * 0.32, 0.012), [hw, an * 0.32, ft * 0.62]));
    this.addLR('toe_L', RB, P(G.bevelBox(0.13 * bft, 0.02, ft * 0.32, 0.006), [hw, 0.01, ft * 0.62]));
    if (angular) this.addLR('toe_L', S, P(G.plate(G.poly([[-1, -1], [1, -1], [0.6, 1], [-0.6, 1]], 0.1 * bft, 0.06), 0.02), [hw, an * 0.62, ft * 0.68], [-PI / 2 + 0.4, 0, 0]));
    for (const s of [1, -1]) {
      const side = s > 0 ? 'L' : 'R';
      // pistões posteriores coxa->panturrilha e panturrilha->calcanhar (Aquiles)
      this.pistons.push(new Piston(this, 'thigh_' + side, new V3(0.03 * s, -th * 0.25, -0.1 * bt), 'shin_' + side, new V3(0.03 * s, -sh * 0.22, -0.09 * bs), 0.02 * Math.sqrt(bt), this.mats));
      this.pistons.push(new Piston(this, 'shin_' + side, new V3(0, -sh * 0.5, -0.08 * bs), 'foot_' + side, new V3(0, an * 0.1, -ft * 0.25), 0.016 * Math.sqrt(bs), this.mats));
      // joelheira intermediária
      if (X.includes('kneeGuards') || heavy || angular) {
        const g = G.plate(G.poly(angular ? [[-1, 0.8], [0, 1], [1, 0.8], [0.8, -0.5], [0, -1], [-0.8, -0.5]] : [[-1, 1], [1, 1], [1, -0.6], [0, -1], [-1, -0.6]], 0.13 * bt, 0.18 * bt), 0.04, { curve: 0.02 });
        const mesh = new THREE.Mesh(G.place(g, [0, 0.01, 0.085 * bt]), this.mats[ch.id === 'vanguard' || ch.id === 'bastion' || ch.id === 'ravager' ? 'sec' : 'main']);
        this.mechs.push(new MidPlate(this, 'thigh_' + side, 'shin_' + side, 0.55, mesh, 'shin_' + side));
      }
      // engrenagem do joelho
      const g1 = new THREE.Mesh(G.gear(16, 0.055 * bt, 0.048 * bt, 0.014), this.mats.chrome);
      const p1 = this.pivotAt('thigh_' + side, new V3((hw + 0.09 * bt) * s, ky, 0)); p1.rotation.y = PI / 2; p1.add(g1);
      const g2 = new THREE.Mesh(G.gear(9, 0.03 * bt, 0.025 * bt, 0.014), this.mats.chrome);
      const p2 = this.pivotAt('thigh_' + side, new V3((hw + 0.09 * bt) * s, ky + 0.085 * bt, -0.02)); p2.rotation.y = PI / 2; p2.add(g2);
      this.mechs.push(new GearPair(g1, g2, this.bones['shin_' + side], new V3(1, 0, 0), 1.0, 16, 9));
    }
    function bev(h) { return h ? 0.025 : 0.015; }
  }

  _extras() {
    const ch = this.ch, d = this.dims, B = ch.bulk, X = ch.extras;
    const P = (g, pos, rot, scl) => G.place(g, pos, rot, scl);
    const cy = d.chestY, chh = d.chestH, cd = B.chestD * 1.15, tw = B.torso * 1.3;
    const mats = this.mats;
    if (X.includes('backCore')) {
      // moldura do núcleo dorsal (folha do jogador, vista de trás)
      this.add('chest', 'sec', P(G.ringDisc(0.15, 0.115, 0.04), [0, cy + chh * 0.5, -0.155 * cd]));
      this.add('chest', 'joint', P(G.cyl(0.118, 0.118, 0.05, 20), [0, cy + chh * 0.5, -0.15 * cd], [PI / 2, 0, 0]));
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6; this.add('chest', 'main', P(G.plate(G.chamferRect(0.06, 0.05, 0.01), 0.025), [Math.cos(a) * 0.17, cy + chh * 0.5 + Math.sin(a) * 0.17, -0.15 * cd], [0, 0, a])); }
    }
    if (X.includes('hipBlades')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const piv = this.pivotAt('pelvis', new V3((d.hipW + 0.1) * s, d.pelvisY, 0.0));
        const blade = G.plate(G.poly([[-0.3, 1], [0.5, 1], [0.6, 0.6], [0.1, -1], [-0.2, 0.5]], 0.14, 0.62), 0.018, { bevel: 0.004 });
        piv.add(new THREE.Mesh(G.place(blade, [0, -0.3, 0.02], [0, PI / 2 * s, 0]), mats.main));
        piv.add(new THREE.Mesh(G.place(G.bevelBox(0.012, 0.3, 0.02, 0.003), [0.012 * s, -0.25, 0.06]), mats.sec));
        const dp = new DrivenPlate(piv, this.bones['thigh_' + side], new V3(1, 0, 0), new V3(1, 0, 0), 0.5, -0.6, 0.6, 0.0); this.mechs.push(dp); this.aero.push(dp);
      }
    }
    if (X.includes('aeroPlates') || X.includes('calfFins')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const piv = this.pivotAt('shin_' + side, new V3((d.hipW + 0.08) * s, d.hip - d.thigh - d.shin * 0.35, -0.06));
        piv.add(new THREE.Mesh(G.place(G.plate(G.poly([[-1, 1], [0.2, 1], [1, -1]], 0.18, 0.2), 0.016), [0, 0, -0.06], [0, PI / 2 * s, 0]), mats.sec));
        const dp = new DrivenPlate(piv, this.bones['shin_' + side], new V3(1, 0, 0), new V3(0, 1, 0), 0, -0.8, 0.8); this.mechs.push(dp); this.aero.push(dp);
        const piv2 = this.pivotAt('foreArm_' + side, new V3((d.shoulderW + 0.08) * s, d.shY - d.upperArm - d.foreArm * 0.4, -0.04));
        piv2.add(new THREE.Mesh(G.place(G.plate(G.poly([[-1, 1], [0.4, 1], [1, -1]], 0.14, 0.16), 0.014), [0, 0, -0.04], [0, PI / 2 * s, 0]), mats.sec));
        const dp2 = new DrivenPlate(piv2, this.bones['foreArm_' + side], new V3(1, 0, 0), new V3(0, 1, 0), 0, -0.8, 0.8); this.mechs.push(dp2); this.aero.push(dp2);
      }
    }
    if (X.includes('footAnchors')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const piv = this.pivotAt('foot_' + side, new V3(d.hipW * s, d.ankle * 0.4, -d.foot * 0.35));
        const spike = new THREE.Mesh(G.place(G.bevelBox(0.09, 0.03, 0.14, 0.008), [0, 0, -0.04]), mats.struct);
        const tip = new THREE.Mesh(G.place(G.cone(0.02, 0.07, 4), [0, -0.04, -0.09], [PI, 0, 0]), mats.chrome);
        piv.add(spike); piv.add(tip);
        this.anchors.push({ pivot: piv, deploy: 0 });
        this.add('foot_' + side, 'sec', P(G.bevelBox(0.15, 0.05, 0.12, 0.015), [d.hipW * s, d.ankle * 0.9, -d.foot * 0.1]));
      }
    }
    if (X.includes('backRadiators')) {
      const fins = [];
      for (let i = 0; i < 6; i++) for (const s of [1, -1]) {
        const piv = this.pivotAt('chest', new V3(0.11 * tw * s, cy + chh * 0.2 + i * chh * 0.13, -0.17 * cd));
        piv.add(new THREE.Mesh(G.place(G.bevelBox(0.16, 0.012, 0.09, 0.003), [0.0, 0, -0.045]), mats.joint));
        piv.children[0].add(new THREE.Mesh(G.place(G.bevelBox(0.14, 0.004, 0.006, 0.001), [0, 0.006, -0.088]), mats.emis));
        fins.push(piv);
      }
      this.louvers.push(new Louvers(fins, 'x', 0.7));
      this.add('chest', 'struct', P(G.bevelBox(0.32 * tw, chh * 0.85, 0.05, 0.01), [0, cy + chh * 0.55, -0.15 * cd]));
    }
    if (X.includes('shoulderFans') || X.includes('chestFans')) {
      const spots = [];
      if (X.includes('chestFans')) for (const s of [1, -1]) spots.push(['chest', new V3(0.12 * tw * s, cy + chh * 0.48, 0.17 * cd), [0, 0.2 * s, 0], 0.065]);
      if (X.includes('shoulderFans')) for (const s of [1, -1]) spots.push(['clavicle_' + (s > 0 ? 'L' : 'R'), new V3((d.shoulderW - 0.04) * s, d.shY + 0.03, 0.09), [0, 0, 0], 0.05]);
      for (const [bone, pos, rot, r] of spots) {
        this.add(bone, 'struct', P(G.ringDisc(r * 1.25, r * 1.02, 0.035), [pos.x, pos.y, pos.z], rot));
        const piv = this.pivotAt(bone, pos); piv.rotation.set(...rot);
        const f = new THREE.Mesh(G.fan(7, r, 0.01), mats.joint); piv.add(f);
        const glow = new THREE.Mesh(G.place(G.cyl(r * 0.95, r * 0.95, 0.004, 16), [0, 0, -0.012], [PI / 2, 0, 0]), mats.emis); piv.add(glow);
        this.fans.push(new Fan(f, 'z'));
      }
    }
    if (X.includes('coolantTubes')) {
      const tubeMat = mats.emis;
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        this.mechs.push(new Cable(this, 'chest', new V3(0.15 * tw * s, chh * 0.25, 0.1), 'upperArm_' + side, new V3(0.0, -0.08, 0.06), 0.012, tubeMat, 6, 1.08));
        this.mechs.push(new Cable(this, 'foreArm_' + side, new V3(0.05 * s, -0.05, 0.06), 'foreArm_' + side, new V3(0.05 * s, -d.foreArm * 0.7, 0.07), 0.01, tubeMat, 5, 1.05));
        this.mechs.push(new Cable(this, 'pelvis', new V3(0.12 * s, 0.0, 0.08), 'thigh_' + side, new V3(0.04 * s, -0.15, 0.1), 0.011, tubeMat, 5, 1.1));
        this.mechs.push(new Cable(this, 'shin_' + side, new V3(0.07 * s, -0.08, 0.06), 'foot_' + side, new V3(0.05 * s, 0.05, 0.05), 0.009, tubeMat, 5, 1.1));
      }
    }
    if (X.includes('tanks')) for (const s of [1, -1]) {
      this.add('chest', 'struct', P(G.cyl(0.05, 0.05, 0.26, 12), [0.19 * tw * s, cy + chh * 0.45, -0.12 * cd]));
      this.add('chest', 'emis', P(G.cyl(0.035, 0.035, 0.18, 10), [0.19 * tw * s + 0.03 * s, cy + chh * 0.45, -0.1 * cd]));
    }
    if (X.includes('backThrusters')) {
      for (const s of [1, -1]) {
        const base = new V3(0.12 * tw * s, cy + chh * 0.62, -0.19 * cd);
        this.add('chest', 'main', P(G.bevelBox(0.11, 0.22, 0.14, 0.02), [base.x, base.y, base.z]));
        this.add('chest', 'sec', P(G.plate(G.poly([[-1, -1], [1, -0.4], [0.6, 1], [-0.8, 0.4]], 0.34, 0.16), 0.02), [base.x + 0.16 * s, base.y + 0.08, base.z + 0.02], [0, PI / 2, 0.3 * s]));
        this.add('chest', 'main', P(G.plate(G.poly([[-1, -1], [1, -0.2], [0.8, 0.6], [-1, 0.2]], 0.3, 0.12), 0.018), [base.x + 0.22 * s, base.y - 0.02, base.z - 0.01], [0, PI / 2, 0.05 * s]));
        const piv = this.pivotAt('chest', new V3(base.x, base.y - 0.13, base.z - 0.02));
        const noz = new THREE.Mesh(G.place(G.cyl(0.045, 0.06, 0.1, 12, true), [0, -0.05, 0]), mats.joint); piv.add(noz);
        noz.add(new THREE.Mesh(G.place(G.cyl(0.04, 0.04, 0.01, 12), [0, -0.02, 0]), mats.emis));
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.6, 12, 1, true).rotateX(PI).translate(0, -0.3, 0), glowMaterial(ch.colors.accent, 0.8));
        flame.position.y = -0.1; piv.add(flame);
        this.thrusters.push(new Thruster(piv, flame));
      }
    }
    if (X.includes('legThrusters')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const p = new V3(d.hipW * s, d.hip - d.thigh - d.shin * 0.55, -0.1 * B.shin);
        this.add('shin_' + side, 'main', P(G.bevelBox(0.07, 0.14, 0.06, 0.012), [p.x, p.y, p.z]));
        const piv = this.pivotAt('shin_' + side, new V3(p.x, p.y - 0.08, p.z - 0.01));
        const noz = new THREE.Mesh(G.place(G.cyl(0.025, 0.035, 0.05, 10, true), [0, -0.025, 0]), mats.joint); piv.add(noz);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.35, 10, 1, true).translate(0, 0.175, 0), glowMaterial(ch.colors.accent, 0.8));
        flame.rotation.x = PI; flame.position.y = -0.05; piv.add(flame);
        this.thrusters.push(new Thruster(piv, flame));
      }
    }
    if (X.includes('suspension')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        const offA = new V3(0.05 * s, -d.thigh * 0.4, -0.11), offB = new V3(0.05 * s, -d.shin * 0.45, -0.1);
        const len = this.restWorld('thigh_' + side, offA).distanceTo(this.restWorld('shin_' + side, offB));
        const coilMesh = new THREE.Mesh(G.coil(0.035, len * 0.9, 7, 0.007), mats.chrome);
        this.mechs.push(new SpringLink(this, 'thigh_' + side, offA, 'shin_' + side, offB, coilMesh, len * 0.9));
        this.pistons.push(new Piston(this, 'thigh_' + side, offA.clone().add(new V3(0, 0.02, 0)), 'shin_' + side, offB.clone().add(new V3(0, -0.02, 0)), 0.012, this.mats));
        // articulação adicional na canela (ligação dupla)
        this.add('shin_' + side, 'joint', P(G.cyl(0.05, 0.05, 0.16, 12), [d.hipW * s, d.hip - d.thigh - d.shin * 0.5, -0.06], [0, 0, PI / 2]));
        this.add('shin_' + side, 'struct', P(G.bevelBox(0.05, d.shin * 0.45, 0.05, 0.01), [d.hipW * s + 0.06 * s, d.hip - d.thigh - d.shin * 0.3, -0.08]));
        const off2A = new V3(0.06 * s, -d.shin * 0.6, -0.1), off2B = new V3(0.06 * s, d.ankle * 0.5, -d.foot * 0.3);
        const len2 = this.restWorld('shin_' + side, off2A).distanceTo(this.restWorld('foot_' + side, off2B));
        const coil2 = new THREE.Mesh(G.coil(0.028, len2 * 0.9, 6, 0.006), mats.chrome);
        this.mechs.push(new SpringLink(this, 'shin_' + side, off2A, 'foot_' + side, off2B, coil2, len2 * 0.9));
      }
    }
    if (X.includes('segmentedFeet')) {
      for (const s of [1, -1]) {
        const side = s > 0 ? 'L' : 'R';
        for (let i = 0; i < 3; i++) this.add('toe_' + side, 'struct', P(G.bevelBox(0.04, 0.035, 0.11, 0.008), [d.hipW * s + (i - 1) * 0.045, 0.02, d.foot * 0.7 + (i === 1 ? 0.02 : 0)]));
        this.add('toe_' + side, 'sec', P(G.bevelBox(0.14, 0.03, 0.06, 0.008), [d.hipW * s, 0.05, d.foot * 0.6]));
        this.add('foot_' + side, 'rubber', P(G.cyl(0.03, 0.03, 0.12, 10), [d.hipW * s, 0.03, -d.foot * 0.3], [0, 0, PI / 2]));
      }
    }
    if (X.includes('rollCage')) for (const s of [1, -1]) this.add('chest', 'struct', P(G.torus(0.08, 0.01, 10, 5, PI), [0.18 * tw * s, cy + chh * 0.95, -0.02], [0, PI / 2, 0]));
    if (X.includes('wingFins')) for (const s of [1, -1]) this.add('chest', 'main', P(G.plate(G.poly([[-1, -1], [1, 0.3], [0.7, 1], [-1, 0]], 0.25, 0.1), 0.016), [0.26 * tw * s, cy + chh * 0.95, -0.12], [0.2, 0.4 * s, 0.4 * s]));
    if (X.includes('sensorCluster')) this.add('chest', 'emis', P(G.cyl(0.015, 0.015, 0.02, 10), [0.15 * tw, cy + chh * 0.85, 0.12], [PI / 2, 0, 0]));
    if (X.includes('armPistons')) for (const s of [1, -1]) {
      const side = s > 0 ? 'L' : 'R';
      this.add('foreArm_' + side, 'extra', P(G.bevelBox(0.05, d.foreArm * 0.35, 0.12, 0.01), [(d.shoulderW - 0.09 * B.foreArm) * s, d.shY - d.upperArm - d.foreArm * 0.45, 0.0]));
    }
  }

  // ---------- atualização visual dos mecanismos ----------
  updateMechanisms(dt, st = {}) {
    this.root.updateMatrixWorld(true);
    for (const p of this.pistons) p.update(dt);
    for (const m of this.mechs) m.update(dt);
    const heat = st.heat ?? 0;
    // canais do núcleo (cap. 09): bombas/anéis aceleram ventoinhas, ventilação/radiadores abrem venezianas,
    // bocais se orientam (Voltrix), base e amortecedores (Aegiron) abrem as âncoras
    const C = st.core || {};
    for (const f of this.fans) { f.target = 300 + heat * 2600 + (C.pumps || 0) * 2200 + (C.rings || 0) * 900; f.update(dt); }
    for (const l of this.louvers) { l.target = Math.min(1, Math.max(0, (heat - 0.25) / 0.6, C.vents || 0, C.radiators || 0)); l.update(dt); }
    for (const t of this.thrusters) { t.target = Math.max(st.thrust ?? 0, (C.nozzles || 0) * 0.12); if (st.thrustDir) t.gimbal.copy(st.thrustDir); t.update(dt); }
    for (const a of this.aero) a.extra = -(st.aero ?? 0) * 0.5; // placas retraem com velocidade
    for (const a of this.anchors) { a.deploy += (Math.max(st.anchor ? 1 : 0, C.base || 0) - a.deploy) * Math.min(1, dt * 8); a.pivot.rotation.x = a.deploy * 1.1; a.pivot.position.y = -a.deploy * 0.02 + (a.pivot.userData.y0 ?? (a.pivot.userData.y0 = a.pivot.position.y)); }
    this.coreEmitter.update(dt, st.power ?? 1, st.boost ?? 0);
    if (this.backEmitter) this.backEmitter.update(dt, st.power ?? 1, st.boost ?? 0);
  }
  setVisor(color, intensity) { this.mats.visor.emissive.set(color); this.mats.visor.emissiveIntensity = intensity; }
  setEmissive(color, intensity) { this.mats.emis.emissive.set(color); this.mats.emis.emissiveIntensity = intensity; }
  partsByGroup() { const m = {}; for (const p of this.parts) (m[p.group] ||= []).push(p); return m; }
  dispose() { this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); for (const m of Object.values(this.mats)) if (m && m.dispose) m.dispose(); }
}
