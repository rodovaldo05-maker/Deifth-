// Armas do jogador a partir de ref_arsenal_v1, peça por peça (cada peça é uma malha própria).
// Referencial local: origem no ponto de empunhadura da mão direita, +Z = frente (cano/lâmina),
// +Y = cima (dorso da lâmina / topo da arma), +X = esquerda. rws = orientação da arma no espaço da mão.
// Mecanismos: emissor giratório da lâmina; ferrolho e alimentação do fuzil; câmara, bobinas, aletas
// de ventilação e carga do canhão. Travas de encaixe para quando a arma está guardada.
import * as THREE from 'three';
import * as H from '../render/hs.js';
import { hardSurface } from '../render/materials.js';
import { V3, Q, clamp, lerp, damp } from '../core/math.js';

const PI = Math.PI;
const _mats = {};
function weaponMats(emisColor) {
  const key = emisColor.toString(16);
  if (_mats[key]) return _mats[key];
  const paint = (c, r = 0.32) => hardSurface({ color: c, roughness: r, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.2 }, { physical: true, lines: 0, bump: 0.003, grime: 0.12, scale: 2 });
  const m = {
    main: paint(0xe4e6ea),
    sec: paint(0xb8141f),
    blade: new THREE.MeshPhysicalMaterial({ color: 0x6a6f78, roughness: 0.26, metalness: 0.85, clearcoat: 0.5, clearcoatRoughness: 0.1 }),
    struct: hardSurface({ color: 0x25282e, roughness: 0.42, metalness: 0.8 }, { lines: 0.4, scale: 5, bump: 0.005, grime: 0.2 }),
    gray: hardSurface({ color: 0x6e737c, roughness: 0.35, metalness: 0.7 }, { lines: 0.2, scale: 4, bump: 0.004, grime: 0.15 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.12, metalness: 1 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.85, metalness: 0.05 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0b10, roughness: 0.05, metalness: 0.5, clearcoat: 1 }),
    emis: new THREE.MeshStandardMaterial({ color: 0x150404, emissive: emisColor, emissiveIntensity: 3.6, roughness: 0.35, metalness: 0.1 }),
    edge: new THREE.MeshStandardMaterial({ color: 0x200404, emissive: emisColor, emissiveIntensity: 5.5, roughness: 0.3, metalness: 0.1, toneMapped: true }),
  };
  _mats[key] = m;
  return m;
}

class WeaponBuilder {
  constructor(def, emis) {
    this.def = def; this.m = weaponMats(emis);
    this.group = new THREE.Group(); this.group.name = 'arma_' + def.id;
    this.parts = [];
  }
  add(name, mat, geo, pos = [0, 0, 0], rot = null, parent = this.group, o = {}) {
    const mesh = new THREE.Mesh(geo, typeof mat === 'string' ? this.m[mat] : mat);
    mesh.name = name; if (pos) mesh.position.set(...pos);
    if (rot) { mesh.rotation.order = o.order || 'YXZ'; mesh.rotation.set(...rot); }
    mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true;
    parent.add(mesh); this.parts.push(mesh);
    return mesh;
  }
  node(name, pos = [0, 0, 0], parent = this.group) { const o = new THREE.Object3D(); o.name = name; o.position.set(...pos); parent.add(o); return o; }
}
// caixa chanfrada ao longo de Z (comprimento), centrada em z0..z1
const zbox = (w, h, z0, z1, c = 0.006) => H.cbox(w, h, z1 - z0, c).translate(0, 0, (z0 + z1) / 2);

