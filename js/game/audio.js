// OVERDRIVE — AudioEngine (Web Audio, 100 % SINTETIZADO — não há gravações no projeto).
// Arquitetura: perfis por veículo em js/data/audioProfiles.js; buses separados (motor, efeitos, ambiente,
// música, interface) → compressor → limitador. Motor: harmônicos de combustão por PeriodicWave (frequência
// de ignição = cilindros·RPM/120, ênfase de ordens por arquitetura), três timbres (baixa/média/alta)
// com crossfade equal-power, caminhos separados de carga e desaceleração, admissão, escape, turbo/compressor
// (só se instalados), câmbio. Transientes com variação e cooldown. Assinaturas: TEMPEST (trovões e
// relâmpagos, timbre por modelo) e DESORDEM (rosnado e uivo por formantes, ligados ao RPM e à carga).
// Efeitos: pneus (rolagem, patinagem, drift, travamento), suspensão (batente, aterrissagem), freios (chiado,
// ABS), colisões por energia (metal, vidro), vento, chuva, túnel (reverb), nitro (início/sustentação/fim).
import { clamp } from '../physics/math.js';
import { audioProfileFor } from '../data/audioProfiles.js';

const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null; this.ready = false;
    this.cool = {}; // cooldown de transientes
  }

  init(offline = null) { // offline: OfflineAudioContext (bancada de testes / exportação de amostras)
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !offline) return;
    const ctx = this.ctx = offline || new AC();
    // master: graves opcionais → compressor → limitador
    this.master = ctx.createGain();
    this.lowCut = ctx.createBiquadFilter(); this.lowCut.type = 'lowshelf'; this.lowCut.frequency.value = 140; this.lowCut.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(this.lowCut); this.lowCut.connect(comp); comp.connect(lim); lim.connect(ctx.destination);
    this.bus = { engine: ctx.createGain(), fx: ctx.createGain(), ambient: ctx.createGain(), music: ctx.createGain(), ui: ctx.createGain() };
    for (const b of Object.values(this.bus)) b.connect(this.master);
    // filtro de câmera interna no motor (abafa agudos, reforça vibração)
    this.viewLP = ctx.createBiquadFilter(); this.viewLP.type = 'lowpass'; this.viewLP.frequency.value = 18000;
    this.viewLS = ctx.createBiquadFilter(); this.viewLS.type = 'lowshelf'; this.viewLS.frequency.value = 160; this.viewLS.gain.value = 0;
    this.engineIn = ctx.createGain(); this.engineIn.connect(this.viewLP); this.viewLP.connect(this.viewLS); this.viewLS.connect(this.bus.engine);
    // ruído compartilhado
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // reverberação (resposta ao impulso gerada): trovões e túnel
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.makeIR(2.8, 2.2);
    this.revIn = ctx.createGain(); this.revIn.gain.value = 1; this.revIn.connect(this.reverb);
    this.revOut = ctx.createGain(); this.revOut.gain.value = 0.55; this.reverb.connect(this.revOut); this.revOut.connect(this.bus.fx);
    this.tunnelSend = ctx.createGain(); this.tunnelSend.gain.value = 0; this.viewLS.connect(this.tunnelSend); this.tunnelSend.connect(this.revIn);
    this.applyVolumes();
    // app em segundo plano: suspende o áudio
    if (!offline) document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
    this.ready = true;
  }

  makeIR(secs, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * secs), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return ir;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const v = this.settings.volume || {};
    this.master.gain.value = v.master ?? 0.8;
    this.bus.engine.gain.value = v.engine ?? 0.8;
    this.bus.fx.gain.value = v.fx ?? 0.8;
    this.bus.ambient.gain.value = v.ambient ?? 0.6;
    this.bus.music.gain.value = v.music ?? 0.5;
    this.bus.ui.gain.value = v.ui ?? 0.6;
    this.lowCut.gain.value = this.settings.reduceBass ? -10 : 0; // opção: reduzir graves/estrondos
  }

  noise() { const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; n.start(0, Math.random() * 1.5); return n; }
  ok(key, cd) { const t = this.ctx.currentTime; if ((this.cool[key] || 0) > t) return false; this.cool[key] = t + cd; return true; }

  // ---------- voz de motor (perfil) ----------
  createEngineVoice(carDef, out = this.engineIn, opts = {}) {
    const ctx = this.ctx, P = audioProfileFor(carDef, opts.rt);
    const v = { P, lite: !!opts.lite };
    v.out = ctx.createGain(); v.out.gain.value = 0; v.out.connect(out);
    v.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dest = v.pan ? (v.pan.connect(v.out), v.pan) : v.out;
    // três timbres (PeriodicWave) com crossfade equal-power
    const wave = (arr) => { const imag = new Float32Array(arr.length); return ctx.createPeriodicWave(arr, imag, { disableNormalization: false }); };
    const mix = ctx.createGain();
    v.osc = ['low', 'mid', 'high'].map((k) => { const o = ctx.createOscillator(); o.setPeriodicWave(wave(P.timbre[k])); const g = ctx.createGain(); g.gain.value = 0; o.connect(g); g.connect(mix); o.start(); return { o, g }; });
    // caminho em carga (saturado, brilhante) e desaceleração (abafado)
    v.onG = ctx.createGain(); v.offG = ctx.createGain();
    v.shaper = ctx.createWaveShaper(); v.shaper.curve = distCurve(20 + P.exhaust.grit * 140); v.shaper.oversample = '2x';
    v.onLP = ctx.createBiquadFilter(); v.onLP.type = 'lowpass'; v.onLP.Q.value = 1.2;
    v.offLP = ctx.createBiquadFilter(); v.offLP.type = 'lowpass'; v.offLP.Q.value = 0.8;
    mix.connect(v.onG); mix.connect(v.offG);
    v.onG.connect(v.shaper); v.shaper.connect(v.onLP); v.onLP.connect(dest);
    v.offG.connect(v.offLP); v.offLP.connect(dest);
    // escape (ruído na frequência de ignição) e admissão
    v.exN = this.noise(); v.exF = ctx.createBiquadFilter(); v.exF.type = 'bandpass'; v.exF.Q.value = 1.4; v.exG = ctx.createGain(); v.exG.gain.value = 0;
    v.exN.connect(v.exF); v.exF.connect(v.exG); v.exG.connect(dest);
    if (!v.lite) {
      v.inN = this.noise(); v.inF = ctx.createBiquadFilter(); v.inF.type = 'bandpass'; v.inF.Q.value = 2; v.inG = ctx.createGain(); v.inG.gain.value = 0;
      v.inN.connect(v.inF); v.inF.connect(v.inG); v.inG.connect(dest);
      // câmbio (engrenagens retas nos sequenciais)
      v.gw = ctx.createOscillator(); v.gw.type = 'triangle'; v.gwG = ctx.createGain(); v.gwG.gain.value = 0; v.gw.connect(v.gwG); v.gwG.connect(dest); v.gw.start();
    }
    // sobrealimentação: só se instalada no runtime
    if (P.induction !== 'na') { v.tb = ctx.createOscillator(); v.tb.type = 'sine'; v.tbg = ctx.createGain(); v.tbg.gain.value = 0; v.tb.connect(v.tbg); v.tbg.connect(dest); v.tb.start(); }
    // assinatura DESORDEM: rosnado (AM áspero + formantes) e uivo (formantes que sobem com o RPM)
    if (P.signature?.type === 'wolf' && !v.lite) {
      const ap = P.signature.timbre === 'apocalipse';
      v.wolf = { ap };
      const gr = ctx.createOscillator(); gr.type = 'sawtooth'; gr.frequency.value = ap ? 52 : 66;
      const am = ctx.createGain(); am.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.frequency.value = ap ? 23 : 29; const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG); lfoG.connect(am.gain); lfo.start();
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = ap ? 300 : 380; f1.Q.value = 3;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = ap ? 780 : 950; f2.Q.value = 4;
      const gG = ctx.createGain(); gG.gain.value = 0;
      gr.connect(am); am.connect(f1); am.connect(f2); f1.connect(gG); f2.connect(gG); gG.connect(dest); gr.start();
      const hw = ctx.createOscillator(); hw.type = 'sawtooth'; const vib = ctx.createOscillator(); vib.frequency.value = 5.2; const vibG = ctx.createGain(); vibG.gain.value = 6; vib.connect(vibG); vibG.connect(hw.frequency); vib.start();
      const h1 = ctx.createBiquadFilter(); h1.type = 'bandpass'; h1.Q.value = 7; const h2 = ctx.createBiquadFilter(); h2.type = 'bandpass'; h2.Q.value = 9;
      const hG = ctx.createGain(); hG.gain.value = 0;
      hw.connect(h1); hw.connect(h2); h1.connect(hG); h2.connect(hG); hG.connect(dest); hw.start();
      const br = this.noise(); const bF = ctx.createBiquadFilter(); bF.type = 'bandpass'; bF.frequency.value = 520; bF.Q.value = 1.5; const bG = ctx.createGain(); bG.gain.value = 0; br.connect(bF); bF.connect(bG); bG.connect(dest);
      Object.assign(v.wolf, { gr, lfo, gG, hw, vib, h1, h2, hG, br, bG });
    }
    return v;
  }

  updateEngineVoice(v, rpm, load, boost, opts = {}) {
    if (!this.ctx || !v) return;
    const t = this.ctx.currentTime, P = v.P, T = 0.05;
    const pitch = (opts.pitch || 1) * P.pitch;
    const f0 = Math.max(2, rpm / 120 * pitch);                    // base: ciclo de 4 tempos (h = cyl é a ignição)
    const fire = f0 * P.cyl;
    const x = clamp((rpm - P.ref.idle) / (P.ref.high - P.ref.idle), 0, 1);
    // equal-power: baixa→média (0..0.5) e média→alta (0.5..1)
    const wl = x < 0.5 ? Math.cos(x / 0.5 * Math.PI / 2) : 0;
    const wm = x < 0.5 ? Math.sin(x / 0.5 * Math.PI / 2) : Math.cos((x - 0.5) / 0.5 * Math.PI / 2);
    const wh = x < 0.5 ? 0 : Math.sin((x - 0.5) / 0.5 * Math.PI / 2);
    [wl, wm, wh].forEach((w, i) => { v.osc[i].o.frequency.setTargetAtTime(f0, t, 0.012); v.osc[i].g.gain.setTargetAtTime(w * 0.55, t, T); });
    const L = clamp(load, 0, 1);
    v.onG.gain.setTargetAtTime(0.25 + 0.75 * L, t, T); v.offG.gain.setTargetAtTime(0.9 * (1 - L) + 0.1, t, T);
    v.onLP.frequency.setTargetAtTime((600 + 5200 * x * (0.5 + 0.5 * L)) * P.filter, t, T);
    v.offLP.frequency.setTargetAtTime((240 + 900 * x) * P.filter, t, T);
    const vol = (opts.gain ?? 1) * (0.2 + 0.3 * L + 0.14 * x) * (opts.limiter ? 0.45 : 1);
    v.out.gain.setTargetAtTime(vol, t, opts.limiter ? 0.008 : 0.04);
    v.exF.frequency.setTargetAtTime(Math.min(4000, fire * 1.5), t, T); v.exG.gain.setTargetAtTime((0.03 + 0.12 * L * (0.3 + x)) * P.exhaust.weight, t, T);
    if (v.inG) { v.inF.frequency.setTargetAtTime(700 + 1900 * x, t, T); v.inG.gain.setTargetAtTime(0.035 * L * (0.3 + x) * (P.induction === 'na' ? 1.4 : 0.8), t, T); }
    if (v.gwG) { v.gw.frequency.setTargetAtTime(rpm / 60 * 3.1 * pitch, t, T); v.gwG.gain.setTargetAtTime((P.seq ? 0.02 : 0.008) * (0.3 + L) * x, t, T); }
    if (v.tb) {
      if (P.induction === 'sc') { v.tb.frequency.setTargetAtTime(700 + rpm * 0.75, t, 0.03); v.tbg.gain.setTargetAtTime(0.016 * (0.2 + L) * (0.4 + rpm / 9000) * (opts.gain ?? 1), t, 0.06); }
      else { v.tb.frequency.setTargetAtTime(2200 + boost * 5200, t, T); v.tbg.gain.setTargetAtTime(Math.max(0, boost) * (P.signature?.timbre === 'long' ? 0.014 : 0.03) * (0.3 + L), t, 0.08); }
    }
    if (v.wolf) {
      const W = v.wolf, od = opts.overdrive || 0;
      W.gG.gain.setTargetAtTime((W.ap ? 0.16 : 0.11) * Math.pow(1 - x, 1.3) * (0.25 + L) * (1 + od * 0.6), t, T);
      W.gr.frequency.setTargetAtTime((W.ap ? 46 : 60) + x * 30, t, T);
      const hf = fire * (W.ap ? 0.5 : 0.75);
      W.hw.frequency.setTargetAtTime(Math.max(60, hf), t, T);
      W.h1.frequency.setTargetAtTime((W.ap ? 380 : 480) + x * (W.ap ? 420 : 700), t, T); W.h2.frequency.setTargetAtTime((W.ap ? 800 : 1000) + x * (W.ap ? 500 : 900), t, T);
      W.hG.gain.setTargetAtTime((W.ap ? 0.05 : 0.065) * sstep(0.5, 0.95, x) * L * (1 + od * 0.8), t, T);
      W.bG.gain.setTargetAtTime(0.03 * L * (0.4 + x), t, T);
    }
    if (v.pan && opts.pan !== undefined) v.pan.pan.setTargetAtTime(clamp(opts.pan, -1, 1), t, 0.05);
  }

  stopVoice(v) {
    if (!v) return;
    const stop = (n) => { try { n && n.stop(); } catch (e) { /* já parado */ } };
    v.osc.forEach((o) => stop(o.o)); stop(v.exN); stop(v.inN); stop(v.gw); stop(v.tb);
    if (v.wolf) { const W = v.wolf; [W.gr, W.lfo, W.hw, W.vib, W.br].forEach(stop); }
    try { v.out.disconnect(); } catch (e) { /* */ }
  }

  // ---------- camadas do carro do jogador ----------
  startCar(carDef, rt, opts = {}) {
    if (!this.ready) return;
    this.stopCar();
    const ctx = this.ctx;
    this.carDef = carDef;
    this.player = this.createEngineVoice(carDef, this.engineIn, { rt });
    const P = this.player.P;
    const layer = (type, freq, q, bus) => { const n = this.noise(); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; n.connect(f); f.connect(g); g.connect(bus); return { n, f, g }; };
    this.layers = {
      tire: layer('bandpass', 950, 4, this.bus.fx), lock: layer('bandpass', 1900, 6, this.bus.fx), roll: layer('lowpass', 180, 0.7, this.bus.fx),
      gravel: layer('bandpass', 1200, 0.8, this.bus.fx), wind: layer('lowpass', 600, 0.7, this.bus.ambient), rain: layer('highpass', 2500, 0.5, this.bus.ambient),
      nitro: layer('bandpass', 2600, 0.8, this.bus.fx),
    };
    const sq = ctx.createOscillator(); sq.type = 'sine'; sq.frequency.value = 3300; const sqG = ctx.createGain(); sqG.gain.value = 0; sq.connect(sqG); sqG.connect(this.bus.fx); sq.start();
    this.layers.squeal = { o: sq, g: sqG };
    this.rival = this.createEngineVoice(carDef, this.bus.fx, { lite: true, rt });
    this.prev = { gear: 1, air: 0, bottom: false, nitro: false, mode: false };
    this.sigT = 6 + Math.random() * 6; this.crackAcc = 0;
    // transiente de partida: motor de arranque + "pega" + assinatura (no grid, só quando o jogador liga o motor)
    if (!opts.engineOff) this.starter(P);
  }

  stopCar() {
    if (this.player?.sigL) { const S = this.player.sigL; try { S.n.stop(); } catch (e) { /* */ } S.osc.forEach((q) => { try { q.o.stop(); } catch (e) { /* */ } }); S.g.disconnect(); this.player.sigL = null; }
    if (this.player) {
      const P = this.player.P;
      if (P.signature?.type === 'thunder') this.thunder(0.25, 0.8, P.signature.timbre); // último pulso
      if (P.signature?.type === 'wolf') this.growl(0.25, 0.9, -1);                         // rosnado dissipado
      this.stopVoice(this.player);
    }
    if (this.rival) this.stopVoice(this.rival);
    if (this.layers) { for (const k of Object.keys(this.layers)) { const L = this.layers[k]; try { (L.n || L.o).stop(); } catch (e) { /* */ } try { L.g.disconnect(); } catch (e) { /* */ } } }
    this.player = null; this.rival = null; this.layers = null;
  }

  // view: 'interior' abafa agudos e reforça graves; tunnel: 0..1 (reverberação); wet: chuva
  updateCar(v, rival, env = {}) {
    if (!this.ready || !this.player) return;
    const t = this.ctx.currentTime, L = this.layers, P = this.player.P, e = v.engine;
    const interior = env.view === 'interior';
    this.viewLP.frequency.setTargetAtTime(interior ? 1900 : 18000, t, 0.1); this.viewLS.gain.setTargetAtTime(interior ? 5 : 0, t, 0.1);
    this.tunnelSend.gain.setTargetAtTime(env.tunnel ? 0.35 : 0, t, 0.25);
    const od = v.modeRamp || 0;
    const x = clamp((e.rpm - P.ref.idle) / (P.ref.high - P.ref.idle), 0, 1), load = clamp(e.throttle, 0, 1);
    // motor desligado (grid): voz muda; o arranque toca como transiente no evento 'ignition'
    const engGain = v.engineOn ? 1 : 0;
    this.updateEngineVoice(this.player, Math.max(e.rpm, 300), load, e.boost / Math.max(0.5, v.rt.engine.turbo?.maxBoost || 1), { limiter: e.limiterT > 0, overdrive: od, gain: (interior ? 1.1 : 1) * engGain });
    // pneus: patinagem/drift (tom pelo ângulo), travamento, rolagem por superfície, cascalho
    const slip = clamp(v.slipAudio / 60000, 0, 1);
    let rough = 0, lock = 0, abs = 0;
    for (const w of v.wheels) { if (w.contact && w.surf >= 2) rough += 0.25; if (w.contact && w.sx < -0.35 && Math.abs(w.vx) > 3) lock += 0.25; if ((w.abs ?? 1) < 0.97) abs = 1; }
    L.tire.g.gain.setTargetAtTime(slip * 0.5 * (rough > 0.3 ? 0.3 : 1), t, 0.05);
    L.tire.f.frequency.setTargetAtTime(700 + slip * 500 + Math.min(0.6, Math.abs(v.beta)) * 600, t, 0.1);
    L.lock.g.gain.setTargetAtTime(lock * 0.35, t, 0.04);
    const sp = v.speed;
    L.roll.g.gain.setTargetAtTime(clamp(sp / 40, 0, 1) * 0.12 + clamp(rough, 0, 1) * clamp(sp / 20, 0, 1) * 0.35, t, 0.05);
    L.gravel.g.gain.setTargetAtTime(clamp(rough, 0, 1) * clamp(sp / 15, 0, 1) * 0.3, t, 0.08);
    L.wind.g.gain.setTargetAtTime(clamp(sp * sp / 5500, 0, 0.65) * (interior ? 0.6 : 1), t, 0.1); L.wind.f.frequency.setTargetAtTime(350 + sp * 32, t, 0.1); // vento mais presente: sensação de velocidade
    L.rain.g.gain.setTargetAtTime(env.wet ? 0.08 + clamp(sp / 60, 0, 1) * 0.08 : 0, t, 0.4);
    // freios: chiado em baixa velocidade com disco quente; ABS em pulsos
    const hot = v.wheels.reduce((m, w) => Math.max(m, w.bTemp || 0), 0);
    L.squeal.g.gain.setTargetAtTime(v.brk > 0.3 && sp > 0.8 && sp < 9 && hot > 180 ? 0.012 : 0, t, 0.08);
    if (abs && v.brk > 0.3 && this.ok('abs', 0.07)) this.burst(260, 0.12, 0.03, 'lowpass');
    // nitro: sustentação + início/fim
    L.nitro.g.gain.setTargetAtTime(v.nitroActive ? 0.2 : 0, t, 0.05);
    if (v.nitroActive && !this.prev.nitro) this.whoosh(true);
    if (!v.nitroActive && this.prev.nitro) this.whoosh(false);
    // suspensão: batente e aterrissagem (com cooldown)
    const bottom = v.wheels.some((w) => w.bottomed);
    if (bottom && !this.prev.bottom && this.ok('bottom', 0.3)) this.thump(0.35);
    if (this.prev.air > 0.3 && v.airTime === 0 && this.ok('land', 0.4)) this.thump(clamp(this.prev.air, 0.4, 1));
    this.prev.bottom = bottom; this.prev.air = v.airTime;
    // assinaturas contínuas
    const sig = P.signature;
    if (sig?.type === 'thunder') this.thunderEngine(v, sig.timbre, x, load, od, sp);
    if (sig && ['fire', 'celestial', 'wind', 'spectral', 'chaos', 'dual'].includes(sig.type)) this.sigEngine(v, sig, x, load, od, sp);
    // eventos do veículo
    for (const ev of v.events) {
      if (ev.type === 'blowoff') this.burst(3200, 0.35 * ev.amount, 0.35, 'highpass');
      else if (ev.type === 'backfire') { if (this.ok('pop', 0.08)) this.pop(P); if (sig?.type === 'thunder' && this.ok('decelThunder', sig.timbre === 'long' ? 2.5 : 1.6)) this.thunder(0.35, sig.timbre === 'long' ? 1.8 : 0.7, sig.timbre); if (sig?.type === 'wolf' && this.ok('pgrowl', 0.6)) this.growl(0.25, 0.25, 0); }
      else if (ev.type === 'shift') {
        const down = ev.gear < this.prev.gear && ev.gear > 0; this.prev.gear = ev.gear;
        this.click(0.12);
        if (P.shiftPop && !down) { this.pop(P); if (v.pul) setTimeout(() => this.pop(P), 45); } // PULSAR: estalos duplos
        if (down) this.blip(P);
        if (sig?.type === 'thunder') { if (down) this.thunder(0.22, 0.6, sig.timbre); else this.crack(sig.timbre === 'lightning' ? 0.3 : 0.22); }
        if (sig?.type === 'wolf') { if (down) this.growl(0.3, 0.45, -1); else this.bite(); }
      }
      else if (ev.type === 'limiter') { if (sig?.type === 'thunder' && sig.timbre === 'lightning' && this.ok('elcut', 0.12)) this.crack(0.18); }
      else if (ev.type === 'wall') this.impact(ev.impulse);
      else if (ev.type === 'modeOn') {
        if (sig?.type === 'thunder') { this.thunder(0.6, sig.timbre === 'long' ? 3 : 1.4, sig.timbre); this.crack(0.35); }
        else if (v.rt.mode?.flames) this.roar(v.rt.mode.flames);
      }
      else if (ev.type === 'nitroOn' && v.pul) { const k = v.pul.active; if (k !== 'R') this.burst(4400, 0.22, 0.5, 'highpass'); if (k !== 'F') { this.burst(320, 0.45, 0.7, 'lowpass'); this.thump(0.35); } } // PULSAR: nitro dianteiro agudo, traseiro grave
      else if (ev.type === 'pulsarBurst') { this.flameJet('intense', 0.9); this.thump(0.6); }
      else if (ev.type === 'pulsarBurstDenied') this.click?.(0.15);
      else if (ev.type === 'stabilizer' && this.ok('stab', 0.4)) { this.burst(650, 0.12, 0.25, 'bandpass'); this.burst(2200, 0.05, 0.12, 'bandpass'); } // acionamento hidráulico
      else if (ev.type === 'nitroOn') { if (sig?.type === 'wolf') this.roar('nitro'); if (sig?.type === 'thunder') this.discharge(); if (sig?.type === 'fire') this.flameJet(sig.timbre, 0.9); }
      else if (ev.type === 'lamento') this.souls(1.6, 0.4);                       // CELESTE Underworld: descarga (transiente único)
      else if (ev.type === 'rejeicao' && this.ok('reject', 1)) { this.souls(0.5, 0.25); this.impact(9000); }
      else if (ev.type === 'cleaver' && this.ok('cleave', 1)) this.windCut(0.45);
      else if (ev.type === 'drive') this.click(0.2);
    }
    this.prev.nitro = v.nitroActive;
    // rival mais próximo com Doppler
    if (rival && this.rival) {
      const { veh, dist, closing, pan } = rival;
      const doppler = clamp(343 / (343 - closing), 0.75, 1.3);
      this.updateEngineVoice(this.rival, Math.max(veh.engine.rpm, 300), clamp(veh.engine.throttle, 0, 1), 0, { pitch: doppler, gain: clamp(1 - dist / 90, 0, 1) * 0.6 * (veh.engineOn === false ? 0 : 1), pan });
    } else if (this.rival) this.rival.out.gain.setTargetAtTime(0, t, 0.1);
  }

  // ---------- TEMPEST: Thunder Engine ----------
  thunderEngine(v, timbre, x, load, od, sp) {
    const dt = 1 / 60;
    // marcha lenta: trovão distante discreto e esparso
    if (x < 0.08 && sp < 2) { this.sigT -= dt; if (this.sigT <= 0) { this.sigT = 9 + Math.random() * 7; this.thunder(0.1, timbre === 'long' ? 2.6 : 1.4, timbre, true); } }
    // média/alta: descargas elétricas proporcionais à carga (relâmpago = rápidas e agudas; seco = regulares; longo = raras)
    const rate = { dry: 3.2, long: 1.2, lightning: 6.5 }[timbre] * sstep(0.3, 1, x) * load * (1 + od * 1.2);
    this.crackAcc += rate * dt;
    if (this.crackAcc >= 1) { this.crackAcc -= 1 + (timbre === 'dry' ? 0 : Math.random() * 0.5); this.crack(0.08 + 0.1 * x + 0.08 * od); }
  }
  // trovão: ruído com rajadas internas, varredura grave e reverberação (distante = mais abafado)
  thunder(gain, dur, timbre = 'dry', distant = false) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    const top = distant ? 380 : timbre === 'lightning' ? 2600 : timbre === 'long' ? 700 : 1400;
    f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(timbre === 'long' ? 70 : 120, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    const bursts = timbre === 'long' ? 5 : timbre === 'lightning' ? 3 : 2;
    for (let i = 0; i < bursts; i++) { const tt = t + (i === 0 ? 0.005 : Math.random() * dur * 0.6); g.gain.setTargetAtTime(gain * (i ? 0.6 + Math.random() * 0.4 : 1), tt, 0.01); g.gain.setTargetAtTime(0.0001, tt + 0.03, dur / (bursts * 1.5)); }
    const rv = ctx.createGain(); rv.gain.value = distant ? 0.9 : 0.6;
    n.connect(f); f.connect(g); g.connect(this.bus.fx); g.connect(rv); rv.connect(this.revIn);
    n.start(t, Math.random()); n.stop(t + dur + 0.2);
  }
  crack(gain) { this.burst(4200 + Math.random() * 2500, gain, 0.025 + Math.random() * 0.02, 'highpass'); }
  discharge() { // nitro TEMPEST: descarga crescente
    const ctx = this.ctx, t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(6000, t + 0.6);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + 0.85);
    for (let i = 0; i < 4; i++) setTimeout(() => this.crack(0.2), 120 + i * 110);
  }

  // ---------- MINOGON (fogo) e CELESTE: camadas contínuas fundidas ao motor + transientes ----------
  // fire: crepitação de brasas (estalos aleatórios pela carga/RPM) + sopro de chama (ruído filtrado); largada: uma explosão
  //       quando o carro sai do estado "largada armada" (parado, acelerador cheio por ≥0,3 s) e de fato se move (histerese + cooldown)
  // celestial: harmônicos agudos dourados acompanhando o RPM; wind: vento cortado (ruído com varredura pela velocidade);
  // spectral: lamento grave e sopros espectrais em carga alta. Nada disso altera a física.
  sigEngine(v, sig, x, load, od, sp) {
    const ctx = this.ctx, t = ctx.currentTime, P = this.player;
    if (!P.sigL) {
      const n = this.noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = sig.type === 'wind' ? 0.8 : sig.type === 'chaos' ? 3.2 : 1.4; g.gain.value = 0;
      n.connect(f); f.connect(g); g.connect(this.bus.engine);
      const osc = []; if (sig.type === 'dual') { const o = ctx.createOscillator(); o.type = 'sawtooth'; const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.Q.value = 2; const og = ctx.createGain(); og.gain.value = 0; o.connect(of); of.connect(og); og.connect(this.bus.engine); o.start(); osc.push({ o, og, of }); }
      if (sig.type === 'celestial' || sig.type === 'spectral') for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = sig.type === 'spectral' ? 'sawtooth' : 'sine'; const og = ctx.createGain(); og.gain.value = 0; const of = ctx.createBiquadFilter(); of.type = 'bandpass'; of.Q.value = 6; o.connect(of); of.connect(og); og.connect(this.bus.engine); o.start(); osc.push({ o, og, of }); }
      P.sigL = { n, f, g, osc, armed: 0, launchCd: 0, lastT: t };
    }
    const S = P.sigL, dt = Math.min(0.1, t - S.lastT); S.lastT = t;
    if (sig.type === 'fire') {
      const k = { heavy: [180, 0.6, 5], fast: [420, 0.9, 11], intense: [650, 1.0, 16] }[sig.timbre] || [400, 0.8, 10];
      S.f.frequency.setTargetAtTime(k[0] + x * 1400, t, 0.08); S.g.gain.setTargetAtTime((0.02 + 0.07 * load * (0.4 + x)) * k[1] * (1 + od * 0.6), t, 0.08);
      // crepitação: taxa cresce com carga e RPM (lenta no Minotauro, rápida no Dragão, intensa no Brasa)
      if (Math.random() < dt * k[2] * (0.2 + load * x + od)) this.burst(1500 + Math.random() * 3000, 0.05 + Math.random() * 0.08 * k[1], 0.015 + Math.random() * 0.02, 'highpass');
      // largada: arma parado com acelerador cheio; dispara uma vez ao mover-se; rearma só depois de parar de novo
      S.launchCd = Math.max(0, S.launchCd - dt);
      if (sp < 0.6 && load > 0.85) S.armed = Math.min(1, S.armed + dt); else if (sp < 0.6) S.armed = 0;
      if (S.armed >= 0.3 && sp > 2 && S.launchCd <= 0) { this.launchBlast(sig.timbre); S.armed = 0; S.launchCd = 4; }
    } else if (sig.type === 'celestial') {
      const f0 = v.engine.rpm / 120 * 12;
      S.osc.forEach((q, i) => { q.o.frequency.setTargetAtTime(f0 * (4 + i * 2), t, 0.05); q.of.frequency.setTargetAtTime(f0 * (4 + i * 2), t, 0.05); q.og.gain.setTargetAtTime((0.004 + 0.01 * x * load + 0.02 * (v.cel?.prot || 0) + 0.01 * od) / (i + 1), t, 0.1); });
      S.f.frequency.setTargetAtTime(5000, t, 0.2); S.g.gain.setTargetAtTime(0.006 * x, t, 0.2);
    } else if (sig.type === 'wind') {
      S.f.frequency.setTargetAtTime(400 + sp * 40 + x * 1500, t, 0.08); S.g.gain.setTargetAtTime(clamp(sp / 90, 0, 1) * 0.06 + load * x * 0.03 + od * 0.03, t, 0.1);
    } else if (sig.type === 'dual') {
      // PULSAR: segundo ronco (motor traseiro) com rotação PRÓPRIA (não espelha o dianteiro) + pulsação no Burst/Supernova
      const e2 = v.engine2 || v.engine, f0 = Math.max(20, e2.rpm / 60 * 4) * 0.5, q = S.osc[0], p = v.pul;
      const pulse = p && (p.burstT > 0 || (v.modeFx?.supernova && v.modeRamp > 0)) ? 0.55 + 0.45 * Math.sin(t * Math.PI * 2 * (5 + 8 * (p.burstT > 0 ? 1 - p.burstT / 3 : v.modeRamp))) : 1;
      if (q) { q.o.frequency.setTargetAtTime(f0, t, 0.03); q.of.frequency.setTargetAtTime(300 + e2.rpm * 0.25, t, 0.05); q.og.gain.setTargetAtTime((0.012 + 0.05 * (e2.load || 0)) * pulse, t, 0.04); }
      S.f.frequency.setTargetAtTime(500 + x * 1600, t, 0.08); S.g.gain.setTargetAtTime(0.006 * load * x * (2 - pulse), t, 0.1);
    } else if (sig.type === 'chaos') {
      // ECLIPSE: admissão metálica das cornetas (ressonância que sobe com o RPM); Overdrive = pulsação frenética
      // sincronizada ao RPM; recuperação do Chaos Balance = estalo mecânico + descarga pneumática discreta
      const pulse = od > 0.05 ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * (6 + x * 10)) : 1;
      S.f.frequency.setTargetAtTime(380 + x * 2100, t, 0.05);
      S.g.gain.setTargetAtTime((0.008 + 0.03 * load * x) * (1 + od * 0.8 * pulse), t, 0.03);
      const ch = v.chaos;
      if (ch && ch.state === 'recovery' && ch.assist > 0.25 && !S.recDone) { this.crack(0.12); this.burst(2600, 0.05, 0.22, 'highpass'); S.recDone = true; }
      if (!ch || ch.state !== 'recovery') S.recDone = false;
    } else if (sig.type === 'spectral') {
      const f0 = 180 + x * 420;
      S.osc.forEach((q, i) => { q.o.frequency.setTargetAtTime(f0 * (1 + i * 0.51) + Math.sin(t * (2 + i)) * 12, t, 0.08); q.of.frequency.setTargetAtTime(700 + i * 600 + x * 900, t, 0.1); q.og.gain.setTargetAtTime((load > 0.8 && x > 0.5 ? 0.008 : 0) + (v.cel?.discharge > 0 ? 0.03 : 0) + od * 0.01, t, 0.15); });
      S.f.frequency.setTargetAtTime(260 + x * 500, t, 0.1); S.g.gain.setTargetAtTime(0.012 * load * x, t, 0.1);
    }
  }
  launchBlast(timbre = 'fast') {
    const [g, dur, lp] = { heavy: [0.9, 1.6, 420], fast: [0.8, 0.6, 900], intense: [1.0, 1.0, 1300] }[timbre] || [0.8, 0.8, 900];
    this.burst(lp, g, dur, 'lowpass'); this.burst(lp * 3, g * 0.5, dur * 0.5, 'bandpass'); this.thump(g * 0.8);
    this.flameJet(timbre, g * 0.7);
  }
  flameJet(timbre, amp) { // sopro/jato de chama: ruído com varredura ascendente
    const ctx = this.ctx, t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(timbre === 'heavy' ? 200 : 350, t); f.frequency.exponentialRampToValueAtTime(timbre === 'heavy' ? 1200 : 2600, t + 0.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * amp, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.9);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + 0.95);
  }
  souls(dur, amp) { // grito espectral sintetizado: dente-de-serra com formantes varrendo (Underworld)
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(320 + i * 140, t); o.frequency.exponentialRampToValueAtTime(900 + i * 260, t + dur * 0.4); o.frequency.exponentialRampToValueAtTime(240 + i * 80, t + dur);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 8; f.frequency.setValueAtTime(900 + i * 700, t); f.frequency.linearRampToValueAtTime(2200 + i * 900, t + dur * 0.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp / (i + 1.5), t + 0.15); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      const rv = ctx.createGain(); rv.gain.value = 0.5;
      o.connect(f); f.connect(g); g.connect(this.bus.fx); g.connect(rv); rv.connect(this.revIn); o.start(t + i * 0.05); o.stop(t + dur + 0.1);
    }
  }
  windCut(amp) { const ctx = this.ctx, t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.5); const g = ctx.createGain(); g.gain.setValueAtTime(amp, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.6); n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + 0.65); }

  // ---------- DESORDEM: lobo ----------
  growl(gain, dur, dir = 0) { // dir: -1 descendente, 0 neutro
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(70 + dir * 25, t + dur);
    const am = ctx.createGain(); const l = ctx.createOscillator(); l.frequency.value = 26; const lg = ctx.createGain(); lg.gain.value = 0.6; l.connect(lg); lg.connect(am.gain);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 2.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(am); am.connect(f); f.connect(g); g.connect(this.bus.fx);
    o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
  }
  bite() { this.burst(1800, 0.25, 0.03, 'bandpass'); this.growl(0.18, 0.12, 0); }

  // ---------- transientes genéricos ----------
  starter(P) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(14, t); o.frequency.linearRampToValueAtTime(24, t + 0.55);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.65);
    o.connect(f); f.connect(g); g.connect(this.bus.fx); o.start(t); o.stop(t + 0.7);
    setTimeout(() => { this.pop(P); if (P.signature?.type === 'thunder') this.thunder(0.55, P.signature.timbre === 'long' ? 2.6 : 1.3, P.signature.timbre); if (P.signature?.type === 'wolf') this.growl(0.35, 0.5, 0); }, 560);
  }
  // partida de um rival no grid (mais baixa com a distância)
  rivalStart(dist = 10) {
    if (!this.ready || !this.carDef) return;
    const k = clamp(1 - dist / 40, 0.15, 0.7), ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(13, t); o.frequency.linearRampToValueAtTime(22, t + 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.2 * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.7);
    o.connect(f); f.connect(g); g.connect(this.bus.fx); o.start(t); o.stop(t + 0.75);
    setTimeout(() => this.burst(180, 0.4 * k, 0.12, 'lowpass'), 650);
  }
  blip(P) { if (this.player) { const v = this.player; const t = this.ctx.currentTime; v.out.gain.setTargetAtTime(0.55, t, 0.01); } if (this.ok('blipPop', 0.15)) this.pop(P); }
  whoosh(on) {
    const ctx = this.ctx, t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1; f.frequency.setValueAtTime(on ? 600 : 3000, t); f.frequency.exponentialRampToValueAtTime(on ? 3000 : 500, t + 0.4);
    const g = ctx.createGain(); g.gain.setValueAtTime(on ? 0.25 : 0.15, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + 0.5);
  }
  // colisão: volume e camadas pela energia (metal ressoante; vidro acima de impactos fortes)
  impact(J) {
    const a = clamp(J / 12000, 0.1, 1);
    this.thump(a);
    if (this.ok('metal', 0.12)) { for (const fr of [2100, 3500]) this.ring(fr * (0.9 + Math.random() * 0.2), 0.25 * a, 0.25 + a * 0.3); }
    if (J > 15000 && this.ok('glass', 0.5)) for (let i = 0; i < 6; i++) setTimeout(() => this.burst(6000 + Math.random() * 4000, 0.15, 0.02, 'highpass'), i * 35);
  }
  ring(freq, gain, dur) {
    const ctx = this.ctx, t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 25;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain * 6, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }

  burst(freq, gain, dur, type = 'bandpass') {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.bus.fx); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  pop(P) { const w = P?.exhaust?.weight ?? 0.5; this.burst(140 + Math.random() * 160 + (1 - w) * 200, 0.45 + w * 0.3, 0.07 + w * 0.05, 'lowpass'); }
  thump(a) { this.burst(120, 0.9 * a, 0.25, 'lowpass'); this.burst(2400, 0.25 * a, 0.18, 'bandpass'); }
  click(a) { this.burst(900, a, 0.04, 'bandpass'); }
  // rugido mecânico estilizado do modo especial (DESORDEM)
  roar(kind = 'abyss') {
    if (!this.ready) return;
    const PR = { abyss: [46, 2.2, 700, 0.55], hunter: [68, 1.2, 1500, 0.5], nitro: [58, 0.9, 1100, 0.32] }[kind] || [55, 1.2, 1000, 0.4];
    const [f0, dur, fc, amp] = PR, ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + dur * 0.4); o.frequency.linearRampToValueAtTime(f0 * 0.8, t + dur);
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'abyss' ? 14 : 22; const lg = ctx.createGain(); lg.gain.value = f0 * 0.25; lfo.connect(lg); lg.connect(o.frequency);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.setValueAtTime(fc * 0.4, t); nf.frequency.exponentialRampToValueAtTime(fc, t + dur * 0.5); nf.Q.value = 1.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(fc * 0.5, t); f.frequency.exponentialRampToValueAtTime(fc * 1.6, t + dur * 0.5); f.frequency.exponentialRampToValueAtTime(fc * 0.4, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const sh = ctx.createWaveShaper(); sh.curve = distCurve(80);
    o.connect(f); n.connect(nf); nf.connect(f); f.connect(sh); sh.connect(g); g.connect(this.bus.fx);
    o.start(t); lfo.start(t); n.start(t, Math.random()); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05); n.stop(t + dur + 0.05);
  }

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
