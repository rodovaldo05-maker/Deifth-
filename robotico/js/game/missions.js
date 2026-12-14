// Objetivos das zonas do mapa do Titã Invokar (modo treinamento / exploração).
// Cada zona tem um objetivo próprio; os inimigos e os objetos do objetivo aparecem quando o jogador entra
// na zona (antes disso a zona fica vazia). Concluir uma zona repara parte da integridade e conta para o
// total do setor; as 7 zonas asseguradas fecham o setor. Tudo volta ao início a cada entrada no modo.
//  - kill      abater os inimigos da zona (drones sentinela e/ou alvos de combate)
//  - collect   recuperar células de energia (passar por cima)
//  - activate  reativar terminais (INTERAGIR no console)
//  - destroy   destruir capacitores instáveis (alvos estáticos com integridade)
// Posições em coordenadas locais da zona (lx lateral, lz radial a partir do centro), convertidas por toWorld.
import * as THREE from 'three';
import { V3, uid } from '../core/math.js';
import { Rockfall, ROCKFALL } from './rockfall.js';
import { Overload, OVERLOAD } from './overload.js';
import { ZONE_BY_ID, toWorld, inZone, onRamp, GATES, LINKS, PLATEAU_R, rampLocal, linkY } from '../render/zones.js';

export const MISSIONS = [
  { id: 'ponte', kind: 'kill', goal: 'ABATA OS DRONES DA PASSAGEM', drones: [[0, -10], [0, 12]] },
  { id: 'terraco', kind: 'kill', goal: 'DERRUBE OS SENTINELAS DAS ARENAS', dummies: [[-30, 2], [30, 2]], drones: [[-30, 14], [30, 14]] },
  { id: 'canion', kind: 'collect', goal: 'RECUPERE AS CÉLULAS DE ENERGIA', cells: [[-45, -18], [-20, 30], [60, 25]], drones: [[-30, 0], [30, -10]] },
  { id: 'ruinas', kind: 'kill', goal: 'LIMPE AS RUÍNAS', dummies: [[0, 4]], drones: [[-20, 0], [20, 10], [0, -15]] },
  { id: 'manutencao', kind: 'activate', goal: 'REATIVE OS TERMINAIS DOS HANGARES', label: 'REATIVAR TERMINAL', color: 0xffb020, terminals: [[-24, 7.2], [24, 7.2]], drones: [[0, 0], [0, 14]] },
  { id: 'nucleo', kind: 'destroy', goal: 'DESTRUA OS CAPACITORES INSTÁVEIS', caps: [[-10, -8], [10, -8], [0, -16]], drones: [[-16, 6], [16, 6]] },
  { id: 'resfriamento', kind: 'activate', goal: 'RELIGUE AS TORRES DE RESFRIAMENTO', label: 'RELIGAR TORRE', color: 0x40e0ff, terminals: [[-14, -0.4], [0, 6.6], [14, -0.4]], fans: true, drones: [[-20, -12], [20, -12], [0, -6]] },
];
// Emboscada na Passarela Oeste: uma vez por entrada no modo, ao cruzar o meio do trecho sul (sobre o vale),
// drones sentinela sobem do vão dos dois lados do tabuleiro, à frente e atrás do jogador. Não conta para o
// total do setor; repelir a emboscada repara 15% da integridade.
//  drones: [lateral (m, + = leste), adiante do jogador (m)] · depth: quanto abaixo do tabuleiro nascem
export const AMBUSH = { id: 'emboscada', link: 'sul', from: 40, to: 100, depth: 15, lift: 2.4, name: 'EMBOSCADA · PASSARELA OESTE',
  drones: [[13, 16], [-13, 8], [13, -12], [-13, -20]] };

const VERB = { kill: 'ABATIDOS', collect: 'RECUPERADAS', activate: 'REATIVADOS', destroy: 'DESTRUÍDOS' };

const _v = new V3();
let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    dark: new THREE.MeshStandardMaterial({ color: 0x24272d, roughness: 0.5, metalness: 0.75 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x6d737c, roughness: 0.35, metalness: 0.9 }),
    hazard: new THREE.MeshStandardMaterial({ color: 0xd8a018, roughness: 0.5, metalness: 0.2 }),
    cell: new THREE.MeshStandardMaterial({ color: 0x0a3040, emissive: 0x30e8ff, emissiveIntensity: 2.2, roughness: 0.3, metalness: 0.2 }),
    halo: new THREE.MeshBasicMaterial({ color: 0x40e8ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  };
  return MATS;
}

