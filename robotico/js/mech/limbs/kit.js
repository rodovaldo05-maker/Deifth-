// Kit de montagem modular por membro (Vanguard v2 e próximos chassis).
// - Primitivas facetadas: placas planas com chanfro reto (slab), volumes de seção retangular chanfrada
//   (blk), cascas de facetas retas em torno do eixo do membro (shell), cunhas (wedge).
// - Montagem em coordenadas LOCAIS do osso (o membro não depende da posição absoluta no corpo, então
//   pode ser reaproveitado em outro chassi ou trocado): K.s(nome_L, osso_L, mat, geo, [x,y,z], rot)
//   cria a peça esquerda e o gêmeo espelhado do lado direito; K.p cria peça única.
// - Cada peça fica registrada em rig.parts com osso, grupo de condição e segmento (ombro, braço,
//   antebraço, mão, coxa, canela, pé, cabeça, tórax, abdômen, pelve) — base para dano, arrancar
//   pedaços e troca de membros (ver rig.detachSegment / rig.setDamage).
import * as THREE from 'three';
import * as H from '../../render/hs.js';
import * as G from '../../render/geo.js';
import { Piston, MidPlate, DrivenPlate, Cable } from '../mechanisms.js';
import { V3 } from '../../core/math.js';

const PI = Math.PI;
const AX = new V3(1, 0, 0);
export const flip = (n) => n.replace(/_L(\b|_)/, '_R$1');

// ---------------------------------------------------------------------------------------------
// primitivas
// ---------------------------------------------------------------------------------------------
function flatGeo(pos) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}
// triângulo orientado para fora de um ponto de referência
function tri(pos, a, b, c, ref) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * nx + ny * ny + nz * nz < 1e-16) return;
  const cx = (a[0] + b[0] + c[0]) / 3 - ref[0], cy = (a[1] + b[1] + c[1]) / 3 - ref[1], cz = (a[2] + b[2] + c[2]) / 3 - ref[2];
  if (nx * cx + ny * cy + nz * cz < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
}
// Volume de seções retangulares chanfradas ao longo de Y, faces planas (sem suavização).
// sec: { y, w | [w+X, w-X], d | [frente, trás], c (fração do chanfro), x, z }; o.cap = chanfro das tampas (m)
export function blk(secs, o = {}) {
  const S = secs.map((s) => {
    const wl = Array.isArray(s.w) ? s.w[0] : s.w, wr = Array.isArray(s.w) ? s.w[1] : s.w;
    const df = Array.isArray(s.d) ? s.d[0] : s.d, db = Array.isArray(s.d) ? s.d[1] : s.d;
    return { y: s.y, x: s.x ?? 0, z: s.z ?? 0, wl, wr, df, db, c: (s.c ?? o.c ?? 0.3) * Math.min(wl, wr, df, db) };
  });
  const ring = (s, k = 0) => {
    const { x, z, c } = s, wl = s.wl - k, wr = s.wr - k, df = s.df - k, db = s.db - k, y = s.y;
    return [[x + wl - c, y, z + df], [x + wl, y, z + df - c], [x + wl, y, z - db + c], [x + wl - c, y, z - db],
      [x - wr + c, y, z - db], [x - wr, y, z - db + c], [x - wr, y, z + df - c], [x - wr + c, y, z + df]];
  };
  const pos = [];
  const rings = S.map((s) => ring(s));
  for (let k = 0; k < S.length - 1; k++) {
    const A = rings[k], B = rings[k + 1], ref = [(S[k].x + S[k + 1].x) / 2, (S[k].y + S[k + 1].y) / 2, (S[k].z + S[k + 1].z) / 2];
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; tri(pos, A[i], A[j], B[j], ref); tri(pos, A[i], B[j], B[i], ref); }
  }
  const capC = o.cap ?? 0.008;
  const cap = (s, dir) => {
    const inner = ring({ ...s, y: s.y + dir * capC, c: Math.max(0, s.c - capC * 0.4) }, capC);
    const outer = rings[S.indexOf(s)], ctr = [s.x, s.y + dir * capC, s.z], ref = [s.x, s.y - dir * 0.5, s.z];
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; tri(pos, outer[i], outer[j], inner[j], ref); tri(pos, outer[i], inner[j], inner[i], ref); tri(pos, inner[i], inner[j], ctr, ref); }
  };
  const lo = S[0].y < S[S.length - 1].y ? S[0] : S[S.length - 1], hi = lo === S[0] ? S[S.length - 1] : S[0];
  if (o.capBottom !== false) cap(lo, -1);
  if (o.capTop !== false) cap(hi, 1);
  return flatGeo(pos);
}
// placa plana: contorno 2D (XY, sentido qualquer) extrudado em Z (centrado), chanfro reto c
export function slab(pts, depth = 0.03, c = 0.006, opts = {}) { return G.plate(pts, depth, { bevel: Math.min(c, depth * 0.45), ...opts }); }
// placa retangular plana com cantos chanfrados (cs: chanfro dos cantos [sup.dir, sup.esq, inf.esq, inf.dir])
export function rect(w, h, depth, c = 0.006, cs = 0) {
  const k = Array.isArray(cs) ? cs : [cs, cs, cs, cs], x = w / 2, y = h / 2;
  const P = [[x, y - k[0]], [x - k[0], y], [-x + k[1], y], [-x, y - k[1]], [-x, -y + k[2]], [-x + k[2], -y], [x - k[3], -y], [x, -y + k[3]]];
  return slab(dedupe(P), depth, c);
}
function dedupe(P) { const o = []; for (const p of P) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-5) o.push(p); } if (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-5) o.pop(); return o; }
// casca de facetas retas em torno do eixo vertical do membro (ângulo 0 = frente +Z, positivo para +X)
export function shell(o) {
  const span = Math.abs(H.pw(o.a1, 0.5) - H.pw(o.a0, 0.5));
  return H.wrapPlate({ crown: 0, crease: 0.12, bevel: Math.min((o.thick ?? 0.03) * 0.4, 0.008), nu: o.facets ?? Math.max(2, Math.round(span / 0.45)), nv: o.nv ?? 1, ...o });
}
export const box = (w, h, d, c = 0.006) => H.cbox(w, h, d, c, { crease: 0.3 });
export const wedge = (wb, wt, h, d, c = 0.006) => H.trap(wb, wt, h, d, c, { crease: 0.3 });
export const disc = (r, w, c = 0.005, seg = 12, axis = 'x') => H.disc(r, w, c, seg, axis);
export const ring = (rOut, rIn, w, seg = 12, axis = 'x') => H.lathe([[rIn, -w / 2], [rOut - 0.004, -w / 2], [rOut, -w / 2 + 0.004], [rOut, w / 2 - 0.004], [rOut - 0.004, w / 2], [rIn, w / 2], [rIn, -w / 2]], seg, axis, { crease: 0.4 });
export const stack = H.stack;
export const lathe = H.lathe;

