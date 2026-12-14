// ROBÓTICO — laço principal. Simulação fixa a 60 Hz com renderização interpolada; opção de 30 FPS
// (render) mantendo a simulação a 60 Hz. Roteia eventos de jogo para efeitos, áudio e HUD.
import * as THREE from 'three';
import { Renderer, isMobile } from './render/renderer.js';
import { buildArena } from './render/arena.js';
import { VFX } from './render/vfx.js';
import { PhysicsWorld } from './physics/world.js';
import { Combat } from './game/combat.js';
import { MechActor } from './game/actor.js';
import { ThirdPersonCamera } from './game/camera.js';
import { Input, lockPointer } from './game/input.js';
import { AudioEngine } from './game/audio.js';
import { TrainingDummy, SentinelDrone } from './game/drone.js';
import { Missions } from './game/missions.js';
import { Invokar } from './boss/invokar.js';
import { PART_LABELS } from './game/systems.js';
import { HUD, LAYOUT_V } from './ui/hud.js';
import { TouchControls } from './ui/touch.js';
import { Menus, fmtTime } from './ui/menus.js';
import { ICON } from './ui/icons.js';
import { CHASSIS_BY_ID } from './data/chassis.js';
import { CORE_BY_ID, CORES } from './data/equipment.js';
import { loadSave, writeSave, resetSave, validateLoadout } from './core/save.js';
import { V3, clamp, damp } from './core/math.js';

const STEP = 1 / 60;
const Q = new URLSearchParams(location.search);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const _v = Array.from({ length: 10 }, () => new V3());
const BAND_MSG = { desgaste: 'desgaste', reduzida: 'eficiência reduzida', falhas: 'falhas', desativada: 'DESATIVADA' };

