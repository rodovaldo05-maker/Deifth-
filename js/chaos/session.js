// OVERDRIVE — Rally Chaos (Território do Caos): sessão de partida em campo aberto.
// Mesma física dos outros modos (Vehicle) em passo fixo de 60 Hz com interpolação visual; mundo = Arena.
// Sistemas: DamageSystem (vida 1000, mitigação limitada a 65 %, zonas frente/traseira/laterais/rodas/motor com efeitos
// progressivos), WeaponController (armas fictícias, munição, recarga, calor, projéteis reaproveitados), colisões entre
// carros pelo impulso (mesmo solver do modo corrida) com colisão ofensiva pontuável, ScoreSystem (seção 4),
// SpawnManager (reaparece fora da visão do jogador, 5 s, proteção de 3 s cancelada ao atacar), MatchDirector
// (mantém encontros sem teleportar carros visíveis), suprimentos (reparo 25 % em 4 s; munição; voltam em 30 s),
// eventos (zona de pontuação, caça ao líder, tempestade de areia, corrida improvisada) e o chefe com fases sinalizadas.
// Todo dano passa por um evento único {id, tick, atacante, alvo, dano efetivo, tipo}; a pontuação valida e deduplica.
import * as THREE from 'three';
import { Vehicle } from '../physics/vehicle.js';
import { clamp } from '../physics/math.js';
import { buildRuntime, newBuildConfig } from '../data/parts.js';
import { CARS, CAR_BY_ID } from '../data/cars.js';
import { buildCarModel } from '../render/carModel.js';
import { WEAPONS, WeaponState, MAX_DPS, PRIMARY, SECONDARY, validLoadout } from './weapons.js';
import { ScoreBoard, ChaosDrift, BASE } from './score.js';
import { ChaosAI } from './ai.js';
import { requestBurst, pulsarNitroPress } from '../physics/pulsar.js';

export const CHAOS_MODES = {
  ffa: { id: 'ffa', name: 'Todos contra todos', desc: 'Cada um por si. Vence quem tiver mais pontos no fim do tempo.', respawn: true },
  teams: { id: 'teams', name: 'Equipes 4x4', desc: 'Sua equipe (você + 3) contra 4 rivais. Aliados não pontuam e não levam dano seu.', respawn: true, teams: true },
  survival: { id: 'survival', name: 'Sobrevivência', desc: 'Sem reaparecimento. Destruído = fora. Vence quem pontuar mais.', respawn: false },
  boss: { id: 'boss', name: 'Caça ao chefe', desc: 'Um chefe blindado com fases e ataques sinalizados. Destruí-lo vale 5000.', respawn: true, boss: true },
  free: { id: 'free', name: 'Modo livre', desc: 'Exploração sem limite de tempo; eventos podem ser ligados ou desligados.', respawn: true, free: true },
};
const NAMES = ['RAVEN', 'FALCON', 'ZENITH', 'VIPER', 'NOVA', 'KAIJU', 'ORION', 'BLAZE', 'DUNA', 'TROVÃO', 'SÍLEX', 'CORVO', 'ÁRIDO', 'FÚRIA', 'BRASA', 'SAQUE', 'LOBO', 'ESPORA', 'CÁUSTICO', 'RUÍNA', 'GRANITO', 'MIRAGEM', 'VULTO', 'COMETA', 'TUFÃO', 'RASTRO', 'NAVALHA', 'ÉBANO', 'PÓLVORA', 'CÂNION', 'VERTIGO'];
const _Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
const ZONES = ['front', 'rear', 'left', 'right', 'wheels', 'engine'];
const ZONE_HP = { front: 260, rear: 260, left: 240, right: 240, wheels: 220, engine: 260 };

