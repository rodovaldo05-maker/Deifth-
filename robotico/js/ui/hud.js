// HUD de batalha conforme refs/hud_batalha.webp: HP / ENERGIA / TEMPERATURA (valor + texto de alerta) no
// canto superior esquerdo, armas 1–3 + TROCA à esquerda, botões e radar no canto superior direito,
// joystick inferior esquerdo e grupo de ações à direita. Sem botão de disparo separado e sem hotbar inferior.
import * as THREE from 'three';
import { ICON, weaponIcon } from './icons.js';
import { PART_GROUPS, PART_LABELS } from '../game/systems.js';
import { UI, ICO, PORTRAIT, hpState, enState, tpState, prState, preloadKit } from './kit.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// posições da folha 18 do usuário ("Personalização dos controles", 2000x1125 medida e convertida para a
// referência 1600x900 = ×0,8): centro medido a partir das bordas. Grupo direito: PULO acima do ATAQUE, DEFESA
// e DASH nos lados, MIRA à esquerda do ATAQUE, linha de baixo TRAVA · NÚCLEO · TROCA DE ARMAS · (ATAQUE) · INTERAGIR;
// esquerda: joystick e PROVOCAÇÃO ao lado.
export const CONTROL_DEFS = [
  { id: 'atk', label: 'ATAQUE', cls: 'atk', anchor: 'rb', x: 206, y: 194, d: 165 },
  { id: 'jump', label: 'PULO', icon: 'jump', cls: 'blue', anchor: 'rb', x: 206, y: 348, d: 96 },
  { id: 'def', label: 'DEFESA', icon: 'shield', anchor: 'rb', x: 320, y: 314, d: 96 },
  { id: 'dash', label: 'DASH', icon: 'dash', cls: 'blue', anchor: 'rb', x: 93, y: 314, d: 96 },
  { id: 'aim', label: 'MIRA', icon: 'aim', anchor: 'rb', x: 362, y: 202, d: 96 },
  { id: 'int', label: 'INTERAGIR', icon: 'hand', anchor: 'rb', x: 93, y: 88, d: 96 },
  { id: 'swap', label: 'TROCA DE ARMAS', anchor: 'rb', x: 330, y: 88, d: 96 },
  { id: 'ab', label: 'HABILIDADE', cls: 'ab', anchor: 'rb', x: 454, y: 88, d: 96 },
  { id: 'lock', label: 'TRAVA', icon: 'lock', anchor: 'rb', x: 569, y: 88, d: 96 },
  { id: 'emo', label: 'PROVOCAÇÃO', anchor: 'lb', x: 359, y: 88, d: 96 },
  { id: 'joy', anchor: 'lb', x: 174, y: 164, d: 240 },
];
// versão do arranjo padrão: muda quando o arranjo muda (descarta posições personalizadas antigas uma vez)
export const LAYOUT_V = 2;
// artes completas do kit de interface (01_Botoes), por pedido do usuário; MIRA usa a base vazia com o ícone do jogo
const KIT_BTN = { atk: 'atk_normal', swap: 'btn_trocar', int: 'btn_interagir', jump: 'btn_pulo', dash: 'btn_dash', def: 'btn_defesa', aim: 'btn_base', lock: 'btn_mira', emo: 'btn_base' };
// ícone da folha 22 sobre a moldura base só onde o kit não tem arte própria (provocação)
const GLYPH = { emo: 'combate/provocacao' };