// capacitor instável do Núcleo de Energia: alvo estático com integridade (interface de combate mínima)
export class Capacitor {
  constructor(scene, world, pos) {
    this.uid = uid('cap'); this.team = 'enemy'; this.alive = true; this.isCapacitor = true;
    this.scene = scene; this.world = world;
    this.maxHp = 260; this.hp = this.maxHp; this.radius = 0.9; this.barOffset = 1.2;
    this.feet = pos.clone(); this.center = pos.clone().setY(pos.y + 1.3); this.lockPoint = this.center;
    this.hurt = [{ c: this.center, r: 0.9, part: 'torso', mul: 1 }];
    this.events = []; this.t = Math.random() * 3; this.flash = 0;
    const M = mats(), g = this.root = new THREE.Group(); g.position.copy(pos); scene.add(g);
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff3010, emissiveIntensity: 2.6, roughness: 0.4 });
    const add = (geo, m, y, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
    add(new THREE.CylinderGeometry(0.95, 1.1, 0.4, 12), M.dark, 0.2);
    add(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 12), M.hazard, 0.46);
    this.core = add(new THREE.CylinderGeometry(0.45, 0.45, 1.7, 12), this.coreMat, 1.35);
    for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.62, 0.08, 6, 18), M.steel, 0.75 + i * 0.4, Math.PI / 2);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, o = add(new THREE.BoxGeometry(0.16, 2.1, 0.16), M.dark, 1.4); o.position.x = Math.sin(a) * 0.78; o.position.z = Math.cos(a) * 0.78; }
    this.cap = add(new THREE.CylinderGeometry(0.85, 0.7, 0.3, 12), M.dark, 2.35);
    this.col = world ? world.addCyl(new V3(pos.x, pos.y + 1.25, pos.z), 0.8, 2.5, { material: 'metal', tag: 'dummy' }) : null;
  }
  receiveHit(hit) {
    if (!this.alive) return null;
    const dmg = hit.damage; this.hp = Math.max(0, this.hp - dmg); this.flash = 1;
    if (this.hp <= 0) {
      this.alive = false;
      this.core.visible = false; this.cap.rotation.z = 0.5; this.cap.position.y = 1.7; this.cap.position.x = 0.3;
      this.events.push({ type: 'capDown', pos: this.center.clone() });
    }
    return { damage: dmg, weak: 1, blocked: false };
  }
  applySlow() {}
  nudge() {}
  tick(dt) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 6);
    if (this.alive) this.coreMat.emissiveIntensity = 2.2 + Math.abs(Math.sin(this.t * 7.3) * Math.sin(this.t * 2.1)) * 2.4 + this.flash * 3;
  }
  render() {}
  dispose() {
    this.scene.remove(this.root); this.coreMat.dispose();
    if (this.col && this.world) { this.world.removeCollider(this.col); this.col = null; }
  }
}

// console de terminal (peças rígidas): base, corpo, tela inclinada e lâmpada de estado
function buildConsole(scene, world, C, n, color) {
  const M = mats(), g = new THREE.Group(); g.position.copy(C); g.rotation.y = Math.atan2(n.x, n.z); scene.add(g);
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x100404, emissive: 0xff2a10, emissiveIntensity: 1.6, roughness: 0.4 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x100404, emissive: 0xff2a10, emissiveIntensity: 2.5 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x101010, emissive: color, emissiveIntensity: 1.2 });
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(1.3, 0.16, 1.0), M.hazard, 0, 0.08, 0);
  add(new THREE.BoxGeometry(1.0, 1.4, 0.6), M.dark, 0, 0.86, -0.05);
  add(new THREE.BoxGeometry(1.02, 0.06, 0.62), bandMat, 0, 0.5, -0.05);
  add(new THREE.BoxGeometry(0.86, 0.6, 0.06), screenMat, 0, 1.46, 0.22, -0.45);
  add(new THREE.BoxGeometry(0.08, 0.9, 0.08), M.steel, 0.42, 2.0, -0.25);
  add(new THREE.SphereGeometry(0.11, 10, 8), lampMat, 0.42, 2.5, -0.25);
  const col = world ? world.addBox(new V3(C.x, C.y + 0.85, C.z), new V3(0.5, 0.85, 0.4), { quat: new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), g.rotation.y), material: 'metal' }) : null;
  return { g, screenMat, lampMat, bandMat, col };
}