function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class ChaosSession {
  constructor(o) {
    // o: { scene, arena, settings, playerCar, playerCfg, mode, duration (s; 0 = sem limite), count, difficulty, loadout:[a,b], events, seed }
    Object.assign(this, o);
    this.chaos = true; this.track = o.arena; this.laps = 1;
    this.modeDef = CHAOS_MODES[o.mode] || CHAOS_MODES.ffa;
    this.time = 0; this.state = 'countdown'; this.countdown = o.netRole ? 6 : 3.2; // online: tempo para todos carregarem
    this.hz = 60; this.dt = 1 / 60; this.acc = 0; this.tick = 0;
    this.cars = []; this.frameEvents = []; this.netInbox = []; this.score = new ScoreBoard(); this.drift = new ChaosDrift();
    this.proj = []; this.mines = []; this.tracers = []; this.debris = [];
    this.dmgId = 0; this.seenDmg = new Set();
    this.rnd = mulberry(o.seed ?? 12345);
    this.event = null; this.eventT = 50; this.storm = false;
    this.encounterT = 0; this.stats = { encounters: 0, frames: 0 };
    if (this.modeDef.teams) this.count = 8;
    if (this.netRole === 'guest') this.buildFromRoster(o.roster); else this.build();
  }
  emit(e) { this.frameEvents.push(e); }
  // online: evento pessoal para um convidado (dano recebido, acerto confirmado, reaparecimento…), vai no próximo envio
  pev(c, e) { if (c?.remote && this.netHost) (this.netHost.pe[c.remote.pid] ||= []).push(e); }
  allies(a, b) { return a === b || (this.modeDef.teams && a.team === b.team); }

  // ---------------- montagem ----------------
  addCar(carDef, cfg, isPlayer, name, opts = {}) {
    const rt = buildRuntime(carDef, cfg);
    // armamento: massa adicional atualiza massa e inércia (proporcional)
    const kg = (opts.loadout || []).reduce((s, id) => s + (WEAPONS[id]?.kg || 0), 0);
    const k = (rt.mass + kg) / rt.mass; rt.mass += kg; rt.inertia = { x: rt.inertia.x * k, y: rt.inertia.y * k, z: rt.inertia.z * k };
    const v = new Vehicle(rt, this.arena);
    v.modesEnabled = this.settings.brandModes !== false; v.initMode();
    if (isPlayer) Object.assign(v.assists, this.settings.assists);
    else v.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 1, stability: 1 };
    // headless (testes automáticos sem tela): modelo vazio, mesma lógica de jogo
    const model = this.headless ? { root: new THREE.Group(), update() {}, setLOD() {}, setLights() {} } : buildCarModel(carDef, rt, cfg.paint, { aeroLevel: cfg.upgrades.aero | 0, upgrades: cfg.upgrades });
    this.scene.add(model.root);
    const c = {
      v, model, car: carDef, cfg, isPlayer, name, idx: this.cars.length, human: isPlayer, boss: !!opts.boss, team: opts.team ?? this.cars.length,
      alive: true, hp: opts.hp || 1000, maxHp: opts.hp || 1000, zones: { ...ZONE_HP }, partsLost: new Set(),
      // mitigação: blindagem da ficha vira redução limitada (teto 65 %); tecnologias de motor ficam separadas
      mit: clamp(0.08 + (1 - (rt.armor ?? 1)) * 0.7 + (opts.boss ? 0.25 : 0), 0.05, 0.65),
      weapons: (opts.loadout || []).map((id) => new WeaponState(id)),
      respawnT: 0, protectT: 3, empT: 0, repairT: 0, airT: 0, lastHurt: -99, lastImpact: -99, dmgBy: new Map(), dpsWin: new Map(),
      prevPos: new THREE.Vector3(), prevQ: new THREE.Quaternion(), curPos: new THREE.Vector3(), curQ: new THREE.Quaternion(),
      dist: 0, mounts: [], aimYaw: 0, lod: -1,
    };
    if (opts.remote) { c.remote = { pid: opts.remote, last: null, age: 0, fire: [0, 0] }; c.human = true; }
    this.score.init(c);
    this.buildMounts(c);
    this.cars.push(c);
    return c;
  }
  build() {
    const A = this.arena, R = this.rnd;
    const [p1, p2] = validLoadout(...(this.loadout || [])) ? this.loadout : ['mg', 'emp'];
    const n = clamp(this.count | 0, 4, 32);
    this.player = this.addCar(this.playerCar, this.playerCfg, true, this.netRole ? (this.myName || 'ANFITRIÃO') : 'VOCÊ', { loadout: [p1, p2], team: 0 });
    // online (anfitrião): os convidados entram como carros remotos; equipes alternadas a partir do anfitrião
    const teamN = [1, 0];
    (this.humans || []).slice(0, 7).forEach((h, i) => {
      const cd = CAR_BY_ID[h.car] || this.playerCar, cfg = h.cfg || newBuildConfig(cd);
      const lo = validLoadout(...(h.loadout || [])) ? h.loadout : ['mg', 'emp'];
      const team = this.modeDef.teams ? (i % 2 === 0 ? 1 : 0) : this.cars.length;
      if (this.modeDef.teams) teamN[team]++;
      this.addCar(cd, cfg, false, String(h.name || 'CONVIDADO').slice(0, 14), { loadout: lo, team, remote: h.pid });
    });
    // rivais: carros de desempenho parecido (normalização por faixa de potência/massa) e montagem válida sorteada
    const perf = (rt) => rt.stats.peakPower / rt.mass, pp = perf(this.player.v.rt);
    const pool = CARS.filter((c) => c.id !== this.playerCar.id).map((c) => ({ c, d: Math.abs(Math.log(perf(buildRuntime(c, newBuildConfig(c))) / pp)) })).sort((a, b) => a.d - b.d).slice(0, 14);
    const pick = () => pool[(R() * pool.length) | 0].c;
    const loadout = () => { for (;;) { const a = PRIMARY[(R() * PRIMARY.length) | 0], b = SECONDARY[(R() * SECONDARY.length) | 0]; if (validLoadout(a, b)) return [a, b]; } };
    const nAI = Math.max(0, n - this.cars.length - (this.modeDef.boss ? 1 : 0));
    for (let k = 0; k < nAI; k++) {
      const cd = pick(), cfg = newBuildConfig(cd);
      cfg.paint.color = '#' + new THREE.Color().setHSL((k * 0.137 + 0.03) % 1, 0.6, 0.45).getHexString();
      let team = this.cars.length;
      if (this.modeDef.teams) { team = teamN[0] < 4 ? 0 : 1; teamN[team]++; }
      const c = this.addCar(cd, cfg, false, NAMES[k % NAMES.length], { loadout: loadout(), team });
      c.ai = new ChaosAI(c, this, this.difficulty, R);
    }
    if (this.modeDef.boss) {
      const cd = CAR_BY_ID.minogon_minotauro || pick(), cfg = newBuildConfig(cd); cfg.paint.color = '#2a1a12';
      const b = this.addCar(cd, cfg, false, 'CHEFE · COLOSSO', { loadout: ['cannon', 'turret'], hp: 3500, boss: true, team: 99 });
      b.ai = new ChaosAI(b, this, Math.min(3, this.difficulty + 1), R); b.phase = 1; b.barrageT = 0;
    }
    // posições iniciais: jogador perto do centro; demais espalhados em grupos (sem colisão e longe uns dos outros)
    const used = [];
    const place = (c, near) => {
      let best = null;
      for (let t = 0; t < 60; t++) {
        const s = A.spawns[(R() * A.spawns.length) | 0];
        const d0 = near ? Math.hypot(s.x, s.z) : 0;
        if (near && d0 > 500) continue;
        if (used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 40)) continue;
        best = s; break;
      }
      best = best || A.spawns[used.length % A.spawns.length];
      used.push(best);
      this.resetAt(c, best.x, best.z, best.heading);
    };
    place(this.player, true);
    for (const c of this.cars) if (c.remote) place(c, true);   // convidados também começam perto do centro
    for (const c of this.cars) if (!c.isPlayer && !c.remote) place(c, false);
    this.director = new Director(this);
  }
  // online: lista de carros na mesma ordem (índices iguais em todos os aparelhos) e posições iniciais
  rosterList() {
    return this.cars.map((c) => ({ car: c.car.id, cfg: c.cfg, name: c.name, lo: c.weapons.map((w) => w.def.id), team: c.team, hp: c.maxHp, boss: c.boss, pid: c.isPlayer ? 'h' : c.remote?.pid || null, x: +c.v.pos.x.toFixed(2), z: +c.v.pos.z.toFixed(2), h: +Math.atan2(c.v.fwd.x, c.v.fwd.z).toFixed(4) }));
  }
  buildFromRoster(R) {
    for (const r of R) {
      const cd = CAR_BY_ID[r.car] || CARS[0], cfg = r.cfg || newBuildConfig(cd), mine = r.pid === this.me;
      const c = this.addCar(cd, cfg, mine, mine ? (this.myName || r.name) : r.name, { loadout: r.lo, team: r.team, hp: r.hp, boss: r.boss });
      c.human = !!r.pid;
      if (!mine) c.remote = { pid: r.pid, last: null, age: 0, puppet: true };
      else this.player = c;
      this.resetAt(c, r.x, r.z, r.h);
    }
    if (!this.player) this.player = this.cars[0];
    this.director = { update() {}, waypoint: () => ({ x: 0, z: 0 }), quietT: 0 };
  }
  resetAt(c, x, z, heading) {
    const y = this.arena.height(x, z);
    c.v.reset(x, y + c.v.rt.cgHeight + 0.35, z, heading);
    c.v.updateFrame();
    this.syncPrev(c); this.syncCur(c);
  }
  // pontos de montagem: teto (pesada/torreta), frente e laterais (leves), sem atravessar rodas/cabine/aerofólio
  buildMounts(c) {
    const box = c.v.rt.box, roofY = box.y0 + box.y * 0.98, mat = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.7, roughness: 0.35 });
    const acc = new THREE.MeshStandardMaterial({ color: c.boss ? 0xff5a1f : 0x29d8ff, emissive: c.boss ? 0x5a1a05 : 0x06303a, metalness: 0.4, roughness: 0.4 });
    c.weapons.forEach((w, k) => {
      const D = w.def, g = new THREE.Group(), yaw = new THREE.Group(); g.add(yaw);
      const roof = D.slot === 'heavy' || D.turret || (k === 0 && D.slot !== 'util');
      if (roof) g.position.set(0, roofY + 0.02, box.z0 - box.z * 0.08);
      else if (D.kind === 'mine') g.position.set(0, box.y0 - box.y * 0.4, box.z0 - box.z * 0.98);
      else g.position.set(k % 2 ? -box.x * 0.95 : box.x * 0.95, box.y0 - box.y * 0.2, box.z0 + box.z * 0.55);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10), mat); yaw.add(base);
      const L = D.kind === 'proj' ? 0.9 : D.id === 'shotgun' ? 0.55 : D.kind === 'emp' ? 0.25 : 0.7, r = D.kind === 'proj' ? 0.07 : 0.04;
      if (D.kind === 'emp') { const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16), acc); coil.rotation.x = Math.PI / 2; coil.position.y = 0.1; yaw.add(coil); }
      else if (D.kind === 'mine') { const pod = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.25), mat); yaw.add(pod); }
      else {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(D.id === 'rockets' ? 0.42 : 0.22, D.id === 'rockets' ? 0.22 : 0.16, 0.34), mat); housing.position.y = 0.12; yaw.add(housing);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), D.id === 'plasma' ? acc : mat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.13, 0.17 + L / 2); yaw.add(barrel);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 8), acc); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0.13, 0.17 + L); yaw.add(tip);
      }
      c.model.root.add(g);
      c.mounts.push({ g, yaw, muzzle: new THREE.Vector3(0, 0.13, 0.17 + L), turret: !!D.turret || D.slot === 'heavy', rear: D.kind === 'mine' });
    });
  }
  syncPrev(c) { c.prevPos.set(c.v.pos.x, c.v.pos.y, c.v.pos.z); c.prevQ.set(c.v.q.x, c.v.q.y, c.v.q.z, c.v.q.w); }
  syncCur(c) { c.curPos.set(c.v.pos.x, c.v.pos.y, c.v.pos.z); c.curQ.set(c.v.q.x, c.v.q.y, c.v.q.z, c.v.q.w); }
  dispose() {
    this.netHost?.dispose(); this.netGuest?.dispose();
    for (const c of this.cars) {
      this.scene.remove(c.model.root);
      c.model.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map && m.map.dispose(); m.dispose(); }); } });
    }
    this.cars.length = 0;
  }

  // ---------------- laço ----------------
  update(frameDt, input) {
    this.frameEvents.length = 0;
    // online: eventos que chegaram pela rede entre um quadro e outro entram no início do quadro seguinte
    if (this.netInbox.length) { for (const e of this.netInbox) this.frameEvents.push(e); this.netInbox.length = 0; }
    frameDt = Math.min(frameDt, 0.1);
    this.acc += frameDt;
    let steps = 0;
    while (this.acc >= this.dt && steps < 5) {
      for (const c of this.cars) this.syncPrev(c);
      this.fixedStep(this.dt, input);
      for (const c of this.cars) this.syncCur(c);
      this.acc -= this.dt; steps++;
    }
    if (steps === 5) this.acc = 0; // limita passos acumulados (sem aumentar o passo físico)
    return this.acc / this.dt;
  }
  fixedStep(dt, input) {
    if (this.netRole === 'guest') return this.guestStep(dt, input);
    this.tick++;
    const P = this.player;
    if (this.state === 'countdown') {
      const b = Math.ceil(this.countdown); this.countdown -= dt; const a = Math.ceil(this.countdown);
      if (a !== b && a > 0) this.emit({ t: 'count', n: a });
      if (this.countdown <= 0) { this.state = 'running'; this.emit({ t: 'go' }); }
    }
    const running = this.state === 'running';
    if (running) this.time += dt;
    // entradas do jogador
    if (P.alive) {
      const pi = P.v.input;
      pi.throttle = input.throttle; pi.brake = input.brake; pi.steer = input.steer; pi.handbrake = input.handbrake; pi.clutch = input.clutch;
      if (input.modePress) { if (running) P.v.requestMode(); input.modePress = false; }
      if (input.drivePress) { if (running && P.v.pul) requestBurst(P.v); input.drivePress = false; }
      if (P.v.pul) { if (input.nitroPress && running) pulsarNitroPress(P.v); input.nitroPress = false; pi.nitro = 0; }
      else if (this.settings.nitroMode === 'hold') pi.nitro = input.nitro;
      else { if (input.nitroPress) { this.nitroLatch = !this.nitroLatch && P.v.nitro > 0.02; input.nitroPress = false; } if (P.v.nitro <= 0.001) this.nitroLatch = false; pi.nitro = this.nitroLatch ? 1 : 0; }
      if (!running) { pi.handbrake = 1; pi.throttle = Math.min(pi.throttle, 0.3); }
      P.fire = [running && !!input.fire, running && !!input.fire2];
      if (input.reloadPress) { for (const w of P.weapons) w.reload(); input.reloadPress = false; this.emit({ t: 'reload' }); }
      if (input.targetPress) { this.cycleTarget(); input.targetPress = false; }
      P.aimYawIn = input.aimYaw ?? null;
    } else { const pi = P.v.input; pi.throttle = 0; pi.brake = 1; pi.steer = 0; pi.nitro = 0; P.fire = [false, false]; }
    // IA
    for (const c of this.cars) if (c.ai && c.alive) { if (running) c.ai.update(dt); else { c.v.input.throttle = 0; c.v.input.handbrake = 1; } c.fire = running ? c.ai.fire : [false, false]; }
    for (const c of this.cars) if (c.remote) c.fire = running && c.alive ? [!!c.remote.fire[0], !!c.remote.fire[1]] : [false, false];
    // efeitos de dano e EMP nos comandos (nunca tiram todo o controle)
    for (const c of this.cars) if (c.alive) this.applyComponentEffects(c, dt);
    // física
    for (const c of this.cars) {
      if (c.remote) { this.stepRemote(c, dt); if (c.alive) c.dist += Math.hypot(c.v.pos.x - c.prevPos.x, c.v.pos.z - c.prevPos.z); continue; } // convidado: física no aparelho dele
      if (!c.alive) { c.v.input.throttle = 0; c.v.input.brake = 1; c.v.input.nitro = 0; }
      c.v.step(dt);
      if (!c.alive) continue;
      c.dist += Math.hypot(c.v.pos.x - c.prevPos.x, c.v.pos.z - c.prevPos.z);
      if (c.v.flipTime > 3 || c.v.pos.y < this.arena.height(c.v.pos.x, c.v.pos.z) - 8) this.unstuck(c);
    }
    this.collideCars();
    for (const c of this.cars) for (const e of c.v.events) if (e.type === 'wall' && c.alive) {
      // rochas/limite: dano leve no próprio carro; nunca gera pontos de ataque
      if (e.impulse > 2500) { this.hurt(null, c, Math.min(80, (e.impulse - 2500) / 220), 'rock', c.v.fwd.x, c.v.fwd.z); c.lastImpact = this.time; }
      if (c.isPlayer && e.impulse > 1500) this.emit({ t: 'wall', impulse: e.impulse, x: e.x, y: e.y, z: e.z, player: true });
    }
    if (!running) return;
    // armas e projéteis
    for (const c of this.cars) { for (const w of c.weapons) w.update(dt); if (c.alive) this.fireWeapons(c); }
    this.stepProjectiles(dt); this.stepMines(dt);
    // pontuação contínua (drift, saltos), combo, proteção, reaparecimento, suprimentos
    for (const c of this.cars) this.perCar(c, dt);
    this.stepSupplies(dt);
    this.director.update(dt);
    this.stepEvents(dt);
    if (this.modeDef.boss) this.stepBoss(dt);
    // fim de partida
    const limit = this.duration > 0 && !this.modeDef.free ? this.duration : 0;
    if (limit && this.time >= limit) this.finish('tempo');
    if (this.modeDef.survival) {
      const alive = this.cars.filter((c) => c.alive || c.respawnT > 0);
      if (this.netRole) { if (alive.length <= 1 || !this.cars.some((c) => c.human && c.alive)) this.finish(alive.length <= 1 ? 'último de pé' : 'todos os jogadores eliminados'); }
      else if (!this.player.alive || alive.length <= 1) this.finish(this.player.alive ? 'último de pé' : 'eliminado');
    }
    if (this.modeDef.boss && this.bossDown) this.finish('chefe destruído');
  }
  finish(reason) { if (this.state === 'over') return; this.state = 'over'; this.endReason = reason; this.emit({ t: 'matchOver', reason }); }

  applyComponentEffects(c, dt) {
    if (c.remote) { // anfitrião: efeitos físicos rodam no aparelho do convidado; aqui só os temporizadores e o reparo
      if (c.empT > 0) c.empT -= dt;
      if (c.repairT > 0) { c.repairT -= dt; c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.25 * dt / 4); for (const k of ZONES) c.zones[k] = Math.min(ZONE_HP[k], c.zones[k] + ZONE_HP[k] * 0.25 * dt / 4); }
      return;
    }
    const I = c.v.input, z = c.zones;
    const eng = 1 - z.engine / ZONE_HP.engine;                     // motor danificado reduz torque (até −45 %)
    if (c.v.pul) {
      // PULSAR: zona do motor → motor dianteiro; traseira → motor traseiro e estabilizadores (Dual Core redistribui)
      c.v.pul.integ[0] = Math.min(c.v.pul.integ[0], 1 - eng * 0.75); c.v.pul.integ[1] = Math.min(c.v.pul.integ[1], 1 - (1 - z.rear / ZONE_HP.rear) * 0.75);
      c.v.pul.stabBroken = z.rear <= 0; // estabilizadores avariados ficam recolhidos
    } else I.throttle *= 1 - 0.45 * eng;
    if (c.empT > 0) { c.empT -= dt; I.throttle *= 0.8; c.v.assists.stability = Math.min(c.v.assists.stability, 0); c.empOn = true; }
    else if (c.empOn) { c.empOn = false; c.v.assists.stability = c.isPlayer ? this.settings.assists.stability : 1; }
    // laterais/suspensão danificadas: leve puxada para o lado avariado (sem travar a direção)
    const pull = ((1 - z.left / ZONE_HP.left) - (1 - z.right / ZONE_HP.right)) * 0.08;
    I.steer = clamp(I.steer + pull, -1, 1);
    // pneus danificados: perda de aderência (desgaste) até ~22 %
    const wd = 1 - z.wheels / ZONE_HP.wheels; for (const w of c.v.wheels) w.wear = Math.max(w.wear, wd * 0.9);
    if (c.repairT > 0) { c.repairT -= dt; c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.25 * dt / 4); for (const k of ZONES) c.zones[k] = Math.min(ZONE_HP[k], c.zones[k] + ZONE_HP[k] * 0.25 * dt / 4); }
  }

  // ---------------- armas ----------------
  // mira: assistida (alvo no cone à frente, troca manual) ou pelo mouse (ângulo relativo à frente)
  pickTarget(c, cone = 0.9, range = 160) {
    const v = c.v; let best = null, bs = -Infinity;
    for (const o of this.cars) {
      if (o === c || !o.alive || this.allies(o, c)) continue;
      const dx = o.v.pos.x - v.pos.x, dz = o.v.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > range) continue;
      const f = (dx * v.fwd.x + dz * v.fwd.z) / (d || 1); if (f < cone) continue;
      if (!this.arena.lineOfSight(v.pos.x, v.pos.y + 1, v.pos.z, o.v.pos.x, o.v.pos.y + 1, o.v.pos.z)) continue; // assistência não atravessa obstáculos
      const s = f * 2 - d / range + (o === c.lockTarget ? 0.5 : 0);
      if (s > bs) { bs = s; best = o; }
    }
    return best;
  }
  cycleTarget() {
    const P = this.player, list = this.cars.filter((o) => o !== P && o.alive && !this.allies(o, P) && Math.hypot(o.v.pos.x - P.v.pos.x, o.v.pos.z - P.v.pos.z) < 160).sort((a, b) => Math.hypot(a.v.pos.x - P.v.pos.x, a.v.pos.z - P.v.pos.z) - Math.hypot(b.v.pos.x - P.v.pos.x, b.v.pos.z - P.v.pos.z));
    if (!list.length) { P.lockTarget = null; return; }
    const i = list.indexOf(P.lockTarget); P.lockTarget = list[(i + 1) % list.length];
  }
  aimFor(c) {
    // jogador: mouse (yaw manual) > alvo travado > alvo assistido; IA: alvo da decisão
    if (c.isPlayer || (c.remote && !c.remote.puppet)) {
      if (c.aimYawIn != null) {
        const a = c.aimYawIn, v = c.v, dx = v.fwd.x * Math.cos(a) - v.right.x * Math.sin(a), dz = v.fwd.z * Math.cos(a) - v.right.z * Math.sin(a);
        // alvo mais próximo da linha do mouse (±8°)
        let best = null, bd = 0.99;
        for (const o of this.cars) { if (o === c || !o.alive || this.allies(o, c)) continue; const ox = o.v.pos.x - v.pos.x, oz = o.v.pos.z - v.pos.z, d = Math.hypot(ox, oz); if (d > 170) continue; const f = (ox * dx + oz * dz) / d; if (f > bd) { bd = f; best = o; } }
        return { target: best, dir: { x: dx, z: dz }, err: 0.01 };
      }
      const t = c.lockTarget && c.lockTarget.alive ? c.lockTarget : this.pickTarget(c, this.settings.aimAssist === false ? 0.985 : 0.82);
      c.curTarget = t;
      return { target: t, err: 0.012 };
    }
    return c.ai?.aim || null;
  }
  fireWeapons(c) {
    if (!c.fire || (!c.fire[0] && !c.fire[1])) { this.aimMounts(c, null); return; }
    const aim = this.aimFor(c);
    this.aimMounts(c, aim);
    c.weapons.forEach((w, k) => {
      if (!c.fire[k]) return;
      const D = w.def;
      if (!w.ready) { if (w.ammo <= 0 && w.reloadT <= 0) w.reload(); return; }
      w.fire();
      if (c.protectT > 0) c.protectT = 0; // atacar cancela a proteção de reaparecimento
      // emissor no espaço do mundo pela pose FÍSICA atual (montagem + giro da torreta), sem depender do quadro renderizado
      const m = c.mounts[k], muzzle = new THREE.Vector3().copy(m.muzzle).applyAxisAngle(_Y, m.yaw.rotation.y).add(m.g.position);
      _q.set(c.v.q.x, c.v.q.y, c.v.q.z, c.v.q.w); muzzle.applyQuaternion(_q); muzzle.x += c.v.pos.x; muzzle.y += c.v.pos.y; muzzle.z += c.v.pos.z;
      // direção: para o alvo (com erro de mira) ou para frente/ângulo do mouse
      let dx = c.v.fwd.x, dy = 0, dz = c.v.fwd.z;
      const T = aim?.target;
      if (T && !m.rear) { const tx = T.v.pos.x + T.v.vel.x * (D.speed ? Math.hypot(T.v.pos.x - muzzle.x, T.v.pos.z - muzzle.z) / D.speed : 0), tz = T.v.pos.z + T.v.vel.z * (D.speed ? Math.hypot(T.v.pos.x - muzzle.x, T.v.pos.z - muzzle.z) / D.speed : 0); dx = tx - muzzle.x; dy = T.v.pos.y + 0.3 - muzzle.y; dz = tz - muzzle.z; }
      else if (aim?.dir && !m.rear) { dx = aim.dir.x; dz = aim.dir.z; }
      if (m.rear) { dx = -c.v.fwd.x; dz = -c.v.fwd.z; }
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const err = (aim?.err ?? 0.03) + (D.spread || 0) * 0.35;
      const style = c.isPlayer && this.drift.on;
      this.emit({ t: 'shot', w: D.id, x: muzzle.x, y: muzzle.y, z: muzzle.z, player: c.isPlayer, c: c.idx, d: Math.hypot(muzzle.x - this.player.v.pos.x, muzzle.z - this.player.v.pos.z) });
      if (D.kind === 'hitscan') {
        const n = D.pellets || 1;
        for (let p = 0; p < n; p++) {
          const ex = dx + (this.rnd() - 0.5) * 2 * err, ey = dy + (this.rnd() - 0.5) * err, ez = dz + (this.rnd() - 0.5) * 2 * err, el = Math.hypot(ex, ey, ez);
          const hit = this.raycastCars(c, muzzle.x, muzzle.y, muzzle.z, ex / el, ey / el, ez / el, D.range);
          const end = hit ? hit.t : D.range;
          this.tracers.push({ a: muzzle.clone(), b: new THREE.Vector3(muzzle.x + ex / el * end, muzzle.y + ey / el * end, muzzle.z + ez / el * end), life: 0.06, w: D.id });
          if (this.netHost) this.netHost.tracer(muzzle, ex / el * end, ey / el * end, ez / el * end, D.id);
          if (hit) this.hurt(c, hit.car, D.dmg / n, D.id, ex, ez, style, hit.p);
        }
      } else if (D.kind === 'proj') {
        this.proj.push({ owner: c, def: D, x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: dx * D.speed + c.v.vel.x, vy: dy * D.speed, vz: dz * D.speed + c.v.vel.z, life: D.range / D.speed + 0.15, target: D.homing ? T : null, style });
      } else if (D.kind === 'emp') {
        for (const o of this.cars) { if (o === c || !o.alive || this.allies(o, c)) continue; if (Math.hypot(o.v.pos.x - c.v.pos.x, o.v.pos.z - c.v.pos.z) < D.range) { o.empT = D.dur; this.emit({ t: 'emp', x: o.v.pos.x, y: o.v.pos.y, z: o.v.pos.z, victim: o.isPlayer }); this.pev(o, { t: 'emp', victim: true, dur: D.dur }); } }
        this.emit({ t: 'empPulse', x: c.v.pos.x, y: c.v.pos.y, z: c.v.pos.z, player: c.isPlayer, c: c.idx });
      } else if (D.kind === 'mine') {
        this.mines.push({ owner: c, def: D, x: muzzle.x - c.v.fwd.x * 1.2, z: muzzle.z - c.v.fwd.z * 1.2, y: this.arena.height(muzzle.x, muzzle.z) + 0.15, life: D.life, arm: 0.6 });
      }
    });
  }
  aimMounts(c, aim) {
    // torreta acompanha o alvo com interpolação; armas fixas apontam para frente
    const T = aim?.target;
    for (const m of c.mounts) {
      let want = 0;
      if (m.turret && T) { const lx = (T.v.pos.x - c.v.pos.x) * c.v.right.x + (T.v.pos.z - c.v.pos.z) * c.v.right.z, lz = (T.v.pos.x - c.v.pos.x) * c.v.fwd.x + (T.v.pos.z - c.v.pos.z) * c.v.fwd.z; want = Math.atan2(lx, lz); }
      else if (m.turret && aim?.dir) { const lx = aim.dir.x * c.v.right.x + aim.dir.z * c.v.right.z, lz = aim.dir.x * c.v.fwd.x + aim.dir.z * c.v.fwd.z; want = Math.atan2(lx, lz); }
      if (m.rear) want = Math.PI;
      let d = want - m.yaw.rotation.y; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      m.yaw.rotation.y += d * 0.25;
    }
  }
  // raio contra os carros (3 esferas ao longo do comprimento), cortado pela linha de visada da arena
  raycastCars(src, ox, oy, oz, dx, dy, dz, range) {
    let best = null;
    for (const o of this.cars) {
      if (o === src || !o.alive) continue;
      const V = o.v, r = V.rt.box.x * 1.05, L = V.rt.box.z - r * 0.5, z0 = V.rt.box.z0;
      for (let k = -1; k <= 1; k++) {
        const cx = V.pos.x + V.fwd.x * (z0 + k * L), cy = V.pos.y + 0.25, cz = V.pos.z + V.fwd.z * (z0 + k * L);
        const mx = cx - ox, my = cy - oy, mz = cz - oz, t = mx * dx + my * dy + mz * dz;
        if (t < 0 || t > range) continue;
        const qx = mx - dx * t, qy = my - dy * t, qz = mz - dz * t;
        if (qx * qx + qy * qy + qz * qz > r * r) continue;
        if (!best || t < best.t) best = { car: o, t, p: { x: ox + dx * t, y: oy + dy * t, z: oz + dz * t } };
      }
    }
    if (best && !this.arena.lineOfSight(ox, oy, oz, best.p.x, best.p.y, best.p.z)) return null;
    return best;
  }
  stepProjectiles(dt) {
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      if (p.target && p.target.alive) { // foguete: correção leve de rumo
        const tx = p.target.v.pos.x - p.x, ty = p.target.v.pos.y + 0.3 - p.y, tz = p.target.v.pos.z - p.z, l = Math.hypot(tx, ty, tz) || 1, sp = p.def.speed;
        p.vx += (tx / l * sp - p.vx) * p.def.homing * dt * 2; p.vy += (ty / l * sp - p.vy) * p.def.homing * dt * 2; p.vz += (tz / l * sp - p.vz) * p.def.homing * dt * 2;
      }
      const sx = p.vx * dt, sy = p.vy * dt, sz = p.vz * dt, sl = Math.hypot(sx, sy, sz) || 1;
      const hit = this.raycastCars(p.owner, p.x, p.y, p.z, sx / sl, sy / sl, sz / sl, sl);
      p.x += sx; p.y += sy; p.z += sz; p.life -= dt;
      const ground = this.arena.height(p.x, p.z);
      let rock = false; for (const r of this.arena.rocksNear(p.x, p.z, 1)) if (r.solid && Math.hypot(p.x - r.x, p.z - r.z) < r.r && p.y < r.y + r.h) rock = true;
      if (hit) { this.hurt(p.owner, hit.car, p.def.dmg, p.def.id, p.vx, p.vz, p.style, hit.p); this.emit({ t: 'impact', w: p.def.id, x: hit.p.x, y: hit.p.y, z: hit.p.z, big: p.def.dmg >= 60 }); this.proj.splice(i, 1); }
      else if (p.y < ground || rock || p.life <= 0) { this.emit({ t: 'impact', w: p.def.id, x: p.x, y: Math.max(p.y, ground), z: p.z, big: p.def.dmg >= 60, miss: true }); this.proj.splice(i, 1); }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) { this.tracers[i].life -= this.dt; if (this.tracers[i].life <= 0) this.tracers.splice(i, 1); }
  }
  stepMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i]; m.life -= dt; m.arm -= dt;
      if (m.life <= 0) { this.mines.splice(i, 1); continue; }
      if (m.arm > 0) continue;
      for (const o of this.cars) {
        if (o === m.owner || !o.alive || this.allies(o, m.owner)) continue;
        if (Math.hypot(o.v.pos.x - m.x, o.v.pos.z - m.z) < m.def.range) { this.hurt(m.owner, o, m.def.dmg, 'mine', o.v.vel.x, o.v.vel.z); this.emit({ t: 'impact', w: 'mine', x: m.x, y: m.y, z: m.z, big: true }); this.mines.splice(i, 1); break; }
      }
    }
  }

  // ---------------- dano ----------------
  // evento único de dano: {id, tick, atacante, alvo, dano efetivo, tipo}. A pontuação só considera eventos válidos.
  hurt(attacker, target, dmg, type, dirx = 0, dirz = 1, style = false, at = null) {
    if (!target.alive || dmg <= 0) return 0;
    if (attacker && (attacker === target || this.allies(attacker, target))) return 0;      // autoataque/aliado: sem dano
    if (target.protectT > 0) return 0;                                                       // invulnerável: sem dano nem pontos
    // teto de dano por segundo por atacante→alvo (armas); colisões e rochas ficam fora do teto
    if (attacker && WEAPONS[type]) {
      const k = attacker.idx, win = (target.dpsWin.get(k) || []).filter((e) => this.time - e.t < 1);
      const sum = win.reduce((s, e) => s + e.d, 0); dmg = Math.min(dmg, Math.max(0, MAX_DPS - sum)); win.push({ t: this.time, d: dmg }); target.dpsWin.set(k, win);
      if (dmg <= 0) return 0;
    }
    // zona atingida pela direção de chegada no referencial do alvo (+x = esquerda)
    const V = target.v, lx = -(dirx * V.right.x + dirz * V.right.z), lz = -(dirx * V.fwd.x + dirz * V.fwd.z);
    let zone = Math.abs(lz) > Math.abs(lx) ? (lz > 0 ? 'front' : 'rear') : (lx > 0 ? 'left' : 'right');
    if (this.rnd() < 0.18) zone = 'wheels'; else if (zone === 'front' && this.rnd() < 0.35) zone = 'engine';
    let eff = dmg * (1 - target.mit);
    if (target.boss && zone === 'engine') eff *= 1.5; // componente vulnerável do chefe
    const ev = { id: ++this.dmgId, tick: this.tick, attacker: attacker?.idx ?? -1, target: target.idx, dmg: eff, type, zone };
    if (this.seenDmg.has(ev.id)) return 0; this.seenDmg.add(ev.id); if (this.seenDmg.size > 4000) this.seenDmg.clear();
    target.hp -= eff; target.lastHurt = this.time; target.repairT = 0; // dano interrompe o reparo
    if (type === 'ram' || type === 'rock') target.lastImpact = this.time;
    const before = target.zones[zone];
    target.zones[zone] = Math.max(0, before - eff * 0.55);
    if (attacker) {
      const rec = target.dmgBy.get(attacker.idx) || { dmg: 0, t: 0, c: attacker }; rec.dmg += eff; rec.t = this.time; target.dmgBy.set(attacker.idx, rec);
      if (WEAPONS[type]) this.score.hit(attacker, target, this.time, style);
      if (before > 0 && target.zones[zone] <= 0 && !target.partsLost.has(zone)) { target.partsLost.add(zone); this.score.add(attacker, 'part', BASE.part, this.time); this.emit({ t: 'part', zone, victim: target.isPlayer, attacker: attacker.isPlayer }); this.pev(target, { t: 'part', zone, victim: true }); this.pev(attacker, { t: 'part', zone, attacker: true }); }
    }
    if (target.isPlayer) this.emit({ t: 'hurt', dmg: eff, dirx, dirz, type });
    if (attacker?.isPlayer && WEAPONS[type]) this.emit({ t: 'hitConfirm' });
    this.pev(target, { t: 'hurt', dmg: +eff.toFixed(1), dirx: +dirx.toFixed(2), dirz: +dirz.toFixed(2), type });
    if (attacker && WEAPONS[type]) this.pev(attacker, { t: 'hitConfirm' });
    if (target.hp <= 0) this.destroy(target, attacker);
    return eff;
  }
  destroy(c, killer) {
    c.alive = false; c.hp = 0; c.respawnT = this.modeDef.respawn && !c.temp ? 5 : 0; c.deadT = 0;
    const assistants = [];
    for (const [, rec] of c.dmgBy) if (rec.c !== killer && this.time - rec.t < 10 && rec.dmg >= 100 && rec.c.alive !== undefined && !this.allies(rec.c, c)) assistants.push(rec.c);
    if (killer && !this.allies(killer, c)) this.score.kill(killer, c, this.time, assistants);
    else this.score.feed.unshift({ t: this.time, text: `${c.name} foi destruído`, me: c.isPlayer });
    this.score.death(c);
    c.dmgBy.clear();
    if (c.boss) this.bossDown = true;
    if (c.convoy && killer && !this.allies(killer, c) && (killer.convoyBonus || 0) < 1500) { killer.convoyBonus = (killer.convoyBonus || 0) + 500; this.score.add(killer, 'event', 500, this.time, { combo: false }); }
    if (this.event?.kind === 'leader' && this.event.leader === c && killer) { this.score.add(killer, 'event', 1000, this.time); this.emit({ t: 'eventDone', text: `${killer.name} derrubou o líder!` }); this.event = null; this.eventT = 70; }
    this.emit({ t: 'destroyed', x: c.v.pos.x, y: c.v.pos.y, z: c.v.pos.z, player: c.isPlayer, killerPlayer: killer?.isPlayer, name: c.name, idx: c.idx, killer: killer?.idx ?? -1 });
    // destroços visuais (sem física pesada) e o carro desativado
    for (let k = 0; k < 7; k++) this.debris.push({ x: c.v.pos.x, y: c.v.pos.y + 0.5, z: c.v.pos.z, vx: (this.rnd() - 0.5) * 12 + c.v.vel.x * 0.4, vy: 4 + this.rnd() * 6, vz: (this.rnd() - 0.5) * 12 + c.v.vel.z * 0.4, life: 6, s: 0.2 + this.rnd() * 0.35 });
    if (this.debris.length > 120) this.debris.splice(0, this.debris.length - 120);
  }
  respawnCar(c) {
    // fora da visão imediata do jogador, sem colisão, longe de outros carros
    const P = this.player.v, A = this.arena;
    let best = null, bs = -Infinity;
    for (let t = 0; t < 40; t++) {
      const s = A.spawns[(this.rnd() * A.spawns.length) | 0];
      const dx = s.x - P.pos.x, dz = s.z - P.pos.z, d = Math.hypot(dx, dz);
      if (!c.isPlayer && (d < 140 || (d < 400 && (dx * P.fwd.x + dz * P.fwd.z) / d > 0.4))) continue;
      if (this.cars.some((o) => o !== c && o.alive && Math.hypot(o.v.pos.x - s.x, o.v.pos.z - s.z) < 35)) continue;
      const score = -Math.abs(d - (c.isPlayer ? 300 : 450));
      if (score > bs) { bs = score; best = s; }
    }
    best = best || A.spawns[0];
    this.resetAt(c, best.x, best.z, Math.atan2(-best.x, -best.z));
    c.alive = true; c.hp = c.maxHp; c.zones = { ...ZONE_HP }; c.partsLost.clear(); c.protectT = 3; c.empT = 0; c.repairT = 0;
    for (const w of c.weapons) w.refill();
    c.v.nitro = 1; c.v.damage = 0; for (const w of c.v.wheels) w.wear = 0;
    if (c.v.pul) { c.v.pul.integ = [1, 1]; c.v.pul.nitroF = c.v.pul.nitroR = 1; c.v.pul.stabBroken = false; }
    if (c.isPlayer) this.emit({ t: 'respawned' });
    if (c.remote && this.netHost) { this.pev(c, { t: 'respawned' }); this.netHost.teleport(c); }
  }
  unstuck(c) { if (c.isPlayer) this.emit({ t: 'unstuck' }); const p = c.v.pos; this.resetAt(c, p.x + 3, p.z + 3, Math.atan2(c.v.fwd.x, c.v.fwd.z)); }
  manualRespawn() { const P = this.player; if (P.alive) this.unstuck(P); }

  // colisões entre carros: mesmo modelo de impulso do modo corrida; dano pela energia do impulso; pontua a colisão
  // ofensiva (quem avança contra o outro) uma vez por par a cada 3 s e só acima de um impacto relativo mínimo
  collideCars() {
    const cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a].v, B = cs[b].v;
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
      if (dx * dx + dz * dz > 64 || Math.abs(B.pos.y - A.pos.y) > 2.5) continue;
      const circles = (V) => { const r = V.rt.box.x * 0.95, L = V.rt.box.z - r * 0.6, z0 = V.rt.box.z0; return [-1, 0, 1].map((k) => ({ x: V.pos.x + V.fwd.x * (z0 + k * L), z: V.pos.z + V.fwd.z * (z0 + k * L), r })); };
      const ca = circles(A), cb = circles(B);
      let done = false;
      for (const p of ca) { for (const q of cb) {
        const ex = q.x - p.x, ez = q.z - p.z, d = Math.hypot(ex, ez), min = p.r + q.r;
        if (d >= min || d < 1e-4) continue;
        const nx = ex / d, nz = ez / d, pen = min - d, mA = A.rt.mass, mB = B.rt.mass, tot = mA + mB;
        A.pos.x -= nx * pen * mB / tot; A.pos.z -= nz * pen * mB / tot; B.pos.x += nx * pen * mA / tot; B.pos.z += nz * pen * mA / tot;
        const rv = (B.vel.x - A.vel.x) * nx + (B.vel.z - A.vel.z) * nz;
        if (rv < 0 && !done) {
          done = true;
          const j = -1.3 * rv / (1 / mA + 1 / mB);
          A.vel.x -= j * nx / mA; A.vel.z -= j * nz / mA; B.vel.x += j * nx / mB; B.vel.z += j * nz / mB;
          const cx = (p.x + q.x) / 2 - A.pos.x, cz = (p.z + q.z) / 2 - A.pos.z; A.angVel.y += (cz * (-j * nx) - cx * (-j * nz)) / A.rt.inertia.y * 0.5;
          const cx2 = (p.x + q.x) / 2 - B.pos.x, cz2 = (p.z + q.z) / 2 - B.pos.z; B.angVel.y += (cz2 * (j * nx) - cx2 * (j * nz)) / B.rt.inertia.y * 0.5;
          const ca2 = cs[a], cb2 = cs[b];
          ca2.lastImpact = cb2.lastImpact = this.time;
          // quem avançou mais na direção do outro é o agressor
          const aIn = A.vel.x * nx + A.vel.z * nz, bIn = -(B.vel.x * nx + B.vel.z * nz);
          const att = aIn >= bIn ? ca2 : cb2, vic = att === ca2 ? cb2 : ca2;
          if (j > 2500) {
            const dmg = Math.min(220, (j - 2500) / 140);
            if (ca2.alive && cb2.alive && !this.allies(ca2, cb2)) {
              this.hurt(att, vic, dmg * 0.65, 'ram', att === ca2 ? nx : -nx, att === ca2 ? nz : -nz);
              this.hurt(null, att, dmg * 0.25, 'rock', att === ca2 ? -nx : nx, att === ca2 ? -nz : nz);
              if (-rv > 6 && att.alive && vic.protectT <= 0) this.score.ram(att, vic, this.time);
            }
            if (ca2.isPlayer || cb2.isPlayer) this.emit({ t: 'carhit', impulse: j, x: (p.x + q.x) / 2, y: A.pos.y, z: (p.z + q.z) / 2, player: true });
          }
        }
      } }
    }
  }

  // ---------------- por carro: drift, saltos, combo, proteção, reaparecimento ----------------
  perCar(c, dt) {
    if (!c.alive) {
      c.deadT += dt;
      if (this.modeDef.respawn && c.respawnT > 0) { c.respawnT -= dt; if (c.respawnT <= 0) this.respawnCar(c); }
      return;
    }
    if (c.protectT > 0) c.protectT -= dt;
    this.score.tick(c, dt);
    if (c.remote) return; // convidado: drift/saltos medidos no aparelho dele e enviados ao anfitrião
    // drift (todos pontuam; o do jogador alimenta o HUD)
    const d = c.isPlayer ? this.drift : (c.cd || (c.cd = new ChaosDrift()));
    const near = c.isPlayer ? this.nearList(c) : [];
    const r = d.update(c, dt, this.time, near);
    if (r.pts) this.score.add(c, 'drift', r.pts, this.time);
    if (r.prox) this.score.add(c, 'prox', BASE.prox * r.prox, this.time);
    c.sc.driftMax = Math.max(c.sc.driftMax, d.best);
    if (d.on && !c.v.nitroActive) c.v.nitro = Math.min(1, c.v.nitro + dt * 0.04);
    // salto com aterrissagem válida (≥ 0,6 s no ar, pousa com metade das rodas, de pé)
    const contacts = c.v.wheels.filter((w) => w.contact).length;
    if (contacts === 0) c.airT += dt;
    else { if (c.airT > 0.6 && contacts >= c.v.wheels.length / 2 && c.v.up.y > 0.85) { this.score.add(c, 'jump', BASE.jump, this.time); if (c.isPlayer) this.emit({ t: 'jump', air: c.airT }); } c.airT = 0; }
    // limite do mapa
    if (c.isPlayer) { const e = this.arena.edgeDist(c.v.pos.x, c.v.pos.z); if (e < 0) this.emit({ t: 'edge' }); }
  }
  nearList(c) {
    const out = [], v = c.v;
    for (const r of this.arena.rocksNear(v.pos.x, v.pos.z, 10)) if (r.solid) out.push({ key: 'r' + r.x.toFixed(0) + r.z.toFixed(0), d: Math.hypot(r.x - v.pos.x, r.z - v.pos.z) - r.r - v.rt.box.x });
    for (const o of this.cars) if (o !== c && o.alive && !this.allies(o, c)) { const d = Math.hypot(o.v.pos.x - v.pos.x, o.v.pos.z - v.pos.z) - 2 * v.rt.box.x; if (d < 6) out.push({ key: 'c' + o.idx, d }); }
    return out;
  }
  nearestSupply(c, type) {
    let best = null, bd = Infinity;
    for (const s of this.arena.supplies) { if (s.t > 0 || (type && s.type !== type)) continue; const d = Math.hypot(s.x - c.v.pos.x, s.z - c.v.pos.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  stepSupplies(dt) {
    for (const s of this.arena.supplies) {
      if (s.t > 0) { s.t -= dt; continue; }
      for (const c of this.cars) {
        if (!c.alive || Math.hypot(s.x - c.v.pos.x, s.z - c.v.pos.z) > s.r + 2) continue;
        if (s.type === 'repair') { if (c.hp >= c.maxHp * 0.98) continue; c.repairT = 4; }
        else { if (c.weapons.every((w) => w.ammo >= w.def.cap)) continue; for (const w of c.weapons) w.refill(); }
        s.t = 30; if (c.isPlayer) this.emit({ t: 'supply', type: s.type }); this.pev(c, { t: 'supply', type: s.type });
        break;
      }
    }
  }

  // ---------------- eventos (sinalizados com antecedência; recompensas limitadas; opcionais) ----------------
  stepEvents(dt) {
    if (!this.events || this.modeDef.survival) return;
    const P = this.player.v;
    if (this.event) {
      const e = this.event; e.t -= dt;
      if (e.warn > 0) { e.warn -= dt; if (e.warn <= 0) this.emit({ t: 'eventStart', text: e.title }); return; }
      if (e.kind === 'zone') for (const c of this.cars) if (c.alive && Math.hypot(c.v.pos.x - e.x, c.v.pos.z - e.z) < e.r) { c.zoneAcc = (c.zoneAcc || 0) + dt; if (c.zoneAcc >= 1 && (c.zoneTot || 0) < 1500) { c.zoneAcc = 0; c.zoneTot = (c.zoneTot || 0) + 50; this.score.add(c, 'event', 50, this.time, { combo: false }); } }
      if (e.kind === 'race' && e.target && Math.hypot(P.pos.x - e.x, P.pos.z - e.z) < 18) { this.score.add(this.player, 'event', 1500, this.time); this.emit({ t: 'eventDone', text: 'CORRIDA IMPROVISADA: +1500' }); this.event = null; this.eventT = 80; return; }
      if (e.kind === 'convoy' && e.convoy.every((c) => !c.alive)) { this.emit({ t: 'eventDone', text: 'COMBOIO DESTRUÍDO' }); e.t = 0; }
      if (e.t <= 0) { if (e.kind === 'storm') this.storm = false; if (e.kind === 'convoy') this.removeConvoy(e); this.emit({ t: 'eventEnd', text: e.title }); this.event = null; this.eventT = 70 + this.rnd() * 30; }
      if (e.kind === 'storm') this.storm = e.warn <= 0;
      return;
    }
    this.eventT -= dt; if (this.eventT > 0 || this.state !== 'running') return;
    const kinds = this.netRole ? ['zone', 'leader', 'storm'] : ['zone', 'leader', 'storm', 'race', 'convoy'], kind = kinds[(this.rnd() * kinds.length) | 0];
    const ang = this.rnd() * 6.28, rad = 250 + this.rnd() * 450;
    const x = clamp(P.pos.x + Math.cos(ang) * rad, -1900, 1900), z = clamp(P.pos.z + Math.sin(ang) * rad, -1900, 1900);
    const order = this.ranking();
    const titles = { zone: 'ZONA DE PONTUAÇÃO', leader: 'CAÇA AO LÍDER', storm: 'TEMPESTADE DE AREIA', race: 'CORRIDA IMPROVISADA', convoy: 'COMBOIO INIMIGO' };
    this.event = { kind, title: titles[kind], x, z, r: 60, t: kind === 'race' ? 60 : kind === 'convoy' ? 90 : 40, warn: 5, leader: kind === 'leader' ? order[0] : null, target: kind === 'race' };
    if (kind === 'convoy') this.spawnConvoy(this.event);
    this.emit({ t: 'eventWarn', text: `${titles[kind]} EM 5 s`, kind });
  }
  // comboio inimigo: 3 veículos pesados blindados (equipe própria, hostil a todos) atravessando a arena entre dois pontos;
  // cada um destruído vale a destruição normal + 500 de evento (teto do evento: 3 × 500); somem no fim do evento
  spawnConvoy(e) {
    const P = this.player.v, a = this.rnd() * 6.28, d = 450;
    let sx = clamp(P.pos.x + Math.cos(a) * d, -1900, 1900), sz = clamp(P.pos.z + Math.sin(a) * d, -1900, 1900);
    { let best = null, bd = Infinity; for (const sp of this.arena.spawns) { const dd = Math.hypot(sp.x - sx, sp.z - sz); if (dd < bd) { bd = dd; best = sp; } } if (best) { sx = best.x; sz = best.z; } } // ponto validado (sem rochas)
    const tx = clamp(P.pos.x - Math.cos(a) * d, -1900, 1900), tz = clamp(P.pos.z - Math.sin(a) * d, -1900, 1900);
    e.x = (sx + tx) / 2; e.z = (sz + tz) / 2; e.from = { x: sx, z: sz }; e.to = { x: tx, z: tz }; e.convoy = [];
    const pool = ['minogon_minotauro', 'tempest_estrondo', 'terravox_canyon'].map((id) => CAR_BY_ID[id]).filter(Boolean);
    const head = Math.atan2(tx - sx, tz - sz);
    for (let k = 0; k < 3; k++) {
      const cd = pool[k % pool.length], cfg = newBuildConfig(cd); cfg.paint.color = '#3a3226';
      const c = this.addCar(cd, cfg, false, `COMBOIO ${k + 1}`, { loadout: ['turret', 'mine'], hp: 1400, team: 98 });
      c.convoy = { to: e.to }; c.ai = new ChaosAI(c, this, this.difficulty, this.rnd);
      this.resetAt(c, sx - Math.sin(head) * k * 9, sz - Math.cos(head) * k * 9, head);
      c.protectT = 0; c.temp = true;
      e.convoy.push(c);
    }
  }
  removeConvoy(e) {
    for (const c of e.convoy || []) {
      const i = this.cars.indexOf(c); if (i < 0) continue;
      this.cars.splice(i, 1); this.scene.remove(c.model.root);
      c.model.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map && m.map.dispose(); m.dispose(); }); } });
    }
  }
  stepBoss(dt) {
    const b = this.cars.find((c) => c.boss); if (!b || !b.alive) return;
    const r = b.hp / b.maxHp, ph = r > 0.66 ? 1 : r > 0.33 ? 2 : 3;
    if (ph !== b.phase) { b.phase = ph; this.emit({ t: 'bossPhase', phase: ph }); }
    b.barrageT -= dt;
    if (ph >= 2 && b.barrageT <= 0) {
      // ataque telegrafado: aviso 2 s antes, depois uma rajada de foguetes no alvo
      if (!b.telegraph) { b.telegraph = 2; this.emit({ t: 'bossWarn' }); }
      else { b.telegraph -= dt; if (b.telegraph <= 0) { b.telegraph = 0; b.barrageT = ph === 3 ? 9 : 14; const T = b.ai?.target; if (T) for (let k = 0; k < 4; k++) this.proj.push({ owner: b, def: WEAPONS.rockets, x: b.v.pos.x, y: b.v.pos.y + 1.4, z: b.v.pos.z, vx: (T.v.pos.x - b.v.pos.x) * 0.6 + (k - 1.5) * 6, vy: 6, vz: (T.v.pos.z - b.v.pos.z) * 0.6, life: 3, target: T, style: false }); } }
    }
  }

  // ---------------- online ----------------
  // pose recebida de outro aparelho: guarda e corrige suavemente (teleporta em erro grande, ex.: reaparecimento)
  applyRemoteState(c, p, q, vel, extra) {
    const r = c.remote; if (!r) return;
    r.last = { p, q, v: vel, rpm: extra?.rpm, gear: extra?.gear, thr: extra?.thr }; r.age = 0;
    const v = c.v;
    if (!r.init || Math.hypot(v.pos.x - p[0], v.pos.z - p[2]) > 12) { v.pos.set(p[0], p[1], p[2]); v.q.x = q[0]; v.q.y = q[1]; v.q.z = q[2]; v.q.w = q[3]; v.q.normalize?.(); r.init = true; v.updateFrame(); this.syncPrev(c); }
    v.vel.set(vel[0], vel[1], vel[2]);
  }
  stepRemote(c, dt) {
    const r = c.remote, v = c.v, m = r.last; if (!m) return;
    r.age += dt;
    const k = Math.min(1, dt * 8), lead = Math.min(r.age, 0.25);   // extrapola até 250 ms
    const tx = m.p[0] + m.v[0] * lead, ty = m.p[1] + m.v[1] * lead, tz = m.p[2] + m.v[2] * lead;
    v.pos.x += (tx - v.pos.x) * k + m.v[0] * dt * (1 - k); v.pos.y += (ty - v.pos.y) * k; v.pos.z += (tz - v.pos.z) * k + m.v[2] * dt * (1 - k);
    const d = v.q.x * m.q[0] + v.q.y * m.q[1] + v.q.z * m.q[2] + v.q.w * m.q[3], sg = d < 0 ? -1 : 1;
    const x = v.q.x + (sg * m.q[0] - v.q.x) * k, y = v.q.y + (sg * m.q[1] - v.q.y) * k, z = v.q.z + (sg * m.q[2] - v.q.z) * k, w = v.q.w + (sg * m.q[3] - v.q.w) * k, l = Math.hypot(x, y, z, w) || 1;
    v.q.x = x / l; v.q.y = y / l; v.q.z = z / l; v.q.w = w / l;
    v.speed = Math.hypot(m.v[0], m.v[2]); v.speedFwd = v.speed;
    if (m.rpm) v.engine.rpm = m.rpm; if (m.thr != null) v.engine.throttle = m.thr; if (m.gear != null) v.gear = m.gear;
    v.events.length = 0; v.updateFrame();
  }
  // convidado: só o próprio carro tem física aqui; o resto (dano, pontos, armas, IA, eventos) vem do anfitrião
  guestStep(dt, input) {
    this.tick++;
    const P = this.player;
    if (this.state === 'countdown') {
      const b = Math.ceil(this.countdown); this.countdown -= dt; const a = Math.ceil(this.countdown);
      if (a !== b && a > 0) this.emit({ t: 'count', n: a });
      if (this.countdown <= 0 && this.hostRunning) { this.state = 'running'; this.emit({ t: 'go' }); }
    }
    const running = this.state === 'running';
    if (running) this.time += dt;
    const pi = P.v.input;
    if (P.alive && this.state !== 'over') {
      pi.throttle = input.throttle; pi.brake = input.brake; pi.steer = input.steer; pi.handbrake = input.handbrake; pi.clutch = input.clutch;
      if (input.modePress) { if (running) P.v.requestMode(); input.modePress = false; }
      if (input.drivePress) { if (running && P.v.pul) requestBurst(P.v); input.drivePress = false; }
      if (P.v.pul) { if (input.nitroPress && running) pulsarNitroPress(P.v); input.nitroPress = false; pi.nitro = 0; }
      else if (this.settings.nitroMode === 'hold') pi.nitro = input.nitro;
      else { if (input.nitroPress) { this.nitroLatch = !this.nitroLatch && P.v.nitro > 0.02; input.nitroPress = false; } if (P.v.nitro <= 0.001) this.nitroLatch = false; pi.nitro = this.nitroLatch ? 1 : 0; }
      if (!running) { pi.handbrake = 1; pi.throttle = Math.min(pi.throttle, 0.3); }
      P.fire = [running && !!input.fire, running && !!input.fire2];
      if (input.reloadPress) { this.netReload = (this.netReload || 0) + 1; input.reloadPress = false; this.emit({ t: 'reload' }); }
      if (input.targetPress) { this.cycleTarget(); input.targetPress = false; }
      P.aimYawIn = input.aimYaw ?? null;
      // efeitos físicos do dano (zonas e EMP chegam do anfitrião)
      const z = P.zones, eng = 1 - z.engine / ZONE_HP.engine;
      if (P.v.pul) { P.v.pul.integ[0] = Math.min(P.v.pul.integ[0], 1 - eng * 0.75); P.v.pul.integ[1] = Math.min(P.v.pul.integ[1], 1 - (1 - z.rear / ZONE_HP.rear) * 0.75); P.v.pul.stabBroken = z.rear <= 0; }
      else pi.throttle *= 1 - 0.45 * eng;
      if (P.empT > 0) { P.empT -= dt; pi.throttle *= 0.8; P.v.assists.stability = 0; P.empOn = true; } else if (P.empOn) { P.empOn = false; P.v.assists.stability = this.settings.assists.stability; }
      pi.steer = clamp(pi.steer + ((1 - z.left / ZONE_HP.left) - (1 - z.right / ZONE_HP.right)) * 0.08, -1, 1);
      const wd = 1 - z.wheels / ZONE_HP.wheels; for (const w of P.v.wheels) w.wear = Math.max(w.wear, wd * 0.9);
    } else { pi.throttle = 0; pi.brake = 1; pi.steer = 0; pi.nitro = 0; P.fire = [false, false]; }
    P.v.step(dt);
    if (P.alive) {
      P.dist += Math.hypot(P.v.pos.x - P.prevPos.x, P.v.pos.z - P.prevPos.z);
      if (P.v.flipTime > 3 || P.v.pos.y < this.arena.height(P.v.pos.x, P.v.pos.z) - 8) this.unstuck(P);
    }
    for (const c of this.cars) if (c !== P) { this.stepRemote(c, dt); if (!c.alive) c.deadT = (c.deadT || 0) + dt; }
    if (!P.alive) P.deadT = (P.deadT || 0) + dt;
    this.collideLocal();
    for (const e of P.v.events) if (e.type === 'wall' && P.alive) {
      if (e.impulse > 2500 && running) (this.netWalls ||= []).push([Math.round(e.impulse), +P.v.fwd.x.toFixed(2), +P.v.fwd.z.toFixed(2)]);
      if (e.impulse > 1500) this.emit({ t: 'wall', impulse: e.impulse, x: e.x, y: e.y, z: e.z, player: true });
    }
    // mira (retículo e alvo enviado ao anfitrião) e torretas do próprio carro
    if (P.alive && running) { const aim = this.aimFor(P); this.aimMounts(P, P.fire[0] || P.fire[1] ? aim : null); }
    // projéteis do anfitrião seguem em linha reta entre os envios; rastros somem
    for (const p of this.proj) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (let i = this.tracers.length - 1; i >= 0; i--) { this.tracers[i].life -= dt; if (this.tracers[i].life <= 0) this.tracers.splice(i, 1); }
    if (!running || !P.alive) return;
    // drift, proximidade e saltos do próprio carro: medidos aqui, pontuados pelo anfitrião
    const r = this.drift.update(P, dt, this.time, this.nearList(P));
    const q = (this.netPts ||= []);
    if (r.pts) q.push(['drift', r.pts]); if (r.prox) q.push(['prox', BASE.prox * r.prox]);
    P.sc.driftMax = Math.max(P.sc.driftMax, this.drift.best);
    if (this.drift.on && !P.v.nitroActive) P.v.nitro = Math.min(1, P.v.nitro + dt * 0.04);
    const contacts = P.v.wheels.filter((w) => w.contact).length;
    if (contacts === 0) P.airT += dt;
    else { if (P.airT > 0.6 && contacts >= P.v.wheels.length / 2 && P.v.up.y > 0.85) { q.push(['jump', BASE.jump]); this.emit({ t: 'jump', air: P.airT }); } P.airT = 0; }
    const e = this.arena.edgeDist(P.v.pos.x, P.v.pos.z); if (e < 0) this.emit({ t: 'edge' });
  }
  // convidado: colisão só do próprio carro contra os outros (que são posicionados pelo anfitrião)
  collideLocal() {
    const P = this.player, A = P.v; if (!P.alive) return;
    for (const o of this.cars) {
      if (o === P || !o.alive) continue;
      const B = o.v, dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
      if (dx * dx + dz * dz > 64 || Math.abs(B.pos.y - A.pos.y) > 2.5) continue;
      const circles = (V) => { const r = V.rt.box.x * 0.95, L = V.rt.box.z - r * 0.6, z0 = V.rt.box.z0; return [-1, 0, 1].map((k) => ({ x: V.pos.x + V.fwd.x * (z0 + k * L), z: V.pos.z + V.fwd.z * (z0 + k * L), r })); };
      const ca = circles(A), cb = circles(B); let done = false;
      for (const p of ca) for (const q of cb) {
        const ex = q.x - p.x, ez = q.z - p.z, d = Math.hypot(ex, ez), min = p.r + q.r;
        if (d >= min || d < 1e-4) continue;
        const nx = ex / d, nz = ez / d, pen = min - d, mA = A.rt.mass, mB = B.rt.mass, tot = mA + mB;
        A.pos.x -= nx * pen * mB / tot; A.pos.z -= nz * pen * mB / tot;
        const rv = (B.vel.x - A.vel.x) * nx + (B.vel.z - A.vel.z) * nz;
        if (rv < 0 && !done) {
          done = true; const j = -1.3 * rv / (1 / mA + 1 / mB);
          A.vel.x -= j * nx / mA; A.vel.z -= j * nz / mA;
          if (j > 2500) this.emit({ t: 'carhit', impulse: j, x: (p.x + q.x) / 2, y: A.pos.y, z: (p.z + q.z) / 2, player: true });
        }
      }
    }
  }

  // ---------------- ranking / resultados ----------------
  ranking() {
    if (this.modeDef.teams) return [...this.cars].sort((a, b) => b.sc.total - a.sc.total);
    // desempate: destruições, depois menos derrotas
    return [...this.cars].filter((c) => !c.boss && !c.temp).sort((a, b) => b.sc.total - a.sc.total || b.sc.kills - a.sc.kills || a.sc.deaths - b.sc.deaths);
  }
  positions() { return this.ranking(); }
  teamScores() { const t = [0, 0]; for (const c of this.cars) if (c.team === 0 || c.team === 1) t[c.team] += c.sc.total; return t; }
  respawn(c) { if (c === this.player) this.manualRespawn(); }
  results() {
    const order = this.ranking(), P = this.player, s = P.sc;
    const pos = order.indexOf(P) + 1;
    const tw = this.modeDef.teams ? this.teamScores() : null;
    return {
      mode: 'chaos', chaosMode: this.modeDef.id, modeName: this.modeDef.name, position: pos, total: order.length, score: s.total, cats: { ...s.cats },
      kills: s.kills, deaths: s.deaths, assists: s.assists, driftMax: Math.round(s.driftMax), distance: P.dist, time: this.time, reason: this.endReason,
      teamWon: tw ? tw[0] > tw[1] : null, teamScores: tw,
      table: order.slice(0, 12).map((c) => ({ name: c.name, car: `${c.car.maker} ${c.car.name}`, score: c.sc.total, kills: c.sc.kills, deaths: c.sc.deaths, me: c.isPlayer, team: c.team })),
    };
  }

  // ---------------- visual ----------------
  render(alpha, frameDt, camPos) {
    for (const c of this.cars) {
      const r = c.model.root;
      r.position.lerpVectors(c.prevPos, c.curPos, alpha);
      r.quaternion.slerpQuaternions(c.prevQ, c.curQ, alpha);
      // destruído: afunda e some depois de alguns segundos (os destroços ficam)
      r.visible = c.alive || c.deadT < 1.2;
      c.model.update(c.v, frameDt, this.time);
      if (camPos) {
        const d = r.position.distanceTo(camPos);
        const lod = c.isPlayer ? 0 : this.settings.lite ? (d < 30 ? 1 : 2) : d < 25 ? 0 : d < 90 ? 1 : 2;
        if (c.lod !== lod) { c.model.setLOD(lod); c.lod = lod; }
      }
    }
    for (const d of this.debris) { d.vy -= 9.8 * frameDt; d.x += d.vx * frameDt; d.y += d.vy * frameDt; d.z += d.vz * frameDt; const g = this.arena.height(d.x, d.z) + d.s * 0.5; if (d.y < g) { d.y = g; d.vx *= 0.6; d.vz *= 0.6; d.vy = Math.abs(d.vy) * 0.25; } d.life -= frameDt; }
    this.debris = this.debris.filter((d) => d.life > 0);
  }
}

