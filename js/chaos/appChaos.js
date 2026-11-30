// OVERDRIVE — Rally Chaos: integração com o app (menu → partida → resultados). Instala métodos na classe App
// sem tocar no fluxo dos outros modos: a pista atual fica escondida durante a partida e volta ao sair.
import * as THREE from 'three';
import { Arena } from './arena.js';
import { ArenaView } from './arenaRender.js';
import { ChaosSession, CHAOS_MODES } from './session.js';
import { ChaosVisuals } from './visuals.js';
import { ChaosUI } from './ui.js';
import { ChaosMusic } from './music.js';
import { ChaosHostNet, ChaosGuestNet } from './net.js';
import { CAR_BY_ID } from '../data/cars.js';
import { measureCached } from '../game/measure.js';
import { addXP } from '../game/save.js';
import { toast } from '../ui/ui.js';

const CLASS_REWARD = { D: 1, C: 1.25, B: 1.6, A: 2.2, S: 3, 'S+': 3.8, X: 4.5 };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export function installChaos(App) {
  const P = App.prototype;

  P.chaosSetup = function () { (this.chaosUI ||= new ChaosUI(this)).renderSetup(); };

  P.startChaos = async function (o) {
    if (this.starting) return; this.starting = true;
    try {
      this.unlockAudio();
      this.chaosUI ||= new ChaosUI(this);
      if (this.session) this.disposeSession();
      const L = $id('scr-loading'); $id('load-step').textContent = 'Gerando o Território do Caos…'; $id('load-bar').style.width = '40%'; L.classList.add('active');
      await nextFrame(); await nextFrame();
      this.chaosArena ||= new Arena();
      const car = CAR_BY_ID[o.car] || CAR_BY_ID[this.save.selected], cfg = this.save.owned[car.id];
      // cenário: esconde a pista, guarda luz/neblina e monta a arena (dia, poeira)
      const sc = this.raceScene;
      this.chaosPrev = { fog: [sc.fog.color.getHex(), sc.fog.density], hemi: [this.hemi.color.getHex(), this.hemi.groundColor.getHex(), this.hemi.intensity], sun: [this.moon.color.getHex(), this.moon.intensity], sunDir: this.sunDir?.clone(), far: this.camera.far, exposure: this.renderer.toneMappingExposure };
      if (this.world) this.world.visible = false;
      sc.fog.color.set('#d9c6a3'); sc.fog.density = this.settings.lite ? 0.0022 : 0.0012;
      this.hemi.color.set('#cfe0ff'); this.hemi.groundColor.set('#6a5338'); this.hemi.intensity = 1.1;
      this.moon.color.set('#fff1d6'); this.moon.intensity = 2.6; this.sunDir = new THREE.Vector3(-0.45, 0.8, -0.35).normalize();
      this.camera.far = this.settings.lite ? 1300 : 3200; this.camera.updateProjectionMatrix();
      this.chaosView = new ArenaView(this.chaosArena, sc, { lite: this.settings.lite });
      this.chaosVis = new ChaosVisuals(sc, { lite: this.settings.lite, reduceFlash: !!this.settings.reduceMotion });
      // reseta suprimentos
      for (const s of this.chaosArena.supplies) s.t = 0;
      const N = o.net || null; // online: { role: 'host'|'guest', session: NetSession, me, humans | roster, name }
      this.session = new ChaosSession({
        scene: sc, arena: this.chaosArena, settings: this.settings, playerCar: car, playerCfg: N?.role === 'guest' ? (N.roster.find((r) => r.pid === N.me)?.cfg || cfg) : cfg, mode: o.mode, duration: o.mode === 'free' ? 0 : o.duration,
        count: this.settings.lite ? Math.min(o.count, 8) : o.count, difficulty: o.difficulty, loadout: o.loadout, events: o.events, seed: (Date.now() & 0xffff) + 1,
        netRole: N?.role || null, humans: N?.humans, roster: N?.roster, me: N?.me, myName: N?.name,
      });
      if (N?.role === 'host') {
        new ChaosHostNet(this.session, N.session);
        const { net: _n, ...opts } = o; void _n;
        N.session.send({ t: 'cstart', roster: this.session.rosterList(), opts: { mode: opts.mode, duration: opts.duration, count: opts.count, difficulty: opts.difficulty, events: opts.events, music: true } });
      } else if (N?.role === 'guest') new ChaosGuestNet(this.session, N.session);
      this.chaosOpts = o; this.raceOpts = { mode: 'chaos', car, cfg, returnTo: 'menu', chaos: true };
      // pré-carrega os setores ao redor do jogador antes de mostrar
      const pv = this.session.player.v;
      for (let i = 0; i < 30; i++) this.chaosView.update(pv.pos.x, pv.pos.z, 0, 0, 0);
      $id('load-bar').style.width = '100%'; await nextFrame(); L.classList.remove('active');
      const pm = this.session.player.model;
      pm.root.add(this.headlight); pm.root.add(this.headlight.target); this.headlight.visible = false;
      this.renderer.toneMappingExposure = 1.05;
      this.fx.clear(); this.chase.inited = false;
      this.post.setScene(sc, this.camera);
      this.hud.show(true); document.body.classList.add('chaos');
      this.chaosUI ||= new ChaosUI(this); this.chaosUI.show(true);
      this.audio.startCar(car, pv.rt, {});
      // música rock dinâmica (substitui o rádio durante a partida; o rádio volta ao sair)
      this.chaosMusic?.dispose(); this.chaosMusic = null;
      if (o.music !== false && this.audio.ready) { this.chaosRadio = { synth: !!this.audio.musicOn, track: !!(this.audio.track && !this.audio.track.paused) }; this.audio.stopMusic(); this.audio.pausePlaylist(); this.chaosMusic = new ChaosMusic(this.audio); this.chaosMusic.start(); }
      const touch = this.settings.touchMode === 'off' ? false : (this.settings.touchMode && this.settings.touchMode !== 'auto') || matchMedia('(pointer: coarse)').matches;
      $id('touch').classList.toggle('hidden', !touch);
      document.body.classList.toggle('touch-ui', !!touch);
      this.ensureChaosTouch(touch);
      { const db = document.querySelector('#touch [data-act="drive"]'); if (db) { db.hidden = !pv.pul && !pv.cel; db.textContent = pv.pul ? 'BURST' : '4×4'; } }
      document.body.classList.add('in-race');
      document.querySelectorAll('.screen.active').forEach((e) => e.classList.remove('active'));
      this.stack = []; this.screen = 'race'; this.paused = false; this.chaosOverT = null;
      this.chaosUI.banner(`${CHAOS_MODES[o.mode].name.toUpperCase()} · ${this.session.cars.length} VEÍCULOS`, '', 3);
    } catch (e) { console.error(e); toast('Falha ao iniciar o Rally Chaos: ' + e.message, 'err', 5000); $id('scr-loading').classList.remove('active'); }
    this.starting = false;
  };

  // botões de toque do modo (FOGO, SEC, ALVO) acima dos pedais; só existem durante o Rally Chaos
  P.ensureChaosTouch = function (on) {
    let g = document.getElementById('t-chaos');
    if (!g) {
      g = document.createElement('div'); g.id = 't-chaos'; g.className = 'tgroup chaos';
      g.innerHTML = '<button class="tbtn fire" data-act="fire">FOGO</button><button class="tbtn small" data-act="fire2">SEC</button><button class="tbtn small" data-act="target">ALVO</button>';
      document.getElementById('touch').appendChild(g); this.input.bindTouch(g);
    }
    g.hidden = !on;
  };

  P.chaosFrame = function (dt) {
    const S = this.session, inp = this.input;
    this.showroom.active = false; this.post.setMenu(false);
    if (this.screen === 'race' && !this.paused) {
      if (inp.pressed('pause')) this.setPaused(true);
      if (inp.pressed('camera')) this.cycleCamera();
      if (inp.pressed('reload')) inp.state.reloadPress = true;
      if (inp.pressed('target')) inp.state.targetPress = true;
      if (inp.pressed('respawn')) S.manualRespawn();
    } else if (this.paused && inp.pressed('pause') && this.screen === 'race') this.setPaused(false);
    // online: a partida não para na pausa (os outros continuam jogando)
    const running = (!this.paused || !!S.netRole) && this.screen !== 'results';
    if (running && inp.pressed('nitro')) inp.state.nitroPress = true;
    if (running && inp.pressed('mode')) inp.state.modePress = true;
    if (running && inp.pressed('drive')) inp.state.drivePress = true; // PULSAR: Burst
    const alpha = running ? S.update(dt, inp.state) : S.acc / S.dt;
    if (running) { S.netHost?.frame(dt); S.netGuest?.frame(dt); }
    if (running) this.handleChaosEvents(S);
    if (!this.session) return;
    S.render(alpha, running ? dt : 0, this.camera.position);
    const pv = S.player.v;
    if (running) {
      for (const c of S.cars) if (c.alive && (c.isPlayer || c.model.root.position.distanceToSquared(this.camera.position) < 140 * 140)) this.fx.emitFor(c.idx, c.v, dt, false);
      this.fx.update(dt);
    }
    this.chase.update(dt, S.player.model, pv, S.arena, inp.held('lookBack'));
    this.speedLines.update(dt, this.camera, pv.speed, pv.nitroActive, this.settings.reduceMotion);
    this.chaosView.update(pv.pos.x, pv.pos.z, pv.vel.x, pv.vel.z, S.time);
    this.chaosVis.update(S, dt, this.camera);
    // tempestade de areia: neblina mais densa (visibilidade da IA também cai)
    const fogT = (this.settings.lite ? 0.0022 : 0.0012) * (S.storm ? 4.5 : 1);
    this.raceScene.fog.density += (fogT - this.raceScene.fog.density) * Math.min(1, dt * 1.5);
    const p = S.player.model.root.position, sd = this.sunDir;
    this.moon.position.set(p.x + sd.x * 160, p.y + sd.y * 160, p.z + sd.z * 160); this.moon.target.position.copy(p);
    if (running) this.audio.updateCar(pv, null, { view: this.chase.mode === 4 ? 'interior' : 'exterior', tunnel: false, wet: false });
    this.hud.drawGauge(pv); this.hud.updateMode?.(pv);
    // contagem/"VAI!" e alertas do HUD comum somem com o tempo (o update completo do HUD de corrida não roda aqui)
    const hc = this.hud; hc.countT -= dt; if (hc.countT < 0) { const e = document.getElementById('h-count'); if (e) e.style.opacity = 0; }
    this.chaosUI.update(dt, S, this.camera);
    if (this.chaosMusic) {
      // intensidade: combo, inimigos por perto, vida baixa, chefe e evento
      const P = S.player; let near = 0; for (const c of S.cars) if (c !== P && c.alive && !S.allies(c, P) && Math.hypot(c.v.pos.x - pv.pos.x, c.v.pos.z - pv.pos.z) < 120) near++;
      const boss = S.cars.some((c) => c.boss && c.alive && Math.hypot(c.v.pos.x - pv.pos.x, c.v.pos.z - pv.pos.z) < 200);
      const x = 0.12 + Math.min(0.35, (P.sc.mult - 1) / 6 * 0.35) + Math.min(0.3, near * 0.1) + (P.hp / P.maxHp < 0.35 ? 0.2 : 0) + (boss ? 0.25 : 0) + (S.event && S.event.warn <= 0 ? 0.08 : 0);
      this.chaosMusic.setIntensity(running && S.state === 'running' ? Math.min(1, x) : 0.1);
      this.chaosMusic.pause(this.paused);
    }
    this.post.draw(Math.abs(pv.speedFwd) * 3.6, pv.nitroActive);
    if (S.state === 'over' && this.chaosOverT === null) this.chaosOverT = 2.5;
    if (this.chaosOverT !== null && running) { this.chaosOverT -= dt; if (this.chaosOverT <= 0) { this.chaosOverT = Infinity; this.showChaosResults(); } }
  };

  P.handleChaosEvents = function (S) {
    const A = this.audio, U = this.chaosUI, V = this.chaosVis, hud = this.hud, pv = S.player.v;
    const vol = (d) => Math.max(0, 1 - (d || 0) / 260);
    for (const e of S.frameEvents) {
      switch (e.t) {
        case 'count': hud.count(e.n); A.ui('count'); break;
        case 'go': hud.count('VAI!'); A.ui('go'); break;
        case 'shot': {
          const g = (e.player ? 1 : 0.6) * vol(e.d); if (g < 0.03 || !A.ready) break;
          if (e.w === 'mg' || e.w === 'turret') A.burst(e.w === 'mg' ? 2600 : 3200, 0.07 * g, 0.035, 'highpass');
          else if (e.w === 'shotgun') { A.burst(900, 0.2 * g, 0.12, 'lowpass'); A.crack(0.08 * g); }
          else if (e.w === 'cannon') { A.thump(0.35 * g); A.burst(700, 0.15 * g, 0.12, 'bandpass'); }
          else if (e.w === 'rockets') A.flameJet?.('fast', 0.5 * g);
          else if (e.w === 'plasma') A.burst(3600, 0.12 * g, 0.2, 'bandpass');
          if (e.d < 120) V.flash(e.x, e.y, e.z, e.w === 'cannon' || e.w === 'shotgun' ? 1.2 : 0.7, 0.06);
          break;
        }
        case 'impact': { this.fx.sparksAt(e.x, e.y, e.z, 0, 0, e.big ? 22 : 8); V.flash(e.x, e.y + 0.3, e.z, e.big ? 4 : 1.6, e.big ? 0.35 : 0.15); const d = Math.hypot(e.x - pv.pos.x, e.z - pv.pos.z); if (A.ready && d < 200) { if (e.big) A.thump(0.4 * vol(d)); else A.crack(0.05 * vol(d)); } break; }
        case 'empPulse': V.flash(e.x, e.y + 1, e.z, 9, 0.4); if (A.ready && e.player) A.burst(400, 0.2, 0.4, 'lowpass'); break;
        case 'emp': if (e.victim) { U.banner('EMP: −20 % de potência', 'bad', 1.6); if (A.ready) A.burst(1800, 0.12, 0.3, 'bandpass'); } break;
        case 'destroyed': {
          this.fx.sparksAt(e.x, e.y, e.z, 0, 0, 40); V.flash(e.x, e.y + 1, e.z, 9, 0.6); V.flash(e.x + 1, e.y + 2, e.z, 6, 0.9);
          const d = Math.hypot(e.x - pv.pos.x, e.z - pv.pos.z); if (A.ready) { A.burst(260, 0.7 * vol(d), 1.0, 'lowpass'); A.thump(0.8 * vol(d)); }
          if (e.player) { U.banner('DESTRUÍDO', 'bad', 2.5); if (this.settings.vibration && navigator.vibrate) navigator.vibrate([60, 40, 90]); }
          else if (e.killerPlayer) U.banner(`${e.name} DESTRUÍDO`, 'good', 1.8);
          break;
        }
        case 'hurt': U.hurtFx(e.dirx, e.dirz, pv); this.chase.addShake(Math.min(0.5, e.dmg / 120)); if (A.ready) A.crack(0.1); if (this.settings.vibration && navigator.vibrate && e.dmg > 30) navigator.vibrate(25); break;
        case 'hitConfirm': U.hitmark(); break;
        case 'part': if (e.victim) U.banner(`COMPONENTE PERDIDO: ${partName(e.zone)}`, 'bad', 1.8); else if (e.attacker) U.banner(`COMPONENTE DESTRUÍDO: ${partName(e.zone)}`, 'good', 1.4); break;
        case 'reload': if (A.ready) A.burst(1400, 0.08, 0.15, 'bandpass'); break;
        case 'supply': U.banner(e.type === 'repair' ? 'REPARANDO: +25 % em 4 s' : 'MUNIÇÃO REABASTECIDA', 'good', 1.8); A.ui?.('ok'); break;
        case 'respawned': U.banner('DE VOLTA · proteção 3 s (atacar cancela)', '', 2); break;
        case 'unstuck': U.banner('REPOSICIONADO', 'warn', 1.2); break;
        case 'jump': break;
        case 'edge': if (!this._edgeT || S.time - this._edgeT > 2) { this._edgeT = S.time; U.banner('LIMITE DO TERRITÓRIO · VOLTE', 'warn', 1.8); } break;
        case 'eventWarn': U.banner(e.text, 'warn', 4); A.ui?.('count'); break;
        case 'eventStart': U.banner(e.text + (S.event?.kind === 'leader' ? ` · ALVO: ${S.event.leader?.name}` : S.event?.kind === 'race' ? ' · CHEGUE AO PONTO AZUL EM 60 s' : S.event?.kind === 'zone' ? ' · FIQUE NO CÍRCULO' : S.event?.kind === 'convoy' ? ' · DESTRUA OS 3 VEÍCULOS (AMARELO NO MAPA)' : ''), 'good', 4); break;
        case 'eventEnd': U.banner(e.text + ' ENCERRADO', '', 2); break;
        case 'eventDone': U.banner(e.text, 'good', 3); break;
        case 'bossPhase': U.banner(`CHEFE · FASE ${e.phase}`, 'bad', 2.5); break;
        case 'bossWarn': U.banner('CHEFE PREPARA BARRAGEM · SAIA DA MIRA', 'bad', 2); if (A.ready) A.burst(900, 0.15, 0.5, 'bandpass'); break;
        case 'wall': case 'carhit': this.fx.sparksAt(e.x, e.y, e.z, 0, 0, Math.min(30, (e.impulse / 500) | 0)); this.chase.addShake(Math.min(0.8, e.impulse / 15000)); if (e.t === 'carhit') A.impact?.(e.impulse); break;
        case 'matchOver': U.banner('FIM DE PARTIDA', 'good', 3); break;
      }
    }
  };

  P.showChaosResults = function () {
    const S = this.session, res = S.results(), s = this.save, sand = this.settings.sandbox;
    let cls = 'D'; try { cls = measureCached(this.raceOpts.car, this.raceOpts.cfg).r.cls; } catch { /* */ }
    const win = res.teamWon ?? res.position === 1;
    let credits = Math.round((res.score * 0.9 + (win ? 6000 : res.position <= 3 ? 3000 : 0) + res.kills * 400) * (CLASS_REWARD[cls] ?? 1) / 1.6);
    let xp = Math.round(300 + res.score * 0.05 + res.kills * 40);
    if (sand) { credits = 0; xp = 0; }
    if (!sand) { s.profile.credits += credits; addXP(s, xp); s.stats.races++; if (win) s.stats.wins++; s.chaosBest = Math.max(s.chaosBest || 0, res.score); this.persist(); }
    $id('results-body').innerHTML = this.chaosUI.results(res, { credits, xp });
    $id('scr-results').classList.add('active'); this.screen = 'results';
    const N = this.chaosOpts?.net;
    if (N?.role === 'guest') { $id('r-again').disabled = true; $id('r-again').textContent = 'Aguardando o anfitrião…'; }
    // online: o anfitrião começa outra partida na mesma sala (convidados entram sozinhos)
    $id('r-again').onclick = () => { $id('scr-results').classList.remove('active'); if (N?.role === 'host') this.chaosUI.hostStart(); else this.startChaos(this.chaosOpts); };
    $id('r-menu').onclick = () => { $id('scr-results').classList.remove('active'); this.endRace('menu'); };
    $id('r-chaos').onclick = () => { $id('scr-results').classList.remove('active'); this.endRace('chaos'); };
  };

  // desfaz o cenário do Rally Chaos (chamado ao descartar a sessão)
  P.cleanupChaos = function () {
    this.chaosView?.dispose(); this.chaosView = null; this.chaosVis?.dispose(); this.chaosVis = null;
    if (this.chaosMusic) { this.chaosMusic.dispose(); this.chaosMusic = null; const r = this.chaosRadio; if (r?.track) this.audio.track.play().catch(() => {}); else if (r?.synth) this.audio.startMusic(); this.chaosRadio = null; }
    this.chaosUI?.show(false); document.body.classList.remove('chaos');
    const g = document.getElementById('t-chaos'); if (g) g.hidden = true;
    const p = this.chaosPrev; if (!p) return;
    if (this.world) this.world.visible = true;
    const sc = this.raceScene; sc.fog.color.setHex(p.fog[0]); sc.fog.density = p.fog[1];
    this.hemi.color.setHex(p.hemi[0]); this.hemi.groundColor.setHex(p.hemi[1]); this.hemi.intensity = p.hemi[2];
    this.moon.color.setHex(p.sun[0]); this.moon.intensity = p.sun[1]; if (p.sunDir) this.sunDir = p.sunDir;
    this.camera.far = p.far; this.camera.updateProjectionMatrix(); this.renderer.toneMappingExposure = p.exposure;
    this.headlight.visible = true; this.chaosPrev = null;
  };
}
const $id = (id) => document.getElementById(id);
const partName = (z) => ({ front: 'FRENTE', rear: 'TRASEIRA', left: 'LATERAL ESQ.', right: 'LATERAL DIR.', wheels: 'RODAS', engine: 'MOTOR' }[z] || z);