// ---------------------------------------------------------------------------------------------
// contexto de montagem
// ---------------------------------------------------------------------------------------------
export function makeKit(rig) {
  const R = rig.rest;
  const w = (bone, l = [0, 0, 0]) => [R[bone].x + l[0], R[bone].y + l[1], R[bone].z + l[2]];
  const centerOf = (geo) => { geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new V3()); geo.translate(-c.x, -c.y, -c.z); return [c.x, c.y, c.z]; };
  const K = {
    rig, R, w, PI,
    // peça única (local ao osso)
    p: (name, bone, mat, geo, l, rot, o = {}) => rig.part(name, bone, mat, geo, w(bone, l), rot, o),
    // peça simétrica: autorada no lado esquerdo (+X), espelhada para o direito
    s: (name, bone, mat, geo, l, rot, o = {}) => rig.part(name, bone, mat, geo, w(bone, l), rot, { ...o, sym: true }),
    c: (parent, name, mat, geo, pos = [0, 0, 0], rot = null, o = {}) => rig.child(parent, name, mat, geo, pos, rot, o),
    // geometria já em coordenadas locais do osso: recentraliza (pivô no centro da peça)
    sa: (name, bone, mat, geo, o = {}) => rig.part(name, bone, mat, geo, w(bone, centerOf(geo)), null, { ...o, sym: true }),
    pa: (name, bone, mat, geo, o = {}) => rig.part(name, bone, mat, geo, w(bone, centerOf(geo)), null, o),
    // fenda luminosa plana com moldura escura (filha de uma peça)
    glow(parent, name, gw, gh, pos, rot = [0, 0, 0]) {
      K.c(parent, name + '_moldura', 'dark', box(gw + 0.012, gh + 0.012, 0.006, 0.002), pos, rot);
      K.c(parent, name, 'emis', box(gw, gh, 0.008, 0.002), [pos[0], pos[1], pos[2] + 0.002], rot, { shadow: false });
    },
    bolt(parent, name, pos, rot = [PI / 2, 0, 0], r = 0.0065) { return K.c(parent, name, 'chrome', H.bolt(r, 0.006), pos, rot, { shadow: false }); },
    bolts(parent, name, pts, rot, r) { pts.forEach((p, i) => K.bolt(parent, `${name}_${i}`, p, rot, r)); },
    // grade de ventilação: moldura + lamelas
    vent(parent, name, vw, vh, n, pos, rot = [0, 0, 0], lit = false) {
      const f = K.c(parent, name, 'dark', box(vw, vh, 0.01, 0.002), pos, rot);
      for (let i = 0; i < n; i++) K.c(f, `${name}_lamela${i}`, lit ? 'emis' : 'gray', box(vw * 0.86, vh / n * 0.45, 0.008, 0.0015), [0, -vh / 2 + (i + 0.5) * vh / n, 0.004], [-0.35, 0, 0], { shadow: false });
      return f;
    },
    // pistão hidráulico entre dois ossos (offsets locais em cada osso); lado esquerdo + espelho
    piston(name, A, offA, B, offB, r, opts = {}) {
      for (const s of [1, -1]) {
        const a = s > 0 ? A : flip(A), b = s > 0 ? B : flip(B);
        const p = new Piston(rig, a, new V3(offA[0] * s, offA[1], offA[2]), b, new V3(offB[0] * s, offB[1], offB[2]), r, rig.mats, opts);
        rig.pistons.push(p);
        const g = rig.groupOfBone(a);
        rig.parts.push({ name: (s > 0 ? name : flip(name)) + '_carcaca', bone: a, group: g, seg: rig.segOf(a), mesh: p.housing, mat: 'struct' });
        rig.parts.push({ name: (s > 0 ? name : flip(name)) + '_haste', bone: b, group: g, seg: rig.segOf(b), mesh: p.rod, mat: 'chrome' });
        if (opts.center) break;
      }
    },
    cable(name, A, offA, B, offB, r, segs = 6, slack = 1.1) {
      for (const s of [1, -1]) {
        const a = s > 0 ? A : flip(A), b = s > 0 ? B : flip(B);
        const c = new Cable(rig, a, new V3(offA[0] * s, offA[1], offA[2]), b, new V3(offB[0] * s, offB[1], offB[2]), r, rig.mats.dark, segs, slack);
        rig.mechs.push(c);
        for (const m of c.segs) rig.parts.push({ name: (s > 0 ? name : flip(name)), bone: a, group: rig.groupOfBone(a), seg: rig.segOf(a), mesh: m, mat: 'dark' });
      }
    },
    // placa intermediária entre dois ossos (segue a média das rotações): build recebe P(nome, mat, geo, localJ, rot)
    mid(name, A, B, t, J, build) {
      for (const s of [1, -1]) {
        const g = rig.jointGroup(name + (s > 0 ? '_L' : '_R'), s);
        const S = s > 0 ? (n) => n : flip;
        rig.mechs.push(new MidPlate(rig, S(A), S(B), t, g, S(J)));
        build((nm, mat, geo, l, rot, o = {}) => rig.part(s > 0 ? nm : flip(nm), S(J), mat, geo, l || centerOf(geo), rot, { ...o, parent: g, group: rig.groupOfBone(S(J)) }));
      }
    },
    // placa em dobradiça acionada pelo ângulo de outro osso: pivô local ao osso; P recebe posição relativa ao pivô
    driven(name, bone, pivotL, src, hinge, gain, min, max, build) {
      for (const s of [1, -1]) {
        const parent = s > 0 ? rig.bones[bone] : rig.mirrorNode(bone);
        const pv = new THREE.Object3D(); pv.name = name + (s > 0 ? '_L' : '_R');
        pv.position.set(pivotL[0], pivotL[1], pivotL[2]); parent.add(pv);
        rig.mechs.push(new DrivenPlate(pv, rig.bones[s > 0 ? src : flip(src)], AX, hinge, gain, min, max));
        build((nm, mat, geo, l, rot, o = {}) => rig.part(s > 0 ? nm : flip(nm), bone, mat, geo, l, rot, { ...o, parent: pv, group: o.group || 'torso' }));
      }
    },
  };
  return K;
}
