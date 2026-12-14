// Evento do Setor de Manutenção: SOBRECARGA NA OFICINA. Reativar os dois terminais dos hangares (objetivo da
// zona) devolve energia de uma vez e a rede sobrecarrega: o piso do setor, dividido em placas, eletrifica em
// padrões (aleatório com a placa do jogador, xadrez alternado, onda de fileiras). Cada placa pisca em amarelo
// antes (aviso) e depois dá choque enquanto estiver viva — só para quem está pisando nela (pular evita).
// Desligar o disjuntor entre os hangares (INTERAGIR) encerra o evento; a placa do disjuntor nunca eletrifica.
// Sair do setor isola a rede e encerra sem recompensa. Recompensa: integridade +10% e energia cheia.
import * as THREE from 'three';
import { V3 } from '../core/math.js';
import { ZONE_BY_ID, toWorld, toLocal, inZone } from '../render/zones.js';

export const OVERLOAD = {
  id: 'sobrecarga', zone: 'manutencao', name: 'SOBRECARGA · SETOR DE MANUTENÇÃO',
  nx: 5, nz: 4, x0: -32, x1: 32, z0: -27, z1: 27,      // grade de placas em coordenadas locais da zona
  grace: 1.6, tele: 1.0, live: 1.1, gap: 0.45,         // tempos (s) por ciclo
  tick: 0.3, damage: 18, stab: 10,                     // choque por pulso enquanto pisa numa placa viva
  breaker: [0, 25.6],                                  // disjuntor entre os hangares, de frente para a entrada
  label: 'DESLIGAR DISJUNTOR', color: 0x40c8ff,
};
let SEQ = 0;

function arcTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
  for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    let x = r() * 128, y = 0; g.beginPath(); g.moveTo(x, y);
    while (y < 128) { x += (r() - 0.5) * 28; y += 6 + r() * 12; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Overload {
  // o: { scene, world, arena, makeConsole(C, n, color), hurt(hit), onEvent(ev), rnd() }
  constructor(o) {
    this.o = o; this.rnd = o.rnd || Math.random;
    const Z = this.Z = ZONE_BY_ID[OVERLOAD.zone], C = OVERLOAD;
    this.cw = (C.x1 - C.x0) / C.nx; this.cl = (C.z1 - C.z0) / C.nz;
    this.tex = arcTexture(); this.tex.repeat.set(this.cw / 7, this.cl / 7);
    this.cells = [];
    for (let j = 0; j < C.nz; j++) for (let i = 0; i < C.nx; i++) {
      const lx = C.x0 + (i + 0.5) * this.cw, lz = C.z0 + (j + 0.5) * this.cl, [x, z] = toWorld(Z, lx, lz);
      const mat = new THREE.MeshBasicMaterial({ map: this.tex, color: 0xffc020, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(this.cw - 0.5, this.cl - 0.5), mat);
      m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Z.a, 0); m.position.set(x, Z.y + 0.05, z); m.visible = false; m.renderOrder = 3; o.scene.add(m);
      this.cells.push({ i, j, lx, lz, mesh: m, mat, on: false, safe: false });
    }
    // disjuntor (painel com alavanca: mesmo console rígido dos terminais, faixa azul)
    const [bx, bz] = toWorld(Z, C.breaker[0], C.breaker[1]), Cp = new V3(bx, Z.y, bz);
    const n = new V3(-Math.sin(Z.a), 0, -Math.cos(Z.a));            // voltado para a entrada da zona
    this.console = o.makeConsole(Cp, n, C.color);
    const right = new V3(-n.z, 0, n.x).negate();
    this.it = {
      id: 'obj_disjuntor', kind: 'terminal', label: C.label,
      pos: new V3(Cp.x + n.x * 0.9, Z.y, Cp.z + n.z * 0.9), radius: 0.3,
      handPoint: new V3(Cp.x + n.x * 0.35 + right.x * 0.36, Z.y + 1.15, Cp.z + n.z * 0.35 + right.z * 0.36), frames: 52,
      available: () => this.state === 'active',
      activate: () => this._breaker(),
    };
    o.arena.interactables.push(this.it);
    this.breakerPos = Cp;
    const safe = this._cellAt(this.it.pos); if (safe) safe.safe = true;
    this.reset(false);
  }
  reset(enabled) {
    this.enabled = !!enabled; this.state = 'idle'; this.t = 0; this.cycle = 0; this.phase = 'grace'; this.pt = 0; this.tickT = 0; this.arcT = 0; this.shocks = 0;
    for (const c of this.cells) { c.on = false; c.mesh.visible = false; }
    this._console(false);
  }
  _console(on) { const col = on ? 0x30ff80 : 0xff2a10; this.console.screenMat.emissive.setHex(col); this.console.lampMat.emissive.setHex(col); }
  _cellAt(p) {
    const [lx, lz] = toLocal(this.Z, p.x, p.z), C = OVERLOAD;
    const i = Math.floor((lx - C.x0) / this.cw), j = Math.floor((lz - C.z0) / this.cl);
    if (i < 0 || j < 0 || i >= C.nx || j >= C.nz) return null;
    return this.cells[j * C.nx + i];
  }
  get active() { return this.state === 'active'; }
  start() {
    if (!this.enabled || this.state !== 'idle') return;
    this.state = 'active'; this.t = 0; this.cycle = 0; this.phase = 'grace'; this.pt = 0; this.shocks = 0;
    this.o.onEvent({ type: 'overloadStart', name: OVERLOAD.name, pos: this.breakerPos.clone() });
  }
  // escolhe as placas do próximo ciclo
  _pattern(player) {
    const C = OVERLOAD, kind = this.cycle % 3, pc = player ? this._cellAt(player.S.pos) : null;
    for (const c of this.cells) {
      let on;
      if (kind === 0) on = c === pc ? this.rnd() < 0.65 : this.rnd() < 0.42;
      else if (kind === 1) on = (c.i + c.j + Math.floor(this.cycle / 3)) % 2 === 0;
      else { const row = Math.floor(this.cycle / 3) % C.nz; on = c.j === row || c.j === (row + 1) % C.nz; }
      c.on = on && !c.safe;
    }
  }
  _end(type, player) {
    this.state = 'done';
    for (const c of this.cells) { c.on = false; c.mesh.visible = false; }
    this.o.onEvent({ type, shocks: this.shocks, pos: player ? player.S.pos.clone() : this.breakerPos.clone() });
  }
  _breaker() {
    if (this.state !== 'active') return;
    this._console(true);
    this._end('overloadDone', null);
  }
  update(dt, player) {
    if (!this.enabled || this.state !== 'active' || !player) return;
    const C = OVERLOAD, p = player.S.pos, Z = this.Z;
    if (player.dead || !inZone(Z, p.x, p.z, 4) || Math.abs(p.y - Z.y) > 6) { this._end('overloadEnd', player); return; }
    this.t += dt; this.pt += dt;
    // fases: aviso (amarelo piscando) -> vivo (choque, arcos azuis) -> pausa
    if (this.phase === 'grace' && this.pt >= C.grace) { this.phase = 'tele'; this.pt = 0; this._pattern(player); }
    else if (this.phase === 'tele' && this.pt >= C.tele) { this.phase = 'live'; this.pt = 0; this.tickT = 0; this.o.onEvent({ type: 'overloadPulse', pos: this.breakerPos.clone() }); }
    else if (this.phase === 'live' && this.pt >= C.live) { this.phase = 'gap'; this.pt = 0; }
    else if (this.phase === 'gap' && this.pt >= C.gap) { this.phase = 'tele'; this.pt = 0; this.cycle++; this._pattern(player); }
    // visual das placas
    const k = this.pt;
    this.tex.offset.set(this.rnd(), this.rnd());
    for (const c of this.cells) {
      const vis = c.on && (this.phase === 'tele' || this.phase === 'live');
      c.mesh.visible = vis; if (!vis) continue;
      if (this.phase === 'tele') { c.mat.color.setHex(0xffc020); c.mat.opacity = 0.12 + 0.3 * (Math.sin(k * (14 + k * 16)) * 0.5 + 0.5); }
      else { c.mat.color.setHex(0x70d8ff); c.mat.opacity = 0.55 + this.rnd() * 0.4; }
    }
    // choque e arcos
    if (this.phase === 'live') {
      this.arcT -= dt;
      if (this.arcT <= 0) {
        this.arcT = 0.18;
        const live = this.cells.filter((c) => c.on);
        if (live.length) { const c = live[Math.floor(this.rnd() * live.length)]; const [x, z] = toWorld(Z, c.lx + (this.rnd() - 0.5) * this.cw * 0.8, c.lz + (this.rnd() - 0.5) * this.cl * 0.8); this.o.onEvent({ type: 'overloadArc', pos: new V3(x, Z.y + 0.1, z) }); }
      }
      this.tickT -= dt;
      if (this.tickT <= 0) {
        this.tickT = C.tick;
        const c = this._cellAt(p), onFloor = player.S.grounded && Math.abs(p.y - Z.y) < 0.45;
        if (c && c.on && onFloor) {
          const res = this.o.hurt({ damage: C.damage, stab: C.stab, dir: new V3(0, 0, 0), point: new V3(p.x, p.y + 0.4, p.z), kind: 'shock', team: 'enemy', hitId: 'shock' + (++SEQ) });
          if (res && !res.evaded && res.damage > 0) { this.shocks++; this.o.onEvent({ type: 'shockHit', pos: p.clone(), n: this.shocks }); }
        }
      }
    }
  }
}
