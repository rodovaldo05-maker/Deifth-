// OVERDRIVE — Rally Chaos: menu (regras, carro, equipamento, dificuldade), HUD de combate e tela final.
// HUD: velocímetro do jogo + vida/blindagem/zonas, armas (munição, recarga, calor), placar, combo, cronômetro,
// minimapa (adversários detectados, suprimentos, evento), feed de destruições, retículo discreto, indicador de dano
// direcional, marcadores de inimigos, pontos flutuantes agrupados e avisos (evento, chefe, limite do mapa).
import * as THREE from 'three';
import { CHAOS_MODES } from './session.js';
import { WEAPONS, PRIMARY, SECONDARY, validLoadout } from './weapons.js';
import { CAT_NAMES } from './score.js';
import { HALF } from './arena.js';
import { CAR_BY_ID } from '../data/cars.js';
import { toast } from '../ui/ui.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; };
const ZN = { front: 'Frente', rear: 'Traseira', left: 'Lado esq.', right: 'Lado dir.', wheels: 'Rodas', engine: 'Motor' };

export class ChaosUI {
  constructor(app) { this.app = app; this.hud = null; this.markers = []; this.dmgFx = []; }

  // ---------------- menu ----------------
  renderSetup() {
    const app = this.app, s = app.save, L = s.chaos || (s.chaos = { mode: 'ffa', duration: 300, count: 0, difficulty: 1, loadout: ['mg', 'emp'], events: true, car: s.selected });
    const lite = !!app.settings.lite, mobile = matchMedia('(pointer: coarse)').matches;
    const defCount = lite ? 8 : mobile ? 12 : 24;
    if (!L.count) L.count = defCount;
    const owned = Object.keys(s.owned);
    if (!s.owned[L.car]) L.car = s.selected;
    const el = $('#chaos-body');
    // duas modalidades de conexão: OFFLINE (você contra a IA, sem internet) e ONLINE (próxima etapa)
    const net = L.net || 'offline';
    const tabs = `<div class="chaos-tabs"><button class="ctab ${net === 'offline' ? 'on' : ''}" data-net="offline"><b>OFFLINE</b><small>Você contra a IA · sem internet</small></button><button class="ctab ${net === 'online' ? 'on' : ''}" data-net="online"><b>ONLINE</b><small>Contra amigos · sala por código</small></button></div>`;
    if (net === 'online') {
      el.innerHTML = tabs + this.onlineHtml(L);
      el.querySelectorAll('[data-net]').forEach((b) => b.addEventListener('click', () => { L.net = b.dataset.net; app.persist(); this.renderSetup(); }));
      this.wireOnline(L);
      return;
    }
    const chip = (name, val, cur, label) => `<button class="chip ${String(val) === String(cur) ? 'on' : ''}" data-k="${name}" data-v="${val}">${esc(label)}</button>`;
    const wstat = (id) => { const w = WEAPONS[id]; return w.kind === 'emp' ? `sem dano · −20 % potência/assist. por ${w.dur} s · alcance ${w.range} · recarga ${w.reload} s` : w.kind === 'mine' ? `dano ${w.dmg} · ${w.cap} minas · duram ${w.life} s · recarga ${w.reload} s` : `dano ${w.dmg} · ${w.rate}/s · alcance ${w.range} · ${w.cap} tiros · recarga ${w.reload} s · ${w.kg} kg`; };
    const opt = (list, cur) => list.map((id) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(WEAPONS[id].name)} (${WEAPONS[id].slot === 'heavy' ? 'pesada' : WEAPONS[id].slot === 'util' ? 'utilitário' : 'leve'})</option>`).join('');
    const ok = validLoadout(L.loadout[0], L.loadout[1]);
    el.innerHTML = tabs + `
      <div class="chaos-grid">
        <div class="cg-col">
          <div class="group-title">Modalidade</div>
          <div class="chips">${Object.values(CHAOS_MODES).map((m) => chip('mode', m.id, L.mode, m.name)).join('')}</div>
          <p class="muted small">${esc(CHAOS_MODES[L.mode].desc)}</p>
          <div class="group-title">Duração</div>
          <div class="chips">${[[300, '5 min'], [600, '10 min'], [900, '15 min'], [0, 'Sem limite']].map(([v, n]) => chip('duration', v, L.mode === 'free' ? 0 : L.duration, n)).join('')}</div>
          <div class="group-title">Veículos na partida ${L.mode === 'teams' ? '(equipes: 8)' : ''}</div>
          <div class="chips">${[8, 12, 16, 24, 32].map((v) => chip('count', v, L.count, v)).join('')}</div>
          <p class="muted small">Sugestão para este aparelho: ${defCount}. Mais veículos pesam no celular.</p>
          <div class="group-title">Dificuldade da IA</div>
          <div class="chips">${['Fácil', 'Normal', 'Difícil', 'Lenda'].map((n, i) => chip('difficulty', i, L.difficulty, n)).join('')}</div>
          <label class="toggle"><span>Música dinâmica (cresce com o combo e o perigo)</span><input type="checkbox" id="ch-music" ${L.music !== false ? 'checked' : ''}></label>
          <label class="toggle"><span>Eventos (zona, caça ao líder, tempestade, corrida, comboio)</span><input type="checkbox" id="ch-events" ${L.events ? 'checked' : ''}></label>
        </div>
        <div class="cg-col">
          <div class="group-title">Carro</div>
          <select id="ch-car">${owned.map((id) => { const c = CAR_BY_ID[id]; return c ? `<option value="${id}" ${id === L.car ? 'selected' : ''}>${esc(c.maker + ' ' + c.name)}</option>` : ''; }).join('')}</select>
          <div class="group-title">Equipamento (fictício) — dois leves, ou um pesado + um utilitário</div>
          <label class="wsel">Arma principal <select id="ch-w1">${opt(PRIMARY, L.loadout[0])}</select></label>
          <p class="muted small">${esc(wstat(L.loadout[0]))}</p>
          <label class="wsel">Secundária <select id="ch-w2">${opt(SECONDARY, L.loadout[1])}</select></label>
          <p class="muted small">${esc(wstat(L.loadout[1]))}</p>
          ${ok ? '' : '<p class="err">Combinação inválida: duas armas pesadas ou a mesma arma duas vezes.</p>'}
          <div class="group-title">Controles</div>
          <p class="muted small">PC: WASD, Espaço freio de mão, mouse mira, botão esquerdo (ou F) dispara, direito (ou G) secundária, R recarrega, Tab troca o alvo, Shift nitro, Backspace desatola. Controle: RB dispara, LB secundária, direcional ↓ recarrega, → troca alvo. Celular: botões FOGO, SEC e ALVO à direita; mira assistida.</p>
        </div>
      </div>
      <div class="row ch-gobar"><span class="spacer"></span><button class="btn action xl" id="ch-go" ${ok ? '' : 'disabled'}>Entrar no Território do Caos »</button></div>`;
    el.querySelectorAll('[data-net]').forEach((b) => b.addEventListener('click', () => { L.net = b.dataset.net; app.persist(); this.renderSetup(); }));
    el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.k; L[k] = k === 'mode' ? b.dataset.v : +b.dataset.v; if (k === 'mode' && L.mode === 'free') L.duration = 0; else if (k === 'mode' && !L.duration) L.duration = 300; app.persist(); this.renderSetup(); }));
    $('#ch-events').onchange = (e) => { L.events = e.target.checked; app.persist(); };
    $('#ch-music').onchange = (e) => { L.music = e.target.checked; app.persist(); };
    $('#ch-car').onchange = (e) => { L.car = e.target.value; app.persist(); app.showCar?.(L.car); };
    $('#ch-w1').onchange = (e) => { L.loadout[0] = e.target.value; app.persist(); this.renderSetup(); };
    $('#ch-w2').onchange = (e) => { L.loadout[1] = e.target.value; app.persist(); this.renderSetup(); };
    $('#ch-go').onclick = () => app.startChaos({ ...L, loadout: [...L.loadout] });
  }

  // ---------------- online (sala por código) ----------------
  // regras, carro e armas vêm da aba OFFLINE; o anfitrião decide as regras da sala; cada um usa o próprio carro/armas
  onlineHtml(L) {
    const app = this.app, N = app.chaosNet, name = (app.save.profile.name || 'PILOTO').toUpperCase();
    const carName = (id) => { const c = CAR_BY_ID[id]; return c ? `${c.maker} ${c.name}` : id; };
    const wName = (lo) => (lo || []).map((id) => WEAPONS[id]?.name || id).join(' + ');
    const rules = (o) => `${esc(CHAOS_MODES[o.mode]?.name || o.mode)} · ${o.mode === 'free' || !o.duration ? 'sem limite' : fmt(o.duration)} · ${o.count} veículos · IA ${['fácil', 'normal', 'difícil', 'lenda'][o.difficulty] || 'normal'}${o.events ? ' · eventos' : ''}`;
    const mine = `<p class="muted small">Você entra com <b>${esc(carName(L.car))}</b> · ${esc(wName(L.loadout))}. Troque carro, armas e regras na aba OFFLINE.</p>`;
    const list = (players) => `<ul class="ch-players">${(players || []).map((p) => `<li><b>${esc(p.name)}</b>${p.pid === 'h' ? ' <small>(anfitrião)</small>' : ''}<span>${esc(carName(p.car))}${p.loadout ? ' · ' + esc(wName(p.loadout)) : ''}</span></li>`).join('')}</ul>`;
    if (!N) return `<div class="chaos-online">
        <h2>Rally Chaos Online</h2>
        <p>Jogue com amigos na mesma arena, com as mesmas armas e regras. Quem cria a sala recebe um <b>código de 5 letras</b>; os amigos só digitam o código. As vagas que sobram são preenchidas pela IA.</p>
        <label class="ch-name">Seu nome <input id="cho-name" maxlength="14" value="${esc(name)}"></label>
        <p class="muted small">Regras da sala (se você criar): ${rules(L)}</p>${mine}
        <div class="ch-online-actions"><button class="btn primary xl" id="cho-host">Criar sala</button>
          <div class="ch-join"><input id="cho-code" class="net-code-in" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CÓDIGO"><button class="btn xl" id="cho-join">Entrar</button></div></div>
        <p class="muted small" id="cho-st"></p>
        <p class="muted small">Até 8 jogadores. O anfitrião processa a partida (IA, dano e pontos); cada um dirige o próprio carro no seu aparelho. Algumas redes 4G restritas podem não conectar — tente no mesmo Wi-Fi.</p></div>`;
    const info = N.lobbyInfo || {};
    if (N.role === 'host') return `<div class="chaos-online in-room">
        <div class="net-code-box"><small>CÓDIGO DA SALA</small><b class="net-code">${esc(N.room || '…')}</b>
          <div class="row"><button class="btn primary" id="cho-share">Enviar convite</button><button class="btn" id="cho-copy">Copiar código</button></div></div>
        <p class="muted small">Regras: ${rules(L)}</p>${mine}
        <div class="group-title">Jogadores (${N.players.length}/8)</div>${list(N.players)}
        <div class="row ch-gobar"><button class="btn" id="cho-leave">Fechar sala</button><span class="spacer"></span><button class="btn action xl" id="cho-start" ${N.connected() < 1 ? 'disabled' : ''}>${N.connected() < 1 ? 'Aguardando amigos…' : 'Iniciar partida »'}</button></div></div>`;
    return `<div class="chaos-online in-room">
        <div class="net-code-box"><small>SALA</small><b class="net-code">${esc(N.joinCode || '')}</b></div>
        ${info.chaos ? `<p class="muted small">Regras do anfitrião: ${rules(info)}</p>` : '<p class="err">Esta sala é de corrida (Amistoso), não de Rally Chaos. Peça o código certo ao anfitrião.</p>'}${mine}
        <div class="group-title">Jogadores (${N.players.length}/8)</div>${list(N.players)}
        <p class="muted" id="cho-st">${N.connected() ? 'Conectado! Aguardando o anfitrião iniciar a partida…' : 'Conexão encerrada.'}</p>
        <div class="row ch-gobar"><button class="btn" id="cho-leave">Sair da sala</button></div></div>`;
  }
  wireOnline(L) {
    const app = this.app, $$ = (s) => document.querySelector(s);
    const rerender = () => { if (document.getElementById('scr-chaos')?.classList.contains('active') && (app.save.chaos?.net === 'online')) this.renderSetup(); };
    const st = (t) => { const e = $$('#cho-st'); if (e) e.textContent = t; };
    const leave = () => { try { app.chaosNet?.close(); } catch { /* */ } app.chaosNet = null; this.renderSetup(); };
    const lobbyInfo = () => ({ chaos: true, mode: L.mode, duration: L.mode === 'free' ? 0 : L.duration, count: L.count, difficulty: L.difficulty, events: !!L.events });
    const me = () => ({ car: L.car, cfg: app.save.owned[L.car], loadout: [...L.loadout] });
    const listen = (N) => {
      N.on((m, from) => {
        if (app.chaosNet !== N) return;
        if (m.t === 'lobby') rerender();
        if (m.t === '_open') { if (N.role === 'host') { toast('Amigo entrou na sala!', 'ok'); app.audio?.ui?.('ok'); } else { const c = me(); N.send({ t: 'hello', name: N.name, ...c }); } rerender(); }
        if (m.t === '_close') { if (N.role === 'guest' && from === 'h') { toast('A sala foi fechada pelo anfitrião', 'warn'); if (!app.session) { app.chaosNet = null; rerender(); } } else rerender(); }
        if (m.t === 'cstart' && N.role === 'guest') {
          const mine = m.roster.find((r) => r.pid === N.pid);
          app.startChaos({ ...m.opts, car: mine?.car || L.car, loadout: mine?.lo || L.loadout, net: { role: 'guest', session: N, me: N.pid, roster: m.roster, name: N.name } });
        }
      });
    };
    const N = app.chaosNet;
    if (!N) {
      const nameOf = () => (($$('#cho-name')?.value || app.save.profile.name || 'PILOTO').toUpperCase().slice(0, 14));
      const code = $$('#cho-code'); code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
      $$('#cho-host').onclick = async () => {
        $$('#cho-host').disabled = true; st('Criando sala…');
        try {
          const { NetSession } = await import('../net/p2p.js');
          const net = new NetSession('host', nameOf()); app.chaosNet = net; listen(net);
          net.setHostPlayer(L.car, app.save.owned[L.car]); net.players[0].loadout = [...L.loadout];
          net.setLobby(lobbyInfo());
          await net.hostRoom(); this.renderSetup();
        } catch (e) { st(e.message); app.chaosNet?.close(); app.chaosNet = null; $$('#cho-host') && ($$('#cho-host').disabled = false); }
      };
      $$('#cho-join').onclick = async () => {
        const c = code.value; if (c.length < 5) { st('Digite as 5 letras do código'); return; }
        $$('#cho-join').disabled = true; st('Procurando a sala ' + c + '…');
        try {
          const { NetSession } = await import('../net/p2p.js');
          const net = new NetSession('guest', nameOf()); net.joinCode = c; app.chaosNet = net; listen(net);
          await net.joinRoom(c); this.renderSetup();
        } catch (e) { st(e.message); app.chaosNet?.close(); app.chaosNet = null; const b = $$('#cho-join'); if (b) b.disabled = false; }
      };
      return;
    }
    $$('#cho-leave').onclick = leave;
    if (N.role === 'host') {
      // regras/carro podem ter mudado na aba OFFLINE
      const p0 = N.players.find((p) => p.pid === 'h'); if (p0) { p0.car = L.car; p0.cfg = app.save.owned[L.car]; p0.loadout = [...L.loadout]; }
      N.lobbyInfo = lobbyInfo();
      const share = async () => {
        const txt = `Bora jogar Rally Chaos no OVERDRIVE! Abra o jogo › Rally Chaos › ONLINE e digite o código: ${N.room}`;
        try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
        navigator.clipboard?.writeText(txt).catch(() => {}); window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_system');
      };
      $$('#cho-share').onclick = share;
      $$('#cho-copy').onclick = () => { navigator.clipboard?.writeText(N.room).catch(() => {}); toast('Código copiado: ' + N.room, 'ok'); };
      $$('#cho-start').onclick = () => this.hostStart();
    }
  }
  // anfitrião: começa (ou recomeça) a partida com quem está na sala
  hostStart() {
    const app = this.app, N = app.chaosNet, L = app.save.chaos; if (!N || N.role !== 'host') return;
    if (N.connected() < 1) { toast('Ninguém na sala ainda', 'warn'); return; }
    N.lobbyInfo = { chaos: true, mode: L.mode, duration: L.mode === 'free' ? 0 : L.duration, count: L.count, difficulty: L.difficulty, events: !!L.events };
    const humans = N.players.filter((p) => p.pid !== 'h').slice(0, 7);
    app.startChaos({ ...L, loadout: [...L.loadout], net: { role: 'host', session: N, me: 'h', humans, name: N.name } });
  }

  // ---------------- HUD ----------------
  ensureHud() {
    if (this.hud) return this.hud;
    const h = document.createElement('section'); h.id = 'chaos-hud'; h.className = 'chaos-hud hidden';
    h.innerHTML = `
      <div class="ch-top"><b class="ch-time num">0:00</b><span class="ch-rank"></span><b class="ch-score num">0</b><span class="ch-mult"><i></i><em>×1</em></span></div>
      <div class="ch-life"><div class="ch-hp"><i></i><span class="num"></span></div><div class="ch-armor"></div><div class="ch-zones"></div><div class="ch-status"></div></div>
      <div class="ch-weap"></div>
      <canvas class="ch-map" width="180" height="180"></canvas>
      <ol class="ch-feed"></ol>
      <div class="ch-banner"></div>
      <div class="ch-float"></div>
      <div class="ch-ret"></div>
      <div class="ch-dmg"></div>
      <div class="ch-marks"></div>
      <div class="ch-boss hidden"><span>CHEFE · COLOSSO</span><i><u></u></i></div>
      <div class="ch-dead hidden"></div>
      <div class="ch-region"></div>`;
    document.body.appendChild(h);
    this.hud = h; this.mapCtx = h.querySelector('.ch-map').getContext('2d');
    return h;
  }
  show(on) { this.ensureHud().classList.toggle('hidden', !on); }
  banner(text, cls = '', dur = 3) { const b = this.hud.querySelector('.ch-banner'); b.textContent = text; b.className = 'ch-banner on ' + cls; this.bannerT = dur; }
  hurtFx(dirx, dirz, v) { // indicador de dano direcional: ângulo da origem do golpe no referencial do jogador
    const lx = -(dirx * v.right.x + dirz * v.right.z), lz = -(dirx * v.fwd.x + dirz * v.fwd.z); // de onde veio (+x = esquerda)
    const ang = Math.atan2(-lx, lz) * 180 / Math.PI;
    const d = document.createElement('i'); d.style.setProperty('--a', ang.toFixed(0) + 'deg'); this.hud.querySelector('.ch-dmg').appendChild(d); setTimeout(() => d.remove(), 900);
  }
  hitmark() { const r = this.hud.querySelector('.ch-ret'); r.classList.remove('hit'); void r.offsetWidth; r.classList.add('hit'); }
  update(dt, S, camera) {
    const H = this.ensureHud(), P = S.player, v = P.v, sc = P.sc;
    this.bannerT = (this.bannerT || 0) - dt; if (this.bannerT <= 0) H.querySelector('.ch-banner').classList.remove('on');
    this.acc = (this.acc || 0) + dt;
    // marcadores, retículo e flutuantes: todo quadro; o resto a ~15 Hz
    this.updateMarkers(S, camera);
    if (this.acc < 1 / 15) return; this.acc = 0;
    const lim = S.duration > 0 && !S.modeDef.free ? S.duration : 0;
    H.querySelector('.ch-time').textContent = S.state === 'countdown' ? 'PRONTO' : lim ? fmt(lim - S.time) : fmt(S.time);
    const order = S.ranking(), pos = order.indexOf(P) + 1;
    const tw = S.modeDef.teams ? S.teamScores() : null;
    H.querySelector('.ch-rank').textContent = tw ? `EQUIPE ${tw[0].toLocaleString('pt-BR')} × ${tw[1].toLocaleString('pt-BR')}` : `${pos}º/${order.length}`;
    H.querySelector('.ch-score').textContent = sc.total.toLocaleString('pt-BR');
    const mm = H.querySelector('.ch-mult'); mm.querySelector('em').textContent = '×' + sc.mult.toFixed(2).replace(/\.?0+$/, '').replace('.', ','); mm.querySelector('i').style.width = (Math.max(0, 1 - sc.idle / 5) * 100).toFixed(0) + '%'; mm.classList.toggle('hot', sc.mult >= 3);
    // vida, blindagem, zonas
    const hp = Math.max(0, P.hp / P.maxHp);
    H.querySelector('.ch-hp i').style.width = (hp * 100).toFixed(1) + '%'; H.querySelector('.ch-hp').classList.toggle('low', hp < 0.3);
    H.querySelector('.ch-hp span').textContent = Math.ceil(Math.max(0, P.hp));
    H.querySelector('.ch-armor').textContent = `Blindagem ${Math.round(P.mit * 100)} %`;
    H.querySelector('.ch-zones').innerHTML = Object.entries(P.zones).map(([k, z]) => { const f = z / ({ front: 260, rear: 260, left: 240, right: 240, wheels: 220, engine: 260 }[k]); return `<span class="z ${f <= 0 ? 'dead' : f < 0.4 ? 'bad' : f < 0.75 ? 'mid' : ''}">${ZN[k]}</span>`; }).join('');
    const st = []; if (P.protectT > 0) st.push('PROTEGIDO'); if (P.empT > 0) st.push('EMP'); if (P.repairT > 0) st.push('REPARANDO'); if (S.drift.on) st.push(`DRIFT ${Math.round(S.drift.angle)}°`);
    H.querySelector('.ch-status').textContent = st.join(' · ');
    // armas
    H.querySelector('.ch-weap').innerHTML = P.weapons.map((w, k) => `<div class="w ${w.locked ? 'lock' : ''} ${w.reloadT > 0 ? 'rel' : ''}"><b>${k ? 'SEC' : 'PRI'} · ${esc(w.def.name)}</b><span class="num">${w.reloadT > 0 ? 'RECARREGANDO' : `${w.ammo}/${w.def.cap}`}</span><i class="heat"><u style="width:${(w.heat * 100).toFixed(0)}%"></u></i>${w.reloadT > 0 ? `<i class="rl"><u style="width:${((1 - w.reloadT / w.def.reload) * 100).toFixed(0)}%"></u></i>` : ''}</div>`).join('');
    // feed
    H.querySelector('.ch-feed').innerHTML = S.score.feed.filter((f) => S.time - f.t < 8).slice(0, 5).map((f) => `<li class="${f.me ? 'me' : ''}">${esc(f.text)}</li>`).join('');
    // flutuantes agrupados
    H.querySelector('.ch-float').innerHTML = S.score.floaters.filter((f) => S.time - f.t < 1.6).map((f) => `<span>+${f.pts.toLocaleString('pt-BR')} <small>${esc(CAT_NAMES[f.cat] || f.cat)}</small></span>`).join('');
    // chefe
    const boss = S.cars.find((c) => c.boss);
    H.querySelector('.ch-boss').classList.toggle('hidden', !boss || !boss.alive);
    if (boss) H.querySelector('.ch-boss u').style.width = (Math.max(0, boss.hp / boss.maxHp) * 100).toFixed(1) + '%';
    // morto: contagem para reaparecer
    const dead = H.querySelector('.ch-dead'); dead.classList.toggle('hidden', P.alive);
    if (!P.alive) dead.textContent = S.modeDef.respawn ? `DESTRUÍDO · reaparece em ${Math.max(0, P.respawnT).toFixed(1)} s` : 'ELIMINADO';
    // região: aviso discreto ao entrar numa nova
    const rg = S.arena.regionAt(v.pos.x, v.pos.z);
    if (rg !== this._region) { this._region = rg; const el = H.querySelector('.ch-region'); el.textContent = rg; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
    this.drawMap(S);
  }
  updateMarkers(S, camera) {
    const H = this.hud, P = S.player, box = H.querySelector('.ch-marks'), w = window.innerWidth, h = window.innerHeight, v3 = this._v || (this._v = new THREE.Vector3());
    // até 8 inimigos visíveis mais próximos (nome + vida); aliados em azul
    const list = S.cars.filter((c) => c !== P && c.alive).map((c) => ({ c, d: Math.hypot(c.v.pos.x - P.v.pos.x, c.v.pos.z - P.v.pos.z) })).filter((o) => o.d < 220).sort((a, b) => a.d - b.d).slice(0, 8);
    while (this.markers.length < list.length) { const m = document.createElement('div'); m.className = 'mk'; m.innerHTML = '<span></span><i><u></u></i>'; box.appendChild(m); this.markers.push(m); }
    this.markers.forEach((m, i) => {
      const o = list[i]; if (!o) { m.style.display = 'none'; return; }
      v3.set(o.c.model.root.position.x, o.c.model.root.position.y + 2.0, o.c.model.root.position.z).project(camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { m.style.display = 'none'; return; }
      m.style.display = ''; m.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(0)}px, ${((1 - v3.y) / 2 * h).toFixed(0)}px)`;
      const ally = S.allies(o.c, P);
      m.className = 'mk' + (ally ? ' ally' : '') + (o.c.boss ? ' boss' : '') + (o.c === P.curTarget || o.c === P.lockTarget ? ' tgt' : '') + (o.c.protectT > 0 ? ' prot' : '');
      m.querySelector('span').textContent = `${o.c.name} · ${Math.round(o.d)} m`;
      m.querySelector('u').style.width = (Math.max(0, o.c.hp / o.c.maxHp) * 100).toFixed(0) + '%';
    });
    // retículo: no alvo atual (mira assistida) ou no centro; discreto
    const r = H.querySelector('.ch-ret'), T = P.curTarget || P.lockTarget;
    if (T && T.alive) { v3.set(T.model.root.position.x, T.model.root.position.y + 0.6, T.model.root.position.z).project(camera); if (v3.z < 1) { r.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(0)}px, ${((1 - v3.y) / 2 * h).toFixed(0)}px)`; r.classList.add('lock'); return; } }
    r.classList.remove('lock'); r.style.transform = `translate(${(w / 2).toFixed(0)}px, ${(h * 0.46).toFixed(0)}px)`;
  }
  drawMap(S) {
    const g = this.mapCtx, W = 180, P = S.player.v, R = 600; // raio de 600 m ao redor do jogador
    g.clearRect(0, 0, W, W);
    g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(20,16,12,0.72)'; g.fillRect(0, 0, W, W);
    const yaw = Math.atan2(P.fwd.x, P.fwd.z);
    const tr = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z, c = Math.cos(-yaw), s = Math.sin(-yaw); const rx = dx * c - dz * s, rz = dx * s + dz * c; return [W / 2 - rx / R * (W / 2), W / 2 - rz / R * (W / 2)]; };
    // limite do mapa
    g.strokeStyle = 'rgba(255,90,60,.6)'; g.lineWidth = 2; g.beginPath(); for (const [x, z] of [[-HALF + 120, -HALF + 120], [HALF - 120, -HALF + 120], [HALF - 120, HALF - 120], [-HALF + 120, HALF - 120], [-HALF + 120, -HALF + 120]]) { const [a, b] = tr(x, z); g.lineTo(a, b); } g.stroke();
    // suprimentos
    for (const s of S.arena.supplies) { const [a, b] = tr(s.x, s.z); g.fillStyle = s.t > 0 ? 'rgba(120,120,120,.6)' : s.type === 'repair' ? '#2fbf6a' : '#ff8a2a'; g.fillRect(a - 4, b - 4, 8, 8); }
    // pontos de referência
    g.font = '600 9px sans-serif'; g.textAlign = 'center';
    for (const L of S.arena.landmarks) { const [a, b] = tr(L.x, L.z); if (a < -10 || a > W + 10 || b < -10 || b > W + 10) continue; g.fillStyle = 'rgba(255,210,150,.85)'; g.beginPath(); g.moveTo(a, b - 4); g.lineTo(a + 4, b + 3); g.lineTo(a - 4, b + 3); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(L.name, a, b + 12); }
    // evento
    if (S.event && S.event.warn <= 0 && (S.event.kind === 'zone' || S.event.kind === 'race')) { const [a, b] = tr(S.event.x, S.event.z); g.strokeStyle = '#ffc64a'; g.lineWidth = 2; g.beginPath(); g.arc(a, b, Math.max(5, S.event.r / R * (W / 2)), 0, 7); g.stroke(); }
    // adversários detectados (até 450 m ou que dispararam/está visível) e aliados
    for (const c of S.cars) {
      if (c === S.player || !c.alive) continue;
      const d = Math.hypot(c.v.pos.x - P.pos.x, c.v.pos.z - P.pos.z), ally = S.allies(c, S.player);
      if (!ally && d > 450 && !c.boss && !c.convoy && !(S.event?.kind === 'leader' && S.event.leader === c)) continue;
      const [a, b] = tr(c.v.pos.x, c.v.pos.z);
      g.fillStyle = c.boss ? '#ff5a1f' : c.convoy ? '#ffc64a' : ally ? '#29d8ff' : '#ff3b4a'; g.beginPath(); g.arc(a, b, c.boss || c.convoy ? 5 : 3.5, 0, 7); g.fill();
    }
    g.restore();
    // jogador
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2, W / 2 - 7); g.lineTo(W / 2 - 5, W / 2 + 5); g.lineTo(W / 2 + 5, W / 2 + 5); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.stroke();
  }

  // ---------------- tela final ----------------
  results(res, reward) {
    const rows = Object.entries(res.cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(CAT_NAMES[k] || k)}</td><td class="r num">${v.toLocaleString('pt-BR')}</td></tr>`).join('');
    const tbl = res.table.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td class="muted">${esc(r.car)}</td><td class="r num">${r.score.toLocaleString('pt-BR')}</td><td class="r">${r.kills}</td><td class="r">${r.deaths}</td></tr>`).join('');
    const head = res.teamScores ? (res.teamWon ? 'SUA EQUIPE VENCEU' : 'SUA EQUIPE PERDEU') + ` · ${res.teamScores[0].toLocaleString('pt-BR')} × ${res.teamScores[1].toLocaleString('pt-BR')}` : `${res.position}º de ${res.total}`;
    return `<div class="stagger">
      <h2>RALLY CHAOS · ${esc(res.modeName)}</h2>
      <div class="big">${head}</div>
      <p class="muted">${esc(res.reason || '')} · ${fmt(res.time)} de partida</p>
      <div class="kv" style="max-width:520px"><span>Pontos</span><b>${res.score.toLocaleString('pt-BR')}</b><span>Destruições</span><b>${res.kills}</b><span>Derrotas</span><b>${res.deaths}</b><span>Assistências</span><b>${res.assists}</b><span>Drift máximo</span><b>${res.driftMax}°</b><span>Distância</span><b>${(res.distance / 1000).toFixed(1).replace('.', ',')} km</b></div>
      <div class="chaos-res"><table class="tbl"><tr><th>Categoria</th><th class="r">Pontos</th></tr>${rows || '<tr><td colspan="2" class="muted">Nenhum ponto</td></tr>'}</table>
      <table class="tbl"><tr><th>#</th><th>Piloto</th><th>Carro</th><th class="r">Pontos</th><th class="r">Destr.</th><th class="r">Derr.</th></tr>${tbl}</table></div>
      <div class="reward">Recompensa: <b>R$ ${reward.credits.toLocaleString('pt-BR')}</b> · ${reward.xp} XP</div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" id="r-menu">Menu</button><button class="btn" id="r-chaos">Configurar</button><button class="btn primary" id="r-again">Jogar de novo</button></div></div>`;
  }
}
