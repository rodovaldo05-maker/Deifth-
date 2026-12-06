// Pistas de efeito e som por animação, em ticks de 60 Hz. Fontes:
//  1) listas fx/sfx explícitas das fichas (erupção, fissura, pedras, pegadas, chama no osso, cone, rastro,
//     anel, poeira, esteira, linhas, jato, brasas, coluna);
//  2) efeitos derivados dos eventos de contato (varredura → fita no membro real; área → aviso, pisão,
//     erupção/pressão; pouso → impacto no chão; investida → antecipação no ombro, esteira e cone no contato;
//     agarrão; feixe → convergência, núcleo e hélices, pulsos; janela reativa → aura e coice de resposta);
//  3) roteiros de locomoção, defesa, dash, transformação, despertar e golpe fatal (marcos dos guias).
// preview = true desenha um contato simulado no tick ativo (visualizador sem alvo); na arena o contato
// real vem da simulação e preview fica desligado.
import * as THREE from 'three';

const T = (ticks) => ticks / 60;
const power = (dmg = 3) => Math.min(1.9, Math.max(0.6, 0.55 + dmg / 6));
const feetOf = (o) => (o.quad ? ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'] : ['foot_L', 'foot_R']);
export const stepSound = (o) => (!o.quad ? 'passo' : o.ch === 'besta' ? 'pata' : 'casco');

/** som de contato pelo membro que acerta */
export function hitSound(ch, form, box, dmg = 3) {
  const b = box?.bone || '';
  if (b === 'head') return (box.off?.[2] ?? 0) > 0.3 ? (ch === 'besta' ? 'mordida' : 'chifrada') : ch === 'besta' ? 'hitPesado' : 'chifrada';
  if (b.startsWith('ear')) return 'chifrada';
  if (b.startsWith('shin')) return 'joelho';
  if (b.startsWith('upperArm') || b === 'chest') return 'ombro';
  if (b.startsWith('hPaw')) return 'coice';
  if (b.startsWith('fPaw')) return ch === 'besta' ? 'garra' : 'hitPesado';
  if (b.startsWith('hand') && ch === 'besta' && form === 'hibrido') return 'garra';
  if (b.startsWith('foot') && dmg >= 4.5) return 'coice';
  return dmg >= 3.5 ? 'hitPesado' : 'hitLeve';
}

const res = (x, tr) => (x === 'land' ? tr.land : x);
const durOf = (e, tr, def = 0.3) => { const a = res(e.t, tr), b = res(e.until, tr); return b != null && a != null && b > a ? T(b - a) : def; };

/** efeitos explícitos das fichas */
const FXK = {
  erupcao: (fx, o, e) => fx.eruption(o, e.x0 ?? 0.2, e.x1 ?? 1.2, e.h ?? 0.6, e.ttl ?? 0.4, { fan: e.fan, wide: e.wide }),
  fissura: (fx, o, e) => fx.fissure(o, o.at(e.x ?? 0), (e.r ?? 1) * o.scale, e.ttl ?? 1.3),
  pedras: (fx, o, e) => fx.debris(o, o.at(e.x ?? 0.8), e.n ?? 8, 1.1),
  pegada: (fx, o, e) => { const p = o.wpos(e.bone); p.y = 0; fx.footprint(o, p, e.bone.startsWith('foot') ? 'foot' : 'paw', e.ttl ?? 0.7); },
  pegadas: (fx, o, e, tr) => fx.footprints(o, feetOf(o), durOf(e, tr), e.ttl ?? 0.6, () => tr.sound(stepSound(o), o, { vol: 0.8 })),
  chamaOsso: (fx, o, e, tr) => fx.boneFlame(o, e.bone, null, durOf(e, tr), e.s ?? 0.4, { grow: e.grow }),
  cone: (fx, o, e, tr) => fx.cone(o, e.bone, null, durOf(e, tr, 0.25), e.s ?? 1),
  rastro: (fx, o, e, tr) => { const d = durOf(e, tr, 0.12); fx.trail(o, e.bone, null, d, { w: e.w ?? 0.18, ttl: 0.26, a: 1.2 }); if (e.double) fx.trail(o, e.bone, [0, 0.14, -0.05], d, { w: (e.w ?? 0.18) * 0.7, ttl: 0.2 }); },
  anel: (fx, o, e) => fx.ring(o, o.at(e.x ?? 0), (e.r ?? 1) * o.scale, e.ttl ?? 0.4, { wall: (e.r ?? 1) >= 1.4 }),
  poeira: (fx, o, e) => fx.dust(o, o.at(e.x ?? 0), e.n ?? 10, { back: e.back, ring: e.ring }),
  esteira: (fx, o, e, tr) => fx.wake(o, e.bones, durOf(e, tr), { grow: e.grow }),
  linhas: (fx, o, e, tr) => fx.speedLines(o, durOf(e, tr)),
  jato: (fx, o, e) => fx.jet(o, o.wpos(e.bone), new THREE.Vector3(0, -1, 0).addScaledVector(o.fwd(), -0.5), 1),
  brasas: (fx, o, e, tr) => fx.embers(o, e.bone, null, durOf(e, tr)),
  coluna: (fx, o, e) => fx.column(o, o.at(e.x ?? 0), e.h ?? 2.4, e.r ?? 0.5, e.ttl ?? 0.45),
};

/** pistas de um golpe (físico ou especial) */
export function moveCues(m, { ch, form, preview = true } = {}) {
  const C = [], at = (t, run) => { if (t != null) C.push({ t: typeof t === 'number' ? Math.max(0, t) : t, run }); };
  const fxl = m.fx || [], sfxl = m.sfx || [];
  const has = (k, pred) => fxl.some((f) => f.k === k && (!pred || pred(f)));
  const sfxNear = (t) => sfxl.some((s) => (t === 'land' ? s.t === 'land' : typeof s.t === 'number' && Math.abs(s.t - t) <= 2));
  const spec = m.kind === 'especial', heavy = m.kind !== 'ataque';
  for (const f of fxl) { const run = FXK[f.k]; if (run) at(f.t, (fx, o, tr) => run(fx, o, f, tr)); }
  for (const s of sfxl) at(s.t, (fx, o, tr) => tr.sound(s.s, o));
  for (const e of m.events || []) {
    if (e.type === 'sweep') {
      for (const b of e.boxes) {
        if (!has('rastro', (f) => f.bone === b.bone)) at(e.from - 3, (fx, o) => fx.trail(o, b.bone, b.off, T(e.to - e.from + 5), { w: b.r * (spec ? 1.35 : heavy ? 1.05 : 0.8), ttl: spec ? 0.26 : 0.18, a: spec ? 1.3 : heavy ? 1 : 0.75 }));
        if (spec && !has('chamaOsso', (f) => f.bone === b.bone)) at(e.from - 8, (fx, o) => fx.boneFlame(o, b.bone, b.off, T(e.to - e.from + 8), 0.3, { rate: 35 }));
      }
      if (preview) at(e.from + 1, (fx, o, tr) => {
        const b = e.boxes[0]; fx.impact(o, o.wpos(b.bone, b.off), { power: power(e.dmg) });
        tr.sound(hitSound(ch, form, b, e.dmg), o); if (e.dmg >= 4.5 || e.shake) fx.shake(e.shake || 0.22, 0.12);
      });
    } else if (e.type === 'area') {
      const t1 = e.until ?? e.tick;
      at(e.tick - 7, (fx, o) => fx.warn(o, e.x0, e.x1, T(Math.min(7, e.tick) + (t1 - e.tick)) + 0.05, { ring: e.ring, w: 1.1 }));
      at(e.tick, (fx, o, tr) => {
        const ring = !!e.ring, center = ring ? o.at(0) : o.at((e.x0 + e.x1) / 2);
        const r = ring ? Math.max(Math.abs(e.x0), Math.abs(e.x1)) : Math.max(0.6, Math.abs(e.x1 - e.x0) * 0.55);
        const P = power(e.dmg) * (spec ? 1.2 : 1);
        fx.stomp(o, center, { r, power: P, crack: !has('fissura') && (e.dmg >= 4 || spec), debris: has('pedras') ? 0 : e.dmg >= 4 ? 6 : 0, dust: has('poeira') ? 0 : 10 });
        if (!has('erupcao') && (spec || !o.fire)) fx.eruption(o, ring ? -r : e.x0, ring ? r : e.x1, o.fire ? 0.5 : 0.4, 0.32, { wide: ring });
        if (!has('pegada')) { const ft = feetOf(o)[o.quad ? 0 : 1]; const p = o.wpos(ft); if (p.y < 0.35) { p.y = 0; fx.footprint(o, p, o.quad ? 'paw' : 'foot', 0.7); } }
        fx.shake(e.shake || (e.dmg >= 5 ? 0.3 : e.dmg >= 4 ? 0.15 : 0), 0.14);
        if (!sfxNear(e.tick)) tr.sound(e.dmg >= 5 || spec ? 'pisaoGrave' : 'pisao', o);
      });
    } else if (e.type === 'land') {
      at('land', (fx, o, tr) => {
        const r = Math.max(Math.abs(e.x0), Math.abs(e.x1)), c = o.at(0);
        fx.stomp(o, c, { r, power: 1.5, crack: !has('fissura'), debris: has('pedras') ? 0 : 10, dust: has('poeira') ? 0 : 18 });
        if (!has('anel')) fx.ring(o, c, r * 1.2, 0.5, { wall: true });
        if (!o.fire) fx.dome(o, c.clone().setY(0.2), r * 0.8, 0.35);
        fx.shake(e.shake ?? 0.45, 0.18);
        if (!sfxNear('land')) tr.sound('grave', o);
      });
      at(e.from, (fx, o) => fx.warn(o, e.x0, e.x1, T(e.to - e.from), { ring: true }));
    } else if (e.type === 'body') {
      const b = e.boxes[e.boxes.length - 1], lead = Math.min(14, e.from);
      at(e.from - lead, (fx, o) => fx.converge(o, (out) => o.wpos(b.bone, b.off, out), T(lead), { r: 0.6, rate: 55 }));
      at(e.from - 2, (fx, o) => { for (const bx of e.boxes) fx.trail(o, bx.bone, bx.off, T(e.to - e.from + 6), { w: bx.r * 1.2, ttl: 0.28 }); fx.dust(o, o.at(-0.3), 8, { back: true }); });
      if (preview) at(e.from + 1, (fx, o, tr) => {
        const p = o.wpos(b.bone, b.off); fx.impact(o, p, { power: power(e.dmg) * 1.2 });
        const cn = fx.cone(o, b.bone, b.off, 0.22, 1.3, { forward: true }); cn.owner = null;
        tr.sound(ch === 'besta' ? 'ombro' : 'chifrada', o); fx.shake(0.35, 0.15);
      });
    } else if (e.type === 'grab') {
      at(e.from, (fx, o, tr) => { for (const bx of e.boxes.slice(0, 2)) fx.boneFlame(o, bx.bone, bx.off, T(e.to - e.from), 0.16, { rate: 22 }); tr.sound('agarrar', o); });
    } else if (e.type === 'beam') {
      const pre = Math.min(24, e.from);
      at(e.from - pre, (fx, o, tr) => {
        const sock = (out) => o.wpos(e.bone, e.off, out);
        fx.converge(o, sock, T(pre), { r: 1.1, rate: 90 }); fx.orbit(o, sock, T(pre + 4), { n: 3, r: 0.42, speed: 9, w: 0.08 }); tr.sound('pressao', o);
      });
      at(e.from, (fx, o, tr) => {
        const B = fx.beam(o, e.bone, e.off, { len: e.len, w: e.w, dur: T(e.to - e.from), pulses: (e.pulses || []).map((p) => T(p - e.from)) });
        tr.beam = B; tr.sound('rajada', o); fx.shake(0.25, 0.15);
      });
      for (const p of e.pulses || []) at(p, (fx, o, tr) => {
        tr.sound('pulso', o, { vol: 0.7 });
        if (preview && tr.beam) { const end = tr.beam.end(); fx.impact(o, end.clone().addScaledVector(tr.beam.dir, -e.len * 0.6).setY(Math.max(0.6, end.y)), { power: 0.9, dir: tr.beam.dir }); }
      });
      at(e.to, (fx, o, tr) => { if (!tr.beam) return; const end = tr.beam.end(); fx.dome(o, end, 1.4, 0.35); fx.ring(o, end.clone().setY(0), 1.6, 0.4); });
    } else if (e.type === 'react') {
      at(e.from, (fx, o, tr) => { fx.warn(o, -e.range, e.range, T(e.to - e.from), { ring: true }); fx.aura(o, T(e.to - e.from), { rate: 35 }); tr.sound(ch === 'besta' ? 'rosnado' : 'sopro', o, { vol: 0.7 }); });
      if (preview) {
        const k0 = e.from + 4 + e.kick.delay;
        at(k0 - 3, (fx, o) => { for (const bx of e.kick.boxes) fx.trail(o, bx.bone, bx.off, T(e.kick.dur + 5), { w: bx.r * 1.3, ttl: 0.26, a: 1.3 }); });
        at(k0 + 1, (fx, o, tr) => { const bx = e.kick.boxes[0]; fx.impact(o, o.wpos(bx.bone, bx.off), { power: power(e.dmg) }); tr.sound(hitSound(ch, form, bx, e.dmg), o); fx.shake(0.35, 0.15); });
      }
    }
  }
  if (m.jump) {
    at(m.jump.tick, (fx, o, tr) => { fx.dust(o, o.at(0), 8, { ring: true, power: 0.6 }); if (!sfxNear(m.jump.tick)) tr.sound('salto', o); });
    if (!(m.events || []).some((e) => e.type === 'land')) at('land', (fx, o, tr) => { fx.dust(o, o.at(0), 10, { ring: true, power: 0.7 }); tr.sound('pouso', o); });
  }
  for (const s of m.motion || []) {
    const dx = Math.abs(s.dx || 0), len = s.to - s.from;
    if (dx >= 1.2 && len > 0) at(s.from, (fx, o, tr) => { fx.dust(o, o.at(-0.2), 10, { back: true }); if (dx >= 2) fx.speedLines(o, T(len)); if (!sfxNear(s.from)) tr.sound('arrancada', o, { vol: 0.8 }); });
  }
  if (spec && !has('chamaOsso') && !has('esteira')) { // antecipação no soquete do primeiro contato
    const e0 = (m.events || []).find((e) => e.boxes?.length);
    if (e0 && e0.type !== 'body') { const b = e0.boxes[0], t1 = Math.max(4, Math.min(m.ph[0], (e0.from ?? m.ph[0]) - 2)); at(0, (fx, o) => fx.converge(o, (out) => o.wpos(b.bone, b.off, out), T(t1), { r: 0.7, rate: 45 })); }
  }
  return C;
}

const FOOTSTEP_ANIMS = new Set(['walk', 'back', 'run', 'trot', 'gallop', 'sprint']);
/** pistas de locomoção, defesa/reações, dash, transformação, despertar e fatal */
export function animCues(ch, form, anim, item, { preview = true, ticks = 60 } = {}) {
  if (item?.move && item.anim === anim) return moveCues(item.move, { ch, form, preview });
  const C = [], at = (t, run) => C.push({ t, run });
  const quad = form === 'fera', chest = (o, out) => o.wpos('chest', [0, 0, 0.1], out);
  if (item?.dash) {
    const d = item.dash, [t0, t1, t2] = d.ticks, dir = Math.sign(d.dx || 1);
    at(0, (fx, o, tr) => { fx.dust(o, o.at(dir > 0 ? -0.2 : 0.2), 9, { back: dir > 0 }); tr.sound('arrancada', o, { vol: 0.8 }); if (d.vy > 0) tr.sound('salto', o); });
    at(t0, (fx, o) => { fx.speedLines(o, T(t1)); fx.trail(o, 'chest', null, T(t1 + 2), { w: 0.5, ttl: 0.18, a: 0.6 }); });
    at(t0 + t1, (fx, o, tr) => { if (d.vy < 0) { fx.stomp(o, o.at(0), { r: 1, power: 1, dust: 12 }); tr.sound('pisao', o); } else { fx.dust(o, o.at(0), 6, { ring: true, power: 0.5 }); tr.sound('pouso', o, { vol: 0.6 }); } });
    return C;
  }
  if (FOOTSTEP_ANIMS.has(anim)) {
    at(0, (fx, o, tr) => fx.footprints(o, feetOf(o), T(ticks), anim === 'sprint' || anim === 'gallop' ? 0.5 : 0.4, () => tr.sound(stepSound(o), o, { vol: anim === 'walk' || anim === 'back' ? 0.6 : 0.9 }), { prints: anim !== 'walk' && anim !== 'back' }));
    if (anim === 'sprint') at(0, (fx, o, tr) => { fx.dust(o, o.at(-0.3), 10, { back: true }); fx.speedLines(o, T(ticks)); tr.sound('arrancada', o, { vol: 0.6 }); });
    return C;
  }
  const hitAt = (t, p, s, o2 = {}) => at(t, (fx, o, tr) => { const c = chest(o); c.addScaledVector(o.fwd(), 0.25); fx.impact(o, c, { power: p, dir: o.fwd().negate(), ...o2 }); tr.sound(s, o); });
  switch (anim) {
    case 'jump': at(3, (fx, o, tr) => { fx.dust(o, o.at(0), 8, { ring: true, power: 0.6 }); tr.sound('salto', o); }); break;
    case 'land': at(0, (fx, o, tr) => { fx.dust(o, o.at(0), 10, { ring: true, power: 0.7 }); tr.sound('pouso', o); }); break;
    case 'brake': case 'turn': at(2, (fx, o, tr) => { fx.dust(o, o.at(0.4), 10, { dir: o.fwd() }); tr.sound('arrancada', o, { vol: 0.5 }); }); break;
    case 'blockHit': hitAt(0, 0.8, 'guarda', { block: true }); break;
    case 'parry': at(1, (fx, o, tr) => { const p = o.wpos(quad ? 'fPaw_R' : 'hand_R'); fx.impact(o, p, { power: 1, parry: true }); tr.sound('parry', o); }); break;
    case 'guardBreak': hitAt(0, 1.2, 'quebraGuarda', { block: true }); at(0, (fx) => fx.shake(0.3, 0.15)); break;
    case 'hitLight': hitAt(0, 0.6, 'hitLeve'); break;
    case 'hitHeavy': hitAt(0, 1.2, 'hitPesado'); at(0, (fx) => fx.shake(0.2, 0.12)); break;
    case 'launched': hitAt(0, 1.3, 'hitPesado'); break;
    case 'knockdown': hitAt(0, 1.2, 'hitPesado'); at(Math.round(ticks * 0.45), (fx, o, tr) => { fx.dust(o, o.at(-0.5), 14, { ring: true, power: 0.8 }); tr.sound('pouso', o); fx.shake(0.15, 0.1); }); break;
    case 'getUp': at(2, (fx, o) => fx.dust(o, o.at(0), 6, { ring: true, power: 0.4 })); break;
    case 'ko': hitAt(0, 1.5, 'hitPesado'); at(Math.round(ticks * 0.55), (fx, o, tr) => { fx.dust(o, o.at(-0.6), 20, { ring: true }); tr.sound('ko', o); fx.shake(0.3, 0.18); }); break;
    case 'T_out': at(0, (fx, o, tr) => { fx.transform(o, 'charge', T(ticks)); tr.sound('transformar', o); }); break;
    case 'T_in': at(0, (fx, o, tr) => { if (form === 'humano') { fx.ring(o, o.at(0), 1.6, 0.45); fx.dust(o, o.at(0), 10, { ring: true }); tr.sound('reversao', o); } else { fx.transform(o, 'burst'); tr.sound('grave', o, { vol: 0.8 }); } });
      if (form !== 'humano') at(8, (fx, o, tr) => tr.sound(ch === 'besta' ? (form === 'fera' ? 'rugido' : 'rugidoCurto') : form === 'fera' ? 'relincho' : 'relinchoCurto', o)); break;
    case 'awaken': at(0, (fx, o, tr) => { fx.converge(o, (out) => chest(o, out), T(24), { r: 1.4, rate: 110 }); fx.aura(o, T(24), { rate: 70 }); tr.sound('pressao', o); });
      at(24, (fx, o, tr) => { fx.transform(o, 'burst'); fx.aura(o, 4, { rate: 45 }); tr.sound('despertar', o); });
      at(28, (fx, o, tr) => tr.sound(ch === 'besta' ? 'rugidoCurto' : 'relinchoCurto', o)); break;
    case 'fatalEntry': fatalEntry(at, ch, quad, preview); break;
    case 'fatalPre': fatalEntry(at, ch, false, preview); pressure(at, ch, 30, 118); break;
    case 'fatal': if (ch === 'besta') fatalBesta(at, preview); else fatalCavalo(at, preview); break;
    default: break;
  }
  return C;
}
function fatalEntry(at, ch, quad, preview) {
  const box = quad ? (ch === 'besta' ? { bone: 'head', off: [0, -0.06, 0.36] } : { bone: 'head', off: [0, 0.04, 0.14] }) : { bone: 'hand_R', off: [0, -0.09, 0.02] };
  const hit = quad ? 17 : 13;
  at(hit - 5, (fx, o) => fx.trail(o, box.bone, box.off, T(9), { w: 0.3, ttl: 0.24, a: 1.3 }));
  at(hit - 10, (fx, o) => fx.converge(o, (out) => o.wpos(box.bone, box.off, out), T(10), { r: 0.6, rate: 60 }));
  if (preview) at(hit, (fx, o, tr) => { fx.impact(o, o.wpos(box.bone, box.off), { power: 1.6 }); tr.sound(hitSound(ch, quad ? 'fera' : 'humano', box, 5), o); fx.shake(0.35, 0.15); });
}
/** pressão inicial do fatal: fissuras em círculo (Cavalo) ou anéis rubros avançando e pedras flutuando (Besta) */
function pressure(at, ch, t0, t1) {
  at(t0, (fx, o, tr) => { fx.converge(o, (out) => o.wpos('chest', null, out), T(t1 - t0), { r: 1.2, rate: 60 }); tr.sound(ch === 'besta' ? 'pressao' : 'grave', o, { vol: 0.8 }); if (ch === 'besta') fx.floatRocks(o, o.at(0.5), 14, T(t1 - t0 + 30)); });
  for (let k = 0, t = t0 + 4; t < t1; t += 18, k++) {
    if (ch === 'besta') at(t, (fx, o) => fx.ring(o, o.at(0.6 + k * 0.45), 1.1 + k * 0.15, 0.5, { thick: 0.08 }));
    else at(t, (fx, o, tr) => { const a = k * 1.3 + 0.4, r = 1.5, c = o.at(0); c.x += Math.cos(a) * r; c.z += Math.sin(a) * r; fx.fissure(o, c, 0.9, 2.2); fx.eruption(o, 0, 0.01, 0.25, 0.3); tr.sound('fissura', o, { vol: 0.7 }); });
  }
}
function fatalCavalo(at, preview) {
  fatalEntry(at, 'cavalo', true, preview);
  pressure(at, 'cavalo', 20, 118);
  at(125, (fx, o, tr) => { fx.column(o, o.at(0), 3.6, 0.8, 0.6); fx.ring(o, o.at(0), 3, 0.6, { wall: true }); fx.shake(0.35, 0.18); tr.sound('relincho', o); fx.aura(o, T(700 - 125), { rate: 28 }); });
  at(140, (fx, o) => { fx.boneFlame(o, 'fPaw_L', null, T(75), 0.35); fx.boneFlame(o, 'fPaw_R', null, T(75), 0.35); });
  at(240, (fx, o, tr) => { tr.sound('arrancada', o); fx.wake(o, ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'], T(240), { grow: true }); fx.footprints(o, ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'], T(240), 0.5, () => tr.sound('casco', o, { vol: 0.8 })); });
  at(262, (fx, o) => fx.speedLines(o, T(218)));
  at(360, (fx, o, tr) => { fx.orbit(o, (out) => o.wpos('chest', null, out), T(120), { n: 4, r: 1.7, speed: 3.2, w: 0.4 }); tr.sound('relinchoCurto', o, { vol: 0.6, pitch: 0.8 }); });
  at(480, (fx, o, tr) => { const p = o.wpos('head', [0, 0.04, 0.3]); if (preview) fx.impact(o, p, { power: 1.9 }); const c = fx.cone(o, 'head', [0, 0.04, 0.3], 0.3, 1.8, { forward: true }); c.owner = null; tr.sound('chifrada', o); tr.sound('grave', o, { vol: 0.7 }); fx.shake(0.55, 0.2); });
  at(545, (fx, o, tr) => { fx.dust(o, o.at(0), 14, { ring: true }); tr.sound('salto', o); fx.wake(o, ['fPaw_L', 'fPaw_R'], T(100)); });
  at(600, (fx, o, tr) => tr.sound('assobio', o));
  at(648, (fx, o, tr) => { const c = o.at(0.9); fx.column(o, c, 5.5, 1.0, 0.7); fx.stomp(o, c, { r: 2.6, power: 2, crack: true, debris: 12, dust: 22 }); fx.fissure(o, o.at(0.2), 1.6, 2); fx.shake(0.75, 0.22); tr.sound('grave', o); tr.sound('pisaoGrave', o, { delay: 0.05 }); });
  at(730, (fx, o, tr) => { tr.sound('relincho', o); fx.embers(o, 'head', null, T(45)); });
}
function fatalBesta(at, preview) {
  fatalEntry(at, 'besta', true, preview);
  pressure(at, 'besta', 20, 118);
  at(140, (fx, o, tr) => { tr.sound('rugido', o); fx.ring(o, o.at(0), 3.2, 0.55, { wall: true }); fx.dust(o, o.at(0), 20, { ring: true }); fx.shake(0.35, 0.18); fx.aura(o, T(790 - 140), { rate: 26 }); });
  at(245, (fx, o, tr) => { tr.sound('arrancada', o); fx.dust(o, o.at(-0.3), 12, { back: true }); });
  at(252, (fx, o) => { fx.wake(o, ['fPaw_L', 'fPaw_R', 'hPaw_L', 'hPaw_R'], T(50)); fx.speedLines(o, T(48)); });
  at(300, (fx, o, tr) => { const p = o.wpos('fPaw_L'); if (preview) fx.impact(o, p, { power: 1.6 }); fx.dust(o, o.at(0.8), 16); tr.sound('hitPesado', o); fx.shake(0.4, 0.15); });
  at(315, (fx, o, tr) => tr.sound('rosnado', o));
  at(380, (fx, o, tr) => { fx.dust(o, o.at(0), 12, { ring: true }); tr.sound('salto', o); });
  at(460, (fx, o, tr) => { const c = o.at(0.8); fx.stomp(o, c, { r: 3, power: 2, crack: true, debris: 12, dust: 22 }); fx.ring(o, c, 3.6, 0.6, { wall: true, thick: 0.14 }); fx.dome(o, c.clone().setY(0.2), 2.2, 0.4); fx.shake(0.6, 0.2); tr.sound('grave', o); });
  const mouth = (o, out) => o.wpos('head', [0, -0.04, 0.42], out);
  at(500, (fx, o, tr) => { fx.converge(o, (out) => mouth(o, out), T(160), { r: 1.6, rate: 70 }); fx.orbit(o, (out) => mouth(o, out), T(165), { n: 3, r: 0.55, speed: 8, w: 0.09 }); fx.floatRocks(o, o.at(1.2), 16, T(170)); tr.sound('pressao', o); });
  at(560, (fx, o, tr) => tr.sound('rosnado', o, { pitch: 0.85 }));
  at(590, (fx, o, tr) => tr.sound('pressao', o, { pitch: 1.15 }));
  at(668, (fx, o, tr) => { const B = fx.beam(o, 'head', [0, -0.04, 0.42], { len: 9, w: 1.4, dur: T(102) }); tr.beam = B; tr.sound('rajada', o); tr.sound('rugido', o, { vol: 0.6 }); fx.shake(0.35, 0.2); });
  for (const t of [672, 700, 730, 760]) at(t, (fx, o, tr) => { if (!tr.beam) return; const e = tr.beam.end(); e.y = 0; fx.dome(o, e.clone().setY(0.5), t === 672 ? 3 : 2.2, 0.5); fx.ring(o, e, 3, 0.45, { wall: t === 672 }); if (t === 672) { fx.debris(o, e, 12, 1.3); tr.sound('grave', o, { vol: 0.8 }); } });
  at(805, (fx, o, tr) => { tr.sound('rugido', o); fx.dust(o, o.at(0), 10, { ring: true, power: 0.5 }); });
}