// rota até uma zona (o marcador aponta o próximo trecho do caminho, não a linha reta):
// no platô → portão da zona; sul → ponte → terraço → rampa da rota inferior → cânion;
// Ruínas ↔ terraço também pela passarela oeste (escolhe o caminho mais curto)
const LOWER_TOP = [45, 150];
const LINK_R = [-126, 40], LINK_T = [-60, 176], LINK_LEN = 132 + 66;   // pontas da passarela (ruínas / terraço)
const southArm = (q) => q === 'ponte' || q === 'terraco' || q === 'canion';
const gateOf = (id) => GATES.find((g) => g.zone === (southArm(id) ? 'ponte' : id));
const D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const centerOf = (id) => toWorld(ZONE_BY_ID[id], 0, 0);
// de um ponto do braço sul até a zona (o cânion pela rampa inferior)
const legSouth = (x, z, id) => { const [cx, cz] = centerOf(id); return id === 'canion' ? D(x, z, ...LOWER_TOP) + D(...LOWER_TOP, cx, cz) : D(x, z, cx, cz); };
function route(id, p) {
  const [cx, cz] = centerOf(id);
  const onPlateau = Math.hypot(p.x, p.z) < PLATEAU_R - 2 && p.y > -2.5;
  const g = gateOf(id), gx = Math.sin(g.a) * (PLATEAU_R - 6), gz = Math.cos(g.a) * (PLATEAU_R - 6);
  const lastLeg = southArm(id) ? legSouth(gx, gz, id) : D(gx, gz, cx, cz);
  if (onPlateau) return { x: gx, z: gz, d: D(p.x, p.z, gx, gz) + lastLeg };
  // no fundo do cânion: primeiro sobe a rota inferior
  const inCanyon = p.y < -10;
  if (inCanyon && id !== 'canion') return { x: LOWER_TOP[0], z: LOWER_TOP[1], d: D(p.x, p.z, ...LOWER_TOP) + 200 };
  if (inCanyon) return { x: cx, z: cz, d: D(p.x, p.z, cx, cz) };
  // na passarela: segue para a ponta do lado do destino
  if (LINKS.some((L) => onRamp(L, p.x, p.z, 0.5))) {
    if (southArm(id)) return { x: LINK_T[0], z: LINK_T[1], d: D(p.x, p.z, ...LINK_T) + legSouth(...LINK_T, id) };
    return { x: LINK_R[0], z: LINK_R[1], d: D(p.x, p.z, ...LINK_R) + D(...LINK_R, ...centerOf('ruinas')) + (id === 'ruinas' ? 0 : 160) };
  }
  // fora do platô em outra zona: volta pelo portão de onde veio, ou usa a passarela se for mais curto
  const here = Object.values(ZONE_BY_ID).find((z) => Math.abs(p.y - z.y) < 4 && inZone(z, p.x, p.z, 2));
  if (here && here.id !== id && !(southArm(here.id) && southArm(id))) {
    const hg = gateOf(here.id), hx = Math.sin(hg.a) * (PLATEAU_R - 6), hz = Math.cos(hg.a) * (PLATEAU_R - 6);
    const viaGate = { x: hx, z: hz, d: D(p.x, p.z, hx, hz) + D(hx, hz, gx, gz) + lastLeg };
    let viaLink = null;
    if (here.id === 'ruinas' && southArm(id)) viaLink = { x: LINK_R[0], z: LINK_R[1], d: D(p.x, p.z, ...LINK_R) + LINK_LEN + legSouth(...LINK_T, id) };
    if (southArm(here.id) && id === 'ruinas') viaLink = { x: LINK_T[0], z: LINK_T[1], d: D(p.x, p.z, ...LINK_T) + LINK_LEN + D(...LINK_R, cx, cz) };
    return viaLink && viaLink.d < viaGate.d ? viaLink : viaGate;
  }
  if (id === 'canion') return { x: LOWER_TOP[0], z: LOWER_TOP[1], d: legSouth(p.x, p.z, id) };
  return { x: cx, z: cz, d: D(p.x, p.z, cx, cz) };
}

