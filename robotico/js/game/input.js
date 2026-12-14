// Entrada unificada: teclado/mouse (pointer lock), gamepad e toque (escrito por ui/touch.js).
// Ações pressionadas são bordas guardadas até o próximo tick fixo; ações sustentadas são estados.
const KEYS = {
  KeyW: ['mv', 0, 1], ArrowUp: ['mv', 0, 1], KeyS: ['mv', 0, -1], ArrowDown: ['mv', 0, -1],
  KeyA: ['mv', -1, 0], ArrowLeft: ['mv', -1, 0], KeyD: ['mv', 1, 0], ArrowRight: ['mv', 1, 0],
};
const PRESS = { Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'dash', KeyF: 'interact', KeyE: 'ability', KeyR: 'swap', KeyT: 'lock', Tab: 'lock', KeyJ: 'attack', KeyV: 'camera', Digit1: 'w1', Digit2: 'w2', Digit3: 'w3', Digit4: 'w4', Digit0: 'w4', KeyG: 'emote', Escape: 'pause', KeyP: 'pause' };
const HOLD = { KeyJ: 'attack', KeyK: 'aim', KeyC: 'defend', KeyX: 'walk' };

// Trava do ponteiro tolerante: em iframes isolados (sandbox) o pedido pode ser recusado ou lançar exceção.
export function lockPointer(el) { try { const p = el && el.requestPointerLock && el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* recusado */ } }

