// OVERDRIVE — Rally Chaos: música rock dinâmica sintetizada (Web Audio, sem arquivos). Camadas em loop sincronizado:
// bateria (sempre), baixo, guitarra distorcida em power chords e solo; a INTENSIDADE (0..1) vem do combo, da
// proximidade de inimigos, da vida baixa e do chefe — cada camada entra/sai com rampa suave. Agendamento à frente
// (look-ahead) pelo relógio do áudio, para não depender da taxa de quadros. Desligável no menu.
const BPM = 142, STEP = 60 / BPM / 4;               // semicolcheias
const RIFF = [40, 40, 43, 40, 45, 40, 46, 45];        // E2 E2 G2 E2 A2 E2 Bb2 A2 (uma nota por colcheia)
const LEAD = [64, 67, 69, 70, 69, 67, 64, 62, 64, 67, 71, 69, 67, 64, 62, 59];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class ChaosMusic {
  constructor(audio) {
    this.a = audio; const ctx = audio.ctx; this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(audio.bus.music);
    const mk = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.out); return g; };
    this.L = { drums: mk(), bass: mk(), gtr: mk(), lead: mk() };
    // distorção da guitarra
    this.shaper = ctx.createWaveShaper(); const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; c[i] = Math.tanh(x * 6); } this.shaper.curve = c;
    this.gtrLP = ctx.createBiquadFilter(); this.gtrLP.type = 'lowpass'; this.gtrLP.frequency.value = 3200;
    this.shaper.connect(this.gtrLP); this.gtrLP.connect(this.L.gtr);
    this.step = 0; this.next = 0; this.level = 0; this.on = false;
  }
  start() { if (this.on) return; this.on = true; this.next = this.ctx.currentTime + 0.1; this.step = 0; this.timer = setInterval(() => this.schedule(), 40); this.out.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.5); }
  stop() { this.on = false; clearInterval(this.timer); this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); }
  pause(p) { this.out.gain.setTargetAtTime(p || !this.on ? 0 : 0.55, this.ctx.currentTime, 0.1); }
  dispose() { this.stop(); setTimeout(() => { try { this.out.disconnect(); } catch { /* */ } }, 600); }
  // intensidade 0..1 → volume de cada camada (com rampa)
  setIntensity(x) {
    this.level += (x - this.level) * 0.05;
    const t = this.ctx.currentTime, k = this.level, r = (a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
    this.L.drums.gain.setTargetAtTime(0.35 + 0.25 * k, t, 0.3);
    this.L.bass.gain.setTargetAtTime(0.5 * r(0.12, 0.3), t, 0.4);
    this.L.gtr.gain.setTargetAtTime(0.22 * r(0.35, 0.55), t, 0.4);
    this.L.lead.gain.setTargetAtTime(0.12 * r(0.7, 0.9), t, 0.5);
  }
  schedule() {
    const ctx = this.ctx;
    while (this.next < ctx.currentTime + 0.15) { this.play(this.step, this.next); this.next += STEP; this.step = (this.step + 1) % 64; }
  }
  play(s, t) {
    const ctx = this.ctx, b = s % 16;
    // bateria: bumbo nos tempos 1 e 3 (+ síncope), caixa no 2 e 4, chimbal em colcheias
    if (b === 0 || b === 8 || b === 10) this.kick(t);
    if (b === 4 || b === 12) this.snare(t);
    if (b % 2 === 0) this.hat(t, b % 4 === 2 ? 0.05 : 0.03);
    // baixo e guitarra: riff em colcheias
    if (s % 2 === 0) {
      const n = RIFF[(s / 2) % RIFF.length];
      this.tone(this.L.bass, 'sawtooth', mtof(n - 12), t, STEP * 1.8, 0.5, 900);
      this.chord(n, t);
    }
    // solo: semicolcheias na segunda metade do ciclo
    if (s >= 32 && this.level > 0.65) this.tone(this.L.lead, 'square', mtof(LEAD[s % 16] + 12), t, STEP * 0.9, 0.25, 4000);
  }
  tone(dest, type, f, t, dur, g, lp) {
    const ctx = this.ctx, o = ctx.createOscillator(), e = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = lp;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(e); e.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  chord(n, t) { // power chord (tônica + quinta + oitava) pela distorção
    const ctx = this.ctx, e = ctx.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.3, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.9);
    e.connect(this.shaper);
    for (const d of [0, 7, 12]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n + d) * (1 + (Math.random() - 0.5) * 0.004); o.connect(e); o.start(t); o.stop(t + STEP * 2); }
  }
  kick(t) { const ctx = this.ctx, o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(e); e.connect(this.L.drums); o.start(t); o.stop(t + 0.22); }
  noise(t, dur, g, f, type) { const ctx = this.ctx, n = ctx.createBufferSource(); n.buffer = this.a.noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const e = ctx.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur); n.connect(fl); fl.connect(e); e.connect(this.L.drums); n.start(t, Math.random()); n.stop(t + dur + 0.02); }
  snare(t) { this.noise(t, 0.16, 0.5, 1800, 'bandpass'); }
  hat(t, g) { this.noise(t, 0.04, g * 3, 8000, 'highpass'); }
}
