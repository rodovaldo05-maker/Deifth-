// Recuperação contextual (BÍBLIA cap. 05 e matriz de locomoção): leitura do terreno no início da queda,
// teste de resistência de cada apoio, âncoras de contato presas à superfície e variantes de rampa,
// escada, destroços, perna danificada e ausência de apoio (rastejar e replanejar).
import { V3, clamp } from '../core/math.js';

const DOWN = new V3(0, -1, 0);
const IGN = (c) => c.tag === 'actor' || c.tag === 'boss';
const _o = new V3(), _p = new V3(), _q = new V3();
export const G = 9.81;

// chão real sob (x, z), procurando a partir de yTop
export function groundHit(world, x, z, yTop, maxD = 3.6) {
  const h = world.raycast(_o.set(x, yTop, z), DOWN, maxD, { ignore: IGN });
  return h ? { point: h.point.clone(), normal: h.normal.clone(), collider: h.collider } : null;
}

// um apoio aguenta a carga? material (support em N) e corpo solto leve (escorrega/tomba sob o peso)
export function supportOk(c, load) {
  if (!c) return { ok: false, why: 'vazio' };
  if (c.material && c.material.support < load) return { ok: false, why: 'fragil' };
  if (c.body && c.body.mass < 600) return { ok: false, why: 'solto' };
  return { ok: true };
}

// procura um ponto de apoio firme e plano perto do ponto desejado. fwd/left horizontais do corpo.
// Testa o desejado e dois anéis (0,13 e 0,26 m); rejeita bordas de degrau (piso inclinado entre amostras),
// superfícies íngremes, pontos fora do alcance do ombro/quadril e apoios que não sustentam a carga.
const RING = [0, 0.13, 0.26];
export function planSupport(world, desired, yTop, load, fwd, left, opts = {}) {
  let rejected = null;
  for (const r of RING) {
    const n = r === 0 ? 1 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = desired.x + (Math.cos(a) * fwd.x + Math.sin(a) * left.x) * r, z = desired.z + (Math.cos(a) * fwd.z + Math.sin(a) * left.z) * r;
      const h = groundHit(world, x, z, yTop);
      if (!h) continue;
      if (h.normal.y < (opts.minNy ?? 0.78)) continue;
      if (opts.from && h.point.distanceTo(opts.from) > opts.reach) continue;   // fora do alcance do membro
      // piso: duas amostras de 7 cm para frente/trás; diferença > 4 cm = borda de degrau
      const hf = groundHit(world, x + fwd.x * 0.07, z + fwd.z * 0.07, yTop), hb = groundHit(world, x - fwd.x * 0.07, z - fwd.z * 0.07, yTop);
      const slopeTol = 0.07 * Math.tan(Math.acos(clamp(h.normal.y, -1, 1))) + 0.04;
      if (!hf || !hb || Math.abs(hf.point.y - h.point.y) > slopeTol || Math.abs(hb.point.y - h.point.y) > slopeTol) continue;
      const s = supportOk(h.collider, load);
      if (!s.ok) { if (!rejected) rejected = { point: h.point, collider: h.collider, why: s.why }; continue; }
      return { point: h.point, normal: h.normal, collider: h.collider, shift: r, rejected };
    }
  }
  return { point: null, rejected };
}

// leitura do contexto: inclinação, degraus, destroços, danos e apoio disponível
export function readContext(world, origin, yaw, L, opts = {}) {
  const fwd = new V3(Math.sin(yaw), 0, Math.cos(yaw)), left = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
  const yTop = origin.y + 1.4;
  const probes = [[0, 0], [0.32, 0.5], [-0.32, 0.5], [0.18, -0.6], [-0.18, -0.6], [0, 0.3], [0, -0.3]];
  const hs = [];
  let nAvg = new V3(), debris = 0;
  for (const [x, z] of probes) {
    const px = origin.x + (left.x * x + fwd.x * z) * L, pz = origin.z + (left.z * x + fwd.z * z) * L;
    const h = groundHit(world, px, pz, yTop);
    if (!h) continue;
    hs.push(h); nAvg.add(h.normal);
    if (h.collider.matName === 'debris' || h.collider.body) debris++;
  }
  nAvg = hs.length ? nAvg.normalize() : new V3(0, 1, 0);
  const ys = hs.map((h) => h.point.y);
  const spread = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  const flatNormals = hs.filter((h) => h.normal.y > 0.97).length;
  // degraus: níveis planos distintos; os pontos elevados também precisam ser planos (beira de rampa não é escada)
  const yMin = ys.length ? Math.min(...ys) : 0;
  const high = hs.filter((h) => h.point.y > yMin + 0.12);
  const highFlat = high.length >= 1 && high.every((h) => h.normal.y > 0.97);
  const slope = Math.acos(clamp(nAvg.y, -1, 1));
  let kind = 'chao';
  if (spread > 0.15 && highFlat && flatNormals >= hs.length - 1 && hs.length >= 4) kind = 'escada';
  else if (slope > 8 * Math.PI / 180) kind = 'rampa';
  if (debris >= 2) kind = 'destrocos';
  // subida da rampa no plano (direção oposta à componente horizontal da normal)
  const uphill = new V3(-nAvg.x, 0, -nAvg.z); if (uphill.lengthSq() > 1e-6) uphill.normalize();
  const friction = hs.length ? Math.min(...hs.map((h) => (h.collider.material ? h.collider.material.friction : 0.7))) : 0.7;
  return { kind, slope, normal: nAvg, uphill, spread, friction, fwd, left, legDamaged: opts.legDamaged || null };
}
