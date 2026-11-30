// OVERDRIVE — Veículo: corpo rígido 6DOF, suspensão por raycast por roda, pneus com slip combinado,
// trem de força (motor + embreagem por fricção implícita + câmbio + diferencial), freios, aero e nitro.
// Fidelidade declarada: suspensão raycast (sem massa não suspensa como DOF), geometria por curvas
// simplificadas (cambagem dinâmica linear por curso), centro de rolagem por eixo como altura de aplicação
// das forças laterais. Sem flexão de chassi. Unidades SI.
import { V3, Quat, clamp, lerp, smoothstep, interpTable, ackermannAngles, G, RHO_AIR } from './math.js';
import { celesteInit, celesteStep, celesteReset, damageFactor } from './celeste.js';
import { eclipseInit, eclipseReset, eclipseSteer, eclipseSplit, eclipseBalance } from './eclipse.js';
import { pulsarInit, pulsarReset, pulsarStep, pulsarPost } from './pulsar.js';
import { tireForce, longStiffness, tempGrip, SURFACES } from './tire.js';

const V_MIN = 3.0;          // regularização de baixa velocidade (m/s)
const SUBSTEPS = 4;          // subpassos do trem de força por passo físico
const tmpA = new V3(), tmpB = new V3(), tmpC = new V3(), tmpD = new V3();
const tireOut = { fx: 0, fy: 0, sNorm: 0 };
const rayOut = { t: 0, nx: 0, ny: 1, nz: 0, surf: 0 };
const groundOut = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0 };
const wallOut = { pen: 0, nx: 0, nz: 0 };
const NO_FX = Object.freeze({});
// modo de desempenho da fabricante: máquina de estados por passo físico fixo
// unavailable (sem equipamento) → ready → active → recovery → ready; blocked (temperatura/dano) a qualquer momento
const HEAT_COOL = 0.04, HEAT_RELEASE = 0.4, DAMAGE_BLOCK = 0.6;