// dicas da tela de carregamento (Folha 20)
const TIPS = [
  'Defesas perfeitas no momento do impacto quase anulam o dano e abrem a janela imediata para o contra-ataque.',
  'Pressionar DEFESA de novo, logo antes do golpe, é o que conta: manter o botão apertado só faz a guarda normal.',
  'Arma sem cargas: o botão ATAQUE vira RECARREGAR. A recarga não impede andar, e trocar de arma guarda a fase.',
  'No treinamento, fique em guarda perto de um alvo: ele revida com o aríete para você treinar o tempo da defesa.',
  'O canhão em cadência ou sem carga usa o contra desarmado; o fuzil realinha o sensor e dispara uma vez.',
  'Radiadores abertos e choque térmico desestabilizam o Titã Invokar: aproveite a janela.',
  'Inimigo com integridade crítica (12% ou menos) a até 2 m: INTERAGIR vira FINALIZAR. Um golpe forte antes do commit interrompe a finalização.',
];
class Game {
  constructor() {
    this.save = loadSave();
    this.settings = this.save.settings;
    // controles v1: o gesto de dash (centro→borda rápido / toque duplo no teclado) vinha ligado e disparava ao
    // tocar no joystick para andar; desliga em saves antigos (o jogador pode religar nas configurações)
    if ((this.settings.ctrlV | 0) < 1) { this.settings.dashGesture = false; this.settings.ctrlV = 1; }
    if (this.settings.layoutV !== LAYOUT_V) { this.settings.layout = null; this.settings.layoutV = LAYOUT_V; }   // arranjo da folha 18
    this.isTouch = Q.get('touch') === '1' || (Q.get('touch') !== '0' && (matchMedia('(pointer: coarse)').matches || isMobile()));
    this.settings.pointerLock = !this.isTouch && !Q.get('test');
    if (Q.get('hitbox')) this.settings.hitboxes = true;
    if (Q.get('q')) this.settings.quality = Q.get('q');          // testes: qualidade forçada
    if (Q.get('grass') === '0') this.settings.grass = false;
    this.mode = 'loading'; this.paused = false; this.bossAvailable = true; this.boss = null;
    this.enemies = []; this.respawnQ = [];
    this.acc = 0; this.last = performance.now(); this.renderAcc = 0; this.tick = 0; this.hitStop = 0;
    this.menuCam = 'title'; this.menuT = 0;
    this.stats = null; this.deniedGate = {};
    window.__game = this;
  }
  _loading(k, txt) {
    const L = document.getElementById('loading'); if (!L) return;
    L.querySelector('.ld-bar i').style.width = Math.round(k * 100) + '%';
    if (txt) L.querySelector('.ld-txt').textContent = txt;
    const tip = L.querySelector('.ld-tip span');
    if (tip && !tip.textContent) tip.textContent = TIPS[(Math.random() * TIPS.length) | 0];
  }
  async boot() {
    this._loading(0.05, 'Inicializando renderizador…'); await nextFrame();
    const stage = document.getElementById('stage'), ui = document.getElementById('ui');
    this.R = new Renderer(stage, this.settings);
    this._loading(0.15, 'Construindo arena (pedra, água, ruínas)…'); await nextFrame();
    this.world = new PhysicsWorld();
    const pre = this.R.preset;
    this.arena = buildArena(this.R.r, { world: this.world, grassMul: this.settings.grass ? pre.grass : 0, onEvent: (e) => this._arenaEvent(e), onBreak: (b) => this._breakEvent(b) });
    this.R.setScene(this.arena.scene);
    this.arena.setShadowSize(pre.shadowMap);
    this._loading(0.5, 'Sistemas de combate e efeitos…'); await nextFrame();
    this.combat = new Combat(this.world);
    this.vfx = new VFX(this.arena.scene, this.settings); this.vfx.setQuality(pre.particles);
    this.combat.vfx = this.vfx;
    // objetivos das zonas do mapa (inimigos e objetos aparecem ao entrar em cada zona)
    this.missions = new Missions({
      scene: this.arena.scene, world: this.world, arena: this.arena,
      spawnDrone: (p, zone, minY) => { const d = new SentinelDrone(this.arena.scene, this.world, p, { minY: minY ?? p.y - 0.6 }); d.zone = zone; this.enemies.push(d); this.combat.add(d); return d; },
      spawnDummy: (p, yaw, zone) => { const d = new TrainingDummy(this.arena.scene, this.world, p, yaw); d.zone = zone; this.enemies.push(d); this.combat.add(d); return d; },
      addEnemy: (e) => { this.enemies.push(e); this.combat.add(e); },
      hurt: (hit) => (this.player && this.combat ? this.combat.deliver(this.player, hit) : null),
      onEvent: (e) => this._missionEvent(e),
    });
    this.R.onQuality = (p) => { this.vfx && this.vfx.setQuality(p.particles); this.arena && this.arena.setShadowSize(p.shadowMap); };
    this.audio = new AudioEngine(this.settings);
    const unlock = () => { this.audio.unlock(); };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { passive: true, capture: true });
    this.cam = new ThirdPersonCamera(this.R.camera, this.world, this.settings);
    this.input = new Input(this.R.r.domElement, this.settings);
    this.input.isTouch = this.isTouch;
    this.input.enabled = false;
    this.input.onPause = () => { if (this.mode === 'training' || this.mode === 'boss') { if (this.paused) { if (this.menus.cur && this.menus.cur.dataset.kind !== 'pause') return; this.resume(); } else this.pause(); } };
    this._loading(0.62, 'Montando o Vanguard peça por peça…'); await nextFrame();
    this._buildPlayer(this.save.loadout);
    this._loading(0.8, 'Interface…'); await nextFrame();
    this.hud = new HUD(ui, this.settings, { onButton: (b) => this._hudButton(b) });
    this.touch = new TouchControls(this.hud, this.input, this.settings, { onLayout: () => this._persist() });
    this.hud.setTouch(this.isTouch);
    this.hud.setLoadout(this.player, this.player.coreDef);
    this.menus = new Menus(ui, this);
    // efeitos acessíveis às entidades (boss): VFX, áudio, avisos do HUD e tremor com atenuação por distância
    this.fx = { vfx: this.vfx, audio: this.audio, warn: (id, t, k, d) => this.hud.warn(id, t, k, d),
      shake: (k, pos) => { const d = pos && this.player ? pos.distanceTo(this.player.S.pos) : 0; this.cam.addTrauma(k * (this.settings.shake ?? 0.7) * clamp(1.15 - d / 45, 0.15, 1)); } };
    const rot = document.createElement('div'); rot.className = 'rotate'; rot.innerHTML = `${ICON.swap}<div>GIRE O APARELHO<br><small style="opacity:.7;letter-spacing:.08em">o jogo é feito para tela deitada</small></div>`; document.body.appendChild(rot);
    window.addEventListener('resize', () => { this.hud.applySettings(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.audio.suspend(); if (this._playing()) this.pause(); } else this.audio.resume(); });
    window.addEventListener('blur', () => { if (this._playing() && !this.isTouch && !this.settings.pointerLock) this.pause(); });
    window.addEventListener('touchstart', () => { if (!this.isTouch) { this.isTouch = true; this.input.isTouch = true; this.settings.pointerLock = false; this.hud.setTouch(true); if (this._playing()) this.touch.setActive(true); } }, { passive: true });
    this._loading(0.9, 'Compilando materiais…'); await nextFrame();
    this._menuCamera(0);
    try { this.R.r.compile(this.arena.scene, this.R.camera); } catch { /* compila no primeiro quadro */ }
    this.R.render();
    this._loading(1, 'Pronto'); await nextFrame();
    this.save.progress.sessions++; this._persist();
    this.mode = 'title';
    this.menus.title();
    const L = document.getElementById('loading'); L.classList.add('out'); setTimeout(() => L.remove(), 600);
    requestAnimationFrame((t) => this._frame(t));
    window.__ready = true;
  }
  _playing() { return (this.mode === 'training' || this.mode === 'boss') && !this.paused; }
  _persist() { writeSave(this.save); }

  // ===================== robô do jogador =====================
  _buildPlayer(loadout, at = null) {
    const prev = this.player;
    if (prev) { this.combat.remove(prev); prev.dispose(); }
    if (this._aegis) { this._aegis.removeFromParent(); this._aegis = null; }
    const L = validateLoadout(loadout);
    const pos = at ? at.pos : this.arena.spawn, yaw = at ? at.yaw : this.arena.spawnYaw;
    const a = this.player = new MechActor({ ch: CHASSIS_BY_ID[L.chassis], core: CORE_BY_ID[L.core], loadout: L, world: this.world, scene: this.arena.scene, settings: this.settings, spawn: pos, yaw });
    if (this.settings.hitboxes) a.setHitboxDebug(true);
    this.combat.add(a);
    this.cam.yaw = yaw; this.cam.initialized = false;
    if (this.hud) this.hud.setLoadout(a, a.coreDef);
    this._aegis = null; this._field = null;
    return a;
  }
  previewLoadout(L) {
    const cur = this.player;
    if (cur.coreDef.id === L.core && cur.weapons.filter((w) => !w.unarmed).map((w) => w.def.id).join() === L.weapons.join()) return;
    this._buildPlayer(L, { pos: cur.S.pos.clone(), yaw: cur.S.yaw });
    this.player.boot = { t: 2.0, dur: 3.0 };   // reaparece já quase ligado no hangar
  }
  setLoadout(L, opts = {}) {
    this.save.loadout = validateLoadout(L); this._persist();
    const cur = this.player;
    this._buildPlayer(this.save.loadout, { pos: cur.S.pos.clone(), yaw: cur.S.yaw });
    if (opts.station) { this.menus.maintenance(this.player); }
    else if (this.mode === 'title') this.player.boot = { t: 2.0, dur: 3.0 };
  }
  repairPlayer() {
    this.player.restoreAndReboot();
    this.arena.station.userData.working = false;
    this.hud.warn('maint', 'MANUTENÇÃO CONCLUÍDA · REINICIANDO', 'ok', 2.2);
  }
  // ===================== modos =====================
  _clearEnemies() {
    for (const e of this.enemies) { this.combat.remove(e); e.dispose(); }
    this.enemies = []; this.respawnQ = []; this.boss = null; window.__boss = null;
    for (const p of this.combat.projectiles) { p.alive = false; this.vfx.projectileEnd(p, false); }
    this.combat.projectiles = [];
  }
  startMode(mode) {
    if (mode === 'boss' && !this.bossAvailable) return;
    this.menus.close(); this.paused = false;
    this._clearEnemies();
    const A = this.arena;
    this._buildPlayer(this.save.loadout, mode === 'boss' ? { pos: new V3(0, 0.02, 14), yaw: Math.PI } : null);
    if (mode === 'boss') {
      const b = this.boss = window.__boss = new Invokar(A.scene, this.world, A.bossSpawn, 0, { skipIntro: !!Q.get('nointro'), seed: (Math.random() * 1e6) | 0 });
      this.enemies.push(b); this.combat.add(b);
    }
    if (mode === 'training') {
      for (const p of A.dummySpots) { const d = new TrainingDummy(A.scene, this.world, p, Math.atan2(A.spawn.x - p.x, A.spawn.z - p.z)); this.enemies.push(d); this.combat.add(d); }
      if (this.settings.trainingDrones) for (let i = 0; i < 2; i++) this._spawnDrone(i);
    }
    A.setDronePanel(mode === 'training', mode === 'training' && !!this.settings.trainingDrones);
    A.zones.setGates(mode !== 'boss');   // no combate contra o Titã os portões da arena ficam lacrados
    this.missions.reset(mode === 'training');
    this._zone = { name: A.zones.zoneAt(this.player.S.pos), t: 0 };
    this.mode = mode;
    this.stats = { t: 0, drones: 0, dummies: 0, dealt: 0, taken: 0, deadT: 0, weak: 0, staggers: 0, vents: 0, phase: 1, winT: 0 };
    this.input.clear(); this.input.enabled = true;
    this.hud.show(true); this.hud.setTouch(this.isTouch); this.touch.setActive(this.isTouch);
    this.hud.warn('obj', mode === 'training' ? (this.settings.trainingDrones ? 'TREINAMENTO · DERRUBE OS ALVOS E ABATA OS DRONES SENTINELA' : 'TREINAMENTO · DERRUBE OS ALVOS · DRONES: PAINEL AO LADO') : 'NEUTRALIZE O TITÃ INVOKAR · NÚCLEO E RADIADORES SÃO PONTOS FRACOS', 'info', 4.5);
    if (!this.isTouch && this.settings.pointerLock) lockPointer(this.R.r.domElement);
    this.save.progress.sessions = this.save.progress.sessions || 0;
    this.audio.ui('confirm');
  }
  // drones do treinamento são opcionais (painel na área de treino); a escolha fica salva
  setTrainingDrones(on) {
    on = !!on; this.settings.trainingDrones = on; this._persist();
    if (this.mode !== 'training') return;
    const alive = this.enemies.filter((e) => e.isDrone && e.alive);
    if (on) { for (let i = alive.length; i < 2; i++) this._spawnDrone(i); }
    else {
      for (let i = this.enemies.length - 1; i >= 0; i--) { const e = this.enemies[i]; if (e.isDrone) { this.combat.remove(e); e.dispose(); this.enemies.splice(i, 1); if (this.player.lock === e) { this.player.lock = null; this.player.lockAcq = 0; } } }
      this.respawnQ.length = 0;
    }
    this.arena.setDronePanel(true, on);
    if (this.hud) this.hud.warn('drones', on ? 'DRONES SENTINELA ATIVADOS' : 'DRONES SENTINELA DESATIVADOS', on ? '' : 'ok', 1.8);
  }
  _spawnDrone(i) {
    const spots = this.arena.droneSpots, p = spots[i % spots.length].clone();
    const d = new SentinelDrone(this.arena.scene, this.world, p);
    this.enemies.push(d); this.combat.add(d); return d;
  }
  pause(kind = 'pause') {
    if (!this._playing()) return;
    this.paused = true; this.input.enabled = false; this.input.clear(); this.touch.releaseAll(); this.touch.setActive(false);
    if (document.pointerLockElement) document.exitPointerLock();
    if (kind === 'pause') this.menus.pause();
    else if (kind === 'settings') this.menus.settings(() => this.menus.pause());
    else if (kind === 'backpack') this.menus.backpack();
    else if (kind === 'maintenance') { this.arena.station.userData.working = true; this.menus.maintenance(this.player); }
    if (this.menus.cur) this.menus.cur.dataset.kind = kind;
  }
  resume() {
    if (!this.paused) return;
    this.menus.close(); this.paused = false; this.input.clear(); this.input.enabled = true;
    this.arena.station.userData.working = false;
    this.touch.setActive(this.isTouch); this.hud.show(true);
    if (!this.isTouch && this.settings.pointerLock) lockPointer(this.R.r.domElement);
    this.last = performance.now();
  }
  quitToTitle(silent) {
    this._clearEnemies(); this.missions.reset(false); this.paused = false; this.mode = 'title';
    this.input.enabled = false; this.input.clear(); this.touch.setActive(false); this.hud.show(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this._buildPlayer(this.save.loadout); this.player.boot = { t: 2.0, dur: 3.0 };
    if (!silent) this.menus.title();
  }
  resetSave() {
    resetSave(); const fresh = loadSave();
    Object.assign(this.settings, fresh.settings); this.settings.pointerLock = !this.isTouch && !Q.get('test');
    this.save.loadout = fresh.loadout; this.save.progress = fresh.progress;
    this.applySettings();
  }
  applySettings() {
    const s = this.settings;
    this.R.applySettings(s); this.R.camera.fov = s.fov;
    this.hud.applySettings(); this.audio.applyVolumes();
    if (this.arena.grass) this.arena.grass.mesh.visible = !!s.grass;
    if (this.player) this.player.setHitboxDebug(!!s.hitboxes);
    this._persist();
  }
  setMenuCamera(k) { this.menuCam = k; }
  _hudButton(b) {
    if (!this._playing()) return;
    this.audio.ui('click');
    if (b === 'camera') { this.cam.mode ^= 1; this.hud.warn('cam', this.cam.mode ? 'CÂMERA APROXIMADA' : 'CÂMERA PADRÃO', 'info', 1); }
    else this.pause(b === 'settings' ? 'settings' : b === 'backpack' ? 'backpack' : 'pause');
  }

  // ===================== laço =====================
  _frame(now) {
    requestAnimationFrame((t) => this._frame(t));
    let dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (window.__fixedFrames) dt = STEP * window.__fixedFrames;
    // 30 FPS: render a cada ~33 ms (simulação continua a 60 Hz)
    if (this.settings.fps === 30 && !window.__fixedFrames) { this.renderAcc += dt; if (this.renderAcc < 1 / 30 - 0.004) { this.last = now - this.renderAcc * 1000; return; } dt = this.renderAcc; this.renderAcc = 0; }
    const playing = this._playing();
    const simulate = playing || this.mode === 'title';
    if (simulate) {
      if (this.hitStop > 0) { this.hitStop -= dt; }
      else {
        this.acc += dt; let n = 0;
        while (this.acc >= STEP && n < 8) { this._fixed(STEP, playing); this.acc -= STEP; n++; }
        if (n === 8) this.acc = 0;
      }
    }
    const alpha = this.acc / STEP;
    const a = this.player;
    if (playing) { const l = this.input.frameLook(dt); this.cam.rotate(l.dx, l.dy); }
    a.flushVisual(); a.render(alpha, dt);
    for (const e of this.enemies) e.render(alpha, dt);
    if (this.mode === 'title') this._menuCamera(dt);
    else if (playing) this.cam.update(dt, a, { combat: this.combat, boss: this.boss });
    this._continuousFx(dt);
    this.arena.update(dt); this.arena.followShadow(a.S.pos);
    for (const b of this.world.bodies) if (b.mesh) { b.mesh.position.copy(b.pos); b.mesh.quaternion.copy(b.quat); }
    this.vfx.update(dt, this.R.camera);
    this.audio.setListener(this.R.camera.position, this.cam.yaw);
    this._audioLoops(a, dt);
    if (playing) this._zoneHud(a, dt);
    if (this.mode !== 'title') this.hud.update(dt, { actor: a, camera: this.R.camera, combat: this.combat, boss: this.boss, interactables: this.arena.interactables, camYaw: this.cam.yaw, objMarks: this.missions.marks, objective: this.missions.tracker() });
    if (this.pendingMaint && playing) { this.pendingMaint = null; this.pause('maintenance'); }
    this.R.adaptFrame(dt);
    this.R.render();
  }
  _fixed(dt, playing) {
    this.tick++;
    const a = this.player;
    let inp = this._neutral || (this._neutral = { move: { x: 0, y: 0 }, camYaw: 0, aimPoint: new V3() });
    inp.camYaw = this.cam.yaw;
    if (playing) {
      inp = this.input.consume(this.cam.yaw, this.cam.aimPoint.clone());
      if (inp.cameraPressed) { this.cam.mode ^= 1; }
    }
    const ctx = this.ctx || (this.ctx = { world: this.world, combat: this.combat, interactables: this.arena.interactables, openMaintenance: (actor) => { this.pendingMaint = actor; } });
    this.arena.fixedUpdate(dt); this.world.step(dt);
    a.tick(dt, inp, ctx);
    const ectx = this._ectx || (this._ectx = { player: a, combat: this.combat, world: this.world, fx: this.fx });
    ectx.player = a;
    for (const e of this.enemies) e.tick(dt, ectx);
    this.combat.step(dt);
    this._route(a);
    if (playing) this._modeTick(dt);
  }
  _modeTick(dt) {
    const S = this.stats; S.t += dt;
    // remove destroços terminados e agenda novo drone
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.remove) { this.combat.remove(e); e.dispose(); this.enemies.splice(i, 1); }
    }
    for (const r of this.respawnQ) r.t -= dt;
    while (this.respawnQ.length && this.respawnQ[0].t <= 0) { const r = this.respawnQ.shift(); if (this.mode === 'training' && this.settings.trainingDrones && this.enemies.filter((e) => e.isDrone && e.alive).length < 3) this._spawnDrone(r.i); }
    if (this.mode === 'training') this.missions.update(dt, this.player, S.t);
    if (this.boss && !this.boss.alive && !this.player.dead) {
      S.winT += dt;
      if (S.winT > 5.5 && !this._resultsShown) { this._resultsShown = true; this._results(true); }
    } else if (this.player.dead) {
      S.deadT += dt;
      if (S.deadT > 3.5 && !this._resultsShown) { this._resultsShown = true; this._results(false); }
    } else this._resultsShown = false;
  }
  _results(win) {
    const S = this.stats, pr = this.save.progress;
    let stats;
    if (this.mode === 'boss') {
      const b = this.boss;
      if (win) { pr.wins = (pr.wins || 0) + 1; if (!pr.bestTime || S.t < pr.bestTime) pr.bestTime = S.t; } else pr.losses = (pr.losses || 0) + 1;
      stats = [['Tempo', fmtTime(S.t)], ['Integridade do Titã', b ? Math.round(b.hp / b.maxHp * 100) + '%' : '—'], ['Fase alcançada', S.phase], ['Acertos em pontos fracos', S.weak], ['Desestabilizações', S.staggers], ['Superaquecimentos', S.vents], ['Defesas perfeitas', S.parries || 0], ['Contra-ataques', S.counters || 0], ['Finalizações', S.finishers || 0], ['Dano causado', Math.round(S.dealt)], ['Dano recebido', Math.round(S.taken)]];
    } else {
      pr.trainingKills += S.drones;
      stats = [['Tempo', fmtTime(S.t)], ['Zonas asseguradas', `${this.missions.doneCount}/${this.missions.list.length}`], ...(this.missions.over.state !== 'idle' ? [['Sobrecarga na oficina', this.missions.over.state === 'done' ? `${this.missions.over.shocks} choque(s)` : 'em curso']] : []), ...(this.missions.rock.state !== 'idle' ? [['Deslizamento (rota inferior)', this.missions.rock.state === 'done' ? `${this.missions.rock.hits} impacto(s)` : 'em curso']] : []), ...(this.missions.amb.state !== 'idle' ? [['Emboscada na passarela', this.missions.amb.state === 'done' ? 'repelida' : `${this.missions.amb.n}/${this.missions.amb.total}`]] : []), ['Drones abatidos', S.drones], ['Alvos derrubados', S.dummies], ['Defesas perfeitas', S.parries || 0], ['Contra-ataques', S.counters || 0], ['Finalizações', S.finishers || 0], ['Dano causado', Math.round(S.dealt)], ['Dano recebido', Math.round(S.taken)]];
    }
    this._persist();
    this.paused = true; this.input.enabled = false; this.touch.setActive(false);
    if (document.pointerLockElement) document.exitPointerLock();
    // nota de desempenho: vitória com pouco dano recebido e uso de defesa perfeita / contra-ataque
    const hpMax = this.player ? this.player.sys.maxHp : 1000, tk = S.taken / hpMax, skill = (S.parries || 0) + (S.counters || 0);
    const grade = this.mode !== 'boss' ? null : !win ? 'C' : tk < 0.25 && skill >= 3 ? 'S' : tk < 0.5 ? 'A' : 'B';
    this.menus.results({ win, grade, title: this.mode === 'training' ? 'TREINAMENTO' : 'BATALHA · TITÃ INVOKAR', stats });
  }
  // ===================== câmera de menu =====================
  _menuCamera(dt) {
    this.menuT += dt;
    const a = this.player, c = this.R.camera, p = a.S.pos, yaw = a.S.yaw;
    const f = _v[0].set(Math.sin(yaw), 0, Math.cos(yaw));
    let ang, dist, h, look, shift;
    if (this.menuCam === 'hangar') { ang = this.menuT * 0.22 + 0.5; dist = 6.4; h = 1.6; look = 1.3; shift = 0; }
    else { ang = 0.55 + Math.sin(this.menuT * 0.12) * 0.22; dist = 5.2; h = 1.55; look = 1.55; shift = -1.35; }
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const dir = _v[1].set(f.x * cs - f.z * sn, 0, f.x * sn + f.z * cs);
    const want = _v[2].copy(p).addScaledVector(dir, dist); want.y = p.y + h;
    if (!this._mcInit) { c.position.copy(want); this._mcInit = true; } else c.position.lerp(want, 1 - Math.exp(-3 * dt));
    const right = _v[3].set(dir.z, 0, -dir.x);       // direita da câmera olhando para o robô
    const tgt = _v[4].copy(p); tgt.y += look; tgt.addScaledVector(right, shift);
    c.lookAt(tgt);
    if (Math.abs(c.fov - 42) > 0.01) { c.fov = 42; c.updateProjectionMatrix(); }
    this.cam.yaw = Math.atan2(-dir.x, -dir.z); this.cam.initialized = false;
  }

  // ===================== efeitos contínuos =====================
  _continuousFx(dt) {
    const a = this.player, cc = a.coreCtl, col = a.coreDef.color, V = this.vfx;
    // rastro da lâmina durante os golpes
    const w = a.weapon;
    if (w && w.bladeTip && a.act && a.act.kind === 'blade') {
      const tr = V.trail('blade', a.coreCtl.active > 0 && cc.id === 'ignis' ? 0xff7a20 : 0x9ad8ff);
      tr.push(w.bladeBase.getWorldPosition(_v[0]), w.bladeTip.getWorldPosition(_v[1]), V.time);
    }
    const core = a.rig.sockets.core; core.getWorldPosition(_v[2]);
    const dts = Math.min(dt, 0.05);
    // ventilação: vapor pelas saídas traseiras quando a temperatura sobe
    if (a.sys.fan > 0.45 && Math.random() < a.sys.fan * dts * 14) {
      const back = _v[3].copy(a.forward(_v[4])).negate();
      V.steam(_v[5].copy(_v[2]).addScaledVector(back, 0.35).add(_v[6].set(0, 0.25, 0)), back, a.sys.fan);
    }
    if (cc.id === 'ignis' && cc.active > 0 && Math.random() < dts * 20) V.embers(_v[2], col, 2, 0.25, 1.6);
    if (cc.id === 'voltrix' && cc.window > 0 && Math.random() < dts * 9) {
      const b = a.rig.bones; const s = Math.random() < 0.5 ? '_L' : '_R';
      if (b['thigh' + s] && b['foot' + s]) V.lightning(b['thigh' + s].getWorldPosition(_v[3]), b['foot' + s].getWorldPosition(_v[4]), 0xffe680, 0.07, 7, 0.12);
    }
    // barreira do Aegiron: casca hexagonal translúcida (opacidade segue a barreira restante)
    if (cc.id === 'aegiron' && cc.active > 0) {
      if (!this._aegis) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 2), new THREE.MeshBasicMaterial({ color: 0x5cff2a, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        const s2 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5cff2a, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
        m.add(s2); this.arena.scene.add(m); this._aegis = m;
      }
      const k = cc.barrierMax ? cc.barrier / cc.barrierMax : 0;
      this._aegis.visible = true; this._aegis.position.set(a.S.pos.x, a.S.pos.y + 1.35, a.S.pos.z);
      this._aegis.rotation.y += dt * 0.4; this._aegis.material.opacity = 0.12 + 0.35 * k * (0.85 + 0.15 * Math.sin(V.time * 9));
      this._aegis.scale.set(1, 1.18, 1);
    } else if (this._aegis) this._aegis.visible = false;
    // campo do Nexoris: partículas convergindo para o centro durante a atração
    if (cc.field) {
      const f = cc.field, pull = f.t < f.dur;
      if (pull) for (let i = 0; i < V.n(10); i++) {
        const u = Math.random() * 2 - 1, th = Math.random() * 6.283, r = 2.5 + Math.random() * 4.5, s = Math.sqrt(1 - u * u);
        const p = _v[3].set(f.center.x + s * Math.cos(th) * r, f.center.y + u * r * 0.6, f.center.z + s * Math.sin(th) * r);
        const vel = _v[4].subVectors(f.center, p).multiplyScalar(1.6);
        V.add.emit(p, vel, Math.random() < 0.3 ? 0xffffff : 0x22f0c8, 0.18, 0.55, { drag: 0.2 });
      }
      if (!this._field) { this._field = V.sprite(f.center, 0x22f0c8, 2.5, f.dur + 0.4, 'glow'); }
    } else this._field = null;
    this._hazeFx(a, cc);
  }
  // aviso ao entrar numa área do mapa do Titã (verificado a cada 0,4 s; sem repetir a mesma)
  _zoneHud(a, dt) {
    const Z = this._zone || (this._zone = { name: null, t: 0 });
    Z.t -= dt; if (Z.t > 0) return; Z.t = 0.4;
    const n = this.arena.zones.zoneAt(a.S.pos);
    if (n && n !== Z.name) { Z.name = n; this.hud.warn('zone', n, 'info', 2.4); }
  }
  _audioLoops(a, dt) {
    this.audio.updateLoops({ fan: a.sys.fan, power: a._power, boost: a.coreCtl.boost, heat: clamp((a.sys.temperature - 40) / 80, 0, 1), core: a.coreCtl.id, coreActive: a.coreCtl.active > 0 ? 1 : 0, servo: this._servoLevel(a, dt), load: a.S.grounded ? clamp(a.S.vel.length() / 8, 0, 1) : 0.3, bossNear: this.boss && this.boss.alive ? clamp(1 - this.boss.center.distanceTo(a.S.pos) / 40, 0, 1) : 0 });
  }
  // servo contínuo: soma da velocidade angular das articulações principais (rad/s), suavizada
  _servoLevel(a, dt) {
    const B = a.rig.bones, sv = this._sv || (this._sv = { names: ['thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R', 'upperArm_L', 'foreArm_L', 'upperArm_R', 'foreArm_R', 'spine2', 'chest'].filter((n) => B[n]), prev: null, lvl: 0, rate: 0 });
    if (!sv.prev || sv.rig !== a.rig) { sv.rig = a.rig; sv.prev = sv.names.map((n) => B[n].quaternion.clone()); return sv.lvl; }
    if (!(dt > 0)) return sv.lvl;
    let sum = 0;
    for (let i = 0; i < sv.names.length; i++) { const q = B[sv.names[i]].quaternion, p = sv.prev[i]; const d = Math.min(1, Math.abs(q.dot(p))); sum += 2 * Math.acos(d); p.copy(q); }
    sv.rate = sum / Math.min(dt, 0.1);
    const target = clamp((sv.rate - 0.8) / 40, 0, 1);   // caminhada plena ≈ 40 rad/s somados
    sv.lvl += (target - sv.lvl) * Math.min(1, dt * (target > sv.lvl ? 14 : 5));
    return sv.lvl;
  }
  // distorção de calor/energia: saídas traseiras quentes, núcleo em uso, carga do canhão, Invokar ventilando e explosões
  _hazeFx(a, cc) {
    const H = this._hz || (this._hz = { list: [], pool: Array.from({ length: 6 }, () => ({ pos: new V3(), r: 0, k: 0 })) });
    const L = H.list; L.length = 0; let pi = 0;
    const put = (p, r, k) => { if (k <= 0.01 || pi >= H.pool.length) return; const o = H.pool[pi++]; o.pos.copy(p); o.r = r; o.k = k; L.push(o); };
    const core = _v[2];   // já preenchido com a posição do núcleo
    const T = a.sys.temperature;
    if (T > 60) put(_v[7].copy(core).addScaledVector(a.forward(_v[8]), -0.45).add(_v[9].set(0, 0.45, 0)), 0.75, clamp((T - 60) / 40, 0, 1) * 0.85);
    if (cc.active > 0) put(core, cc.id === 'ignis' ? 1.2 : 0.95, cc.id === 'ignis' ? 0.8 : 0.45);
    if (a.cannon && a.weapon && a.weapon.muzzle) put(a.weapon.muzzle.getWorldPosition(_v[7]), 0.5 + a.S.charge * 0.5, 0.25 + a.S.charge * 0.6);
    const b = this.boss;
    if (b && b.alive && (b.state === 'vent' || b.temp > 80)) put(_v[7].copy(b.center).add(_v[8].set(0, 1.5, 0)), 3.2, b.state === 'vent' ? 0.9 : 0.4);
    for (const h of this.vfx.hazes) L.push(h);
    this.R.setHaze(L, this.vfx.time);
  }

  // ===================== eventos =====================
  _route(a) {
    const A = this.audio, V = this.vfx, H = this.hud, cam = this.cam, mass = a.mass, S = this.stats;
    for (const e of a.events) {
      const pos = e.pos || e.point || a.S.pos;
      switch (e.type) {
        case 'step': A.step(e.pos, e.mat, e.strength, mass); if (e.strength > 1.1) V.dust(e.pos, e.mat, 3, 0.35, 0.6); break;
        case 'servo': if (!e.head || Math.random() < 0.5) A.servo(a.center, e.strength || 0.5); break;
        case 'hydraulic': A.hydraulic(a.S.pos, e.strength || 1); break;
        case 'swing': A.swing(a.center, /heavy|pesado/.test(e.name || '')); break;
        case 'strike': A.servo(a.center, e.name === 'hidraulico' ? 0.9 : 0.55); break;
        case 'strikeHit': A.impact(e.point, 'metal', e.heavy ? 1.3 : 0.7); V.sparksAt(e.point, _v[0].set(0, 1, 0), e.heavy ? 16 : 7, 0xffc070, 6); cam.addTrauma((e.heavy ? 0.18 : 0.06) * this.settings.shake); this.hitStop = e.heavy ? 0.05 : 0.025; break;
        case 'reloadStep': {
          const ph = { unlock: 'destrava', lock: 'trava', take: 'encaixe', insert: 'encaixe', ready: 'trava' }[e.ev];
          if (ph) A.swapLock(a.center, ph); else if (e.ev === 'energize' || e.ev === 'ignite') A.charge(a.center, e.ev === 'ignite' ? 0.3 : 0.6, 60); else if (e.ev === 'vent') A.hydraulic(a.S.pos, 0.7); else A.click(a.center, 1400, 0.25);
          break;
        }
        case 'reload': if (e.phase === 'READY') A.ui('confirm'); break;
        // defesa perfeita: faísca de contato e compressão do antebraço; oportunidade de contra-ataque
        case 'parry': if (S) S.parries = (S.parries || 0) + 1; A.impact(e.point, 'metal', e.heavy ? 1.5 : 1.1); A.swapLock(a.center, 'trava'); V.sparksAt(e.point, _v[0].set(0, 1, 0), e.heavy ? 26 : 18, 0xbfe6ff, 9); V.light(e.point, 0x9fd8ff, e.heavy ? 9 : 6, 0.1); cam.addTrauma((e.heavy ? 0.22 : 0.12) * this.settings.shake); this.hitStop = 0.06; H.warn('parry', 'DEFESA PERFEITA', 'ok', 0.9); break;
        case 'counterReady': A.ui('lock'); H.warn('ctr', this.isTouch ? 'CONTRA-ATAQUE · ATAQUE' : 'CONTRA-ATAQUE · ATAQUE (J / CLIQUE)', 'ok', Math.max(0.35, e.t)); break;
        case 'counter': if (S) S.counters = (S.counters || 0) + 1; A.hydraulic(a.S.pos, 1.1); A.servo(a.center, 0.9); break;
        case 'finisher': A.ui('lock'); A.servo(a.center, 0.9); H.warn('fin', e.name === 'protocolo_colossal' ? 'PROTOCOLO COLOSSAL' : 'PROTOCOLO DE DESATIVAÇÃO', 'ok', 1.6); break;
        case 'finisherCommit': if (S) S.finishers = (S.finishers || 0) + 1; A.impact(e.point, 'metal', 1.9); A.hydraulic(a.S.pos, 1.4); V.sparksAt(e.point, _v[0].set(0, 1, 0), 34, 0xffc070, 12); V.light(e.point, 0xffa040, 14, 0.18); cam.addTrauma(0.32 * this.settings.shake); this.hitStop = 0.09; H.warn('fin', e.name === 'protocolo_colossal' ? 'CONEXÃO DO NÚCLEO ROMPIDA' : 'ALVO DESATIVADO', 'ok', 1.8); break;
        case 'finisherAbort': if (e.why !== 'fim') H.warn('fin', 'FINALIZAÇÃO INTERROMPIDA', '', 1.2); break;
        case 'corePulse': A.charge(a.center, 0.35, 40); break;
        case 'clank': A.impact(e.pos, 'metal', 0.9); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 4, 0xffc070, 3); break;
        case 'taunt': for (const en of this.enemies) if (en.isDrone && en.alive) en.state = 'engage'; H.warn('taunt', 'PROVOCAÇÃO · INIMIGOS ALERTADOS', 'info', 1.6); break;
        case 'valve': A.hydraulic(e.pos, 0.6); V.dust(e.pos, 'metal', 4, 0.25, 0.35); break;
        case 'bladeHit': A.bladeHit(e.point, e.heavy); V.sparksAt(e.point, _v[0].set(0, 1, 0), e.heavy ? 22 : 12, 0xffc070, 8); V.light(e.point, 0xffb060, e.heavy ? 10 : 5, 0.08); cam.addTrauma(e.heavy ? 0.28 * this.settings.shake : 0.12 * this.settings.shake); this.hitStop = e.heavy ? 0.075 : 0.04; break;
        case 'fire': if (e.kind === 'canhao') { A.cannon(e.pos); cam.addTrauma(0.35 * this.settings.shake); } else { A.rifle(e.pos); cam.addTrauma(0.04 * this.settings.shake); } break;
        case 'cannonCharge': A.cannonCharge(a.center, 1.1); break;
        case 'heavyCharge': A.charge(a.center, 0.55, 80); break;
        case 'dash': A.dash(e.pos, e.voltrix); V.dust(e.pos, a.groundMat, 10, 0.6, 0.4); if (e.voltrix) V.lightning(_v[0].copy(e.pos).add(_v[1].set(0, 1.2, 0)), _v[2].copy(e.pos).addScaledVector(e.dir, 4).add(_v[3].set(0, 1.2, 0)), 0xffe680, 0.15, 10, 0.3); break;
        case 'jump': A.jump(e.pos); V.dust(e.pos, a.groundMat, 8, 0.5, 0.5); break;
        case 'land': A.step(e.pos, e.mat, 1 + e.strength * 2, mass); V.dust(e.pos, e.mat, Math.round(6 + e.strength * 18), 0.9, 0.5); cam.addTrauma(Math.min(0.4, e.strength * 0.25) * this.settings.shake); if (e.strength > 1) V.ring(e.pos, 0xc8b8a0, 0.3, 2.2 * Math.min(2, e.strength), 0.35); break;
        case 'water': V.splash(e.pos, 22, 1.2); A.impact(e.pos, 'water', 1); break;
        case 'hurt': {
          A.hurt(e.point, e.blocked); H.hurtFlash(clamp(e.dmg / 90, 0.25, 1)); H.damage(e.point, Math.round(e.dmg), e.blocked ? 'blk' : 'me', this.R.camera);
          V.sparksAt(e.point, _v[0].set(0, 1, 0), e.blocked ? 14 : 8, e.blocked ? 0x8ad4ff : 0xffa050, 6);
          cam.addTrauma(clamp(e.dmg / 120, 0.08, 0.5) * this.settings.shake);
          if (S) S.taken += e.dmg;
          break;
        }
        case 'knockdown': A.hydraulic(e.pos, 1.6); cam.addTrauma(0.45 * this.settings.shake); H.warn('kd', 'DESEQUILÍBRIO · QUEDA', '', 1.4); break;
        case 'impact': A.impact(e.point, e.material, e.strength); V.dust(e.point, e.material, 4, 0.4, 0.5); break;
        case 'recoverStart': A.hydraulic(a.S.pos, 1.2); break;
        case 'recovered': A.hydraulic(a.S.pos, 0.8); break;
        case 'kineticRecover': if (e.ue > 1) H.warn('kin', `RECUPERAÇÃO CINÉTICA +${Math.round(e.ue)} UE`, 'ok', 0.9); break;
        case 'supportTest': A.impact(e.point, e.mat, 0.35); V.dust(e.point, e.mat, 6, 0.35, 0.4); H.warn('sup', e.why === 'sem_espaco' ? 'SEM ESPAÇO PARA LEVANTAR · REPOSICIONANDO' : e.why === 'apoio_fraco' ? 'SEM APOIO FIRME · LEVANTANDO COM CAUTELA' : 'APOIO INSTÁVEL · REPLANEJANDO', 'info', 1.2); break;
        case 'recoverCrawl': A.hydraulic(a.S.pos, 0.5); break;
        case 'shutdown': A.ui('critical'); H.warn('dead', 'INTEGRIDADE ZERADA · DESLIGAMENTO', '', 4); break;
        case 'boot': A.click(a.center, 900 + ['nucleo', 'circuitos', 'sensores', 'pressao', 'postura', 'pronto'].indexOf(e.phase) * 260, 0.35); if (e.phase === 'pressao') A.hydraulic(a.S.pos, 0.7); break;
        case 'swapLock': A.swapLock(a.center, e.phase); break;
        case 'interact': A.click(a.center, 2200, 0.4); break;
        case 'lock': if (e.on) A.ui('lock'); break;
        case 'denied': {
          const now = performance.now(); if (now - (this.deniedGate[e.what] || 0) < 700) break; this.deniedGate[e.what] = now;
          H.denied(e.what); A.ui('deny'); break;
        }
        case 'ability': this._abilityFx(a, e); break;
        case 'nexorisRelease': V.ring(e.pos, 0x22f0c8, 0.5, 8, 0.5); V.ring(e.pos, 0xffffff, 0.2, 5, 0.3); V.light(e.pos, 0x22f0c8, 24, 0.35, 20); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 30, 0xd0a0ff, 12); A.explosion(e.pos, 1.4); cam.addTrauma(0.3 * this.settings.shake); break;
        case 'band': if (e.band === 'alerta' || e.band === 'superaquecimento') A.ui('alert'); break;
        case 'critical': if (e.on) { A.ui('critical'); H.warn('crit', 'TEMPERATURA CRÍTICA · AÇÕES BLOQUEADAS', '', 3); } break;
        case 'partBand': if (BAND_MSG[e.band] && (e.band === 'falhas' || e.band === 'desativada' || e.band === 'reduzida')) { H.warn('pb_' + e.group, `${PART_LABELS[e.group]}: ${BAND_MSG[e.band]}`, '', 2.6); if (e.band === 'desativada') A.ui('alert'); } break;
        default: break;
      }
    }
    a.events.length = 0;
    for (const en of this.enemies) {
      for (const e of en.events) {
        switch (e.type) {
          case 'droneTelegraph': A.charge(e.pos, e.dur, 160); V.light(e.pos, 0xff3020, 5, e.dur, 8); break;
          case 'droneFire': A.rifle(e.pos); break;
          case 'droneAlert': A.click(e.pos, 2600, 0.5); break;
          case 'dummyTele': A.click(e.pos, 1800, 0.45); A.hydraulic(e.pos, 0.6); break;
          case 'droneDown': A.explosion(e.pos, 0.5); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 24, 0xffc070, 9); V.light(e.pos, 0xff8040, 10, 0.15); if (S) S.drones++; if (en.zone) this.missions.onEnemyDown(en, e.pos); else this.respawnQ.push({ t: 12, i: (Math.random() * 3) | 0 }); H.warn('kill', 'DRONE SENTINELA ABATIDO', 'ok', 1.6); break;
          case 'droneCrash': V.explosion(e.pos, 1.6, 0xff6a20); A.explosion(e.pos, 0.8); cam.addTrauma(clamp(0.3 - e.pos.distanceTo(a.S.pos) * 0.01, 0, 0.3) * this.settings.shake); break;
          case 'dummyDown': A.hydraulic(e.pos, 1.3); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 18, 0xffc070, 7); if (S) S.dummies++; if (en.zone) this.missions.onEnemyDown(en, e.pos); break;
          case 'capDown': V.explosion(e.pos, 2.2, 0xff4020); A.explosion(e.pos, 1); V.light(e.pos, 0xff3010, 30, 0.4, 18); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 40, 0xff9050, 12); cam.addTrauma(clamp(0.45 - e.pos.distanceTo(a.S.pos) * 0.02, 0, 0.45) * this.settings.shake); if (S) S.caps = (S.caps || 0) + 1; this.missions.onEnemyDown(en, e.pos); break;
          case 'dummyReset': case 'hydraulic': A.hydraulic(e.pos, 0.8); break;
          case 'plateTear': A.impact(e.pos, 'metal', e.off ? 1.2 : 0.6); V.sparksAt(e.pos, _v[0].set(0, 1, 0), e.off ? 14 : 6, 0xffc070, 6); break;
          case 'circuitOff': A.click(e.pos, 3400, 0.18); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 3, 0xff7a30, 3); break;
          case 'clank': A.impact(e.pos, 'metal', 0.7); break;
          case 'bossPhase': if (S) S.phase = e.phase; break;
          case 'bossStagger': if (S) S.staggers++; break;
          case 'bossFinal': if (S) S.staggers++; A.ui('lock'); break;
          case 'bossVent': if (S) S.vents++; break;
          case 'bossDefeated': A.ui('confirm'); cam.addTrauma(0.6 * this.settings.shake); break;
          default: break;
        }
      }
      en.events.length = 0;
    }
    for (const e of this.combat.events) {
      switch (e.type) {
        case 'hit':
          if (e.team === 'player') { H.damage(e.point, Math.round(e.dmg), e.crit ? 'crit' : '', this.R.camera); if (S) { S.dealt += e.dmg; if (e.crit && e.target && e.target.isBoss) S.weak++; } if (e.kind !== 'blade') { V.sparksAt(e.point, _v[0].set(0, 1, 0), 8, 0xffd080, 6); A.impact(e.point, 'metal', 0.5); } }
          break;
        case 'block': H.damage(e.point, 'BLOQUEADO', 'blk', this.R.camera); break;
        case 'evade': H.damage(e.point, 'ESQUIVA', 'blk', this.R.camera); break;
        case 'impact': V.sparksAt(e.point, e.normal || _v[0].set(0, 1, 0), 6, 0xffc070, 5); V.dust(e.point, e.material, e.broke ? 14 : 4, 0.4, 0.5); A.impact(e.point, e.material, e.strength); break;
        case 'explosion': V.explosion(e.point, e.radius, e.team === 'enemy' ? 0xff4020 : 0xff8a30); A.explosion(e.point, e.radius / 3); cam.addTrauma(clamp(0.5 - e.point.distanceTo(a.S.pos) * 0.02, 0, 0.5) * this.settings.shake); break;
        default: break;
      }
    }
    this.combat.events.length = 0;
    // impactos de props (caixas caindo, tombando): som e poeira; antes a fila nunca era consumida e só crescia
    for (const e of this.world.events) { const k = clamp(e.speed / 9, 0.15, 0.8); V.dust(e.point, e.material, e.speed > 4 ? 5 : 2, 0.35, 0.45); A.impact(e.point, e.material, k); }
    this.world.events.length = 0;
  }
  _abilityFx(a, e) {
    const V = this.vfx, A = this.audio, def = a.coreDef, p = e.pos;
    A.ability(p, e.core);
    const g = _v[6].set(p.x, p.y + 0.05, p.z);
    switch (e.core) {
      // Sobrecarga de Atuadores: pulso de pressão e faíscas dos atuadores (sem lançar fogo)
      case 'ignis': V.ring(g, def.color, 0.3, 2.2, 0.35); V.sparksAt(_v[7].copy(p).add(_v[0].set(0, 1.3, 0)), _v[1].set(0, 1, 0), 14, def.color2, 4); V.light(p, def.color, 14, 0.4, 10); break;
      // Resfriamento Forçado: vapor sai dos radiadores do tronco (sem onda de gelo — cap. 09)
      case 'cryon': for (let i = 0; i < 8; i++) V.steam(_v[7].copy(p).add(_v[0].set(Math.cos(i) * 0.6, 1.2, Math.sin(i) * 0.6)), _v[1].set(Math.cos(i), 0.3, Math.sin(i)), 1.2, 0xe8f8ff); V.light(p, def.color, 14, 0.5, 14); break;
      case 'voltrix': for (let i = 0; i < 4; i++) { const ang = i * 1.57; V.lightning(_v[7].copy(p).add(_v[0].set(0, 1.5, 0)), _v[1].copy(p).add(_v[2].set(Math.cos(ang) * 0.5, 0.15, Math.sin(ang) * 0.5)), def.color, 0.12, 8, 0.25); } V.light(p, def.color, 18, 0.25, 12); break;
      case 'aegiron': V.ring(g, def.color, 0.3, 2.4, 0.4); V.light(p, def.color, 12, 0.4, 10); break;
      case 'nexoris': V.light(p, def.color, 14, 0.5, 14); break;
      default: break;
    }
    this.cam.addTrauma(0.15 * this.settings.shake);
  }
  // objetivos das zonas: avisos, efeitos e recompensa (reparo de 25% da integridade por zona assegurada)
  _missionEvent(e) {
    const H = this.hud, A = this.audio, V = this.vfx;
    switch (e.type) {
      case 'missionStart': H.warn('mission', `${e.name} · ${e.goal}`, 'info', 3.6); if (A) A.ui('alert'); break;
      case 'missionStep': if (A) A.ui('click'); break;
      case 'cellPick': V.light(e.pos, 0x40e8ff, 14, 0.4, 10); V.sparksAt(e.pos, _v[0].set(0, 1, 0), 22, 0x80f0ff, 7); V.ring(e.pos, 0x40e8ff, 0.4, 3, 0.4); H.warn('cell', 'CÉLULA DE ENERGIA RECUPERADA', 'ok', 1.6); break;
      case 'terminalOn': V.light(e.pos, 0x30ff80, 10, 0.4, 8); if (A) { A.click(e.pos, 2200, 0.4); A.hydraulic(e.pos, 0.7); } H.warn('term', e.id === 'resfriamento' ? 'TORRE DE RESFRIAMENTO RELIGADA' : 'TERMINAL REATIVADO', 'ok', 1.6); break;
      case 'missionDone': {
        const sys = this.player && this.player.sys;
        if (sys && !this.player.dead) sys.hp = Math.min(sys.maxHp, sys.hp + sys.maxHp * 0.25);
        if (this.stats) this.stats.zones = e.count;
        H.warn('mission', `ZONA ASSEGURADA · ${e.name} · ${e.count}/${e.of} · INTEGRIDADE +25%`, 'ok', 3.2); if (A) A.ui('confirm');
        break;
      }
      case 'ambushStart': H.warn('ambush', 'EMBOSCADA NA PASSARELA · DRONES SUBINDO DO VÃO', '', 3.4); if (A) A.ui('critical'); this.cam.addTrauma(0.25 * this.settings.shake); break;
      case 'ambushStep': if (A) A.ui('click'); break;
      case 'ambushDone': {
        const sys = this.player && this.player.sys;
        if (sys && !this.player.dead) sys.hp = Math.min(sys.maxHp, sys.hp + sys.maxHp * 0.15);
        if (this.stats) this.stats.ambush = true;
        H.warn('ambush', 'EMBOSCADA REPELIDA · INTEGRIDADE +15%', 'ok', 3); if (A) A.ui('confirm');
        break;
      }
      case 'rockfallStart': H.warn('rockfall', 'DESLIZAMENTO NA ROTA INFERIOR · DESÇA RÁPIDO', '', 3.4); if (A) { A.ui('critical'); A.impact(e.pos, 'stone', 2.2); } this.cam.addTrauma(0.35 * this.settings.shake); break;
      case 'rockSpawn': V.dust(e.from, 'stone', 6, 1.2, 0.4); break;
      case 'rockImpact': {
        V.dust(e.pos, 'stone', 26, 1.5, 1.3); V.ring(e.pos.clone().setY(e.pos.y + 0.1), 0xcdbb9c, 0.4, 3.4, 0.5);
        if (A) A.impact(e.pos, 'stone', 1.8);
        this.cam.addTrauma(Math.max(0, 0.45 * (1 - e.dist / 20)) * this.settings.shake);
        break;
      }
      case 'rockfallDone': {
        const sys = this.player && this.player.sys;
        if (this.stats) this.stats.rockfall = e.hits;
        if (e.hits === 0) {
          if (sys && !this.player.dead) sys.hp = Math.min(sys.maxHp, sys.hp + sys.maxHp * 0.15);
          H.warn('rockfall', 'DESLIZAMENTO SUPERADO SEM DANO · INTEGRIDADE +15%', 'ok', 3.2);
        } else H.warn('rockfall', `DESLIZAMENTO SUPERADO · ${e.hits} IMPACTO${e.hits > 1 ? 'S' : ''}`, 'ok', 3);
        if (A) A.ui('confirm');
        break;
      }
      case 'overloadStart': H.warn('overload', 'SOBRECARGA NA REDE · PISO ELETRIFICADO · DESLIGUE O DISJUNTOR', '', 3.6); if (A) { A.ui('critical'); A.zap(e.pos, 1.2); } break;
      case 'overloadPulse': if (A) A.zap(e.pos, 0.6); break;
      case 'overloadArc': V.sparksAt(e.pos, _v[0].set(0, 1, 0), 10, 0x8fe0ff, 6); if (Math.random() < 0.35) V.light(e.pos, 0x70d0ff, 8, 0.08, 6); if (A && Math.random() < 0.4) A.zap(e.pos, 0.35); break;
      case 'shockHit': {
        const sys = this.player && this.player.sys; if (sys) sys.addHeat(2.5, 'corpo');
        V.sparksAt(e.pos.clone().setY(e.pos.y + 1), _v[0].set(0, 1, 0), 14, 0xb0ecff, 7); if (A) A.zap(e.pos, 0.8);
        H.warn('shock', 'CHOQUE · SAIA DA PLACA OU PULE', '', 1.2);
        break;
      }
      case 'overloadDone': {
        const sys = this.player && this.player.sys;
        if (sys && !this.player.dead) { sys.hp = Math.min(sys.maxHp, sys.hp + sys.maxHp * 0.1); sys.energy = sys.maxEnergy; }
        if (this.stats) this.stats.overload = e.shocks;
        H.warn('overload', 'DISJUNTOR DESLIGADO · SOBRECARGA CONTIDA · INTEGRIDADE +10% · ENERGIA CHEIA', 'ok', 3.4); if (A) { A.ui('confirm'); A.hydraulic(e.pos, 0.8); }
        break;
      }
      case 'overloadEnd': H.warn('overload', 'REDE ISOLADA · SOBRECARGA ABANDONADA', 'info', 2); break;
      case 'rockfallEnd': H.warn('rockfall', 'DESLIZAMENTO CESSOU', 'info', 2); break;
      case 'sectorDone': {
        const pr = this.save.progress; pr.sectorClears = (pr.sectorClears || 0) + 1; this._persist();
        H.warn('sector', 'SETOR DO TITÃ ASSEGURADO · O TITÃ INVOKAR AGUARDA NA ARENA', 'ok', 5); if (A) A.ui('confirm');
        break;
      }
      default: break;
    }
  }
  _arenaEvent(e) { if (e.type === 'dronePanel') { this.setTrainingDrones(!this.settings.trainingDrones); if (this.audio) this.audio.click(e.pos, 1900, 0.35); return; } if (!this.audio) return; if (e.type === 'elevator') { this.audio.hydraulic(e.pos, 1.4); this.audio.click(e.pos, 1500, 0.4); } else this.audio.hydraulic(e.pos, 0.9); }
  _breakEvent(b) { if (!this.vfx) return; this.vfx.dust(b.pos, b.matName, 22, 0.8, 0.8); this.audio.impact(b.pos, b.matName, 1.4); }
}

const game = new Game();
game.boot().catch((err) => {
  console.error(err);
  const L = document.getElementById('loading');
  if (L) { L.querySelector('.ld-txt').textContent = 'Falha ao iniciar: ' + (err && err.message ? err.message : err); L.querySelector('.ld-txt').style.color = '#ff6050'; }
  window.__bootError = String(err && err.stack || err);
});
void CORES;
