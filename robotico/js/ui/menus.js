// Menus: título, hangar (chassis/núcleo/armas/módulos), configurações, pausa, manutenção, equipamento,
// resultados e registro de ativos. Tudo em DOM sobre o canvas 3D (o hangar mostra o robô ao fundo).
import { ICON, weaponIcon } from './icons.js';
import { CHASSIS, ATTR_LABELS, derive, attrSum } from '../data/chassis.js';
import { CORES, CORE_BY_ID, WEAPONS, WEAPON_BY_ID, MODULES, MODULE_BY_ID, MODULE_BUDGET, validateModules } from '../data/equipment.js';
import { REGISTRY } from '../core/registry.js';
import { PART_GROUPS, PART_LABELS } from '../game/systems.js';
import { UI, ICO, PORTRAIT } from './kit.js';
// ícones da telemetria do resultado (Folha 19) por rótulo
const STAT_ICO = { 'Tempo': 'mapa/radar_scanner', 'Defesas perfeitas': 'combate/defesa', 'Contra-ataques': 'combate/ataque', 'Finalizações': 'combate/interagir', 'Dano causado': 'atrib/forca_impacto', 'Dano recebido': 'estado/alerta_dano_critico', 'Drones abatidos': 'mapa/radar_inimigo', 'Alvos derrubados': 'mapa/mapa_objetivo', 'Integridade do Titã': 'mapa/radar_chefe_tita', 'Fase alcançada': 'mapa/mapa_zona_combate', 'Acertos em pontos fracos': 'combate/mira', 'Desestabilizações': 'atrib/estabilidade', 'Superaquecimentos': 'estado/alerta_superaquecimento' };

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// definição da tela de configurações (chave do save -> controle)
const SETTINGS_TABS = [
  ['GRÁFICOS', [
    ['quality', 'Qualidade', 'seg', [['auto', 'Auto'], ['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto'], ['ultra', 'Ultra']]],
    ['resScale', 'Escala de resolução', 'range', [0.5, 1.5, 0.05], (v) => Math.round(v * 100) + '%'],
    ['fps', 'Taxa de quadros', 'seg', [[60, '60'], [30, '30']]],
    ['shadows', 'Sombras', 'tog'], ['bloom', 'Brilho (bloom)', 'tog'], ['haze', 'Distorção de calor', 'tog'], ['aa', 'Antisserrilhado', 'tog'], ['grass', 'Grama', 'tog'],
    ['particles', 'Partículas', 'range', [0.2, 1.5, 0.1], (v) => Math.round(v * 100) + '%'],
  ]],
  ['CONTROLES', [
    ['sensitivity', 'Sensibilidade da câmera', 'range', [0.3, 2.5, 0.05], (v) => v.toFixed(2)],
    ['invertY', 'Inverter eixo vertical', 'tog'], ['aimAssist', 'Assistência de mira', 'tog'], ['parryAssist', 'Janela ampliada da defesa perfeita (solo)', 'tog'],
    ['dashGesture', 'Dash por gesto (segurar no centro e empurrar)', 'tog'], ['dashButton', 'Botão de dash', 'tog'], ['haptics', 'Vibração ao tocar', 'tog'],
    ['buttonScale', 'Tamanho dos botões', 'range', [0.7, 1.4, 0.05], (v) => Math.round(v * 100) + '%'],
    ['buttonOpacity', 'Opacidade dos botões', 'range', [0.35, 1, 0.05], (v) => Math.round(v * 100) + '%'],
    ['hudScale', 'Escala do HUD', 'range', [0.7, 1.3, 0.05], (v) => Math.round(v * 100) + '%'],
    ['_layout', 'Posição dos controles de toque', 'layout'],
  ]],
  ['CÂMERA', [
    ['camDistance', 'Distância', 'range', [0.7, 1.5, 0.05], (v) => Math.round(v * 100) + '%'],
    ['fov', 'Campo de visão', 'range', [50, 80, 1], (v) => v + '°'],
    ['shake', 'Tremor de câmera', 'range', [0, 1, 0.05], (v) => Math.round(v * 100) + '%'],
    ['camFollow', 'Câmera acompanha o movimento', 'tog'],
    ['cineCam', 'Câmera cinematográfica nas finalizações (aproximação)', 'tog'],
  ]],
  ['ÁUDIO', [
    ['master', 'Volume geral', 'range', [0, 1, 0.05], (v) => Math.round(v * 100) + '%'],
    ['sfx', 'Efeitos', 'range', [0, 1, 0.05], (v) => Math.round(v * 100) + '%'],
    ['machine', 'Máquina (servos, ventilação)', 'range', [0, 1, 0.05], (v) => Math.round(v * 100) + '%'],
    ['ui', 'Interface', 'range', [0, 1, 0.05], (v) => Math.round(v * 100) + '%'],
  ]],
  ['ACESSIBILIDADE', [
    ['reduceFlash', 'Reduzir clarões', 'tog'], ['showFps', 'Mostrar FPS', 'tog'],
    ['_note', 'A temperatura sempre mostra valor e texto de alerta (não depende só da cor).', 'note'],
  ]],
  ['DADOS', [
    ['_note2', 'Salvos neste aparelho: equipamento (chassis, núcleo, ordem das armas, módulos), configurações e progresso. Tudo é validado ao carregar; valores inválidos voltam ao padrão.', 'note'],
    ['hitboxes', 'Mostrar caixas de colisão das peças (depuração)', 'tog'],
    ['_reset', 'Apagar dados salvos', 'reset'],
  ]],
];

