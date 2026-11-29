// OVERDRIVE — Áudio sintetizado (WebAudio, sem samples externos): motor em camadas por RPM e carga,
// turbo/válvula de alívio, estouros, pneus por escorregamento, vento, nitro, impactos, rival com Doppler,
// interface e música procedural original. Volumes independentes.
import { clamp } from '../physics/math.js';

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null; this.ready = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.bus = { engine: ctx.createGain(), fx: ctx.createGain(), music: ctx.createGain(), ui: ctx.createGain() };
    for (const b of Object.values(this.bus)) b.connect(this.master);
    // ruído branco compartilhado
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.applyVolumes();
    this.ready = true;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const v = this.settings.volume || {};
    const m = v.master ?? 0.8;
    this.master.gain.value = m;
    this.bus.engine.gain.value = v.engine ?? 0.8;
    this.bus.fx.gain.value = v.fx ?? 0.8;
    this.bus.music.gain.value = v.music ?? 0.5;
    this.bus.ui.gain.value = v.ui ?? 0.6;
  }

  noise() { const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; n.start(); return n; }

  // ---------- voz de motor ----------
  createEngineVoice(carDef, out = this.bus.engine) {
    const ctx = this.ctx;
    const snd = carDef.engine.sound;
    const v = { cyl: carDef.engine.cyl, snd, turbo: !!carDef.engine.turbo, sc: !!carDef.engine.supercharger };
    v.out = ctx.createGain(); v.out.gain.value = 0; v.out.connect(out);
    v.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dest = v.pan ? (v.pan.connect(v.out), v.pan) : v.out;
    v.filter = ctx.createBiquadFilter(); v.filter.type = 'lowpass'; v.filter.Q.value = 2.2;
    v.shaper = ctx.createWaveShaper(); v.shaper.curve = distCurve(30 + snd.grit * 120); v.shaper.oversample = '2x';
    v.filter.connect(v.shaper); v.shaper.connect(dest);
    v.oscs = [];
    const mk = (type, gain, mult, det = 0) => {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g); g.connect(v.filter); o.start();
      v.oscs.push({ o, g, mult, base: gain });
    };
    mk('sawtooth', 0.5, 1);
    mk('square', 0.25 * snd.sub + 0.05, 0.5);
    mk('sawtooth', 0.22, 2, 7);
    mk('triangle', 0.18, 0.25);
    // admissão / ronco (ruído filtrado)
    v.nz = this.noise(); v.nzf = ctx.createBiquadFilter(); v.nzf.type = 'bandpass'; v.nzf.Q.value = 1.2;
    v.nzg = ctx.createGain(); v.nzg.gain.value = 0;
    v.nz.connect(v.nzf); v.nzf.connect(v.nzg); v.nzg.connect(dest);
    // turbo assobio
    if (v.turbo) {
      v.tb = ctx.createOscillator(); v.tb.type = 'sine'; v.tbg = ctx.createGain(); v.tbg.gain.value = 0;
      v.tb.connect(v.tbg); v.tbg.connect(dest); v.tb.start();
    }
    return v;
  }

  updateEngineVoice(v, rpm, load, boost, opts = {}) {
    if (!this.ctx || !v) return;
    const t = this.ctx.currentTime;
    const f = rpm / 60 * v.cyl / 2 * v.snd.base * (opts.pitch || 1);
    for (const o of v.oscs) o.o.frequency.setTargetAtTime(Math.max(20, f * o.mult), t, 0.012);
    const cutoff = 250 + (900 + 3800 * load) * v.snd.filter * (0.4 + rpm / 9000);
    v.filter.frequency.setTargetAtTime(cutoff, t, 0.03);
    const vol = (opts.gain ?? 1) * (0.18 + 0.32 * load + 0.12 * rpm / 8000);
    v.out.gain.setTargetAtTime(vol, t, 0.04);
    v.nzf.frequency.setTargetAtTime(f * 3, t, 0.03);
    v.nzg.gain.setTargetAtTime(0.06 + 0.25 * load * (rpm / 8000), t, 0.05);
    if (v.tb && v.sc) { v.tb.frequency.setTargetAtTime(700 + rpm * 0.75, t, 0.03); v.tbg.gain.setTargetAtTime(0.03 * (0.25 + load) * (0.4 + rpm / 9000) * (opts.gain ?? 1), t, 0.06); } // assobio do compressor (acompanha o giro)
    else if (v.tb) { v.tb.frequency.setTargetAtTime(2200 + boost * 5200, t, 0.05); v.tbg.gain.setTargetAtTime(Math.max(0, boost) * 0.05 * (0.3 + load), t, 0.08); }
    if (v.pan && opts.pan !== undefined) v.pan.pan.setTargetAtTime(clamp(opts.pan, -1, 1), t, 0.05);
  }

  stopVoice(v) {
    if (!v) return;
    try { v.oscs.forEach((o) => o.o.stop()); v.nz.stop(); v.tb && v.tb.stop(); v.out.disconnect(); } catch (e) { /* já parado */ }
  }

  // ---------- camadas do carro do jogador ----------
  startCar(carDef) {
    if (!this.ready) return;
    this.stopCar();
    const ctx = this.ctx;
    this.player = this.createEngineVoice(carDef);
    this.carDef = carDef;
    // pneus
    const tn = this.noise(); const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 950; tf.Q.value = 4;
    const tf2 = ctx.createBiquadFilter(); tf2.type = 'peaking'; tf2.frequency.value = 1600; tf2.gain.value = 8;
    const tg = ctx.createGain(); tg.gain.value = 0; tn.connect(tf); tf.connect(tf2); tf2.connect(tg); tg.connect(this.bus.fx);
    // ronco de superfície (grama/zebra)
    const rn = this.noise(); const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 220;
    const rg = ctx.createGain(); rg.gain.value = 0; rn.connect(rf); rf.connect(rg); rg.connect(this.bus.fx);
    // vento
    const wn = this.noise(); const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 600;
    const wg = ctx.createGain(); wg.gain.value = 0; wn.connect(wf); wf.connect(wg); wg.connect(this.bus.fx);
    // nitro
    const nn = this.noise(); const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = 0; nn.connect(nf); nf.connect(ng); ng.connect(this.bus.fx);
    this.layers = { tn, tg, tf, rn, rg, wn, wg, wf, nn, ng };
    this.rival = this.createEngineVoice(carDef, this.bus.fx);
  }

  stopCar() {
    if (this.player) this.stopVoice(this.player);
    if (this.rival) this.stopVoice(this.rival);
    if (this.layers) { for (const k of ['tn', 'rn', 'wn', 'nn']) try { this.layers[k].stop(); } catch (e) { /* */ } for (const k of ['tg', 'rg', 'wg', 'ng']) this.layers[k].disconnect(); }
    this.player = null; this.rival = null; this.layers = null;
  }

  updateCar(v, rival) {
    if (!this.ready || !this.player) return;
    const t = this.ctx.currentTime, L = this.layers;
    const e = v.engine;
    this.updateEngineVoice(this.player, e.rpm, clamp(e.throttle, 0, 1), e.boost / Math.max(0.5, v.rt.engine.turbo?.maxBoost || 1));
    // pneus: potência de escorregamento
    const slip = clamp(v.slipAudio / 60000, 0, 1);
    let rough = 0; for (const w of v.wheels) if (w.contact && w.surf >= 1) rough += 0.25;
    L.tg.gain.setTargetAtTime(slip * 0.5 * (rough > 0.3 ? 0.3 : 1), t, 0.05);
    L.tf.frequency.setTargetAtTime(700 + slip * 500, t, 0.1);
    L.rg.gain.setTargetAtTime(clamp(rough, 0, 1) * clamp(v.speed / 20, 0, 1) * 0.5, t, 0.05);
    const sp = v.speed;
    L.wg.gain.setTargetAtTime(clamp(sp * sp / 9000, 0, 0.55), t, 0.1);
    L.wf.frequency.setTargetAtTime(300 + sp * 25, t, 0.1);
    L.ng.gain.setTargetAtTime(v.nitroActive ? 0.22 : 0, t, 0.05);
    // eventos
    for (const ev of v.events) {
      if (ev.type === 'blowoff') this.burst(3200, 0.35 * ev.amount, 0.35, 'highpass');
      else if (ev.type === 'backfire') this.pop();
      else if (ev.type === 'shift') { this.click(0.12); if (this.carDef?.engine.sound.shiftPop) this.pop(); } // estalo seco na troca (DESORDEM)
      else if (ev.type === 'modeOn' && v.rt.mode?.flames) this.roar(v.rt.mode.flames); // rugido sintetizado do modo especial
      else if (ev.type === 'nitroOn' && this.carDef?.brand === 'desordem') this.roar('nitro');
      else if (ev.type === 'wall') this.thump(clamp(ev.impulse / 12000, 0.1, 1));
    }
    // rival mais próximo com Doppler
    if (rival && this.rival) {
      const { veh, dist, closing, pan } = rival;
      const doppler = clamp(343 / (343 - closing), 0.7, 1.4);
      this.updateEngineVoice(this.rival, veh.engine.rpm, clamp(veh.engine.throttle, 0, 1), 0, { pitch: doppler, gain: clamp(1 - dist / 90, 0, 1) * 0.6, pan });
    } else if (this.rival) this.rival.out.gain.setTargetAtTime(0, t, 0.1);
  }

  burst(freq, gain, dur, type = 'bandpass') {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  pop() { this.burst(180 + Math.random() * 200, 0.6, 0.09, 'lowpass'); }
  // rugido mecânico estilizado (sintetizado, não é gravação): serra grave modulada + ruído com filtro varrendo
  roar(kind = 'abyss') {
    if (!this.ready) return;
    const P = { abyss: [46, 2.2, 700, 0.55], hunter: [68, 1.2, 1500, 0.5], nitro: [58, 0.9, 1100, 0.32] }[kind] || [55, 1.2, 1000, 0.4];
    const [f0, dur, fc, amp] = P, ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + dur * 0.4); o.frequency.linearRampToValueAtTime(f0 * 0.8, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'abyss' ? 14 : 22; const lg = ctx.createGain(); lg.gain.value = f0 * 0.25; lfo.connect(lg); lg.connect(o.frequency);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.setValueAtTime(fc * 0.4, t); nf.frequency.exponentialRampToValueAtTime(fc, t + dur * 0.5); nf.Q.value = 1.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(fc * 0.5, t); f.frequency.exponentialRampToValueAtTime(fc * 1.6, t + dur * 0.5); f.frequency.exponentialRampToValueAtTime(fc * 0.4, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const sh = ctx.createWaveShaper(); sh.curve = distCurve(80);
    o.connect(f); n.connect(nf); nf.connect(f); f.connect(sh); sh.connect(g); g.connect(this.bus.fx);
    o.start(t); lfo.start(t); n.start(t, Math.random()); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05); n.stop(t + dur + 0.05);
  }
  thump(a) { this.burst(120, 0.9 * a, 0.25, 'lowpass'); this.burst(2400, 0.25 * a, 0.18, 'bandpass'); }
  click(a) { this.burst(900, a, 0.04, 'bandpass'); }

  ui(kind) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const map = { focus: [880, 0.04, 0.05], ok: [660, 0.08, 0.12], back: [330, 0.06, 0.1], error: [160, 0.1, 0.25], install: [520, 0.1, 0.3], record: [990, 0.12, 0.5], count: [440, 0.12, 0.25], go: [880, 0.15, 0.45] };
    const [f, a, d] = map[kind] || map.focus;
    o.type = kind === 'error' ? 'square' : 'triangle'; o.frequency.setValueAtTime(f, t);
    if (kind === 'install' || kind === 'record') o.frequency.exponentialRampToValueAtTime(f * 2, t + d);
    g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(g); g.connect(this.bus.ui); o.start(t); o.stop(t + d + 0.02);
  }

  // ---------- trilha sonora (arquivos do projeto em assets/music) ----------
  startPlaylist() {
    if (!this.ready) return;
    if (this.track) { if (this.track.paused) this.track.play().catch(() => {}); return; }
    this.order = shuffle(PLAYLIST.map((_, i) => i));
    this.trackPos = -1;
    this.track = new Audio();
    this.track.preload = 'auto';
    this.trackSrc = this.ctx.createMediaElementSource(this.track);
    this.trackSrc.connect(this.bus.music);
    this.track.addEventListener('ended', () => this.nextTrack());
    this.track.addEventListener('error', () => { this.failCount = (this.failCount || 0) + 1; if (this.failCount < PLAYLIST.length) this.nextTrack(); else { this.track = null; this.startMusic(); } });
    this.nextTrack();
  }
  nextTrack() {
    if (!this.track) return;
    this.trackPos = (this.trackPos + 1) % this.order.length;
    const t = PLAYLIST[this.order[this.trackPos]];
    this.track.src = t.file;
    this.track.play().then(() => { this.failCount = 0; this.onTrack && this.onTrack(t); }).catch(() => {});
  }
  pausePlaylist() { if (this.track) this.track.pause(); }
  get currentTrack() { return this.track && this.order ? PLAYLIST[this.order[this.trackPos]] : null; }

  // ---------- música procedural original (fallback se os arquivos não carregarem) ----------
  startMusic() {
    if (!this.ready || this.musicOn) return;
    this.musicOn = true;
    const ctx = this.ctx, bpm = 128, step = 60 / bpm / 4;
    const root = [45, 45, 41, 43]; // A, A, F, G
    let n = 0, next = ctx.currentTime + 0.1;
    const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const voice = (type, f, t, d, gain, cutoff) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff;
      const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
      o.connect(fl); fl.connect(g); g.connect(this.bus.music); o.start(t); o.stop(t + d + 0.02);
    };
    const kick = (t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(this.bus.music); o.start(t); o.stop(t + 0.32);
    };
    const hat = (t, a) => {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = ctx.createGain(); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      s.connect(f); f.connect(g); g.connect(this.bus.music); s.start(t, Math.random()); s.stop(t + 0.06);
    };
    const tick = () => {
      if (!this.musicOn) return;
      while (next < ctx.currentTime + 0.25) {
        const bar = Math.floor(n / 16) % 4, s = n % 16;
        const r = root[bar];
        if (s % 4 === 0) kick(next);
        if (s % 2 === 1) hat(next, s % 4 === 3 ? 0.08 : 0.04);
        if (s === 4 || s === 12) hat(next, 0.12);
        if (s % 2 === 0) voice('sawtooth', midi(r - 12 + (s % 8 === 6 ? 12 : 0)), next, step * 1.8, 0.16, 500 + 300 * Math.sin(n / 20));
        if ([0, 3, 6, 10, 12].includes(s)) voice('square', midi(r + 12 + [0, 3, 7, 10, 7][[0, 3, 6, 10, 12].indexOf(s)]), next, step * 1.5, 0.05, 2200);
        next += step; n++;
      }
      this.musicTimer = setTimeout(tick, 60);
    };
    tick();
  }
  stopMusic() { this.musicOn = false; clearTimeout(this.musicTimer); }
}

export const PLAYLIST = [
  { title: 'Throttle Stuck Open', file: 'assets/music/throttle_stuck_open.mp3' },
  { title: 'Redline Surge', file: 'assets/music/redline_surge.mp3' },
  { title: 'Asphalt Venom', file: 'assets/music/asphalt_venom.mp3' },
  { title: 'Pinned at the Redline', file: 'assets/music/pinned_at_the_redline.mp3' },
  { title: 'Asphalt Grip', file: 'assets/music/asphalt_grip.mp3' },
];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function distCurve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (3 + k) * x * 20 * Math.PI / 180 / (Math.PI + k * Math.abs(x)); }
  return c;
}
