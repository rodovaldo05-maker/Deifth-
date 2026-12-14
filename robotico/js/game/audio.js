// Áudio procedural em camadas (guia 12): servo por articulação, pistão por carga, passo por massa/material,
// ventilador por temperatura, núcleo por estado, arma por ação. Limite de vozes e de repetição.
// Sons disparados por eventos reais (contato, disparo, impacto), não pelo tempo do clipe.
// Sem respiração/voz orgânica: o boss usa ressonância metálica.

export const MAX_VOICES = 28;
// prioridade: sons de baixa prioridade (passo, servo pontual) cedem lugar quando as vozes passam de 70% do limite
const LOW_PRIO_CAP = Math.floor(MAX_VOICES * 0.7);
// timbre do reator por núcleo (guia cap. 12): base do zumbido, textura de ruído [filtro, freq, Q, ganho],
// zumbido extra [freq, onda, ganho], modulação [Hz, profundidade 0..1] e estalos (Ignis)
export const CORE_TIMBRE = {
  ignis: { base: 52, tex: ['bandpass', 2400, 0.7, 0.05], buzz: [104, 'sawtooth', 0.012], lfo: [0, 0], crackle: true },
  cryon: { base: 62, tex: ['highpass', 5200, 0.5, 0.04], buzz: [248, 'sine', 0.01], lfo: [0.35, 0.25], crackle: false },
  voltrix: { base: 60, tex: ['bandpass', 3200, 4, 0.014], buzz: [120, 'square', 0.028], lfo: [9, 0.6], crackle: false },
  aegiron: { base: 41, tex: null, buzz: [82, 'sine', 0.055], lfo: [0.5, 0.15], crackle: false },
  nexoris: { base: 58, tex: ['bandpass', 900, 1.5, 0.022], buzz: [233, 'triangle', 0.022], lfo: [1.6, 0.85], crackle: false },
};