// ------------------------------------------------------------------------------------------------
// LÂMINA VÓRTEX — lâmina longa curva, fio luminoso vermelho, emissor circular no guarda-mão
// ------------------------------------------------------------------------------------------------
function buildLamina(def) {
  const W = new WeaponBuilder(def, 0xff2418);
  const L = 0.98; // comprimento da lâmina
  // cabo
  W.add('cabo', 'struct', H.disc(0.021, 0.2, 0.004, 14, 'z'), [0, 0, -0.01]);
  for (let i = 0; i < 4; i++) W.add('cabo_anel_' + i, 'gray', H.disc(0.024, 0.012, 0.003, 14, 'z'), [0, 0, -0.085 + i * 0.05]);
  const pom = W.add('pomo', 'main', H.lathe([[0, -0.03], [0.022, -0.03], [0.03, -0.018], [0.03, 0.01], [0.024, 0.02], [0, 0.02]], 10, 'z'), [0, 0, -0.135]);
  W.add('pomo_luz', 'emis', H.lathe([[0.026, 0], [0.031, 0], [0.031, 0.006], [0.026, 0.006]], 20, 'z'), [0, 0, -0.14], null, W.group, { shadow: false });
  W.add('pomo_ponta', 'sec', H.lathe([[0, -0.02], [0.016, -0.02], [0.02, 0], [0, 0.004]], 8, 'z'), [0, 0, -0.17]);
  // guarda / emissor
  const guard = W.add('guarda', 'main', H.cbox(0.05, 0.12, 0.09, 0.012), [0, 0.005, 0.135]);
  W.add('guarda_base', 'struct', H.cbox(0.056, 0.085, 0.05, 0.008), [0, -0.005, 0.105]);
  W.add('guarda_dente_sup', 'sec', H.trap(0.03, 0.012, 0.05, 0.035, 0.004), [0, 0.085, 0.14], [0, 0, 0]);
  W.add('guarda_dente_inf', 'struct', H.trap(0.012, 0.03, 0.04, 0.03, 0.004), [0, -0.07, 0.13]);
  const spin = new THREE.Group(); spin.position.set(0, 0.005, 0.135); W.group.add(spin);
  for (const s of [1, -1]) {
    W.add('emissor_moldura_' + (s > 0 ? 'e' : 'd'), 'struct', H.disc(0.042, 0.01, 0.003, 28, 'x'), [s * 0.028, 0.005, 0.135]);
    W.add('emissor_anel_' + (s > 0 ? 'e' : 'd'), 'emis', H.lathe([[0.024, 0], [0.034, 0], [0.034, 0.004], [0.024, 0.004]], 32, 'x'), [s * 0.033, 0.005, 0.135], null, W.group, { shadow: false });
    W.add('emissor_centro_' + (s > 0 ? 'e' : 'd'), 'edge', H.disc(0.013, 0.008, 0.003, 20, 'x'), [s * 0.034, 0.005, 0.135], null, W.group, { shadow: false });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; W.add(`emissor_aleta_${s}_${i}`, 'struct', H.cbox(0.004, 0.012, 0.005, 0.001), [s * 0.036, Math.sin(a) * 0.02, Math.cos(a) * 0.02], [a, 0, 0], spin); }
  }
  // colar da lâmina
  W.add('colar', 'struct', zbox(0.034, 0.07, 0.175, 0.225, 0.006));
  W.add('colar_friso', 'sec', zbox(0.036, 0.016, 0.19, 0.215, 0.003).translate(0, 0.03, 0));
  // lâmina curva: núcleo escuro, dorso branco, fio luminoso
  const curve = (v, s, t) => { v.x += 0.06 * t * t; };
  const blade = H.panel({ y0: 0, y1: L, l: [[0, -0.044], [0.6, -0.04], [0.92, -0.022], [1, 0.012]], r: [[0, 0.042], [0.7, 0.034], [0.93, 0.022], [1, 0.014]], thick: 0.014, bevel: 0.004, nu: 4, nv: 16, crown: 0.002,
    fn: (v, s, t) => { curve(v, s, t); } });
  // painel: x=largura (Y da arma), y=comprimento (Z), z=espessura (X)
  const toBlade = (g, z0, th = 0.014) => { g.translate(0, 0, -th / 2); g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.translate(0, 0, z0); return g; };
  // matriz acima: x' = z (espessura->X), y' = x (largura->Y), z' = y (comprimento->Z); det>0
  const bladeMesh = W.add('lamina', 'blade', toBlade(blade, 0.22));
  const spine = H.panel({ y0: 0.02, y1: L * 0.8, l: [[0, 0.024], [1, 0.016]], r: [[0, 0.042], [1, 0.03]], thick: 0.018, bevel: 0.004, nu: 2, nv: 12, fn: curve });
  W.add('lamina_dorso', 'main', toBlade(spine, 0.22, 0.018));
  const edge = H.panel({ y0: 0.0, y1: L * 0.995, l: [[0, -0.051], [0.6, -0.047], [0.92, -0.028], [1, 0.008]], r: [[0, -0.04], [0.6, -0.037], [0.92, -0.018], [1, 0.012]], thick: 0.008, bevel: 0.002, nu: 2, nv: 16, fn: curve });
  W.add('lamina_fio', 'edge', toBlade(edge, 0.22, 0.008), null, null, W.group, { shadow: false });
  for (const s of [1, -1]) {
    const fuller = H.panel({ y0: 0.06, y1: L * 0.62, l: [[0, -0.006], [1, -0.004]], r: [[0, 0.0], [1, 0.0]], thick: 0.004, bevel: 0.001, nu: 1, nv: 10, fn: curve });
    const g = toBlade(fuller, 0.22, 0.004); g.translate(s * 0.0075, 0, 0);
    W.add('lamina_canal_' + (s > 0 ? 'e' : 'd'), 'emis', g, null, null, W.group, { shadow: false });
  }
  // lâmina num pivô na base: recolhe da ponta à base na recarga (cap. 18.1) e cresce de volta
  const bladeGrp = new THREE.Group(); bladeGrp.name = 'lamina_pivo'; bladeGrp.position.set(0, 0, 0.22); W.group.add(bladeGrp);
  for (const m of [...W.group.children]) if (m.isMesh && /^lamina/.test(m.name)) { bladeGrp.add(m); m.position.z -= 0.22; }
  // pontos de varredura (base e ponta do fio) para detecção de golpe entre ticks
  const base = W.node('lamina_base', [0, 0, 0.24]);
  const tip = W.node('lamina_ponta', [0, 0.06, 0.22 + L]);
  let t = 0, glow = 1;
  return {
    ...W, rws: new Q(), gripL: null, bladeBase: base, bladeTip: tip, length: L + 0.22,
    // movimento: trilha de energia quando ativa, emissor acelera durante golpes
    update(dt, st = {}) {
      t += dt; const act = st.attacking ? 1 : 0;
      const rl = st.reload;
      bladeGrp.scale.z = damp(bladeGrp.scale.z, rl ? Math.max(0.04, rl.ext) : 1, 30, dt);
      spin.rotation.x += dt * (2 + act * 18 + (rl ? rl.glow * 14 : 0));
      // sem cargas: lâmina perde brilho (sem dano residual); recarga energiza em sequência
      const lvl = rl ? rl.glow : st.empty ? 0.25 : 1 + act * 0.8 + (st.boost || 0) * 0.6;
      glow = damp(glow, lvl, 10, dt);
      W.m.edge.emissiveIntensity = 5.5 * glow * (0.92 + Math.sin(t * 23) * 0.08);
      W.m.emis.emissiveIntensity = 3.6 * glow;
    },
  };
}

