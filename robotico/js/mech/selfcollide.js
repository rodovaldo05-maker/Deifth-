// Autocolisão do corpo mecânico: cada segmento recebe cápsulas de colisão ajustadas aos vértices das
// PRÓPRIAS peças (não a medidas genéricas). Após a pose procedural (IK/FK), pares não adjacentes que se
// interpenetram são corrigidos girando a cadeia na articulação-raiz:
//  - braço/perna com extremidade presa (mão na empunhadura, pé plantado): gira o cotovelo/joelho em torno
//    do eixo ombro→punho (quadril→tornozelo), mantendo mão/pé exatamente no lugar;
//  - extremidade livre, mão ou arma: gira o membro inteiro no ombro/quadril.
// Também fornece raios por segmento para a autocolisão do ragdoll e uma visualização de depuração.
import * as THREE from 'three';
import { V3, Q, clamp } from '../core/math.js';
import { setWorldQuat } from './ik.js';

const EPS = 1e-9;
// Segmentos do corpo. chain: quem se move junto; prio: 0 fixo (tronco/cabeça), 1 perna, 2 braço
const BODY_SEGS = [
  ['pelvis', 'torso'], ['spine1', 'torso'], ['spine2', 'torso'], ['chest', 'torso'], ['clavicle_L', 'torso'], ['clavicle_R', 'torso'], ['head', 'head'],
  ['upperArm_L', 'arm_L', 'foreArm_L'], ['foreArm_L', 'arm_L', 'hand_L'], ['hand_L', 'arm_L'],
  ['upperArm_R', 'arm_R', 'foreArm_R'], ['foreArm_R', 'arm_R', 'hand_R'], ['hand_R', 'arm_R'],
  ['thigh_L', 'leg_L', 'shin_L'], ['shin_L', 'leg_L', 'foot_L'], ['foot_L', 'leg_L'],
  ['thigh_R', 'leg_R', 'shin_R'], ['shin_R', 'leg_R', 'foot_R'], ['foot_R', 'leg_R'],
];
const PRIO = { torso: 0, head: 0, stow: 0, leg_L: 1, leg_R: 1, arm_L: 2, arm_R: 2 };
// ossos cujas peças pertencem a outro segmento
function ownerSeg(bone) {
  let m = /^(?:f|t)_(L|R)_/.exec(bone); if (m) return 'hand_' + m[1];
  m = /^grip_(L|R)$/.exec(bone); if (m) return 'hand_' + m[1];
  m = /^toe_(L|R)$/.exec(bone); if (m) return 'foot_' + m[1];
  if (bone === 'neck') return 'chest';
  return bone;
}
// pares excluídos: regiões articulares onde as peças são projetadas para se encaixar
function excluded(a, b) {
  const pair = (x, y) => (a.name === x && b.name === y) || (a.name === y && b.name === x);
  for (const S of ['L', 'R']) {
    if (pair('upperArm_' + S, 'clavicle_' + S) || pair('upperArm_' + S, 'chest') || pair('upperArm_' + S, 'spine2')) return true;
    if (pair('thigh_' + S, 'pelvis') || pair('thigh_' + S, 'spine1')) return true;
  }
  return false;
}

// ---------- geometria ----------
const _d1 = new V3(), _d2 = new V3(), _r = new V3();
// pontos mais próximos entre segmentos p1q1 e p2q2 (Ericson); retorna dist² e grava c1/c2, s/t em out
export function closestSegSeg(p1, q1, p2, q2, c1, c2, out) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r);
  let s, t;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = _d1.dot(_r);
    if (e <= EPS) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = _d1.dot(_d2), den = a * e - b * b;
      s = den > EPS ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  c1.copy(p1).addScaledVector(_d1, s); c2.copy(p2).addScaledVector(_d2, t);
  if (out) { out.s = s; out.t = t; }
  return c1.distanceToSquared(c2);
}