export class AudioEngine {
  constructor(settings) {
    this.settings = settings; this.ctx = null; this.ready = false;
    this.voices = 0; this.last = {}; this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.stats = { voices: 0, rejectedLow: 0, rejectedFull: 0 };
    this.loopState = { servo: 0, core: null, coreActive: 0, crackle: 0 };
  }
  // contexto só após gesto do usuário (política dos navegadores)
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.comp);
    this.bus = { sfx: c.createGain(), machine: c.createGain(), ui: c.createGain() };
    for (const b of Object.values(this.bus)) b.connect(this.master);
    // reverberação curta (ruínas de pedra)
    this.verb = c.createConvolver(); this.verb.buffer = this._impulse(1.6, 2.6); this.verbGain = c.createGain(); this.verbGain.gain.value = 0.22; this.verb.connect(this.verbGain); this.verbGain.connect(this.master);
    this.noise = this._noiseBuf(2);
    this.applyVolumes();
    this._loops();
    this.ready = true;
  }
  applyVolumes() {
    if (!this.ctx) return; const s = this.settings;
    this.master.gain.value = s.master ?? 0.8; this.bus.sfx.gain.value = s.sfx ?? 0.9; this.bus.machine.gain.value = s.machine ?? 0.8; this.bus.ui.gain.value = s.ui ?? 0.7;
  }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  _noiseBuf(sec) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  _impulse(sec, decay) { const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  setListener(pos, yaw) { this.listener.x = pos.x; this.listener.y = pos.y; this.listener.z = pos.z; this.listener.yaw = yaw; }
  // atenuação + pan a partir da posição
  _spatial(pos, maxD = 60) {
    if (!pos) return { g: 1, pan: 0 };
    const L = this.listener, dx = pos.x - L.x, dz = pos.z - L.z, dy = pos.y - L.y;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const g = 1 / (1 + Math.max(0, d - 3) * 0.12) * Math.max(0, 1 - d / maxD);
    const c = Math.cos(L.yaw), s = Math.sin(L.yaw);
    const right = -(dx * c - dz * s) / Math.max(1, d);  // eixo direito da câmera = (-cos, 0, sin)
    return { g, pan: Math.max(-1, Math.min(1, right)) };
  }
  _gate(key, minGap) { const now = this.ctx.currentTime; if (this.last[key] && now - this.last[key] < minGap) return false; this.last[key] = now; return true; }
  _voice(bus, pos, gain = 1, maxD, verb = 0.3, prio = 1) {
    if (!this.ready) return null;
    if (this.voices >= MAX_VOICES) { this.stats.rejectedFull++; return null; }
    if (prio <= 0 && this.voices >= LOW_PRIO_CAP) { this.stats.rejectedLow++; return null; }
    const sp = this._spatial(pos, maxD); if (sp.g < 0.01) return null;
    const c = this.ctx, g = c.createGain(); g.gain.value = gain * sp.g;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = sp.pan; g.connect(p); p.connect(this.bus[bus]); } else g.connect(this.bus[bus]);
    if (verb > 0) { const v = c.createGain(); v.gain.value = verb; g.connect(v); v.connect(this.verb); }
    this.voices++; if (this.voices > this.stats.voices) this.stats.voices = this.voices;
    return { g, end: (t) => setTimeout(() => { this.voices--; try { g.disconnect(); } catch { /* já desconectado */ } }, (t - c.currentTime) * 1000 + 60) };
  }
  _noise(out, t0, dur, type, f, q, env) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); env(g.gain, t0);
    src.connect(fl); fl.connect(g); g.connect(out); src.start(t0, Math.random()); src.stop(t0 + dur);
    return fl;
  }
  _osc(out, t0, dur, type, f0, f1, env, detune = 0) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur); o.detune.value = detune;
    const g = c.createGain(); env(g.gain, t0); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
    return o;
  }
  // envelope percussivo
  static perc(a, peak, d) { return (p, t) => { p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }; }

  // ---------- sons de máquina ----------
  step(pos, mat = 'stone', strength = 1, mass = 1850, isBoss = false) {
    if (!this.ready || !this._gate('step' + (isBoss ? 'b' : '') + (pos ? Math.round(pos.x * 3) : ''), 0.05)) return;
    const v = this._voice('machine', pos, Math.min(1.4, 0.35 + strength * 0.35) * (isBoss ? 2.2 : 1), isBoss ? 140 : 50, 0.3, isBoss || strength > 1.2 ? 1 : 0); if (!v) return;
    const t = this.ctx.currentTime, P = AudioEngine.perc;
    const low = isBoss ? 34 : 70 + 1850 / mass * 20;
    this._osc(v.g, t, 0.25, 'sine', low * 1.6, low, P(0.004, 0.9, isBoss ? 0.5 : 0.18));
    const f = { stone: 900, metal: 2400, grass: 500, wood: 700, debris: 1100, ice: 1900, water: 1300 }[mat] || 900;
    this._noise(v.g, t, 0.25, 'bandpass', f, mat === 'metal' ? 6 : 1.2, P(0.002, mat === 'grass' ? 0.25 : 0.4, mat === 'water' ? 0.3 : 0.08));
    if (mat === 'metal') this._osc(v.g, t, 0.3, 'triangle', 820 + Math.random() * 200, 800, P(0.002, 0.12, 0.25));
    // servo de tornozelo/joelho
    this._osc(v.g, t + 0.03, 0.12, 'sawtooth', 300 + Math.random() * 80, 220, P(0.01, 0.025, 0.1));
    v.end(t + (isBoss ? 0.8 : 0.4));
  }
  servo(pos, strength = 0.5) {
    if (!this.ready || !this._gate('servo', 0.11)) return;
    const v = this._voice('machine', pos, 0.12 + strength * 0.12, 25, 0.1, 0); if (!v) return;
    const t = this.ctx.currentTime, f = 420 + Math.random() * 260;
    const fl = this._noise(v.g, t, 0.2, 'bandpass', f * 2, 8, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.25, tt + 0.03); p.exponentialRampToValueAtTime(0.0001, tt + 0.18); });
    this._osc(v.g, t, 0.18, 'sawtooth', f, f * 1.35, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.06, tt + 0.03); p.exponentialRampToValueAtTime(0.0001, tt + 0.17); });
    v.end(t + 0.25);
  }
  hydraulic(pos, strength = 1) {
    if (!this.ready || !this._gate('hyd', 0.12)) return;
    const v = this._voice('machine', pos, 0.3 + strength * 0.3, 40); if (!v) return;
    const t = this.ctx.currentTime;
    this._noise(v.g, t, 0.45, 'lowpass', 1400, 0.7, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.4, tt + 0.02); p.exponentialRampToValueAtTime(0.0001, tt + 0.4); });
    this._osc(v.g, t, 0.2, 'sine', 120, 60, AudioEngine.perc(0.005, 0.6, 0.18));
    v.end(t + 0.5);
  }
  click(pos, f = 1800, g = 0.3) {
    if (!this.ready) return; const v = this._voice('machine', pos, g, 30, 0.1); if (!v) return; const t = this.ctx.currentTime;
    this._noise(v.g, t, 0.05, 'highpass', f, 1, AudioEngine.perc(0.001, 0.8, 0.03));
    this._osc(v.g, t, 0.06, 'square', f / 3, f / 4, AudioEngine.perc(0.001, 0.15, 0.04));
    v.end(t + 0.1);
  }
  swapLock(pos, phase) { if (phase === 'trava') { this.click(pos, 2600, 0.45); setTimeout(() => this.click(pos, 1400, 0.3), 70); } else this.click(pos, phase === 'encaixe' ? 1200 : 2000, 0.35); }
  // ---------- armas ----------
  swing(pos, heavy) {
    if (!this.ready) return; const v = this._voice('sfx', pos, heavy ? 0.8 : 0.5, 40); if (!v) return; const t = this.ctx.currentTime;
    const fl = this._noise(v.g, t, 0.35, 'bandpass', 600, 2.5, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.7, tt + 0.08); p.exponentialRampToValueAtTime(0.0001, tt + 0.3); });
    fl.frequency.setValueAtTime(500, t); fl.frequency.exponentialRampToValueAtTime(heavy ? 1800 : 2600, t + 0.15);
    this._osc(v.g, t, 0.3, 'sawtooth', 180, heavy ? 90 : 140, AudioEngine.perc(0.04, 0.08, 0.25));
    v.end(t + 0.4);
  }
  bladeHit(pos, heavy) {
    if (!this.ready) return; const v = this._voice('sfx', pos, heavy ? 1.1 : 0.8, 50); if (!v) return; const t = this.ctx.currentTime;
    for (const [f, d] of [[1240, 0.5], [1890, 0.35], [2710, 0.25], [3420, 0.2]]) this._osc(v.g, t, d, 'sine', f * (0.97 + Math.random() * 0.06), f * 0.98, AudioEngine.perc(0.001, 0.22, d));
    this._noise(v.g, t, 0.12, 'highpass', 2500, 1, AudioEngine.perc(0.001, 0.9, 0.08));
    this._osc(v.g, t, 0.2, 'sine', 140, 60, AudioEngine.perc(0.002, 0.8, 0.15));
    v.end(t + 0.6);
  }
  rifle(pos) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 0.8, 80); if (!v) return; const t = this.ctx.currentTime;
    this._noise(v.g, t, 0.18, 'bandpass', 2200, 0.8, AudioEngine.perc(0.001, 1, 0.12));
    this._osc(v.g, t, 0.18, 'square', 900, 120, AudioEngine.perc(0.001, 0.35, 0.15));
    this._osc(v.g, t, 0.25, 'sine', 110, 50, AudioEngine.perc(0.002, 0.9, 0.2));
    // ferrolho
    setTimeout(() => this.click(pos, 2200, 0.2), 120);
    v.end(t + 0.35);
  }
  cannonCharge(pos, dur) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 0.5, 60); if (!v) return; const t = this.ctx.currentTime;
    this._osc(v.g, t, dur, 'sawtooth', 80, 640, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.18, tt + dur * 0.9); p.exponentialRampToValueAtTime(0.0001, tt + dur + 0.05); });
    this._osc(v.g, t, dur, 'sine', 160, 1280, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.12, tt + dur * 0.9); p.exponentialRampToValueAtTime(0.0001, tt + dur + 0.05); });
    this._noise(v.g, t, dur, 'bandpass', 3000, 3, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.08, tt + dur); });
    v.end(t + dur + 0.1);
  }
  cannon(pos) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 1.3, 140, 0.5); if (!v) return; const t = this.ctx.currentTime;
    this._osc(v.g, t, 0.9, 'sine', 90, 28, AudioEngine.perc(0.003, 1, 0.8));
    this._noise(v.g, t, 1.2, 'lowpass', 1800, 0.5, AudioEngine.perc(0.002, 1, 1.0));
    this._osc(v.g, t, 0.4, 'sawtooth', 1400, 200, AudioEngine.perc(0.001, 0.25, 0.3));
    // ventilação
    const v2 = this._voice('machine', pos, 0.3, 60); if (v2) { const t2 = t + 0.45; this._noise(v2.g, t2, 1.4, 'highpass', 3000, 0.5, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.4, tt + 0.08); p.exponentialRampToValueAtTime(0.0001, tt + 1.3); }); v2.end(t2 + 1.5); }
    v.end(t + 1.3);
  }
  explosion(pos, size = 1) {
    if (!this.ready || !this._gate('expl', 0.04)) return; const v = this._voice('sfx', pos, 1.2 * Math.min(2, size), 160, 0.6); if (!v) return; const t = this.ctx.currentTime;
    this._osc(v.g, t, 1.2, 'sine', 70, 22, AudioEngine.perc(0.004, 1, 1.1));
    this._noise(v.g, t, 1.6, 'lowpass', 1200, 0.6, AudioEngine.perc(0.003, 1, 1.4));
    this._noise(v.g, t, 0.3, 'highpass', 3000, 0.8, AudioEngine.perc(0.001, 0.5, 0.2));
    v.end(t + 1.7);
  }
  impact(pos, mat = 'stone', strength = 1) {
    if (!this.ready || !this._gate('imp' + mat, 0.04)) return; const v = this._voice('sfx', pos, 0.3 + 0.4 * Math.min(1.5, strength), 60); if (!v) return; const t = this.ctx.currentTime;
    if (mat === 'metal') { for (const f of [980, 1530, 2210]) this._osc(v.g, t, 0.4, 'sine', f, f, AudioEngine.perc(0.001, 0.15, 0.35)); }
    if (mat === 'wood') this._osc(v.g, t, 0.15, 'triangle', 240, 180, AudioEngine.perc(0.001, 0.5, 0.12));
    this._noise(v.g, t, 0.25, 'bandpass', mat === 'metal' ? 3000 : 900, 1, AudioEngine.perc(0.001, 0.7, 0.18));
    v.end(t + 0.5);
  }
  hurt(pos, blocked) {
    if (!this.ready) return; const v = this._voice('sfx', pos, blocked ? 0.7 : 0.9, 50); if (!v) return; const t = this.ctx.currentTime;
    const base = blocked ? 600 : 330;
    for (const f of [base, base * 1.48, base * 2.11]) this._osc(v.g, t, 0.5, 'triangle', f, f * 0.97, AudioEngine.perc(0.001, 0.2, 0.45));
    this._noise(v.g, t, 0.2, 'lowpass', 2000, 0.6, AudioEngine.perc(0.001, 0.8, 0.15));
    v.end(t + 0.6);
  }
  dash(pos, voltrix) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 0.7, 50); if (!v) return; const t = this.ctx.currentTime;
    const fl = this._noise(v.g, t, 0.5, 'bandpass', 400, 1.5, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.8, tt + 0.08); p.exponentialRampToValueAtTime(0.0001, tt + 0.45); });
    fl.frequency.exponentialRampToValueAtTime(2500, t + 0.2);
    this._osc(v.g, t, 0.3, 'sawtooth', 120, 300, AudioEngine.perc(0.02, 0.12, 0.25));
    if (voltrix) for (let i = 0; i < 6; i++) this._noise(v.g, t + i * 0.035, 0.03, 'highpass', 4000, 1, AudioEngine.perc(0.001, 0.6, 0.025));
    v.end(t + 0.55);
  }
  jump(pos) { if (!this.ready) return; const v = this._voice('machine', pos, 0.6, 40); if (!v) return; const t = this.ctx.currentTime; this._noise(v.g, t, 0.35, 'lowpass', 900, 0.8, AudioEngine.perc(0.005, 0.7, 0.3)); this._osc(v.g, t, 0.2, 'sine', 90, 50, AudioEngine.perc(0.003, 0.8, 0.18)); v.end(t + 0.4); }
  ability(pos, core) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 1.0, 80, 0.6); if (!v) return; const t = this.ctx.currentTime;
    const base = { ignis: 110, cryon: 330, voltrix: 220, aegiron: 165, nexoris: 82 }[core] || 140;
    for (let i = 0; i < 4; i++) this._osc(v.g, t + i * 0.05, 1.2, i % 2 ? 'sawtooth' : 'sine', base * (1 + i * 0.5), base * (2 + i), (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.18, tt + 0.3); p.exponentialRampToValueAtTime(0.0001, tt + 1.1); });
    if (core === 'cryon') this._noise(v.g, t, 1.4, 'highpass', 5000, 0.5, AudioEngine.perc(0.02, 0.6, 1.3));
    if (core === 'nexoris') this._osc(v.g, t, 2.5, 'sine', 40, 25, AudioEngine.perc(0.3, 0.9, 2.2));
    v.end(t + 2.6);
  }
  // descarga elétrica (piso eletrificado da oficina): estalo de ruído agudo + zumbido serrilhado
  zap(pos, strength = 1) {
    if (!this.ready) return; const v = this._voice('sfx', pos, Math.min(1.2, 0.3 + strength * 0.5), 45, 0.2, 0); if (!v) return; const t = this.ctx.currentTime;
    this._noise(v.g, t, 0.25 + strength * 0.2, 'highpass', 3200 + Math.random() * 2500, 0.8, AudioEngine.perc(0.002, 0.5, 0.12 + strength * 0.15));
    this._osc(v.g, t, 0.3 + strength * 0.3, 'sawtooth', 120, 60, AudioEngine.perc(0.005, 0.12, 0.2 + strength * 0.2));
    v.end(t + 0.8);
  }
  // ---------- boss ----------
  roar(pos) {
    if (!this.ready) return; const v = this._voice('sfx', pos, 1.6, 200, 0.8); if (!v) return; const t = this.ctx.currentTime;
    // ressonância metálica: parciais inarmônicas com vibrato lento e FM (sem voz animal)
    for (const [f, g] of [[58, 0.5], [87, 0.35], [143, 0.25], [231, 0.18], [377, 0.1], [611, 0.06]]) {
      const o = this._osc(v.g, t, 2.6, 'sawtooth', f, f * 0.82, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(g, tt + 0.5); p.setValueAtTime(g, tt + 1.6); p.exponentialRampToValueAtTime(0.0001, tt + 2.5); });
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 5 + Math.random() * 3; const lg = this.ctx.createGain(); lg.gain.value = f * 0.03; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 2.6);
    }
    this._noise(v.g, t, 2.6, 'bandpass', 700, 2, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.3, tt + 0.6); p.exponentialRampToValueAtTime(0.0001, tt + 2.5); });
    v.end(t + 2.7);
  }
  slam(pos) { this.explosion(pos, 2.2); this.hydraulic(pos, 2); }
  beamLoop(on, pos) {
    if (!this.ready) return;
    if (on && !this._beam) {
      const v = this._voice('sfx', pos, 0.7, 200); if (!v) return; const c = this.ctx, t = c.currentTime;
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 95; const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 142;
      const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.2);
      o1.connect(g); o2.connect(g); n.connect(f); f.connect(g); g.connect(v.g); o1.start(); o2.start(); n.start();
      this._beam = { v, g, stop: () => { const tt = c.currentTime; g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3); for (const s of [o1, o2, n]) s.stop(tt + 0.35); v.end(tt + 0.4); } };
    } else if (!on && this._beam) { this._beam.stop(); this._beam = null; }
  }
  missile(pos) { if (!this.ready || !this._gate('mis', 0.05)) return; const v = this._voice('sfx', pos, 0.5, 120); if (!v) return; const t = this.ctx.currentTime; const fl = this._noise(v.g, t, 0.8, 'bandpass', 800, 1, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.6, tt + 0.05); p.exponentialRampToValueAtTime(0.0001, tt + 0.75); }); fl.frequency.exponentialRampToValueAtTime(3000, t + 0.6); v.end(t + 0.85); }
  charge(pos, dur, low = 60) { if (!this.ready) return; const v = this._voice('sfx', pos, 0.8, 160, 0.5); if (!v) return; const t = this.ctx.currentTime; this._osc(v.g, t, dur, 'sawtooth', low, low * 6, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.3, tt + dur * 0.95); p.exponentialRampToValueAtTime(0.0001, tt + dur + 0.05); }); this._osc(v.g, t, dur, 'sine', low * 2, low * 12, (p, tt) => { p.setValueAtTime(0.0001, tt); p.exponentialRampToValueAtTime(0.15, tt + dur * 0.95); p.exponentialRampToValueAtTime(0.0001, tt + dur + 0.05); }); v.end(t + dur + 0.1); }
  // ---------- interface e alertas ----------
  ui(kind = 'click') {
    if (!this.ready) return; const v = this._voice('ui', null, 0.5, 1, 0); if (!v) return; const t = this.ctx.currentTime;
    if (kind === 'click') this._osc(v.g, t, 0.06, 'square', 1800, 1200, AudioEngine.perc(0.001, 0.12, 0.05));
    else if (kind === 'confirm') { this._osc(v.g, t, 0.1, 'triangle', 880, 880, AudioEngine.perc(0.002, 0.3, 0.08)); this._osc(v.g, t + 0.08, 0.14, 'triangle', 1320, 1320, AudioEngine.perc(0.002, 0.3, 0.12)); }
    else if (kind === 'deny') this._osc(v.g, t, 0.18, 'square', 220, 160, AudioEngine.perc(0.002, 0.15, 0.16));
    else if (kind === 'alert') { for (let i = 0; i < 2; i++) this._osc(v.g, t + i * 0.16, 0.12, 'square', 1040, 1040, AudioEngine.perc(0.002, 0.12, 0.1)); }
    else if (kind === 'critical') { for (let i = 0; i < 3; i++) this._osc(v.g, t + i * 0.12, 0.1, 'sawtooth', 700, 500, AudioEngine.perc(0.002, 0.18, 0.09)); }
    else if (kind === 'lock') this._osc(v.g, t, 0.12, 'sine', 1600, 2400, AudioEngine.perc(0.002, 0.2, 0.1));
    v.end(t + 0.5);
  }
  // ---------- laços contínuos: ventilação (temperatura) e núcleo (estado) ----------
  _loops() {
    const c = this.ctx;
    const fanSrc = c.createBufferSource(); fanSrc.buffer = this.noise; fanSrc.loop = true;
    this.fanF = c.createBiquadFilter(); this.fanF.type = 'bandpass'; this.fanF.frequency.value = 600; this.fanF.Q.value = 0.8;
    this.fanG = c.createGain(); this.fanG.gain.value = 0;
    fanSrc.connect(this.fanF); this.fanF.connect(this.fanG); this.fanG.connect(this.bus.machine); fanSrc.start();
    this.coreO1 = c.createOscillator(); this.coreO1.type = 'sine'; this.coreO1.frequency.value = 55;
    this.coreO2 = c.createOscillator(); this.coreO2.type = 'triangle'; this.coreO2.frequency.value = 110.6;
    this.coreG = c.createGain(); this.coreG.gain.value = 0;
    this.coreO1.connect(this.coreG); this.coreO2.connect(this.coreG); this.coreG.connect(this.bus.machine); this.coreO1.start(); this.coreO2.start();
    // servo contínuo: gemido de motor + atrito, nível e afinação pela velocidade angular das articulações
    this.servoO = c.createOscillator(); this.servoO.type = 'sawtooth'; this.servoO.frequency.value = 180;
    this.servoO2 = c.createOscillator(); this.servoO2.type = 'square'; this.servoO2.frequency.value = 271;
    const sf = this.servoF = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 700; sf.Q.value = 2.2;
    const sn = c.createBufferSource(); sn.buffer = this.noise; sn.loop = true; const snf = this.servoNF = c.createBiquadFilter(); snf.type = 'bandpass'; snf.frequency.value = 1800; snf.Q.value = 1.4;
    const so2 = c.createGain(); so2.gain.value = 0.35;
    this.servoG = c.createGain(); this.servoG.gain.value = 0;
    this.servoO.connect(sf); this.servoO2.connect(so2); so2.connect(sf); sf.connect(this.servoG); sn.connect(snf); snf.connect(this.servoG);
    this.servoG.connect(this.bus.machine); this.servoO.start(); this.servoO2.start(); sn.start(0, 0.7);
    // camada de timbre do núcleo: textura de ruído + zumbido, com modulação de amplitude (tremolo)
    this.coreMod = c.createGain(); this.coreMod.gain.value = 1;
    this.coreTex = c.createBiquadFilter(); this.coreTexG = c.createGain(); this.coreTexG.gain.value = 0;
    const tn = c.createBufferSource(); tn.buffer = this.noise; tn.loop = true; tn.connect(this.coreTex); this.coreTex.connect(this.coreTexG); this.coreTexG.connect(this.coreMod); tn.start(0, 1.3);
    this.coreBz = c.createOscillator(); this.coreBzG = c.createGain(); this.coreBzG.gain.value = 0; this.coreBz.connect(this.coreBzG); this.coreBzG.connect(this.coreMod); this.coreBz.start();
    this.coreLfo = c.createOscillator(); this.coreLfo.frequency.value = 1; this.coreLfoG = c.createGain(); this.coreLfoG.gain.value = 0;
    this.coreLfo.connect(this.coreLfoG); this.coreLfoG.connect(this.coreMod.gain); this.coreLfo.start();
    this.coreMod.connect(this.bus.machine);
    this.bossG = c.createGain(); this.bossG.gain.value = 0; this.bossO = c.createOscillator(); this.bossO.type = 'sawtooth'; this.bossO.frequency.value = 38;
    const bf = c.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 160; this.bossO.connect(bf); bf.connect(this.bossG); this.bossG.connect(this.bus.machine); this.bossO.start();
  }
  updateLoops(st) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    this.fanG.gain.setTargetAtTime(0.02 + (st.fan || 0) * 0.16, t, 0.3);
    this.fanF.frequency.setTargetAtTime(500 + (st.fan || 0) * 2200, t, 0.3);
    const P = CORE_TIMBRE[st.core] || CORE_TIMBRE.ignis, boost = st.boost || 0, pw = st.power ?? 1, act = st.coreActive || 0;
    this.coreG.gain.setTargetAtTime(pw * (0.035 + boost * 0.05), t, 0.2);
    this.coreO1.frequency.setTargetAtTime(P.base * (1 + boost * 0.5), t, 0.3);
    this.coreO2.frequency.setTargetAtTime(P.base * 2.011 * (1 + boost * 0.5) + (st.heat || 0) * 20, t, 0.3);
    if (st.core !== this.loopState.core) {   // troca de núcleo: reconfigura filtro, zumbido e modulação
      if (P.tex) { this.coreTex.type = P.tex[0]; this.coreTex.frequency.value = P.tex[1]; this.coreTex.Q.value = P.tex[2]; }
      this.coreBz.type = P.buzz[1]; this.coreBz.frequency.value = P.buzz[0];
      this.coreLfo.frequency.value = P.lfo[0] || 0.01; this.coreLfo.type = st.core === 'voltrix' ? 'square' : 'sine';
    }
    const lvl = pw * (1 + act * 1.6 + boost * 0.8);
    let crack = 1;
    if (P.crackle) { crack = Math.random() < 0.18 + act * 0.3 ? 1.6 + Math.random() * 2 : 0.25 + Math.random() * 0.4; }
    this.coreTexG.gain.setTargetAtTime(P.tex ? P.tex[3] * lvl * crack : 0, t, P.crackle ? 0.012 : 0.2);
    this.coreBzG.gain.setTargetAtTime(P.buzz[2] * lvl, t, 0.2);
    const depth = P.lfo[1] * (0.6 + act * 0.4);
    this.coreMod.gain.setTargetAtTime(1 - depth * 0.5, t, 0.2); this.coreLfoG.gain.setTargetAtTime(depth * 0.5, t, 0.2);
    // servo contínuo
    const sv = Math.min(1, Math.max(0, st.servo || 0)), load = st.load || 0;
    this.servoG.gain.setTargetAtTime(sv * (0.045 + load * 0.02), t, 0.06);
    this.servoO.frequency.setTargetAtTime(150 + sv * 260 - load * 30, t, 0.08);
    this.servoO2.frequency.setTargetAtTime((150 + sv * 260 - load * 30) * 1.507, t, 0.08);
    this.servoF.frequency.setTargetAtTime(500 + sv * 1400, t, 0.08);
    const L = this.loopState; L.servo = sv; L.core = st.core; L.coreActive = act; L.crackle = P.crackle ? crack : 0; L.lfoHz = P.lfo[0]; L.tex = P.tex ? P.tex[0] + ':' + P.tex[1] : 'none'; L.buzz = P.buzz[1] + ':' + P.buzz[0];
    this.bossG.gain.setTargetAtTime(st.bossNear ? 0.06 * st.bossNear : 0, t, 0.5);
  }
}
