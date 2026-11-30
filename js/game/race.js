// OVERDRIVE — Sessão de corrida: modos, largada, voltas/setores, posições, drift, nitro, colisões entre carros,
// reposicionamento, resultados. Física em passo fixo (120 Hz ou 60 Hz) com interpolação visual.
import * as THREE from 'three';
import { Vehicle } from '../physics/vehicle.js';
import { onCarContact, damageFactor, cycleDrive } from '../physics/celeste.js';
import { requestBurst, pulsarNitroPress } from '../physics/pulsar.js';
import { clamp } from '../physics/math.js';
import { buildRuntime, newBuildConfig } from '../data/parts.js';
import { CARS, CAR_BY_ID } from '../data/cars.js';
import { buildCarModel } from '../render/carModel.js';
import { AIDriver, AI_PROFILES } from './ai.js';
import { DriftScorer } from './drift.js';

export const MODES = {
  race: { id: 'race', name: 'Corrida em Circuito', desc: 'Voltas contra rivais com a mesma física. Posição final define a recompensa.', ai: true, laps: true, tag: 'corrida' },
  drift: { id: 'drift', name: 'Drift Solo', desc: 'Pontue por ângulo, velocidade, transições e proximidade. Colisões zeram a cadeia.', ai: false, laps: true, tag: 'drift' },
  timeattack: { id: 'timeattack', name: 'Contra-relógio', desc: 'Volta mais rápida possível. Setores e delta para o recorde.', ai: false, laps: true, tag: 'corrida' },
  friendly: { id: 'friendly', name: 'Amistoso', desc: 'Corrida amistosa online (convite por código) ou com IA. Variante Liberado: qualquer carro, R$ 5k/4k/2,5k/1k. Variante Garagem: seus carros, R$ 10k/8k/5k/2k.', ai: true, laps: true, tag: 'online' },
  free: { id: 'free', name: 'Treino Livre', desc: 'Sem regras. Teste ajustes, telemetria e técnicas de drift.', ai: false, laps: false, tag: 'treino' },
};

const RIVAL_NAMES = ['RAVEN', 'FALCON', 'ZENITH', 'VIPER', 'NOVA', 'KAIJU', 'ORION', 'BLAZE'];

export class RaceSession {
  constructor(opts) {
    // opts: { scene, track, mode, laps, opponents, difficulty, playerCar, playerCfg, settings, onEvent }
    Object.assign(this, opts);
    this.time = 0; this.state = 'countdown';
    // grid de largada: 10 s parados com motores desligados (corridas); test drive/livre começa direto (3 s, motor ligado)
    this.grid = opts.mode !== 'free';
    this.player2Opts = opts.player2 || null;
    this.countdown = this.grid ? 10.2 : 3.2;
    this.cars = [];
    this.drift = new DriftScorer();
    this.frameEvents = [];
    this.hz = opts.settings.physicsHz || 120;
    this.dt = 1 / this.hz;
    this.acc = 0;
    this.finishOrder = [];
    this.track.wet = !!opts.wet; this.track.gripMul = opts.wet ? 0.82 : 1;
    this.build();
    if (this.grid) for (const c of this.cars) c.v.shutdown(); // motores desligados no grid
  }