// autovetores de matriz simétrica 3x3 (Jacobi); retorna eixos ordenados por variância decrescente
export function eigSym3(c) {
  const A = [[c[0], c[1], c[2]], [c[1], c[3], c[4]], [c[2], c[4], c[5]]];
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 16; sweep++) {
    let off = Math.abs(A[0][1]) + Math.abs(A[0][2]) + Math.abs(A[1][2]);
    if (off < 1e-14) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(A[p][q]) < 1e-16) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
      for (let k = 0; k < 3; k++) { const kp = A[k][p], kq = A[k][q]; A[k][p] = cs * kp - sn * kq; A[k][q] = sn * kp + cs * kq; }
      for (let k = 0; k < 3; k++) { const pk = A[p][k], qk = A[q][k]; A[p][k] = cs * pk - sn * qk; A[q][k] = sn * pk + cs * qk; }
      for (let k = 0; k < 3; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = cs * kp - sn * kq; V[k][q] = sn * kp + cs * kq; }
    }
  }
  const out = [0, 1, 2].map((i) => ({ val: A[i][i], vec: new V3(V[0][i], V[1][i], V[2][i]).normalize() }));
  out.sort((x, y) => y.val - x.val);
  return out;
}
const pct = (sorted, f) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * f)))] : 0;

// Ajusta 1–3 cápsulas a uma nuvem de pontos (espaço local). axis opcional fixa o eixo principal (membros).
export function fitCapsules(pts, opts = {}) {
  if (pts.length < 6) return [];
  const rPct = opts.rPct ?? 0.72;
  const mean = new V3(); for (const p of pts) mean.add(p); mean.divideScalar(pts.length);
  const cov = [0, 0, 0, 0, 0, 0];
  for (const p of pts) { const x = p.x - mean.x, y = p.y - mean.y, z = p.z - mean.z; cov[0] += x * x; cov[1] += x * y; cov[2] += x * z; cov[3] += y * y; cov[4] += y * z; cov[5] += z * z; }
  let axes = eigSym3(cov.map((v) => v / pts.length)).map((e) => e.vec);
  if (opts.axis) {
    // eixo principal fixo; os outros dois por PCA no plano perpendicular
    const e1 = opts.axis.clone().normalize();
    const t = axes.find((a) => Math.abs(a.dot(e1)) < 0.9) || new V3(1, 0, 0);
    const e2 = t.clone().addScaledVector(e1, -t.dot(e1)).normalize();
    const e3 = new V3().crossVectors(e1, e2);
    // reordena e2/e3 pela dispersão
    let v2 = 0, v3 = 0; for (const p of pts) { const d = _r.subVectors(p, mean); v2 += d.dot(e2) ** 2; v3 += d.dot(e3) ** 2; }
    axes = v2 >= v3 ? [e1, e2, e3] : [e1, e3, e2];
  }
  const ext = axes.map((e) => { const s = pts.map((p) => _r.subVectors(p, mean).dot(e)).sort((a, b) => a - b); return { lo: pct(s, 0.03), hi: pct(s, 0.97) }; });
  const s2 = ext[1].hi - ext[1].lo, s3 = ext[2].hi - ext[2].lo;
  // seção transversal alongada (tronco largo/alto): divide em fatias ao longo do 2º eixo
  let slabs = 1;
  if (!opts.axis && s2 > 1.55 * s3 && s2 > 0.16) slabs = s2 > 2.6 * s3 ? 3 : 2;
  const caps = [];
  for (let k = 0; k < slabs; k++) {
    const lo = ext[1].lo + (s2 * k) / slabs, hi = ext[1].lo + (s2 * (k + 1)) / slabs;
    const sub = slabs === 1 ? pts : pts.filter((p) => { const v = _r.subVectors(p, mean).dot(axes[1]); return v >= lo - 1e-6 && v <= hi + 1e-6; });
    if (sub.length < 6) continue;
    const c = new V3(); for (const p of sub) c.add(p); c.divideScalar(sub.length);
    const e1 = axes[0];
    const proj = [], perp = [];
    for (const p of sub) { const d = _r.subVectors(p, c); const t = d.dot(e1); proj.push(t); perp.push(Math.sqrt(Math.max(0, d.lengthSq() - t * t))); }
    proj.sort((a, b) => a - b); perp.sort((a, b) => a - b);
    const r = Math.max(0.025, pct(perp, rPct));
    let t0 = pct(proj, 0.008) + r, t1 = pct(proj, 0.992) - r;
    if (t0 > t1) { const m = (t0 + t1) / 2; t0 = t1 = m; }
    caps.push({ a: c.clone().addScaledVector(e1, t0), b: c.clone().addScaledVector(e1, t1), r });
  }
  return caps;
}