// ------------------------------------------------------------------------------------------------
// FUZIL PULSO — branco/preto, células laranja, núcleo circular, mira, carregador com células
// ------------------------------------------------------------------------------------------------
function buildFuzil(def) {
  const W = new WeaponBuilder(def, 0xff9a18);
  const y0 = 0.075; // altura do eixo do cano acima da empunhadura
  // receptor
  W.add('receptor', 'main', zbox(0.066, 0.1, -0.1, 0.3, 0.012).translate(0, y0, 0));
  W.add('receptor_inferior', 'struct', zbox(0.058, 0.045, -0.06, 0.24, 0.008).translate(0, y0 - 0.065, 0));
  for (const s of [1, -1]) {
    W.add('receptor_placa_' + (s > 0 ? 'e' : 'd'), 'main', H.cbox(0.012, 0.07, 0.16, 0.005).translate(s * 0.036, y0 + 0.008, 0.02));
    W.add('receptor_friso_' + (s > 0 ? 'e' : 'd'), 'emis', H.cbox(0.004, 0.008, 0.2, 0.0015).translate(s * 0.034, y0 - 0.03, 0.12), null, null, W.group, { shadow: false });
  }
  // núcleo de pulso circular no lado
  for (const s of [1, -1]) {
    W.add('nucleo_moldura_' + (s > 0 ? 'e' : 'd'), 'struct', H.disc(0.04, 0.014, 0.004, 24, 'x'), [s * 0.036, y0, 0.12]);
    W.add('nucleo_anel_' + (s > 0 ? 'e' : 'd'), 'emis', H.lathe([[0.022, 0], [0.032, 0], [0.032, 0.004], [0.022, 0.004]], 28, 'x'), [s * 0.043, y0, 0.12], null, W.group, { shadow: false });
    W.add('nucleo_centro_' + (s > 0 ? 'e' : 'd'), 'edge', H.disc(0.014, 0.008, 0.003, 18, 'x'), [s * 0.044, y0, 0.12], null, W.group, { shadow: false });
  }
  // trilho e mira
  W.add('trilho', 'struct', zbox(0.03, 0.014, -0.06, 0.28, 0.003).translate(0, y0 + 0.058, 0));
  for (let i = 0; i < 8; i++) W.add('trilho_dente_' + i, 'gray', H.cbox(0.032, 0.006, 0.012, 0.0015), [0, y0 + 0.068, -0.04 + i * 0.04]);
  W.add('mira_corpo', 'struct', H.disc(0.024, 0.16, 0.004, 16, 'z'), [0, y0 + 0.105, 0.09]);
  W.add('mira_suporte_a', 'struct', H.cbox(0.02, 0.03, 0.025, 0.004), [0, y0 + 0.08, 0.04]);
  W.add('mira_suporte_b', 'struct', H.cbox(0.02, 0.03, 0.025, 0.004), [0, y0 + 0.08, 0.14]);
  W.add('mira_tampa', 'main', H.cbox(0.05, 0.03, 0.06, 0.008), [0, y0 + 0.108, 0.04]);
  W.add('mira_lente', 'glass', H.disc(0.02, 0.004, 0.001, 16, 'z'), [0, y0 + 0.105, 0.172]);
  W.add('mira_lente_luz', 'emis', H.lathe([[0.016, 0], [0.02, 0], [0.02, 0.003], [0.016, 0.003]], 20, 'z'), [0, y0 + 0.105, 0.174], null, W.group, { shadow: false });
  // guarda-mão com células luminosas
  W.add('guarda_mao', 'struct', zbox(0.06, 0.07, 0.3, 0.66, 0.01).translate(0, y0 - 0.005, 0));
  W.add('guarda_mao_topo', 'main', zbox(0.05, 0.02, 0.3, 0.6, 0.006).translate(0, y0 + 0.04, 0));
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
    W.add(`celula_moldura_${s}_${i}`, 'struct', H.cbox(0.006, 0.03, 0.04, 0.002), [s * 0.031, y0 - 0.005, 0.33 + i * 0.053]);
    W.add(`celula_${s}_${i}`, 'emis', H.cbox(0.004, 0.022, 0.032, 0.0015), [s * 0.0335, y0 - 0.005, 0.33 + i * 0.053], null, W.group, { shadow: false });
  }
  // cano e freio de boca
  W.add('cano', 'gray', H.disc(0.016, 0.16, 0.003, 14, 'z'), [0, y0, 0.73]);
  W.add('freio_boca', 'struct', H.stack([[0.024, 0.015], [0.02, 0.01], [0.025, 0.02], [0.02, 0.01], [0.023, 0.015]], 12, 'z'), [0, y0, 0.81]);
  const muzzle = W.node('boca', [0, y0, 0.85]);
  // coronha esqueletizada
  W.add('coronha_superior', 'main', zbox(0.05, 0.03, -0.42, -0.1, 0.008).translate(0, y0 + 0.02, 0));
  W.add('coronha_inferior', 'main', H.cbox(0.05, 0.026, 0.3, 0.008), [0, y0 - 0.075, -0.27], [-0.25, 0, 0]);
  W.add('coronha_traseira', 'main', H.cbox(0.052, 0.15, 0.04, 0.01), [0, y0 - 0.04, -0.43]);
  W.add('coronha_soleira', 'rubber', H.cbox(0.054, 0.15, 0.015, 0.004), [0, y0 - 0.04, -0.455]);
  W.add('coronha_friso', 'emis', H.cbox(0.054, 0.006, 0.2, 0.002), [0, y0 + 0.002, -0.28], null, W.group, { shadow: false });
  // empunhadura, gatilho, carregador
  W.add('empunhadura', 'struct', H.trap(0.04, 0.05, 0.13, 0.036, 0.007), [0, -0.03, -0.01], [0.32, 0, 0]);
  W.add('empunhadura_placa', 'main', H.cbox(0.04, 0.09, 0.01, 0.004), [0, -0.035, -0.035], [0.32, 0, 0]);
  W.add('guarda_gatilho', 'struct', H.cbox(0.012, 0.01, 0.07, 0.003), [0, y0 - 0.11, 0.04]);
  W.add('gatilho', 'gray', H.cbox(0.008, 0.025, 0.008, 0.002), [0, y0 - 0.095, 0.035], [0.3, 0, 0]);
  const mag = W.add('carregador', 'struct', H.cbox(0.05, 0.16, 0.06, 0.008), [0, y0 - 0.15, 0.14], [0.12, 0, 0]);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) W.add(`carregador_celula_${s}_${i}`, 'emis', H.cbox(0.004, 0.03, 0.035, 0.0015), [s * 0.026, -0.03 - i * 0.042, 0], null, mag, { shadow: false });
  // empunhadura dianteira (mão esquerda)
  W.add('empunhadura_frontal', 'struct', H.cbox(0.035, 0.08, 0.035, 0.006), [0, y0 - 0.075, 0.46]);
  W.add('empunhadura_frontal_base', 'gray', H.cbox(0.045, 0.015, 0.06, 0.004), [0, y0 - 0.042, 0.46]);
  // ferrolho (recua ao disparar) e janela de ejeção
  const bolt = W.add('ferrolho', 'gray', H.cbox(0.014, 0.022, 0.07, 0.003), [-0.036, y0 + 0.03, 0.06]);
  W.add('ferrolho_alavanca', 'struct', H.cbox(0.02, 0.012, 0.012, 0.002), [-0.012, 0, 0.03], null, bolt);
  const gripL = { pos: new V3(0, y0 - 0.075, 0.46), q: new Q().setFromAxisAngle(new V3(1, 0, 0), -PI / 2).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), 0.15)) };
  let boltT = 0, heatGlow = 0, t = 0;
  return {
    ...W, rws: new Q().setFromAxisAngle(new V3(1, 0, 0), PI / 2), gripL, muzzle, length: 1.3,
    cell: { mesh: mag, parent: W.group, pos: mag.position.clone(), quat: mag.quaternion.clone() },
    update(dt, st = {}) {
      t += dt;
      if (st.fired) boltT = 1;
      // recarga: trava do carregador abre (ferrolho recuado), câmara indica vazia
      if (st.reload) boltT = Math.max(boltT, st.reload.open * 0.5);
      boltT = Math.max(0, boltT - dt * 6);
      bolt.position.z = 0.06 - Math.sin(boltT * PI) * 0.045;
      heatGlow = damp(heatGlow, st.heat || 0, 3, dt);
      W.m.emis.emissiveIntensity = (st.empty ? 0.6 : 3.0) + heatGlow * 2 + (st.fired ? 3 : 0) + Math.sin(t * 4) * 0.2;
    },
  };
}

