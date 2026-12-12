// Emissores dos cinco núcleos (formas provisórias a partir do texto do guia; aguardando folha de sprites).
// A forma identifica o núcleo independentemente do chassis; a cor tinge circuitos e efeitos.
import * as THREE from 'three';
import * as G from '../render/geo.js';
import { glowMaterial } from '../render/materials.js';

export function buildCoreEmitter(core, scale = 1, mats) {
  const group = new THREE.Group();
  const col = new THREE.Color(core.color);
  const emis = new THREE.MeshStandardMaterial({ color: 0x110500, emissive: col, emissiveIntensity: 4.5, roughness: 0.3, metalness: 0.2 });
  const frame = mats ? mats.joint : new THREE.MeshStandardMaterial({ color: 0x3b3e44, roughness: 0.32, metalness: 0.92 });
  const dark = mats ? mats.dark : new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7, metalness: 0.4 });
  const spin = [];
  const s = scale;
  const add = (geo, mat, parent = group) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  if (core.shape === 'circle') {
    add(G.ringDisc(0.085 * s, 0.07 * s, 0.03 * s), frame);
    const r1 = add(G.ringDisc(0.066 * s, 0.056 * s, 0.02 * s), emis); spin.push([r1, 1.2]);
    const ch = new THREE.Group(); group.add(ch); spin.push([ch, -0.6]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const m = add(G.bevelBox(0.014 * s, 0.022 * s, 0.022 * s, 0.003), dark, ch); m.position.set(Math.cos(a) * 0.047 * s, Math.sin(a) * 0.047 * s, 0.004 * s); m.rotation.z = a; }
    add(G.ringDisc(0.036 * s, 0.026 * s, 0.024 * s), emis);
    const c = add(G.cyl(0.024 * s, 0.024 * s, 0.03 * s, 20), emis); c.rotation.x = Math.PI / 2;
  } else if (core.shape === 'hex') {
    const f = add(G.ngon(6, 0.088 * s, 0.03 * s, Math.PI / 6), frame);
    const r = add(G.ngon(6, 0.07 * s, 0.034 * s, Math.PI / 6), dark);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const m = add(G.ngon(6, 0.016 * s, 0.03 * s), emis); m.position.set(Math.cos(a) * 0.046 * s, Math.sin(a) * 0.046 * s, 0.01 * s); }
    const cr = add(new THREE.OctahedronGeometry(0.028 * s, 0), emis); cr.position.z = 0.025 * s; cr.scale.set(0.8, 1.3, 0.8); spin.push([cr, 0.8, 'y']);
  } else if (core.shape === 'diamond') {
    add(G.ngon(4, 0.095 * s, 0.03 * s, 0), frame);
    add(G.ngon(4, 0.075 * s, 0.034 * s, 0), dark);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; const m = add(G.bevelBox(0.05 * s, 0.01 * s, 0.012 * s, 0.002), emis); m.position.set(Math.cos(a) * 0.04 * s, Math.sin(a) * 0.04 * s, 0.018 * s); m.rotation.z = a; }
    const c = add(G.ngon(4, 0.03 * s, 0.04 * s, 0), emis); spin.push([c, 0, 'z']);
  } else if (core.shape === 'cube') {
    add(G.bevelBox(0.15 * s, 0.15 * s, 0.03 * s, 0.006), frame);
    for (let i = 0; i < 4; i++) { const m = add(G.bevelBox(0.055 * s, 0.055 * s, 0.03 * s, 0.004), i % 3 === 0 ? emis : dark); m.position.set((i % 2 ? 1 : -1) * 0.033 * s, (i < 2 ? 1 : -1) * 0.033 * s, 0.012 * s); }
    const c = add(G.bevelBox(0.04 * s, 0.04 * s, 0.04 * s, 0.004), emis); c.position.z = 0.025 * s; spin.push([c, 0.5, 'z']);
  } else { // pyramid
    add(G.ngon(3, 0.1 * s, 0.03 * s, Math.PI / 2), frame);
    add(G.ngon(3, 0.075 * s, 0.034 * s, Math.PI / 2), dark);
    const c = add(new THREE.TetrahedronGeometry(0.03 * s, 0), emis); c.position.z = 0.04 * s; spin.push([c, 1.5, 'y']);
    const ring = add(G.torus(0.045 * s, 0.003 * s, 24, 4), glowMaterial(core.color2, 0.8)); ring.position.z = 0.04 * s; spin.push([ring, 2, 'x']);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  let t = 0, power = 1;
  return {
    group, emis,
    update(dt, p = 1, boost = 0) {
      t += dt; power = p;
      for (const [m, sp, ax] of spin) m.rotation[ax || 'z'] += sp * dt * (1 + boost * 4);
      emis.emissiveIntensity = (3.2 + Math.sin(t * (2 + boost * 6)) * 0.7 + boost * 3) * power;
    },
  };
}