// coleta vértices das malhas sob `root` (sem descer em ossos/soquetes alheios), no referencial de `ref`
function collectPoints(root, ref, stop, out, cap = 2600) {
  const inv = new THREE.Matrix4().copy(ref.matrixWorld).invert();
  const m = new THREE.Matrix4(), v = new V3();
  const visit = (o) => {
    if (o !== root && stop(o)) return;
    if (o.isMesh && o.visible !== false && o.geometry && o.geometry.attributes.position) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const ghost = mats.every((mt) => mt && ((mt.transparent && mt.opacity < 0.6) || mt.blending === THREE.AdditiveBlending || mt.depthWrite === false));
      if (!ghost && !o.userData.noCollide) {
        m.multiplyMatrices(inv, o.matrixWorld);
        const pos = o.geometry.attributes.position, n = pos.count, step = Math.max(1, Math.floor(n / 220));
        for (let i = 0; i < n; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m); out.push(v.clone()); }
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  if (out.length > cap) { const k = out.length / cap; const r = []; for (let i = 0; i < cap; i++) r.push(out[Math.floor(i * k)]); out.length = 0; out.push(...r); }
  return out;
}

const _a = new V3(), _b = new V3(), _c1 = new V3(), _c2 = new V3(), _n = new V3(), _ax = new V3(), _rp = new V3(), _t = new V3();
const _q1 = new Q(), _q2 = new Q(), _q3 = new Q(), _st = { s: 0, t: 0 };

export class SelfCollider {
  constructor(rig, opts = {}) {
    this.rig = rig; this.enabled = opts.enabled !== false;
    this.skin = opts.skin ?? 0.012;          // tolerância (peças encostam sem corrigir)
    this.iters = opts.iters ?? 3;
    this.maxStep = 0.3; this.maxChain = 0.75; // limites de correção por iteração / por cadeia por quadro
    this.chainMax = { wrist_R: 0.9 };         // punho: gira só a arma empunhada
    this.segs = []; this.byName = {}; this.weapons = new Map();
    this.measure = false; this.stats = { frames: 0, contactsBefore: 0, contactsAfter: 0, maxBefore: 0, maxAfter: 0, sumAfter: 0, byPair: {} };
    this._build();
  }
  _build() {
    const rig = this.rig, bones = rig.bones;
    rig.root.updateMatrixWorld(true);
    const boneSet = new Set(Object.values(bones));
    // pontos por segmento (inclui ossos que pertencem ao segmento: dedos→mão, dedo do pé→pé)
    const pts = {};
    for (const [bn, bone] of Object.entries(bones)) {
      const seg = ownerSeg(bn); if (!BODY_SEGS.find((s) => s[0] === seg)) continue;
      const ref = bones[seg];
      collectPoints(bone, ref, (o) => boneSet.has(o), (pts[seg] = pts[seg] || []));
    }
    for (const [name, chain, child] of BODY_SEGS) {
      const bone = bones[name]; if (!bone) continue;
      const axis = child && bones[child] ? bones[child].position.clone() : null;
      const caps = fitCapsules(pts[name] || [], { axis, rPct: name.startsWith('hand') || name.startsWith('foot') ? 0.68 : 0.72 });
      if (!caps.length) continue;
      const seg = { name, chain, prio: PRIO[chain], ref: bone, caps: caps.map((c) => ({ ...c, wa: new V3(), wb: new V3() })), center: new V3(), rad: 0, kind: 'body' };
      this.segs.push(seg); this.byName[name] = seg;
    }
    this.bodyPairs = [];
    for (let i = 0; i < this.segs.length; i++) for (let j = i + 1; j < this.segs.length; j++) {
      const A = this.segs[i], B = this.segs[j];
      if (A.chain === B.chain) continue;
      if (A.prio === 0 && B.prio === 0) continue;
      if (excluded(A, B)) continue;
      this.bodyPairs.push([A, B]);
    }
  }
  // raio característico de um segmento (para o ragdoll)
  radiusOf(name, fallback = 0.1) { const s = this.byName[name]; return s ? Math.max(...s.caps.map((c) => c.r)) : fallback; }
  // armas: cápsulas no referencial do grupo; na mão pertencem ao braço direito, no soquete ao tronco
  addWeapon(w) {
    if (this.weapons.has(w.group)) return;
    w.group.updateMatrixWorld(true);
    const pts = collectPoints(w.group, w.group, () => false, []);
    const caps = fitCapsules(pts, { rPct: 0.66 });
    const seg = { name: 'arma_' + w.def.id, chain: 'stow', prio: 0, ref: w.group, caps: caps.map((c) => ({ ...c, wa: new V3(), wb: new V3() })), center: new V3(), rad: 0, kind: 'weapon', def: w.def, w };
    this.weapons.set(w.group, seg);
  }
  _weaponPairs(S) {
    const out = [], gripR = this.rig.bones.grip_R;
    const swapping = S && S.action && S.action.kind === 'swap';
    for (const seg of this.weapons.values()) {
      const held = seg.ref.parent === gripR;
      seg.chain = held ? 'arm_R' : 'stow'; seg.prio = held ? 2 : 0;
      const longGun = seg.def.kind !== 'melee';
      for (const B of this.segs) {
        if (B.chain === seg.chain) continue;
        if (held) {
          if (B.name === 'head' || B.chain.startsWith('leg') || B.chain === 'arm_L') { if (longGun && B.chain === 'arm_L') continue; out.push([seg, B]); }
          else if (!longGun && B.prio === 0) out.push([seg, B]);  // lâmina não atravessa o tronco; coronha encosta no ombro de propósito
        } else if (B.prio > 0 && !(swapping && B.chain === 'arm_R')) out.push([seg, B]); // na troca a mão pega a arma
      }
    }
    return out;
  }
  _updateSeg(seg) {
    const M = seg.ref.matrixWorld;
    let cx = 0, cy = 0, cz = 0;
    for (const c of seg.caps) { c.wa.copy(c.a).applyMatrix4(M); c.wb.copy(c.b).applyMatrix4(M); cx += c.wa.x + c.wb.x; cy += c.wa.y + c.wb.y; cz += c.wa.z + c.wb.z; }
    const n = seg.caps.length * 2; seg.center.set(cx / n, cy / n, cz / n);
    let rad = 0; for (const c of seg.caps) rad = Math.max(rad, seg.center.distanceTo(c.wa) + c.r, seg.center.distanceTo(c.wb) + c.r);
    seg.rad = rad;
  }
  updateAll() {
    for (const s of this.segs) this._updateSeg(s);
    for (const s of this.weapons.values()) { s.ref.updateWorldMatrix(true, false); this._updateSeg(s); }
  }
  // contato mais profundo entre dois segmentos (n aponta de B para A)
  contact(A, B, out) {
    const dc = A.center.distanceTo(B.center); if (dc > A.rad + B.rad) return null;
    let best = null;
    for (const ca of A.caps) for (const cb of B.caps) {
      const d2 = closestSegSeg(ca.wa, ca.wb, cb.wa, cb.wb, _c1, _c2, _st);
      const rr = ca.r + cb.r;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), depth = rr - d;
      if (!best || depth > best.depth) {
        best = out; best.depth = depth;
        if (d > 1e-5) best.n.subVectors(_c1, _c2).divideScalar(d);
        else best.n.subVectors(A.center, B.center).normalize();
        best.pA.copy(_c1).addScaledVector(best.n, -ca.r); // ponto na superfície de A que penetra B
        best.pB.copy(_c2);
      }
    }
    return best;
  }
  _pairs(S) { return this.weapons.size ? this.bodyPairs.concat(this._weaponPairs(S)) : this.bodyPairs; }

  // ===== resolução (chamada pelo animador após a pose) =====
  resolve(anim, S) {
    if (!this.enabled && !this.measure) return;
    const m = this.measure;
    this.updateAll();
    const pairs = this._pairs(S);
    this._spent = { arm_L: 0, arm_R: 0, leg_L: 0, leg_R: 0, wrist_R: 0 }; this._moved = { arm_L: false, arm_R: false, leg_L: false, leg_R: false };
    this._anim = anim; this._S = S;
    const c = this._ct || (this._ct = { depth: 0, n: new V3(), pA: new V3(), pB: new V3() });
    let maxB = 0, nB = 0;
    for (let it = 0; it < this.iters; it++) {
      let any = false;
      for (const [A, B] of pairs) {
        if (!this.contact(A, B, c) || c.depth <= this.skin) continue;
        if (it === 0) { nB++; if (c.depth > maxB) maxB = c.depth; if (m) { const k = A.name + '|' + B.name; this.stats.byPair[k] = Math.max(this.stats.byPair[k] || 0, c.depth); } }
        any = true;
        if (this.enabled) this._correct(A, B, c.depth - this.skin * 0.5, c.n, c.pA, c.pB, it);
      }
      if (!any || !this.enabled) break;
    }
    // braço direito moveu a arma longa: a mão esquerda volta à empunhadura dianteira
    if (this._moved.arm_R && anim._holding && anim._holding.L && S.weapon && anim._regripLeft) anim._regripLeft(S.weapon);
    if (m) {
      const st = this.stats; st.frames++; st.contactsBefore += nB; st.maxBefore = Math.max(st.maxBefore, maxB);
      this.updateAll();
      let maxA = 0, nA = 0;
      st.after = st.after || {};
      for (const [A, B] of this._pairs(S)) if (this.contact(A, B, c) && c.depth > this.skin) {
        nA++; maxA = Math.max(maxA, c.depth); const k = A.name + '|' + B.name;
        if (c.depth > (st.after[k] || 0)) st.after[k] = c.depth;
        if (c.depth > 0.03) {
          const g = `${k} ${S.mode} ${S.action ? S.action.kind + ':' + S.action.name : S.aiming ? 'aim' : S.defending ? 'def' : '-'} ${anim.feet.L.planted ? 'P' : 's'}${anim.feet.R.planted ? 'P' : 's'}`;
          const e = st.groups = st.groups || {}; const v = e[g] || (e[g] = { n: 0, max: 0, f0: st.frames }); v.n++; v.max = Math.max(v.max, c.depth);
        }
      }
      st.contactsAfter += nA; st.maxAfter = Math.max(st.maxAfter, maxA); st.sumAfter += maxA;
    }
    this.lastMax = maxB;
  }
  // quem cede: maior prioridade (braço > perna > tronco); se o contato persiste, os dois membros dividem;
  // se um não consegue se mover (pé plantado, alavanca nula), o outro assume a correção inteira
  _correct(A, B, depth, n, pA, pB, it) {
    let wa = 0, wb = 0;
    if (A.kind === 'weapon' && B.chain === 'arm_L') wb = 1;          // braço esquerdo cede à arma
    else if (B.kind === 'weapon' && A.chain === 'arm_L') wa = 1;
    else if (A.prio > B.prio) { wa = 1; if (it > 0 && B.prio > 0) wa = wb = 0.5; }
    else if (B.prio > A.prio) { wb = 1; if (it > 0 && A.prio > 0) wa = wb = 0.5; }
    else { wa = 0.5; wb = 0.5; }
    const okA = wa > 0 ? this._moveSeg(A, pA, n, depth * wa, 1) : false;
    const okB = wb > 0 ? this._moveSeg(B, pB, n, depth * wb, -1) : false;
    const failA = wa > 0 && !okA, failB = wb > 0 && !okB;
    const left = (failA ? wa : 0) + (failB ? wb : 0);
    if (left <= 0) return;
    if (!failA && A.prio > 0) this._moveSeg(A, pA, n, depth * left, 1);
    else if (!failB && B.prio > 0) this._moveSeg(B, pB, n, depth * left, -1);
  }
  _moveSeg(seg, p, nIn, depth, sign) {
    const chain = seg.chain; if (!(chain in this._spent)) return false;
    const n = _n.copy(nIn).multiplyScalar(sign);
    const side = chain.slice(-1), b = this.rig.bones, anim = this._anim, S = this._S;
    let moved = false;
    if (seg.kind === 'weapon') {
      // arma empunhada: primeiro o punho (a mão fica no lugar, só a arma se afasta); o resto, o braço
      const f = this._rotateAt('hand_R', p, n, depth, 'wrist_R');
      const f2 = f < 0.98 ? this._rotateAt('upperArm_R', p, n, depth * (1 - f), chain) : 0;
      moved = f > 0 || f2 > 0;
    } else if (chain.startsWith('arm')) {
      const pinned = anim._pinned && anim._pinned[side];
      const mid = seg.name.startsWith('upperArm') || seg.name.startsWith('foreArm');
      if (pinned && mid) {
        // mistura contínua entre girar o cotovelo (mantém a mão) e girar o braço (quando o giro não ajuda)
        const eff = this._swivelEff('upperArm_' + side, 'hand_' + side, p, n);
        const w = clamp((Math.abs(eff) - 0.2) / 0.25, 0, 1);
        const f = w > 0 ? this._swivel('upperArm_' + side, 'hand_' + side, p, n, depth * w, chain) : 0;
        const rest = depth * (1 - w) + depth * w * (1 - f);
        const f2 = rest > 1e-4 ? this._rotateAt('upperArm_' + side, p, n, rest, chain) : 0;
        moved = f > 0 || f2 > 0;
      } else moved = this._rotateAt('upperArm_' + side, p, n, depth, chain) > 0;
    } else if (chain.startsWith('leg')) {
      const f = anim.feet[side];
      const planted = f && f.planted && S.grounded && S.mode !== 'air';
      if (planted || S.mode === 'recover') {
        if (seg.name.startsWith('foot')) return false;               // pé plantado não desliza
        moved = this._swivel('thigh_' + side, 'foot_' + side, p, n, depth, chain) > 0;
      } else moved = this._rotateAt('thigh_' + side, p, n, depth, chain) > 0;
    }
    if (moved) {
      this._moved[chain] = true;
      for (const s of this.segs) if (s.chain === chain) this._updateSeg(s);
      if (chain === 'arm_R') for (const s of this.weapons.values()) if (s.chain === 'arm_R') { s.ref.updateWorldMatrix(true, false); this._updateSeg(s); }
    }
    return moved;
  }
  _budget(chain, ang) {
    const left = (this.chainMax[chain] ?? this.maxChain) - this._spent[chain]; if (left <= 0) return 0;
    const a = clamp(ang, -Math.min(this.maxStep, left), Math.min(this.maxStep, left));
    this._spent[chain] += Math.abs(a); return a;
  }
  _swivelEff(rootName, endName, p, n) {
    const b = this.rig.bones;
    const A = b[rootName].getWorldPosition(_a), E = b[endName].getWorldPosition(_b);
    _ax.subVectors(E, A); const L = _ax.length(); if (L < 1e-4) return 0; _ax.divideScalar(L);
    _rp.subVectors(p, A); _rp.addScaledVector(_ax, -_rp.dot(_ax)); const rl = _rp.length(); if (rl < 0.02) return 0;
    _t.crossVectors(_ax, _rp).divideScalar(rl);
    return _t.dot(n);
  }
  // gira a cadeia em torno do eixo raiz→extremidade: a extremidade (mão/tornozelo) não sai do lugar
  // retornam a fração da correção pedida que foi aplicada (0 = não moveu)
  _swivel(rootName, endName, p, n, depth, chain) {
    if (depth <= 0) return 0;
    const b = this.rig.bones, root = b[rootName], end = b[endName];
    const A = root.getWorldPosition(_a), E = end.getWorldPosition(_b);
    _ax.subVectors(E, A); const L = _ax.length(); if (L < 1e-4) return 0; _ax.divideScalar(L);
    _rp.subVectors(p, A); _rp.addScaledVector(_ax, -_rp.dot(_ax)); const rl = _rp.length(); if (rl < 0.02) return 0;
    _t.crossVectors(_ax, _rp).divideScalar(rl);
    const eff = _t.dot(n); if (Math.abs(eff) < 0.05) return 0;
    const need = depth / (rl * eff), ang = this._budget(chain, need); if (!ang) return 0;
    const endQ = end.getWorldQuaternion(_q3);
    _q1.setFromAxisAngle(_ax, ang).multiply(root.getWorldQuaternion(_q2));
    setWorldQuat(root, _q1); root.updateWorldMatrix(false, true);
    setWorldQuat(end, endQ); end.updateWorldMatrix(false, true);
    return Math.min(1, Math.abs(ang / need));
  }
  // gira o membro inteiro na articulação-raiz para afastar o ponto p ao longo de n
  _rotateAt(rootName, p, n, depth, chain) {
    if (depth <= 0) return 0;
    const root = this.rig.bones[rootName];
    const A = root.getWorldPosition(_a);
    _rp.subVectors(p, A); _ax.crossVectors(_rp, n); const sl = _ax.length(); if (sl < 0.02) return 0; _ax.divideScalar(sl);
    const need = depth / sl, ang = this._budget(chain, need); if (!ang) return 0;
    _q1.setFromAxisAngle(_ax, ang).multiply(root.getWorldQuaternion(_q2));
    setWorldQuat(root, _q1); root.updateWorldMatrix(false, true);
    return Math.min(1, Math.abs(ang / need));
  }

  // ===== visualização das caixas de colisão (cápsulas) =====
  setDebug(scene, on) {
    if (!on) { if (this._dbg) { this._dbg.parent?.remove(this._dbg); this._dbg = null; } return; }
    if (this._dbg) return;
    const g = this._dbg = new THREE.Group(); g.name = 'selfcollide_debug'; g.renderOrder = 999;
    const mat = (c) => new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.55, depthTest: false });
    this._dbgMats = { body: mat(0x37ff8b), weapon: mat(0x4fc3ff), hit: mat(0xff3b3b) };
    const all = [...this.segs, ...this.weapons.values()];
    for (const s of all) for (const c of s.caps) {
      const len = c.a.distanceTo(c.b);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(c.r, Math.max(len, 0.001), 3, 10), s.kind === 'weapon' ? this._dbgMats.weapon : this._dbgMats.body);
      m.userData.cap = c; m.userData.seg = s; c.dbg = m; g.add(m);
    }
    scene.add(g);
  }
  updateDebug() {
    if (!this._dbg) return;
    for (const s of this.weapons.values()) if (![...this._dbg.children].some((m) => m.userData.seg === s)) { this.setDebug(null, false); return; }
    this.rig.root.updateMatrixWorld(true);
    this.updateAll();
    const up = new V3(0, 1, 0), d = new V3();
    const hot = new Set();
    const c = { depth: 0, n: new V3(), pA: new V3(), pB: new V3() };
    for (const [A, B] of this._pairs()) if (this.contact(A, B, c) && c.depth > this.skin) { hot.add(A); hot.add(B); }
    for (const m of this._dbg.children) {
      const cap = m.userData.cap; m.position.addVectors(cap.wa, cap.wb).multiplyScalar(0.5);
      d.subVectors(cap.wb, cap.wa); if (d.lengthSq() > 1e-10) m.quaternion.setFromUnitVectors(up, d.normalize());
      else m.quaternion.copy(m.userData.seg.ref.getWorldQuaternion(_q1));
      m.material = hot.has(m.userData.seg) ? this._dbgMats.hit : m.userData.seg.kind === 'weapon' ? this._dbgMats.weapon : this._dbgMats.body;
    }
  }
}
