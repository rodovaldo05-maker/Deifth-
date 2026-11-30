// OVERDRIVE — Entrada: teclado remapeável, gamepad (mapeamento padrão), toque multitoque por pointerId.
// Saída unificada: { throttle, brake, steer(-1..1, +direita), handbrake, nitro, clutch } + eventos (shiftUp, camera...).
import { clamp } from '../physics/math.js';

export const ACTIONS = [
  ['throttle', 'Acelerar'], ['brake', 'Frear / Ré'], ['left', 'Esquerda'], ['right', 'Direita'],
  ['handbrake', 'Freio de mão'], ['nitro', 'Nitro'], ['mode', 'Modo da fabricante'], ['drive', 'Tração (CELESTE)'], ['ignition', 'Ligar o motor (grid)'], ['clutch', 'Embreagem'], ['shiftUp', 'Marcha +'], ['shiftDown', 'Marcha −'],
  ['camera', 'Câmera'], ['reset', 'Reposicionar'], ['pause', 'Pausa'], ['lookBack', 'Olhar para trás'],
  ['fire', 'Rally Chaos: disparar'], ['fire2', 'Rally Chaos: arma secundária'], ['reload', 'Rally Chaos: recarregar'], ['target', 'Rally Chaos: trocar alvo'], ['respawn', 'Rally Chaos: desatolar'],
];