// Diretor de partida: mede tempo sem encontro e densidade; direciona IA (sem teleportar carros visíveis) para perto do
// jogador quando a arena fica vazia, e espalha os pontos de exploração para evitar aglomeração ou isolamento.
class Director {
  constructor(S) { this.S = S; this.quietT = 0; this.t = 0; }
  update(dt) {
    const S = this.S, P = S.player.v;
    let near = 0; for (const c of S.cars) if (c !== S.player && c.alive && !S.allies(c, S.player) && Math.hypot(c.v.pos.x - P.pos.x, c.v.pos.z - P.pos.z) < 180) near++;
    if (near) { if (this.quietT > 8) S.stats.encounters++; this.quietT = 0; } else this.quietT += dt;
    this.t += dt;
  }
  waypoint(c, rnd) {
    const S = this.S, P = S.player.v;
    // arena vazia por muito tempo: parte da IA ruma para a região do jogador (não para cima dele)
    if (this.quietT > 15 && rnd() < 0.6) { const a = rnd() * 6.28, r = 120 + rnd() * 200; return { x: clamp(P.pos.x + Math.cos(a) * r, -2100, 2100), z: clamp(P.pos.z + Math.sin(a) * r, -2100, 2100) }; }
    // senão, um ponto livre aleatório, evitando a borda e o lugar onde já está
    for (let t = 0; t < 10; t++) { const x = (rnd() * 2 - 1) * 1800, z = (rnd() * 2 - 1) * 1800; if (Math.hypot(x - c.v.pos.x, z - c.v.pos.z) > 200) return { x, z }; }
    return { x: 0, z: 0 };
  }
}