export class Menus {
  constructor(root, game) {
    this.root = root; this.g = game; this.stack = []; this.cur = null;
  }
  _sfx(k = 'click') { this.g.audio && this.g.audio.ui(k); }
  _open(el, { full = false } = {}) {
    this.close();
    this.cur = el; el.classList.add('menu'); if (full) el.classList.add('full');
    this.root.appendChild(el);
    const first = el.querySelector('.mbtn:not([disabled]), .sbtn, button');
    if (first && !this.g.isTouch) first.focus({ preventScroll: true });
    return el;
  }
  close() { if (this.cur) { this.cur.remove(); this.cur = null; } }
  get open() { return !!this.cur; }

  // ===== título =====
  title() {
    const g = this.g, p = g.save.progress;
    const el = h(`<div><div class="title">
      <h1>ROBÓTICO</h1><p class="sub">COMBATE DE MÁQUINAS ARTICULADAS</p>
      <button class="mbtn pri" data-a="train">TREINAMENTO<small>Arena com alvos e drones sentinela</small></button>
      <button class="mbtn" data-a="boss" ${g.bossAvailable ? '' : 'disabled'}>BATALHA · TITÃ INVOKAR<small>${g.bossAvailable ? `Vitórias ${p.wins} · Derrotas ${p.losses}${p.bestTime ? ' · Melhor ' + fmtTime(p.bestTime) : ''}` : 'Em desenvolvimento'}</small></button>
      <button class="mbtn" data-a="hangar">HANGAR<small>Chassis, núcleo, armas e módulos</small></button>
      <button class="mbtn" data-a="settings">CONFIGURAÇÕES</button>
      <button class="mbtn" data-a="credits">REFERÊNCIAS E CRÉDITOS</button>
    </div></div>`);
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this._sfx();
      if (a === 'train') g.startMode('training'); else if (a === 'boss') g.startMode('boss');
      else if (a === 'hangar') this.hangar(); else if (a === 'settings') this.settings(() => this.title()); else if (a === 'credits') this.credits();
    });
    this._open(el); g.setMenuCamera('title');
  }

  // ===== hangar =====
  hangar(back = () => this.title(), opts = {}) {
    const g = this.g; let L = JSON.parse(JSON.stringify(g.save.loadout));
    const el = h(`<div><div class="panel"><div class="phead"><button class="iconbtn" data-a="back">${ICON.back}</button><h2>${opts.station ? 'ESTAÇÃO · CONFIGURAÇÃO' : 'HANGAR'}</h2></div><div class="pbody"><div class="hangar">
      <div class="hcol hl"></div><div class="hmid"></div><div class="hcol hr"></div></div></div>
      <div class="btnrow"><span class="note hs"></span><span style="flex:1"></span><button class="sbtn pri" data-a="ok">${opts.station ? 'APLICAR E REINICIAR' : 'CONFIRMAR'}</button></div></div></div>`);
    el.querySelector('.panel').style.background = 'linear-gradient(90deg, rgba(16,20,30,.94) 0 30%, rgba(16,20,30,.25) 30% 68%, rgba(16,20,30,.94) 68%)';
    const hl = el.querySelector('.hl'), hr = el.querySelector('.hr');
    const render = () => {
      const ch = CHASSIS.find((c) => c.id === L.chassis), D = derive(ch);
      hl.innerHTML = `<h3>CHASSIS</h3>${CHASSIS.map((c) => `<button class="card ${c.id === L.chassis ? 'on' : ''} ${c.model ? '' : 'lock'}" data-ch="${c.id}" ${c.model ? '' : 'disabled'}><img class="pt" src="${PORTRAIT(c.id)}" alt="" loading="lazy"><div><div class="t">${c.order.toString().padStart(2, '0')} ${c.name}</div><div class="d">${c.model ? esc(c.trait) : 'Modelo dedicado após concluir todo o conteúdo do guia'}</div></div></button>`).join('')}
        <button class="card lock" disabled><img class="pt" src="${PORTRAIT('vindicator')}" alt="" loading="lazy"><div><div class="t">09 VINDICATOR</div><div class="d">Retrato recebido; chassi não consta no guia — aguardando definição</div></div></button>
        <h3>ATRIBUTOS · SOMA ${attrSum(ch)}</h3>${ch.attrs.map((v, i) => `<div class="attr"><span>${ATTR_LABELS[i]}</span><div class="b"><i style="width:${v * 10}%"></i></div><b>${v}</b></div>`).join('')}
        <h3>DERIVADOS</h3><div class="stats"><span>Integridade</span><b>${D.hp} HP</b><span>Energia</span><b>${D.energy} UE</b><span>Corrida</span><b>${D.runSpeed} m/s</b><span>Passadas</span><b>${D.stepsPerSec}/s</b><span>Massa</span><b>${ch.mass} kg</b><span>Recuperação</span><b>${D.recovery} s</b></div>
        <p class="note">${esc(ch.body)} ${esc(ch.move)}</p>`;
      const mods = validateModules(L.modules), used = mods.points;
      hr.innerHTML = `<h3>NÚCLEO</h3>${CORES.map((c) => `<button class="card ${c.id === L.core ? 'on' : ''}" data-core="${c.id}"><img class="ci" src="${UI('nuc_' + c.id)}" alt=""><div><div class="t" style="color:${hex(c.color2)}">${c.name} · ${esc(c.ability.name)}</div><div class="d">${esc(c.abilityText)}</div><div class="d">Passiva ${esc(c.passive.name)}: ${esc(c.passive.text)}</div></div></button>`).join('')}
        <h3>ARMAS · ORDEM DOS ENCAIXES</h3><div class="wsel">${L.weapons.map((id, i) => { const w = WEAPON_BY_ID[id]; return `<button class="card" data-ws="${i}" title="Toque para trocar a posição">${weaponIcon(w.kind)}<div class="t">${i + 1}</div><div class="d">${esc(w.name)}</div></button>`; }).join('')}</div>
        <p class="note">Toque em um encaixe para movê-lo para a posição 1 (arma inicial).</p>
        <h3>MÓDULOS · ${used}/${MODULE_BUDGET.points} PONTOS · ${mods.modules.length}/${MODULE_BUDGET.max}</h3><div class="budget">${Array.from({ length: MODULE_BUDGET.points }, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('')}</div>
        ${MODULES.map((m) => { const on = L.modules.includes(m.id); const can = on || (used + m.cost <= MODULE_BUDGET.points && L.modules.length < MODULE_BUDGET.max); return `<button class="card ${on ? 'on' : ''} ${can ? '' : 'lock'}" data-mod="${m.id}"><div><div class="t">${esc(m.name)}</div><div class="d">${esc(m.text)}</div></div><span class="cost">${m.cost} pt</span></button>`; }).join('')}`;
      el.querySelector('.hs').textContent = `${ch.name} · ${CORE_BY_ID[L.core].name} · ${L.weapons.map((w) => WEAPON_BY_ID[w].name).join(' / ')}`;
    };
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.a === 'back') { this._sfx(); g.previewLoadout(g.save.loadout); back(); return; }
      if (t.dataset.a === 'ok') { this._sfx('confirm'); g.setLoadout(L, opts); if (!opts.station) back(); return; }
      if (t.dataset.ch && !t.disabled) { L.chassis = t.dataset.ch; }
      else if (t.dataset.core) { L.core = t.dataset.core; g.previewLoadout(L); }
      else if (t.dataset.ws) { const i = +t.dataset.ws; if (i > 0) { const w = L.weapons.splice(i, 1)[0]; L.weapons.unshift(w); } }
      else if (t.dataset.mod) {
        const id = t.dataset.mod, on = L.modules.includes(id);
        if (on) L.modules = L.modules.filter((m) => m !== id);
        else { const next = [...L.modules, id]; const v = validateModules(next); if (v.valid) L.modules = next; else { this._sfx('deny'); return; } }
      } else return;
      this._sfx(); render();
    });
    render(); this._open(el); g.setMenuCamera('hangar');
  }

  // ===== configurações =====
  settings(back, tab = 0) {
    const g = this.g, S = g.settings;
    const el = h(`<div><div class="panel narrow" style="width:min(640px,94vw);height:min(560px,94vh)"><div class="phead"><button class="iconbtn" data-a="back">${ICON.back}</button><h2>CONFIGURAÇÕES</h2></div>
      <div class="tabs">${SETTINGS_TABS.map(([n], i) => `<button class="tab ${i === tab ? 'on' : ''}" data-tab="${i}">${n}</button>`).join('')}</div><div class="pbody"></div></div></div>`);
    const body = el.querySelector('.pbody');
    const render = () => {
      const [, rows] = SETTINGS_TABS[tab];
      body.innerHTML = rows.map(([k, label, type, arg, fmt]) => {
        if (type === 'note') return `<p class="note">${esc(label)}</p>`;
        if (type === 'layout') return `<div class="row"><label>${esc(label)}</label><button class="sbtn" data-a="edit">EDITAR</button><button class="sbtn" data-a="relayout">PADRÃO</button></div>`;
        if (type === 'reset') return `<div class="row"><label>${esc(label)}</label><button class="sbtn" data-a="reset">APAGAR</button></div>`;
        const v = S[k];
        if (type === 'tog') return `<div class="row"><label>${esc(label)}</label><button class="tog ${v ? 'on' : ''}" data-k="${k}" role="switch" aria-checked="${!!v}"></button></div>`;
        if (type === 'seg') return `<div class="row"><label>${esc(label)}</label><div class="seg">${arg.map(([val, t]) => `<button class="${v === val ? 'on' : ''}" data-k="${k}" data-v="${val}">${t}</button>`).join('')}</div></div>`;
        return `<div class="row"><label>${esc(label)}</label><input type="range" min="${arg[0]}" max="${arg[1]}" step="${arg[2]}" value="${v}" data-k="${k}"><span class="val">${fmt(+v)}</span></div>`;
      }).join('');
    };
    const commit = () => g.applySettings();
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.a === 'back') { this._sfx(); back(); return; }
      if (t.dataset.tab) { tab = +t.dataset.tab; el.querySelectorAll('.tab').forEach((b, i) => b.classList.toggle('on', i === tab)); render(); this._sfx(); return; }
      if (t.dataset.a === 'edit') { this._sfx(); this.editLayout(() => this.settings(back, tab)); return; }
      if (t.dataset.a === 'relayout') { g.touch.resetLayout(); this._sfx('confirm'); return; }
      if (t.dataset.a === 'reset') { if (confirm('Apagar equipamento, configurações e progresso salvos?')) { g.resetSave(); this._sfx('confirm'); render(); } return; }
      const k = t.dataset.k; if (!k) return;
      if (t.classList.contains('tog')) S[k] = !S[k];
      else if (t.dataset.v != null) { const raw = t.dataset.v; S[k] = typeof S[k] === 'number' ? +raw : raw; }
      this._sfx(); render(); commit();
    });
    el.addEventListener('input', (e) => { const t = e.target; if (t.dataset.k) { S[t.dataset.k] = +t.value; t.nextElementSibling.textContent = SETTINGS_TABS[tab][1].find((r) => r[0] === t.dataset.k)[4](+t.value); commit(); } });
    render(); this._open(el, { full: g.mode === 'title' ? false : true });
  }
  editLayout(back) {
    const g = this.g; this.close();
    g.hud.show(true); g.hud.setTouch(true); g.touch.setEditing(true);
    const bar = h(`<div class="editbar ia"><span class="note" style="align-self:center">Arraste os botões para reposicionar</span><button class="sbtn" data-a="def">PADRÃO</button><button class="sbtn pri" data-a="ok">CONCLUIR</button></div>`);
    g.hud.root.appendChild(bar);
    bar.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'def') g.touch.resetLayout();
      if (a === 'ok') { bar.remove(); g.touch.setEditing(false); g.hud.setTouch(g.isTouch); if (g.mode === 'title') g.hud.show(false); g.applySettings(); back(); }
    });
  }

  // ===== pausa =====
  pause() {
    const g = this.g;
    const el = h(`<div><div class="title" style="padding-top:calc(14vh + var(--st))"><h1 style="font-size:clamp(34px,6vw,64px)">PAUSA</h1><p class="sub">${g.mode === 'boss' ? 'BATALHA · TITÃ INVOKAR' : 'TREINAMENTO'}</p>
      <div class="pausebox"><button class="mbtn pri" data-a="resume">${ICON.play || '▶'} CONTINUAR</button>
      <button class="mbtn" data-a="restart"><img src="${ICO('combate/troca_arma')}" alt=""> REINICIAR</button>
      <button class="mbtn" data-a="settings"><img src="${ICO('nav/ajustes')}" alt=""> AJUSTES</button>
      <button class="mbtn danger" data-a="quit"><img src="${ICO('nav/voltar')}" alt=""> SAIR</button><p class="note">SISTEMA DE PAUSA // MECHA-SYS-16</p></div></div></div>`);
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this._sfx();
      if (a === 'resume') g.resume(); else if (a === 'settings') this.settings(() => this.pause()); else if (a === 'restart') g.startMode(g.mode); else if (a === 'quit') g.quitToTitle();
    });
    this._open(el, { full: true });
  }
  // ===== equipamento (mochila) =====
  backpack() {
    const g = this.g, a = g.player, L = g.save.loadout, c = a.sys.condition;
    const el = h(`<div><div class="panel narrow" style="width:min(560px,94vw)"><div class="phead"><button class="iconbtn" data-a="close">${ICON.close}</button><h2>EQUIPAMENTO</h2></div><div class="pbody">
      <div class="stats"><span>Chassis</span><b>${a.ch.name}</b><span>Núcleo</span><b>${CORE_BY_ID[L.core].name} · ${esc(CORE_BY_ID[L.core].ability.name)}</b><span>Armas</span><b>${L.weapons.map((w) => WEAPON_BY_ID[w].name).join(' / ')}</b><span>Módulos</span><b>${L.modules.map((m) => MODULE_BY_ID[m].name).join(', ') || '—'}</b><span>Massa total</span><b>${Math.round(a.mass)} kg</b></div>
      <h3 style="font-size:12px;letter-spacing:.2em;color:var(--gold2)">CONDIÇÃO DAS PEÇAS</h3>
      ${PART_GROUPS.map((p) => `<div class="cond"><span>${PART_LABELS[p]}</span><div class="b"><i style="width:${c[p]}%;background:${condColor(c[p])}"></i></div><b>${Math.round(c[p])}%</b></div>`).join('')}
      <p class="note">Peças são reparadas nas estações de manutenção (fora de combate). O módulo de manutenção restaura lentamente, sem recuperar componentes destruídos.</p>
      </div></div></div>`);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a="close"]')) { this._sfx(); g.resume(); } });
    this._open(el, { full: true });
  }
  // ===== estação de manutenção: abrir placas, remover, instalar, soldar, testar, reiniciar =====
  maintenance(actor) {
    const g = this.g, c = actor.sys.condition;
    const STEPS = ['Abrir placas', 'Remover peças danificadas', 'Instalar componentes', 'Soldar e vedar', 'Testar circuitos', 'Reiniciar sistemas'];
    const el = h(`<div><div class="panel narrow" style="width:min(600px,94vw)"><div class="phead"><button class="iconbtn" data-a="close">${ICON.close}</button>${ICON.wrench.replace('<svg', '<svg style="width:26px;height:26px;color:var(--gold)"')}<h2>MANUTENÇÃO</h2></div><div class="pbody">
      ${PART_GROUPS.map((p) => `<div class="cond"><span>${PART_LABELS[p]}</span><div class="b"><i data-p="${p}" style="width:${c[p]}%;background:${condColor(c[p])}"></i></div><b data-v="${p}">${Math.round(c[p])}%</b></div>`).join('')}
      <div class="steps" style="margin-top:12px">${STEPS.map((s, i) => `<div class="step" data-s="${i}">${i + 1}. ${s}<div class="pb"><i style="width:0"></i></div></div>`).join('')}</div>
      <p class="note">O reparo restaura todas as peças (inclusive destruídas), recarrega energia e pressão e reinicia o robô (núcleo → circuitos → sensores → pressão → postura).</p>
      </div><div class="btnrow"><button class="sbtn" data-a="config">CONFIGURAR MÓDULOS</button><span style="flex:1"></span><button class="sbtn pri" data-a="go">INICIAR MANUTENÇÃO</button></div></div></div>`);
    let running = false;
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a || running) return; this._sfx();
      if (a === 'close') g.resume();
      else if (a === 'config') this.hangar(() => this.maintenance(actor), { station: true });
      else if (a === 'go') {
        running = true; el.querySelector('[data-a="go"]').disabled = true;
        let i = 0, t = 0; const start = { ...c };
        const tick = () => {
          if (!this.cur || this.cur !== el) return;
          t += 1 / 60; const k = Math.min(1, t / 0.55);
          const st = el.querySelector(`[data-s="${i}"]`); st.classList.add('on'); st.querySelector('i').style.width = k * 100 + '%';
          if (i === 3) for (const p of PART_GROUPS) { const v = start[p] + (100 - start[p]) * k; el.querySelector(`[data-p="${p}"]`).style.width = v + '%'; el.querySelector(`[data-p="${p}"]`).style.background = condColor(v); el.querySelector(`[data-v="${p}"]`).textContent = Math.round(v) + '%'; }
          if (k >= 1) { st.classList.remove('on'); st.classList.add('done'); g.audio && g.audio.click(null, 1600 + i * 200, 0.3); i++; t = 0; if (i >= STEPS.length) { g.repairPlayer(); setTimeout(() => g.resume(), 350); return; } }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    });
    this._open(el, { full: true });
  }
  // ===== resultados =====
  results(r) {
    const g = this.g;
    const el = h(`<div><div class="results ${r.win ? 'win' : 'lose'}"><div class="rbanner"><h1>${r.win ? 'VITÓRIA' : 'ROBÔ DESATIVADO'}</h1>${r.grade ? `<div class="grade"><small>DESEMPENHO</small><b>${esc(r.grade)}</b></div>` : ''}<p class="sub">${esc(r.title || '')}</p></div>
      <div class="rpanel"><h3>RESUMO DA TELEMETRIA</h3><small>SISTEMA DE COMBATE // REGISTRO DE DADOS</small>
      <div class="tele">${(r.stats || []).map(([k, v]) => `<div class="trow">${STAT_ICO[k] ? `<img src="${ICO(STAT_ICO[k])}" alt="">` : '<i></i>'}<span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <div class="rbtns"><button class="mbtn" data-a="again">REVANCHE</button><button class="mbtn pri" data-a="hangar">HANGAR</button><button class="mbtn" data-a="quit">MENU PRINCIPAL</button></div></div></div></div>`);
    el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; this._sfx(); if (a === 'again') g.startMode(g.mode); else if (a === 'hangar') { g.quitToTitle(true); this.hangar(); } else g.quitToTitle(); });
    this._open(el, { full: true });
  }
  // ===== registro de referências (não trocar arte aprovada silenciosamente) =====
  credits() {
    const el = h(`<div><div class="panel"><div class="phead"><button class="iconbtn" data-a="back">${ICON.back}</button><h2>REFERÊNCIAS E CRÉDITOS</h2></div><div class="pbody">
      <p class="note">Folhas de referência enviadas pelo usuário e registradas com versão. Itens “provisório” usam geometria/arte provisória identificada como tal, aguardando referência.</p>
      ${REGISTRY.map((r) => `<div class="row" style="align-items:flex-start"><div style="flex:1"><div style="font-weight:800">${esc(r.title)} <span style="color:${r.status === 'referencia' ? 'var(--green)' : r.status === 'obsoleta' ? '#7d8590' : 'var(--gold2)'};font-size:11px;letter-spacing:.1em">${r.status === 'referencia' ? 'REFERÊNCIA v' + r.version : r.status === 'obsoleta' ? 'OBSOLETA' : 'PROVISÓRIO'}</span></div><div class="note">${esc(r.file || 'sem arquivo')} · ${esc(r.approved)}${r.gaps && r.gaps.length ? ' · faltam: ' + esc(r.gaps.join(', ')) : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div></div>`).join('')}
      <p class="note">Motor gráfico: Three.js r170 (licença MIT). Física, animação procedural, áudio e efeitos: código próprio do projeto.</p>
      </div></div></div>`);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a="back"]')) { this._sfx(); this.title(); } });
    this._open(el);
  }
}
export const condColor = (v) => (v <= 0 ? '#555' : v <= 25 ? '#ff4020' : v <= 50 ? '#ffa020' : v <= 75 ? '#d8e04a' : '#3cff8a');
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