export class Vehicle {
  constructor(rt, world) {
    this.rt = rt;
    this.world = world;
    this.pos = new V3();
    this.vel = new V3();
    this.q = new Quat();
    this.angVel = new V3();
    this.right = new V3(1, 0, 0); this.up = new V3(0, 1, 0); this.fwd = new V3(0, 0, 1); // 'right' = eixo +x do corpo (lado ESQUERDO)
    this.trackHint = -1;
    this.assists = { abs: true, tcs: true, autoGear: true, steerAssist: 1, driftAssist: 1, stability: 1 };
    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, clutch: 0, shiftUp: false, shiftDown: false, mode: false };
    this.steerFiltered = 0;
    this.wheels = rt.wheels.map((w, i) => ({
      def: w, index: i,
      omega: 0, angle: 0, steer: 0, c: 0, cPrev: 0, contact: false, wasContact: false,
      Fz: 0, sx: 0, alpha: 0, alphaState: 0, fx: 0, fy: 0, sNorm: 0,
      tTemp: (w.tire.optTemp + 30) / 2, bTemp: 30, wear: 0, surf: 0, camber: w.camberStatic,
      cp: new V3(), n: new V3(0, 1, 0), vx: 0, vy: 0, susV: 0, slipPower: 0, L: w.Lmax, bottomed: false,
      brakeT: 0, lockTime: 0,
    }));
    this.engine = { omega: rt.engine.idle * Math.PI / 30, rpm: rt.engine.idle, boost: 0, limiterT: 0, torque: 0, load: 0, throttle: 0, blowoff: 0, backfire: 0 };
    this.gear = 1; this.shiftT = 0; this.clutchEngage = 0; this.revTimer = 0;
    this.nitro = 1; this.nitroActive = false; this.nitroHeat = 0; this.soc = 1; // soc: carga da bateria (elétricos)
    this.tcsFactor = 1; this.driftFactor = 0; this.rearGripMul = 1; this.escCut = 1; this.driftIntent = 0;
    this.airTime = 0; this.flipTime = 0;
    this.events = []; // eventos para áudio/efeitos: {type, ...}
    this.speed = 0; this.speedFwd = 0; this.beta = 0; this.yawRate = 0; this.latAcc = 0; this.lonAcc = 0;
    this.prevVel = new V3();
    this.aero = { drag: 0, downF: 0, downR: 0 };
    this.wingAngle = rt.aero.wingBase ?? 0; this.wingTarget = this.wingAngle;
    this.damage = 0;
    this.time = 0;
    this.modeFx = NO_FX; this.modeRamp = 0;
    this.mode = { state: 'unavailable', t: 0, heat: 0, reason: '', uses: 0, activeTime: 0 };
    this.modesEnabled = true;
    this.initMode();
    this.contacts = 4;
    this.engineOn = true; this.crank = 0; // grid de largada: a corrida desliga os motores e o jogador dá a partida
    pulsarInit(this); // ECLIPSE PULSAR: Dual Core (dois motores, um por eixo), Burst, Twin Nitro, Supernova
    eclipseInit(this); // ECLIPSE: três eixos e Chaos Balance (só se rt.chaos)
    celesteInit(this); // CELESTE: tração selecionável e tecnologias exclusivas (só se rt.celeste)
  }

  initMode() {
    const m = this.rt.mode, st = this.mode;
    st.t = 0; this.modeFx = NO_FX;
    if (!this.modesEnabled) { st.state = 'unavailable'; st.reason = 'Modos especiais desligados nesta prova'; return; }
    if (!m || !m.id || m.unavailable) { st.state = 'unavailable'; st.reason = m?.unavailable || 'Sem tecnologia'; return; }
    st.state = 'ready'; st.reason = '';
  }

  // pedido do piloto (jogador ou IA, mesmas regras)
  requestMode() { this.input.mode = true; }
  // ignição: motor de arranque gira ~0,9 s (elétrico: sistema pronto em 0,2 s) e o motor pega em marcha lenta
  ignite() { if (this.engineOn || this.crank > 0) return false; this.crank = this.rt.engine.electric ? 0.2 : 0.9; this.events.push({ type: 'ignition' }); return true; }
  shutdown() { this.engineOn = false; this.crank = 0; }

  // encerra o modo (linha de chegada, reinício, reposicionamento): vai para recuperação, sem reembolso
  cancelMode(reason = '') {
    const st = this.mode, m = this.rt.mode;
    if (st.state === 'active') { st.state = 'recovery'; st.t = m.recovery; this.events.push({ type: 'modeOff', reason }); }
    this.modeFx = NO_FX; this.modeRamp = 0;
  }

  updateMode(dt) {
    const st = this.mode, m = this.rt.mode;
    const req = this.input.mode; this.input.mode = false;
    st.heat = Math.max(0, st.heat - HEAT_COOL * dt);
    if (st.state === 'unavailable') { this.modeFx = NO_FX; return; }
    if (this.damage >= DAMAGE_BLOCK && st.state !== 'blocked') { this.cancelMode('dano'); st.state = 'blocked'; st.reason = 'Bloqueado por dano'; }
    switch (st.state) {
      case 'ready':
        if (req && this.gear > 0) {
          if (st.heat > 1 - m.heat * 1.5) { st.reason = 'Temperatura alta'; break; }
          if (m.nitroMin && this.nitro < m.nitroMin) { st.reason = 'Nitro insuficiente'; this.events.push({ type: 'modeDenied', reason: 'nitro' }); break; }
          st.state = 'active'; st.t = m.duration; st.uses++; st.reason = '';
          this.events.push({ type: 'modeOn', id: m.id });
        }
        break;
      case 'active':
        st.t -= dt; st.activeTime += dt;
        st.heat += m.heat * dt;
        if (m.nitroCost) { this.nitro = Math.max(0, this.nitro - m.nitroCost * dt); if (this.nitro <= 0) { st.state = 'recovery'; st.t = m.recovery; st.reason = 'Nitro esgotado'; this.events.push({ type: 'modeOff', reason: 'nitro' }); break; } }
        if (m.fx.straightOnly && (Math.abs(this.steerFiltered) > 0.3 || this.brk > 0.3)) { this.cancelMode('curva'); st.reason = 'Desligado: curva/frenagem'; break; }
        if (st.heat >= 1) { this.cancelMode('temperatura'); st.state = 'blocked'; st.reason = 'Bloqueado por temperatura'; break; }
        if (st.t <= 0 || this.gear <= 0) { st.state = 'recovery'; st.t = m.recovery; this.events.push({ type: 'modeOff' }); }
        break;
      case 'recovery':
        st.t -= dt;
        if (st.t <= 0) { st.state = 'ready'; st.t = 0; st.reason = ''; }
        break;
      case 'blocked':
        if (this.damage < DAMAGE_BLOCK && st.heat <= HEAT_RELEASE) { st.state = 'recovery'; st.t = Math.max(st.t, m.recovery * 0.5); st.reason = ''; }
        break;
    }
    if (st.state === 'active') this.modeRamp = m.rampIn ? Math.min(1, this.modeRamp + dt / m.rampIn) : 1;
    else this.modeRamp = m.rampOut ? Math.max(0, this.modeRamp - dt / m.rampOut) : 0;
    this.modeFx = this.modeRamp > 0 ? m.fx : NO_FX;
  }

  // 0..1 para o HUD: tempo restante (ativo) ou recarga (recuperação)
  modeCharge() {
    const st = this.mode, m = this.rt.mode;
    if (st.state === 'active') return st.t / m.duration;
    if (st.state === 'recovery') return 1 - st.t / m.recovery;
    return st.state === 'ready' ? 1 : 0;
  }

  reset(x, y, z, heading) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0); this.angVel.set(0, 0, 0);
    this.q.setAxisAngle(0, 1, 0, heading);
    for (const w of this.wheels) { w.omega = 0; w.c = 0; w.cPrev = 0; w.alphaState = 0; w.contact = false; }
    this.engine.omega = this.rt.engine.idle * Math.PI / 30; this.engine.boost = 0;
    this.gear = 1; this.shiftT = 0; this.steerFiltered = 0; this.flipTime = 0; this.airTime = 0;
    celesteReset(this); eclipseReset(this); pulsarReset(this);
    this.trackHint = -1;
    if (this.mode) this.cancelMode('reposicionado');
    this.updateFrame();
  }

  updateFrame() {
    this.q.rotate(tmpA.set(1, 0, 0), this.right);
    this.q.rotate(tmpA.set(0, 1, 0), this.up);
    this.q.rotate(tmpA.set(0, 0, 1), this.fwd);
  }

  gearRatio(g = this.gear) {
    const gb = this.rt.gearbox;
    if (g > 0) return gb.ratios[g - 1] * gb.final;
    if (g < 0) return -gb.reverse * gb.final;
    return 0;
  }

  engineTorqueAt(rpm, throttle, boost) {
    const e = this.rt.engine;
    let base = interpTable(e.torque, rpm);
    const fx = this.modeFx, ramp = this.modeRamp;
    if (fx.tq) { const f = rpm / e.redline; base *= 1 + fx.tq * ramp * smoothstep(fx.lo - 0.05, fx.lo, f) * (1 - smoothstep(fx.hi, fx.hi + 0.05, f)); }
    let turboMul = e.turbo ? 1 + boost * e.turbo.gain : 1;
    // limite do modo: torque final no máximo (1 + cap) × o torque nominal (pressão normal) nesta rotação
    if (fx.cap) { const nom = interpTable(e.torque, rpm) * (e.turbo ? 1 + Math.min(boost, e.turbo.maxBoost) * e.turbo.gain : 1); const capT = nom * (1 + fx.cap * ramp); if (base * turboMul > capT) turboMul = capT / base; }
    const fric = e.friction * (0.25 + 0.75 * rpm / e.redline);
    return base * turboMul * throttle - fric * (1 - throttle);
  }

  // ---------------- controle / assistências ----------------
  processInput(dt) {
    const inp = this.input, rt = this.rt, a = this.assists;
    const vLocalZ = this.vel.dot(this.fwd), vLocalX = this.vel.dot(this.right);
    const speed = Math.hypot(vLocalZ, vLocalX);
    this.beta = speed > 2 ? Math.atan2(vLocalX, Math.abs(vLocalZ)) : 0;
    // ângulo real entre o carro e a trajetória (−180..180°): não "dobra" em 90° como o beta, para o controle de drift
    // saber que o carro passou de lado e segurar/voltar em vez de deixá-lo rodar
    this.betaReal = speed > 2 ? Math.atan2(vLocalX, vLocalZ) : 0;

    // direção: intenção -> filtro -> ângulo alvo -> atuador
    // input.steer: +1 = direita do jogador. Referencial do corpo é destro com +x = ESQUERDA, z = frente,
    // logo um esterço interno positivo vira para +x (esquerda): invertemos aqui.
    const target = clamp(-inp.steer, -1, 1);
    const rate = (Math.abs(target) > Math.abs(this.steerFiltered) && Math.sign(target) === Math.sign(this.steerFiltered)) ? rt.steer.rate : rt.steer.returnRate;
    const d = target - this.steerFiltered;
    this.steerFiltered += clamp(d, -rate * dt, rate * dt);
    const maxA = rt.steer.maxAngle;
    const speedFactor = lerp(1, rt.steer.highSpeedFrac, smoothstep(5, rt.steer.refSpeed, speed));
    let angle = this.steerFiltered * maxA * (a.steerAssist > 0 ? speedFactor : lerp(1, speedFactor, 0.5));
    // contraesterço permitido além do limite de velocidade
    if (Math.abs(this.beta) > 0.05 && Math.sign(this.steerFiltered) === Math.sign(this.beta) && vLocalZ > 3) {
      const csLimit = Math.min(maxA, Math.abs(this.beta) + 0.12);
      angle = Math.sign(this.steerFiltered) * Math.min(Math.abs(this.steerFiltered) * Math.max(csLimit, maxA * speedFactor), maxA);
    }
    // assistência de contraesterço (drift assist): soma parcela proporcional ao beta
    const assistGain = [0, 0.18, 0.22, 0.32][a.driftAssist] || 0; // 1 = Profissional (padrão): só ajuda no contraesterço
    if (assistGain > 0 && vLocalZ > 4 && Math.abs(this.beta) > 0.06) {
      angle += this.beta * assistGain * (1 - Math.abs(this.steerFiltered) * 0.6);
    }
    this.steerAngle = clamp(angle, -maxA, maxA);

    // câmbio automático + ré
    let throttle = inp.throttle, brake = inp.brake;
    if (a.autoGear) {
      if (this.gear >= 1 && vLocalZ < 1.0 && brake > 0.5 && throttle < 0.1) {
        this.revTimer += dt; if (this.revTimer > 0.3) { this.gear = -1; this.revTimer = 0; }
      } else if (this.gear === -1 && vLocalZ > -1.0 && throttle > 0.5 && brake < 0.1) {
        this.revTimer += dt; if (this.revTimer > 0.2) { this.gear = 1; this.revTimer = 0; }
      } else this.revTimer = 0;
      if (this.gear === 0) this.gear = 1;
      if (this.gear === -1) { const t = throttle; throttle = brake; brake = t; }
    } else {
      if (inp.shiftUp) { this.shift(this.gear + 1); inp.shiftUp = false; }
      if (inp.shiftDown) { this.shift(this.gear - 1); inp.shiftDown = false; }
      // mesmo no manual: parado, segurar o freio engata a ré; acelerar parado em ré volta para a 1ª
      if (this.gear >= 0 && vLocalZ < 0.8 && brake > 0.5 && throttle < 0.1) { this.revTimer += dt; if (this.revTimer > 0.5) { this.gear = -1; this.revTimer = 0; this.events.push({ type: 'shift', gear: -1 }); } }
      else if (this.gear === -1 && vLocalZ > -0.8 && throttle > 0.5 && brake < 0.1) { this.revTimer += dt; if (this.revTimer > 0.3) { this.gear = 1; this.revTimer = 0; } }
      else this.revTimer = 0;
      if (this.gear === -1) { const t = throttle; throttle = brake; brake = t; } // em ré o pedal de freio acelera para trás
    }
    // ré limitada a ~36 km/h
    if (this.gear === -1 && vLocalZ < -10) throttle = 0;
    // limitador de velocidade eletrônico
    const vLim = this.pul ? this.pul.speedCap : rt.speedLimit; // Pulsar: 425 km/h normal, 450 km/h temporário na Supernova
    if (vLim && this.speedFwd > vLim) throttle = 0;
    this.thr = throttle; this.brk = brake;
  }

  shift(g) {
    const n = this.rt.gearbox.ratios.length;
    g = clamp(g, -1, n);
    if (g === this.gear) return;
    this.gear = g; this.shiftT = this.rt.gearbox.shiftTime;
    this.events.push({ type: 'shift', gear: g });
  }

  autoShift() {
    if (!this.assists.autoGear || this.shiftT > 0 || this.gear < 1) return;
    const e = this.rt.engine, n = this.rt.gearbox.ratios.length;
    const rpmWheel = this.drivenWheelRpm();
    const slip = this.maxDrivenSlip;
    if (this.gear < n && rpmWheel > e.shiftUp && this.thr > 0.2 && slip < 0.35 && this.speedFwd > 3) { this.shift(this.gear + 1); return; }
    if (this.gear > 1) {
      const r = this.rt.gearbox.ratios;
      const lower = rpmWheel * r[this.gear - 2] / r[this.gear - 1];
      const downAt = lerp(0.42, 0.62, this.thr) * e.redline;
      if (rpmWheel < downAt && lower < e.redline * (this.brk > 0.3 ? 0.78 : 0.88)) this.shift(this.gear - 1);
    }
  }

  drivenWheelRpm() {
    let s = 0, n = 0;
    for (const w of this.wheels) if (w.def.driven) { const k = this.cel ? (w.def.front ? this.split : 1 - this.split) : 1; s += w.omega * k; n += k; }
    return Math.abs((s / Math.max(n, 1)) * this.gearRatio()) * 30 / Math.PI;
  }

  // ---------------- passo físico ----------------
  step(dt) {
    const rt = this.rt, world = this.world;
    this.time += dt;
    this.events.length = 0;
    this.updateFrame();
    this.processInput(dt);
    this.updateMode(dt);
    if (this.cel) celesteStep(this, dt);
    if (this.pul) pulsarStep(this, dt);
    const up = this.up, fwd = this.fwd, right = this.right;
    this.prevVel.copy(this.vel);

    if (world.updateHint) this.trackHint = world.updateHint(this.pos.x, this.pos.z, this.trackHint);

    const force = tmpC.set(0, -rt.mass * G, 0);
    const torque = tmpD.set(0, 0, 0);
    const wheels = this.wheels;
    const speed = this.vel.len();
    this.speed = speed; this.speedFwd = this.vel.dot(fwd);

    // ---- suspensão + contato ----
    let contacts = 0;
    for (const w of wheels) {
      const d = w.def;
      const hp = this.q.rotate(tmpA.set(d.x, d.mountY, d.z), w.hpWorld || (w.hpWorld = new V3())).add(this.pos);
      const maxT = d.Lmax + d.R;
      const hit = world.castRay(hp.x, hp.y, hp.z, -up.x, -up.y, -up.z, maxT + 0.6, this.trackHint, rayOut);
      w.wasContact = w.contact;
      w.cPrev = w.c;
      if (hit && rayOut.t <= maxT) {
        const L = rayOut.t - d.R;
        w.L = clamp(L, d.Lmin, d.Lmax);
        w.c = d.Lmax - w.L;
        w.contact = true; contacts++;
        w.n.set(rayOut.nx, rayOut.ny, rayOut.nz);
        w.surf = rayOut.surf; w.gmul = rayOut.gmul ?? 1; rayOut.gmul = undefined;
        w.cp.copy(hp).addScaled(up, -rayOut.t);
        w.bottomed = L < d.Lmin;
        w.penHard = Math.max(0, d.Lmin - L);
      } else {
        w.contact = false; w.c = 0; w.L = d.Lmax; w.penHard = 0; w.bottomed = false;
        w.cp.copy(hp).addScaled(up, -maxT);
      }
      w.susV = w.contact && w.wasContact ? (w.c - w.cPrev) / dt : 0;
    }
    // barras estabilizadoras
    for (let ax = 0; ax < rt.axleCount; ax++) {
      const L = wheels[ax * 2], R = wheels[ax * 2 + 1];
      const k = ax === 0 ? rt.arbF : rt.arbR;
      const dC = L.c - R.c;
      L.arb = k * dC; R.arb = -k * dC;
    }
    for (const w of wheels) {
      const d = w.def;
      if (!w.contact) { w.Fz = 0; w.susF = 0; continue; }
      let F = d.preload + d.k * w.c;
      const v = w.susV;
      // amortecimento com coeficientes de baixa/alta velocidade de haste
      let Fd;
      if (v >= 0) Fd = v < d.knee ? d.cBump * v : d.cBump * d.knee + d.cBumpHS * (v - d.knee);
      else Fd = -v < d.knee ? d.cReb * v : -(d.cReb * d.knee + d.cRebHS * (-v - d.knee));
      F += Fd;
      // batente progressivo
      const bsStart = d.travel - 0.025;
      if (w.c > bsStart) { const o = w.c - bsStart; F += d.k * 30 * o * o / 0.025 + 2500 * Math.max(0, v); }
      if (w.penHard > 0) F += 2.0e5 * w.penHard + 9000 * Math.max(0, v);
      F += w.arb;
      w.susF = F;
      w.Fz = Math.max(0, F) * Math.max(0, up.dot(w.n));
      // força aplicada no ponto de contato, ao longo do eixo da suspensão
      tmpA.copy(up).scale(Math.max(0, F));
      force.add(tmpA);
      tmpB.subVectors(w.cp, this.pos);
      torque.add(tmpB.crossVectors(tmpB, tmpA));
    }

    // ---- drift arcade (assistência níveis 2 = Arcade e 3 = Iniciante) ----
    // driftFactor 0..1 indica deslize intencional; reduz a aderência lateral traseira e liga o controle de ângulo.
    const da = this.assists.driftAssist | 0;
    const absB = Math.abs(this.beta);
    const hbOn = this.input.handbrake > 0.5;
    let df = 0;
    // de lado (β perto de 90°) a velocidade "para frente" cai a ~0: enquanto já está em drift vale a velocidade total
    const vDrift = (this.driftFactor || 0) > 0.15 && this.gear >= 1 && Math.abs(this.betaReal || 0) < 2.4 ? Math.max(this.speedFwd, this.speed) : this.speedFwd;
    if (da >= 2 && vDrift > ((this.driftFactor || 0) > 0.15 ? 3 : 6) && contacts >= 2) {
      // drift automático só até ~100–140 km/h; acima disso, só com intenção (freio de mão recente / contraesterço)
      const gate = (this.driftIntent || 0) > 0 ? 1 : 1 - smoothstep(22, 33, this.speedFwd);
      df = smoothstep(0.08, 0.22, absB) * gate;
      if (hbOn && Math.abs(this.input.steer) > 0.3 && this.speedFwd > 8) df = Math.max(df, 0.7);
    }
    this.driftFactor += (df - (this.driftFactor || 0)) * Math.min(1, dt * (df > (this.driftFactor || 0) ? 12 : 4));
    if (!isFinite(this.driftFactor)) this.driftFactor = 0;
    this.rearGripMul = 1 - this.driftFactor * (da >= 3 ? 0.24 : 0.17); // v0.13: traseira solta um pouco menos (menos escorregão para fora)

    // ---- direção por roda (Ackermann + convergência) ----
    const sa = this.steerAngle || 0;
    const [inner, outer] = ackermannAngles(sa, rt.wheelbase, rt.trackF);
    if (this.chaos) eclipseSteer(this, sa);
    for (const w of wheels) {
      const d = w.def;
      let a = 0;
      if (this.chaos) a = w.steer;                         // três eixos: ângulos do CIR comum (eclipse.js)
      else if (d.steer) {
        // ângulo interno sa>0 => vira para +x (esquerda) => roda esquerda é a interna
        const isInner = (sa > 0 && d.left) || (sa < 0 && !d.left);
        const ack = isInner ? inner : outer;
        a = lerp(sa, ack, rt.steer.ackermann);
      }
      a += d.left ? -d.toe : d.toe; // toe positivo = convergência (toe-in): bicos apontam para o centro
      w.steer = a;
      // cambagem dinâmica: estática + ganho * (compressão - compressão estática) (negativo ao comprimir)
      w.camber = d.camberStatic + d.camberGain * (w.c - d.cStatic);
      // cáster: roda externa ganha cambagem negativa ao esterçar
      if (d.steer && rt.steer.caster) w.camber -= Math.sin(rt.steer.caster) * w.steer * (d.left ? -1 : 1);
    }

    // ---- pneus: velocidades de contato e deriva ----
    for (const w of wheels) {
      if (!w.contact) { w.vx = 0; w.vy = 0; continue; }
      const sinA = Math.sin(w.steer), cosA = Math.cos(w.steer);
      const wf = w.wf || (w.wf = new V3()), ws = w.ws || (w.ws = new V3());
      wf.set(fwd.x * cosA + right.x * sinA, fwd.y * cosA + right.y * sinA, fwd.z * cosA + right.z * sinA);
      wf.addScaled(w.n, -wf.dot(w.n)).normalize();
      ws.crossVectors(w.n, wf).normalize();
      tmpB.subVectors(w.cp, this.pos);
      tmpA.crossVectors(this.angVel, tmpB).add(this.vel);
      w.vx = tmpA.dot(wf); w.vy = tmpA.dot(ws);
      const vden = Math.max(Math.abs(w.vx), V_MIN);
      const target = Math.atan(w.vy / vden);
      const relax = 1 - Math.exp(-Math.max(Math.hypot(w.vx, w.vy), 5) / w.def.tire.relaxLen * dt);
      w.alphaState += (target - w.alphaState) * relax;
      w.alpha = w.alphaState;
      // fator de aderência: superfície, temperatura, cambagem, clima, dano
      const surf = SURFACES[w.surf] || SURFACES[0];
      const camberDeg = w.camber * 57.3;
      // cambagem negativa moderada ajuda a lateral; excesso ou positiva prejudica (aproximação)
      const camberLat = 1 + 0.022 * clamp(-camberDeg, 0, 3.5) - 0.03 * Math.max(0, -camberDeg - 3.5) - 0.04 * Math.max(0, camberDeg);
      const looseK = w.surf >= 2 ? (w.def.tire.loose ?? 1) : 1;
      w.gripLat = looseK * surf.grip * (w.gmul ?? 1) * tempGrip(w.def.tire, w.tTemp) * camberLat * (world.gripMul ?? 1) * (1 + (world.wet ? w.def.tire.wetBonus : 0)) * (1 - w.wear * 0.25);
      if (!w.def.front) w.gripLat *= this.rearGripMul ?? 1;
      w.gripLong = looseK * surf.grip * (w.gmul ?? 1) * tempGrip(w.def.tire, w.tTemp) * (1 - 0.012 * Math.abs(camberDeg)) * (world.gripMul ?? 1) * (1 + (world.wet ? w.def.tire.wetBonus : 0)) * (1 - w.wear * 0.25);
      w.fxAcc = 0; w.fyAcc = 0;
    }

    // ---- trem de força em subpassos ----
    const h = dt / SUBSTEPS;
    const eng = this.engine, e = rt.engine;
    const ratio = this.gearRatio();
    const nitroOn = this.pul ? this.pul.nitroOn : this.input.nitro > 0.5 && this.nitro > 0 && this.thr > 0.3 && this.gear > 0;
    if (nitroOn !== this.nitroActive) this.events.push({ type: nitroOn ? 'nitroOn' : 'nitroOff' });
    this.nitroActive = nitroOn;
    if (nitroOn && !this.pul) this.nitro = Math.max(0, this.nitro - dt / rt.nitro.duration);
    this.nitroRamp = nitroOn ? Math.min(1, (this.nitroRamp || 0) + (rt.nitro.ramp ? dt / rt.nitro.ramp : 1)) : 0; // rampa de entrada (Golden Sky: 1 s)

    // TCS
    let maxSlip = 0;
    for (const w of wheels) if (w.def.driven && w.contact) maxSlip = Math.max(maxSlip, w.sx);
    this.maxDrivenSlip = maxSlip;
    if (this.assists.tcs && this.speed > (rt.tcs ? 0.2 : 1) && !((this.assists.driftAssist | 0) >= 2 && (Math.abs(this.beta) >= 0.1 || this.driftFactor > 0.3) && !(this.chaos && this.chaos.state === 'recovery')) && !(this.modeFx.tcsDrift && Math.abs(this.beta) >= 0.1)) {
      // eletrônica do carro: alvo de deslizamento e ganho (padrão 0,14; carros com controle de largada usam ~pico do pneu)
      const ts = rt.tcs?.slip ?? 0.14, tg = rt.tcs?.gain ?? 5;
      const target = clamp(1 - (maxSlip - ts) * tg, 0.15, 1);
      this.tcsFactor += (target - this.tcsFactor) * Math.min(1, dt * (target < this.tcsFactor ? 25 : (rt.tcs?.recover ?? 6)));
    } else this.tcsFactor = 1;

    if (this.shiftT > 0) this.shiftT -= dt;
    const shifting = this.shiftT > 0;
    let thrEff = this.thr * this.tcsFactor * (this.escCut ?? 1);
    if (shifting && this.shiftT > rt.gearbox.shiftTime * 0.35) thrEff = 0;
    // unidades motrizes: carro comum = 1 motor para todos os eixos; Pulsar (Dual Core) = motor dianteiro → eixo
    // dianteiro e motor traseiro → eixo traseiro, cada um com rotação, turbo, limitador e embreagem próprios
    const units = this.pul ? this.pul.units : (this._unit1 || (this._unit1 = [{ eng, split: null, mul: 1, k: 0 }]));
    for (const u of units) { u.thr = thrEff; if (u.eng.limiterT > 0) { u.eng.limiterT -= dt; u.thr = 0; } }
    // Dual Core: controle de tração por eixo — cada motor olha só o deslizamento das rodas que ele aciona
    if (this.pul) {
      const on = this.assists.tcs && this.speed > 0.2 && !((this.assists.driftAssist | 0) >= 2 && (Math.abs(this.beta) >= 0.1 || this.driftFactor > 0.3));
      const ts = rt.tcs?.slip ?? 0.14, tg = rt.tcs?.gain ?? 5;
      let minF = 1;
      for (const u of units) {
        const ax = u.k, wl = wheels[ax * 2], wr = wheels[ax * 2 + 1];
        const sl = Math.max(wl.contact ? wl.sx : 0, wr.contact ? wr.sx : 0);
        const target = on ? clamp(1 - (sl - ts) * tg, 0.04, 1) : 1; // controle de largada: corte fino por eixo
        u.tcs = u.tcs ?? 1; u.tcs += (target - u.tcs) * Math.min(1, dt * (target < u.tcs ? 25 : (rt.tcs?.recover ?? 6)));
        if (u.eng.limiterT <= 0) u.thr = this.thr * u.tcs * (this.escCut ?? 1) * (shifting && this.shiftT > rt.gearbox.shiftTime * 0.35 ? 0 : 1);
        minF = Math.min(minF, u.tcs);
      }
      this.tcsFactor = minF;
    }
    // marcha lenta
    const idleW = e.idle * Math.PI / 30;
    const engOff = !this.engineOn;
    if (engOff) {
      thrEff = 0;
      for (const u of units) u.thr = 0;
      if (this.crank > 0) {
        this.crank -= dt;
        if (!e.electric) for (const u of units) u.eng.omega = idleW * (0.28 + 0.06 * Math.sin(this.time * 40)); // motor de arranque (~250–300 rpm)
        if (this.crank <= 0) { this.engineOn = true; this.crank = 0; if (!e.electric) for (const u of units) u.eng.omega = idleW * 1.45; this.events.push({ type: 'ignitionCatch' }); }
      } else for (const u of units) u.eng.omega *= Math.max(0, 1 - dt * 4);
    }
    if (!engOff && !e.electric) for (const u of units) if (u.eng.omega < idleW * 1.05) u.thr = Math.max(u.thr, clamp((idleW * 1.05 - u.eng.omega) / (idleW * 0.2), 0, 1) * 0.35);
    thrEff = units[0].thr;
    // elétrico: bateria limita a potência quando quase vazia (sem bônus escondido)
    const batK = e.electric ? clamp(this.soc / 0.08, 0.25, 1) : 1;

    // turbo (lag físico simplificado)
    if (e.turbo) for (const u of units) {
      const tb = e.turbo, ue = u.eng;
      const spool = smoothstep(tb.spoolStart, tb.spoolFull, ue.rpm);
      const target = tb.maxBoost * this.thr * spool * (1 + ((this.modeFx.boostMul || 1) - 1) * this.modeRamp);
      const rate = target > ue.boost ? tb.lagRate * (1 + ((this.modeFx.lagMul || 1) - 1) * this.modeRamp) : tb.lagRate * 3;
      if (u.k === 0 && this.thr < 0.15 && ue.boost > tb.maxBoost * 0.45 && this.prevThr >= 0.15) this.events.push({ type: 'blowoff', amount: ue.boost / tb.maxBoost });
      ue.boost += (target - ue.boost) * Math.min(1, rate * dt);
    }
    this.prevThr = this.thr;

    // embreagem automática / pedal (clutch kick)
    const engageFor = (ue) => {
      let engage = ratio === 0 ? 0 : e.electric ? 1 : smoothstep(e.idle * 0.95, e.idle + 1300, ue.rpm); // motor elétrico: acoplamento direto
      // largada: com acelerador cheio e carro quase parado, a embreagem patina segurando o motor na rotação de largada
      // (como um piloto ou um controle de largada fariam); fecha quando o carro ganha velocidade
      if (!e.electric && ratio > 0 && this.thr > 0.7 && Math.abs(this.speedFwd) < 6) {
        const launch = Math.min(e.redline * 0.55, e.idle + 3600);
        engage = Math.min(engage, Math.max(smoothstep(launch * 0.6, launch, ue.rpm), smoothstep(3, 6, this.speedFwd)));
      }
      if (this.speedFwd * Math.sign(ratio) > 8) engage = 1;
      if (shifting) engage *= clamp(1 - this.shiftT / rt.gearbox.shiftTime, 0, 1) * 0.9;
      return engage * (1 - clamp(this.input.clutch, 0, 1));
    };
    for (const u of units) u.engage = engageFor(u.eng);
    const engage = units[0].engage;
    this.clutchEngage = engage;

    // diferencial / divisão de torque
    const drive = rt.drive;
    const axleSplit = this.chaos ? eclipseSplit(this, dt) : this.cel ? [this.split, 1 - this.split] : drive === 'FWD' ? [1, 0] : drive === 'RWD' ? [0, 1] : [rt.awdFront, 1 - rt.awdFront];
    const nAx = axleSplit.length;
    if (!this.pul) units[0].split = axleSplit;

    // freios
    const br = rt.brakes;
    const brakeIn = this.brk;
    for (const w of wheels) {
      const front = w.def.front;
      let T = brakeIn * br.maxTorque * (front ? br.bias : 1 - br.bias) * w.def.brakeShare;
      // fade térmico
      if (w.bTemp > br.fadeTemp) T *= clamp(1 - (w.bTemp - br.fadeTemp) / 500, 0.55, 1);
      if (!front && this.input.handbrake > 0.5) T += br.handbrake * w.def.brakeShare * 2;
      // ABS: modula se travando (não atua no freio de mão)
      // ABS: modulação contínua mirando o pico de slip (não atua no freio de mão)
      if (w.abs === undefined) w.abs = 1;
      if (this.assists.abs && brakeIn > 0.05 && w.contact && Math.abs(w.vx) > 2 && !(!front && this.input.handbrake > 0.5)) {
        const peak = w.def.tire.sxPeak;
        w.abs = clamp(w.abs + (w.sx < -peak * 1.15 ? -9 : 4) * dt, 0.25, 1);
        T *= w.abs;
      } else w.abs = 1;
      w.brakeT = T;
    }

    const Iw = rt.wheelInertia;
    let engTorqueAcc = 0;
    for (const u of units) u.tAcc = 0;
    for (let s = 0; s < SUBSTEPS; s++) {
      // motor(es) livre(s)
      for (const u of units) {
        const ue = u.eng;
        let Te = this.engineTorqueAt(ue.rpm, u.thr, ue.boost) * batK * (this.cel && u.thr > 0.05 ? 1 + this.cel.boost : 1);
        if (this.pul) { if (Te > 0) Te *= u.mul; } // Dual Core: integridade/temperatura do motor e bônus (Burst/Twin Nitro), teto 45 %
        else if (nitroOn) {
          // teto de bônus somados (ECLIPSE: nitro + Overdrive ≤ +25 % sobre a potência base; não multiplicam entre si)
          const capK = rt.bonusCap ? clamp((rt.bonusCap - (this.modeFx.tq || 0) * this.modeRamp) / Math.max(0.01, rt.nitro.power / rt.stats.peakPower), 0, 1) : 1;
          Te += rt.nitro.power * capK * (rt.nitro.ramp ? this.nitroRamp : 1) / Math.max(ue.omega, 250) * this.tcsFactor;
        }
        if (u.k === 0) engTorqueAcc += Te;
        u.tAcc += Te;
        ue.omega += Te * h / e.inertia;
        ue.omega = Math.max(ue.omega, e.electric || engOff ? 0 : idleW * 0.6);
      }
      // rodas: passo implícito. Ieff = Iw + h*dT/dω (rigidez secante do pneu) — o pneu atua como
      // amortecedor rígido contra o solo dentro do subpasso; isso faz o motor "sentir" a carga da pista.
      for (const w of wheels) {
        const d = w.def, R = d.R;
        if (w.contact) {
          const vden = Math.max(Math.abs(w.vx), V_MIN);
          w.sx = (w.omega * R - w.vx) / vden;
          tireForce(d.tire, w.sx, w.alpha, w.Fz, w.gripLong, tireOut);
          const Klin = longStiffness(d.tire, w.Fz, w.gripLong);
          const sxa = Math.abs(w.sx);
          const Ksec = sxa > 1e-4 ? Math.min(Klin, Math.abs(tireOut.fx) / sxa) : Klin;
          w.Ieff = Iw + h * R * R * Ksec / vden;
          w.omega += h * (-tireOut.fx * R) / w.Ieff;
        } else w.Ieff = Iw;
        // freio como atrito implícito (não inverte o giro)
        const db = w.brakeT * h / w.Ieff;
        if (Math.abs(w.omega) <= db) w.omega = 0; else w.omega -= Math.sign(w.omega) * db;
        w.bTemp += Math.abs(w.brakeT * w.omega) * h / br.thermalMass;
      }
      // embreagem implícita (fricção limitada) entre cada motor e o(s) eixo(s) que ele aciona
      for (const u of units) {
      const eng = u.eng, engage = u.engage, axleSplit = u.split;
      if (engage > 0 && ratio !== 0) {
        let wIn = 0, invId = 0;
        for (let ax = 0; ax < nAx; ax++) {
          const S = axleSplit[ax];
          if (S === 0) continue;
          const wl = wheels[ax * 2], wr = wheels[ax * 2 + 1];
          wIn += S * (wl.omega + wr.omega) * 0.5;
          invId += S * S * (1 / wl.Ieff + 1 / wr.Ieff) * 0.25;
        }
        wIn *= ratio;
        invId *= ratio * ratio;
        let J = (wIn - eng.omega) / (1 / e.inertia + invId);
        const Jmax = rt.clutchMax * engage * h;
        J = clamp(J, -Jmax, Jmax);
        eng.omega += J / e.inertia;
        for (let ax = 0; ax < nAx; ax++) {
          if (axleSplit[ax] === 0) continue;
          const Ja = -J * axleSplit[ax] * ratio * rt.gearbox.eff;
          const wl = wheels[ax * 2], wr = wheels[ax * 2 + 1];
          // diferencial aberto: torque igual em cada roda
          wl.omega += Ja * 0.5 / wl.Ieff; wr.omega += Ja * 0.5 / wr.Ieff;
          const diff = rt.diff;
          if (diff.type !== 'open') {
            const need = (wl.omega - wr.omega) / (1 / wl.Ieff + 1 / wr.Ieff);
            const maxJ = diff.type === 'locked' ? Infinity : (diff.preload + (this.modeFx.preAdd || 0)) * h + (diff.lock + (this.modeFx.lockAdd || 0)) * Math.abs(Ja);
            const Jd = clamp(need, -maxJ, maxJ);
            wl.omega -= Jd / wl.Ieff; wr.omega += Jd / wr.Ieff;
          }
        }
      } else if (rt.diff.type !== 'open') {
        // sem torque: autoblocante mantém só o preload
        for (let ax = 0; ax < nAx; ax++) {
          if (axleSplit[ax] === 0) continue;
          const wl = wheels[ax * 2], wr = wheels[ax * 2 + 1];
          const need = (wl.omega - wr.omega) / (1 / wl.Ieff + 1 / wr.Ieff);
          const maxJ = rt.diff.type === 'locked' ? Infinity : (rt.diff.preload + (this.modeFx.preAdd || 0)) * h;
          const Jd = clamp(need, -maxJ, maxJ);
          wl.omega -= Jd / wl.Ieff; wr.omega += Jd / wr.Ieff;
        }
      }
      eng.rpm = eng.omega * 30 / Math.PI;
      if (eng.rpm > e.limiter) { eng.limiterT = 0.06; if (u.k === 0) this.events.push({ type: 'limiter' }); }
      }
      // força final do subpasso para o corpo
      for (const w of wheels) {
        if (!w.contact) continue;
        const vden = Math.max(Math.abs(w.vx), V_MIN);
        w.sx = (w.omega * w.def.R - w.vx) / vden;
        tireForce(w.def.tire, w.sx, w.alpha, w.Fz, w.gripLong, tireOut);
        const fxL = tireOut.fx;
        tireForce(w.def.tire, w.sx, w.alpha, w.Fz, w.gripLat, tireOut);
        w.fxAcc += fxL; w.fyAcc += tireOut.fy; w.sNorm = tireOut.sNorm;
      }
    }
    for (const u of units) { u.eng.torque = u.tAcc / SUBSTEPS; u.eng.load = clamp(u.thr, 0, 1); u.eng.throttle = u.thr; }
    if (this.pul) pulsarPost(this, dt);
    if (!e.electric && this.thr < 0.1 && eng.rpm > e.redline * 0.6 && Math.random() < dt * 6) this.events.push({ type: 'backfire' });
    // bateria: consumo pela potência do motor, regeneração na frenagem (limitada)
    if (e.electric) {
      const Pm = Math.max(0, (engTorqueAcc / SUBSTEPS) * eng.omega);
      const regen = this.brk > 0.05 && this.speed > 3 ? Math.min(this.brk * (e.regenKW || 150) * 1000, this.speed * rt.mass * 3) : 0;
      this.soc = clamp(this.soc - (Pm / 0.92 - regen * 0.7) * dt / ((e.batteryKWh || 80) * 3.6e6), 0, 1);
    }

    // ---- aplica forças dos pneus ----
    let slipAudio = 0, maxSlipVis = 0;
    for (const w of wheels) {
      w.angle += w.omega * dt;
      if (!w.contact) { w.fx = w.fy = 0; w.omega *= 0.998; continue; }
      w.fx = w.fxAcc / SUBSTEPS; w.fy = w.fyAcc / SUBSTEPS;
      const surf = SURFACES[w.surf] || SURFACES[0];
      // resistência ao rolamento e arrasto da superfície
      const roll = -Math.sign(w.vx) * Math.min(1, Math.abs(w.vx)) * (surf.roll * w.Fz + surf.drag * Math.min(Math.abs(w.vx), 20) / 20);
      tmpA.copy(w.wf).scale(w.fx + roll).addScaled(w.ws, w.fy);
      force.add(tmpA);
      // ponto de aplicação elevado pela altura do centro de rolagem do eixo
      tmpB.subVectors(w.cp, this.pos).addScaled(up, w.def.rollCenterH);
      torque.add(tmpB.crossVectors(tmpB, tmpA));
      // temperatura do pneu
      const slipV = Math.abs(w.omega * w.def.R - w.vx);
      w.slipPower = Math.abs(w.fx) * slipV + Math.abs(w.fy * w.vy);
      w.tTemp += (w.slipPower * 0.6 * w.def.tire.wear - (w.tTemp - (world.ambient ?? 25)) * (18 + 2.5 * Math.abs(w.vx))) * dt / 9000;
      w.wear = Math.min(1, w.wear + w.slipPower * dt * 2e-9 * (world.wearMul ?? 0));
      maxSlipVis = Math.max(maxSlipVis, w.slipPower);
      slipAudio += w.slipPower;
      w.bTemp -= (w.bTemp - 25) * (0.02 + 0.004 * this.speed) * dt * rt.brakes.cooling;
    }
    this.slipAudio = slipAudio;

    // ---- aerodinâmica: q = 0.5 rho v^2 ----
    const aero = rt.aero;
    const vf = Math.max(0, this.speedFwd);
    const qd = 0.5 * RHO_AIR * speed * speed;
    const qf = 0.5 * RHO_AIR * vf * vf;
    // asa ativa: ângulo físico com taxa limitada (histerese simples)
    if (aero.active) {
      let tgt = aero.wingBase;
      if (this.brk > 0.6 && vf > 30) tgt = aero.wingBrake;            // freio aerodinâmico
      else if (vf > aero.activeSpeed) tgt = aero.wingHigh;
      // Celestial Wings: eleva em curva e drift (histerese pelo filtro do volante)
      if (aero.curveRaise && vf > 15 && (Math.abs(this.steerFiltered) > 0.25 || Math.abs(this.beta) > 0.12)) tgt = Math.max(tgt, aero.wingHigh);
      if (aero.drs && this.thr > 0.95 && Math.abs(this.steerFiltered) < 0.1 && this.brk < 0.05 && Math.abs(this.beta) < 0.05 && vf > 50) tgt = aero.wingLow;
      this.wingTarget = tgt;
      this.wingAngle += clamp(tgt - this.wingAngle, -aero.wingRate * dt, aero.wingRate * dt);
    }
    const wingDelta = aero.active ? (this.wingAngle - aero.wingBase) : 0;
    const fxa = this.modeFx, safe = !fxa.cdSafe || (Math.abs(this.steerFiltered) < 0.12 && this.brk < 0.05 && Math.abs(this.beta) < 0.06);
    const clMul = fxa.clMul || 1, cdMul = (safe ? 1 + ((fxa.cdMul || 1) - 1) * this.modeRamp : 1) * (this.cel?.cdMul || 1);
    const ClAr = (aero.ClAr + (aero.active ? wingDelta * aero.wingClPerDeg : 0)) * clMul;
    const CdA = (aero.CdA + (aero.active ? Math.abs(wingDelta) * aero.wingCdPerDeg : 0)) * cdMul;
    // efeito solo: perde eficiência muito perto do chão ou com o carro inclinado/de lado
    let groundEff = 1;
    if (aero.groundEffect) {
      let sL = 0; for (const w of wheels) sL += w.L;
      const rh = sL / wheels.length - (wheels[0].def.Lmax - 0.06);
      groundEff = clamp(1 + aero.groundEffect * clamp(-rh, -0.05, 0.03) * 8, 0.75, 1.25) * clamp(1 - Math.abs(this.beta) * 1.2, 0.3, 1);
    }
    const yawLoss = clamp(1 - Math.abs(this.beta) * 0.9, 0.35, 1);
    const DF = qf * aero.ClAf * clMul * groundEff * yawLoss, DR = qf * ClAr * groundEff * yawLoss;
    const drag = qd * CdA;
    this.aero.drag = drag; this.aero.downF = DF; this.aero.downR = DR;
    if (speed > 0.1) {
      tmpA.copy(this.vel).scale(-drag / speed);
      force.add(tmpA);
      tmpB.copy(up).scale(aero.copY);
      torque.add(tmpB.crossVectors(tmpB, tmpA));
    }
    // pressão descendente nos centros de pressão dianteiro/traseiro
    tmpA.copy(up).scale(-DF); force.add(tmpA);
    tmpB.copy(fwd).scale(rt.a); torque.add(tmpB.crossVectors(tmpB, tmpA));
    tmpA.copy(up).scale(-DR); force.add(tmpA);
    tmpB.copy(fwd).scale(-rt.b); torque.add(tmpB.crossVectors(tmpB, tmpA));

    // ---- estabilidade (assistência configurável, torque limitado) ----
    this.yawRate = this.angVel.dot(up);
    const stab = this.assists.stability;
    const Iy = rt.inertia.y;
    if (da >= 2 && vDrift > (this.driftFactor > 0.15 ? 3 : 5) && contacts >= 2) {
      const b = this.betaReal || 0, sb = Math.sign(b) || 1;
      // giro inicial no freio de mão (inclusive AWD): torque de guinada para o lado do esterço
      if (hbOn && Math.abs(this.input.steer) > 0.3 && Math.abs(b) < 0.5 && this.speedFwd > 8) {
        // esterço do jogador para a direita (+) => guinada para a direita = torque negativo em 'up' (+guinada vira p/ +x = esquerda)
        torque.addScaled(up, -Math.sign(this.input.steer) * Iy * (da >= 3 ? 3.2 : 2.6));
      }
      if (this.driftFactor > 0.15 || Math.abs(b) > 0.6) {
        // controle de ângulo pelo VOLANTE: neutro ~29°; esterçar para dentro da curva abre o ângulo proporcionalmente,
        // até 90° com o volante todo (curva fechada / pivô) em baixa velocidade; o teto cai com a velocidade
        // (≈60° a 100 km/h, ≈45° acima de 150 km/h) para o carro não atravessar de lado em alta; contraesterço fecha (~11°)
        const c = clamp(-this.input.steer * sb, -1, 1); // >0 = contraesterço (esterço interno no mesmo sentido do deslize)
        const vS = this.speed, maxDrift = vS < 14 ? 1.57 : vS < 28 ? lerp(1.57, 1.05, (vS - 14) / 14) : lerp(1.05, 0.79, smoothstep(28, 42, vS));
        let mag = c >= 0 ? clamp(0.5 - 0.3 * c, 0.12, 0.5) : lerp(0.5, Math.max(0.5, maxDrift), Math.pow(-c, 1.25));
        if (this.chaos && c < -0.3 && this.thr > 0.6) mag = Math.max(mag, clamp(0.5 - 0.62 * c, 0.12, 1.15)); // Eclipse: volante todo para dentro + acelerador leva a ângulos extremos
        if (this.thr < 0.25 && !hbOn) mag = 0;             // tirar o pé alinha o carro (recuperação)
        if (Math.abs(this.input.steer) < 0.12 && !hbOn && this.speedFwd > 31) mag = 0; // em alta, soltar o volante também sai do drift
        if (this.chaos && this.chaos.state === 'recovery' && Math.abs(this.input.steer) < 0.15) mag = 0; // ECLIPSE: na recuperação o Chaos Balance manda (alvo = alinhar)
        // o alvo abre de forma gradual (≤ ~150°/s) para o giro não passar do ângulo pedido; fechar é imediato
        const prevMag = this.driftMag ?? mag;
        mag = mag > prevMag ? Math.min(mag, Math.max(prevMag, Math.abs(b)) + 2.6 * dt) : mag;
        this.driftMag = mag;
        const target = sb * mag;
        const dB = (b - (this.prevBeta ?? b)) / dt; // derivada do ângulo real (sem a dobra em 90°)
        // amortecimento maior perto de 90°: segura a rotação para não atravessar além do pedido
        const K = da >= 3 ? 14 : 11, D = (da >= 3 ? 3.6 : 3.0) * (1 + 1.6 * smoothstep(0.75, 1.3, Math.abs(b)));
        const tq = clamp(-Iy * K * (target - b) + Iy * D * dB, -Iy * 10, Iy * 10) * Math.max(this.driftFactor, smoothstep(0.6, 1.1, Math.abs(b)));
        torque.addScaled(up, tq);
        // trava de ângulo (~45°): evita o carro atravessar de lado e bater no muro
        // ECLIPSE (Chaos Balance): com comando coerente o limite arcade vai a 85° em baixa/média velocidade
        // a trava acompanha o ângulo pedido pelo volante (até 90° + folga), nunca abaixo de ~41°
        const lockA = Math.max(0.72, mag + 0.12, this.chaos ? rt.chaos.maxBeta * 0.92 * lerp(1, 0.5, smoothstep(30, 60, this.speedFwd)) : 0);
        if (Math.abs(b) > lockA) torque.addScaled(up, Math.sign(b) * Math.min((Math.abs(b) - lockA) * Iy * 14, Iy * 6));
        // mantém o embalo do drift (empuxo ao longo da velocidade proporcional ao acelerador)
        if (this.thr > 0.3 && speed > 3 && mag > 0) {
          // de lado as rodas empurram quase perpendicular à trajetória: o embalo cresce com o ângulo (até ~3× a 90°)
          // para a curva fechada não virar um pivô parado
          const k = rt.mass * G * (da >= 3 ? 0.3 : 0.22) * this.thr * this.driftFactor * clamp(Math.abs(b) / 0.4, 0, 1) * (1 + 1.4 * smoothstep(0.7, 1.45, Math.abs(b)));
          force.addScaled(this.vel, k / speed);
        }
        // segura a trajetória: durante o drift a velocidade é puxada para o centro da curva (o carro desliza de
        // lado mas não "escorrega para fora" até o muro); proporcional ao fator de drift, limitado a ~0,2 g
        if (speed > 6 && Math.abs(this.yawRate) > 0.05) {
          const kc = rt.mass * G * ((da >= 3 ? 0.32 : 0.28) + 0.75 * smoothstep(0.6, 1.4, Math.abs(b))) * this.driftFactor * clamp(Math.abs(b) / 0.35, 0, 1); // ângulo maior = curva mais fechada
          const sg = Math.sign(this.yawRate) / speed;
          force.x += this.vel.z * sg * kc; force.z += -this.vel.x * sg * kc;
        }
      }
    }
    // Profissional: tração integral/dianteira ganha um pequeno giro no freio de mão (o eixo dianteiro tracionado resiste à rotação)
    if (da === 1 && rt.drive !== 'RWD' && hbOn && Math.abs(this.input.steer) > 0.3 && Math.abs(this.beta) < 0.35 && this.speedFwd > 8 && contacts >= 2) {
      torque.addScaled(up, -Math.sign(this.input.steer) * Iy * 1.6);
    }
    this.prevBeta = this.betaReal || 0;
    // ---- ESC: controle de estabilidade por guinada (age como frenagem seletiva + corte de acelerador) ----
    // Intenção de drift: freio de mão recente, ou contraesterço com acelerador abaixo de ~160 km/h.
    // Sem intenção de drift, o ângulo de deriva permitido cai com a velocidade e a guinada acompanha o volante.
    this.driftIntent = Math.max(0, (this.driftIntent || 0) - dt);
    if (hbOn && this.speedFwd > 8) this.driftIntent = 1.8;
    const saNow = this.steerAngle || 0;
    if (this.driftIntent > 0 && Math.abs(this.beta) > 0.12 && Math.sign(saNow) === Math.sign(this.beta) && this.thr > 0.25 && this.speedFwd < 45) this.driftIntent = Math.max(this.driftIntent, 0.6);
    let escCut = 1;
    // Storm Balance (TEMPEST) e outros controles de vetorização: rt.vector > 1 reforça a correção de guinada
    const vec = rt.vector || 1;
    this.driftCtl = 0;
    if (!(this.chaos && this.chaos.state === 'sustain') && stab > 0 && this.speedFwd > 4 && contacts >= 3 && !(da >= 2 && this.driftFactor > 0.15)) {
      const b = this.beta, vf = this.speedFwd;
      const drifting = this.driftIntent > 0 && vf < 45;
      const cap = drifting ? [0, 1.05, 0.85, 0.7][stab] : lerp([0, 0.36, 0.24, 0.16][stab], [0, 0.12, 0.075, 0.055][stab], smoothstep(12, 42, vf)) / Math.sqrt(vec);
      if (Math.abs(b) > cap) {
        const over = Math.abs(b) - cap;
        torque.addScaled(up, Math.sign(b) * Math.min(over * Iy * 16 * vec, Iy * 6 * vec));
        escCut = Math.min(escCut, clamp(1 - over * 3 * vec, 0.3, 1));
      }
      // recuperação: sem intenção de drift e sem o jogador esterçar para dentro do deslize, a deriva residual
      // (abaixo do limite) é amortecida — o carro volta a alinhar em vez de seguir escorregando
      if (!drifting && Math.abs(b) > 0.04 && Math.abs(this.input.steer) < 0.35 && vf > 12) {
        const k = [0, 3, 5, 7][stab] * vec;
        torque.addScaled(up, Math.sign(b) * Math.min((Math.abs(b) - 0.04) * Iy * k, Iy * 2.5 * vec));
        escCut = Math.min(escCut, clamp(1 - (Math.abs(b) - 0.04) * 2.5, 0.55, 1));
      }
      // controle de drift (Storm Balance): em drift intencional, segura o ângulo numa faixa controlável
      // (≈20–38° conforme o volante) e impede o giro, sem reduzir a potência
      if (drifting && rt.driftControl) {
        const sb = Math.sign(b) || 1, c = clamp(-this.input.steer * sb, -1, 1);
        const target = sb * clamp(0.5 - 0.22 * c, 0.3, 0.68);
        if (Math.abs(b) > 0.15) {
          const dB = (b - (this.prevBetaDC ?? b)) / dt;
          const tq = clamp(-Iy * 6 * rt.driftControl * (target - b) + Iy * 1.6 * dB, -Iy * 5, Iy * 5);
          if (Math.sign(tq) === sb * -1 || Math.abs(b) > Math.abs(target)) torque.addScaled(up, Math.abs(b) > Math.abs(target) ? tq : tq * 0.5);
          this.driftCtl = 1;
        }
      }
      this.prevBetaDC = b;
      if (!drifting) {
        // guinada pretendida pelo volante (cinemática), limitada pela aderência disponível
        const rMax = 11 / Math.max(vf, 5);
        const rDes = clamp(vf * Math.tan(saNow) / (this.chaos ? this.chaos.Leff : rt.wheelbase), -rMax, rMax);
        const r = this.yawRate, err = r - rDes;
        if (Math.abs(r) > Math.abs(rDes) + 0.08 && Math.sign(err) === Math.sign(r)) {
          const e = Math.abs(err) - 0.08;
          torque.addScaled(up, -Math.sign(err) * Math.min(e * Iy * [0, 2, 3.5, 5][stab], Iy * 5));
          escCut = Math.min(escCut, clamp(1 - e * [0, 1, 2, 3][stab], 0.35, 1));
        }
      }
    }
    // ECLIPSE: o Chaos Balance substitui o ESC comum (recuperação progressiva, limitada pela aderência)
    if (this.chaos && (stab > 0 || da >= 1)) escCut = Math.min(escCut, eclipseBalance(this, dt, torque, up, contacts));
    this.escCut += (escCut - (this.escCut ?? 1)) * Math.min(1, dt * (escCut < (this.escCut ?? 1) ? 20 : 4));
    // anti-capotamento (assistência): torque de endireitamento limitado quando a carroceria inclina demais
    if (stab > 0 || da >= 2) {
      const roll = Math.asin(clamp(right.y, -1, 1)), pitch = Math.asin(clamp(fwd.y, -1, 1));
      const Iz = rt.inertia.z, Ix = rt.inertia.x;
      const lim = 0.22;
      if (Math.abs(roll) > lim && up.y > -0.2) {
        // +x (esquerda) subindo => gira sobre o eixo da frente para baixá-la
        torque.addScaled(fwd, -Math.sign(roll) * Math.min((Math.abs(roll) - lim) * Iz * 40, Iz * 18));
        const wr = this.angVel.dot(fwd); torque.addScaled(fwd, -wr * Iz * 2.5);
      }
      if (Math.abs(pitch) > 0.45 && contacts < 2) torque.addScaled(right, Math.sign(pitch) * Math.min((Math.abs(pitch) - 0.45) * Ix * 10, Ix * 6));
    }

    // PULSAR: estabilizadores traseiros abertos amortecem a guinada em arrancadas e retas (recolhem em curva/drift)
    if (this.pul && this.pul.yawDamp > 0 && contacts >= 3) torque.addScaled(up, -this.yawRate * rt.inertia.y * this.pul.yawDamp);
    // ---- integração do corpo rígido (Euler semi-implícito) ----
    const invM = 1 / rt.mass;
    this.vel.addScaled(force, invM * dt);
    // torque -> referencial do corpo
    const tl = this.q.rotateInv(torque, tmpA);
    const wl = this.q.rotateInv(this.angVel, tmpB);
    const I = rt.inertia;
    const gx = (I.y - I.z) * wl.y * wl.z, gy = (I.z - I.x) * wl.z * wl.x, gz = (I.x - I.y) * wl.x * wl.y;
    wl.x += (tl.x + gx) / I.x * dt; wl.y += (tl.y + gy) / I.y * dt; wl.z += (tl.z + gz) / I.z * dt;
    this.q.rotate(wl, this.angVel);
    // limite de segurança numérica
    const wmag = this.angVel.len(); if (wmag > 25) this.angVel.scale(25 / wmag);
    this.pos.addScaled(this.vel, dt);
    this.q.integrate(this.angVel, dt);
    this.updateFrame();

    // ---- colisões: corpo x solo e corpo x muros ----
    this.collideBody(dt);

    // ---- telemetria derivada ----
    const acc = tmpA.subVectors(this.vel, this.prevVel).scale(1 / dt);
    this.latAcc = acc.dot(this.right); this.lonAcc = acc.dot(this.fwd);
    this.contacts = contacts;
    this.airTime = contacts === 0 ? this.airTime + dt : 0;
    if (this.up.y < 0.25) this.flipTime += dt; else this.flipTime = 0;
    this.autoShift();
    this.slipVis = maxSlipVis;
  }

  // impulso em ponto (contato rígido) — retorna magnitude
  applyImpulseAt(px, py, pz, nx, ny, nz, restitution, friction, pen) {
    const r = tmpA.set(px - this.pos.x, py - this.pos.y, pz - this.pos.z);
    const vp = tmpB.crossVectors(this.angVel, r).add(this.vel);
    const n = tmpC.set(nx, ny, nz);
    const vn = vp.dot(n);
    if (pen > 0) { // correção posicional suave
      const corr = Math.min(pen, 0.25) * 0.6;
      this.pos.x += nx * corr; this.pos.y += ny * corr; this.pos.z += nz * corr;
    }
    if (vn >= 0) return 0;
    const rxn = tmpD.crossVectors(r, n);
    const iw = this.invInertiaWorld(rxn, new V3());
    const k = 1 / this.rt.mass + iw.crossVectors(iw, r).dot(n);
    const j = -(1 + restitution) * vn / k;
    // tangencial
    const vt = new V3().copy(vp).addScaled(n, -vn);
    const vtl = vt.len();
    const imp = new V3().copy(n).scale(j);
    if (vtl > 1e-3) {
      const jt = Math.min(friction * j, vtl * this.rt.mass * 0.5);
      imp.addScaled(vt, -jt / vtl);
    }
    this.vel.addScaled(imp, 1 / this.rt.mass);
    const dL = new V3().crossVectors(r, imp);
    this.angVel.add(this.invInertiaWorld(dL, new V3()));
    return j;
  }

  invInertiaWorld(v, out) {
    const l = this.q.rotateInv(v, out);
    const I = this.rt.inertia;
    l.x /= I.x; l.y /= I.y; l.z /= I.z;
    return this.q.rotate(new V3().copy(l), out);
  }

  collideBody(dt) {
    const box = this.rt.box, world = this.world;
    const pts = this._pts || (this._pts = [
      [-1, -1, 1], [1, -1, 1], [-1, -1, -1], [1, -1, -1], [-1, 1, 1], [1, 1, 1], [-1, 1, -1], [1, 1, -1],
      [-1, -0.2, 0], [1, -0.2, 0], [0, -1, 1.02], [0, -1, -1.02],
    ]);
    let wallHit = 0, hitX = 0, hitY = 0, hitZ = 0;
    const p = new V3();
    for (const c of pts) {
      this.q.rotate(tmpA.set(c[0] * box.x, box.y0 + c[1] * box.y, box.z0 + c[2] * box.z), p).add(this.pos);
      // solo
      world.groundAt(p.x, p.z, this.trackHint, groundOut);
      if (p.y < groundOut.h) {
        const pen = (groundOut.h - p.y) * groundOut.ny;
        this.applyImpulseAt(p.x, p.y, p.z, groundOut.nx, groundOut.ny, groundOut.nz, 0.1, 0.3, pen);
        if (c[1] > 0) this.roofScrape = 1;
      }
      // muros
      if (c[1] < 0.5 && world.wallCheck(p.x, p.z, this.trackHint, wallOut)) {
        // aplicado na altura do CG: o muro gira o carro em guinada, mas não o tomba
        const j = this.applyImpulseAt(p.x, this.pos.y, p.z, wallOut.nx, 0, wallOut.nz, 0.22, 0.15, wallOut.pen);
        if (j > wallHit) { wallHit = j; hitX = p.x; hitY = p.y; hitZ = p.z; }
      }
    }
    if (wallHit > 300) {
      this.events.push({ type: 'wall', impulse: wallHit, x: hitX, y: hitY, z: hitZ });
      this.damage = Math.min(1, this.damage + wallHit / 3.0e5 * damageFactor(this) * (this.rt.armor ?? 1) * (this.modeFx.armorMul && this.overdriveArmor !== false ? this.modeFx.armorMul : 1));
    }
  }

  // telemetria resumida para HUD/oficina
  telemetry() {
    return {
      speed: this.speed, rpm: this.engine.rpm, gear: this.gear, boost: this.engine.boost,
      wheels: this.wheels.map((w) => ({ travel: w.c, load: w.Fz, contact: w.contact, slipRatio: w.sx, slipAngle: w.alpha, temp: w.tTemp, brakeTemp: w.bTemp, camber: w.camber, susV: w.susV })),
      latAcc: this.latAcc, lonAcc: this.lonAcc, beta: this.beta, aero: { ...this.aero },
    };
  }
}
