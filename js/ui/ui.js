// OVERDRIVE — utilitários de interface: toasts, modal de confirmação, sliders com unidade, gráficos em canvas,
// navegação por teclado/gamepad com foco visível.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => 'R$ ' + Math.round(n).toLocaleString('pt-BR');

export function toast(text, kind = '', ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = text;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function confirmModal(title, text, okLabel = 'Confirmar', danger = false) {
  return new Promise((res) => {
    const m = $('#modal'), b = $('#modal-body');
    b.innerHTML = `<h2>${esc(title)}</h2><p>${text}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-r="0">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(okLabel)}</button></div>`;
    m.classList.remove('hidden');
    const done = (v) => { m.classList.add('hidden'); res(v); };
    b.querySelectorAll('[data-r]').forEach((x) => x.addEventListener('click', () => done(x.dataset.r === '1')));
    setTimeout(() => b.querySelector('[data-r="1"]').focus(), 30);
    m.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
  });
}

export function slider(p, value, onInput) {
  const wrap = document.createElement('div');
  wrap.className = 'slider' + (p.locked ? ' locked' : '');
  const dec = p.step < 0.01 ? 3 : p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0;
  const fmt = (v) => Number(v).toFixed(dec);
  wrap.innerHTML = `<label>${esc(p.label)}</label><span class="val num">${fmt(value)} ${esc(p.unit)}</span>
    <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${value}" ${p.locked ? 'disabled' : ''} aria-label="${esc(p.label)}">
    <div class="meta"><span>${fmt(p.min)}–${fmt(p.max)} ${esc(p.unit)}</span><span>Original: ${fmt(p.def)}${p.locked ? ' · requer kit' : ''}</span></div>
    ${p.desc ? `<div class="desc">${esc(p.desc)}</div>` : ''}`;
  const input = wrap.querySelector('input'), val = wrap.querySelector('.val');
  const upd = () => { const v = +input.value; val.textContent = `${fmt(v)} ${p.unit}`; val.classList.toggle('changed', Math.abs(v - p.def) > p.step / 2); };
  upd();
  input.addEventListener('input', () => { upd(); onInput(+input.value); });
  return wrap;
}

// gráfico de linhas simples: series = [{pts:[[x,y]], color, label, dash}]
export function lineChart(canvas, series, opts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 360, H = canvas.clientHeight || 200;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  const pad = { l: 40, r: 40, t: 14, b: 26 };
  let xmin = Infinity, xmax = -Infinity;
  for (const s of series) for (const [x] of s.pts) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); }
  const axes = {};
  for (const s of series) { const ax = s.axis || 'l'; axes[ax] = axes[ax] || { min: 0, max: -Infinity }; for (const [, y] of s.pts) axes[ax].max = Math.max(axes[ax].max, y); }
  for (const a of Object.values(axes)) a.max = niceMax(a.max);
  const X = (x) => pad.l + (x - xmin) / (xmax - xmin || 1) * (W - pad.l - pad.r);
  const Y = (y, ax) => H - pad.b - (y / (axes[ax].max || 1)) * (H - pad.t - pad.b);
  g.strokeStyle = 'rgba(169,181,197,.15)'; g.lineWidth = 1; g.font = '11px system-ui'; g.fillStyle = '#7d8a9c';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + i * (H - pad.t - pad.b) / 4;
    g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke();
    if (axes.l) { g.textAlign = 'right'; g.fillText(Math.round(axes.l.max * (1 - i / 4)), pad.l - 4, y + 4); }
    if (axes.r) { g.textAlign = 'left'; g.fillText(Math.round(axes.r.max * (1 - i / 4)), W - pad.r + 4, y + 4); }
  }
  g.textAlign = 'center';
  for (let i = 0; i <= 5; i++) { const x = xmin + (xmax - xmin) * i / 5; g.fillText(opts.xfmt ? opts.xfmt(x) : Math.round(x), X(x), H - 8); }
  for (const s of series) {
    g.strokeStyle = s.color; g.lineWidth = s.width || 2; g.setLineDash(s.dash || []);
    g.beginPath(); s.pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y, s.axis || 'l')) : g.moveTo(X(x), Y(y, s.axis || 'l')))); g.stroke();
  }
  g.setLineDash([]);
  let lx = pad.l + 6;
  for (const s of series) { if (!s.label) continue; g.fillStyle = s.color; g.fillRect(lx, pad.t, 10, 3); g.fillStyle = '#A9B5C5'; g.textAlign = 'left'; g.fillText(s.label, lx + 14, pad.t + 5); lx += g.measureText(s.label).width + 30; }
  if (opts.units) { g.fillStyle = '#7d8a9c'; g.textAlign = 'left'; g.fillText(opts.units.l || '', 4, 10); g.textAlign = 'right'; g.fillText(opts.units.r || '', W - 2, 10); }
}
function niceMax(v) { if (!isFinite(v) || v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p; return v; }

// navegação espacial simples (teclado/gamepad)
export class FocusNav {
  constructor(app) {
    this.app = app; this.prev = {};
    window.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('in-race') && !app.paused) return;
      const k = e.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && !(e.target && e.target.tagName === 'INPUT' && e.target.type === 'range')) { e.preventDefault(); this.move(k); }
      else if ((k === 'Escape' || k === 'Backspace') && !(e.target && e.target.tagName === 'INPUT' && e.target.type === 'text')) { if (!$('#modal').classList.contains('hidden')) return; e.preventDefault(); app.back(); }
    });
  }
  focusables() {
    const modal = $('#modal');
    const root = !modal.classList.contains('hidden') ? modal : document.querySelector('.screen.active:last-of-type') || document.body;
    const act = [...document.querySelectorAll('.screen.active')].pop();
    const scope = !modal.classList.contains('hidden') ? modal : act || root;
    return [...scope.querySelectorAll('button:not([disabled]), input, select, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
  }
  move(dir) {
    const els = this.focusables(); if (!els.length) return;
    const cur = document.activeElement;
    if (!els.includes(cur)) { els[0].focus(); return; }
    const r0 = cur.getBoundingClientRect(), c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
    let best = null, bd = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
      const dx = c[0] - c0[0], dy = c[1] - c0[1];
      const ok = dir === 'ArrowUp' ? dy < -4 : dir === 'ArrowDown' ? dy > 4 : dir === 'ArrowLeft' ? dx < -4 : dx > 4;
      if (!ok) continue;
      const along = dir === 'ArrowUp' || dir === 'ArrowDown' ? Math.abs(dy) : Math.abs(dx);
      const across = dir === 'ArrowUp' || dir === 'ArrowDown' ? Math.abs(dx) : Math.abs(dy);
      const d = along + across * 2.5;
      if (d < bd) { bd = d; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); this.app.audio.ui('focus'); }
  }
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const map = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 0: 'A', 1: 'B' };
      for (const [i, k] of Object.entries(map)) {
        const v = p.buttons[i] && p.buttons[i].pressed;
        if (v && !this.prev[i]) {
          if (k === 'A') document.activeElement && document.activeElement.click && document.activeElement.click();
          else if (k === 'B') this.app.back();
          else this.move(k);
        }
        this.prev[i] = v;
      }
      const ay = p.axes[1] || 0, ax = p.axes[0] || 0;
      const dir = ay < -0.6 ? 'ArrowUp' : ay > 0.6 ? 'ArrowDown' : ax < -0.6 ? 'ArrowLeft' : ax > 0.6 ? 'ArrowRight' : null;
      if (dir && dir !== this.prevAxis) this.move(dir);
      this.prevAxis = dir;
    }
  }
}
