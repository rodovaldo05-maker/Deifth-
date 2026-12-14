// Relevo do mapa do Titã (ref_mapa_invokar_v1): rochas em estratos — paredões quase verticais separados
// por saliências (camadas de basalto), contrafortes verticais, topo plano (mesa) ou em ponta (agulha).
// A malha é montada indexada e o deslocamento é calculado por vértice compartilhado, então não abre
// frestas entre faces (as faixas claras das rochas antigas eram o céu visto por essas frestas).
import * as THREE from 'three';
import { rng } from '../core/math.js';

const TAU = Math.PI * 2;

// o: x, z, y0 (base visível), R (raio da base), H (altura acima de y0), top (raio do topo / R),
//    bands (camadas), segs, peak (ponta da agulha, fração de H; 0 = mesa), lean [lx, lz] (inclinação no topo, m),
//    rough (bojos), ridge (contrafortes), skirt (quanto afunda abaixo de y0), squash (achatamento em z), rot, seed
export function rockForm(o) {
  const R = o.R ?? 10, H = o.H ?? 20, top = o.top ?? 0.55, bands = o.bands ?? 4, segs = o.segs ?? 20;
  const y0 = o.y0 ?? 0, skirt = o.skirt ?? 6, peak = o.peak ?? 0, rough = o.rough ?? 0.14, ridge = o.ridge ?? 0.16;
  const squash = o.squash ?? 1, rot = o.rot ?? 0, lean = o.lean ?? [0, 0];
  const rnd = rng(o.seed ?? 1);
  // harmônicos angulares inteiros (fecham a volta sem costura); a fase deriva com a altura
  const bulge = [], ribs = [];
  for (let j = 0; j < 4; j++) bulge.push({ f: 1 + j + Math.floor(rnd() * 3), p: rnd() * TAU, a: (0.6 + rnd() * 0.8) / (j + 1), d: (rnd() - 0.5) * 2.5 });
  for (let j = 0; j < 3; j++) ribs.push({ f: 5 + Math.floor(rnd() * 7) + j * 3, p: rnd() * TAU, a: (0.6 + rnd() * 0.6) / (j + 1) });
  const ribMean = ribs.reduce((s, b) => s + b.a * 0.53, 0);
  // perfil (altura relativa, raio relativo): saia, paredes e saliências por camada, topo.
  // Camadas com alturas sorteadas; cada uma com centro deslocado e saliência que some em parte da volta
  const prof = (t) => 1 - (1 - top) * Math.pow(t, 0.85);
  const cuts = [0]; { let acc = 0; const w = []; for (let k = 0; k < bands; k++) { w.push(0.6 + rnd() * 0.8); acc += w[k]; } let c = 0; for (let k = 0; k < bands; k++) { c += w[k] / acc; cuts.push(c); } }
  const pts = [[-skirt / H, 1.12, 0, 0, null], [0, 1, 0, 0, null]];
  let sx = 0, sz = 0;
  for (let k = 0; k < bands; k++) {
    const t0 = cuts[k], t1 = cuts[k + 1], f0 = prof(t0), f1 = prof(t1) * (1 + (rnd() - 0.5) * 0.1);
    const nx = sx + (rnd() - 0.5) * 0.12 * (1 - t1 * 0.5), nz = sz + (rnd() - 0.5) * 0.12 * (1 - t1 * 0.5);
    const ledge = { f: 1 + Math.floor(rnd() * 3), p: rnd() * TAU, bias: 0.35 + rnd() * 0.4 };
    pts.push([t0 + 0.04 * (t1 - t0), f0 + (f1 - f0) * 0.8, nx, nz, ledge]);   // saliência (parcial)
    pts.push([t1 - 0.01, f1 * 1.03, nx, nz, null]);                            // paredão
    sx = nx; sz = nz;
  }
  if (peak > 0) pts.push([1 + peak * 0.45, prof(1) * 0.5, sx, sz, null], [1 + peak, 0, sx, sz, null]);
  else pts.push([1.005, prof(1) * 0.86, sx, sz, null], [1.012, 0, sx, sz, null]);
  // camadas inclinadas (mergulho do estrato)
  const dip = (rnd() - 0.5) * 0.3, dipA = rnd() * TAU;
  // vértices
  const pos = [], ring = segs, rings = pts.length;
  const jit = new Float32Array(rings * ring); for (let i = 0; i < jit.length; i++) jit[i] = rnd() - 0.5;
  const ca = Math.cos(rot), sa = Math.sin(rot);
  for (let i = 0; i < rings; i++) {
    const [t, f, cx, cz, led] = pts[i], tt = Math.max(0, t), y = y0 + t * H;
    const ox = lean[0] * tt * tt + cx * R, oz = lean[1] * tt * tt + cz * R;
    if (f === 0) { pos.push(o.x + ox * ca + oz * sa, y, o.z - ox * sa + oz * ca); continue; }
    const fPrev = pts[i - 1] ? pts[i - 1][1] : f;
    for (let s = 0; s < ring; s++) {
      const a = s / ring * TAU;
      let n = 0; for (const b of bulge) n += b.a * Math.sin(b.f * a + b.p + b.d * tt);
      let rb = 0; for (const b of ribs) rb += b.a * Math.pow(1 - Math.abs(Math.sin(b.f * a * 0.5 + b.p)), 2);
      // saliência parcial: em parte da volta o paredão continua sem degrau
      let ff = f;
      if (led) { const m = Math.min(1, Math.max(0, led.bias + Math.sin(led.f * a + led.p) * 0.75)); ff = fPrev + (f - fPrev) * m; }
      const rr = R * ff * (1 + rough * n * 0.5 + ridge * (rb - ribMean) + jit[i * ring + s] * 0.05);
      const lx = Math.sin(a) * rr + ox, lz = Math.cos(a) * rr * squash + oz;
      const dy = t > 0 && t <= 1 ? Math.cos(a - dipA) * dip * R * ff : 0;
      pos.push(o.x + lx * ca + lz * sa, y + dy + jit[i * ring + s] * H * 0.006, o.z - lx * sa + lz * ca);
    }
  }
  // índices (o anel de ponta é um único vértice)
  const idx = [], start = []; let v = 0;
  for (let i = 0; i < rings; i++) { start.push(v); v += pts[i][1] === 0 ? 1 : ring; }
  for (let i = 0; i < rings - 1; i++) {
    const A = start[i], B = start[i + 1], apex = pts[i + 1][1] === 0;
    for (let s = 0; s < ring; s++) {
      const s1 = (s + 1) % ring;
      if (apex) idx.push(A + s, A + s1, B);
      else idx.push(A + s, A + s1, B + s1, A + s, B + s1, B + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (o.smooth) {      // longe: malha indexada lisa (6× menos vértices), mesclada à parte
    g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  }
  const flat = g.toNonIndexed(); flat.computeVertexNormals();      // facetado (rocha quebrada), sem frestas
  flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
  return flat;
}

// raio do topo de uma forma (para pôr cachoeiras na borda)
export const topRadius = (o) => (o.R ?? 10) * (o.top ?? 0.55);

// textura de névoa (mancha radial suave)
export function mistTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
