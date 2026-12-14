// Controles de toque (multitoque real: cada dedo rastreado pelo pointerId).
// Mover, mirar (arrastar em área livre ou no próprio botão de ataque) e atacar ao mesmo tempo.
// Dash por gesto direcional no joystick (configurável) ou botão; controles reposicionáveis.
const LOOK_K = 0.0058; // px -> rad

export class TouchControls {
  constructor(hud, input, settings, cb = {}) {
    this.hud = hud; this.input = input; this.settings = settings; this.cb = cb;
    this.active = false; this.editing = false; this.ptr = new Map(); this.aimToggle = false;
    // área livre de mira (atrás dos controles)
    this.pad = document.createElement('div'); this.pad.className = 'lookpad ia';
    Object.assign(this.pad.style, { position: 'absolute', inset: '0', touchAction: 'none' });
    hud.root.insertBefore(this.pad, hud.root.firstChild);
    this.pad.addEventListener('pointerdown', (e) => this._down(e, 'look'));
    for (const [id, b] of Object.entries(hud.C)) b.addEventListener('pointerdown', (e) => this._down(e, id));
    hud.root.addEventListener('pointerdown', (e) => { const a = e.target.closest('[data-act]'); if (a && hud.root.contains(a) && !a.closest('.topr')) this._act(e, a.dataset.act); });
    for (const t of ['pointermove']) window.addEventListener(t, (e) => this._move(e), { passive: false });
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => this._up(e));
    this.setActive(false);
  }
  setActive(on) { this.active = on; this.pad.style.display = on ? '' : 'none'; if (!on) this.releaseAll(); }
  releaseAll() {
    for (const [, p] of this.ptr) this._release(p);
    this.ptr.clear(); this.input.setTouchMove(0, 0, false);
    for (const k of ['attack', 'defend', 'aim']) this.input.setTouchHeld(k, false);
    this.aimToggle = false;
  }
  _vib(ms) { if (this.settings.haptics !== false && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* sem vibração */ } }
  // botões do painel de armas (funcionam também com mouse)
  _act(e, act) {
    e.preventDefault(); e.stopPropagation();
    if (this.editing) return;
    if (act === 'swap') this.input.press('swap'); else if (/^w[1234]$/.test(act)) this.input.press(act);
    this._vib(8);
  }
  _down(e, id) {
    if (!this.active && !this.editing && id !== 'look') return;
    e.preventDefault(); e.stopPropagation();
    const el = id === 'look' ? this.pad : this.hud.C[id];
    try { el.setPointerCapture(e.pointerId); } catch { /* ponteiro já liberado */ }
    // horário do próprio evento (não o de processamento): eventos de toque chegam alinhados ao quadro
    const ts = e.timeStamp || performance.now();
    const p = { id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: ts, ts, el };
    this.ptr.set(e.pointerId, p);
    if (this.editing) { if (id !== 'look') { p.drag = true; el.classList.add('down'); } return; }
    if (id !== 'look') { el.classList.add('down'); this._vib(id === 'atk' ? 12 : 8); }
    const I = this.input;
    switch (id) {
      case 'joy': this._joy(p); break;
      case 'atk': I.setTouchHeld('attack', true); break;
      case 'jump': I.press('jump'); break;
      case 'dash': I.press('dash'); break;
      case 'ab': I.press('ability'); break;
      case 'int': I.press('interact'); break;
      case 'def': I.setTouchHeld('defend', true); break;
      case 'aim': this.aimToggle = !this.aimToggle; I.setTouchHeld('aim', this.aimToggle); break;
      case 'lock': I.press('lock'); break;
      case 'swap': I.press('swap'); break;
      case 'emo': I.press('emote'); break;
      default: break;
    }
  }
  _move(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    e.preventDefault();
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.ts = e.timeStamp || performance.now();
    if (this.editing) { if (p.drag) this._dragTo(p); return; }
    if (p.id === 'joy') this._joy(p);
    // arrastar em área livre, no ataque ou na mira gira a câmera (mirar enquanto ataca)
    else if (p.id === 'look' || p.id === 'atk' || p.id === 'aim' || p.id === 'def') {
      const k = LOOK_K * (this.settings.sensitivity || 1);
      this.input.addLook(dx * k, dy * k * (this.settings.invertY ? -1 : 1));
    }
  }
  _up(e) { const p = this.ptr.get(e.pointerId); if (!p) return; p.ts = e.timeStamp || performance.now(); this.ptr.delete(e.pointerId); this._release(p); }
  _release(p) {
    if (p.el && p.id !== 'look') p.el.classList.remove('down');
    if (this.editing) { if (p.drag) this._saveLayout(p); return; }
    const I = this.input;
    if (p.id === 'joy') { I.setTouchMove(0, 0, false); const k = this.hud.C.joy.querySelector('.knob'); k.style.transform = ''; this.hud.C.joy.classList.remove('run'); this._jrest = null; this._jc = null; }
    else if (p.id === 'atk') I.setTouchHeld('attack', false);
    else if (p.id === 'def') I.setTouchHeld('defend', false);
    else if (p.id === 'aim' && (p.ts || performance.now()) - p.t0 > 450 && Math.hypot(p.x - p.x0, p.y - p.y0) > 30) { this.aimToggle = false; I.setTouchHeld('aim', false); } // segurar+arrastar = mira momentânea
  }
  _joy(p) {
    const c = this.hud.C.joy._c; if (!c) return;
    let dx = p.x - c.x, dy = p.y - c.y; const R = c.r * 0.62, m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    const knob = this.hud.C.joy.querySelector('.knob'); knob.style.transform = `translate(${dx}px, ${dy}px)`;
    let x = dx / R, y = -dy / R; const mag = Math.hypot(x, y);
    if (mag < 0.12) { x = 0; y = 0; } else { const k = (mag - 0.12) / 0.88 / mag; x *= k; y *= k; }
    this.input.setTouchMove(x, y, true);
    this.hud.C.joy.classList.toggle('run', mag > 0.9);
    // gesto de dash (opcional, desligado por padrão): o polegar precisa ficar parado no centro por 140 ms e
    // então empurrar até a borda em menos de 110 ms. Tocar e já empurrar para andar nunca dispara dash.
    const now = p.ts || performance.now();
    if (this.settings.dashGesture) {
      if (mag < 0.25) { if (this._jrest == null) this._jrest = now; this._jc = { t: now, rest: now - this._jrest }; }
      else {
        this._jrest = null;
        if (mag > 0.97 && this._jc && this._jc.rest >= 140 && now - this._jc.t < 110) { this.input.dashDir = { x, y }; this.input.press('dash'); this._jc = null; this._vib(15); }
      }
    }
  }
  // ===== edição de layout =====
  setEditing(on) {
    this.editing = on; this.hud.root.classList.toggle('editing', on);
    if (on) this.releaseAll();
  }
  _dragTo(p) {
    const b = p.el, r = b._c.r; const W = window.innerWidth, H = window.innerHeight;
    const x = Math.min(W - r, Math.max(r, p.x)), y = Math.min(H - r, Math.max(r, p.y));
    b.style.left = x - r + 'px'; b.style.top = y - r + 'px'; b._c = { x, y, r };
  }
  _saveLayout(p) {
    const L = { ...(this.settings.layout || {}) };
    L[p.id] = { x: p.el._c.x / window.innerWidth, y: p.el._c.y / window.innerHeight };
    this.settings.layout = L; this.cb.onLayout && this.cb.onLayout();
  }
  resetLayout() { this.settings.layout = null; this.hud.layout(); this.cb.onLayout && this.cb.onLayout(); }
}