// ------------------------------------------------------------------------------------------------
// CANHÃO ORBITAL — longo, núcleo e bobinas roxas, câmara que abre, aletas de ventilação, bipé
// ------------------------------------------------------------------------------------------------
function buildCanhao(def) {
  const W = new WeaponBuilder(def, 0xb44cff);
  const y0 = 0.09;
  W.add('receptor', 'main', zbox(0.09, 0.13, -0.12, 0.36, 0.014).translate(0, y0, 0));
  W.add('receptor_inferior', 'struct', zbox(0.08, 0.06, -0.08, 0.3, 0.01).translate(0, y0 - 0.085, 0));
  for (const s of [1, -1]) {
    W.add('receptor_placa_' + (s > 0 ? 'e' : 'd'), 'main', H.cbox(0.014, 0.09, 0.2, 0.006).translate(s * 0.05, y0 + 0.01, 0.0));
    W.add('receptor_friso_' + (s > 0 ? 'e' : 'd'), 'emis', H.cbox(0.004, 0.008, 0.26, 0.0015).translate(s * 0.047, y0 - 0.045, 0.1), null, null, W.group, { shadow: false });
  }
  // núcleo orbital
  const coreSpin = new THREE.Group(); coreSpin.position.set(0, y0, 0.17); W.group.add(coreSpin);
  for (const s of [1, -1]) {
    W.add('nucleo_moldura_' + (s > 0 ? 'e' : 'd'), 'struct', H.disc(0.058, 0.016, 0.005, 28, 'x'), [s * 0.052, y0, 0.17]);
    W.add('nucleo_anel_' + (s > 0 ? 'e' : 'd'), 'emis', H.lathe([[0.032, 0], [0.047, 0], [0.047, 0.005], [0.032, 0.005]], 32, 'x'), [s * 0.06, y0, 0.17], null, W.group, { shadow: false });
    W.add('nucleo_centro_' + (s > 0 ? 'e' : 'd'), 'edge', H.disc(0.022, 0.012, 0.004, 24, 'x'), [s * 0.061, y0, 0.17], null, W.group, { shadow: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; W.add(`nucleo_garra_${s}_${i}`, 'struct', H.cbox(0.006, 0.01, 0.012, 0.0015), [s * 0.066, Math.sin(a) * 0.038, Math.cos(a) * 0.038], [a, 0, 0], coreSpin); }
  }
  // câmara (abre na preparação): duas placas superiores articuladas
  const chamber = [];
  for (const s of [1, -1]) {
    const pv = W.node('camara_pivo_' + (s > 0 ? 'e' : 'd'), [s * 0.04, y0 + 0.066, 0.1]);
    W.add('camara_placa_' + (s > 0 ? 'e' : 'd'), 'main', H.cbox(0.045, 0.012, 0.16, 0.004), [-s * 0.022, 0.006, 0.0], null, pv);
    chamber.push([pv, s]);
  }
  W.add('camara_interior', 'emis', H.cbox(0.05, 0.006, 0.13, 0.002), [0, y0 + 0.062, 0.1], null, W.group, { shadow: false });
  // mira grande
  W.add('mira_corpo', 'struct', H.disc(0.03, 0.2, 0.005, 18, 'z'), [0, y0 + 0.135, 0.09]);
  W.add('mira_suporte_a', 'struct', H.cbox(0.026, 0.04, 0.03, 0.005), [0, y0 + 0.095, 0.03]);
  W.add('mira_suporte_b', 'struct', H.cbox(0.026, 0.04, 0.03, 0.005), [0, y0 + 0.095, 0.15]);
  W.add('mira_tampa', 'main', H.cbox(0.062, 0.036, 0.07, 0.009), [0, y0 + 0.14, 0.0]);
  W.add('mira_lente', 'glass', H.disc(0.026, 0.005, 0.001, 18, 'z'), [0, y0 + 0.135, 0.192]);
  W.add('mira_lente_luz', 'emis', H.lathe([[0.02, 0], [0.026, 0], [0.026, 0.003], [0.02, 0.003]], 24, 'z'), [0, y0 + 0.135, 0.195], null, W.group, { shadow: false });
  // cano: blindagem com bobinas e janelas roxas
  W.add('cano_blindagem', 'struct', zbox(0.085, 0.09, 0.36, 1.02, 0.014).translate(0, y0, 0));
  W.add('cano_topo', 'main', zbox(0.06, 0.02, 0.38, 0.86, 0.006).translate(0, y0 + 0.052, 0));
  const coils = [];
  for (let i = 0; i < 5; i++) {
    const z = 0.47 + i * 0.1;
    const c = W.add('bobina_' + i, 'emis', H.lathe([[0.056, -0.008], [0.062, -0.008], [0.062, 0.008], [0.056, 0.008]], 28, 'z'), [0, y0, z], null, W.group, { shadow: false });
    W.add('bobina_suporte_' + i, 'gray', H.lathe([[0.05, -0.014], [0.058, -0.014], [0.058, 0.014], [0.05, 0.014]], 8, 'z', { phi0: PI / 8 }), [0, y0, z + 0.03]);
    coils.push(c);
  }
  for (const s of [1, -1]) {
    W.add('janela_moldura_' + (s > 0 ? 'e' : 'd'), 'struct', H.cbox(0.008, 0.035, 0.42, 0.003), [s * 0.044, y0, 0.66]);
    W.add('janela_' + (s > 0 ? 'e' : 'd'), 'emis', H.cbox(0.005, 0.022, 0.4, 0.002), [s * 0.0465, y0, 0.66], null, W.group, { shadow: false });
  }
  W.add('boca_anel', 'gray', H.stack([[0.06, 0.02], [0.05, 0.015], [0.064, 0.03], [0.05, 0.015]], 20, 'z'), [0, y0, 1.06]);
  W.add('boca_luz', 'edge', H.lathe([[0.03, 0], [0.045, 0], [0.045, 0.004], [0.03, 0.004]], 28, 'z'), [0, y0, 1.1], null, W.group, { shadow: false });
  const muzzle = W.node('boca', [0, y0, 1.12]);
  // aletas de ventilação (abrem após disparo)
  const vents = [];
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const pv = W.node(`aleta_pivo_${s}_${i}`, [s * 0.045, y0 + 0.03, 0.4 + i * 0.03]);
    W.add(`aleta_${s}_${i}`, 'gray', H.cbox(0.004, 0.03, 0.022, 0.001), [s * 0.002, -0.012, 0], null, pv);
    vents.push([pv, s]);
  }
  // coronha
  W.add('coronha_superior', 'main', zbox(0.065, 0.035, -0.5, -0.12, 0.01).translate(0, y0 + 0.03, 0));
  W.add('coronha_inferior', 'main', H.cbox(0.06, 0.03, 0.34, 0.01), [0, y0 - 0.1, -0.3], [-0.3, 0, 0]);
  W.add('coronha_traseira', 'main', H.cbox(0.066, 0.19, 0.05, 0.012), [0, y0 - 0.05, -0.51]);
  W.add('coronha_soleira', 'rubber', H.cbox(0.068, 0.19, 0.018, 0.005), [0, y0 - 0.05, -0.54]);
  W.add('coronha_apoio', 'struct', H.cbox(0.05, 0.04, 0.12, 0.008), [0, y0 + 0.06, -0.3]);
  // empunhadura, gatilho, célula de energia
  W.add('empunhadura', 'struct', H.trap(0.045, 0.055, 0.14, 0.04, 0.008), [0, -0.035, -0.01], [0.32, 0, 0]);
  W.add('guarda_gatilho', 'struct', H.cbox(0.014, 0.012, 0.08, 0.003), [0, y0 - 0.13, 0.04]);
  const cell = W.add('celula_energia', 'struct', H.cbox(0.07, 0.11, 0.09, 0.01), [0, y0 - 0.15, 0.2]);
  W.add('celula_energia_janela', 'emis', H.cbox(0.072, 0.05, 0.05, 0.003), [0, -0.01, 0.0], null, cell, { shadow: false });
  // empunhadura dianteira e bipé recolhido
  W.add('empunhadura_frontal', 'struct', H.cbox(0.04, 0.09, 0.04, 0.007), [0, y0 - 0.09, 0.5]);
  const bip = [];
  for (const s of [1, -1]) {
    const pv = W.node('bipe_pivo_' + (s > 0 ? 'e' : 'd'), [s * 0.03, y0 - 0.05, 0.8]);
    W.add('bipe_perna_' + (s > 0 ? 'e' : 'd'), 'struct', H.cbox(0.014, 0.014, 0.26, 0.003), [0, 0, -0.13], null, pv);
    W.add('bipe_pe_' + (s > 0 ? 'e' : 'd'), 'rubber', H.cbox(0.022, 0.016, 0.03, 0.004), [0, 0, -0.26], null, pv);
    bip.push([pv, s]);
  }
  W.add('bipe_base', 'gray', H.cbox(0.075, 0.02, 0.04, 0.005), [0, y0 - 0.05, 0.8]);
  const gripL = { pos: new V3(0, y0 - 0.09, 0.5), q: new Q().setFromAxisAngle(new V3(1, 0, 0), -PI / 2).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), 0.1)) };
  let open = 0, vent = 0, t = 0, charge = 0;
  return {
    ...W, rws: new Q().setFromAxisAngle(new V3(1, 0, 0), PI / 2), gripL, muzzle, length: 1.65,
    cell: { mesh: cell, parent: W.group, pos: cell.position.clone(), quat: cell.quaternion.clone() },
    update(dt, st = {}) {
      t += dt;
      // preparação: câmara abre e carga cresce; disparo: ventilação abre e esfria; recarga: blindagem abre,
      // ventilação libera pressão residual e fecha progressivamente
      charge = damp(charge, st.charge || 0, 12, dt);
      open = damp(open, st.charge > 0.02 ? 1 : st.reload ? st.reload.open : 0, 10, dt);
      if (st.fired) vent = 1;
      if (st.reload) vent = Math.max(vent, st.reload.open * 0.6);
      vent = Math.max(0, vent - dt * 0.6);
      for (const [pv, s] of chamber) pv.rotation.z = s * open * 0.9;
      for (const [pv, s] of vents) pv.rotation.z = -s * Math.min(1, vent * 1.6) * 1.1;
      coreSpin.rotation.x += dt * (1 + charge * 14);
      const k = (st.empty ? 0.8 : 3.4) + charge * 6 + (st.heat || 0) * 1.5;
      W.m.emis.emissiveIntensity = k;
      W.m.edge.emissiveIntensity = 5 + charge * 8;
      coils.forEach((c, i) => { c.scale.setScalar(1 + Math.max(0, Math.sin(t * 20 - i * 0.9)) * 0.04 * charge); });
    },
  };
}

export function buildWeapon(def) {
  const w = def.id === 'lamina' ? buildLamina(def) : def.id === 'fuzil' ? buildFuzil(def) : buildCanhao(def);
  w.def = def;
  w.obj = w.group;
  return w;
}
