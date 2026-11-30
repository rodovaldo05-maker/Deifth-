// OVERDRIVE — aplicação: carregamento real por etapas, roteamento de telas, laço de jogo, corrida e menus.
import * as THREE from 'three';
import { CARS, CAR_BY_ID } from './data/cars.js';
import { buildRuntime, newBuildConfig } from './data/parts.js';
import { Track } from './world/track.js';
import { TRACKS, TRACK_BY_ID } from './world/trackDefs.js';
import { buildWorld } from './render/world.js';
import { THEMES } from './render/nature.js';
import { BRAND_BY_ID, symbolSvg } from './data/brands.js';
import { buildEnvMap } from './render/env.js';
import { preloadImages } from './render/textures.js';
import { Showroom, disposeTree } from './render/showroom.js';
import { CarFX, SpeedLines, Rain } from './render/effects.js';
import { Post } from './render/post.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyLabel } from './game/input.js';
import { ChaseCamera, CAM_MODES } from './game/camera.js';
import { NetSession } from './net/p2p.js';
import { AudioEngine, PLAYLIST } from './game/audio.js';
import { RaceSession, MODES } from './game/race.js';
import { installChaos } from './chaos/appChaos.js';
import { measureCached } from './game/measure.js';
import { loadSave, writeSave, exportSave, importSave, defaultSave, defaultSettings, addXP, xpForLevel } from './game/save.js';
import { HUD, fmtTime } from './ui/hud.js';
import { Garage, Dealer } from './ui/garage.js';
import { $, $$, esc, money, toast, confirmModal, FocusNav } from './ui/ui.js';

const VERSION = '0.21.0';
const TIPS = [
  'Freio de mão inicia a rotação; mantenha o ângulo com acelerador e contraesterço.',
  'Transições entre drifts aumentam o multiplicador. Colisões zeram a cadeia.',
  'Mola traseira mais rígida que a dianteira solta a traseira.',
  'Asas geram carga e arrasto: mais aderência em curva, menos velocidade final.',
  'Clutch kick (C): pise na embreagem, acelere e solte para dar um tranco nas rodas.',
  'Pressão traseira alta reduz a aderência traseira — útil para drift, ruim para corrida.',
  'O nitro recarrega com drift, saltos e velocidade alta sustentada.',
  'V troca a câmera, B olha para trás, R reposiciona o carro.',
];
const QUALITY = {
  // celular muito fraco: resolução baixa, sem pós-processamento/sombra/antisserrilhado, 30 qps, cenário enxuto, carros simplificados
  'mínimo': { resScale: 0.45, shadows: false, bloom: false, motionBlur: false, speedLines: false, physicsHz: 60, lite: true },
  'muito baixo': { resScale: 0.6, shadows: false, bloom: false, motionBlur: false, physicsHz: 60, lite: false },
  baixo: { resScale: 0.75, shadows: false, bloom: false, motionBlur: true, physicsHz: 60, lite: false, speedLines: true },
  'médio': { resScale: 0.9, shadows: true, bloom: true, motionBlur: true, physicsHz: 120, lite: false, speedLines: true },
  alto: { resScale: 1, shadows: true, bloom: true, motionBlur: true, physicsHz: 120, lite: false, speedLines: true },
  ultra: { resScale: 1.25, shadows: true, bloom: true, motionBlur: true, physicsHz: 120, lite: false, speedLines: true },
};
const DIFFS = ['Fácil', 'Normal', 'Difícil', 'Lenda'];
const CLASS_REWARD = { D: 1, C: 1.25, B: 1.6, A: 2.2, S: 3, 'S+': 3.8, X: 4.5 };
const artUrl = (name) => `url("${new URL('assets/art/' + name + '.webp', location.href).href}")`;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

class App {
  constructor() {
    this.stack = []; this.screen = 'loading'; this.paused = false; this.session = null;
    this.frameTimes = []; this.last = performance.now();
  }

  // ================= carregamento real por etapas =================
  async boot() {
    $('#ver').textContent = VERSION;
    $('#load-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    const steps = [
      ['Carregando dados salvos', () => this.initSave()],
      ['Verificando WebGL2', () => this.initRenderer()],
      ['Carregando artes das fabricantes', () => preloadImages({ kirin: 'assets/brands/tempest/kirin_decal.webp', ...Object.fromEntries([...new Set(CARS.map((c) => c.brand))].map((b) => ['sym_' + b, `assets/brands/${b}/symbol.webp`])), ...Object.fromEntries([...new Set(CARS.map((c) => c.brand))].filter((b) => b !== 'tempest' && BRAND_BY_ID[b]?.decal).map((b) => ['decal_' + b, BRAND_BY_ID[b].decal])), flames_desordem: 'assets/brands/desordem/flames_purple.webp', ...Object.fromEntries(Object.entries(BRAND_BY_ID.minogon?.decals || {}).map(([k, v]) => ['decal_minogon_' + k, v])) })],
      ['Gerando reflexos do ambiente', () => { this.envNight = buildEnvMap(this.renderer, 'night'); this.envStudio = buildEnvMap(this.renderer, 'showroom'); }],
      ['Construindo pistas (spline, linha ideal)', () => { this.tracks = Object.fromEntries(TRACKS.map((d) => [d.id, new Track(d)])); this.track = this.tracks[this.save.last.track] || this.tracks[TRACKS[0].id]; this.save.last.track = this.track.def.id; }],
      ['Construindo o cenário', () => { this.initRaceScene(); this.loadWorld(this.track.def.id); }],
      ['Montando a garagem', () => this.initShowroom()],
      ['Preparando interface e áudio', () => this.initUI()],
    ];
    try {
      for (let i = 0; i < steps.length; i++) {
        $('#load-step').textContent = `${steps[i][0]} (${i + 1}/${steps.length})`;
        await nextFrame();
        await steps[i][1]();
        $('#load-bar').style.width = ((i + 1) / steps.length * 100).toFixed(0) + '%';
      }
    } catch (e) {
      console.error(e);
      $('#load-error').classList.remove('hidden');
      $('#load-error-msg').textContent = 'Falha ao iniciar: ' + e.message;
      return;
    }
    requestAnimationFrame((t) => this.frame(t));
    this.go('title', false);
    if (this.recovered) toast('Save principal corrompido: recuperado do backup.', 'warn', 5000);
    if (this.autoLite) toast('Aparelho mais simples detectado: gráficos no modo MÍNIMO (mude em Configurações › Gráficos).', 'ok', 6000);
    window.__overdrive = this;
  }