export class Input {
  constructor(el, settings) {
    this.el = el; this.settings = settings;
    this.keys = new Set();
    this.held = { attack: false, aim: false, defend: false, walk: false };
    this.touchHeld = { attack: false, aim: false, defend: false };
    this.edges = new Set();
    this.look = { dx: 0, dy: 0 };
    this.touchMove = { x: 0, y: 0, active: false };
    this.dashDir = null;           // direção do gesto (câmera)
    this.pointerLocked = false;
    this.enabled = true;
    this.lastTap = {};
    this.gp = { prev: {}, idx: -1 };
    this.onPause = null;
    this.mouse = { l: false, r: false };
    this._bind();
  }
  _bind() {
    const el = this.el;
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) { if (e.code === 'Escape' && this.onPause) this.onPause(); return; }
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const k = KEYS[e.code];
      if (k && this.settings.dashGesture) {
        // toque duplo na direção = dash
        const now = performance.now();
        if (this.lastTap[e.code] && now - this.lastTap[e.code] < 260) { this.dashDir = { x: k[1], y: k[2] }; this.edges.add('dash'); }
        this.lastTap[e.code] = now;
      }
      if (PRESS[e.code]) { this.edges.add(PRESS[e.code]); if (PRESS[e.code] === 'pause' && this.onPause) this.onPause(); }
      if (HOLD[e.code]) this.held[HOLD[e.code]] = true;
      if (e.code === 'KeyJ') this.edges.add('attackDown');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (HOLD[e.code]) this.held[HOLD[e.code]] = false;
    });
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.held) this.held[k] = false; this.mouse.l = this.mouse.r = false; });
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.pointerType === 'touch') return;
      if (this.settings.pointerLock !== false && !this.pointerLocked && !this.isTouch) { lockPointer(el); return; }
      if (e.button === 0) { this.mouse.l = true; this.edges.add('attackDown'); }
      if (e.button === 2) this.mouse.r = true;
      if (e.button === 1) { this.edges.add('lock'); e.preventDefault(); }
      if (e.button === 3 || e.button === 4) this.edges.add('dash');
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked || !this.enabled) return;
      this.look.dx += e.movementX * 0.0022; this.look.dy += e.movementY * 0.0022;
    });
    el.addEventListener('wheel', (e) => { if (this.enabled && this.pointerLocked) this.edges.add(e.deltaY > 0 ? 'swap' : 'swapBack'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === el;
      if (was && !this.pointerLocked && this.enabled && this.onPause) this.onPause();
    });
    window.addEventListener('touchstart', () => { this.isTouch = true; }, { passive: true, once: true });
  }
  // usado pela interface de toque
  press(name) { if (this.enabled) this.edges.add(name); }
  setTouchHeld(name, v) { this.touchHeld[name] = v; if (v && name === 'attack') this.edges.add('attackDown'); }
  setTouchMove(x, y, active) { this.touchMove.x = x; this.touchMove.y = y; this.touchMove.active = active; }
  addLook(dx, dy) { this.look.dx += dx; this.look.dy += dy; }

  _pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null; for (const g of pads) if (g && g.connected) { p = g; break; }
    if (!p) return null;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const st = { lx: dz(p.axes[0] || 0), ly: dz(p.axes[1] || 0), rx: dz(p.axes[2] || 0), ry: dz(p.axes[3] || 0) };
    const map = { 0: 'jump', 1: 'dash', 2: 'interact', 3: 'swap', 5: 'ability', 9: 'pause', 11: 'lock', 12: 'w1', 13: 'w3', 14: 'swapBack', 15: 'swap' };
    for (const [i, name] of Object.entries(map)) { const now = b(+i); if (now && !this.gp.prev[i]) { this.edges.add(name); if (name === 'pause' && this.onPause) this.onPause(); } this.gp.prev[i] = now; }
    st.attack = b(7) || (p.buttons[7] && p.buttons[7].value > 0.4); st.aim = b(6); st.defend = b(4);
    if (st.attack && !this.gp.prev.att) this.edges.add('attackDown');
    this.gp.prev.att = st.attack;
    return st;
  }
  // chamado uma vez por quadro: atualiza look da câmera
  frameLook(dt) {
    const gp = this.gpState = this._pollGamepad();
    const sens = this.settings.sensitivity || 1;
    let dx = this.look.dx * sens, dy = this.look.dy * sens;
    if (gp) { dx += gp.rx * 2.6 * dt * sens; dy += gp.ry * 1.8 * dt * sens; }
    this.look.dx = 0; this.look.dy = 0;
    return { dx, dy };
  }
  // instantâneo consumido pelo tick fixo
  consume(camYaw, aimPoint) {
    let x = 0, y = 0;
    for (const code of this.keys) { const k = KEYS[code]; if (k) { x += k[1]; y += k[2]; } }
    const gp = this.gpState;
    if (gp && (gp.lx || gp.ly)) { x = gp.lx; y = -gp.ly; }
    if (this.touchMove.active) { x = this.touchMove.x; y = this.touchMove.y; }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const E = this.edges;
    let swapTo = E.has('w1') ? 0 : E.has('w2') ? 1 : E.has('w3') ? 2 : E.has('w4') ? 3 : null;
    const out = {
      move: { x, y }, camYaw, aimPoint,
      attack: this.held.attack || this.mouse.l || this.touchHeld.attack || !!(gp && gp.attack),
      attackPressed: E.has('attackDown'),
      aim: this.held.aim || this.mouse.r || this.touchHeld.aim || !!(gp && gp.aim),
      defend: this.held.defend || this.touchHeld.defend || !!(gp && gp.defend),
      walk: this.held.walk,
      jumpPressed: E.has('jump'), dashPressed: E.has('dash'), interactPressed: E.has('interact'), abilityPressed: E.has('ability'), emotePressed: E.has('emote'),
      swapPressed: E.has('swap'), swapBack: E.has('swapBack'), swapTo, lockPressed: E.has('lock'), cameraPressed: E.has('camera'),
      dashDir: null,
    };
    if (out.dashPressed && this.dashDir) {
      // gesto direcional relativo à câmera
      const c = Math.cos(camYaw), s = Math.sin(camYaw);
      const gx = this.dashDir.x, gy = this.dashDir.y;
      out.dashDir = { x: s * gy - c * gx, y: 0, z: c * gy + s * gx };
      const l = Math.hypot(out.dashDir.x, out.dashDir.z) || 1; out.dashDir.x /= l; out.dashDir.z /= l;
    }
    this.dashDir = null;
    E.clear();
    return out;
  }
  clear() { this.edges.clear(); this.keys.clear(); for (const k in this.held) this.held[k] = false; for (const k in this.touchHeld) this.touchHeld[k] = false; this.mouse.l = this.mouse.r = false; this.touchMove.active = false; }
}
