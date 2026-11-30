// OVERDRIVE — HUD: velocímetro digital com arco de RPM, marcha, nitro segmentado, posição/voltas/tempos,
// minimapa rotativo, classificação, painel de drift e alertas curtos. Atualização a ~30 Hz (dados medidos).
import { clamp } from '../physics/math.js';

const $ = (id) => document.getElementById(id);
export function fmtTime(t) {
  if (!isFinite(t) || t == null) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

const MODE_COLORS = { atlas: '#1aa3c4', grandal: '#c9883f', kaze: '#00d9ff', corvara: '#ff3a42', aurex: '#e3c77a', tempest: '#2e95ff', desordem: '#b45cff', navor: '#1e5bff', rotek: '#9b5cff', borevan: '#8fd3f0', mordrak: '#ff6a1f', westforge: '#d0213c', veltrix: '#c9d0d8', rhevon: '#ff3048', solvane: '#f0a83a', nordvex: '#12d9f2', elytron: '#6ef51a', terravox: '#cfa74e', luminor: '#ffe11a' };

export class HUD {
  constructor() {
    this.el = $('hud');
    this.g = $('gauge').getContext('2d');
    this.mm = $('minimap').getContext('2d');
    this.nitroBars = [...$('h-nitro').children];
    this.alertT = 0; this.acc = 0; this.countT = 0;
    this.fpsAcc = 0; this.fpsN = 0;
  }
  show(on) { this.el.classList.toggle('hidden', !on); }

  setTrack(track) {
    // pré-computa a polilinha do minimapa
    const pts = [];
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (let i = 0; i < track.N; i += 4) { pts.push([track.px[i], track.pz[i]]); minx = Math.min(minx, track.px[i]); maxx = Math.max(maxx, track.px[i]); minz = Math.min(minz, track.pz[i]); maxz = Math.max(maxz, track.pz[i]); }
    this.mmPts = pts; this.mmC = [(minx + maxx) / 2, (minz + maxz) / 2];
    this.mmScale = 200 / Math.max(maxx - minx, maxz - minz);
  }

  alert(text, cls = '', dur = 1.6) {
    const a = $('h-alert'); a.textContent = text; a.className = 'hud-alert ' + cls; a.style.opacity = 1; this.alertT = dur;
  }
  count(n) {
    const c = $('h-count');
    c.textContent = n; c.className = 'hud-count' + (n === 'VAI!' ? ' go' : ''); c.style.opacity = 1; this.countT = n === 'VAI!' ? 0.9 : 0.95;
  }

  update(dt, session, fps) {
    this.alertT -= dt; if (this.alertT < 0) $('h-alert').style.opacity = 0;
    this.countT -= dt; if (this.countT < 0) $('h-count').style.opacity = 0;
    this.acc += dt;
    this.drawGauge(session.player.v);
    if (this.acc < 1 / 30) return;
    this.acc = 0;
    const p = session.player, v = p.v;
    const order = session.positions();
    const pos = order.indexOf(p) + 1;
    const mode = session.mode;
    $('h-pos').textContent = pos; $('h-postotal').textContent = '/' + order.length;
    $('h-pos').parentElement.style.display = order.length > 1 ? '' : 'none';
    const lapsTotal = mode === 'free' ? '∞' : session.laps;
    $('h-lap').textContent = `${Math.max(1, Math.min(p.lap, session.laps))}/${lapsTotal}`;
    const lapT = session.state === 'countdown' ? 0 : session.time - p.lapStart;
    $('h-time').textContent = fmtTime(p.lap >= 1 ? lapT : 0);
    $('h-best').textContent = isFinite(p.bestLap) ? 'MELHOR ' + fmtTime(p.bestLap) : (session.recordLap ? 'RECORDE ' + fmtTime(session.recordLap) : '');
    // delta contra a melhor volta (por setores)
    const d = $('h-delta');
    if (this.deltaT > 0) { this.deltaT -= 1 / 30; } else d.textContent = '';
    // classificação
    const st = $('h-standings');
    if (order.length > 1) {
      st.innerHTML = order.slice(0, 6).map((c, i) => `<li class="${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><span>${c.name}</span><span>${i === 0 ? '' : gapText(order[0], c, session)}</span></li>`).join('');
    } else st.innerHTML = '';
    // modo da fabricante: ícone, estado, tempo/recarga e reserva térmica
    this.updateMode(v);
    // nitro
    const segs = Math.round(v.nitro * 10);
    this.nitroBars.forEach((b, i) => b.classList.toggle('on', i < segs));
    $('h-nitro').classList.toggle('active', v.nitroActive);
    $('h-nitro').classList.toggle('dual', !!v.rt.nitro.dual); // nitro duplo CELESTE: reserva única mostrada em dois cilindros
    // drift
    const dr = session.drift;
    const show = dr.active || dr.chain > 0 || mode === 'drift';
    $('h-drift').classList.toggle('on', show);
    $('d-pend').textContent = dr.pending.toLocaleString('pt-BR');
    $('d-mult').textContent = '×' + dr.mult.toFixed(1);
    $('d-cont').style.width = (dr.continuity * 100).toFixed(0) + '%';
    $('d-angle').textContent = Math.round(dr.angle) + '°';
    $('d-total').textContent = dr.total.toLocaleString('pt-BR');
    this.drawMinimap(session);
    // fps
    if (fps !== undefined) $('h-fps').textContent = fps;
  }

  showDelta(dt) {
    const d = $('h-delta');
    d.textContent = (dt > 0 ? '+' : '−') + Math.abs(dt).toFixed(3);
    d.className = 'delta num ' + (dt > 0 ? 'pos' : 'neg');
    this.deltaT = 3;
  }

  drawGauge(v) {
    const g = this.g, W = 320, cx = 160, cy = 170, R = 128;
    g.clearRect(0, 0, W, W);
    const rt = v.rt, e = rt.engine;
    const rpmMax = Math.ceil(e.limiter / 1000) * 1000;
    const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
    const ang = (r) => a0 + (a1 - a0) * clamp(r / rpmMax, 0, 1);
    // fundo
    g.lineWidth = 16; g.lineCap = 'butt';
    g.strokeStyle = 'rgba(9,12,18,.65)'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
    g.strokeStyle = 'rgba(255,70,89,.35)'; g.beginPath(); g.arc(cx, cy, R, ang(e.redline), a1); g.stroke();
    // marcas
    g.lineWidth = 2; g.font = 'italic 700 15px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let r = 0; r <= rpmMax; r += 1000) {
      const a = ang(r);
      g.strokeStyle = r >= e.redline ? '#FF4659' : 'rgba(243,246,250,.6)';
      g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); g.lineTo(cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8)); g.stroke();
      g.fillStyle = 'rgba(243,246,250,.75)'; g.fillText(String(r / 1000), cx + Math.cos(a) * (R - 28), cy + Math.sin(a) * (R - 28));
    }
    // arco de rpm com cor progressiva
    const rpm = v.engine.rpm;
    const frac = rpm / e.redline;
    const col = frac > 0.97 ? '#FF4659' : frac > 0.85 ? '#FFB547' : '#00D9FF';
    g.lineWidth = 12; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 12;
    g.beginPath(); g.arc(cx, cy, R, a0, ang(rpm)); g.stroke(); g.shadowBlur = 0;
    // indicador de troca (pisca discretamente)
    if (frac > 0.95 && (performance.now() / 90 | 0) % 2) { g.fillStyle = '#FF4659'; g.beginPath(); g.arc(cx, cy - R + 36, 6, 0, 7); g.fill(); }
    // velocidade
    const kmh = Math.round(Math.abs(v.speedFwd) * 3.6);
    g.fillStyle = '#F3F6FA'; g.font = '900 72px system-ui, Arial'; g.fillText(String(kmh), cx, cy + 4);
    g.font = 'italic 700 15px Arial'; g.fillStyle = '#A9B5C5'; g.fillText('KM/H', cx, cy + 46);
    // marcha
    const gear = v.gear === -1 ? 'R' : v.gear === 0 ? 'N' : String(v.gear);
    g.font = 'italic 900 34px Arial'; g.fillStyle = v.shiftT > 0 ? '#FFB547' : '#F3F6FA'; g.fillText(gear, cx, cy + 86);
    // turbo
    if (rt.engine.turbo) {
      const bf = clamp(v.engine.boost / rt.engine.turbo.maxBoost, 0, 1);
      g.lineWidth = 5; g.strokeStyle = 'rgba(168,120,255,.25)'; g.beginPath(); g.arc(cx, cy, R - 46, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      g.strokeStyle = '#A878FF'; g.beginPath(); g.arc(cx, cy, R - 46, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * bf)); g.stroke();
    }
  }

  drawMinimap(session) {
    const g = this.mm, S = 220, c = S / 2;
    g.clearRect(0, 0, S, S);
    if (!this.mmPts) return;
    const p = session.player.v;
    const heading = Math.atan2(p.fwd.x, p.fwd.z);
    const sc = this.mmScale * 0.95;
    g.save();
    g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.clip();
    const h = session.settings.minimapRotate === false ? 0 : heading;
    const ch = Math.cos(h), sh = Math.sin(h);
    // frente do carro para cima; direita do piloto para a direita (vista de cima, y para o observador)
    const tx = (x, z) => { const dx = (x - p.pos.x) * sc * 1.6, dz = (z - p.pos.z) * sc * 1.6; return [c - dx * ch + dz * sh, c - (dx * sh + dz * ch)]; };
    g.lineWidth = 7; g.strokeStyle = 'rgba(243,246,250,.22)'; g.lineJoin = 'round';
    g.beginPath(); this.mmPts.forEach(([x, z], i) => { const [a, b] = tx(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,217,255,.55)'; g.stroke();
    for (const car of session.cars) {
      const [a, b] = tx(car.v.pos.x, car.v.pos.z);
      g.fillStyle = car.isPlayer ? '#00D9FF' : '#FF6533';
      g.beginPath(); g.arc(a, b, car.isPlayer ? 6 : 4.5, 0, 7); g.fill();
    }
    g.restore();
  }

  modeFlash(on) {
    const el = $('h-mode'); if (!el) return;
    el.classList.remove('flash', 'flash-off'); void el.offsetWidth; el.classList.add(on ? 'flash' : 'flash-off');
  }

  updateMode(v) {
    const m = v.rt.mode, st = v.mode, el = $('h-mode');
    if (!el) return;
    const key = m.id + st.state;
    if (this._modeKey !== key) {
      this._modeKey = key;
      el.dataset.state = st.state;
      el.style.setProperty('--mc', MODE_COLORS[m.brand] || '#00d9ff');
      $('h-mode-name').textContent = m.name || '—';
      $('h-mode-ic').src = `assets/icons/${m.icon || 'engine'}.png`;
    }
    const label = { unavailable: 'Indisponível', ready: 'Pronto · M', active: 'Ativo', recovery: 'Recarregando', blocked: 'Bloqueado' }[st.state];
    const t = st.state === 'active' || st.state === 'recovery' ? ` ${Math.ceil(st.t)} s` : '';
    const txt = st.state === 'unavailable' || st.state === 'blocked' ? (st.reason || label) : label + t;
    if (this._modeTxt !== txt) { this._modeTxt = txt; $('h-mode-st').textContent = txt; }
    $('h-mode-bar').style.transform = `scaleX(${v.modeCharge().toFixed(3)})`;
    $('h-mode-heat').style.transform = `scaleX(${Math.min(1, st.heat).toFixed(3)})`;
    el.classList.toggle('hot', st.heat > 0.7);
    // controle de drift eletrônico (Storm Balance TEMPEST / Hunter Traction): acende enquanto segura o ângulo
    const dc = $('h-dc'); if (dc) { const on = !!v.driftCtl; if (dc.hidden === on) dc.hidden = !on; }
    // CELESTE: tração atual (transição), posição da asa, reserva do Lamento e bônus ativo
    const te = $('h-tech');
    if (te && v.pul) {
      // PULSAR: duas barras de nitro independentes, carga do Burst, temperatura dos dois motores e estabilizadores
      const p = v.pul, bar = (x) => '▮'.repeat(Math.round(x * 5)) + '▯'.repeat(5 - Math.round(x * 5));
      const ns = p.active ? (p.active === 'S' ? ' · NITRO SINC' : p.active === 'F' ? ' · NITRO D' : ' · NITRO T') : '';
      const t = `N-D ${bar(p.nitroF)} N-T ${bar(p.nitroR)}${ns} · BURST ${p.burstT > 0 ? 'ATIVO' : Math.floor(p.burst * 100) + '%'} · MOTORES ${Math.round(p.temp[0])}/${Math.round(p.temp[1])}°C${p.stab > 0.5 ? ' · ESTAB.' : ''}`;
      if (te.hidden) te.hidden = false;
      if (this._techTxt !== t) { this._techTxt = t; te.textContent = t; }
    } else if (te) {
      if (!v.cel) { if (!te.hidden) te.hidden = true; }
      else {
        const c = v.cel, kind = v.rt.celeste.kind;
        let t = `TRAÇÃO ${v.driveSel}${Math.abs(v.split - (v.driveSel === 'FWD' ? 1 : v.driveSel === 'RWD' ? 0 : v.rt.celeste.awdFront)) > 0.02 ? '…' : ''} · ASA ${Math.round(v.wingAngle || 0)}°`;
        if (kind === 'golden') t += ` · PROTEÇÃO ${Math.round(c.prot * 100)}%`;
        if (kind === 'underworld') t += c.discharge > 0 ? ` · LAMENTO ${c.discharge.toFixed(1)} s` : ` · LAMENTO ${((20000 - c.dist) / 1000).toFixed(1)} km`;
        if (kind === 'black') t += c.cleaveCd > 0 ? ` · CLEAVER ${Math.ceil(c.cleaveCd)} s` : ' · CLEAVER PRONTO';
        if (c.boost > 0) t += ` · +${Math.round(c.boost * 100)}%`;
        if (te.hidden) te.hidden = false;
        if (this._techTxt !== t) { this._techTxt = t; te.textContent = t; }
      }
    }
  }
}

function gapText(leader, c, session) {
  const d = leader.progress - c.progress;
  const sp = Math.max(10, c.v.speed);
  return '+' + (d / sp).toFixed(1) + 's';

}