export const DEFAULT_KEYS = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], nitro: ['ShiftLeft', 'KeyN'], mode: ['KeyM'], drive: ['KeyT'], ignition: ['KeyI'], clutch: ['KeyC'], shiftUp: ['KeyE'], shiftDown: ['KeyQ'],
  camera: ['KeyV'], reset: ['KeyR'], pause: ['Escape', 'KeyP'], lookBack: ['KeyB'],
  fire: ['KeyF'], fire2: ['KeyG'], reload: ['KeyR'], target: ['Tab'], respawn: ['Backspace'],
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
    // Rally Chaos (PC): mouse mira (posição horizontal relativa ao centro da tela), botão esquerdo dispara, direito = secundária
    this.mouse = { l: 0, r: 0, x: 0, moved: -99 };
    const inChaos = () => document.body.classList.contains('chaos');
    window.addEventListener('mousedown', (e) => { if (!inChaos() || e.target.closest('button, .tbtn, .screen.active')) return; if (e.button === 0) this.mouse.l = 1; if (e.button === 2) this.mouse.r = 1; this.lastDevice = 'keyboard'; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = 0; if (e.button === 2) this.mouse.r = 0; });
    window.addEventListener('mousemove', (e) => { if (!inChaos()) return; this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1; this.mouse.moved = performance.now(); });
    window.addEventListener('contextmenu', (e) => { if (inChaos()) e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  }

  get map() { const m = this.settings.keys || DEFAULT_KEYS; return m.fire ? m : { ...DEFAULT_KEYS, ...m }; } // mapas salvos antigos ganham as ações novas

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
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace'].includes(e.code) && document.body.classList.contains('in-race')) e.preventDefault();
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
    this.touchEdges = this.touchEdges || new Set();
    btns.forEach((b) => {
      const act = b.dataset.act;
      // pedal analógico: a força depende da altura do dedo (parte de cima = 100 %, base ≈ 30 %); deslizar ajusta
      const analog = b.dataset.analog === '1';
      const level = (e) => { const r = b.getBoundingClientRect(); const rel = clamp((e.clientY - r.top) / r.height, 0, 1); const v = clamp((1 - rel) * 1.55 + 0.12, 0.3, 1); b.style.setProperty('--p', v.toFixed(2)); return v; };
      if (analog) b.addEventListener('pointermove', (e) => { if (this.touchPointers.get(e.pointerId) === act) this.touch[act] = level(e); });
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.touchPointers.set(e.pointerId, act);
        this.touch[act] = analog ? level(e) : 1; this.touchEdges.add(act);
        b.classList.add('on'); this.lastDevice = 'touch';
        if (this.settings.vibration && navigator.vibrate) navigator.vibrate(8);
      });
      const up = (e) => {
        if (this.touchPointers.get(e.pointerId) !== act) return;
        this.touchPointers.delete(e.pointerId);
        let still = false; for (const a of this.touchPointers.values()) if (a === act) still = true;
        if (!still) { this.touch[act] = 0; b.classList.remove('on'); b.style.setProperty('--p', 0); }
      };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    });
  }

  // ---- volante na tela: gira com o dedo em volta do centro; solta = volta ao centro ----
  bindWheel(el) {
    if (!el) return;
    this.wheelEl = el; this.wheelSvg = el.querySelector('svg');
    this.wheelRot = 0; this.wheelHeld = false; this.wheelId = null;
    const ang = (e) => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
    let last = 0;
    el.addEventListener('pointerdown', (e) => {
      if (this.wheelId !== null) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      this.wheelId = e.pointerId; this.wheelHeld = true; last = ang(e); this.lastDevice = 'touch';
      if (this.settings.vibration && navigator.vibrate) navigator.vibrate(6);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.wheelId) return;
      const a = ang(e); let d = a - last; if (d > 180) d -= 360; if (d < -180) d += 360; last = a;
      const R = this.settings.wheelRange || 120;
      this.wheelRot = clamp(this.wheelRot + d, -R, R);
    });
    const up = (e) => { if (e.pointerId !== this.wheelId) return; this.wheelId = null; this.wheelHeld = false; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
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
    let padT = 0, padB = 0, padS = 0, padH = 0, padN = 0, padC = 0, padF = 0, padF2 = 0;
    this.padEdges = new Set();
    const pads0 = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    this.padCount = pads0.length;
    // tela dividida: o jogador 2 usa o último controle; o jogador 1 fica com teclado/toque e o primeiro controle
    let pads = pads0;
    if (this.split && pads0.length) {
      const p2 = pads0[pads0.length - 1];
      pads = pads0.length >= 2 ? [pads0[0]] : [];
      this.readPad2(p2);
    } else this.state2 = null;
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
      const edgesMap = { 5: 'shiftUp', 4: 'shiftDown', 3: 'camera', 9: 'pause', 8: 'reset', 2: 'nitro', 10: 'mode', 11: 'mode', 13: 'reload', 15: 'target', 14: 'target' };
      padF = Math.max(padF, b(5)); padF2 = Math.max(padF2, b(4)); // Rally Chaos: RB dispara, LB secundária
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
    // volante na tela: volta ao centro sozinho ao soltar; curva leve para precisão perto do centro
    if (this.wheelEl) {
      if (!this.wheelHeld && this.wheelRot !== 0) { const back = 720 * dt; this.wheelRot = Math.abs(this.wheelRot) <= back ? 0 : this.wheelRot - Math.sign(this.wheelRot) * back; }
      const R = s.wheelRange || 120, x = this.wheelRot / R;
      this.wheelSteer = Math.sign(x) * Math.pow(Math.abs(x), 1.25);
      if (this.wheelHeld || this.wheelRot !== 0) steer = this.wheelSteer;
      if (this._wheelDrawn !== this.wheelRot) { this._wheelDrawn = this.wheelRot; this.wheelSvg.style.transform = `rotate(${this.wheelRot.toFixed(1)}deg)`; }
    }
    if (this.tiltEnabled && this.lastDevice === 'touch' && kbTarget === 0) steer = this.tiltSteer;
    st.steer = clamp(steer, -1, 1);
    st.throttle = Math.max(this.held('throttle') ? 1 : 0, padT, this.touch.throttle);
    st.brake = Math.max(this.held('brake') ? 1 : 0, padB, this.touch.brake);
    st.handbrake = Math.max(this.held('handbrake') ? 1 : 0, padH, this.touch.handbrake);
    st.nitro = Math.max(this.held('nitro') ? 1 : 0, padN, this.touch.nitro);
    st.clutch = Math.max(this.held('clutch') ? 1 : 0, padC);
    st.fire = Math.max(this.held('fire') ? 1 : 0, this.mouse.l, padF, this.touch.fire || 0) > 0.5;
    st.fire2 = Math.max(this.held('fire2') ? 1 : 0, this.mouse.r, padF2, this.touch.fire2 || 0) > 0.5;
    // mira pelo mouse só enquanto ele é usado (2 s sem mexer = volta para a mira assistida)
    st.aimYaw = performance.now() - this.mouse.moved < 2000 && this.lastDevice === 'keyboard' ? this.mouse.x * 1.1 : null;
  }

  // controle do jogador 2 (tela dividida): mesma configuração de zona morta e curva
  readPad2(p) {
    const s = this.settings, b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
    const ax = p.axes[0] || 0, dz = s.deadzone ?? 0.12;
    let x = Math.abs(ax) < dz ? 0 : Math.sign(ax) * (Math.abs(ax) - dz) / (1 - dz);
    x = Math.sign(x) * Math.pow(Math.abs(x), s.steerCurve ?? 1.4);
    const st = this.state2 || (this.state2 = {});
    st.steer = clamp(x * (s.padSens ?? 1), -1, 1); st.throttle = b(7); st.brake = b(6); st.handbrake = b(0); st.nitro = b(2); st.clutch = b(1);
    this.padEdges2 = this.padEdges2 || new Set(); this.padEdges2.clear(); this.padPrev2 = this.padPrev2 || {};
    for (const [i, act] of Object.entries({ 5: 'shiftUp', 4: 'shiftDown', 3: 'camera', 8: 'reset', 10: 'mode', 11: 'mode', 9: 'pause' })) {
      const v = b(+i) > 0.5; if (v && !this.padPrev2[i]) this.padEdges2.add(act); this.padPrev2[i] = v;
    }
  }
  pressed2(act) { return !!this.padEdges2?.has(act); }

  endFrame() { this.edges.clear(); if (this.touchEdges) this.touchEdges.clear(); }
}

export function keyLabel(code) {
  if (!code) return '—';
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('ShiftLeft', 'Shift E').replace('ShiftRight', 'Shift D').replace('ControlLeft', 'Ctrl').replace('Space', 'Espaço').replace('Escape', 'Esc');
}