export class Missions {
  // o: { scene, world, arena, spawnDrone(pos, zone), spawnDummy(pos, yaw, zone), addEnemy(e), onEvent(ev) }
  constructor(o) {
    this.o = o; this.enabled = false; this.list = []; this.marks = []; this.zoneT = 0; this.allDone = false;
    this.amb = { state: 'idle', n: 0, total: 0, enemies: [] };
    // evento da rota inferior (deslizamento de rochas na rampa terraço → cânion)
    this.rock = new Rockfall({ scene: o.scene, world: o.world, rockMat: o.arena.M ? o.arena.M.rock : new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.95 }), hurt: (hit) => (o.hurt ? o.hurt(hit) : null), onEvent: (e) => o.onEvent(e) });
    // evento do Setor de Manutenção (sobrecarga no piso ao reativar os terminais; disjuntor entre os hangares)
    this.over = new Overload({ scene: o.scene, world: o.world, arena: o.arena, makeConsole: (C, n, color) => buildConsole(o.scene, o.world, C, n, color), hurt: (hit) => (o.hurt ? o.hurt(hit) : null), onEvent: (e) => o.onEvent(e) });
    // objetos fixos do cenário (consoles e células) são montados uma vez; o estado é refeito em reset()
    const { scene, world, arena } = o;
    this.consoles = []; this.cells = [];
    for (const M of MISSIONS) {
      const Z = ZONE_BY_ID[M.id];
      const fz = new V3(Math.sin(Z.a), 0, Math.cos(Z.a));
      for (const [i, [lx, lz]] of (M.terminals || []).entries()) {
        const [x, z] = toWorld(Z, lx, lz), C = new V3(x, Z.y, z), n = fz.clone().negate();   // console voltado para a entrada da zona
        const k = buildConsole(scene, world, C, n, M.color);
        const right = new V3(-n.z, 0, n.x).negate();   // lado direito de quem olha o console
        const st = { mission: M.id, i, done: false, ...k };
        const it = {
          id: `obj_${M.id}_${i}`, kind: 'terminal', label: M.label,
          pos: new V3(C.x + n.x * 0.9, Z.y, C.z + n.z * 0.9), radius: 0.3,
          handPoint: new V3(C.x + n.x * 0.35 + right.x * 0.36, Z.y + 1.15, C.z + n.z * 0.35 + right.z * 0.36), frames: 52,
          available: () => this.enabled && !st.done && !!this._state(M.id) && this._state(M.id).active,
          activate: () => this._terminal(st),
        };
        st.it = it; arena.interactables.push(it); this.consoles.push(st);
      }
      for (const [i, [lx, lz]] of (M.cells || []).entries()) {
        const [x, z] = toWorld(Z, lx, lz), Mt = mats(), g = new THREE.Group(); g.position.set(x, Z.y + 1.1, z); g.visible = false; scene.add(g);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 6), Mt.cell); g.add(core);
        for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 6), Mt.dark); c.position.y = s * 0.43; g.add(c); }
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), Mt.halo); g.add(halo);
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.25, 9, 8, 1, true), Mt.halo); beacon.position.y = 4.3; g.add(beacon);
        this.cells.push({ mission: M.id, i, g, taken: false, pos: new V3(x, Z.y, z) });
      }
    }
  }
  _state(id) { return this.list.find((m) => m.id === id); }
  get doneCount() { return this.list.filter((m) => m.done).length; }

  reset(enabled) {
    this.enabled = !!enabled; this.allDone = false; this.zoneT = 0;
    this.amb = { state: 'idle', n: 0, total: 0, enemies: [] };
    this.rock.reset(this.enabled);
    this.over.reset(this.enabled);
    this.list = MISSIONS.map((M) => ({ id: M.id, def: M, name: ZONE_BY_ID[M.id].name, active: false, done: false, n: 0, total: 0, enemies: [] }));
    for (const c of this.consoles) this._setConsole(c, false);
    for (const c of this.cells) { c.taken = false; c.g.visible = false; }
    const zs = this.o.arena.zones;
    if (zs) { zs.fans.forEach((f, i) => { zs.setFan(i, !this.enabled); f.userData.spd = f.userData.want; }); zs.setCoreStable(!this.enabled); }
    this._marks(null);
  }
  _setConsole(c, on) {
    c.done = on;
    const col = on ? 0x30ff80 : 0xff2a10;
    c.screenMat.emissive.setHex(col); c.lampMat.emissive.setHex(col);
  }

  // ativa a missão da zona onde o jogador entrou
  _activate(m, player) {
    const M = m.def, Z = ZONE_BY_ID[M.id], o = this.o;
    m.active = true;
    const P = (lx, lz, dy = 0) => { const [x, z] = toWorld(Z, lx, lz); return new V3(x, Z.y + dy, z); };
    for (const [lx, lz] of M.drones || []) { const d = o.spawnDrone(P(lx, lz, 3.6), M.id); m.enemies.push(d); }
    for (const [lx, lz] of M.dummies || []) { const d = o.spawnDummy(P(lx, lz, 0.02), Z.a + Math.PI, M.id); m.enemies.push(d); }
    if (M.kind === 'kill') m.total = m.enemies.length;
    if (M.kind === 'collect') { m.total = M.cells.length; for (const c of this.cells) if (c.mission === M.id) c.g.visible = true; }
    if (M.kind === 'activate') m.total = M.terminals.length;
    if (M.kind === 'destroy') {
      m.caps = M.caps.map(([lx, lz]) => { const c = new Capacitor(o.scene, o.world, P(lx, lz, 0)); c.zone = M.id; o.addEnemy(c); return c; });
      m.total = m.caps.length;
    }
    o.onEvent({ type: 'missionStart', id: M.id, name: m.name, goal: M.goal, total: m.total, pos: player.S.pos.clone() });
  }
  _ambush(L, lz, player) {
    const A = this.amb, fx = Math.sin(L.a), fz = Math.cos(L.a), sx = Math.cos(L.a), sz = -Math.sin(L.a);
    A.state = 'active'; A.n = 0; A.enemies = [];
    for (const [i, [lat, ahead]] of AMBUSH.drones.entries()) {
      const t = Math.min(L.len - 6, Math.max(6, lz + ahead)), x = L.x + sx * lat + fx * t, z = L.z + sz * lat + fz * t, deck = linkY(L, x, z);
      const d = this.o.spawnDrone(new V3(x, deck - AMBUSH.depth, z), AMBUSH.id, deck + AMBUSH.lift);
      if (d && 'state' in d) { d.state = 'engage'; d.fireT = 0.6 + i * 0.35; }   // já sabem onde o jogador está: chegam atirando, em sequência
      A.enemies.push(d);
    }
    A.total = A.enemies.length;
    this.o.onEvent({ type: 'ambushStart', name: AMBUSH.name, total: A.total, pos: player.S.pos.clone() });
  }
  _progress(m, pos) {
    if (m.done) return;
    m.n++;
    this.o.onEvent({ type: 'missionStep', id: m.id, n: m.n, total: m.total, pos });
    if (m.n >= m.total) {
      m.done = true; m.active = false;
      const zs = this.o.arena.zones;
      if (m.id === 'nucleo' && zs) zs.setCoreStable(true);
      if (m.id === OVERLOAD.zone) this.over.start();   // a energia volta de uma vez: sobrecarga no piso
      this.o.onEvent({ type: 'missionDone', id: m.id, name: m.name, count: this.doneCount, of: this.list.length, pos });
      if (this.doneCount === this.list.length && !this.allDone) { this.allDone = true; this.o.onEvent({ type: 'sectorDone', pos }); }
    }
  }
  // inimigo de zona abatido (drone, alvo de combate ou capacitor); cada um conta uma vez
  onEnemyDown(e, pos) {
    if (!this.enabled || !e.zone || e._counted) return;
    if (e.zone === AMBUSH.id) {
      const A = this.amb; e._counted = true; if (A.state !== 'active') return;
      A.n++; this.o.onEvent({ type: 'ambushStep', n: A.n, total: A.total, pos: pos || e.center });
      if (A.n >= A.total) { A.state = 'done'; this.o.onEvent({ type: 'ambushDone', name: AMBUSH.name, pos: pos || e.center }); }
      return;
    }
    const m = this._state(e.zone); if (!m || !m.active) return;
    if (m.def.kind === 'kill' || (m.def.kind === 'destroy' && e.isCapacitor)) { e._counted = true; this._progress(m, pos || e.center); }
    else e._counted = true;
  }
  _terminal(c) {
    const m = this._state(c.mission); if (!m || !m.active || c.done) return;
    this._setConsole(c, true);
    if (m.def.fans && this.o.arena.zones) this.o.arena.zones.setFan(c.i, true);
    this.o.onEvent({ type: 'terminalOn', id: c.mission, pos: c.g.position.clone() });
    this._progress(m, c.g.position.clone());
  }

  update(dt, player, t = 0) {
    if (!this.enabled || !player) return;
    const p = player.S.pos;
    // entrada em zona
    this.zoneT -= dt;
    if (this.zoneT <= 0) {
      this.zoneT = 0.25;
      const zs = this.o.arena.zones, name = zs ? zs.zoneAt(p) : null;
      const m = name && this.list.find((x) => x.name === name);
      if (m && !m.active && !m.done && !player.dead) this._activate(m, player);
    }
    this.rock.update(dt, player);
    this.over.update(dt, player);
    // emboscada: meio do trecho sul da passarela, em cima do tabuleiro
    if (this.amb.state === 'idle' && !player.dead) {
      const L = LINKS.find((l) => l.id === AMBUSH.link), [lx, lz] = rampLocal(L, p.x, p.z);
      if (Math.abs(lx) <= L.w / 2 + 0.5 && lz >= AMBUSH.from && lz <= AMBUSH.to && Math.abs(p.y - linkY(L, p.x, p.z)) < 3) this._ambush(L, lz, player);
    }
    // células: giram, flutuam e são recolhidas ao passar por cima
    for (const c of this.cells) {
      if (!c.g.visible) continue;
      c.g.rotation.y += dt * 1.6; c.g.position.y = c.pos.y + 1.1 + Math.sin(t * 2.2 + c.i) * 0.15;
      if (!player.dead && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 1.6 && Math.abs(c.pos.y - p.y) < 2) {
        c.taken = true; c.g.visible = false;
        this.o.onEvent({ type: 'cellPick', id: c.mission, pos: c.g.position.clone() });
        this._progress(this._state(c.mission), c.pos.clone());
      }
    }
    this._marks(p);
  }

  // marcas do radar: alvos da missão ativa (células, terminais) e, sem missão ativa, a próxima zona pendente
  _marks(p) {
    const out = this.marks; out.length = 0;
    if (!this.enabled) return;
    let active = false;
    if (this.over.active) { active = true; out.push({ x: this.over.breakerPos.x, z: this.over.breakerPos.z, kind: 'obj' }); }
    for (const m of this.list) {
      if (!m.active) continue; active = true;
      for (const c of this.cells) if (c.mission === m.id && c.g.visible) out.push({ x: c.pos.x, z: c.pos.z, kind: 'obj' });
      for (const c of this.consoles) if (c.mission === m.id && !c.done) out.push({ x: c.g.position.x, z: c.g.position.z, kind: 'obj' });
    }
    if (!active && p) {
      let best = null, bd = Infinity;
      for (const m of this.list) {
        if (m.done) continue;
        const r = route(m.id, p);
        if (r.d < bd) { bd = r.d; best = { x: r.x, z: r.z, kind: 'zone', name: m.name }; }
      }
      if (best) out.push(best);
    }
  }

  // texto do acompanhamento no HUD
  tracker() {
    if (!this.enabled) return null;
    const head = `OBJETIVOS DO SETOR ${this.doneCount}/${this.list.length}`;
    if (this.over.active) return { head, line: OVERLOAD.name, goal: 'PISO ELETRIFICADO · DESLIGUE O DISJUNTOR ENTRE OS HANGARES', prog: `${this.over.shocks} CHOQUE${this.over.shocks === 1 ? '' : 'S'} · PULE AS PLACAS VIVAS`, active: true, alert: true };
    if (this.rock.active) return { head, line: ROCKFALL.name, goal: 'ROCHAS CAINDO · DESÇA ATÉ O LEITO DO CÂNION', prog: `FALTAM ${this.rock.left} m · ${this.rock.hits} IMPACTOS`, active: true, alert: true };
    if (this.amb.state === 'active') return { head, line: AMBUSH.name, goal: 'DRONES SUBINDO DO VÃO · ABATA TODOS', prog: `${this.amb.n}/${this.amb.total} ABATIDOS`, active: true, alert: true };
    const a = this.list.find((m) => m.active);
    if (a) return { head, line: a.name, goal: a.def.goal, prog: `${a.n}/${a.total} ${VERB[a.def.kind]}`, active: true };
    if (this.allDone) return { head, line: 'SETOR DO TITÃ ASSEGURADO', goal: 'O TITÃ AGUARDA NA ARENA', prog: '', active: false, done: true };
    const z = this.marks.find((k) => k.kind === 'zone');
    return { head, line: z ? z.name : '', goal: z ? 'PRÓXIMA ZONA · SIGA O MARCADOR DOURADO' : '', prog: '', active: false };
  }
}