  initRenderer() {
    const canvas = $('#gl');
    const aa = !this.settings?.lite; // antisserrilhado custa caro em GPU fraca (só muda ao reabrir o jogo)
    const gl = canvas.getContext('webgl2', { antialias: aa, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 indisponível neste dispositivo/navegador.');
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: aa });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 6000);
    window.addEventListener('resize', () => this.resize());
  }

  initSave() {
    const { save, recovered } = loadSave();
    this.save = save; this.recovered = recovered;
    this.settings = save.settings;
    // primeira vez num aparelho fraco: já começa no modo mínimo
    const fresh = !save.stats?.races && !save.settings.qualityChosen;
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    if (fresh && mobile && (mem <= 3 || cores <= 4)) { Object.assign(this.settings, QUALITY['mínimo'], { quality: 'mínimo' }); this.autoLite = true; }
  }

  initRaceScene() {
    const s = this.raceScene = new THREE.Scene();
    s.environment = this.envNight;
    this.envCache = { night: this.envNight };
    s.fog = new THREE.FogExp2(0x0d0b1c, 0.0016);
    this.hemi = new THREE.HemisphereLight(0x7a86c8, 0x1a1422, 0.75); s.add(this.hemi);
    const moon = this.moon = new THREE.DirectionalLight(0xa9bcff, 0.9);
    moon.position.set(-60, 120, -90); moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 400;
    moon.shadow.bias = -0.0004;
    s.add(moon, moon.target);
    this.fx = new CarFX(s, 2);
    this.speedLines = new SpeedLines(s);
    this.rain = new Rain(s);
    this.headlight = new THREE.SpotLight(0xeaf2ff, 60, 90, 0.42, 0.55, 1.6);
    this.headlight.target = new THREE.Object3D();
  }

  // monta (ou troca) o cenário 3D da pista; libera o anterior
  loadWorld(id) {
    const tr = this.tracks[id];
    if (this.world && this.worldId === id) { this.track = tr; return; }
    if (this.world) { this.raceScene.remove(this.world); disposeTree(this.world); this.world.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    const q = this.settings.lite ? 0 : ({ 'muito baixo': 1, baixo: 1, 'médio': 2, alto: 2, ultra: 2 }[this.settings.quality] ?? 2);
    this.world = buildWorld(tr, this.raceScene, { quality: q });
    this.worldId = id; this.track = tr;
    const T = THEMES[tr.def.theme] || THEMES.city, sc = this.raceScene;
    sc.fog.color.set(T.fog[0]); sc.fog.density = T.fog[1] * (this.settings.lite ? 1.8 : 1);
    this.camera.far = this.settings.lite ? 1100 : 6000; this.camera.updateProjectionMatrix();
    this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.hemi[2];
    this.moon.color.set(T.sun[0]); this.moon.intensity = T.sun[1];
    this.sunDir = new THREE.Vector3(...T.sunDir).normalize();
    if (!this.envCache[T.env]) this.envCache[T.env] = buildEnvMap(this.renderer, T.env);
    sc.environment = this.envCache[T.env];
    this.theme = T;
  }

  initShowroom() {
    this.showroom = new Showroom(this.renderer, this.envStudio, this.settings);
    this.showCar(this.save.selected);
  }

  initUI() {
    this.input = new Input(this.settings);
    this.input.bindTouch($('#touch'));
    this.input.bindWheel($('#t-wheel'));
    this.audio = new AudioEngine(this.settings);
    this.audio.onTrack = (t) => { if (this.settings.musicOn !== false) toast('♪ ' + t.title, '', 2400); };
    this.chase = new ChaseCamera(this.camera, this.settings);
    this.hud = new HUD();
    this.post = new Post(this.renderer, this.showroom.scene, this.showroom.camera, this.settings);
    this.garage = new Garage(this);
    this.dealer = new Dealer(this);
    this.nav = new FocusNav(this);
    this.applySettings();
    this.resize();
    // navegação por data-go / data-back
    document.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { this.unlockAudio(); this.audio.ui('ok'); this.go(go.dataset.go); }
      if (e.target.closest('[data-back]')) { this.audio.ui('back'); this.back(); }
    });
    $('#btn-continue').addEventListener('click', () => { this.unlockAudio(); this.quickRace(); });
    $('#btn-quick').addEventListener('click', () => this.quickRace());
    $('#btn-start').addEventListener('click', () => this.startFromSetup());
    // Amistoso: botão do online P2P ao lado de LARGAR
    $('#online-host').addEventListener('click', () => this.openOnline('host'));
    $('#online-join').addEventListener('click', () => this.openOnline('join'));
    { const b = document.createElement('button'); b.className = 'btn xl'; b.id = 'btn-online'; b.textContent = 'ONLINE'; b.hidden = true; $('#btn-start').insertAdjacentElement('beforebegin', b); b.addEventListener('click', () => this.openOnline()); }
    $('#p-resume').addEventListener('click', () => this.setPaused(false));
    $('#p-restart').addEventListener('click', () => { this.setPaused(false); this.restartRace(); });
    $('#p-settings').addEventListener('click', () => this.go('settings'));
    $('#p-photo').addEventListener('click', () => this.setPhoto(true));
    $('#ph-exit').addEventListener('click', () => this.setPhoto(false));
    $('#ph-shot').addEventListener('click', () => this.savePhoto());
    $('#ph-fov').addEventListener('click', () => { if (!this.photo) return; const L = [24, 32, 40, 55, 70]; this.photo.fov = L[(L.indexOf(this.photo.fov) + 1) % L.length]; $('#ph-fov').textContent = `Lente: ${this.photo.fov}°`; });
    $('#ph-low').addEventListener('click', () => { if (!this.photo) return; this.photo.pitch = this.photo.pitch > 0.1 ? 0.03 : 0.25; });
    this.bindPhotoControls();
    $('#p-quit').addEventListener('click', async () => { if (await confirmModal('Abandonar prova', 'O progresso desta prova será perdido.', 'Abandonar', true)) this.endRace(); });
    $('#t-cam').addEventListener('click', () => this.cycleCamera());
    $('#t-pause').addEventListener('click', () => this.setPaused(true));
    $$('#settings-tabs .tab').forEach((t) => t.addEventListener('click', () => { $$('#settings-tabs .tab').forEach((x) => x.classList.toggle('on', x === t)); this.renderSettings(t.dataset.tab); }));
    $$('#mode-filters .chip').forEach((c) => c.addEventListener('click', () => { $$('#mode-filters .chip').forEach((x) => x.classList.toggle('on', x === c)); this.modeFilter = c.dataset.f; this.renderModes(); }));
    window.addEventListener('keydown', (e) => {
      if (this.screen === 'title' && e.key === 'Enter') { this.unlockAudio(); this.go('menu'); }
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.session && !this.paused) this.setPaused(true); });
  }

  unlockAudio() {
    this.audio.init();
    if (this.settings.musicOn !== false) this.audio.startPlaylist();
  }

  persist() { this.save.settings = this.settings; return writeSave(this.save); }

  // ================= configurações =================
  applySettings() {
    const s = this.settings;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(Math.max(0.5, dpr * (s.resScale || 1)));
    this.renderer.shadowMap.enabled = s.shadows !== false;
    if (this.moon) this.moon.castShadow = s.shadows !== false;
    this.showroom?.setQuality(s.quality);
    this.post?.apply();
    this.audio?.applyVolumes();
    const b = document.body.classList;
    b.toggle('reduce-motion', !!s.reduceMotion); b.toggle('left-handed', !!s.leftHanded); b.toggle('hud-min', !!s.hudMinimal); b.toggle('tilt', s.touchMode === 'tilt'); b.toggle('wheel', s.touchMode !== 'tilt' && (s.touchSteer || 'wheel') === 'wheel');
    const r = document.documentElement.style;
    r.setProperty('--hud-scale', s.hudScale || 1); r.setProperty('--touch-scale', s.touchScale || 1); r.setProperty('--touch-opacity', s.touchOpacity ?? 0.6);
    this.input?.enableTilt(s.touchMode === 'tilt');
    if (this.audio?.ready) { if (s.musicOn === false) this.audio.pausePlaylist(); else this.audio.startPlaylist(); }
    this.resize();
  }

  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.post?.setSize(w, h);
    if (this.showroom) this.layoutShowroom();
  }

  // ================= roteamento =================
  go(name, push = true) {
    if (name === this.screen) return;
    const overlay = this.session && ['settings'].includes(name);
    if (push && this.screen && this.screen !== 'loading') this.stack.push(this.screen);
    $$('.screen.active').forEach((el) => { if (!(overlay && el.id === 'scr-pause')) el.classList.remove('active'); });
    if (overlay) $('#scr-pause').classList.remove('active');
    this.screen = name;
    const el = $('#scr-' + name);
    if (el) el.classList.add('active');
    const r = { menu: () => this.renderMenu(), modes: () => this.renderModes(), setup: () => this.renderSetup(), garage: () => this.garage.open(), dealer: () => this.dealer.open(), records: () => this.renderRecords(), chaos: () => this.chaosSetup(), settings: () => this.renderSettings($('#settings-tabs .tab.on').dataset.tab) }[name];
    if (r) r();
    if (['menu', 'modes', 'setup', 'title'].includes(name)) { this.showCar(this.save.selected); this.showroom.focus('wide'); }
    this.layoutShowroom(name);
    setTimeout(() => { const f = el && el.querySelector('.btn.primary, .nav-item, button'); if (f && !this.session) f.focus({ preventScroll: true }); }, 60);
  }

  back() {
    if (!$('#modal').classList.contains('hidden')) return;
    if (this.session && !this.paused && this.screen === 'race') { this.setPaused(true); return; }
    if (this.session && this.paused && this.screen === 'settings') { $('#scr-settings').classList.remove('active'); this.screen = 'race'; $('#scr-pause').classList.add('active'); return; }
    if (this.session && this.paused) { this.setPaused(false); return; }
    if (this.screen === 'results') return;
    const prev = this.stack.pop();
    if (prev) this.go(prev, false);
  }

  // enquadramento do carro no espaço livre entre os painéis de cada tela
  layoutShowroom(name = this.screen) {
    const mob = innerWidth < 900 || innerHeight < 500;
    const L = {
      menu: mob ? [0.44, 0.2, 0.14] : [0.5, 0.14, 0],
      garage: mob ? [0.37, -0.25, 0.02] : [0.4, -0.035, 0],
      dealer: mob ? [0.37, -0.25, 0.02] : [0.4, -0.035, 0],
    }[name] || [0.55, 0, 0];
    this.showroom.layout(L[0], L[1], L[2]);
  }

  showCar(id) {
    const car = CAR_BY_ID[id], cfg = this.save.owned[id];
    if (!car || !cfg) return;
    if (this._shownKey === id + JSON.stringify(cfg.paint) + (cfg.upgrades.aero | 0)) return;
    this._shownKey = id + JSON.stringify(cfg.paint) + (cfg.upgrades.aero | 0);
    this.showroom.setCar(car, buildRuntime(car, JSON.parse(JSON.stringify(cfg))), cfg.paint, cfg.upgrades.aero | 0, cfg.upgrades);
  }

  updateWallet() {
    const p = this.save.profile;
    $('#p-credits').textContent = Math.round(p.credits).toLocaleString('pt-BR');
    $$('[data-bind="credits"]').forEach((e) => (e.textContent = Math.round(p.credits).toLocaleString('pt-BR')));
    $('#p-level').textContent = p.level; $('#p-name').textContent = p.name; $('#p-rep').textContent = p.rep;
    $('#p-xp').style.width = (p.xp / xpForLevel(p.level) * 100).toFixed(0) + '%';
  }

  // ================= menu principal =================
  renderMenu() {
    this._shownKey = null;
    this.updateWallet();
    const car = CAR_BY_ID[this.save.selected], cfg = this.save.owned[car.id];
    const { m, r } = measureCached(car, cfg);
    $('#menu-car-card').innerHTML = `<div class="sub">CARRO ATIVO</div><h2>${BRAND_BY_ID[car.brand] ? symbolSvg(car.brand, 22, BRAND_BY_ID[car.brand].colors.primary, false) + ' ' : ''}${esc(car.maker)} ${esc(car.name)}</h2>
      <div class="row"><span class="badge cls cls-${r.cls.replace('+', 'p')}">${r.cls}</span><b>PI ${r.PI}</b><span class="spec-pill"><span class="p">${esc(r.primary)}</span><span>${esc(r.secondary)}</span></span></div>
      <div class="kv"><span>Potência</span><b>${Math.round(m.stats.peakPower / 735.5)} cv</b><span>0–100</span><b>${m.t0_100?.toFixed(2)} s</b><span>Final</span><b>${Math.round(m.top)} km/h</b></div>
      ${this.audio.currentTrack ? `<div class="sub" style="margin-top:8px">♪ ${esc(this.audio.currentTrack.title)}</div>` : ''}`;
    const l = this.save.last;
    $('#quick-label').textContent = `${MODES[l.mode].name} · ${TRACK_BY_ID[l.track].name}`;
  }

  // ================= modos / configuração =================
  renderModes() {
    const f = this.modeFilter || 'all';
    const art = { friendly: ['mode_race', '#FFC64A'], race: ['mode_race', '#00D9FF'], drift: ['mode_drift', '#A878FF'], timeattack: ['mode_timeattack', '#FF6533'], free: ['mode_free', '#48E39B'] };
    const cards = Object.values(MODES).filter((m) => f === 'all' || m.tag === f).map((m) => `
      <button class="mode-card" data-mode="${m.id}" style='--img:${artUrl(art[m.id][0])};--accent:${art[m.id][1]}'><i class="stripe"></i><h2>${esc(m.name)}</h2><p>${esc(m.desc)}</p>
      <div class="meta"><span class="badge">${m.ai ? 'Rivais IA' : 'Solo'}</span><span class="badge">${m.laps ? 'Voltas' : 'Livre'}</span><span class="badge ok">${m.id === 'friendly' ? 'Online · R$ fixo' : m.id === 'race' ? 'R$ por posição' : m.id === 'drift' ? 'R$ por pontos' : m.id === 'timeattack' ? 'Recorde' : 'Sem recompensa'}</span></div><span class="play">Jogar »</span></button>`).join('');
    $('#mode-cards').innerHTML = cards;
    $$('#mode-cards [data-mode]').forEach((b) => b.addEventListener('click', () => { this.save.last.mode = b.dataset.mode; this.persist(); this.go('setup'); }));
  }

  renderSetup() {
    const l = this.save.last, mode = MODES[l.mode];
    if (!this.tracks[l.track]) l.track = TRACKS[0].id;
    const tr = this.tracks[l.track], d = tr.def;
    $('#setup-mode').textContent = mode.name;
    $$('#scr-setup .setup-banner').forEach((e) => e.remove());
    // lista de pistas
    $('#track-list').innerHTML = TRACKS.map((t) => `<button class="track-card ${t.id === l.track ? 'on' : ''}" data-track="${t.id}" role="option" aria-selected="${t.id === l.track}">
      <span class="tc-img" style='background-image:${artUrl('track_' + t.id)}'></span>
      <span class="tc-txt"><b>${esc(t.name)}</b><small>${esc(t.subtitle || t.region)}</small></span>${this.trackSvg(this.tracks[t.id], 54, 38, false)}</button>`).join('');
    $$('#track-list [data-track]').forEach((b) => b.addEventListener('click', () => { l.track = b.dataset.track; this.persist(); this.audio.ui('focus'); this.renderSetup(); }));
    // panorama
    const driftRules = l.mode === 'drift' ? '<p class="hero-rules">Pontuação: ângulo × velocidade, multiplicador sobe com tempo de drift e transições, ×1,5 perto do muro. Batidas zeram a cadeia; drift em círculo sem avançar na pista não pontua.</p>' : '';
    const hero = $('#track-hero');
    hero.style.backgroundImage = `linear-gradient(90deg, rgba(9,12,18,.85) 0%, rgba(9,12,18,.35) 55%, rgba(9,12,18,0) 100%), ${artUrl('track_' + d.id)}`;
    hero.innerHTML = `<div class="hero-txt"><h2>${esc(d.name)} <i class="slash"></i></h2><div class="hero-sub">${esc(d.region)} · ${esc(d.time || '')}</div><p>${esc(d.desc)}</p>${driftRules}</div>`;
    // dados reais da pista
    let curves = 0; for (let i = 0; i < tr.N; i++) { const a = Math.abs(tr.curv[i]) > 1 / 80, b = Math.abs(tr.curv[(i + 1) % tr.N]) > 1 / 80; if (a && !b) curves++; }
    let ymin = Infinity, ymax = -Infinity; for (let i = 0; i < tr.N; i++) { ymin = Math.min(ymin, tr.py[i]); ymax = Math.max(ymax, tr.py[i]); }
    const rec = this.save.records[this.recKey(d.id, l.mode)];
    const surf = { 2: 'Grama', 3: 'Cascalho', 4: 'Concreto', 5: 'Areia' }[d.surfaceRunoff] || 'Concreto';
    $('#track-info').innerHTML = `${this.trackSvg(tr, 260, 150, true)}
      <div class="kv"><span>Tipo</span><b>Circuito fechado</b><span>Extensão</span><b class="num">${(tr.length / 1000).toFixed(2)} km</b><span>Curvas</span><b class="num">${curves}</b><span>Desnível</span><b class="num">${Math.round(ymax - ymin)} m</b><span>Horário</span><b>${esc(d.time || '')}</b><span>Fora da pista</span><b>${surf}</b><span>Recorde</span><b class="num">${rec ? (l.mode === 'drift' ? (rec.drift || 0).toLocaleString('pt-BR') + ' pts' : fmtTime(rec.lap)) : '—'}</b></div>`;
    { const ob = $('#btn-online'); if (ob) ob.hidden = l.mode !== 'friendly'; }
    // configuração (steppers ‹ ›)
    const steppers = [];
    if (mode.laps) steppers.push(['laps', 'Nº de voltas', [1, 2, 3, 5, 8], (v) => String(v)]);
    if (l.mode === 'friendly') steppers.push(['variant', 'Variante', ['liberado', 'garagem'], (v) => (v === 'garagem' ? 'Meus carros' : 'Todos liberados')]);
    if (mode.ai) { steppers.push(['opponents', l.mode === 'friendly' ? 'Vagas com IA' : 'Oponentes IA', [1, 3, 5, 7], (v) => String(v)]); steppers.push(['difficulty', 'Dificuldade', [0, 1, 2, 3], (v) => DIFFS[v]]); }
    if (l.mode !== 'free') steppers.push(['players', 'Jogadores', [1, 2], (v) => (v === 2 ? '2 · tela dividida' : '1')]);
    steppers.push(['wet', 'Clima', [false, true], (v) => (v ? 'Chuva' : 'Seco')]);
    $('#race-config').innerHTML = `<div class="cfg-title">Configuração da corrida</div><div class="steppers">${steppers.map(([k, label, vals, fmt]) => {
      const i = Math.max(0, vals.findIndex((v) => String(v) === String(l[k])));
      return `<div class="stepper" data-key="${k}"><label>${label}</label><div class="st-row"><button data-d="-1" aria-label="Diminuir ${label}" ${i === 0 ? 'disabled' : ''}>‹</button><output class="num">${fmt(vals[i])}</output><button data-d="1" aria-label="Aumentar ${label}" ${i === vals.length - 1 ? 'disabled' : ''}>›</button></div></div>`;
    }).join('')}</div><p class="cfg-note">Chuva reduz a aderência (×0,82). Horário é definido pela pista.${l.players === 2 ? ` 2 jogadores: o jogador 2 usa o último controle conectado (${navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected).length : 0} conectado(s)); o carro dele é escolhido abaixo.` : ''}</p>`;
    $$('#race-config .stepper').forEach((st) => {
      const [k, , vals] = steppers.find((x) => x[0] === st.dataset.key);
      $$('button', st).forEach((b) => b.addEventListener('click', () => {
        const i = Math.max(0, vals.findIndex((v) => String(v) === String(l[k])));
        const ni = Math.max(0, Math.min(vals.length - 1, i + +b.dataset.d));
        l[k] = vals[ni]; this.persist(); this.audio.ui('focus'); this.renderSetup();
        setTimeout(() => $(`#race-config .stepper[data-key="${k}"] button[data-d="${b.dataset.d}"]`)?.focus(), 0);
      }));
    });
    // carro ativo
    // Amistoso "todos liberados": qualquer carro do jogo (configuração de fábrica); demais: só os carros da garagem
    const freeAll = l.mode === 'friendly' && (l.variant || 'liberado') === 'liberado';
    const owned = freeAll ? CARS.map((c) => c.id) : Object.keys(this.save.owned);
    const curId = freeAll ? (CAR_BY_ID[l.freeCar] ? l.freeCar : this.save.selected) : this.save.selected;
    const car = CAR_BY_ID[curId], { r } = measureCached(car, freeAll ? newBuildConfig(car) : this.save.owned[car.id]);
    $('#race-car').innerHTML = `<button class="rc-arrow" data-c="-1" aria-label="Carro anterior" ${owned.length < 2 ? 'disabled' : ''}>‹</button>
      <div class="rc-mid"><small>Carro</small><b>${BRAND_BY_ID[car.brand] ? symbolSvg(car.brand, 14, BRAND_BY_ID[car.brand].colors.primary, false) + ' ' : ''}${esc(car.maker)} ${esc(car.name)}</b><span><span class="badge cls cls-${r.cls.replace('+', 'p')}">${r.cls}</span> PI ${r.PI}</span></div>
      <button class="rc-arrow" data-c="1" aria-label="Próximo carro" ${owned.length < 2 ? 'disabled' : ''}>›</button>`;
    if (l.players === 2) {
      const id2 = CAR_BY_ID[l.p2Car] && owned.includes(l.p2Car) ? l.p2Car : curId, car2 = CAR_BY_ID[id2];
      $('#race-car').insertAdjacentHTML('beforeend', `<div class="rc-p2"><button class="rc-arrow" data-c2="-1" aria-label="Carro anterior do jogador 2">‹</button><div class="rc-mid"><small>Jogador 2</small><b>${esc(car2.maker)} ${esc(car2.name)}</b></div><button class="rc-arrow" data-c2="1" aria-label="Próximo carro do jogador 2">›</button></div>`);
      $$('#race-car [data-c2]').forEach((b) => b.addEventListener('click', () => { const i = owned.indexOf(id2); l.p2Car = owned[(i + +b.dataset.c2 + owned.length) % owned.length]; this.persist(); this.audio.ui('focus'); this.renderSetup(); }));
    }
    $$('#race-car [data-c]').forEach((b) => b.addEventListener('click', () => {
      const i = owned.indexOf(curId), nid = owned[(i + +b.dataset.c + owned.length) % owned.length];
      if (freeAll) l.freeCar = nid; else this.save.selected = nid;
      this.persist(); this.audio.ui('focus'); this.renderSetup();
    }));
  }

  // traçado real da pista em SVG (vista de cima, norte = +z para cima)
  trackSvg(tr, W, H, big) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < tr.N; i++) { a = Math.min(a, tr.px[i]); b = Math.max(b, tr.px[i]); c = Math.min(c, tr.pz[i]); d = Math.max(d, tr.pz[i]); }
    const pad = big ? 12 : 4, s = Math.min((W - 2 * pad) / (b - a), (H - 2 * pad) / (d - c));
    const X = (x) => (W / 2 - (x - (a + b) / 2) * s).toFixed(1), Y = (z) => (H / 2 - (z - (c + d) / 2) * s).toFixed(1);
    let path = '';
    for (let i = 0; i <= tr.N; i += 3) { const k = i % tr.N; path += (i ? 'L' : 'M') + X(tr.px[k]) + ' ' + Y(tr.pz[k]); }
    path += 'Z';
    let zones = '';
    if (big) for (const z of tr.zones) {
      let zp = '', i = z.i0, guard = 0;
      while (i !== z.i1 && guard++ < tr.N) { zp += (zp ? 'L' : 'M') + X(tr.px[i]) + ' ' + Y(tr.pz[i]); i = (i + 2) % tr.N; }
      const col = { tunnel: '#FFB547', viaduct: '#FF6533', drift: '#A878FF', canyon: '#FF6533', desert: '#E0A060', ice: '#BFE6FF', forest: '#48C060', radar: '#FF3D3D' }[z.type] || '#fff';
      zones += `<path d="${zp}" stroke="${col}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    }
    const sx = X(tr.px[0]), sy = Y(tr.pz[0]);
    const legend = big && tr.zones.length ? `<g font-size="9" fill="#A9B7C8">${tr.zones.map((z, k) => `<text x="6" y="${H - 6 - k * 11}"><tspan fill="${{ tunnel: '#FFB547', viaduct: '#FF6533', drift: '#A878FF', canyon: '#FF6533', desert: '#E0A060', ice: '#BFE6FF', forest: '#48C060', radar: '#FF3D3D' }[z.type]}">■</tspan> ${{ tunnel: 'túnel', viaduct: 'viaduto', drift: 'área de drift', canyon: 'cânion', desert: 'deserto (maior salto)', ice: 'gelo (drift)', forest: 'floresta', radar: 'radar' }[z.type] || z.type}</text>`).join('')}</g>` : '';
    return `<svg class="${big ? 'track-svg' : 'track-mini'}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${path}" stroke="${big ? '#1e2a38' : 'rgba(243,246,250,.25)'}" stroke-width="${big ? 8 : 4}" fill="none" stroke-linejoin="round"/><path d="${path}" stroke="#00D9FF" stroke-width="${big ? 2.6 : 1.6}" fill="none" stroke-linejoin="round"/>${zones}<circle cx="${sx}" cy="${sy}" r="${big ? 4.5 : 2.5}" fill="#FF303F" stroke="#fff" stroke-width="1.2"/>${legend}</svg>`;
  }

  recKey(track, mode) { return (this.settings.sandbox ? 'sandbox:' : '') + `${track}:${mode}`; }

  quickRace() {
    if (this.save.settings && !this.audio.ready) this.unlockAudio();
    this.startFromSetup();
  }

  startFromSetup() {
    const l = this.save.last;
    const freeAll = l.mode === 'friendly' && (l.variant || 'liberado') === 'liberado';
    const car = CAR_BY_ID[freeAll && CAR_BY_ID[l.freeCar] ? l.freeCar : this.save.selected];
    const cfg = freeAll ? newBuildConfig(car) : this.save.owned[car.id];
    let player2 = null;
    if (l.players === 2 && l.mode !== 'free') {
      const c2 = CAR_BY_ID[l.p2Car] || car;
      player2 = { car: c2, cfg: freeAll || !this.save.owned[c2.id] ? newBuildConfig(c2) : JSON.parse(JSON.stringify(this.save.owned[c2.id])) };
      player2.cfg.paint.color = '#ffc64a';
    }
    this.startRace({ mode: l.mode, track: l.track, laps: l.laps, opponents: l.opponents, difficulty: l.difficulty, wet: l.wet, car, cfg, returnTo: 'menu', variant: l.mode === 'friendly' ? (l.variant || 'liberado') : undefined, player2 });
  }

  testDrive(car, cfg, returnTo) {
    this.unlockAudio();
    this.startRace({ mode: 'free', track: this.save.last.track, laps: 99, opponents: 0, difficulty: 1, wet: false, car, cfg: JSON.parse(JSON.stringify(cfg)), returnTo, testDrive: true });
  }

  // ================= corrida =================
  async startRace(o) {
    if (this.starting) return;
    this.starting = true;
    $('#btn-start')?.classList.add('loading');
    try { await this.startRaceInner(o); } catch (e) { console.error(e); toast('Falha ao iniciar a prova: ' + e.message, 'err', 5000); }
    this.starting = false;
    $('#btn-start')?.classList.remove('loading');
  }

  async startRaceInner(o) {
    this.unlockAudio();
    if (this.session) this.disposeSession();
    const tid = o.track || this.save.last.track;
    if (this.worldId !== tid) {
      const L = $('#scr-loading');
      $('#load-step').textContent = `Construindo ${this.tracks[tid].def.name}…`;
      $('#load-bar').style.width = '35%';
      $('#load-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
      L.classList.add('active');
      await nextFrame(); await nextFrame();
      this.loadWorld(tid);
      $('#load-bar').style.width = '100%';
      await nextFrame();
      L.classList.remove('active');
    } else this.track = this.tracks[tid];
    this.raceOpts = o;
    const settings = this.settings;
    this.session = new RaceSession({ scene: this.raceScene, track: this.track, mode: o.mode, laps: o.laps, opponents: this.settings.lite ? Math.min(3, o.opponents) : o.opponents, difficulty: o.difficulty, wet: o.wet, playerCar: o.car, playerCfg: o.cfg, settings, variant: o.variant, net: o.net || null, player2: o.player2 || null });
    const rec = this.save.records[this.recKey(this.track.def.id, o.mode)];
    this.session.recordLap = rec?.lap;
    const pm = this.session.player.model;
    pm.root.add(this.headlight); pm.root.add(this.headlight.target);
    this.headlight.position.set(0, 0.2, this.session.player.v.rt.bodyFrontZ - 0.2);
    this.headlight.target.position.set(0, -1.2, 30);
    const lightsOn = this.theme?.headlights !== false;
    for (const c of this.session.cars) c.model.setLights(lightsOn);
    this.headlight.visible = lightsOn;
    this.renderer.toneMappingExposure = this.theme?.exposure ?? 1;
    this.fx.clear();
    this.chase.inited = false;
    this.post.setScene(this.raceScene, this.camera);
    this.hud.setTrack(this.track); this.hud.show(true);
    this.audio.startCar(o.car, this.session.player.v.rt, { engineOff: !this.session.player.v.engineOn }); // perfil sonoro segue o runtime; no grid o motor começa desligado
    { const db = document.querySelector('#touch [data-act="drive"]'); if (db) { const pv0 = this.session.player.v; db.hidden = !pv0.cel && !pv0.pul; db.textContent = pv0.pul ? 'BURST' : '4×4'; } } // TRAÇÃO (CELESTE) / BURST (PULSAR)
    const split = !!this.session.player2;
    this.input.split = split; document.body.classList.toggle('split', split);
    if (split) { if (!this.camera2) { this.camera2 = new THREE.PerspectiveCamera(65, 1, 0.1, 6000); this.chase2 = new ChaseCamera(this.camera2, this.settings); } this.chase2.inited = false; }
    const touch = !split && (settings.touchMode === 'off' ? false : (settings.touchMode && settings.touchMode !== 'auto') || window.matchMedia('(pointer: coarse)').matches);
    $('#touch').classList.toggle('hidden', !touch);
    document.body.classList.toggle('touch-ui', !!touch); // layout compacto de HUD sempre que há controles na tela
    document.body.classList.add('in-race');
    $$('.screen.active').forEach((e) => e.classList.remove('active'));
    this.stack = [];
    this.screen = 'race'; this.paused = false;
    this.finishTimer = null; this.wrongT = 0;
    if (o.testDrive) this.hud.alert('TEST DRIVE · Esc para voltar', 'warn', 3);
  }

  restartRace() { if (this.raceOpts?.chaos) this.startChaos(this.chaosOpts); else if (this.raceOpts) this.startRace(this.raceOpts); }

  disposeSession() {
    const pm = this.session.player.model;
    pm.root.remove(this.headlight); pm.root.remove(this.headlight.target);
    const wasChaos = !!this.session.chaos;
    this.session.dispose();
    this.session = null;
    if (wasChaos) this.cleanupChaos();
    this.audio.stopCar();
    this.fx.clear();
  }

  // ================= online amistoso (P2P) =================
  // carro conforme a variante: liberado = qualquer carro de fábrica; garagem = carro da garagem com as peças
  setupCarChoice(variant) {
    const l = this.save.last, freeAll = (variant || l.variant || 'liberado') === 'liberado';
    const car = CAR_BY_ID[freeAll && CAR_BY_ID[l.freeCar] ? l.freeCar : this.save.selected];
    return { car, cfg: freeAll ? newBuildConfig(car) : JSON.parse(JSON.stringify(this.save.owned[car.id])) };
  }
  // intent: 'host' (criar sala já), 'join' (entrar), ou nada (escolher / reabrir a sala em andamento)
  openOnline(intent) {
    let m = $('#net-modal');
    if (!m) { m = document.createElement('div'); m.id = 'net-modal'; m.className = 'net-modal'; document.body.appendChild(m); }
    const l = this.save.last, name = (this.save.profile.name || 'PILOTO').toUpperCase();
    l.mode = 'friendly'; if (!l.variant) l.variant = 'liberado';
    m.classList.remove('hidden');
    m.innerHTML = `<div class="net-box">
      <div class="row"><h2>Amistoso online</h2><span class="spacer"></span><button class="btn" id="net-close">Fechar</button></div>
      <div class="row"><label>Seu nome <input id="net-name" maxlength="14" value="${esc(name)}"></label></div>
      <div class="net-tabs"><button class="btn" id="net-host-q">Criar sala</button><button class="btn" id="net-join-q">Entrar com código</button></div>
      <div id="net-body"></div><div id="net-lobby" class="net-lobby"></div>
      <details class="net-manual"><summary>Não conecta? Usar código longo (sem servidor de salas)</summary>
        <div class="net-tabs"><button class="btn" id="net-host">Criar convite longo</button><button class="btn" id="net-join">Colar convite longo</button></div></details></div>`;
    const close = () => { m.classList.add('hidden'); };
    $('#net-close').onclick = () => { close(); if (this.net && !this.session && !this.net.room) { this.net.close(); this.net = null; } };
    const body = $('#net-body'), lobby = $('#net-lobby');
    const variantTxt = (v) => v === 'garagem' ? 'Meus carros (R$ 10k/8k/5k/2k)' : 'Todos liberados (R$ 5k/4k/2,5k/1k)';
    const showLobby = (players, info) => {
      lobby.innerHTML = `<div class="group-title">Sala${info ? ` · ${esc(info.trackName || info.track)} · ${info.laps} voltas · ${variantTxt(info.variant)}` : ''}</div>
        <ul>${(players || []).map((p) => `<li><b>${esc(p.name)}</b> · ${esc(CAR_BY_ID[p.car] ? CAR_BY_ID[p.car].maker + ' ' + CAR_BY_ID[p.car].name : p.car)}</li>`).join('')}</ul>`;
    };
    const copyBtn = (id) => `<button class="btn" data-copy="${id}">Copiar</button>`;
    const wireCopy = () => $$('#net-body [data-copy]').forEach((b) => (b.onclick = () => { const t = $('#' + b.dataset.copy); t.select(); navigator.clipboard?.writeText(t.value).catch(() => {}); try { document.execCommand('copy'); } catch { /* */ } toast('Código copiado', 'ok'); }));
    const startFrom = (msg) => {
      close(); this.net.closeBroker?.();
      const me = this.net.pid, mine = msg.players.find((p) => p.pid === me);
      const car = CAR_BY_ID[mine?.car] || this.setupCarChoice(msg.variant).car;
      const cfg = mine?.cfg || newBuildConfig(car);
      this.startRace({ mode: 'friendly', track: msg.track, laps: msg.laps, opponents: 0, difficulty: 1, wet: false, car, cfg, returnTo: 'menu', variant: msg.variant, net: { session: this.net, me, players: msg.players } });
    };
    const hostInfo = () => ({ track: l.track, trackName: this.tracks[l.track]?.def.name, laps: l.laps, variant: l.variant || 'liberado' });
    const share = async (code) => {
      const txt = `Bora correr no OVERDRIVE! Abra o jogo › Online › Entrar com código e digite: ${code}`;
      try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      navigator.clipboard?.writeText(txt).catch(() => {});
      window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_system');
    };
    // ---------- criar sala com código curto ----------
    const renderHostRoom = (net) => {
      const code = net.room;
      body.innerHTML = `<div class="net-code-box"><small>CÓDIGO DA SALA</small><b class="net-code">${code}</b>
          <div class="row"><button class="btn primary" id="net-share">Enviar convite</button><button class="btn" id="net-copy">Copiar código</button></div>
          <p class="muted">Seus amigos abrem <b>Online › Entrar com código</b> e digitam <b>${code}</b>. Eles entram sozinhos, sem você precisar fazer nada.</p></div>
        <div id="net-lobby-slot"></div>
        <div class="row"><button class="btn" id="net-change">Mudar pista / carro</button><span class="spacer"></span><button class="btn action" id="net-start" disabled>Iniciar corrida »</button></div>`;
      $('#net-lobby-slot').replaceWith(lobby); m.querySelector('.net-box').classList.add('in-room');
      $('#net-share').onclick = () => share(code);
      $('#net-copy').onclick = () => { navigator.clipboard?.writeText(code).catch(() => {}); toast('Código copiado: ' + code, 'ok'); };
      $('#net-change').onclick = () => { close(); this.go('setup'); toast('Ajuste e toque em ONLINE para voltar à sala', 'ok'); };
      $('#net-start').disabled = net.connected() < 1;
      $('#net-start').onclick = () => { net.setLobby(hostInfo()); net.start({ trackName: this.tracks[l.track]?.def.name }); };
      showLobby(net.players, net.lobbyInfo);
    };
    const quickHost = async () => {
      // reabre a sala que já existe (ex.: voltou da tela de pista/carro)
      if (this.net && this.net.role === 'host' && this.net.room && this.net.pj && !this.net.pj.destroyed) {
        const { car, cfg } = this.setupCarChoice(l.variant); this.net.setHostPlayer(car.id, cfg); this.net.setLobby(hostInfo());
        renderHostRoom(this.net); return;
      }
      if (this.net) this.net.close();
      const net = this.net = new NetSession('host', ($('#net-name').value || name).toUpperCase());
      const { car, cfg } = this.setupCarChoice(l.variant);
      net.setHostPlayer(car.id, cfg);
      net.setLobby(hostInfo());
      net.on((msg) => {
        if (msg.t === 'lobby') showLobby(msg.players, msg);
        if (msg.t === '_open') { toast('Amigo conectado!', 'ok'); this.audio?.ui?.('ok'); }
        if (msg.t === '_close') toast('Um amigo saiu', 'warn');
        const sb = $('#net-start'); if (sb) sb.disabled = net.connected() < 1;
        if (msg.t === 'start') startFrom(msg);
      });
      body.innerHTML = '<p>Criando sala…</p>';
      try { await net.hostRoom(); renderHostRoom(net); }
      catch (e) { body.innerHTML = `<p class="err">${esc(e.message)}</p><p class="muted">Tente de novo ou use o código longo abaixo.</p>`; $('.net-manual').open = true; net.close(); this.net = null; }
    };
    // ---------- entrar com código curto ----------
    const quickJoin = () => {
      m.querySelector('.net-box').classList.add('in-room');
      body.innerHTML = `<div class="net-code-box"><small>DIGITE O CÓDIGO DA SALA</small>
        <input id="net-room" class="net-code-in" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="•••••">
        <button class="btn primary" id="net-enter">Entrar</button></div><p class="muted" id="net-jst"></p>`;
      const inp = $('#net-room'); inp.focus();
      inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (inp.value.length === 5) $('#net-enter').click(); };
      $('#net-enter').onclick = async () => {
        if (this.net) this.net.close();
        const net = this.net = new NetSession('guest', ($('#net-name').value || name).toUpperCase());
        const st = $('#net-jst'); st.textContent = 'Procurando a sala…'; $('#net-enter').disabled = true;
        const hello = (variant) => { const { car, cfg } = this.setupCarChoice(variant); net.send({ t: 'hello', name: net.name, car: car.id, cfg }); };
        net.on((msg) => {
          if (msg.t === '_open') { st.textContent = 'Conectado! Aguardando o anfitrião iniciar a corrida…'; toast('Conectado à sala', 'ok'); hello(net.lobbyInfo?.variant); }
          if (msg.t === 'lobby') { showLobby(msg.players, msg); if (net._sentVariant !== msg.variant) { net._sentVariant = msg.variant; hello(msg.variant); } }
          if (msg.t === 'start') startFrom(msg);
          if (msg.t === '_close' && !this.session) { toast('Conexão encerrada', 'warn'); st.textContent = 'Conexão encerrada.'; }
        });
        try {
          st.textContent = 'Procurando a sala ' + inp.value.toUpperCase() + '…';
          await net.joinRoom(inp.value);
        } catch (e) { st.textContent = e.message; $('#net-enter').disabled = false; if (this.net === net) { net.close(); this.net = null; } }
      };
    };
    $('#net-host-q').onclick = quickHost;
    $('#net-join-q').onclick = quickJoin;
    const manualHost = async () => {
      if (this.net) this.net.close();
      const net = this.net = new NetSession('host', ($('#net-name').value || name).toUpperCase());
      const { car, cfg } = this.setupCarChoice(l.variant);
      net.setHostPlayer(car.id, cfg);
      net.setLobby({ track: l.track, trackName: this.tracks[l.track]?.def.name, laps: l.laps, variant: l.variant || 'liberado' });
      net.on((msg) => { if (msg.t === 'lobby') showLobby(msg.players, msg); if (msg.t === '_open') toast('Convidado conectado', 'ok'); if (msg.t === '_close') toast('Um convidado saiu', 'warn'); const sb = $('#net-start'); if (sb) sb.disabled = net.connected() < 1; });
      const invite = async () => {
        body.innerHTML = '<p>Gerando convite…</p>';
        const code = await net.createInvite();
        body.innerHTML = `<div class="opt"><label>1) Envie este convite</label><textarea id="net-inv" readonly rows="3">${code}</textarea>${copyBtn('net-inv')}</div>
          <div class="opt"><label>2) Cole a resposta do convidado</label><textarea id="net-ans" rows="3" placeholder="código de resposta"></textarea><button class="btn primary" id="net-acc">Conectar</button></div>
          <div class="row"><button class="btn" id="net-more" disabled>Convidar outro</button><span class="spacer"></span><button class="btn action" id="net-start" disabled>Iniciar corrida »</button></div>`;
        wireCopy();
        $('#net-acc').onclick = async () => { try { await net.acceptAnswer($('#net-ans').value); toast('Conectando…', 'ok'); $('#net-more').disabled = false; } catch (e) { toast('Resposta inválida: ' + e.message, 'err'); } };
        $('#net-more').onclick = () => invite();
        $('#net-start').disabled = net.connected() < 1;
        $('#net-start').onclick = () => net.start({ trackName: this.tracks[l.track]?.def.name });
      };
      net.on((msg) => { if (msg.t === 'start') startFrom(msg); });
      showLobby(net.players, net.lobbyInfo);
      invite();
    };
    const manualJoin = () => {
      if (this.net) this.net.close();
      const net = this.net = new NetSession('guest', ($('#net-name').value || name).toUpperCase());
      body.innerHTML = `<div class="opt"><label>1) Cole o convite do anfitrião</label><textarea id="net-inv" rows="3" placeholder="código de convite"></textarea><button class="btn primary" id="net-go">Gerar resposta</button></div><div id="net-ans-box"></div>`;
      const hello = (variant) => { const { car, cfg } = this.setupCarChoice(variant); net.send({ t: 'hello', name: net.name, car: car.id, cfg }); };
      net.on((msg) => {
        if (msg.t === '_open') { toast('Conectado ao anfitrião', 'ok'); hello(net.lobbyInfo?.variant); }
        if (msg.t === 'lobby') { showLobby(msg.players, msg); if (!net._sentVariant || net._sentVariant !== msg.variant) { net._sentVariant = msg.variant; hello(msg.variant); } }
        if (msg.t === 'start') startFrom(msg);
        if (msg.t === '_close' && !this.session) toast('Conexão encerrada', 'warn');
      });
      $('#net-go').onclick = async () => {
        try {
          const ans = await net.joinWithInvite($('#net-inv').value);
          $('#net-ans-box').innerHTML = `<div class="opt"><label>2) Envie esta resposta ao anfitrião</label><textarea id="net-ans" readonly rows="3">${ans}</textarea>${copyBtn('net-ans')}</div><p class="muted">Aguardando o anfitrião iniciar a corrida…</p>`;
          wireCopy();
        } catch (e) { toast('Convite inválido: ' + e.message, 'err'); }
      };
    };
    $('#net-host').onclick = manualHost;
    $('#net-join').onclick = manualJoin;
    if (intent === 'join') quickJoin();
    else if (intent === 'host' || (this.net && this.net.role === 'host' && this.net.room)) quickHost();
  }
  // envio do estado e recepção durante a corrida online
  netFrame(S, dt) {
    const N = S.net; if (!N) return;
    if (!N.bound) {
      N.bound = true;
      N.off = N.session.on((msg) => { if (!this.session || this.session !== S) return; if (msg.t === 'st' && msg.pid !== N.me) S.applyRemote(msg); if (msg.t === 'fin' && msg.pid !== N.me) S.remoteFinish(msg); if (msg.t === 'bye') toast('Um jogador saiu', 'warn'); });
    }
    N.acc = (N.acc || 0) + dt;
    if (N.acc >= 1 / 15) { N.acc = 0; N.session.send(S.netState()); }
  }

  // HUD compacto do jogador 2 (metade de baixo)
  updateHud2(S) {
    let el = $('#hud2');
    if (!el) { el = document.createElement('div'); el.id = 'hud2'; el.className = 'hud2'; el.innerHTML = '<div class="h2-tl"><b class="h2-pos"></b><small class="h2-lap"></small></div><div class="h2-br"><b class="h2-spd num"></b><small>KM/H</small><span class="h2-gear"></span><i class="h2-nitro"><u></u></i></div><div class="h2-tag">JOGADOR 2</div>'; document.body.appendChild(el); }
    el.classList.remove('hidden');
    const c = S.player2, v = c.v, order = S.positions(), pos = order.indexOf(c) + 1;
    el.querySelector('.h2-pos').textContent = `${pos}º/${order.length}`;
    el.querySelector('.h2-lap').textContent = `VOLTA ${Math.min(S.laps, c.lap + 1)}/${S.laps}${c.finished ? ' · CHEGOU' : ''}`;
    el.querySelector('.h2-spd').textContent = Math.round(Math.abs(v.speedFwd) * 3.6);
    el.querySelector('.h2-gear').textContent = v.gear < 0 ? 'R' : v.gear === 0 ? 'N' : v.gear;
    el.querySelector('.h2-nitro u').style.transform = `scaleX(${v.nitro.toFixed(2)})`;
  }

  endRace(toScreen) {
    if (this.photo) { this.photo = null; document.body.classList.remove('photo'); $('#photo-ui').classList.add('hidden'); }
    const ret = toScreen || this.raceOpts?.returnTo || 'menu';
    if (this.session) this.disposeSession();
    this.renderer.toneMappingExposure = 1;
    this.hud.show(false);
    $('#touch').classList.add('hidden'); document.body.classList.remove('touch-ui');
    if (this.net) { this.net.close(); this.net = null; }
    document.body.classList.remove('in-race'); document.body.classList.remove('split'); if (this.input) this.input.split = false;
    $('#hud2')?.classList.add('hidden');
    $$('.screen.active').forEach((e) => e.classList.remove('active'));
    this.paused = false;
    this.post.setScene(this.showroom.scene, this.showroom.camera);
    this.screen = null; this._shownKey = null;
    this.stack = ret === 'menu' ? [] : ['menu'];
    this.go(ret, false);
  }

  setPaused(p) {
    if (!this.session) return;
    if (!p && this.photo) this.setPhoto(false);
    this.paused = p;
    $('#scr-pause').classList.toggle('active', p);
    if (p) { this.screen = 'race'; setTimeout(() => $('#p-resume').focus(), 50); }
    if (this.audio.ready) this.audio.bus.engine.gain.value = p ? 0 : (this.settings.volume.engine ?? 0.8);
    if (this.audio.ready) this.audio.bus.fx.gain.value = p ? 0 : (this.settings.volume.fx ?? 0.8);
  }

  // ================= modo foto (prova pausada; câmera orbital livre, sem HUD) =================
  setPhoto(on) {
    if (on && !this.session) return;
    if (on) {
      const pv = this.session.player.v, h = Math.atan2(pv.fwd.x, pv.fwd.z);
      this.photo = { yaw: h + 2.3, pitch: 0.12, dist: 6.5, fov: 40, gy: h + 2.3, gp: 0.12, gd: 6.5 };
      $('#scr-pause').classList.remove('active');
    } else { this.photo = null; if (this.session) $('#scr-pause').classList.add('active'); }
    document.body.classList.toggle('photo', !!on);
    $('#photo-ui').classList.toggle('hidden', !on);
    $('#ph-fov').textContent = 'Lente: 40°';
  }

  bindPhotoControls() {
    const el = this.renderer.domElement, pts = new Map();
    let pinch = 0;
    el.addEventListener('pointerdown', (e) => { if (!this.photo) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!this.photo || !pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) { this.photo.gy -= dx * 0.008; this.photo.gp = THREE.MathUtils.clamp(this.photo.gp + dy * 0.005, 0.01, 1.3); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.photo.gd = THREE.MathUtils.clamp(this.photo.gd * pinch / d, 2.2, 25);
        pinch = d;
      }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { if (this.photo) this.photo.gd = THREE.MathUtils.clamp(this.photo.gd * (1 + e.deltaY * 0.001), 2.2, 25); }, { passive: true });
  }

  updatePhotoCam(dt, model) {
    const P = this.photo, k = 1 - Math.exp(-dt * 8);
    P.yaw += (P.gy - P.yaw) * k; P.pitch += (P.gp - P.pitch) * k; P.dist += (P.gd - P.dist) * k;
    const t = model.root.position, c = this.camera;
    c.position.set(t.x + Math.sin(P.yaw) * Math.cos(P.pitch) * P.dist, t.y + 0.25 + Math.sin(P.pitch) * P.dist, t.z + Math.cos(P.yaw) * Math.cos(P.pitch) * P.dist);
    c.lookAt(t.x, t.y + 0.45, t.z);
    const hf = P.fov; // FOV horizontal da lente -> vertical
    c.fov = 2 * Math.atan(Math.tan(hf * Math.PI / 360) / Math.max(c.aspect, 1)) * 180 / Math.PI; c.updateProjectionMatrix();
  }

  savePhoto() {
    if (!this.photo || !this.session) return;
    this.post.draw(0, false); // desenha e captura no mesmo instante (buffer ainda válido)
    this.renderer.domElement.toBlob(async (b) => {
      if (!b) { toast('Não foi possível salvar a foto', 'bad'); return; }
      const name = `overdrive-${this.session.player.car.id}-${Date.now()}.png`;
      const file = typeof File !== 'undefined' ? new File([b], name, { type: 'image/png' }) : null;
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'OVERDRIVE' }); return; }
      } catch (e) { /* compartilhamento cancelado: cai no download */ }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Foto salva: ' + name);
    }, 'image/png');
  }

  cycleCamera() { const n = this.chase.cycle(); this.hud.alert(n, '', 1.0); }

  handleRaceEvents() {
    const S = this.session, hud = this.hud, A = this.audio;
    for (const e of S.frameEvents) {
      switch (e.t) {
        case 'count': hud.count(e.n); A.ui('count'); break;
        case 'grid': hud.alert(`LARGADA EM ${e.n}`, e.engineOn ? 'good' : 'warn', 1.05); if (!e.engineOn && e.n >= 9) hud.alert('LIGUE O MOTOR · I ou botão MOTOR', 'warn', 2.2); break;
        case 'ignition': if (e.player) { hud.alert('MOTOR LIGANDO… acelere para provocar', 'good', 1.6); if (A.player) A.starter(A.player.P); } else A.rivalStart(e.dist); break;
        case 'lateStart': hud.alert('MOTOR DESLIGADO NA LARGADA!', 'bad', 1.6); break;
        case 'go': hud.count('VAI!'); A.ui('go'); break;
        case 'lap': {
          const rec = S.recordLap;
          if (rec) hud.showDelta(e.time - rec);
          hud.alert(`VOLTA ${e.n} · ${fmtTime(e.time)}`, e.best ? 'good' : '', 2.2);
          if (e.best && (!rec || e.time < rec)) A.ui('record');
          break;
        }
        case 'finish': hud.alert(S.mode === 'race' || S.mode === 'friendly' ? `CHEGADA · ${e.pos}º` : 'FIM', 'good', 3); this.finishTimer = S.net ? 6 : 2.5; if (S.net) S.net.session.send({ t: 'fin', pid: S.net.me, time: S.player.finishTime }); break;
        case 'wall': case 'carhit':
          this.fx.sparksAt(e.x, e.y, e.z, 0, 0, Math.min(40, (e.impulse / 400) | 0));
          if (e.player) { this.chase.addShake(Math.min(1, e.impulse / 15000)); if (e.t === 'carhit') A.impact(e.impulse); if (this.settings.vibration && navigator.vibrate && e.impulse > 5000) navigator.vibrate(30); }
          break;
        case 'drift': {
          const d = e.e;
          if (d.t === 'transition') hud.alert('TRANSIÇÃO!', 'drift', 0.9);
          else if (d.t === 'bank' && d.pts > 200) hud.alert(`+${d.pts.toLocaleString('pt-BR')}`, 'drift', 1.4);
          else if (d.t === 'lost') { hud.alert('COMBO PERDIDO', 'bad', 1.4); A.ui('error'); }
          else if (d.t === 'proximity') hud.alert('PERTO DO MURO ×1.5', 'drift', 1);
          break;
        }
        case 'respawn': hud.alert('REPOSICIONADO', 'warn', 1.2); break;
        case 'mode': hud.modeFlash(e.on); if (e.on) A.ui?.('ok'); break; // aviso fica no painel do modo (embaixo, ao lado do nitro), não na frente do carro
      }
    }
  }

  showResults() {
    const S = this.session, res = S.results(), s = this.save, sand = this.settings.sandbox;
    const diffMul = [0.7, 1, 1.35, 1.7][S.difficulty] ?? 1;
    // bônus de classe (v0.16): carros mais fortes correm em provas que pagam mais (o preço de topo é alcançável)
    let pcls = 'D'; try { pcls = measureCached(this.raceOpts.car, this.raceOpts.cfg).r.cls; } catch { /* */ }
    const classMul = CLASS_REWARD[pcls] ?? 1;
    let credits = 0, xp = 0, rep = 0;
    if (res.mode === 'friendly') {
      // prêmios fixos do Amistoso (sem multiplicador de dificuldade)
      const tbl = S.variant === 'garagem' ? [10000, 8000, 5000, 2000] : [5000, 4000, 2500, 1000];
      credits = tbl[Math.min(res.position, 4) - 1]; xp = 250 + (res.total - res.position) * 80; rep = res.position === 1 ? 25 : 8;
    } else if (res.mode === 'race') { credits = ([12000, 8000, 6000, 4000, 2500, 1500, 1000, 800][res.position - 1] || 500) * diffMul * (S.opponents / 5 + 0.4) * classMul; xp = 350 + (res.total - res.position) * 120; rep = res.position === 1 ? 40 : 10; }
    else if (res.mode === 'drift') { credits = res.drift * 0.4 * classMul; xp = res.drift * 0.04; rep = Math.round(res.drift / 4000); }
    else if (res.mode === 'timeattack') { credits = isFinite(res.bestLap) ? 3000 * classMul : 0; xp = 300; }
    if (sand || this.raceOpts.testDrive) { credits = 0; xp = 0; rep = 0; }
    credits = Math.round(credits); xp = Math.round(xp);
    const key = this.recKey(res.track, res.mode);
    const rec = s.records[key] || {};
    const carName = S.player.car.maker + ' ' + S.player.car.name;
    let newRec = [];
    if (!this.raceOpts.testDrive) {
      if (isFinite(res.bestLap) && (!rec.lap || res.bestLap < rec.lap)) { rec.lap = res.bestLap; rec.lapCar = carName; newRec.push('Melhor volta'); }
      if (res.drift > 0 && (!rec.drift || res.drift > rec.drift)) { rec.drift = res.drift; rec.driftCar = carName; newRec.push('Pontuação de drift'); }
      s.records[key] = rec;
      s.profile.credits += credits; s.profile.rep += rep;
      const lv = addXP(s, xp);
      s.stats.races++; if ((res.mode === 'race' || res.mode === 'friendly') && res.position === 1) s.stats.wins++;
      s.stats.driftBest = Math.max(s.stats.driftBest, res.driftBest || 0);
      this.persist();
      if (lv) toast(`Nível ${s.profile.level}!`, 'ok', 3000);
    }
    if (newRec.length) this.audio.ui('record');
    $('#results-body').style.setProperty('--img', artUrl('mode_' + res.mode));
    $('#results-body').innerHTML = `<div class="stagger">
      <div class="row"><div class="big">${res.mode === 'race' || res.mode === 'friendly' ? res.position + 'º' : res.mode === 'drift' ? res.drift.toLocaleString('pt-BR') : fmtTime(res.bestLap)}</div>
        <div><h2>${esc(MODES[res.mode].name)}</h2><div class="muted">${esc(res.trackName)} · ${esc(carName)}</div></div></div>
      ${newRec.length ? `<div class="badge ok" style="margin:8px 0">NOVO RECORDE: ${newRec.join(' · ')}${sand ? ' (sandbox)' : ''}</div>` : ''}
      <table class="tbl"><tr><th>#</th><th>Piloto</th><th>Carro</th><th class="r">Tempo</th><th class="r">Melhor volta</th></tr>
      ${res.order.map((r, i) => `<tr style="${r.player ? 'color:var(--cyan)' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.car)}</td><td class="r">${r.time ? fmtTime(r.time) : 'em pista'}</td><td class="r">${isFinite(r.best) ? fmtTime(r.best) : '—'}</td></tr>`).join('')}</table>
      <div class="kv" style="margin:10px 0"><span>Voltas</span><b class="num">${res.lapTimes.map(fmtTime).join(' · ') || '—'}</b><span>Pontos de drift</span><b class="num">${res.drift.toLocaleString('pt-BR')}</b><span>Danos</span><b>${Math.round(res.damage * 100)}%</b></div>
      ${res.challenges ? `<div class="group-title" style="margin-top:8px">Desafios dos biomas</div><table class="tbl">${res.challenges.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.win ? `${esc(c.win.name)} · <b>${Math.round(c.win.value).toLocaleString('pt-BR')} ${c.unit}</b>${c.win.player ? ' 🏆' : ''}` : '—'}</td><td class="r">Você: ${Math.round(c.mine).toLocaleString('pt-BR')} ${c.unit}</td></tr>`).join('')}</table>` : ''}
      <div class="reward">Recompensa: <b>${money(credits)}</b>${res.mode !== 'friendly' && classMul > 1 && credits ? ` <small class="muted">(bônus de classe ${pcls} ×${String(classMul).replace('.', ',')})</small>` : ''} · ${xp} XP · +${rep} REP${sand ? ' <span class="badge warn">SANDBOX</span>' : ''}</div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" id="r-garage">Garagem</button><button class="btn" id="r-menu">Menu</button><button class="btn primary" id="r-again">Repetir</button></div></div>`;
    $('#scr-results').classList.add('active');
    this.screen = 'results';
    if (S.net) $('#r-again').hidden = true; // online: nova corrida pela sala
    $('#r-again').addEventListener('click', () => { $('#scr-results').classList.remove('active'); this.restartRace(); });
    $('#r-menu').addEventListener('click', () => { $('#scr-results').classList.remove('active'); this.endRace('menu'); });
    $('#r-garage').addEventListener('click', () => { $('#scr-results').classList.remove('active'); this.endRace('garage'); });
    setTimeout(() => $('#r-again').focus(), 80);
  }

  // ================= laço principal =================
  frame(t) {
    requestAnimationFrame((tt) => this.frame(tt));
    if (this.settings?.lite && t - this.last < 30) return; // modo mínimo: ~30 qps (menos calor e bateria)
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.frameTimes.push(dt * 1000); if (this.frameTimes.length > 240) this.frameTimes.shift();
    this.input.update(dt);
    this.nav.pollGamepad();
    if (this.session) { if (this.session.chaos) this.chaosFrame(dt); else this.raceFrame(dt); }
    else if (this.screen === 'title' || this.screen === 'loading') { /* tela com arte estática: poupa GPU/bateria */ }
    else {
      this.showroom.active = true;
      this.showroom.update(dt, this.camera.aspect);
      this.post.setMenu(true);
      this.post.draw(0, false);
    }
    this.input.endFrame();
  }

  raceFrame(dt) {
    const S = this.session, inp = this.input;
    this.showroom.active = false;
    this.post.setMenu(false);
    if (this.screen === 'race' && !this.paused) {
      if (inp.pressed('pause')) { this.setPaused(true); }
      if (inp.pressed('camera')) this.cycleCamera();
      if (inp.pressed('reset') && S.state !== 'countdown') S.respawn(S.player);
      const pv = S.player.v;
      if (inp.pressed('shiftUp')) { if (S.settings.assists.autoGear) { pv.assists.autoGear = false; S.settings.assists.autoGear = false; this.hud.alert('CÂMBIO MANUAL', '', 1); } pv.input.shiftUp = true; }
      if (inp.pressed('shiftDown')) { if (S.settings.assists.autoGear) { pv.assists.autoGear = false; S.settings.assists.autoGear = false; this.hud.alert('CÂMBIO MANUAL', '', 1); } pv.input.shiftDown = true; }
      if (this.raceOpts.testDrive && inp.pressed('pause')) { this.setPaused(false); this.endRace(); return; }
    } else if (this.paused && inp.pressed('pause') && this.screen === 'race') this.setPaused(false);
    const running = !this.paused && this.screen !== 'results';
    if (running && inp.pressed('nitro')) inp.state.nitroPress = true;
    if (running && inp.pressed('mode')) inp.state.modePress = true;
    if (running && inp.pressed('drive')) inp.state.drivePress = true;
    if (running && inp.pressed('ignition')) inp.state.ignitionPress = true;
    // jogador 2 (controle 2, tela dividida)
    if (S.player2) {
      inp.state.p2 = inp.state2 || { throttle: 0, brake: 0, steer: 0 };
      if (running && inp.pressed2('mode')) inp.state.p2.modePress = true;
      if (running && inp.pressed2('camera')) this.chase2.cycle();
      if (running && inp.pressed2('reset') && S.state !== 'countdown') S.respawn(S.player2);
      if (running && inp.pressed2('shiftUp')) { S.player2.v.assists.autoGear = false; S.player2.v.input.shiftUp = true; }
      if (running && inp.pressed2('shiftDown')) { S.player2.v.assists.autoGear = false; S.player2.v.input.shiftDown = true; }
      if (inp.pressed2('pause')) this.setPaused(!this.paused);
    }
    { const ib = document.querySelector('#touch [data-act="ignition"]'); if (ib && this.session) { const show = this.session.state === 'countdown' && !this.session.player.v.engineOn; if (ib.hidden === show) ib.hidden = !show; } }
    const alpha = running ? S.update(dt, inp.state) : S.acc / S.dt;
    const nb = document.querySelector('#touch [data-act="nitro"]');
    if (nb) nb.classList.toggle('latched', !!S.nitroLatch);
    if (running) this.handleRaceEvents();
    if (S.net) this.netFrame(S, dt);
    if (!this.session) return; // encerrada por evento
    S.render(alpha, running ? dt : 0, this.camera.position);
    const pv = S.player.v;
    if (running) {
      for (const c of S.cars) if (c.isPlayer || c.model.root.position.distanceToSquared(this.camera.position) < 120 * 120) this.fx.emitFor(c.idx, c.v, dt, S.track.wet);
      this.fx.update(dt);
      // contramão
      if (S.player.wrongWay) { this.wrongT += dt; if (this.wrongT > 1.2) { this.hud.alert('CONTRAMÃO', 'bad', 0.5); } } else this.wrongT = 0;
      if (this.finishTimer !== null) { this.finishTimer -= dt; if (this.finishTimer <= 0) { this.finishTimer = null; this.showResults(); } }
    }
    if (this.photo) this.updatePhotoCam(dt, S.player.model); else this.chase.update(dt, S.player.model, pv, S.track, inp.held('lookBack'));
    this.speedLines.update(dt, this.camera, pv.speed, pv.nitroActive, this.settings.reduceMotion);
    this.rain.update(dt, this.camera, pv.vel, S.track.wet);
    // sombra acompanha o jogador
    const p = S.player.model.root.position;
    const sd = this.sunDir || new THREE.Vector3(-0.4, 0.8, -0.6);
    this.moon.position.set(p.x + sd.x * 160, p.y + sd.y * 160, p.z + sd.z * 160); this.moon.target.position.copy(p);
    // áudio: rival mais próximo com Doppler
    let near = null, nd = Infinity;
    for (const c of S.cars) { if (c.isPlayer) continue; const d = c.model.root.position.distanceTo(this.camera.position); if (d < nd) { nd = d; near = c; } }
    let rival = null;
    if (near) {
      const dx = near.v.pos.x - pv.pos.x, dz = near.v.pos.z - pv.pos.z, d = Math.hypot(dx, dz) || 1;
      const closing = -((near.v.vel.x - pv.vel.x) * dx + (near.v.vel.z - pv.vel.z) * dz) / d;
      const right = dx * -pv.right.x + dz * -pv.right.z;
      rival = { veh: near.v, dist: nd, closing, pan: right / d };
    }
    if (running) this.audio.updateCar(pv, rival, { view: this.chase.mode === 4 ? 'interior' : 'exterior', tunnel: S.player.proj.i >= 0 && !!S.track.inZone(S.player.proj.i, 'tunnel'), wet: S.track.wet });
    const ft = this.frameTimes;
    const fps = this.settings.showFps ? `${Math.round(1000 / (ft.reduce((a, b) => a + b, 0) / ft.length))} FPS · p95 ${p95(ft).toFixed(1)} ms · ${this.renderer.info.render.calls} draws` : '';
    this.hud.update(dt, S, fps);
    if (S.player2) {
      // tela dividida: jogador 1 em cima, jogador 2 embaixo (sem pós-processamento para manter o desempenho)
      this.chase2.update(dt, S.player2.model, S.player2.v, S.track, false);
      const r = this.renderer, sz = r.getSize(new THREE.Vector2()), w = sz.x, h = sz.y, hh = Math.floor(h / 2);
      r.setScissorTest(true);
      for (const [cam, y] of [[this.camera, h - hh], [this.camera2, 0]]) {
        cam.aspect = w / hh; cam.updateProjectionMatrix();
        r.setViewport(0, y, w, hh); r.setScissor(0, y, w, hh); r.render(this.raceScene, cam);
      }
      r.setScissorTest(false); r.setViewport(0, 0, w, h);
      this.updateHud2(S);
    } else this.post.draw(Math.abs(pv.speedFwd) * 3.6, pv.nitroActive);
  }

  // ================= recordes =================
  renderRecords() {
    const r = this.save.records, st = this.save.stats;
    const rows = Object.entries(r).map(([k, v]) => {
      const parts = k.split(':'), sand = parts[0] === 'sandbox';
      const [track, mode] = sand ? parts.slice(1) : parts;
      return `<tr><td>${esc(TRACK_BY_ID[track]?.name || track)}${sand ? ' <span class="badge warn">SANDBOX</span>' : ''}</td><td>${esc(MODES[mode]?.name || mode)}</td><td class="r">${v.lap ? fmtTime(v.lap) : '—'}</td><td>${esc(v.lapCar || '')}</td><td class="r">${v.drift ? v.drift.toLocaleString('pt-BR') : '—'}</td><td>${esc(v.driftCar || '')}</td></tr>`;
    }).join('');
    $('#records-body').innerHTML = `<div class="kv" style="max-width:420px;margin-bottom:14px"><span>Provas</span><b>${st.races}</b><span>Vitórias</span><b>${st.wins}</b><span>Melhor cadeia de drift</span><b>${(st.driftBest || 0).toLocaleString('pt-BR')}</b><span>Nível</span><b>${this.save.profile.level}</b></div>
      <table class="tbl"><tr><th>Pista</th><th>Modo</th><th class="r">Melhor volta</th><th>Carro</th><th class="r">Drift</th><th>Carro</th></tr>${rows || '<tr><td colspan="6" class="muted">Nenhum recorde ainda. Complete uma volta!</td></tr>'}</table>
      <p class="muted" style="font-size:12px">Recordes feitos com o Sandbox ativo ficam separados e não contam no ranking normal.</p>`;
  }

  // ================= configurações =================
  renderSettings(tab) {
    const s = this.settings, B = $('#settings-body');
    B.innerHTML = '';
    const save = () => { this.persist(); this.applySettings(); };
    const h = (t) => { const e = document.createElement('div'); e.className = 'group-title'; e.textContent = t; B.appendChild(e); };
    const tog = (label, get, set, note) => { const e = document.createElement('label'); e.className = 'toggle'; e.innerHTML = `<span>${esc(label)}${note ? `<br><small class="muted">${esc(note)}</small>` : ''}</span><input type="checkbox" ${get() ? 'checked' : ''}>`; e.querySelector('input').addEventListener('change', (ev) => { set(ev.target.checked); save(); }); B.appendChild(e); };
    const sel = (label, opts, get, set) => { const e = document.createElement('div'); e.className = 'toggle'; e.innerHTML = `<span>${esc(label)}</span><select>${opts.map(([v, n]) => `<option value="${v}" ${String(get()) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`; e.querySelector('select').addEventListener('change', (ev) => { set(ev.target.value); save(); }); B.appendChild(e); };
    const rng = (label, min, max, step, get, set, unit = '') => { const e = document.createElement('div'); e.className = 'slider'; e.innerHTML = `<label>${esc(label)}</label><span class="val num">${(+get()).toFixed(step < 1 ? 2 : 0)}${unit}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${get()}">`; const v = e.querySelector('.val'); e.querySelector('input').addEventListener('input', (ev) => { set(+ev.target.value); v.textContent = (+ev.target.value).toFixed(step < 1 ? 2 : 0) + unit; save(); }); B.appendChild(e); };
    if (tab === 'gfx') {
      h('Predefinição');
      sel('Qualidade', Object.keys(QUALITY).map((k) => [k, k === 'mínimo' ? 'Mínimo (celular fraco)' : k[0].toUpperCase() + k.slice(1)]), () => s.quality, (v) => { const was = !!s.lite; s.quality = v; s.qualityChosen = true; Object.assign(s, QUALITY[v]); if (was !== !!s.lite) { this.worldId = null; toast(s.lite ? 'Modo mínimo: o antisserrilhado sai ao reabrir o jogo' : 'Antisserrilhado volta ao reabrir o jogo', 'ok', 4000); } this.renderSettings('gfx'); });
      h('Detalhes');
      rng('Escala de resolução', 0.5, 1.5, 0.05, () => s.resScale, (v) => (s.resScale = v), '×');
      tog('Sombras', () => s.shadows, (v) => (s.shadows = v));
      tog('Bloom (brilho neon)', () => s.bloom, (v) => (s.bloom = v));
      tog('Desfoque de movimento periférico', () => s.motionBlur, (v) => (s.motionBlur = v));
      tog('Linhas de velocidade', () => s.speedLines !== false, (v) => (s.speedLines = v));
      tog('Mostrar FPS / frame time p95 / draw calls', () => s.showFps, (v) => (s.showFps = v));
      sel('Frequência da física', [[120, '120 Hz (padrão)'], [60, '60 Hz (econômico)']], () => s.physicsHz, (v) => (s.physicsHz = +v));
      B.insertAdjacentHTML('beforeend', '<p class="muted" style="font-size:12px">A física roda em passo fixo independente do FPS; a mudança de frequência vale a partir da próxima prova.</p>');
    } else if (tab === 'audio') {
      h('Volumes');
      for (const [k, n] of [['master', 'Geral'], ['engine', 'Motor'], ['fx', 'Efeitos (pneus, freios, impactos, nitro)'], ['ambient', 'Ambiente (vento, chuva)'], ['music', 'Música'], ['ui', 'Interface']]) rng(n, 0, 1, 0.05, () => s.volume[k] ?? 0.6, (v) => (s.volume[k] = v));
      tog('Reduzir graves e estrondos', () => !!s.reduceBass, (v) => (s.reduceBass = v), 'Atenua trovões, rosnados e impactos graves (bom para fones e alto-falantes pequenos).');
      h('Trilha sonora');
      tog('Tocar música', () => s.musicOn !== false, (v) => (s.musicOn = v));
      const cur = this.audio.currentTrack;
      B.insertAdjacentHTML('beforeend', `<div class="toggle"><span>Tocando agora: <b>${cur ? esc(cur.title) : '—'}</b></span><button class="btn" id="s-next">Próxima faixa</button></div>
        <p class="muted" style="font-size:12px">${PLAYLIST.length} faixas em ordem aleatória: ${PLAYLIST.map((p) => esc(p.title)).join(' · ')}. Motores sintetizados em tempo real por perfil de cada carro (harmônicos de combustão, timbres por rotação, carga/desaceleração, sobrealimentação instalada); TEMPEST com trovões e relâmpagos, DESORDEM com rosnado e uivo. Não há gravações no projeto.</p>`);
      $('#s-next').addEventListener('click', () => { this.unlockAudio(); this.audio.nextTrack(); setTimeout(() => this.renderSettings('audio'), 400); });
    } else if (tab === 'cam') {
      rng('Ajuste de FOV', -10, 15, 1, () => s.fovOffset, (v) => (s.fovOffset = v), '°');
      tog('Tremor de câmera', () => s.shake !== false, (v) => (s.shake = v));
      tog('Minimapa rotativo', () => s.minimapRotate !== false, (v) => (s.minimapRotate = v));
      B.insertAdjacentHTML('beforeend', `<p class="muted" style="font-size:12px">Câmeras: ${CAM_MODES.join(', ')} (tecla V / Y no gamepad). FOV horizontal segue a tabela 65→110° entre 0 e 360 km/h, convertido para vertical pelo aspecto.</p>`);
    } else if (tab === 'assist') {
      const a = s.assists;
      h('Assistências');
      tog('ABS', () => a.abs, (v) => (a.abs = v));
      tog('Controle de tração (TCS)', () => a.tcs, (v) => (a.tcs = v));
      tog('Câmbio automático', () => a.autoGear, (v) => (a.autoGear = v), 'Manual: Q/E (LB/RB). C = embreagem.');
      sel('Assistência de drift', [[0, 'Simulação (desligada)'], [1, 'Profissional (padrão)'], [2, 'Arcade (drift automático)'], [3, 'Iniciante (drift automático)']], () => a.driftAssist, (v) => (a.driftAssist = +v));
      B.insertAdjacentHTML('beforeend', '<p class="muted" style="font-size:12px">Profissional: o drift depende de você (freio de mão, acelerador e contraesterço); a assistência só ajuda um pouco no contraesterço. Arcade/Iniciante: o freio de mão inicia a rotação (também em AWD/FWD), o ângulo é mantido sozinho (~30°; direção para dentro da curva abre até ~40°, contraesterço fecha) e tirar o pé alinha o carro. Inclui proteção anti-capotamento.</p>');
      sel('Nitro', [['toggle', 'Tocar para ligar/desligar'], ['hold', 'Segurar o botão']], () => s.nitroMode || 'toggle', (v) => (s.nitroMode = v));
      tog('Modos das fabricantes', () => s.brandModes !== false, (v) => (s.brandModes = v), 'Tecla M / botão MODO / L3. Cada marca tem um modo próprio (ex.: Street Boost, Drift Master, Thunder Overdrive) com duração, recarga e limite térmico. Desligado vale para você e para a IA.');
      tog('Proteção estrutural do Overdrive (Estrondo Imperial)', () => s.overdriveArmor !== false, (v) => (s.overdriveArmor = v), 'Regra de jogo: enquanto ativo, o dano acumula até 15 % mais devagar. Não altera o impulso das batidas.');
      sel('Controle de estabilidade', [[0, 'Desligado'], [1, 'Profissional'], [2, 'Arcade'], [3, 'Iniciante']], () => a.stability, (v) => (a.stability = +v));
      tog('Redução do esterço com a velocidade', () => a.steerAssist > 0, (v) => (a.steerAssist = v ? 1 : 0));
      h('Sandbox');
      tog('Modo Sandbox', () => s.sandbox, (v) => (s.sandbox = v), 'Compras grátis e potência livre. Recordes ficam separados e não pontuam.');
    } else if (tab === 'controls') {
      h('Teclado (clique e pressione a nova tecla)');
      const km = document.createElement('div'); km.className = 'keymap';
      for (const [act, name] of ACTIONS) {
        const keys = s.keys[act] || [];
        km.insertAdjacentHTML('beforeend', `<span>${esc(name)}</span><button data-a="${act}" data-i="0">${esc(keyLabel(keys[0]))}</button><button data-a="${act}" data-i="1">${esc(keyLabel(keys[1]))}</button>`);
      }
      B.appendChild(km);
      $$('button', km).forEach((b) => b.addEventListener('click', () => {
        b.classList.add('wait'); b.textContent = '…';
        this.input.rebinding = (code) => { const a = b.dataset.a; s.keys[a] = s.keys[a] || []; s.keys[a][+b.dataset.i] = code; save(); this.renderSettings('controls'); };
      }));
      const rb = document.createElement('button'); rb.className = 'btn'; rb.textContent = 'Restaurar teclas'; rb.style.marginTop = '10px';
      rb.addEventListener('click', () => { s.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); save(); this.renderSettings('controls'); }); B.appendChild(rb);
      h('Gamepad (PS/Xbox, mapeamento padrão)');
      rng('Zona morta', 0, 0.4, 0.01, () => s.deadzone, (v) => (s.deadzone = v));
      rng('Curva do analógico', 1, 2.5, 0.05, () => s.steerCurve, (v) => (s.steerCurve = v));
      rng('Sensibilidade', 0.5, 1.5, 0.05, () => s.padSens, (v) => (s.padSens = v));
      rng('Velocidade do esterço no teclado', 2, 12, 0.5, () => s.kbSteerRate, (v) => (s.kbSteerRate = v));
      B.insertAdjacentHTML('beforeend', '<p class="muted" style="font-size:12px">RT acelera · LT freia · A freio de mão · X nitro · B embreagem · LB/RB marchas · Y câmera · Start pausa · Select reposiciona.</p>');
      h('Toque (celular/tablet em paisagem)');
      sel('Controles na tela', [['auto', 'Automático'], ['buttons', 'Botões'], ['tilt', 'Giroscópio'], ['off', 'Desligados']], () => s.touchMode, (v) => (s.touchMode = v));
      sel('Direção na tela', [['wheel', 'Volante (girar com o dedo)'], ['arrows', 'Setas']], () => s.touchSteer || 'wheel', (v) => (s.touchSteer = v));
      rng('Giro do volante (até o batente)', 70, 180, 5, () => s.wheelRange || 120, (v) => (s.wheelRange = v), '°');
      rng('Tamanho dos botões', 0.7, 1.4, 0.05, () => s.touchScale, (v) => (s.touchScale = v), '×');
      rng('Opacidade', 0.25, 1, 0.05, () => s.touchOpacity, (v) => (s.touchOpacity = v));
      tog('Canhoto (inverte lados)', () => s.leftHanded, (v) => (s.leftHanded = v));
      tog('Vibração', () => s.vibration, (v) => (s.vibration = v));
    } else if (tab === 'access') {
      tog('Reduzir movimento (sem desfoque, tremor e FOV extremo)', () => s.reduceMotion, (v) => (s.reduceMotion = v));
      rng('Escala do HUD', 0.7, 1.4, 0.05, () => s.hudScale, (v) => (s.hudScale = v), '×');
      tog('HUD minimalista', () => s.hudMinimal, (v) => (s.hudMinimal = v));
      B.insertAdjacentHTML('beforeend', '<p class="muted" style="font-size:12px">Estados nunca são indicados apenas por cor (textos e ícones acompanham). Navegação completa por teclado/gamepad: setas + Enter, Esc volta.</p>');
    } else if (tab === 'data') {
      h('Save local (versão ' + this.save.version + ')');
      B.insertAdjacentHTML('beforeend', `<div class="row"><button class="btn" id="s-exp">Exportar</button><label class="btn">Importar<input type="file" id="s-imp" accept="application/json" hidden></label><button class="btn danger" id="s-reset">Apagar progresso</button><button class="btn" id="s-def">Restaurar configurações</button></div>
        <p class="muted" style="font-size:12px">Backup automático a cada gravação. Se o save principal corromper, o backup é carregado.</p>`);
      $('#s-exp').addEventListener('click', () => exportSave(this.save));
      $('#s-imp').addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 2e6) { toast('Arquivo grande demais', 'err'); return; }
        try { const ns = importSave(await f.text()); this.save = ns; this.settings = ns.settings; this.persist(); toast('Save importado', 'ok'); location.reload(); } catch (err) { toast('Arquivo inválido: ' + err.message, 'err'); }
      });
      $('#s-reset').addEventListener('click', async () => { if (await confirmModal('Apagar progresso', 'Carros, créditos e recordes serão apagados. Isso não pode ser desfeito.', 'Apagar', true)) { this.save = defaultSave(); this.persist(); location.reload(); } });
      $('#s-def').addEventListener('click', async () => { if (await confirmModal('Restaurar configurações', 'Voltar todas as configurações ao padrão?', 'Restaurar')) { Object.assign(this.settings, defaultSettings()); save(); this.renderSettings('data'); } });
    }
  }
}

function p95(arr) { const a = [...arr].sort((x, y) => x - y); return a[Math.floor(a.length * 0.95)] || 0; }

installChaos(App); // Rally Chaos (js/chaos/): modo separado, métodos instalados no App
const app = new App();
app.boot();
