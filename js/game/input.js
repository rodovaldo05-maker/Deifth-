// OVERDRIVE — Entrada: teclado remapeável, gamepad (mapeamento padrão), toque multitoque por pointerId.
// Saída unificada: { throttle, brake, steer(-1..1, +direita), handbrake, nitro, clutch } + eventos (shiftUp, camera...).
import { clamp } from '../physics/math.js';

export const ACTIONS = [
  ['throttle', 'Acelerar'], ['brake', 'Frear / Ré'], ['left', 'Esquerda'], ['right', 'Direita'],
  ['handbrake', 'Freio de mão'], ['nitro', 'Nitro'], ['mode', 'Modo da fabricante'], ['clutch', 'Embreagem'], ['shiftUp', 'Marcha +'], ['shiftDown', 'Marcha −'],
  ['camera', 'Câmera'], ['reset', 'Reposicionar'], ['pause', 'Pausa'], ['lookBack', 'Olhar para trás'],
];

export const DEFAULT_KEYS = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], nitro: ['ShiftLeft', 'KeyN'], mode: ['KeyM'], clutch: ['KeyC'], shiftUp: ['KeyE'], shiftDown: ['KeyQ'],
  camera: ['KeyV'], reset: ['KeyR'], pause: ['Escape', 'KeyP'], lookBack: ['KeyB'],
};

export class Input {
  constructor(settings) {
    this.settings = settings;
    this.keys = new Set();
    this.edges = new Set();
    this.touch = { throttle: 0, brake: 0, left: 0, right: 0, handbrake: 0, nitro: 0, mode: 0, shiftUp: 0, shiftDown: 0 };
    this.touchPointers = new Map(); // pointerId -> action
    this.state = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, clutch: 0 };
    this.analogSteer = null;
    this.tiltSteer = 0; this.tiltEnabled = false;
    this.lastDevice = 'keyboard';
    this.rebinding = null;
    this.padPrev = [];
    this.kbSteer = 0;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    const clear = () => { this.keys.clear(); this.touchPointers.clear(); for (const k in this.touch) this.touch[k] = 0; document.querySelectorAll('.tbtn.on').forEach((b) => b.classList.remove('on')); };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  }

  get map() { return this.settings.keys || DEFAULT_KEYS; }

  onKey(e, down) {
    if (this.rebinding) {
      if (down) { e.preventDefault(); const cb = this.rebinding; this.rebinding = null; cb(e.code); }
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (down) {
      if (!this.keys.has(e.code)) this.edges.add(e.code);
      this.keys.add(e.code);
      this.lastDevice = 'keyboard';
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && document.body.classList.contains('in-race')) e.preventDefault();
    } else this.keys.delete(e.code);
  }

  held(action) { return (this.map[action] || []).some((k) => this.keys.has(k)); }
  pressed(action) {
    let p = (this.map[action] || []).some((k) => this.edges.has(k));
    if (this.padEdges && this.padEdges.has(action)) p = true;
    if (this.touchEdges && this.touchEdges.has(action)) p = true;
    return p;
  }

  // ---- toque ----
  bindTouch(container) {
    const btns = container.querySelectorAll('[data-act]');
    this.touchEdges = new Set();
    btns.forEach((b) => {
      const act = b.dataset.act;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.touchPointers.set(e.pointerId, act);
        this.touch[act] = 1; this.touchEdges.add(act);
        b.classList.add('on'); this.lastDevice = 'touch';
        if (this.settings.vibration && navigator.vibrate) navigator.vibrate(8);
      });
      const up = (e) => {
        if (this.touchPointers.get(e.pointerId) !== act) return;
        this.touchPointers.delete(e.pointerId);
        let still = false; for (const a of this.touchPointers.values()) if (a === act) still = true;
        if (!still) { this.touch[act] = 0; b.classList.remove('on'); }
      };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    });
  }

  enableTilt(on) {
    this.tiltEnabled = on;
    if (on && !this._tiltBound) {
      this._tiltBound = true;
      const req = window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission;
      if (req) req().catch(() => {});
      window.addEventListener('deviceorientation', (e) => {
        const landscape = Math.abs(window.orientation || (screen.orientation && screen.orientation.angle) || 0) === 90;
        const v = landscape ? e.beta : e.gamma;
        const sgn = (window.orientation || screen.orientation?.angle || 0) === -90 || (screen.orientation?.angle === 270) ? -1 : 1;
        this.tiltSteer = clamp((v || 0) / 28 * sgn, -1, 1);
      });
    }
  }

  // ---- atualização por quadro ----
  update(dt) {
    const s = this.settings, st = this.state;
    // gamepad
    let padT = 0, padB = 0, padS = 0, padH = 0, padN = 0, padC = 0;
    this.padEdges = new Set();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
      const ax = p.axes[0] || 0;
      const dz = s.deadzone ?? 0.12;
      let x = Math.abs(ax) < dz ? 0 : Math.sign(ax) * (Math.abs(ax) - dz) / (1 - dz);
      x = Math.sign(x) * Math.pow(Math.abs(x), s.steerCurve ?? 1.4);
      padS = x * (s.padSens ?? 1);
      padT = Math.max(padT, b(7)); padB = Math.max(padB, b(6));
      padH = Math.max(padH, b(0)); padN = Math.max(padN, b(2)); padC = Math.max(padC, b(1));
      const edgesMap = { 5: 'shiftUp', 4: 'shiftDown', 3: 'camera', 9: 'pause', 8: 'reset', 2: 'nitro', 10: 'mode', 11: 'mode' };
      for (const [i, act] of Object.entries(edgesMap)) {
        const v = b(+i) > 0.5;
        if (v && !this.padPrev[i]) this.padEdges.add(act);
        this.padPrev[i] = v;
      }
      if (Math.abs(padS) > 0.05 || padT > 0.05 || padB > 0.05) this.lastDevice = 'gamepad';
    }
    // teclado: direção com taxa (rampa) para suavidade digital
    const kbTarget = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0) + (this.touch.right - this.touch.left);
    const rate = (s.kbSteerRate ?? 6) * (Math.sign(kbTarget) !== Math.sign(this.kbSteer) && this.kbSteer !== 0 ? 1.8 : 1);
    if (kbTarget === 0) this.kbSteer -= Math.sign(this.kbSteer) * Math.min(Math.abs(this.kbSteer), rate * 1.4 * dt);
    else this.kbSteer += clamp(kbTarget - this.kbSteer, -rate * dt, rate * dt);
    let steer = this.kbSteer;
    if (Math.abs(padS) > Math.abs(steer)) steer = padS;
    if (this.tiltEnabled && this.lastDevice === 'touch' && kbTarget === 0) steer = this.tiltSteer;
    st.steer = clamp(steer, -1, 1);
    st.throttle = Math.max(this.held('throttle') ? 1 : 0, padT, this.touch.throttle);
    st.brake = Math.max(this.held('brake') ? 1 : 0, padB, this.touch.brake);
    st.handbrake = Math.max(this.held('handbrake') ? 1 : 0, padH, this.touch.handbrake);
    st.nitro = Math.max(this.held('nitro') ? 1 : 0, padN, this.touch.nitro);
    st.clutch = Math.max(this.held('clutch') ? 1 : 0, padC);
  }

  endFrame() { this.edges.clear(); if (this.touchEdges) this.touchEdges.clear(); }
}

export function keyLabel(code) {
  if (!code) return '—';
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('ShiftLeft', 'Shift E').replace('ShiftRight', 'Shift D').replace('ControlLeft', 'Ctrl').replace('Space', 'Espaço').replace('Escape', 'Esc');
}