// ícones da folha 27 (estados e alertas) por identificador de aviso
const WARN_ICO = [[/heat|calor|temp|vent/, 'estado/alerta_superaquecimento'], [/crit|dead|kd/, 'estado/alerta_dano_critico'], [/press/, 'estado/alerta_queda_pressao'], [/energ/, 'estado/alerta_sobrecarga_eletrica'], [/parry/, 'estado/estado_blindagem_ativa'], [/ctr/, 'combate/ataque'], [/lock|alvo/, 'estado/alerta_alvo_travado'], [/cryo|frio/, 'estado/estado_criogenico'], [/obj/, 'mapa/mapa_objetivo'], [/^d_/, 'estado/estado_bloqueado']];
export class HUD {
  constructor(root, settings, cb = {}) {
    this.settings = settings; this.cb = cb; this.touch = false;
    this.root = el('div', 'hud hidden'); root.appendChild(this.root);
    this._v = new THREE.Vector3(); this.last = {}; this.dmgPool = []; this.warnMap = new Map(); this.t = 0;
    this._build();
    this.applySettings();
  }
  _build() {
    const R = this.root;
    // estado
    const st = el('div', 'status');
    // barras do kit: moldura (08_Barras_Bases) + preenchimento recortado (17_Preenchimentos) + rótulo de estado (10–13)
    const kb = (k, name) => `<div class="kbar ${k}"><div class="kt"><span class="nm">${name}</span><span class="v"></span></div><div class="kf"><b></b><i></i><u></u></div><div class="rot"></div></div>`;
    st.innerHTML = `<div class="portrait"><div class="pimg"></div><div class="tag">VANGUARD</div></div>
      <div class="bars">${kb('hp', 'HP')}${kb('en', 'ENERGIA')}${kb('tp', 'TEMPERATURA')}${kb('pr', 'PRESSÃO')}
        <div class="minis"><div class="estab" title="Estabilidade (equilíbrio)"><img src="${UI('ico_estab')}" alt=""><div class="mb"><i></i></div></div><div class="shield hidden" title="Escudo"><img src="${UI('ico_escudo')}" alt=""><div class="mb"><i></i></div></div><div class="parts" title="Condição das peças">${PART_GROUPS.map((g) => `<i data-g="${g}"></i>`).join('')}</div></div>
      </div>`;
    R.appendChild(st);
    this.q = (s) => R.querySelector(s);
    this.E = {
      pimg: this.q('.pimg'), tag: this.q('.portrait .tag'),
      parts: Object.fromEntries([...R.querySelectorAll('.parts i')].map((i) => [i.dataset.g, i])),
      estab: this.q('.estab .mb i'), shield: this.q('.minis .shield'), shieldI: this.q('.minis .shield .mb i'),
    };
    for (const k of ['hp', 'en', 'tp', 'pr']) { const b = this.q('.kbar.' + k); this.E[k] = b; this.E[k + 'V'] = b.querySelector('.v'); this.E[k + 'I'] = b.querySelector('.kf i'); this.E[k + 'B'] = b.querySelector('.kf b'); this.E[k + 'R'] = b.querySelector('.rot'); }
    this.E.hpU = this.q('.kbar.hp .kf u');
    preloadKit();
    // armas (esquerda) + troca
    const wp = el('div', 'weapons');
    wp.innerHTML = `<div class="wslots"></div>`;
    this.E.wslots = wp.querySelector('.wslots');
    const sw = el('button', 'rb swapbtn kit ia', `<span>TROCA<br>DE ARMAS</span>`); sw.style.setProperty('--img', `url(${UI('btn_trocar')})`); sw.style.position = 'relative'; sw.dataset.act = 'swap';
    // desarmado (4º encaixe): chip compacto sob o botão de troca, fora da área do joystick
    const col = el('div', 'wcol'); col.appendChild(sw); const fist = el('div', 'wfist'); col.appendChild(fist);
    wp.appendChild(col); this.E.swap = sw; this.E.wfist = fist;
    R.appendChild(wp);
    // topo direito
    const tr = el('div', 'topr');
    tr.innerHTML = `<div class="tbtns">
      <button class="hx ia" data-act="settings" title="Configurações">${ICON.settings}</button>
      <button class="hx ia" data-act="pause" title="Pausa (Esc)">${ICON.pause}</button>
      <button class="hx ia" data-act="backpack" title="Equipamento">${ICON.backpack}</button>
      <button class="hx ia" data-act="camera" title="Câmera (V)">${ICON.camera}</button></div>
      <div class="radar"><canvas width="240" height="240"></canvas><div class="alrt">${ICON.warn}</div></div>`;
    R.appendChild(tr);
    for (const b of tr.querySelectorAll('[data-act]')) b.addEventListener('click', (e) => { e.stopPropagation(); this.cb.onButton && this.cb.onButton(b.dataset.act); });
    this.E.radar = tr.querySelector('.radar canvas'); this.E.radarAlert = tr.querySelector('.radar .alrt');
    this.rctx = this.E.radar.getContext('2d');
    // centro
    this.E.boss = el('div', 'bossbar hidden', `<div class="nm">${ICON.skull}<span class="bn"></span></div><div class="bb"><b></b><i></i></div><div class="ph"></div>`);
    R.appendChild(this.E.boss);
    this.E.cross = el('div', 'cross', `<div class="chg"></div>${ICON.aim}`); R.appendChild(this.E.cross);
    this.E.ret = el('div', 'reticle hidden', `<svg viewBox="0 0 90 90" fill="none" stroke="currentColor" stroke-width="4"><path d="M6 28V6h22M62 6h22v22M84 62v22H62M28 84H6V62"/><circle cx="45" cy="45" r="4" fill="currentColor"/></svg>`); R.appendChild(this.E.ret);
    this.E.ilabel = el('div', 'ilabel hidden'); R.appendChild(this.E.ilabel);
    this.E.warns = el('div', 'warns'); R.appendChild(this.E.warns);
    // acompanhamento dos objetivos das zonas (modo treinamento)
    this.E.obj = el('div', 'objtrk hidden', '<div class="oh"></div><div class="ol"></div><div class="og"></div><div class="op"></div>'); R.appendChild(this.E.obj);
    this.E.objH = this.E.obj.querySelector('.oh'); this.E.objL = this.E.obj.querySelector('.ol'); this.E.objG = this.E.obj.querySelector('.og'); this.E.objP = this.E.obj.querySelector('.op');
    this.E.vig = el('div', 'hit-vig'); R.appendChild(this.E.vig);
    this.E.boot = el('div', 'boot hidden'); R.appendChild(this.E.boot);
    this.E.fps = el('div', 'fps hidden'); R.appendChild(this.E.fps);
    this.E.keys = el('div', 'keys', 'WASD mover · mouse câmera · clique ataca · botão direito mira · Espaço pulo · Shift dash · C defesa · E habilidade · R troca · T trava · F interage · Esc pausa');
    R.appendChild(this.E.keys);
    this.E.ebars = el('div'); R.appendChild(this.E.ebars); this.ebarMap = new Map();
    this.E.dmg = el('div'); R.appendChild(this.E.dmg);
    // controles de toque
    this.ctl = el('div', 'ctl'); R.appendChild(this.ctl);
    this.C = {};
    for (const d of CONTROL_DEFS) {
      let b;
      if (d.id === 'joy') { b = el('div', 'joy kit ia', `<div class="knob"></div>`); }
      else {
        // botões do kit (01_Botoes / 03_Estados); MIRA usa a base vazia do kit com o ícone do jogo
        const img = KIT_BTN[d.id];
        b = el('button', `rb ia kit ${d.cls || ''}`, `${GLYPH[d.id] ? `<img class="gl" src="${ICO(GLYPH[d.id])}" alt="" draggable="false">` : img === 'btn_base' && d.icon ? ICON[d.icon] : ''}<span>${d.label}</span>`);
        if (img) b.style.setProperty('--img', `url(${UI(img)})`);
        b.setAttribute('aria-label', d.label);
      }
      b.dataset.id = d.id; this.ctl.appendChild(b); this.C[d.id] = b;
    }
    this.C.ab.insertAdjacentHTML('beforeend', '<div class="ring"></div><div class="chg"></div><div class="sub"></div>');
    this.C.int.insertAdjacentHTML('beforeend', '<div class="sub"></div>');
    this.C.dash.insertAdjacentHTML('beforeend', '<div class="ring"></div>');
    this.C.atk.insertAdjacentHTML('afterbegin', '<i class="wico"></i><em class="rl"><b></b><u></u></em>');
    addEventListener('resize', () => this.layout());
  }
  applySettings() {
    const s = this.settings, r = document.documentElement.style;
    r.setProperty('--bs', s.buttonScale); r.setProperty('--bo', s.buttonOpacity);
    this.root.style.setProperty('--hs', (window.innerHeight <= 480 ? 0.78 : 1) * s.hudScale);
    this.E.fps.classList.toggle('hidden', !s.showFps);
    this.C.dash.classList.toggle('hidden', !s.dashButton);
    this.layout();
  }
  setTouch(on) { this.touch = on; this.ctl.classList.toggle('hidden', !on); this.E.keys.classList.toggle('hidden', on); this.E.swap.classList.toggle('hidden', on); }
  show(on) { this.root.classList.toggle('hidden', !on); if (on) this.layout(); }
  // posiciona os controles: referência 1600x900 escalada; posições personalizadas em fração da tela
  layout() {
    const W = window.innerWidth, H = window.innerHeight;
    const bs = this.settings.buttonScale || 1, L = this.settings.layout || {};
    // escala única para posições e tamanhos (o arranjo não se deforma); piso: botão pequeno com 60 px
    const s = Math.max(Math.min(1, W / 1600, H / 900) * (H <= 480 ? 1.08 : 1), 60 / (96 * bs));
    const sp = s * Math.max(1, bs);
    const ins = this._insets();
    for (const d of CONTROL_DEFS) {
      const b = this.C[d.id]; const dia = d.d * s * bs;
      let cx, cy;
      if (L[d.id]) { cx = L[d.id].x * W; cy = L[d.id].y * H; }
      else if (d.anchor === 'rb') { cx = W - ins.r - d.x * sp; cy = H - ins.b - d.y * sp; }
      else { cx = ins.l + d.x * sp; cy = H - ins.b - d.y * sp; }
      cx = Math.min(W - dia / 2, Math.max(dia / 2, cx)); cy = Math.min(H - dia / 2, Math.max(dia / 2, cy));
      Object.assign(b.style, { width: dia + 'px', height: dia + 'px', left: cx - dia / 2 + 'px', top: cy - dia / 2 + 'px', right: 'auto', bottom: 'auto' });
      b.style.setProperty('--d', dia + 'px');
      b._c = { x: cx, y: cy, r: dia / 2 };
      b.classList.toggle('tiny', dia < 104);
    }
  }
  _insets() {
    const cs = getComputedStyle(document.documentElement);
    const p = (v) => parseFloat(cs.getPropertyValue(v)) || 0;
    return { l: p('--sl') || 0, r: p('--sr') || 0, b: p('--sb') || 0 };
  }
  setPortrait(url) { this.E.pimg.style.backgroundImage = `url(${url})`; }
  // equipamento atual (ícones das armas, cor do núcleo)
  setLoadout(actor, core) {
    this.E.tag.textContent = actor.ch.name;
    this.setPortrait(PORTRAIT(actor.ch.id));
    const ws = this.E.wslots; ws.innerHTML = ''; this.E.wfist.innerHTML = '';
    // placas 06_Armas: o número do encaixe vem desenhado na arte (1 lâmina, 2 fuzil, 3 arma longa)
    const plate = { melee: 'arma_1', rifle: 'arma_2', cannon: 'arma_3' };
    actor.weapons.forEach((w, i) => {
      const kitOk = plate[w.def.kind] === 'arma_' + (i + 1);
      const b = el('button', 'wslot ia' + (kitOk ? ' kit' : ''), (kitOk ? `<i class="cd"></i>` : `${weaponIcon(w.def.kind)}<span class="n">${i + 1}</span><i class="cd"></i>`) + '<b class="am"></b>');
      if (kitOk) b.style.backgroundImage = `url(${UI(plate[w.def.kind])})`;
      b.title = w.def.name; b.dataset.act = 'w' + (i + 1);
      if (w.unarmed) { b.className = 'wslot fist ia'; b.innerHTML = `${weaponIcon('unarmed')}<span class="n">${i + 1}</span><i class="cd"></i>`; this.E.wfist.appendChild(b); }
      else ws.appendChild(b);
    });
    this.E.wslotEls = [...ws.children, ...this.E.wfist.children];
    this.C.ab.style.setProperty('--abc', hex(core.color));
    this.C.ab.style.setProperty('--img', `url(${UI('nuc_' + core.id)})`);   // arte do núcleo no kit (02_Nucleos)
    const ico = this.C.ab.querySelector('svg'); if (ico) ico.remove();
    const gl = this.C.ab.querySelector('img.gl'); if (gl) gl.remove();
    this.last = {};
  }
  // ===== atualização por quadro =====
  update(dt, ctx) {
    this.t += dt;
    const a = ctx.actor, h = a.hud(), E = this.E, L = this.last;
    const set = (k, v, fn) => { if (L[k] !== v) { L[k] = v; fn(v); } };
    { const o = ctx.objective; set('obj', o ? `${o.head}|${o.line}|${o.goal}|${o.prog}|${o.active ? 1 : 0}|${o.done ? 1 : 0}|${o.alert ? 1 : 0}` : '', () => {
      E.obj.classList.toggle('hidden', !o);
      if (!o) return;
      E.objH.textContent = o.head; E.objL.textContent = o.line; E.objG.textContent = o.goal || ''; E.objP.textContent = o.prog;
      E.obj.classList.toggle('on', !!o.active); E.obj.classList.toggle('done', !!o.done); E.obj.classList.toggle('alert', !!o.alert); E.objP.classList.toggle('hidden', !o.prog);
    }); }
    // estado da barra: valor em texto + rótulo do kit (não depende só da cor)
    const rot = (k, st) => set(k + 'st', st, (v) => { E[k].dataset.s = v; E[k + 'R'].style.backgroundImage = `url(${UI('rot_' + k + '_' + v)})`; });
    // HP / barreira (escudo sobreposto com a textura do kit)
    set('hp', Math.ceil(h.hp) + '/' + h.maxHp, (v) => { E.hpV.textContent = v.replace('/', ' / '); });
    const hpf = Math.max(0, h.hp / h.maxHp);
    set('hpf', hpf.toFixed(3), () => { E.hpI.style.width = hpf * 100 + '%'; E.hpB.style.width = hpf * 100 + '%'; });
    rot('hp', hpState(hpf));
    const bf = h.barrierMax > 0 ? h.barrier / h.barrierMax : 0;
    set('bar', (h.barrier / h.maxHp).toFixed(3), (v) => { E.hpU.style.width = Math.min(100, v * 100) + '%'; });
    set('shf', bf.toFixed(2), (v) => { E.shield.classList.toggle('hidden', !(+v > 0)); E.shieldI.style.width = v * 100 + '%'; });
    // energia
    set('en', Math.floor(h.energy) + ' / ' + h.maxEnergy, (v) => { E.enV.textContent = v; });
    const ef = Math.max(0, h.energy / h.maxEnergy);
    set('enf', ef.toFixed(3), (v) => { E.enI.style.width = v * 100 + '%'; E.en.classList.toggle('low', v < 0.2); });
    rot('en', enState(ef));
    // temperatura: valor + rótulo (fria/normal/alta/crítica) + faixa de calor no atributo data-b
    const T = h.temp, bid = h.band.id || 'normal';
    set('tp', Math.round(T) + ' °C', (v) => { E.tpV.textContent = v; });
    set('tpb', bid, (v) => { E.tp.dataset.b = v; });
    rot('tp', tpState(T, bid));
    const tf = Math.min(1, Math.max(0, (T - 20) / 120));
    set('tpf', tf.toFixed(3), () => { E.tpI.style.width = tf * 100 + '%'; });
    // pressão (segmentos do kit) e condição das peças
    const P = Math.round(h.pressure);
    set('pr', P, (v) => { E.prI.style.width = Math.ceil(v / 10) * 10 + '%'; E.prV.textContent = v + '%'; });
    rot('pr', prState(P));
    set('stb', Math.min(100, Math.round(100 - (a.balance || 0))), (v) => { E.estab.style.width = Math.max(0, v) + '%'; E.estab.parentNode.parentNode.classList.toggle('low', v < 45); });
    for (const g of PART_GROUPS) { const c = h.condition[g]; const b = c <= 0 ? 'desativada' : c <= 25 ? 'falhas' : c <= 50 ? 'reduzida' : c <= 75 ? 'desgaste' : 'normal'; set('pt' + g, b, (v) => { E.parts[g].dataset.b = v; E.parts[g].title = `${PART_LABELS[g]}: ${Math.round(c)}%`; }); }
    // armas
    const wsl = E.wslotEls || [];
    h.weapons.forEach((w, i) => { const s = wsl[i]; if (!s) return; set('wa' + i, i === h.wi, (v) => s.classList.toggle('on', v)); set('wc' + i, w.cd.toFixed(2), (v) => { s.querySelector('.cd').style.width = (1 - +v) * 100 + '%'; s.querySelector('.cd').style.opacity = +v > 0 ? 1 : 0; }); });
    // cargas por arma (preservadas na troca) e estado de recarga no encaixe
    h.weapons.forEach((w, i) => { const s = wsl[i]; if (!s || w.max == null) return; set('am' + i, w.reloadPhase ? '↻' : w.ammo + '', (v) => { const e = s.querySelector('.am'); if (e) { e.textContent = v; e.classList.toggle('zero', v === '0'); } }); });
    const wk = h.weapons[h.wi] ? h.weapons[h.wi].kind : 'melee';
    // ATAQUE vira RECARREGAR quando a arma está sem cargas; mostra o progresso da recarga
    const cw = h.weapons[h.wi];
    // oportunidade de contra-ataque (defesa perfeita): prioridade sobre RECARREGAR; apagado se indisponível
    const ct = h.counter;
    const rlSt = ct ? (ct.ok ? 'c1' : 'c0') : h.reload != null ? 'r' + Math.round(h.reload * 40) : cw && cw.max != null && cw.ammo <= 0 ? 'e' : '';
    set('atkRl', rlSt, (v) => {
      const e = this.C.atk.querySelector('.rl'), isC = !!v && v[0] === 'c';
      this.C.atk.classList.toggle('reload', !!v && !isC); this.C.atk.classList.toggle('counter', isC); this.C.atk.classList.toggle('cdim', v === 'c0');
      e.querySelector('b').textContent = isC ? 'CONTRA-ATAQUE' : v ? 'RECARREGAR' : '';
      e.querySelector('u').style.width = v && v[0] === 'r' ? (+v.slice(1) / 40 * 100) + '%' : '0%';
    });
    set('atkIcon', wk, (v) => { this.C.atk.querySelector('.wico').innerHTML = v === 'melee' ? '' : weaponIcon(v); });
    // ataque: estados do kit (normal / pressionado / bloqueado)
    const atkSt = h.booting || h.dead || h.swapping || (a.shutdown && true) ? 'atk_bloq' : this.C.atk.classList.contains('down') ? 'atk_press' : 'atk_normal';
    set('atkSt', atkSt, (v) => { this.C.atk.style.setProperty('--img', `url(${UI(v)})`); this.C.atk.classList.toggle('blocked', v === 'atk_bloq'); });
    set('swapOff', h.swapping, (v) => { E.swap.classList.toggle('off', v); this.C.swap.classList.toggle('off', v); });
    // habilidade
    const ab = h.ability;
    set('abcd', (ab.cd * 100).toFixed(0), (v) => this.C.ab.querySelector('.ring').style.setProperty('--cd', v + '%'));
    set('abr', ab.ready, (v) => { this.C.ab.classList.toggle('ready', v); this.C.ab.classList.toggle('off', !v && !ab.window); });
    set('abch', ab.window > 0 ? ab.charges : -1, (v) => { this.C.ab.querySelector('.chg').innerHTML = v > 0 ? '<i></i>'.repeat(v) : ''; });
    set('abs', ab.cost + ' UE', (v) => { this.C.ab.querySelector('.sub').textContent = v; });
    // interação contextual: indisponível sem alvo
    set('int', h.interact || '', (v) => { this.C.int.classList.toggle('off', !v); this.C.int.querySelector('.sub').textContent = v; });
    set('fin', !!h.finish, (v) => this.C.int.classList.toggle('fin', v));
    set('dash', h.dashReady, (v) => this.C.dash.classList.toggle('off', !v));
    set('def', h.defending, (v) => this.C.def.classList.toggle('down', v));
    set('aim', !!a.S.aiming, (v) => this.C.aim.classList.toggle('down', v));
    set('lock', !!h.lock, (v) => this.C.lock.classList.toggle('down', v));
    // mira central (armas de distância) e carga do canhão
    const ranged = wk !== 'melee' && wk !== 'unarmed';
    set('cross', ranged ? (a.S.aiming ? 2 : 1) : 0, (v) => { E.cross.classList.toggle('on', v > 0); E.cross.style.opacity = v === 2 ? 0.95 : v === 1 ? 0.35 : 0; });
    set('chg', ((h.charge || 0) * 100).toFixed(0), (v) => E.cross.querySelector('.chg').style.setProperty('--c', v + '%'));
    // retícula de travamento
    const lk = h.lock && h.lock.target;
    if (lk && lk.alive !== false) {
      const p = this._proj(lk.lockPoint || lk.center, ctx.camera);
      E.ret.classList.toggle('hidden', !p.vis); E.ret.classList.toggle('acq', h.lock.acq < 1);
      if (p.vis) { E.ret.style.left = p.x + 'px'; E.ret.style.top = p.y + 'px'; }
    } else E.ret.classList.add('hidden');
    // rótulo do objeto interativo (FINALIZAR tem prioridade e aparece sobre o alvo)
    if (a.finishTarget) {
      const lp = a.finishTarget.lockPoint || a.finishTarget.center;
      const p = this._proj(this._v.copy(lp).setY(lp.y + 0.75), ctx.camera);
      E.ilabel.classList.toggle('hidden', !p.vis); E.ilabel.classList.add('fin'); if (p.vis) { E.ilabel.style.left = p.x + 'px'; E.ilabel.style.top = p.y + 'px'; E.ilabel.textContent = (this.touch ? '' : '[F] ') + 'FINALIZAR'; }
    } else if (a.interactTarget && a.interactTarget.handPoint) {
      E.ilabel.classList.remove('fin');
      const p = this._proj(this._v.copy(a.interactTarget.handPoint).setY(a.interactTarget.handPoint.y + 0.6), ctx.camera);
      E.ilabel.classList.toggle('hidden', !p.vis); if (p.vis) { E.ilabel.style.left = p.x + 'px'; E.ilabel.style.top = p.y + 'px'; E.ilabel.textContent = (this.touch ? '' : '[F] ') + a.interactTarget.label; }
    } else E.ilabel.classList.add('hidden');
    // chefe
    if (ctx.boss) {
      const b = ctx.boss; E.boss.classList.remove('hidden');
      set('bn', b.name, (v) => (E.boss.querySelector('.bn').textContent = v));
      const f = Math.max(0, b.hp / b.maxHp);
      set('bf', f.toFixed(3), () => { E.boss.querySelector('.bb i').style.width = f * 100 + '%'; E.boss.querySelector('.bb b').style.width = f * 100 + '%'; });
      set('bp', b.phaseLabel || '', (v) => (E.boss.querySelector('.ph').textContent = v));
      if (!L.bmk && b.phaseMarks) { L.bmk = 1; for (const m of b.phaseMarks) { const k = el('i', 'mk'); k.style.left = m * 100 + '%'; E.boss.querySelector('.bb').appendChild(k); } }
    } else E.boss.classList.add('hidden');
    this._enemyBars(ctx);
    // aviso de inicialização
    set('boot', h.booting ? (a.boot && a.boot.phase) || '' : '', (v) => { E.boot.classList.toggle('hidden', !v); E.boot.textContent = v ? 'INICIALIZAÇÃO · ' + v.toUpperCase() : ''; });
    // estados persistentes
    this._state('crit', h.critical, 'PROTEÇÃO CRÍTICA · AÇÕES DE CARGA BLOQUEADAS');
    this._state('sup', !h.critical && bid === 'superaquecimento', 'SUPERAQUECIMENTO · POTÊNCIA LIMITADA');
    this._state('pres', h.pressure <= 0.5, 'PRESSÃO ZERADA · ESFORÇO PESADO BLOQUEADO');
    this._state('lowe', h.energy < h.maxEnergy * 0.12 && !h.dead, 'ENERGIA BAIXA', 'info');
    this._tickWarns(dt);
    this._tickDmg(dt);
    if ((this.t * 30 | 0) !== L.rt) { L.rt = this.t * 30 | 0; this._radar(ctx); }
    if (this.settings.showFps) { this._fa = (this._fa || 0) * 0.95 + dt * 0.05; set('fps', Math.round(1 / Math.max(1e-3, this._fa)), (v) => (E.fps.textContent = v + ' FPS')); }
  }
  _proj(p, cam) {
    const v = this._v.copy(p).project(cam);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, vis: v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }
  _enemyBars(ctx) {
    const seen = new Set();
    for (const e of ctx.combat.entities) {
      if (e === ctx.actor || e.isBoss || !e.alive || !e.maxHp) continue;
      const show = e.hp < e.maxHp || (ctx.actor.lock && ctx.actor.lock === e);
      if (!show) continue;
      const top = this._v.copy(e.lockPoint || e.center); top.y += (e.barOffset || 0.9);
      const p = this._proj(top, ctx.camera); if (!p.vis) continue;
      let b = this.ebarMap.get(e);
      if (!b) { b = el('div', 'ebar', `${ICON.skull}<div class="b"><i></i></div>`); this.E.ebars.appendChild(b); this.ebarMap.set(e, b); }
      b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; b.querySelector('i').style.width = Math.max(0, e.hp / e.maxHp) * 100 + '%';
      seen.add(e);
    }
    for (const [e, b] of this.ebarMap) if (!seen.has(e)) { b.remove(); this.ebarMap.delete(e); }
  }
  // radar: gira com a câmera, norte marcado, inimigos em vermelho, objetivos em dourado
  _radar(ctx) {
    const g = this.rctx, W = 240, R = 112, cam = ctx.camYaw ?? 0, a = ctx.actor, range = 45;
    g.clearRect(0, 0, W, W);
    g.save(); g.translate(W / 2, W / 2);
    const grd = g.createRadialGradient(0, 0, 10, 0, 0, R); grd.addColorStop(0, 'rgba(40,70,40,.55)'); grd.addColorStop(1, 'rgba(10,20,12,.85)'); g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(242,177,52,.25)'; g.lineWidth = 1.5; for (const r of [R * 0.33, R * 0.66]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke();
    // mundo -> radar: a direção para onde a câmera olha aponta para cima
    const c = Math.cos(cam), s = Math.sin(cam);
    const toR = (x, z) => { const dx = x - a.S.pos.x, dz = z - a.S.pos.z; const fx = dx * s + dz * c, rx = -(dx * c - dz * s); return [rx / range * R, -fx / range * R]; };
    // norte (+Z do mundo = norte)
    const [nx, ny] = toR(a.S.pos.x, a.S.pos.z + range * 0.9); const nl = Math.hypot(nx, ny) || 1;
    g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx / nl * (R - 14), ny / nl * (R - 14));
    for (const it of ctx.interactables || []) { const [x, y] = toR(it.pos.x, it.pos.z); if (Math.hypot(x, y) < R - 6) { g.fillStyle = '#f2b134'; g.fillRect(x - 4, y - 4, 8, 8); } }
    // objetivos: losango dourado (alvo da missão ativa) e anel dourado (próxima zona), presos à borda se longe
    for (const m of ctx.objMarks || []) {
      let [x, y] = toR(m.x, m.z); const d = Math.hypot(x, y);
      if (d > R - 10) { x = x / d * (R - 10); y = y / d * (R - 10); }
      g.save(); g.translate(x, y); g.shadowColor = '#ffc040'; g.shadowBlur = 8;
      if (m.kind === 'zone') { g.strokeStyle = '#ffc040'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.stroke(); }
      else { g.fillStyle = '#ffd050'; g.rotate(Math.PI / 4); g.fillRect(-5.5, -5.5, 11, 11); }
      g.restore();
    }
    let alert = false;
    for (const e of ctx.combat.entities) {
      if (e === a || !e.alive || e.team === a.team) continue;
      let [x, y] = toR(e.feet ? e.feet.x : e.center.x, e.feet ? e.feet.z : e.center.z); const d = Math.hypot(x, y);
      if (d > R - 8) { x = x / d * (R - 8); y = y / d * (R - 8); if (e.isBoss) alert = true; }
      g.fillStyle = '#ff3030'; g.shadowColor = '#ff2020'; g.shadowBlur = 8; g.beginPath(); g.arc(x, y, e.isBoss ? 9 : 5.5, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      if (e.threat) alert = true;
    }
    // jogador: seta na direção do corpo
    const ay = a.S.yaw - cam; g.rotate(-ay);
    g.fillStyle = '#ffb020'; g.shadowColor = '#ffb020'; g.shadowBlur = 10; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill();
    g.restore();
    if (alert !== this.last.ra) { this.last.ra = alert; this.E.radarAlert.classList.toggle('on', alert); }
  }
  // ===== eventos =====
  warn(id, text, kind = '', dur = 1.6) {
    let w = this.warnMap.get(id);
    if (!w) { const ic = WARN_ICO.find(([re]) => re.test(id)); w = { el: el('div', 'warn ' + kind, `${ic ? `<img src="${ICO(ic[1])}" alt="">` : ICON.warn}<span></span>`), t: 0, kind }; this.E.warns.appendChild(w.el); this.warnMap.set(id, w); while (this.warnMap.size > 3) { const [k0, w0] = this.warnMap.entries().next().value; w0.el.remove(); this.warnMap.delete(k0); } }
    if (w.kind !== kind) { w.kind = kind; w.el.className = 'warn ' + kind; }   // mesmo aviso pode mudar de alerta para concluído
    w.el.querySelector('span').textContent = text; w.t = dur; w.persist = false;
  }
  _state(id, on, text, kind) { const w = this.warnMap.get(id); if (on) { this.warn(id, text, kind, 0.3); this.warnMap.get(id).persist = true; } else if (w && w.persist) w.t = 0; }
  _tickWarns(dt) { for (const [k, w] of this.warnMap) { if (!w.persist) w.t -= dt; else w.persist = false; if (w.t <= 0) { w.el.remove(); this.warnMap.delete(k); } } }
  damage(pos, text, cls, camera) {
    const p = this._proj(pos, camera); if (!p.vis) return;
    let d = this.dmgPool.find((x) => x.t <= 0);
    if (!d) { if (this.dmgPool.length > 40) return; d = { el: el('div', 'dmg'), t: 0 }; this.E.dmg.appendChild(d.el); this.dmgPool.push(d); }
    d.el.className = 'dmg ' + (cls || ''); d.el.textContent = text; d.x = p.x + (Math.random() - 0.5) * 24; d.y = p.y; d.t = 0.9; d.el.style.display = '';
  }
  _tickDmg(dt) { for (const d of this.dmgPool) { if (d.t <= 0) continue; d.t -= dt; d.y -= dt * 60; d.el.style.left = d.x + 'px'; d.el.style.top = d.y + 'px'; d.el.style.opacity = Math.min(1, d.t * 2.5); if (d.t <= 0) d.el.style.display = 'none'; } }
  hurtFlash(k = 1) { if (this.settings.reduceFlash) k *= 0.4; this.E.vig.style.opacity = Math.min(1, k); this.E.vig.classList.add('on'); clearTimeout(this._vt); this._vt = setTimeout(() => this.E.vig.classList.remove('on'), 90); }
  denied(what) {
    const T = { energia: 'ENERGIA INSUFICIENTE', calor: 'TEMPERATURA ALTA · AÇÃO BLOQUEADA', pressao: 'PRESSÃO INSUFICIENTE', recarga: 'HABILIDADE EM RECARGA', alvo: 'NENHUM ALVO NO ALCANCE', linha: 'SEM LINHA DE TIRO' };
    this.warn('d_' + what, T[what] || what.toUpperCase(), what === 'recarga' || what === 'alvo' ? 'info' : '', 1.2);
  }
}