  build() {
    const tr = this.track;
    const add = (carDef, cfg, isPlayer, name, k) => {
      const rt = buildRuntime(carDef, cfg);
      const v = new Vehicle(rt, tr);
      const slot = tr.gridSlot(k);
      v.reset(slot.x, slot.y + rt.cgHeight + 0.05, slot.z, slot.heading);
      v.modesEnabled = this.settings.brandModes !== false; v.overdriveArmor = this.settings.overdriveArmor !== false; v.initMode(); // mesmas regras para jogador e IA
      if (isPlayer) Object.assign(v.assists, this.settings.assists);
      else v.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 0, stability: 1 };
      const model = buildCarModel(carDef, rt, cfg.paint, { aeroLevel: cfg.upgrades.aero | 0, upgrades: cfg.upgrades });
      this.scene.add(model.root);
      const c = {
        v, model, car: carDef, cfg, isPlayer, name, idx: k,
        lap: 0, lastS: null, progress: 0, sectorFlags: 0, lapStart: 0, lapTimes: [], bestLap: Infinity, sectorTimes: [],
        finished: false, finishTime: 0, proj: { i: -1, f: 0, d: 0, s: 0 },
        prevPos: new THREE.Vector3(), prevQ: new THREE.Quaternion(), curPos: new THREE.Vector3(), curQ: new THREE.Quaternion(),
        wrongWay: false, overtakes: 0, crashT: 0,
      };
      c.v.updateFrame();
      this.syncPrev(c); this.syncCur(c);
      this.cars.push(c);
      return c;
    };
    // dificuldade: 0 Fácil, 1 Normal, 2 Difícil, 3 Extremo. Age em DECISÕES da IA (velocidade-alvo nas curvas, uso do
    // acelerador, folga quando está muito à frente) e na escolha dos rivais pelo desempenho — nunca na física.
    const D = [
      { skill: 0.66, perf: -0.2, cap: 0.78, ease: [60, 0.88], grid: 'front' },  // ~17 % mais lenta que a volta perfeita
      { skill: 0.78, perf: -0.08, cap: 0.9, ease: [120, 0.94], grid: 'middle' }, // ~8 %
      { skill: 0.9, perf: 0, cap: 1, ease: null, grid: 'back' },                 // ~2–3 %
      { skill: 1.0, perf: 0.05, cap: 1, ease: null, grid: 'back' },
    ][this.difficulty] || null;
    this.diff = D || { skill: 0.78, perf: -0.08, cap: 0.9, ease: [120, 0.94], grid: 'middle' };
    // online amistoso: só jogadores humanos (sem IA), grid na ordem da sala
    const netList = this.net ? this.net.players : null, netMe = netList ? Math.max(0, netList.findIndex((p) => p.pid === this.net.me)) : 0;
    const nAI = this.net ? 0 : MODES[this.mode].ai ? this.opponents : 0;
    const playerSlot = this.net ? netMe : !nAI ? 0 : this.diff.grid === 'front' ? 1 : this.diff.grid === 'middle' ? Math.floor(nAI / 2) : Math.min(nAI, 3 + Math.floor(nAI / 2));
    this.player = add(this.playerCar, this.playerCfg, true, this.player2Opts ? 'JOGADOR 1' : 'VOCÊ', playerSlot);
    // jogadores remotos (online): carro sem física local; posição chega pela rede e é extrapolada
    if (netList) netList.forEach((p, k) => {
      if (k === netMe) return;
      const cd = CAR_BY_ID[p.car]; if (!cd) return;
      const c = add(cd, p.cfg || newBuildConfig(cd), false, p.name, k);
      c.remote = { pid: p.pid, last: null, t: 0 }; c.v.engineOn = true;
    });
    // tela dividida: segundo jogador humano (controle 2), larga ao lado do jogador 1
    if (this.player2Opts) {
      this.player2 = add(this.player2Opts.car, this.player2Opts.cfg, false, 'JOGADOR 2', playerSlot + 1);
      this.player2.human = true; Object.assign(this.player2.v.assists, this.settings.assists);
    }
    let slot = 0;
    const profiles = Object.keys(AI_PROFILES);
    // rivais: carros de desempenho parecido com o do jogador (potência/massa com as peças instaladas), ajustado pela
    // dificuldade; sorteio entre os mais próximos para variar o grid
    const perf = (rt) => rt.stats.peakPower / rt.mass;
    const pPerf = perf(this.player.v.rt);
    const pool = CARS.filter((c) => c.id !== this.playerCar.id).map((c) => ({ c, d: Math.log(perf(buildRuntime(c, newBuildConfig(c))) / pPerf) - this.diff.perf }))
      .filter((x) => x.d > -0.3 && x.d < 0.12) // nunca muito mais rápidos que o alvo da dificuldade
      .sort((x, y) => Math.abs(x.d) - Math.abs(y.d)).slice(0, Math.max(6, nAI + 2));
    for (let k = 0; k < nAI; k++) {
      while (slot === playerSlot || (this.player2 && slot === playerSlot + 1)) slot++;
      const same = k % 3 === 0 && this.diff.perf <= 0; // às vezes o mesmo carro do jogador
      const pick = same || !pool.length ? this.playerCar : pool.splice(Math.floor(Math.random() * Math.min(3, pool.length)), 1)[0]?.c || this.playerCar;
      const cfg = newBuildConfig(pick);
      const hue = (k * 0.17 + 0.05) % 1;
      cfg.paint.color = '#' + new THREE.Color().setHSL(hue, 0.65, 0.45).getHexString();
      cfg.paint.number = 10 + k * 7;
      // mesmo carro: preparação igual ou um nível abaixo da do jogador
      const pu = this.playerCfg.upgrades;
      if (pick.id === this.playerCar.id) for (const key of ['engine', 'brakes', 'weight', 'transmission']) cfg.upgrades[key] = Math.max(0, (pu[key] | 0) - (k % 2) - (this.difficulty === 0 ? 1 : 0));
      const c = add(pick, cfg, false, RIVAL_NAMES[k % RIVAL_NAMES.length], slot++);
      c.ai = new AIDriver(c.v, this.track, profiles[k % profiles.length], this.diff.skill * (0.985 + Math.random() * 0.03));
      c.ai.throttleCap = this.diff.cap;
    }
  }

  syncPrev(c) { c.prevPos.set(c.v.pos.x, c.v.pos.y, c.v.pos.z); c.prevQ.set(c.v.q.x, c.v.q.y, c.v.q.z, c.v.q.w); }
  syncCur(c) { c.curPos.set(c.v.pos.x, c.v.pos.y, c.v.pos.z); c.curQ.set(c.v.q.x, c.v.q.y, c.v.q.z, c.v.q.w); }

  dispose() {
    for (const c of this.cars) {
      this.scene.remove(c.model.root);
      c.model.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map && m.map.dispose(); m.dispose(); }); } });
    }
    this.cars.length = 0;
  }

  emit(e) { this.frameEvents.push(e); }

  // avanço por quadro com passo fixo; retorna alpha de interpolação
  update(frameDt, input) {
    this.frameEvents.length = 0;
    frameDt = Math.min(frameDt, 0.1); // trata pausas / abas inativas
    this.acc += frameDt;
    let steps = 0;
    const maxSteps = this.hz >= 120 ? 12 : 6;
    while (this.acc >= this.dt && steps < maxSteps) {
      for (const c of this.cars) this.syncPrev(c);
      this.fixedStep(this.dt, input);
      for (const c of this.cars) this.syncCur(c);
      this.acc -= this.dt; steps++;
    }
    if (steps === maxSteps) {
      this.acc = 0;
      // aparelho sem fôlego para 120 Hz: o jogo entraria em câmera lenta. Depois de ~1,5 s nessa condição,
      // passa a física para 60 Hz nesta corrida (mesma física, passo maior) para manter o tempo real.
      this.slowFrames = (this.slowFrames || 0) + 1;
      if (this.hz >= 120 && this.slowFrames > 45) { this.hz = 60; this.dt = 1 / 60; this.autoHz = true; }
    } else this.slowFrames = Math.max(0, (this.slowFrames || 0) - 1);
    return this.acc / this.dt;
  }

  fixedStep(dt, input) {
    const p = this.player.v;
    // contagem regressiva: carros parados com freio, motor pode acelerar em ponto morto
    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after > 0) this.emit(after <= 3 ? { t: 'count', n: after } : { t: 'grid', n: after, engineOn: p.engineOn });
      if (this.countdown <= 0) {
        this.state = 'running'; this.time = 0; this.emit({ t: 'go' });
        for (const c of this.cars) {
          c.lapStart = 0; c.v.input.clutch = 0; if (c.v.gear < 1) c.v.gear = 1;
          // quem não ligou o motor no grid dá a partida agora e perde ~1 s na largada
          if (!c.v.engineOn && c.v.ignite() && c.isPlayer) { this.emit({ t: 'lateStart' }); this.emit({ t: 'ignition', player: true }); }
        }
      }
    }
    const running = this.state === 'running' || this.state === 'finished';
    // entradas
    const pi = p.input;
    if (!this.player.finished || this.mode === 'free') {
      pi.throttle = input.throttle; pi.brake = input.brake; pi.steer = input.steer; pi.handbrake = input.handbrake;
      pi.clutch = input.clutch;
      if (input.modePress) { if (running) p.requestMode(); input.modePress = false; }
      if (input.ignitionPress) { if (p.ignite()) this.emit({ t: 'ignition', player: true }); input.ignitionPress = false; }
      if (input.drivePress) { if (running && p.cel) cycleDrive(p); if (running && p.pul) requestBurst(p); input.drivePress = false; } // CELESTE: FWD/RWD/AWD · PULSAR: Burst
      // nitro: modo "tocar" (padrão) liga/desliga; modo "segurar" exige manter o botão
      if (p.pul) { if (input.nitroPress && running) pulsarNitroPress(p); input.nitroPress = false; pi.nitro = 0; this.nitroLatch = false; } // PULSAR: Twin Nitro por toques
      else if (this.settings.nitroMode === 'hold') { pi.nitro = input.nitro; this.nitroLatch = false; input.nitroPress = false; }
      else {
        if (input.nitroPress) { this.nitroLatch = !this.nitroLatch && p.nitro > 0.02; input.nitroPress = false; }
        if (p.nitro <= 0.001) this.nitroLatch = false;
        pi.nitro = this.nitroLatch ? 1 : 0;
      }
    } else { pi.throttle = 0; pi.brake = 0.4; pi.nitro = 0; pi.steer = 0; }
    if (!running) { pi.brake = 0; pi.handbrake = 1; if (this.state === 'countdown') pi.clutch = 1; }
    // jogador 2 (controle 2)
    if (this.player2) {
      const q = this.player2.v.input, i2 = input.p2 || {};
      if (!this.player2.finished || this.mode === 'free') { q.throttle = i2.throttle || 0; q.brake = i2.brake || 0; q.steer = i2.steer || 0; q.handbrake = i2.handbrake || 0; q.clutch = i2.clutch || 0; q.nitro = i2.nitro || 0; }
      else { q.throttle = 0; q.brake = 0.4; q.nitro = 0; q.steer = 0; }
      if (!running) { q.brake = 0; q.handbrake = 1; if (this.state === 'countdown') q.clutch = 1; if (this.state === 'countdown' && (i2.throttle || 0) > 0.5 && !this.player2.v.engineOn) this.player2.v.ignite(); }
      if (i2.modePress) { if (running) this.player2.v.requestMode(); i2.modePress = false; }
    }
    for (const c of this.cars) {
      if (c.remote) { this.stepRemote(c, dt); continue; }
      if (c.ai) {
        if (running && !c.finished) {
          // folga de decisão: rival muito à frente do jogador alivia o ritmo nas curvas (Fácil/Normal)
          const e = this.diff.ease;
          c.ai.paceMul = e && c.progress - this.player.progress > e[0] ? e[1] : 1;
          c.ai.update(dt, this.cars);
        }
        else if (running && c.finished) { c.v.input.throttle = 0.2; c.ai.update(dt, this.cars); c.v.input.nitro = 0; c.v.input.throttle *= 0.5; }
        else {
          // grid: a IA liga o motor num momento aleatório, dá aceleradas de provocação e prepara a largada no fim
          const ai = c.gridAI || (c.gridAI = { on: 1.5 + Math.random() * 5.5, blip: 0, next: 1 + Math.random() * 2 });
          const el = (this.grid ? 10.2 : 3.2) - this.countdown;
          if (!c.v.engineOn && el >= ai.on && c.v.ignite()) this.emit({ t: 'ignition', player: false, dist: Math.hypot(c.v.pos.x - p.pos.x, c.v.pos.z - p.pos.z) });
          let thr = 0;
          if (c.v.engineOn && this.countdown > 1.4) {
            ai.next -= dt; if (ai.next <= 0) { ai.blip = 0.25 + Math.random() * 0.45; ai.next = 1.2 + Math.random() * 2.5; }
            if (ai.blip > 0) { ai.blip -= dt; thr = 0.85; }
          }
          c.v.input.throttle = this.countdown < 1.2 && c.v.engineOn ? 0.5 : thr; c.v.input.brake = 0; c.v.input.handbrake = 1; c.v.input.clutch = 1;
        }
      }
      c.v.step(dt);
    }
    this.collideCars();
    if (running && this.state !== 'finished') this.time += dt;
    // progresso, voltas, contramão
    for (const c of this.cars) this.trackProgress(c, dt);
    // drift do jogador + nitro
    const pc = this.player;
    const wallDist = pc.proj.i >= 0 ? this.track.hw[pc.proj.i] + this.track.runoff - Math.abs(pc.proj.d) : 10;
    if (running) {
      this.drift.update(dt, p, pc.lap * this.track.length + pc.proj.s, wallDist, pc.wrongWay);
      for (const e of this.drift.events) this.emit({ t: 'drift', e });
      if (this.drift.active && !p.nitroActive) p.nitro = Math.min(1, p.nitro + dt * 0.05 * clamp(this.drift.angle / 40, 0.3, 1.3));
      if (p.airTime > 0.35) p.nitro = Math.min(1, p.nitro + dt * 0.15);
      if (p.speed > 55 && !p.nitroActive && Math.abs(p.steerFiltered) < 0.1) p.nitro = Math.min(1, p.nitro + dt * 0.006);
      for (const c of this.cars) if (c.ai && !c.v.nitroActive) c.v.nitro = Math.min(1, c.v.nitro + dt * 0.02);
    }
    // eventos físicos do jogador
    for (const e of p.events) {
      if (e.type === 'modeOn' || e.type === 'modeOff') this.emit({ t: 'mode', on: e.type === 'modeOn', reason: e.reason || '' });
      if (e.type === 'wall') { this.emit({ t: 'wall', impulse: e.impulse, x: e.x, y: e.y, z: e.z, player: true }); if (e.impulse > 2500) this.drift.crash(); }
    }
    for (const c of this.cars) if (!c.isPlayer) for (const e of c.v.events) if (e.type === 'wall' && e.impulse > 2000) this.emit({ t: 'wall', impulse: e.impulse, x: e.x, y: e.y, z: e.z, player: false });
    // capotado por muito tempo: reposiciona
    for (const c of this.cars) if (c.v.flipTime > 1.5 || (c.v.pos.y < -20)) this.respawn(c);
  }

  // desafios por bioma (pista com zonas de bioma): maior salto no deserto, drift no gelo, velocidade no radar
  trackChallenges(c, dt) {
    const tr = this.track, i = c.v.trackHint ?? 0;
    if (!tr.biomeAt || this.state !== 'running') return;
    const ch = c.ch || (c.ch = { air: 0, airCur: 0, ice: 0, radar: 0 });
    const bio = tr.biomeAt(i), v = c.v;
    if (bio === 1) { if (v.airTime > 0) { ch.airCur = v.airTime * v.speed; ch.air = Math.max(ch.air, ch.airCur); } } // distância de salto ≈ tempo no ar × velocidade
    if (bio === 2 && v.speed > 8 && Math.abs(v.beta) > 0.15 && Math.abs(v.beta) < 1.2) ch.ice += Math.abs(v.beta) * v.speed * dt * 10;
    if (tr.inZone(i, 'radar')) ch.radar = Math.max(ch.radar, v.speed * 3.6);
  }
  challenges() {
    if (!this.track.zones.some((z) => z.type === 'ice' || z.type === 'desert')) return null;
    const best = (key) => { let w = null; for (const c of this.cars) if (c.ch && (!w || c.ch[key] > w.ch[key])) w = c; return w && w.ch[key] > 0 ? { name: w.name, value: w.ch[key], player: w.isPlayer } : null; };
    const me = this.player.ch || { air: 0, ice: 0, radar: 0 };
    return [
      { id: 'air', name: 'Deserto · maior salto', unit: 'm', win: best('air'), mine: me.air },
      { id: 'ice', name: 'Gelo · drift', unit: 'pts', win: best('ice'), mine: me.ice },
      { id: 'radar', name: 'Floresta · radar', unit: 'km/h', win: best('radar'), mine: me.radar },
    ];
  }
  trackProgress(c, dt) {
    this.trackChallenges(c, dt);
    const tr = this.track, L = tr.length;
    const pr = tr.project(c.v.pos.x, c.v.pos.z, c.v.trackHint, c.proj);
    if (pr.i < 0) return;
    const s = pr.s;
    if (c.lastS !== null && this.state !== 'countdown') {
      let ds = s - c.lastS;
      if (ds < -L / 2) { // cruzou a linha para frente
        if ((c.sectorFlags & 3) === 3) this.completeLap(c);
        c.sectorFlags = 0;
        ds += L;
      } else if (ds > L / 2) { ds -= L; c.lap -= 1; c.sectorFlags = 3; }
      const sec = this.track.def.sectors;
      if (s > sec[0] * L && !(c.sectorFlags & 1)) { c.sectorFlags |= 1; c.sectorTimes[0] = this.time - c.lapStart; if (c.isPlayer) this.emit({ t: 'sector', n: 1, time: c.sectorTimes[0] }); }
      if (s > sec[1] * L && (c.sectorFlags & 1) && !(c.sectorFlags & 2)) { c.sectorFlags |= 2; c.sectorTimes[1] = this.time - c.lapStart; if (c.isPlayer) this.emit({ t: 'sector', n: 2, time: c.sectorTimes[1] }); }
      // contramão
      const h = tr.heading[pr.i];
      const fx = Math.sin(h), fz = Math.cos(h);
      const along = c.v.vel.x * fx + c.v.vel.z * fz;
      c.wrongWay = along < -3;
    }
    c.lastS = s;
    // primeira medição antes da linha (grid atrás da largada)
    if (c.lap === 0 && c.sectorFlags === 0 && s > L * 0.9) c.sectorFlags = 3;
    c.progress = c.lap * L + (s > L * 0.9 && c.lap === 0 ? s - L : s);
  }

  completeLap(c) {
    const t = this.time - c.lapStart;
    if (c.lap >= 1 || c.lapStartValid) {
      c.lapTimes.push(t);
      if (t < c.bestLap) c.bestLap = t;
      if (c.isPlayer) this.emit({ t: 'lap', n: c.lapTimes.length, time: t, best: c.bestLap === t });
    }
    c.lap += 1; c.lapStart = this.time; c.lapStartValid = true;
    const lapsTotal = MODES[this.mode].laps ? this.laps : Infinity;
    if (c.lapTimes.length >= lapsTotal && !c.finished) {
      c.finished = true; c.finishTime = this.time;
      c.v.cancelMode('chegada'); c.v.modesEnabled = false; c.v.initMode(); c.v.mode.reason = 'Prova encerrada';
      this.finishOrder.push(c);
      if (c.isPlayer) { this.state = 'finished'; this.drift.bank(); this.emit({ t: 'finish', pos: this.finishOrder.length }); }
    }
  }

  // ---------- online ----------
  applyRemote(m) {
    const c = this.cars.find((x) => x.remote && x.remote.pid === m.pid); if (!c) return;
    const r = c.remote; r.last = m; r.age = 0;
    const v = c.v;
    // erro grande (ex.: reposicionamento): teleporta; senão corrige suavemente em stepRemote
    if (!r.init || Math.hypot(v.pos.x - m.p[0], v.pos.z - m.p[2]) > 12) { v.pos.set(m.p[0], m.p[1], m.p[2]); v.q.x = m.q[0]; v.q.y = m.q[1]; v.q.z = m.q[2]; v.q.w = m.q[3]; r.init = true; }
    v.vel.set(m.v[0], m.v[1], m.v[2]);
  }
  stepRemote(c, dt) {
    const r = c.remote, v = c.v, m = r.last; if (!m) return;
    r.age += dt;
    const k = Math.min(1, dt * 8), lead = Math.min(r.age, 0.25);       // extrapola até 250 ms
    const tx = m.p[0] + m.v[0] * lead, ty = m.p[1] + m.v[1] * lead, tz = m.p[2] + m.v[2] * lead;
    v.pos.x += (tx - v.pos.x) * k + m.v[0] * dt * (1 - k); v.pos.y += (ty - v.pos.y) * k; v.pos.z += (tz - v.pos.z) * k + m.v[2] * dt * (1 - k);
    { // nlerp da orientação (menor arco)
      const d = v.q.x * m.q[0] + v.q.y * m.q[1] + v.q.z * m.q[2] + v.q.w * m.q[3], sg = d < 0 ? -1 : 1;
      const x = v.q.x + (sg * m.q[0] - v.q.x) * k, y = v.q.y + (sg * m.q[1] - v.q.y) * k, z = v.q.z + (sg * m.q[2] - v.q.z) * k, w = v.q.w + (sg * m.q[3] - v.q.w) * k, l = Math.hypot(x, y, z, w) || 1;
      v.q.x = x / l; v.q.y = y / l; v.q.z = z / l; v.q.w = w / l;
    }
    v.speed = Math.hypot(m.v[0], m.v[1], m.v[2]); v.speedFwd = v.speed; v.engine.rpm = m.rpm || v.engine.rpm; v.engine.throttle = m.thr || 0; v.gear = m.gear || v.gear;
    v.events.length = 0; v.updateFrame();
  }
  remoteFinish(m) {
    const c = this.cars.find((x) => x.remote && x.remote.pid === m.pid); if (!c || c.finished) return;
    c.finished = true; c.finishTime = m.time; this.finishOrder.push(c);
  }
  netState() {
    const v = this.player.v;
    return { t: 'st', pid: this.net.me, p: [v.pos.x, v.pos.y, v.pos.z], q: [v.q.x, v.q.y, v.q.z, v.q.w], v: [v.vel.x, v.vel.y, v.vel.z], rpm: Math.round(v.engine.rpm), thr: +v.engine.throttle.toFixed(2), gear: v.gear, lap: this.player.lap };
  }

  positions() {
    const arr = [...this.cars];
    arr.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1; if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return arr;
  }

  respawn(c, penalty = false) {
    const tr = this.track;
    const pr = tr.project(c.v.pos.x, c.v.pos.z, c.v.trackHint, c.proj);
    const s = pr.i >= 0 ? pr.s : 0;
    const p = tr.pointAt(s - 4, tr.lineOff[Math.max(0, pr.i)] * 0.5);
    c.v.reset(p.x, p.y + c.v.rt.cgHeight + 0.4, p.z, p.heading);
    c.v.trackHint = pr.i;
    this.syncPrev(c); this.syncCur(c);
    if (c.isPlayer) { this.drift.crash(); this.emit({ t: 'respawn' }); }
  }

  collideCars() {
    const cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      if (cs[a].remote || cs[b].remote) continue; // amistoso online: jogadores remotos não colidem (fantasmas)
      const A = cs[a].v, B = cs[b].v;
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
      if (dx * dx + dz * dz > 49 || Math.abs(B.pos.y - A.pos.y) > 2) continue;
      // cada carro como 3 círculos ao longo do comprimento
      const circles = (V) => { const r = V.rt.box.x * 0.95, L = V.rt.box.z - r * 0.6, z0 = V.rt.box.z0; return [-1, 0, 1].map((k) => ({ x: V.pos.x + V.fwd.x * (z0 + k * L), z: V.pos.z + V.fwd.z * (z0 + k * L), r })); };
      const ca = circles(A), cb = circles(B);
      for (const p of ca) for (const q of cb) {
        const ex = q.x - p.x, ez = q.z - p.z, d = Math.hypot(ex, ez), min = p.r + q.r;
        if (d >= min || d < 1e-4) continue;
        const nx = ex / d, nz = ez / d, pen = min - d;
        const mA = A.rt.mass, mB = B.rt.mass, tot = mA + mB;
        A.pos.x -= nx * pen * mB / tot; A.pos.z -= nz * pen * mB / tot;
        B.pos.x += nx * pen * mA / tot; B.pos.z += nz * pen * mA / tot;
        const rv = (B.vel.x - A.vel.x) * nx + (B.vel.z - A.vel.z) * nz;
        if (rv < 0) {
          const j = -(1.3) * rv / (1 / mA + 1 / mB);
          A.vel.x -= j * nx / mA; A.vel.z -= j * nz / mA;
          B.vel.x += j * nx / mB; B.vel.z += j * nz / mB;
          // torque de guinada leve pelo ponto de contato
          const cx = (p.x + q.x) / 2 - A.pos.x, cz = (p.z + q.z) / 2 - A.pos.z;
          A.angVel.y += (cz * (-j * nx) - cx * (-j * nz)) / A.rt.inertia.y * 0.5;
          const cx2 = (p.x + q.x) / 2 - B.pos.x, cz2 = (p.z + q.z) / 2 - B.pos.z;
          B.angVel.y += (cz2 * (j * nx) - cx2 * (j * nz)) / B.rt.inertia.y * 0.5;
          // dano funcional por contato forte (blindagem e proteções CELESTE reduzem; não anulam o impulso)
          if (j > 3000) { A.damage = Math.min(1, A.damage + j / 9e5 * (A.rt.armor ?? 1) * damageFactor(A, true)); B.damage = Math.min(1, B.damage + j / 9e5 * (B.rt.armor ?? 1) * damageFactor(B, true)); }
          onCarContact(A, B, j, nx, nz, -rv);
          if (j > 1500) {
            const pl = cs[a].isPlayer || cs[b].isPlayer;
            this.emit({ t: 'carhit', impulse: j, x: (p.x + q.x) / 2, y: A.pos.y, z: (p.z + q.z) / 2, player: pl });
            if (pl && j > 4000) this.drift.crash();
          }
        }
      }
    }
  }

  // aplica interpolação nos modelos e atualiza animações
  render(alpha, frameDt, camPos) {
    for (const c of this.cars) {
      const r = c.model.root;
      r.position.lerpVectors(c.prevPos, c.curPos, alpha);
      r.quaternion.slerpQuaternions(c.prevQ, c.curQ, alpha);
      c.model.update(c.v, frameDt, this.time);
      if (camPos) {
        const d = r.position.distanceTo(camPos);
        const lod = c.isPlayer || c.human ? 0 : this.settings.lite ? (d < 30 ? 1 : 2) : d < 25 ? 0 : d < 90 ? 1 : 2;
        if (c.lod !== lod) { c.model.setLOD(lod); c.lod = lod; }
      }
    }
  }

  results() {
    const order = this.positions();
    const p = this.player;
    return {
      mode: this.mode, track: this.track.def.id, trackName: this.track.name,
      position: order.indexOf(p) + 1, total: order.length,
      time: p.finished ? p.finishTime : this.time, bestLap: p.bestLap, lapTimes: [...p.lapTimes],
      drift: this.drift.total, driftBest: this.drift.best, damage: p.v.damage, challenges: this.challenges(),
      order: order.map((c) => ({ name: c.name, car: `${c.car.maker} ${c.car.name}`, time: c.finished ? c.finishTime : null, best: c.bestLap, player: c.isPlayer, player2: !!c.human })),
    };
  }
}
