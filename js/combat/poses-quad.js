// Coreografias das formas completas (quadrúpedes) do Cavalo Demônio, da Besta e do Tigre Branco, em ticks de 60 Hz, a partir
// das poses-chave dos guias V5.1: locomoção, defesa e reações, dash, 16 golpes físicos, 7 especiais,
// transformação, despertar e golpe fatal. Patas apoiadas por IK (pseudo-ossos ik_fL/ik_fR/ik_hL/ik_hR =
// [Δz, Δy, inclinação] relativos à pata em repouso; ver plant.js); ciclos de passada por fase (FK).
import { keyed, mix, env, TAU, LEGS, legCycle, beastLeg, beastLife, neckPose } from '../characters/anim.js';
import { smooth, lerp } from '../characters/kit.js';

const ease3 = (x) => 1 - (1 - x) ** 3;
const easeIO = (x) => x * x * (3 - 2 * x);
/** alvo de uma pata: [Δz (frente), Δy (altura), inclinação do punho/jarrete] */
const ik = (k, dz = 0, dy = 0, tl = 0) => ({ ['ik_' + k]: [dz, dy, tl] });
const PL = mix(ik('fL'), ik('fR'), ik('hL'), ik('hR'));
/** tronco: quadril (altura, avanço, inclinação), peito (altura, avanço, inclinação), coluna */
const body = (hy = 0, hz = 0, hp = 0, cy = 0, cz = 0, cp = 0, sp = 0) => ({ '@hips': [0, hy, hz], hips: [hp, 0, 0], '@chest': [0, cy, cz], chest: [cp, 0, 0], spine1: [sp, 0, 0], spine2: [sp, 0, 0] });
const N = (n1, n2, n3, h, yaw = 0) => neckPose(n1, n2, n3, h, yaw);
const jaw = (x) => ({ jaw: [x, 0, 0] });
const ears = (x) => ({ earL: [x, 0, 0], earR: [x, 0, 0] });
const tail = (x, y = 0) => ({ tail1: [x, y, 0], tail2: [x * 0.7, y, 0], tail3: [x * 0.5, y, 0] });
const shiftX = (x) => ({ '@chest': [x, 0, 0], '@hips': [x * 0.6, 0, 0] });

/**
 * rest: posições de repouso; char: 'cavalo' | 'besta' | 'tigre'; MV: tabela de golpes da forma completa (byKey).
 * Retorna { nome: { name, ticks, loop, fn(t, P, c) } } com c = { time (s), trig, land }.
 */
export function quadAnims(rest, char, MV) {
  const besta = char === 'besta', tigre = char === 'tigre', cat = besta || tigre;
  /** durações por personagem (guias V5.1): [cavalo, besta, tigre] */
  const tk = (cv, bs, tg) => (tigre ? tg : besta ? bs : cv);
  const A = {};
  const def = (name, ticks, fn, loop = false) => { A[name] = { name, ticks, loop, fn }; };
  const act = (key) => { const m = MV[key]; return { m, p: m.ph[0], a: m.ph[0] + m.ph[1], T: m.total }; };
  const life = (P, c, amt = 0.5) => beastLife(P, c.time, amt);
  /** ciclo de passada (FK): offs = fase de cada pata; duty = fração de apoio */
  const cycle = (P, t, n, o) => {
    const ph = (t / n) * (o.dir || 1);
    for (const [ty, , S] of LEGS) { const cy = legCycle(ph + o.offs[ty + S], o.duty); beastLeg(P, ty, S, cy.a, cy.lift, o.A[ty], o.liftK); }
    const w = TAU * ph, fk = o.flex;
    P.pos('hips', 0, -0.01 + o.bob * Math.cos(2 * w + 0.6) + (o.low || 0), 0);
    P.pos('chest', 0, o.bob * Math.cos(2 * w) + (o.low || 0), 0);
    P.rot('hips', fk * Math.sin(w), 0.05 * Math.sin(w), 0.03 * Math.sin(w));
    P.rot('spine1', -fk * 0.6 * Math.sin(w), -0.03 * Math.sin(w), 0);
    P.rot('spine2', -fk * 0.5 * Math.sin(w), -0.03 * Math.sin(w), 0);
    P.rot('chest', fk * 0.4 * Math.sin(w + 0.4), 0.03 * Math.sin(w), -0.03 * Math.sin(w));
    P.rot('neck1', o.neckK * 0.08 * Math.cos(2 * w) + (o.neck || 0), 0, 0);
    P.rot('neck2', -o.neckK * 0.05 * Math.cos(2 * w + 0.5) + (o.neck || 0) * 0.6, 0, 0);
    P.rot('head', 0.08 * o.neckK + o.neckK * 0.06 * Math.cos(2 * w + 1), 0.04 * Math.sin(w), 0);
    P.rot('jaw', (besta ? 0.12 : 0.06) + 0.04 * Math.sin(2 * w), 0, 0);
    for (let i = 1; i <= 3; i++) P.rot('tail' + i, 0.1 * Math.sin(2 * w - i * 0.8) * o.neckK, 0.15 * Math.sin(w - i * 0.6), 0);
  };
  const WALK = { offs: { hL: 0.7, fL: 0.45, hR: 0.2, fR: -0.05 }, duty: 0.7, A: { f: 0.34, h: 0.3 }, liftK: 0.9, bob: 0.012, flex: 0.03, neckK: 1 };
  const TROT = { offs: { fL: 0, hR: 0, fR: 0.5, hL: 0.5 }, duty: 0.42, A: { f: 0.5, h: 0.45 }, liftK: 1.1, bob: 0.03, flex: 0.06, neckK: 1.2 };
  const GALLOP = { offs: { hL: 0, hR: -0.08, fL: -0.42, fR: -0.52 }, duty: 0.34, A: { f: 0.72, h: 0.64 }, liftK: 1.25, bob: 0.045, flex: 0.17, neckK: 1.6, neck: tk(0, 0.1, 0.06) };

  // ---------------------------------------------------------------- 02 locomoção
  const NI = tk(150, 144, 120);
  def('idle', NI, (t, P, c) => { // tórax expande, peso migra entre as dianteiras, pescoço e cauda compensam
    const ph = (t / NI) * TAU, b = Math.sin(2 * ph);
    life(P, c, 0.8);
    keyed(P, 0, [[0, PL]]);
    P.pos('chest', 0.018 * Math.sin(ph), 0.008 * b, 0); P.pos('hips', 0.01 * Math.sin(ph + 0.6), -0.006 + 0.005 * b, 0);
    P.rot('chest', -0.02 * b, 0, 0); P.rot('spine2', 0.012 * b, 0.02 * Math.sin(ph), 0);
    P.rot('neck1', 0.03 * b, 0.05 * Math.sin(ph), 0); P.rot('neck2', -0.02 * b + 0.04 * Math.sin(ph * 0.5) ** 2, 0.06 * Math.sin(ph), 0);
    P.rot('head', 0.05 * Math.sin(ph + 1), 0.16 * Math.sin(ph) + 0.05 * Math.sin(3 * ph), 0.04 * Math.sin(2 * ph));
    P.rot('jaw', (besta ? 0.03 : 0.06) + 0.04 * Math.max(0, Math.sin(ph * 2 + 1)), 0, 0);
  }, true);
  const NW = tk(60, 60, 48);
  def('walk', NW, (t, P, c) => { life(P, c, 0.4); cycle(P, t, NW, WALK); }, true);
  const NT = tk(36, 40, 32);
  def('trot', NT, (t, P, c) => { life(P, c, 0.3); cycle(P, t, NT, TROT); }, true);
  const NG = tk(30, 32, 28);
  def('gallop', NG, (t, P, c) => { life(P, c, 0.2); cycle(P, t, NG, GALLOP); }, true);
  def('back', 48, (t, P, c) => { life(P, c, 0.4); cycle(P, t, 48, { ...WALK, dir: -1, A: { f: 0.26, h: 0.24 }, neck: -0.08 }); P.rot('head', -0.1, 0, 0); }, true);
  const NS = tk(24, 22, 18);
  def('sprint', NS, (t, P, c) => { // baixa pescoço e carrega traseiras, estende garupa, dianteiras alcançam, suspensão
    const k = NS / 24;
    life(P, c, 0.2);
    keyed(P, t, [
      [0, mix(PL, body(-0.1, 0.04, 0.1, -0.08, 0, 0.05), N(0.3, 0.2, 0.1, 0.15), ik('hL', 0.18, 0, 0.3), ik('hR', 0.14, 0, 0.3), tail(-0.2))],
      [6 * k, mix(body(0.02, -0.02, -0.12, -0.04, 0.06, -0.05, -0.06), N(0.2, 0.1, 0.05, 0.1), ik('hL', -0.32, 0.03, 0.6), ik('hR', -0.28, 0.06, 0.5), ik('fL', 0.3, 0.3, 1.1), ik('fR', 0.2, 0.36, 1.2), tail(0.1))],
      [12 * k, mix(body(0.04, 0, -0.04, -0.02, 0.06, 0.06), N(0.15, 0.1, 0.05, 0.1), ik('fL', 0.5, 0.02, -0.2), ik('fR', 0.32, 0.12, 0.5), ik('hL', -0.25, 0.3, -1.0), ik('hR', -0.2, 0.36, -1.0))],
      [18 * k, mix(body(0.05, 0, 0.05, 0.03, 0, 0), N(0.1, 0.05, 0, 0.1), ik('fL', 0.05, 0.3, 1.0), ik('fR', 0.0, 0.34, 1.1), ik('hL', 0.1, 0.3, -0.7), ik('hR', 0.05, 0.28, -0.7))],
      [NS - 1, mix(body(-0.02, 0, 0.08, -0.03, 0, 0.05), N(0.2, 0.1, 0.05, 0.1), ik('fL', -0.15, 0.05, 0.3), ik('fR', 0.1, 0.25, 0.9), ik('hL', 0.25, 0.02, 0.2), ik('hR', 0.2, 0.15, -0.3))],
    ], ease3);
  });
  const NB = tk(28, 30, 24);
  def('brake', NB, (t, P, c) => { // garupa baixa, dianteiras firmam, pescoço por inércia, passos curtos
    life(P, c, 0.3);
    const k = NB / 28;
    keyed(P, t, [
      [0, mix(PL, body(-0.04, 0, 0.1, -0.02, 0, 0), N(0.15, 0.1, 0.05, 0.05), ik('fL', 0.35, 0, -0.3), ik('fR', 0.3, 0, -0.3), ik('hL', 0.05, 0.08, 0.2))],
      [7 * k, mix(PL, body(-0.14, -0.06, 0.18, -0.1, -0.04, -0.08, 0.05), N(0.35, 0.25, 0.1, 0.15), ik('fL', 0.42, 0, -0.45), ik('fR', 0.38, 0, -0.45), ik('hL', 0.15, 0, 0.3), ik('hR', 0.1, 0, 0.3), tail(-0.25), ears(-0.2))],
      [14 * k, mix(PL, body(-0.1, -0.03, 0.12, -0.06, 0.04, -0.03), N(0.45, 0.3, 0.12, 0.2), ik('fL', 0.3, 0, -0.3), ik('fR', 0.22, 0.12, 0.6), ik('hL', 0.12, 0, 0.2), ik('hR', 0.08, 0, 0.2))],
      [21 * k, mix(PL, body(-0.04, 0, 0.05, -0.03, 0, 0), N(0.1, 0.05, 0, 0.05), ik('fL', 0.12, 0.1, 0.5), ik('fR', 0.15, 0, 0), ik('hL', 0.08, 0.1, -0.4))],
      [NB - 1, PL],
    ], ease3);
  });
  if (!cat) def('turn', 36, (t, P, c) => { // girar 90°: cabeça antecipa a curva, passos em arco, traseiras seguem
    life(P, c, 0.3);
    cycle(P, t, 18, { ...WALK, A: { f: 0.2, h: 0.18 }, liftK: 0.8 });
    const y = (Math.PI / 2) * easeIO(smooth(4, 34, t));
    P.rot('root', 0, y, 0);
    const look = env(t, 2, 30, 10);
    P.rot('neck2', 0, 0.35 * look, 0); P.rot('neck3', 0, 0.25 * look, 0); P.rot('head', 0, 0.2 * look, 0.05 * look);
    P.rot('spine2', 0, 0.12 * look, 0); P.rot('hips', 0, -0.08 * look, 0);
  });
  const NJ = tk(30, 30, 26), TO = tk(13, 12, 11);
  const TUCK = mix(body(0.04, 0, -0.06, 0.05, 0, 0.05), N(0.1, 0.05, 0, 0.1), ik('fL', 0.05, 0.42, 1.5), ik('fR', 0.1, 0.38, 1.4), ik('hL', 0.0, 0.38, -1.1), ik('hR', -0.04, 0.34, -1.0), tail(0.2));
  def('jump', NJ, (t, P, c) => { // carrega traseiras, eleva tórax, decola, recolhe patas, orienta o peito
    life(P, c, 0.3);
    keyed(P, t, [
      [0, PL],
      [tk(6, 8, 6), mix(PL, body(-0.12, -0.02, 0.08, -0.12, 0.02, 0.1), N(0.3, 0.2, 0.1, 0.1), ik('hL', 0.12, 0, 0.35), ik('hR', 0.12, 0, 0.35), tail(-0.3))],
      [TO, mix(body(0.04, 0, -0.32, 0.12, 0, -0.1), N(-0.2, -0.15, -0.05, 0), ik('fL', 0.2, 0.35, 1.2), ik('fR', 0.15, 0.3, 1.1), ik('hL', -0.3, 0.04, 0.7), ik('hR', -0.28, 0.06, 0.6))],
      [tk(20, 21, 19), TUCK],
      [NJ - 1, mix(TUCK, body(0, 0, 0.1, 0, 0, 0), ik('fL', 0.3, -0.15, -1.1), ik('fR', 0.25, -0.1, -1.0))],
    ], ease3);
  });
  const NL = tk(24, 28, 24), CT = tk(6, 7, 6), HT = tk(10, 17, 13);
  def('land', NL, (t, P, c) => { // dianteiras preparam, amortecem, traseiras tocam, coluna compensa, quatro apoios
    life(P, c, 0.3);
    keyed(P, t, [
      [0, mix(TUCK, ik('fL', 0.3, 0.2, -0.3), ik('fR', 0.25, 0.22, -0.2))],
      [CT, mix(PL, body(0.02, 0, 0.15, 0, 0, 0), ik('fL', 0.25, 0, -0.2), ik('fR', 0.2, 0, -0.2), ik('hL', 0.05, 0.3, -0.8), ik('hR', 0.0, 0.32, -0.8))],
      [CT + 5, mix(PL, body(-0.04, 0, 0.12, -0.15, 0.02, -0.1), N(0.3, 0.2, 0.1, 0.1), ik('fL', 0.22, 0, -0.1), ik('fR', 0.18, 0, -0.1), ik('hL', 0.05, 0.12, -0.4), ik('hR', 0, 0.14, -0.4))],
      [HT, mix(PL, body(-0.12, 0, 0, -0.08, 0, -0.04), N(0.2, 0.15, 0.05, 0.05), ik('fL', 0.15, 0, 0), ik('fR', 0.12, 0, 0), tail(-0.2))],
      [NL - 1, PL],
    ], ease3);
  });
  if (cat) {
    const NC = tigre ? 20 : 24;
    const LOW = mix(PL, body(-0.2, -0.02, 0.04, -0.22, 0.04, -0.06), N(0.4, 0.3, 0.15, 0.1), ik('fL', 0.12, 0, -0.2), ik('fR', 0.1, 0, -0.2), ik('hL', 0.06, 0, 0.2), ik('hR', 0.06, 0, 0.2), tail(-0.15), ears(-0.3), jaw(0.08));
    def('crouch', NC, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, PL], [NC / 3, mix(LOW, body(0.08, 0, 0, 0.06))], [NC * 0.66, LOW], [NC - 1, LOW]], ease3); });
    def('crouchIdle', 90, (t, P, c) => { life(P, c, 0.4); keyed(P, 0, [[0, LOW]]); P.rot('chest', -0.02 * Math.sin((t / 90) * TAU), 0, 0); }, true);
    def('rise', NC, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, LOW], [NC / 3, mix(LOW, body(0.08, 0, 0, 0.06))], [NC - 1, PL]], ease3); });
  }

  // ---------------------------------------------------------------- 02 defesa, reações e dash
  const GH = mix(PL, body(-0.1, -0.04, 0.06, -0.2, -0.02, -0.08), N(0.5, 0.35, 0.15, 0.1), ik('fL', 0.2, 0, -0.2), ik('fR', 0.2, 0, -0.2), ik('hL', 0.06, 0, 0.2), ik('hR', 0.06, 0, 0.2), ears(-0.4), tail(-0.2));
  const GL = mix(PL, body(-0.2, -0.04, 0.04, -0.26, 0, -0.04), N(0.6, 0.4, 0.2, 0.15), ik('fL', 0.1, 0, -0.3), ik('fR', 0.1, 0, -0.3), ik('hL', 0.1, 0, 0.3), ik('hR', 0.1, 0, 0.3), ears(-0.45), tail(-0.3));
  const GIN = besta ? 8 : 8, GLIN = besta ? 10 : 8;
  def('guardHigh', 60, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, PL], [GIN, GH], [59, GH]], ease3); P.rot('chest', 0.01 * Math.sin(t * 0.2), 0, 0); }, true);
  def('guardLow', 60, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, PL], [GLIN, GL], [59, GL]], ease3); }, true);
  def('blockHit', 12, (t, P, c) => { life(P, c, 0.2); const k = env(t, 0, 12, 4); keyed(P, 0, [[0, GH]]); P.pos('chest', 0, -0.02 * k, -0.06 * k); P.pos('hips', 0, 0, -0.03 * k); P.rot('neck1', -0.12 * k, 0, 0); });
  const NP = tk(14, 6, 8);
  def('parry', NP, (t, P, c) => { // desloca o membro de guarda no instante do contato (cabeça/chifres desviam)
    life(P, c, 0.2);
    keyed(P, t, [[0, GH], [Math.max(2, NP * 0.3), mix(GH, N(0.2, 0.1, 0, -0.1, 0.6), { chest: [0, 0.15, 0] })], [NP - 1, mix(PL, N(0.2, 0.1, 0.05, 0.05))]], ease3);
  });
  const NGB = tk(50, 36, 24);
  def('guardBreak', NGB, (t, P, c) => { // dianteiras perdem a base, pescoço recua
    life(P, c, 0.3);
    keyed(P, t, [[0, GH], [6, mix(PL, body(-0.06, -0.08, -0.08, -0.04, -0.12, 0.1), N(-0.3, -0.25, -0.1, -0.3, 0.3), ik('fL', -0.05, 0.25, 0.9), ik('fR', 0.2, 0.05, 0.3), jaw(0.5), ears(-0.5))],
      [NGB * 0.45, mix(PL, body(-0.14, -0.06, 0.05, -0.24, -0.08, 0), N(0.4, 0.3, 0.2, 0.2), ik('fL', 0.1, 0, 0.2), ik('fR', 0.05, 0, 0.2), jaw(0.35))], [NGB - 1, PL]], ease3);
  });
  const NHL = tk(16, 14, 14), NHH = tk(30, 24, 26);
  def('hitLight', NHL, (t, P, c) => { // região atingida recua, base compensa, guarda
    life(P, c, 0.3);
    keyed(P, t, [[0, PL], [3, mix(PL, N(-0.25, -0.15, -0.05, -0.25, -0.35), { chest: [0, 0.08, 0.06] }, jaw(0.35), ears(-0.4))], [8, mix(PL, N(0.05, 0.05, 0, 0.05, 0.1), body(-0.02, 0, 0, -0.02, 0, 0))], [NHL - 1, PL]], ease3);
  });
  def('hitHeavy', NHH, (t, P, c) => { // tronco desvia, traseiras absorvem, passo de compensação, recupera eixo
    life(P, c, 0.3);
    const k = NHH / 30;
    keyed(P, t, [[0, PL],
      [5 * k, mix(PL, body(-0.06, -0.08, 0.06, -0.06, -0.12, 0.08, -0.05), N(-0.4, -0.3, -0.15, -0.35, -0.5), { spine2: [0, 0.15, 0.06] }, jaw(0.55), ears(-0.5), ik('fL', 0.0, 0.2, 0.7), tail(0.3))],
      [12 * k, mix(PL, body(-0.1, -0.06, 0.08, -0.08, -0.06, 0), N(0.2, 0.15, 0.05, 0.1, 0.2), ik('fL', -0.12, 0, 0), ik('hR', -0.12, 0.15, -0.5))],
      [22 * k, mix(PL, body(-0.03, 0, 0.02, -0.02, 0, 0), N(0.1, 0.05, 0, 0.05))], [NHH - 1, PL]], ease3);
  });
  // derrubada: tomba sobre o flanco, permanece, apoia as dianteiras e reorganiza as traseiras
  const SIDE = { root: [0, 0, 1.45], '@root': [tk(0.62, 0.78, 0.66), tk(0.27, 0.3, 0.26), 0], ...N(0.2, 0.25, 0.3, 0.2, -0.3), ...jaw(0.3), ...tail(0.3), ...ik('fL', -0.05, 0.2, 0.9), ...ik('fR', 0.15, 0.35, 1.2), ...ik('hL', -0.05, 0.2, -0.6), ...ik('hR', 0.15, 0.3, -0.9) };
  const NK = tk(72, 66, 60);
  def('knockdown', NK, (t, P, c) => {
    life(P, c, 0.2);
    const k = NK / 72;
    keyed(P, t, [[0, mix(PL, N(-0.3, -0.25, -0.1, -0.3), jaw(0.6))],
      [6 * k, mix(PL, { root: [0, 0, 0.5], '@root': [0.18, 0.05, 0] }, N(-0.1, -0.05, 0.05, -0.1, -0.3), ik('fL', 0, 0.2, 0.8), ik('hL', 0, 0.15, -0.5), jaw(0.5))],
      [12 * k, mix(SIDE, { root: [0, 0, 1.52], '@root': [tk(0.64, 0.8, 0.68), tk(0.24, 0.26, 0.23), 0] })], [30 * k, SIDE],
      [42 * k, mix(PL, { root: [0, 0, 0.6], '@root': [0.25, 0.02, 0] }, body(-0.2, 0, 0.05, -0.12, 0, -0.1), N(0.3, 0.25, 0.1, 0.1), ik('fL', 0.2, 0, -0.2), ik('fR', 0.25, 0, -0.2), ik('hL', 0.15, 0.1, 0.3), ik('hR', 0.2, 0.25, 0.5))],
      [58 * k, mix(PL, body(-0.1, 0, 0.05, -0.04, 0, 0), N(0.1, 0.05, 0, 0.05), ik('hR', 0.12, 0, 0.2))], [NK - 1, PL]], ease3);
  });
  def('getUp', tk(30, 36, 30), (t, P, c) => { // levantar: apoia as dianteiras e reorganiza as traseiras
    const n = tk(30, 36, 30);
    life(P, c, 0.3);
    keyed(P, t, [[0, SIDE], [n * 0.45, mix(PL, { root: [0, 0, 0.6], '@root': [0.25, 0.02, 0] }, body(-0.2, 0, 0.05, -0.12, 0, -0.1), N(0.3, 0.25, 0.1, 0.1), ik('fL', 0.2, 0, -0.2), ik('fR', 0.25, 0, -0.2), ik('hL', 0.15, 0.1, 0.3), ik('hR', 0.2, 0.25, 0.5))], [n - 1, PL]], ease3);
  });
  def('launched', 24, (t, P, c) => {
    life(P, c, 0.3);
    keyed(P, 0, [[0, mix(body(0, 0, -0.3, 0, 0, -0.1), N(-0.4, -0.3, -0.1, -0.3), jaw(0.6), ik('fL', 0.1, 0.35, 1.2), ik('fR', 0.15, 0.4, 1.0), ik('hL', -0.1, 0.25, -0.8), ik('hR', 0, 0.3, -0.6), tail(0.4))]]);
    const w = Math.sin((t / 24) * TAU); P.rot('neck2', 0.08 * w, 0, 0); P.rot('tail2', 0.15 * w, 0, 0);
  }, true);
  const NKO = tk(120, 48, 45);
  def('ko', NKO, (t, P, c) => { // perde o apoio e tomba sobre o flanco, sem dano adicional
    life(P, c, 1 - smooth(0, NKO * 0.5, t));
    const k = NKO / 120;
    const DOWN = mix(SIDE, N(0.25, 0.3, 0.35, 0.25, -0.4), jaw(0.4), tail(0.1));
    keyed(P, t, [[0, mix(PL, N(-0.35, -0.3, -0.1, -0.3), jaw(0.8))],
      [24 * k, mix(PL, body(-0.2, 0, 0.05, -0.28, 0, 0.05), N(0.35, 0.3, 0.2, 0.3), jaw(0.3), ik('fL', 0.1, 0, 0.6), ik('fR', 0.15, 0.1, 0.9), ik('hL', 0.15, 0, 0.3), ik('hR', 0.15, 0, 0.3))],
      [54 * k, mix(DOWN, { root: [0, 0, 1.52], '@root': [tk(0.64, 0.8, 0.68), tk(0.24, 0.26, 0.23), 0] })], [66 * k, mix(DOWN, { root: [0, 0, 1.42] })], [80 * k, DOWN], [NKO - 1, DOWN]], ease3);
  });
  def('victory', 120, (t, P, c) => cat ? victoryBesta(t, P, c) : victoryCavalo(t, P, c));
  const victoryCavalo = (t, P, c) => { // ergue o pescoço, empina e relincha, retorna aos quatro apoios
    life(P, c, 0.4);
    const REAR = mix(body(0.08, -0.06, -0.62, 0.1, 0, -0.1, -0.05), N(-0.35, -0.3, -0.2, -0.35), jaw(0.75), ears(-0.3), ik('fL', 0.1, 0.85, 1.6), ik('fR', 0.25, 0.7, 1.2), ik('hL', 0.1, 0, 0.5), ik('hR', 0.12, 0, 0.5), tail(0.3));
    keyed(P, t, [[0, PL], [18, mix(PL, body(-0.1, 0, 0.1, -0.1, 0, 0.05), N(0.2, 0.1, 0, 0.1), ik('hL', 0.12, 0, 0.3), ik('hR', 0.12, 0, 0.3))], [34, REAR], [70, mix(REAR, ik('fL', 0.2, 0.75, 1.3), ik('fR', 0.15, 0.85, 1.6))], [88, mix(PL, body(-0.08, 0, 0.1, -0.12, 0.04, -0.05), N(0.2, 0.1, 0.05, 0))], [104, mix(PL, N(-0.3, -0.2, -0.1, -0.2), jaw(0.3))], [119, mix(PL, N(-0.25, -0.2, -0.1, -0.15))]], ease3);
    const sh = env(t, 36, 70, 4) * 0.02 * Math.sin(t * 0.9); P.rot('head', sh, sh, 0);
  };
  const ROAR = mix(PL, body(0.02, -0.02, 0, 0.04, -0.04, -0.06), N(-0.35, -0.3, -0.25, -0.35), jaw(0.95), ears(-0.45), ik('fL', 0.06, 0, 0), ik('fR', 0.06, 0, 0));
  const victoryBesta = (t, P, c) => { // firma as patas, ergue o peito e ruge, volta aos quatro apoios
    life(P, c, 0.4);
    keyed(P, t, [[0, PL], [22, mix(PL, body(-0.12, 0, 0.06, -0.14, 0.04, -0.04), N(0.35, 0.25, 0.1, 0.15), jaw(0.15), ik('fL', 0.12, 0, -0.1), ik('fR', 0.12, 0, -0.1))], [40, ROAR], [84, ROAR], [104, mix(PL, N(-0.15, -0.1, -0.05, -0.1), jaw(0.15))], [119, mix(PL, N(-0.15, -0.1, -0.05, -0.1))]], ease3);
    const sh = env(t, 40, 86, 4) * 0.022 * Math.sin(t * 0.85); P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, sh);
  };
  def('swim', 48, (t, P, c) => { // remadas das quatro patas, cabeça fora d'água
    const ph = (t / 48) * TAU;
    life(P, c, 0.3);
    keyed(P, 0, [[0, mix(N(-0.4, -0.3, -0.2, -0.3), jaw(0.05), { '@root': [0, -0.35, 0] }, tail(0.15))]]);
    for (const [ty, s, S] of LEGS) { const p = ph + (ty === 'f' ? 0 : Math.PI) + (s > 0 ? 0 : Math.PI); const cy = legCycle(p / TAU, 0.5); beastLeg(P, ty, S, cy.a * 0.8, cy.lift * 0.8, ty === 'f' ? 0.7 : 0.6, 1); }
    P.pos('chest', 0, 0.02 * Math.sin(ph * 2), 0); P.rot('neck2', 0.04 * Math.sin(ph * 2), 0, 0);
  }, true);
  // dash: quadrúpede estende as traseiras e recolhe as dianteiras; trás recua sem virar; cima sobe; baixo desce
  const DT = tigre ? { n: [6, 10, 8], f: [6, 10, 8], b: [6, 10, 8], u: [6, 10, 8], d: [6, 10, 8] }
    : besta ? { n: [4, 10, 12], f: [4, 10, 12], b: [4, 9, 13], u: [5, 10, 14], d: [5, 10, 14] } : { n: [4, 10, 6], f: [3, 11, 6], b: [3, 10, 7], u: [3, 10, 6], d: [3, 9, 7] };
  for (const [kd, [s0, a0, r0]] of Object.entries(DT)) {
    const T = s0 + a0 + r0;
    const LOAD = mix(PL, body(-0.1, 0, 0.06, -0.1, 0, 0.05), N(0.3, 0.2, 0.1, 0.1), ik('hL', 0.1, 0, 0.3), ik('hR', 0.1, 0, 0.3));
    const FLY = kd === 'b' ? mix(body(0.02, 0.02, 0.12, 0.04, 0.02, 0.06), N(0.1, 0.05, 0, 0.05), ik('fL', -0.15, 0.25, 0.8), ik('fR', -0.1, 0.3, 0.9), ik('hL', -0.1, 0.05, 0.2), ik('hR', -0.15, 0.04, 0.2))
      : kd === 'd' ? mix(body(-0.08, 0.02, 0.15, -0.12, 0.05, 0.1), N(0.4, 0.3, 0.1, 0.1), ik('fL', 0.35, 0.05, -0.4), ik('fR', 0.3, 0.08, -0.3), ik('hL', -0.15, 0.25, -0.8), ik('hR', -0.2, 0.22, -0.8))
        : mix(body(0.04, 0, kd === 'u' ? -0.3 : -0.12, 0.06, 0, -0.05), N(kd === 'u' ? -0.1 : 0.2, 0.1, 0, 0.05), ik('fL', 0.2, 0.35, 1.3), ik('fR', 0.1, 0.4, 1.4), ik('hL', -0.32, 0.06, 0.7), ik('hR', -0.28, 0.1, 0.7), tail(0.2));
    def('dash_' + kd, T, (t, P, c) => { life(P, c, 0.2); keyed(P, t, [[0, PL], [s0, LOAD], [s0 + a0 * 0.4, FLY], [s0 + a0, mix(FLY, ik('fL', 0.2, 0, -0.2), ik('fR', 0.15, 0.05, -0.1))], [T - 1, PL]], ease3); });
  }

  // ---------------------------------------------------------------- 03 golpes físicos
  /** pernas firmes sustentando o peso com o tronco projetado (golpes de cabeça e mordidas) */
  const BRACE = mix(PL, ik('fL', 0.12, 0, -0.15), ik('fR', 0.12, 0, -0.15), ik('hL', -0.04, 0, 0.1), ik('hR', -0.04, 0, 0.1));
  /** mordida: recua o pescoço, abre a mandíbula, projeta e fecha no contato */
  const bite = (key, { low = 0, yaw = 0, step = 0 } = {}) => {
    const { p, a, T } = act(key);
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      keyed(P, t, [[0, PL],
        [p * 0.6, mix(BRACE, body(-0.04, -0.04 * step, 0.04, -0.06 - 0.06 * low, -0.05, 0.04), N(-0.25 + low * 0.3, -0.2 + low * 0.2, -0.1, -0.25 + low * 0.2, -yaw * 0.5), jaw(0.15), ears(-0.3))],
        [p, mix(BRACE, body(-0.06, 0.05 * step, 0.06, -0.12 - 0.12 * low, 0.1 + 0.08 * step, -0.08), N(0.45 + low * 0.35, 0.35 + low * 0.2, 0.1, 0.2 + low * 0.3, yaw), jaw(0.85), ears(-0.45))],
        [a - 1, mix(BRACE, body(-0.06, 0.05 * step, 0.06, -0.12 - 0.12 * low, 0.12 + 0.08 * step, -0.08), N(0.5 + low * 0.35, 0.38 + low * 0.2, 0.12, 0.22 + low * 0.3, yaw), jaw(0.02), ears(-0.45))],
        [a + (T - a) * 0.45, mix(BRACE, N(0.2, 0.15, 0.05, 0.1, yaw * 0.4), jaw(0.1))], [T - 1, PL]], ease3);
    });
  };
  /** cabeçada / chifrada: ergue o pescoço, projeta crânio (ou chifres) e peito */
  const headbutt = (key, { up = 0, side = 0, low = 0, step = 0 } = {}) => {
    const { p, a, T } = act(key);
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const S = mix(BRACE, body(-0.08 + 0.06 * up, 0.08 * step, 0.08 - 0.2 * up, -0.14 + 0.1 * up, 0.12 + 0.12 * step, -0.1 - 0.1 * up), N(0.55 - 1.2 * up + low * 0.3, 0.4 - 0.8 * up, 0.15 - 0.3 * up, 0.35 - 0.8 * up, side * 0.6), jaw(0.15), ears(-0.5));
      keyed(P, t, [[0, PL],
        [p, mix(BRACE, body(-0.06, -0.05 * step, 0.06 + 0.1 * up, -0.1 - 0.06 * up, -0.08, 0.06), N(-0.35 + 0.5 * up, -0.3 + 0.35 * up, -0.1, -0.3 + 0.6 * up, -side * 0.7), ears(-0.2), tail(-0.2))],
        [p + 3, S], [a, mix(S, N(0.05, 0.03, 0, 0.03, side * 0.1))],
        [a + (T - a) * 0.5, mix(BRACE, N(0.15, 0.1, 0.05, 0.1, side * 0.2))], [T - 1, PL]], ease3);
    });
  };
  /** patada dianteira: transfere o peso para as outras patas, ergue a pata e golpeia */
  const swipe = (key, S, { up = 0, back = 0, air = false, low = 0 } = {}) => {
    const { p, a, T } = act(key);
    const O = S === 'L' ? 'R' : 'L', sx = S === 'L' ? 1 : -1;
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const base = air ? mix(TUCK) : PL;
      const WIND = mix(air ? TUCK : PL, shiftX(-sx * 0.05), body(-0.04, -0.04 * back, 0.04, -0.04, -0.03, 0.04), N(-0.15, -0.1, 0, -0.1, sx * 0.2), ik('f' + S, 0.05 - 0.15 * back, 0.42 + 0.15 * up - 0.18 * low, 1.5 - 0.5 * low), ik('f' + O, 0.06, air ? 0.3 : 0, air ? 1 : -0.1), jaw(0.2), body(0, 0, 0, -0.08 * low));
      const HIT = mix(air ? TUCK : PL, shiftX(-sx * 0.04), body(-0.08 + 0.12 * up, 0.04, 0.06 - 0.25 * up, -0.08 + 0.1 * up, 0.08, -0.05 - 0.1 * up), N(0.3 - 0.5 * up, 0.2 - 0.3 * up, 0.05, 0.1 - 0.3 * up, -sx * 0.15), ik('f' + S, 0.55 - 0.2 * back, air ? -0.1 : 0.32 + 0.45 * up - 0.27 * low, air ? -0.5 : -0.4 - 0.6 * up + 0.2 * low), ik('f' + O, 0.1, air ? 0.3 : 0, air ? 1 : -0.1), jaw(0.5), ears(-0.4), body(0, 0, 0, -0.12 * low, 0, 0.06 * low), N(0.15 * low, 0.1 * low, 0, 0.1 * low));
      keyed(P, t, [[0, base], [p, WIND], [p + Math.min(4, a - p - 1), HIT], [a, mix(HIT, ik('f' + S, -0.05, 0.05, 0.1))], [a + (T - a) * 0.5, mix(base, ik('f' + S, 0.15, 0.12, 0.6))], [T - 1, base]], ease3);
    });
  };
  /** pisão: ergue uma (ou as duas) dianteiras e baixa o peso ao solo; traseiras sustentam a massa */
  const stomp = (key, which, { hi = 0.55, contact } = {}) => {
    const { p, a, T } = act(key);
    const ct = contact ?? p;
    const two = which === 'both';
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const UP = mix(PL, two ? body(0.04, -0.06, -0.38, 0.06, -0.04, -0.12, -0.05) : mix(shiftX(which === 'L' ? -0.05 : 0.05), body(-0.02, 0, -0.06, 0.05, 0, -0.06)),
        N(-0.3, -0.25, -0.1, -0.2), ik('hL', 0.06, 0, 0.3), ik('hR', 0.06, 0, 0.3), jaw(0.35), ears(-0.3),
        two || which === 'L' ? ik('fL', 0.1, hi + (two ? 0.15 : 0), 1.5) : {}, two || which === 'R' ? ik('fR', 0.12, hi + (two ? 0.1 : 0), 1.5) : {});
      const DOWN = mix(PL, body(-0.1, 0.02, 0.06, -0.16, 0.06, 0.04), N(0.45, 0.3, 0.12, 0.15), ik('hL', 0.06, 0, 0.3), ik('hR', 0.06, 0, 0.3), jaw(0.5), ears(-0.45),
        two || which === 'L' ? ik('fL', 0.28, 0, -0.1) : {}, two || which === 'R' ? ik('fR', 0.3, 0, -0.1) : {});
      keyed(P, t, [[0, PL], [ct - 5, UP], [ct, DOWN], [a, mix(DOWN, body(0.04, 0, 0, 0.06))], [a + (T - a) * 0.5, mix(PL, N(0.15, 0.1, 0.05, 0.05), ik('fL', 0.12, 0, 0), ik('fR', 0.12, 0, 0))], [T - 1, PL]], ease3);
    });
  };
  /** coice: apoia as dianteiras, ergue a garupa e estende as traseiras para trás */
  /**
   * Coice: dianteiras plantadas sustentam o peso, a garupa sobe e as duas traseiras estendem para trás e para
   * cima (casco apontando para trás: inclinação positiva), dentro do alcance da perna (~1,2 m quadril→casco).
   * turn: a garupa gira com passos de apoio para alinhar as traseiras ao alvo e volta ao fim (retorno da garupa).
   */
  const KICK_POSE = (k = 1) => mix(PL, body(0.27 * k, -0.02, 0.48 * k, -0.24 * k, 0.1 * k, 0.08 * k), N(0.6 * k, 0.42 * k, 0.15 * k, 0.2 * k), ik('fL', 0.16 * k, 0, -0.25 * k), ik('fR', 0.16 * k, 0, -0.25 * k),
    ik('hL', -0.9 * k, 0.64 * k, 1.25 * k), ik('hR', -0.84 * k, 0.57 * k, 1.18 * k), tail(0.8 * k), jaw(0.45 * k), ears(-0.5 * k));
  const BUCK_LOAD = mix(PL, body(-0.1, 0.03, 0.05, -0.16, 0.05, 0.06), N(0.45, 0.3, 0.1, 0.1), ik('fL', 0.16, 0, -0.2), ik('fR', 0.16, 0, -0.2), ik('hL', 0.16, 0.16, 0.45), ik('hR', 0.12, 0.12, 0.45), tail(-0.25), ears(-0.3));
  const BUCK_BACK = mix(PL, body(0.04, 0, 0.12, -0.08, 0.04, 0.02), N(0.3, 0.2, 0.05, 0.1), ik('hL', -0.25, 0.3, 0.9), ik('hR', -0.2, 0.26, 0.85), tail(0.3));
  const buck = (key, { contact, turn = false } = {}) => {
    const { p, a, T } = act(key);
    const ct = contact ?? p;
    const t0 = turn ? Math.min(12, ct - 5) : 0, tb = turn ? Math.min(a + 6, T - 12) : T; // fim do giro de ida / início da volta
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      if (turn && (t < t0 || t > tb)) { // passos curtos de apoio enquanto a garupa gira
        const u = t < t0 ? t / t0 : (t - tb) / (T - 1 - tb), amp = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
        cycle(P, t, 12, { ...WALK, A: { f: 0.2 * amp, h: 0.2 * amp }, liftK: 0.8 * amp });
        P.rot('neck1', 0.1, turn ? 0.25 * amp : 0, 0); P.rot('head', 0.05, 0.3 * amp, 0);
      } else {
        keyed(P, t, [[t0, PL], [ct - 4, BUCK_LOAD], [ct + 2, KICK_POSE()], [a, mix(KICK_POSE(0.85))], [a + 4, BUCK_BACK], [tb, PL]], ease3);
      }
      if (turn) P.rot('root', 0, -Math.PI * (easeIO(smooth(0, t0, t)) - easeIO(smooth(tb, T - 2, t))), 0);
    });
  };
  /** investida de peito/ombro: comprime e projeta o peito, para no contato */
  const ram = (key, { horns = false } = {}) => {
    const { p, a, T } = act(key);
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const LOAD = mix(PL, body(-0.1, -0.06, 0.06, -0.12, -0.1, 0.05), N(0.3, 0.2, 0.1, 0.15), ik('fL', -0.05, 0, 0.1), ik('fR', -0.1, 0, 0.1), ik('hL', 0.15, 0, 0.3), ik('hR', 0.1, 0, 0.3), ears(-0.3));
      const HIT = mix(PL, body(-0.04, 0.08, -0.04, -0.08, 0.16, -0.06), N(horns ? 0.7 : 0.1, horns ? 0.5 : 0.05, horns ? 0.2 : 0, horns ? 0.45 : 0.05), ik('fL', 0.35, 0, -0.4), ik('fR', 0.15, 0.1, 0.4), ik('hL', -0.28, 0, 0.4), ik('hR', -0.22, 0.04, 0.4), tail(0.3), jaw(0.3), ears(-0.5));
      keyed(P, t, [[0, PL], [p * 0.6, LOAD], [p, HIT], [a, mix(HIT, body(0, 0, 0, 0, -0.04))], [a + (T - a) * 0.5, mix(PL, ik('fL', 0.15, 0, 0), ik('hR', -0.1, 0.06, -0.2))], [T - 1, PL]], ease3);
    });
  };
  /** queda/pouso de quatro patas (aéreo): recolhe, orienta o peito, estende e absorve */
  const airLand = (key, { contact } = {}) => {
    const { p, a, T } = act(key);
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const lt = c.land ?? contact ?? a;
      const EXT = mix(body(0.02, 0, 0.12, 0, 0, 0.05), N(0.2, 0.15, 0.05, 0.1), ik('fL', 0.25, 0.08, -0.3), ik('fR', 0.22, 0.1, -0.3), ik('hL', -0.05, 0.12, -0.3), ik('hR', -0.08, 0.1, -0.3), jaw(0.4));
      const IMP = mix(PL, body(-0.2, 0, 0.04, -0.22, 0.04, -0.04), N(0.5, 0.35, 0.15, 0.2), ik('fL', 0.25, 0, -0.2), ik('fR', 0.22, 0, -0.2), ik('hL', 0.05, 0, 0.3), ik('hR', 0.02, 0, 0.3), jaw(0.6), ears(-0.5), tail(-0.3));
      keyed(P, t, [[0, TUCK], [p, mix(TUCK, N(0.1, 0.05, 0, 0.05))], [Math.max(p + 2, lt - 3), EXT], [lt, IMP], [lt + 6, mix(IMP, body(0.06, 0, 0, 0.08))], [Math.max(lt + 7, T - 1), PL]], ease3);
    });
  };
  /** empinada ou salto curto seguido de pisão duplo das dianteiras */
  const rearStomp = (key, { contact, hop = false } = {}) => {
    const { p, a, T } = act(key);
    const ct = contact ?? a - 2;
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const REAR = mix(body(0.06, -0.06, -0.6, 0.1, 0, -0.12, -0.05), N(-0.35, -0.3, -0.2, -0.3), jaw(0.6), ears(-0.3), ik('fL', 0.12, 0.85, 1.6), ik('fR', 0.22, 0.75, 1.3), ik('hL', 0.12, hop ? 0.2 : 0, hop ? -0.5 : 0.5), ik('hR', 0.14, hop ? 0.22 : 0, hop ? -0.5 : 0.5), tail(0.35));
      const DOWN = mix(PL, body(-0.1, 0.02, 0.08, -0.18, 0.08, 0.06), N(0.55, 0.35, 0.15, 0.2), ik('fL', 0.4, 0, -0.1), ik('fR', 0.42, 0, -0.1), ik('hL', 0.08, 0, 0.3), ik('hR', 0.06, 0, 0.3), jaw(0.5), ears(-0.45));
      keyed(P, t, [[0, PL], [Math.max(3, ct - 14), mix(PL, body(-0.12, 0, 0.08, -0.08, 0, 0.05), N(0.25, 0.2, 0.1, 0.1), ik('hL', 0.15, 0, 0.4), ik('hR', 0.15, 0, 0.4), tail(-0.3))], [ct - 6, REAR], [ct, DOWN], [ct + 4, mix(DOWN, body(0.05, 0, 0, 0.08))], [Math.max(ct + 5, T - 1), PL]], ease3);
    });
  };

  if (tigre) { // Tigre Branco — completa: patadas com três apoios, bote, coice e varredura felina
    swipe('A1', 'L');
    swipe('A2', 'R');
    swipe('A3', 'L', { up: 0.25 });
    swipe('Af', 'R');
    backSwipe('Ab');
    swipe('Au', 'R', { up: 1 });
    swipe('Ad', 'R', { low: 1 });
    swipe('Aair', 'R', { air: true });
    stomp('F1', 'L', { contact: 14, hi: 0.5 });
    { const { p, a, T } = act('F2'); def('F2', T, (t, P, c) => { // dupla alternada: transfere a massa entre as dianteiras
      life(P, c, 0.3);
      const W = (Sd) => mix(PL, shiftX(Sd === 'L' ? 0.05 : -0.05), body(-0.03, 0, 0.03, -0.03), N(-0.15, -0.1, 0, -0.1, Sd === 'L' ? 0.2 : -0.2), ik('f' + Sd, 0.05, 0.45, 1.5), jaw(0.2));
      const H = (Sd) => mix(PL, shiftX(Sd === 'L' ? -0.04 : 0.04), body(-0.08, 0.04, 0.06, -0.08, 0.08, -0.05), N(0.3, 0.2, 0.05, 0.1, Sd === 'L' ? -0.15 : 0.15), ik('f' + Sd, 0.55, 0.3, -0.4), jaw(0.45), ears(-0.4));
      keyed(P, t, [[0, PL], [p - 4, W('L')], [p + 1, H('L')], [p + 3, H('L')], [p + 5, W('R')], [p + 8, H('R')], [a, H('R')], [a + (T - a) * 0.5, mix(PL, ik('fR', 0.15, 0.12, 0.6))], [T - 1, PL]], ease3);
    }); }
    stomp('F3', 'both', { contact: 17, hi: 0.55 });
    swipe('Ff', 'R');
    buck('Fb', { turn: true });
    rearStomp('Fu', { contact: 25, hop: true });
    swipe('Fd', 'R', { low: 1 });
    airLand('Fair');
  } else if (!besta) { // Cavalo Demônio — completa
    bite('A1');
    headbutt('A2', { side: 1 });
    headbutt('A3', { step: 1 });
    headbutt('Af', { step: 1.4, low: 0.3 });
    { const { p, a, T } = act('Ab'); // recuo e mordida
      def('Ab', T, (t, P, c) => { life(P, c, 0.3); cycle(P, t, 20, { ...WALK, dir: -1, A: { f: 0.25 * (1 - smooth(p - 4, p, t)), h: 0.22 * (1 - smooth(p - 4, p, t)) } });
        keyed(P, t, [[0, N(0, 0, 0, 0)], [p, mix(N(0.45, 0.35, 0.1, 0.2), jaw(0.8))], [a, mix(N(0.5, 0.38, 0.12, 0.22), jaw(0.02))], [T - 1, N(0, 0, 0, 0)]], ease3); }); }
    headbutt('Au', { up: 0.9 });
    bite('Ad', { low: 1 });
    { const { p, a, T } = act('Aair'); def('Aair', T, (t, P, c) => { life(P, c, 0.3); keyed(P, t, [[0, TUCK], [p, mix(TUCK, N(-0.4, -0.3, -0.1, -0.3), ears(-0.2))], [p + 3, mix(TUCK, N(0.75, 0.5, 0.2, 0.4), jaw(0.3), ears(-0.5))], [a, mix(TUCK, N(0.6, 0.4, 0.15, 0.3))], [T - 1, mix(TUCK, N(0.1, 0.05, 0, 0.05))]], ease3); }); }
    swipe('F1', 'L');
    swipe('F2', 'R');
    stomp('F3', 'both', { contact: 17 });
    ram('Ff');
    buck('Fb', { turn: true }); // dianteiras plantadas, coice traseiro, retorno da garupa
    rearStomp('Fu', { contact: 19 });
    stomp('Fd', 'R', { contact: 14 });
    airLand('Fair');
  } else { // Besta — completa
    swipe('A1', 'L');
    swipe('A2', 'R');
    bite('A3', { step: 1 });
    headbutt('Af', { step: 1.2 });
    backSwipe('Ab');
  }
  /** passo de recuo e patada curta com três apoios (Besta e Tigre) */
  function backSwipe(key) {
    { const { p, a, T } = act(key);
      def(key, T, (t, P, c) => { life(P, c, 0.3);
        keyed(P, t, [[0, PL], [p * 0.5, mix(PL, body(-0.06, -0.12, 0.04, -0.04, -0.12, 0.04), ik('fL', -0.18, 0.2, 0.9), ik('fR', -0.12, 0, 0.1), ik('hL', -0.1, 0.05, 0.1), N(-0.1, -0.05, 0, -0.1))],
          [p, mix(PL, body(-0.06, -0.12, 0.04, -0.06, -0.1, 0.04), ik('fL', 0.05, 0.4, 1.5), ik('fR', -0.12, 0, 0.1), ik('hL', -0.1, 0, 0.1), N(-0.15, -0.1, 0, -0.1, 0.2), jaw(0.2))],
          [p + 3, mix(PL, body(-0.08, -0.1, 0.05, -0.1, -0.02, -0.05), ik('fL', 0.45, 0.3, -0.4), ik('fR', -0.12, 0, 0.1), ik('hL', -0.1, 0, 0.1), N(0.3, 0.2, 0.05, 0.1, -0.15), jaw(0.5))],
          [a, mix(PL, body(-0.06, -0.1, 0.04, -0.06, -0.08, 0), ik('fL', 0.1, 0.12, 0.4), ik('fR', -0.12, 0, 0.1), ik('hL', -0.1, 0, 0.1))], [T - 1, PL]], ease3); }); }
  }
  if (besta) {
    swipe('Au', 'R', { up: 1 });
    bite('Ad', { low: 1 });
    swipe('Aair', 'R', { air: true });
    stomp('F1', 'L', { contact: 16 });
    stomp('F2', 'R', { contact: 17 });
    stomp('F3', 'both', { contact: 20, hi: 0.6 });
    ram('Ff');
    buck('Fb', { turn: true }); // coice colossal: gira com passos de apoio, sustenta nas dianteiras e estende as traseiras
    rearStomp('Fu', { contact: 22, hop: true });
    stomp('Fd', 'R', { contact: 15, hi: 0.45 });
    airLand('Fair');
  }

  // ---------------------------------------------------------------- 04 especiais
  const S = (k) => MV[k];
  if (tigre) {
    { const m = S('S1'); clawFlurry('S1', m.total, [[22, 'L'], [30, 'R'], [41, 'L']]); } // Massacre das Garras Celestiais
    { const m = S('S2'); horizonHunt('S2', m.total); } // Caçada do Horizonte
    { const m = S('S3'); counterPaw('S3', m.total, 10); } // Guardião do Oeste
    { const m = S('S4'); colossusLeap('S4', m.total); } // Salto das Constelações
    { const m = S('S5'); metalDomain('S5', m.total, [27, 36, 46]); } // Domínio Metálico
    { const m = S('S6'); sevenRoars('S6', m.total, [42, 52, 62, 72, 82, 92, 102]); } // Rugido das Sete Constelações
    { const m = S('S7'); airLand('S7', { contact: 35 }); A.S7.ticks = m.total; } // Queda do General Divino
  } else if (!besta) {
    { const m = S('S1'); stompSpecial('S1', m.total, 17, { two: true, big: true }); } // Martelo do Submundo
    { const m = S('S2'); chargeSpecial('S2', m.total, 17, 36, { horns: true }); } // Investida da Extinção
    { const m = S('S3'); counterBuck('S3', m.total, 10, 29); } // Coice do Abismo
    { const m = S('S4'); skyGallop('S4', m.total, 16); } // Galope Celeste Profanado
    { const m = S('S5'); quake('S5', m.total, [34, 49, 64, 79]); } // Terremoto Infernal
    { const m = S('S6'); chargeSpecial('S6', m.total, 30, 150, { horns: true, long: true }); } // Galope das Mil Calamidades
    { const m = S('S7'); airLand('S7', { contact: 31 }); A.S7.ticks = m.total; } // Queda do Corcel Infernal
  } else {
    { const m = S('S1'); devourer('S1', m.total); } // Devorador de Titãs
    { const m = S('S2'); pounceDrag('S2', m.total); } // Supremacia Predatória
    { const m = S('S3'); counterChest('S3', m.total, 10, 29); } // Rejeição do Soberano
    { const m = S('S4'); colossusLeap('S4', m.total); } // Salto do Colosso
    { const m = S('S5'); stompSpecial('S5', m.total, 29, { two: true, big: true, wave: true }); } // Ruína Continental
    { const m = S('S6'); roarBeam('S6', m.total); } // Rugido da Extinção
    { const m = S('S7'); airLand('S7', { contact: 31 }); A.S7.ticks = m.total; } // Queda da Calamidade
  }

  function stompSpecial(key, T, ct, { big = false } = {}) { // ergue as duas dianteiras e golpeia o chão; traseiras apoiadas
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const REAR = mix(body(0.04, -0.08, big ? -0.68 : -0.45, 0.1, 0, -0.14, -0.06), N(-0.4, -0.35, -0.2, -0.35), jaw(0.85), ears(-0.4), ik('fL', 0.1, 0.95, 1.7), ik('fR', 0.2, 0.9, 1.6), ik('hL', 0.16, 0, 0.55), ik('hR', 0.18, 0, 0.55), tail(0.4));
      const SLAM = mix(PL, body(-0.16, 0.02, 0.1, -0.24, 0.1, 0.08), N(0.6, 0.4, 0.18, 0.25), ik('fL', 0.45, 0, -0.1), ik('fR', 0.48, 0, -0.1), ik('hL', 0.1, 0, 0.35), ik('hR', 0.08, 0, 0.35), jaw(0.55), ears(-0.5), tail(-0.3));
      keyed(P, t, [[0, PL], [Math.max(3, ct - 15), mix(PL, body(-0.12, 0, 0.08, -0.1, 0, 0.05), N(0.3, 0.2, 0.1, 0.1), ik('hL', 0.15, 0, 0.4), ik('hR', 0.15, 0, 0.4), tail(-0.3))], [ct - 6, REAR], [ct - 2, mix(REAR, body(0, 0, 0.2, 0, 0, 0), ik('fL', 0.3, 0.5, 0.4), ik('fR', 0.35, 0.45, 0.3))], [ct, SLAM], [ct + 6, mix(SLAM, body(0.05, 0, 0, 0.06))], [ct + (T - ct) * 0.55, mix(PL, N(0.2, 0.1, 0.05, 0.1), ik('fL', 0.15, 0, 0), ik('fR', 0.15, 0, 0))], [T - 1, PL]], ease3);
      const sh = env(t, ct, ct + 10, 2) * 0.03 * Math.sin(t * 2.5); P.rot('neck3', sh, 0, sh);
    });
  }
  function chargeSpecial(key, T, t0, t1, { horns = true, long = false } = {}) { // investida em galope com cabeça baixa
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const gw = smooth(t0 - 4, t0 + 2, t) * (1 - smooth(t1 - 2, t1 + 8, t));
      if (gw > 0.001 && t < t1 + 8) cycle(P, t - t0, long ? 26 : 22, { ...GALLOP, neck: 0.25 });
      const POSE = t < t0 ? mix(PL, body(-0.1, -0.04, 0.06, -0.1, -0.04, 0.05), N(0.45, 0.3, 0.1, 0.25), ik('hL', 0.15, 0, 0.4), ik('hR', 0.12, 0, 0.4), jaw(0.2), ears(-0.4), tail(-0.2))
        : t < t1 ? mix(N(horns ? 0.45 : 0.2, horns ? 0.3 : 0.15, 0.15, horns ? 0.4 : 0.15), ears(-0.5), jaw(0.25))
          : mix(PL, body(-0.1, 0.04, 0.08, -0.16, 0.12, 0), N(0.55, 0.35, 0.15, 0.35), ik('fL', 0.4, 0, -0.3), ik('fR', 0.35, 0, -0.3), jaw(0.3), ears(-0.5));
      const w = t < t0 ? smooth(0, t0 - 4, t) : t < t1 ? 1 : 1 - smooth(t1 + 8, T - 1, t);
      const Q = new P.constructor(); keyed(Q, 0, [[0, POSE]]);
      for (const [n, v] of Object.entries(Q.r)) P.rot(n, v[0] * w, v[1] * w, v[2] * w);
      for (const [n, v] of Object.entries(Q.p)) P.pos(n, v[0] * w, v[1] * w, v[2] * w);
    });
  }
  function counterBuck(key, T, w0, w1) { // gira a garupa ao gatilho e desfere coice duplo
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const tr = c.trig ?? (w0 + 4);
      const KICK = mix(KICK_POSE(), N(0.05, 0.05, 0, 0, 0.15), jaw(0.05)); // coice duplo: casco para trás, perna estendida ao alcance
      keyed(P, t, [[0, PL], [w0, mix(GH, N(0.1, 0.05, 0, -0.1, 0.5), ears(-0.2))], [tr, mix(GH, N(0.1, 0.05, 0, -0.1, 0.7))], [tr + 4, mix(PL, body(-0.12, 0.02, 0.06, -0.14, 0.05, 0.05), ik('hL', 0.12, 0.08, 0.5), ik('hR', 0.1, 0.06, 0.5), N(0.4, 0.3, 0.1, 0.1, 0.6))], [tr + 8, KICK], [tr + 14, KICK_POSE(0.85)], [tr + 18, BUCK_BACK], [Math.max(tr + 15, T - 12), mix(PL, body(-0.04, 0, 0.05, -0.04))], [T - 1, PL]], ease3);
      P.rot('root', 0, Math.PI * easeIO(smooth(tr, tr + 7, t)) * (1 - smooth(tr + 16, T - 1, t)), 0);
    });
  }
  function skyGallop(key, T, to) { // salto com impulsos curtos e galope no ar
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      keyed(P, t, [[0, PL], [to - 6, mix(PL, body(-0.14, -0.02, 0.1, -0.12, 0.02, 0.1), N(0.3, 0.2, 0.1, 0.1), ik('hL', 0.14, 0, 0.4), ik('hR', 0.14, 0, 0.4), tail(-0.3))], [to, mix(body(0.04, 0, -0.35, 0.12, 0, -0.1), N(-0.25, -0.2, -0.05, -0.1), ik('fL', 0.2, 0.35, 1.2), ik('fR', 0.15, 0.3, 1.1), ik('hL', -0.32, 0.04, 0.7), ik('hR', -0.3, 0.06, 0.6))], [T - 12, TUCK], [T - 1, PL]], ease3);
      if (t > to && t < T - 12) { const g = Math.sin(((t - to) / 12) * TAU); P.rot('fUpper_L', -0.4 * g, 0, 0); P.rot('fUpper_R', -0.4 * Math.sin(((t - to) / 12) * TAU + 0.6), 0, 0); P.rot('hThigh_L', 0.35 * g, 0, 0); P.rot('hThigh_R', 0.35 * Math.sin(((t - to) / 12) * TAU + 0.5), 0, 0); }
    });
  }
  function quake(key, T, hits) { // quatro pisões alternados; o último produz a erupção maior
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const K = [[0, PL], [hits[0] - 14, mix(PL, body(-0.08, 0, 0.06, -0.06, 0, 0.04), N(0.2, 0.15, 0.05, 0.05), ik('hL', 0.1, 0, 0.3), ik('hR', 0.1, 0, 0.3))]];
      hits.forEach((h, i) => {
        const Sd = i % 2 ? 'R' : 'L', last = i === hits.length - 1;
        const up = last ? mix(body(0.04, -0.06, -0.55, 0.1, 0, -0.12, -0.05), N(-0.4, -0.3, -0.15, -0.3), jaw(0.8), ik('fL', 0.12, 0.9, 1.6), ik('fR', 0.2, 0.85, 1.5), ik('hL', 0.16, 0, 0.5), ik('hR', 0.16, 0, 0.5), tail(0.4))
          : mix(PL, shiftX(Sd === 'L' ? -0.05 : 0.05), body(-0.02, 0, -0.08, 0.06, 0, -0.06), N(-0.2, -0.15, -0.05, -0.1), ik('f' + Sd, 0.12, 0.5 + i * 0.05, 1.5), jaw(0.3));
        const dn = mix(PL, body(-0.1 - (last ? 0.08 : 0), 0.02, 0.06, -0.16 - (last ? 0.08 : 0), 0.06, 0.04), N(0.45, 0.3, 0.12, 0.15), last ? mix(ik('fL', 0.4, 0, -0.1), ik('fR', 0.42, 0, -0.1)) : ik('f' + Sd, 0.25, 0, -0.1), jaw(0.5), ears(-0.45));
        K.push([h - (last ? 9 : 6), up], [h, dn], [h + 4, mix(dn, body(0.04, 0, 0, 0.05))]);
      });
      K.push([T - 1, PL]);
      keyed(P, t, K, ease3);
    });
  }
  function devourer(key, T) { // patada esquerda, direita, mordida, cabeçada e esmagamento dianteiro
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const pw = (Sd, k) => mix(PL, shiftX(Sd === 'L' ? -0.05 : 0.05), body(-0.08, 0.04, 0.06, -0.08, 0.08, -0.05), N(0.3, 0.2, 0.05, 0.1, Sd === 'L' ? -0.15 : 0.15), ik('f' + Sd, 0.55, 0.32, -0.4), jaw(0.5 + k), ears(-0.4));
      const wind = (Sd) => mix(PL, shiftX(Sd === 'L' ? 0.05 : -0.05), N(-0.15, -0.1, 0, -0.1, Sd === 'L' ? 0.2 : -0.2), ik('f' + Sd, 0.05, 0.42, 1.5), jaw(0.2));
      const BITE = mix(BRACE, body(-0.06, 0.05, 0.06, -0.14, 0.14, -0.08), N(0.5, 0.38, 0.12, 0.25), jaw(0.02), ears(-0.45));
      const BUTT = mix(BRACE, body(-0.04, 0.06, 0.02, -0.1, 0.16, -0.12), N(0.65, 0.45, 0.18, 0.5), jaw(0.15), ears(-0.5));
      const REAR = mix(body(0.04, -0.06, -0.45, 0.08, 0, -0.12), N(-0.3, -0.25, -0.15, -0.25), jaw(0.8), ik('fL', 0.12, 0.8, 1.6), ik('fR', 0.2, 0.75, 1.5), ik('hL', 0.15, 0, 0.5), ik('hR', 0.15, 0, 0.5));
      const SLAM = mix(PL, body(-0.16, 0.02, 0.1, -0.22, 0.1, 0.08), N(0.6, 0.4, 0.18, 0.25), ik('fL', 0.42, 0, -0.1), ik('fR', 0.45, 0, -0.1), jaw(0.55), ears(-0.5));
      keyed(P, t, [[0, PL], [9, mix(PL, body(-0.08, -0.04, 0.06, -0.1, -0.04, 0.05), N(0.2, 0.1, 0.05, 0.05), ik('hL', 0.1, 0, 0.3), ik('hR', 0.1, 0, 0.3))], [21, wind('L')], [28, pw('L', 0)], [33, wind('R')], [38, pw('R', 0)],
        [43, mix(BRACE, N(-0.3, -0.2, -0.1, -0.25), jaw(0.85), ears(-0.3))], [48, BITE], [52, mix(BRACE, N(-0.4, -0.3, -0.1, -0.35), ears(-0.2))], [56, BUTT], [60, REAR], [65, SLAM], [70, mix(SLAM, body(0.05, 0, 0, 0.06))], [89, mix(PL, N(0.2, 0.1, 0.05, 0.05))], [T - 1, PL]], ease3);
    });
  }
  function pounceDrag(key, T) { // bote: salta, derruba o alvo com as dianteiras, arrasta e solta
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const PIN = mix(PL, body(-0.14, 0.04, 0.12, -0.26, 0.12, 0.06), N(0.65, 0.45, 0.2, 0.35), ik('fL', 0.45, 0.06, -0.3), ik('fR', 0.4, 0.1, -0.3), ik('hL', -0.15, 0, 0.2), ik('hR', -0.2, 0, 0.2), jaw(0.75), ears(-0.5), tail(-0.2));
      keyed(P, t, [[0, PL], [7, mix(PL, body(-0.16, -0.04, 0.1, -0.16, -0.04, 0.08), N(0.4, 0.3, 0.1, 0.15), ik('hL', 0.16, 0, 0.45), ik('hR', 0.14, 0, 0.45), tail(-0.3), ears(-0.4))], [17, mix(body(0.04, 0, -0.32, 0.12, 0, -0.1), N(-0.25, -0.2, -0.05, -0.15), ik('fL', 0.35, 0.3, 0.6), ik('fR', 0.3, 0.26, 0.5), ik('hL', -0.35, 0.04, 0.7), ik('hR', -0.32, 0.06, 0.6), jaw(0.6))],
        [25, mix(body(0.02, 0, 0.1, 0, 0, 0), N(0.2, 0.15, 0.05, 0.1), ik('fL', 0.55, 0.05, -0.6), ik('fR', 0.5, 0.08, -0.6), ik('hL', -0.1, 0.3, -0.8), ik('hR', -0.12, 0.32, -0.8), jaw(0.85))], [30, PIN], [48, mix(PIN, N(0.7, 0.45, 0.2, 0.4, 0.3), { neck2: [0, 0.2, 0] })], [52, mix(PL, N(-0.2, -0.15, -0.05, -0.1, -0.3), jaw(0.3))], [66, mix(PL, ik('hL', 0.08, 0.06, 0.2))], [T - 1, PL]], ease3);
    });
  }
  function counterChest(key, T, w0) { // janela de contra: absorve e projeta o peito
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const tr = c.trig ?? (w0 + 4);
      const HIT = mix(PL, body(-0.04, 0.1, -0.06, -0.06, 0.2, -0.08), N(0.15, 0.1, 0, 0.1), ik('fL', 0.35, 0, -0.4), ik('fR', 0.2, 0.1, 0.4), ik('hL', -0.3, 0, 0.4), ik('hR', -0.25, 0.04, 0.4), jaw(0.5), ears(-0.5));
      keyed(P, t, [[0, PL], [w0, mix(GH, body(-0.04, -0.06, 0.05, -0.06, -0.06, 0.06))], [tr, mix(GH, body(-0.04, -0.08, 0.05, -0.08, -0.1, 0.06), N(0.55, 0.4, 0.15, 0.1))], [tr + 2, mix(GH, body(-0.1, -0.1, 0.05, -0.14, -0.14, 0.08))], [tr + 7, HIT], [tr + 12, mix(HIT, body(0, 0, 0, 0, -0.04))], [Math.max(tr + 13, T - 12), mix(PL, N(0.15, 0.1, 0.05, 0.05))], [T - 1, PL]], ease3);
    });
  }
  function colossusLeap(key, T) { // comprime traseiras, salta alto, recolhe e estende as dianteiras no esmagamento
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const lt = c.land ?? 46;
      const SLAM = mix(PL, body(-0.2, 0.02, 0.06, -0.26, 0.1, 0.04), N(0.6, 0.4, 0.18, 0.25), ik('fL', 0.4, 0, -0.1), ik('fR', 0.42, 0, -0.1), ik('hL', 0.05, 0, 0.35), ik('hR', 0.02, 0, 0.35), jaw(0.7), ears(-0.5), tail(-0.3));
      keyed(P, t, [[0, PL], [8, mix(PL, body(-0.18, -0.02, 0.1, -0.08, 0, 0.06), N(0.1, 0.05, 0, 0), ik('hL', 0.18, 0, 0.5), ik('hR', 0.16, 0, 0.5), tail(-0.3))], [15, mix(PL, body(-0.1, -0.02, -0.15, 0.04, 0, -0.08), N(-0.3, -0.25, -0.1, -0.2), ik('hL', 0.12, 0, 0.4), ik('hR', 0.1, 0, 0.4), ik('fL', 0.1, 0.25, 1.0))],
        [17, mix(body(0.04, 0, -0.35, 0.12, 0, -0.1), N(-0.3, -0.2, -0.05, -0.2), ik('fL', 0.2, 0.4, 1.3), ik('fR', 0.15, 0.36, 1.2), ik('hL', -0.35, 0.04, 0.7), ik('hR', -0.32, 0.06, 0.6), jaw(0.4))], [28, mix(TUCK, N(-0.1, -0.05, 0, -0.1))], [lt - 6, mix(body(0.02, 0, 0.2, 0, 0, 0.05), N(0.3, 0.2, 0.05, 0.15), ik('fL', 0.4, 0.15, -0.4), ik('fR', 0.42, 0.12, -0.4), ik('hL', -0.05, 0.25, -0.6), ik('hR', -0.08, 0.22, -0.6), jaw(0.8))], [lt, SLAM], [lt + 8, mix(SLAM, body(0.06, 0, 0, 0.08))], [T - 1, PL]], ease3);
    });
  }
  function roarBeam(key, T) { // apoios plantados, pescoço recua, mandíbula abre, projeta o pescoço e sustenta a rajada
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const FIRE = mix(BRACE, body(-0.08, 0, 0.05, -0.1, 0.06, -0.06), N(0.15, 0.1, 0, -0.05), jaw(1.0), ears(-0.6), ik('hL', -0.1, 0, 0.1), ik('hR', -0.1, 0, 0.1), tail(-0.3));
      keyed(P, t, [[0, PL], [12, mix(BRACE, body(-0.06, -0.06, 0.04, -0.06, -0.08, 0.04), N(-0.3, -0.3, -0.15, -0.2), jaw(0.2), ears(-0.3))], [24, mix(BRACE, body(-0.08, -0.08, 0.04, -0.08, -0.1, 0.05), N(-0.35, -0.32, -0.18, -0.3), jaw(0.85), ears(-0.5))], [35, mix(BRACE, body(-0.08, -0.08, 0.04, -0.1, -0.1, 0.05), N(-0.35, -0.32, -0.18, -0.32), jaw(1.0), ears(-0.6))], [40, FIRE], [62, FIRE], [70, mix(BRACE, N(0.1, 0.05, 0, 0), jaw(0.6))], [85, mix(PL, jaw(0.15))], [T - 1, PL]], ease3);
      const sh = env(t, 40, 62, 2) * 0.012 * Math.sin(t * 2.9); P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, 0);
      P.pos('chest', 0, 0, -0.03 * env(t, 40, 62, 3));
    });
  }

  /** pose de patada (preparação e contato) da dianteira Sd */
  function pawW(Sd, up = 0) { return mix(PL, shiftX(Sd === 'L' ? 0.05 : -0.05), body(-0.03, 0, 0.03, -0.03), N(-0.15, -0.1, 0, -0.1, Sd === 'L' ? 0.2 : -0.2), ik('f' + Sd, 0.05, 0.45 + 0.15 * up, 1.5), jaw(0.2)); }
  function pawH(Sd, up = 0, low = 0) { return mix(PL, shiftX(Sd === 'L' ? -0.04 : 0.04), body(-0.08 + 0.1 * up, 0.04, 0.06 - 0.2 * up, -0.08 + 0.08 * up - 0.12 * low, 0.08, -0.05 - 0.08 * up), N(0.3 - 0.4 * up + 0.15 * low, 0.2 - 0.25 * up, 0.05, 0.1 - 0.25 * up, Sd === 'L' ? -0.15 : 0.15), ik('f' + Sd, 0.55, 0.32 + 0.4 * up - 0.25 * low, -0.4 - 0.5 * up), jaw(0.45), ears(-0.4)); }
  /** sequência de patadas: [tick de contato, dianteira]; a pata de apoio fica fixa */
  function clawFlurry(key, T, hits) {
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const K = [[0, PL], [9, mix(PL, body(-0.08, -0.04, 0.06, -0.1, -0.04, 0.05), N(0.2, 0.1, 0.05, 0.05), ik('hL', 0.1, 0, 0.3), ik('hR', 0.1, 0, 0.3))]];
      hits.forEach(([h, Sd], i) => { const last = i === hits.length - 1; K.push([h - (last ? 6 : 4), pawW(Sd, last ? 0.3 : 0)], [h + 1, pawH(Sd)], [h + (last ? 4 : 2), pawH(Sd)]); });
      K.push([hits[hits.length - 1][0] + 12, mix(PL, N(0.15, 0.1, 0.05, 0.05))], [T - 1, PL]);
      keyed(P, t, K, ease3);
    });
  }
  /** soma duas poses calculadas com pesos (1 − w) e w (pose-chave ↔ ciclo de passada) */
  function blend2(P, w, fa, fb) {
    const Q1 = new P.constructor(), Q2 = new P.constructor();
    if (w < 1) fa(Q1); if (w > 0) fb(Q2);
    for (const [Q, k] of [[Q1, 1 - w], [Q2, w]]) { if (k <= 0) continue; for (const [n, v] of Object.entries(Q.r)) P.rot(n, v[0] * k, v[1] * k, v[2] * k); for (const [n, v] of Object.entries(Q.p)) P.pos(n, v[0] * k, v[1] * k, v[2] * k); }
  }
  /** Caçada do Horizonte: galope curto com suspensão, comprime as traseiras, lança o corpo e dá o bote */
  function horizonHunt(key, T) {
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const LOAD = mix(PL, body(-0.16, -0.04, 0.1, -0.16, -0.04, 0.08), N(0.4, 0.3, 0.1, 0.15), ik('hL', 0.16, 0, 0.45), ik('hR', 0.14, 0, 0.45), tail(-0.3), ears(-0.4));
      const LEAP = mix(body(0.04, 0, -0.32, 0.12, 0, -0.1), N(-0.25, -0.2, -0.05, -0.15), ik('fL', 0.35, 0.3, 0.6), ik('fR', 0.3, 0.26, 0.5), ik('hL', -0.35, 0.04, 0.7), ik('hR', -0.32, 0.06, 0.6), jaw(0.6));
      const POUNCE = mix(body(0.02, 0, 0.1, 0, 0.06, 0), N(0.25, 0.18, 0.05, 0.12), ik('fL', 0.6, 0.06, -0.6), ik('fR', 0.55, 0.1, -0.6), ik('hL', -0.15, 0.25, -0.7), ik('hR', -0.18, 0.28, -0.7), jaw(0.85), ears(-0.5));
      const ABSORB = mix(PL, body(-0.16, 0.04, 0.12, -0.24, 0.1, 0.06), N(0.55, 0.4, 0.15, 0.3), ik('fL', 0.45, 0, -0.3), ik('fR', 0.4, 0.06, -0.3), ik('hL', -0.1, 0, 0.2), ik('hR', -0.15, 0, 0.2), jaw(0.5), tail(-0.2));
      const gw = smooth(15, 19, t) * (1 - smooth(29, 33, t));
      blend2(P, gw,
        (Q) => keyed(Q, t, [[0, PL], [6, mix(PL, body(-0.08, 0, 0.06, -0.1, 0, 0.04), N(0.3, 0.2, 0.1, 0.1))], [12, LOAD], [16, mix(LOAD, N(0.1, 0.05, 0, 0.05))], [32, LOAD], [37, LEAP], [40, POUNCE], [45, POUNCE], [50, ABSORB], [58, mix(ABSORB, body(0.06, 0, 0, 0.08))], [68, mix(PL, ik('hL', 0.08, 0.06, 0.2))], [T - 1, PL]], ease3),
        (Q) => cycle(Q, Math.max(0, t - 15), 20, { ...GALLOP, neck: 0.2 }));
    });
  }
  /** Guardião do Oeste: pescoço baixo, dianteiras firmes; ao gatilho desvia, carrega a escápula e responde com patada */
  function counterPaw(key, T, w0) {
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const tr = c.trig ?? (w0 + 4);
      const HIT = mix(pawH('R'), body(-0.04, 0.06, 0, -0.04, 0.06, 0), ik('hL', -0.12, 0, 0.2));
      keyed(P, t, [[0, PL], [w0, mix(GH, ik('fL', 0.06, 0, -0.1))], [tr, mix(GH, N(0.5, 0.35, 0.15, 0.1, 0.4))], [tr + 1, mix(GH, N(0.4, 0.3, 0.1, 0.05, 0.55), ears(-0.5))], [tr + 3, mix(pawW('R', 0.2), body(-0.1, -0.04, 0.06, -0.12, -0.06, 0.05))], [tr + 7, HIT], [tr + 12, mix(HIT, ik('fR', -0.1, 0.05, 0.2))], [Math.max(tr + 13, T - 12), mix(PL, N(0.15, 0.1, 0.05, 0.05))], [T - 1, PL]], ease3);
    });
  }
  /** Domínio Metálico: raspa o piso, pressiona com a pata e libera três anéis de lâminas */
  function metalDomain(key, T, rings) {
    def(key, T, (t, P, c) => {
      life(P, c, 0.3);
      const PRESS = (k = 1) => mix(PL, shiftX(-0.03), body(-0.12 * k, 0.02, 0.06, -0.18 * k, 0.06, 0.06), N(0.5, 0.35, 0.15, 0.25), ik('fR', 0.32, 0, -0.25), ik('fL', -0.04, 0, 0.1), ik('hL', 0.06, 0, 0.3), ik('hR', 0.06, 0, 0.3), jaw(0.35), ears(-0.45), tail(-0.25));
      const K = [[0, PL], [7, mix(PL, shiftX(0.05), body(-0.06, 0, 0.04, -0.08), N(0.3, 0.2, 0.1, 0.1))], [11, mix(PL, ik('fR', 0.35, 0.18, -0.2), N(0.45, 0.3, 0.1, 0.15))], [15, mix(PL, ik('fR', 0.0, 0.05, 0.4), N(0.45, 0.3, 0.1, 0.2))], [19, mix(PL, ik('fR', 0.3, 0.22, 0.2), N(0.4, 0.3, 0.1, 0.15))], [22, PRESS()]];
      for (const r of rings) K.push([r - 2, mix(PRESS(0.8), N(-0.1, -0.05, 0, -0.05), jaw(0.5))], [r, PRESS(1.25)], [r + 3, PRESS()]);
      K.push([54, PRESS()], [64, mix(PL, body(-0.04, 0, 0.02, -0.06), N(0.25, 0.15, 0.05, 0.1))], [T - 1, PL]);
      keyed(P, t, K, ease3);
    });
  }
  /** Rugido das Sete Constelações: inspira, estende o pescoço e emite sete ondas separadas */
  function sevenRoars(key, T, waves) {
    def(key, T, (t, P, c) => {
      life(P, c, 0.2);
      const OPEN = mix(BRACE, body(-0.08, 0, 0.05, -0.1, 0.04, -0.06), N(0.05, 0.05, 0, -0.1), jaw(0.75), ears(-0.55), ik('hL', -0.1, 0, 0.1), ik('hR', -0.1, 0, 0.1), tail(-0.3));
      const PUSH = mix(OPEN, body(0, 0.02, 0, -0.02, 0.06, 0), N(0.2, 0.12, 0.02, -0.05), jaw(0.25));
      const K = [[0, PL], [12, mix(BRACE, body(-0.06, -0.06, 0.04, -0.06, -0.08, 0.04), N(-0.3, -0.3, -0.15, -0.2), jaw(0.35), ears(-0.3))], [24, mix(BRACE, N(0.15, 0.1, 0, 0), jaw(0.2), ears(-0.4))], [35, mix(BRACE, N(-0.2, -0.2, -0.1, -0.2), jaw(0.5), ears(-0.5))]];
      for (const w of waves) K.push([w - 3, OPEN], [w, PUSH], [w + 3, OPEN]);
      K.push([108, mix(BRACE, N(0.1, 0.05, 0, 0), jaw(0.3))], [120, mix(PL, N(0.15, 0.1, 0.05, 0.05), jaw(0.1))], [T - 1, PL]);
      keyed(P, t, K, ease3);
      const sh = env(t, 40, 106, 3) * 0.012 * Math.sin(t * 2.9); P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, 0);
    });
  }
  /** fatal do Tigre (completa): entrada de patada, sete patadas com troca de apoio, rugido, corte em X das dianteiras, vitória */
  function fatalTigre(t, P, c) {
    life(P, c, 0.3);
    const cuts = [[128, 'L', 0, 0], [144, 'R', 0, 0], [160, 'L', 1, 0], [176, 'R', 0, 0], [192, 'L', 0, 1], [208, 'R', 1, 0]];
    const K = [[0, PL], [12, pawW('R')], [17, pawH('R')], [22, pawH('R')], [37, PL], [52, mix(BRACE, body(-0.08, 0, 0.04, -0.1), N(0.35, 0.25, 0.1, 0.1), ears(-0.4))], [118, mix(BRACE, body(-0.1, 0, 0.04, -0.12), N(0.4, 0.3, 0.1, 0.12), ears(-0.45))], [122, PL]];
    for (const [h, Sd, up, low] of cuts) K.push([h - 4, pawW(Sd, up)], [h + 1, pawH(Sd, up, low)], [h + 3, pawH(Sd, up, low)]);
    const REARX = mix(body(0.06, -0.06, -0.6, 0.1, 0, -0.12, -0.05), N(-0.35, -0.3, -0.2, -0.3), jaw(0.6), ears(-0.3), ik('fL', 0.2, 0.85, 1.4), ik('fR', 0.2, 0.85, 1.4), ik('hL', 0.12, 0, 0.5), ik('hR', 0.14, 0, 0.5), tail(0.35));
    const XSLAM = mix(PL, body(-0.18, 0.02, 0.1, -0.26, 0.1, 0.08), N(0.55, 0.4, 0.15, 0.25), ik('fL', 0.5, 0, -0.1), ik('fR', 0.5, 0, -0.1), ik('hL', 0.08, 0, 0.35), ik('hR', 0.06, 0, 0.35), jaw(0.6), ears(-0.5), { fUpper_L: [0, 0, -0.18], fUpper_R: [0, 0, 0.18] });
    K.push([220, REARX], [224, mix(XSLAM, { fUpper_L: [0, 0, -0.1], fUpper_R: [0, 0, 0.1] })], [232, PL], [262, ROAR], [330, ROAR], [352, mix(PL, N(0.15, 0.1, 0.05, 0.05))],
      [376, mix(PL, body(-0.16, -0.02, 0.1, -0.12, 0, 0.08), N(0.3, 0.2, 0.1, 0.1), ik('hL', 0.18, 0, 0.5), ik('hR', 0.16, 0, 0.5), tail(-0.3))], [404, REARX], [412, mix(REARX, ik('fL', 0.3, 0.75, 0.9), ik('fR', 0.3, 0.75, 0.9), { fUpper_L: [0, 0, -0.25], fUpper_R: [0, 0, 0.25] })], [420, XSLAM], [450, XSLAM], [472, mix(PL, N(0.2, 0.1, 0.05, 0.1))],
      [496, ROAR], [520, ROAR], [539, mix(PL, N(-0.15, -0.1, -0.05, -0.1))]);
    keyed(P, t, K, ease3);
    const sh = (env(t, 262, 330, 4) * 0.02 + env(t, 496, 520, 3) * 0.02) * Math.sin(t * 2.7); P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, sh);
  }

  // ---------------------------------------------------------------- 05 transformação e despertar
  def('T_out', 19, (t, P, c) => { // desacelerar e estabilizar apoios, energia contrai
    life(P, c, 0.3);
    keyed(P, t, [[0, PL], [8, mix(PL, body(-0.1, 0, 0.05, -0.12, 0, 0.04), N(0.35, 0.25, 0.1, 0.1), ik('hL', 0.08, 0, 0.3), ik('hR', 0.08, 0, 0.3), ears(-0.3))], [18, mix(PL, body(-0.16, 0, 0.05, -0.18, 0, 0.06), N(0.45, 0.3, 0.15, 0.15), ik('hL', 0.1, 0, 0.35), ik('hR', 0.1, 0, 0.35), jaw(0.2), ears(-0.4))]], ease3);
  });
  def('T_in', 20, (t, P, c) => { // sincroniza quatro patas com o piso, eleva pescoço e peito, estabiliza
    life(P, c, 0.3);
    keyed(P, t, [[0, mix(PL, body(-0.16, 0, 0.05, -0.18, 0, 0.06), N(0.45, 0.3, 0.15, 0.15), jaw(0.2))], [10, mix(PL, body(0.02, 0, -0.06, 0.06, 0, -0.06), N(-0.35, -0.3, -0.2, -0.3), jaw(0.9), ears(-0.4))], [19, PL]], ease3);
  });
  def('awaken', 39, (t, P, c) => { // postura baixa, compressão, pulso de expansão e rugido/relincho curto
    life(P, c, 0.3);
    keyed(P, t, [[0, PL], [10, mix(GL, jaw(0.1))], [24, mix(GL, body(-0.04, 0, 0, -0.04, 0, 0), { chest: [-0.04, 0, 0] }, jaw(0.25))], [30, mix(PL, body(0.04, 0, -0.08, 0.08, 0, -0.08), N(-0.4, -0.35, -0.2, -0.35), jaw(0.95), ears(-0.4))], [38, mix(PL, N(-0.1, -0.05, 0, -0.05))]], ease3);
    const sh = env(t, 24, 36, 2) * 0.03 * Math.sin(t * 2.7); P.rot('neck3', sh, sh, 0);
  });
  def('fatalEntry', 38, (t, P, c) => { // entrada do fatal: golpe curto de crânio/focinho (Tigre: patada direita)
    life(P, c, 0.3);
    if (tigre) { keyed(P, t, [[0, PL], [12, pawW('R')], [17, pawH('R')], [22, pawH('R')], [37, PL]], ease3); return; }
    keyed(P, t, [[0, PL], [14, mix(BRACE, N(-0.35, -0.3, -0.1, -0.3), jaw(besta ? 0.85 : 0.2), ears(-0.2))], [18, mix(BRACE, body(-0.06, 0.06, 0.06, -0.12, 0.14, -0.08), N(0.55, 0.4, 0.15, 0.35), jaw(besta ? 0.05 : 0.15), ears(-0.5))], [37, PL]], ease3);
  });

  // ---------------------------------------------------------------- 06 golpe fatal (cena completa)
  if (tigre) def('fatal', 540, (t, P, c) => fatalTigre(t, P, c));
  else if (!besta) def('fatal', 780, (t, P, c) => fatalCavalo(t, P, c));
  else def('fatal', 840, (t, P, c) => fatalBesta(t, P, c));
  const REARX = mix(body(0.08, -0.06, -0.68, 0.1, 0, -0.12, -0.05), N(-0.4, -0.35, -0.25, -0.4), jaw(0.9), ears(-0.3), ik('fL', 0.1, 0.95, 1.7), ik('fR', 0.25, 0.8, 1.3), ik('hL', 0.16, 0, 0.55), ik('hR', 0.18, 0, 0.55), tail(0.4));
  function fatalCavalo(t, P, c) {
    life(P, c, 0.3);
    if (t >= 240 && t < 480) { cycle(P, t - 240, 30, { ...GALLOP, neck: 0.15 }); if (t >= 360) P.rot('neck1', 0.1, 0, 0); return; }
    keyed(P, t, [[0, PL], [14, mix(BRACE, N(-0.35, -0.3, -0.1, -0.3), ears(-0.2))], [18, mix(BRACE, body(-0.06, 0.06, 0.06, -0.12, 0.14, -0.08), N(0.55, 0.4, 0.15, 0.35), ears(-0.5))],
      [40, mix(PL, body(-0.14, 0, 0.08, -0.12, 0, 0.06), N(0.4, 0.3, 0.1, 0.15), ik('fR', 0.25, 0, -0.1))], [118, mix(PL, body(-0.14, 0, 0.08, -0.14, 0, 0.06), N(0.45, 0.3, 0.12, 0.15), ik('fR', 0.25, 0, -0.1))],
      [150, REARX], [215, mix(REARX, ik('fL', 0.2, 0.85, 1.4), ik('fR', 0.15, 0.95, 1.7))], [238, mix(PL, N(0.2, 0.1, 0.05, 0.1))],
      [480, mix(PL, body(-0.04, 0.06, -0.04, -0.08, 0.16, -0.06), N(0.65, 0.45, 0.2, 0.45), ik('fL', 0.35, 0, -0.4), ik('hL', -0.25, 0, 0.4), ears(-0.5))], [530, mix(PL, body(-0.2, -0.02, 0.12, -0.1, 0, 0.08), N(0.1, 0.05, 0, 0), ik('hL', 0.2, 0, 0.5), ik('hR', 0.18, 0, 0.5), tail(-0.3))],
      [545, mix(body(0.04, 0, -0.35, 0.12, 0, -0.1), N(-0.3, -0.2, -0.05, -0.2), ik('fL', 0.2, 0.4, 1.3), ik('fR', 0.15, 0.36, 1.2), ik('hL', -0.35, 0.04, 0.7), ik('hR', -0.32, 0.06, 0.6))], [600, TUCK],
      [640, mix(body(0.02, 0, 0.2, 0, 0, 0.05), N(0.3, 0.2, 0.05, 0.15), ik('fL', 0.4, 0.15, -0.4), ik('fR', 0.42, 0.12, -0.4), ik('hL', -0.05, 0.25, -0.6), ik('hR', -0.08, 0.22, -0.6))],
      [650, mix(PL, body(-0.22, 0.02, 0.06, -0.28, 0.1, 0.04), N(0.6, 0.4, 0.18, 0.25), ik('fL', 0.4, 0, -0.1), ik('fR', 0.42, 0, -0.1), ik('hL', 0.05, 0, 0.35), ik('hR', 0.02, 0, 0.35), jaw(0.5))], [700, mix(PL, N(0.2, 0.1, 0.05, 0.1))],
      [730, REARX], [765, mix(PL, N(-0.25, -0.2, -0.1, -0.15), jaw(0.4))], [779, mix(PL, N(-0.25, -0.2, -0.1, -0.15))]], ease3);
  }
  function fatalBesta(t, P, c) {
    life(P, c, 0.3);
    if (t >= 262 && t < 300) { cycle(P, t - 262, 32, { ...GALLOP, neck: 0.25 }); return; }
    const LEAP = mix(body(0.04, 0, -0.35, 0.12, 0, -0.1), N(-0.3, -0.2, -0.05, -0.2), ik('fL', 0.2, 0.4, 1.3), ik('fR', 0.15, 0.36, 1.2), ik('hL', -0.35, 0.04, 0.7), ik('hR', -0.32, 0.06, 0.6), jaw(0.5));
    const PIN = mix(PL, body(-0.14, 0.04, 0.12, -0.26, 0.12, 0.06), N(0.65, 0.45, 0.2, 0.35), ik('fL', 0.45, 0.06, -0.3), ik('fR', 0.4, 0.1, -0.3), ik('hL', -0.15, 0, 0.2), ik('hR', -0.2, 0, 0.2), jaw(0.75), ears(-0.5));
    const SLAM = mix(PL, body(-0.22, 0.02, 0.06, -0.28, 0.1, 0.04), N(0.6, 0.4, 0.18, 0.25), ik('fL', 0.4, 0, -0.1), ik('fR', 0.42, 0, -0.1), ik('hL', 0.05, 0, 0.35), ik('hR', 0.02, 0, 0.35), jaw(0.7), ears(-0.5));
    const CHARGE = mix(BRACE, body(-0.1, -0.08, 0.04, -0.12, -0.1, 0.05), N(-0.35, -0.32, -0.18, -0.32), jaw(1.0), ears(-0.6), ik('hL', 0.05, 0, 0.2), ik('hR', 0.05, 0, 0.2));
    const FIRE = mix(BRACE, body(-0.08, 0, 0.05, -0.1, 0.06, -0.06), N(0.15, 0.1, 0, -0.05), jaw(1.0), ears(-0.6), ik('hL', -0.1, 0, 0.1), ik('hR', -0.1, 0, 0.1), tail(-0.3));
    keyed(P, t, [[0, PL], [14, mix(BRACE, N(-0.35, -0.3, -0.1, -0.3), jaw(0.85))], [18, mix(BRACE, body(-0.06, 0.06, 0.06, -0.12, 0.14, -0.08), N(0.5, 0.38, 0.12, 0.25), jaw(0.05))],
      [40, mix(GL, jaw(0.2))], [118, mix(GL, body(-0.04, 0, 0, -0.04), jaw(0.3))], [140, mix(PL, body(0.04, 0, -0.08, 0.08, 0, -0.08), N(-0.4, -0.35, -0.2, -0.35), jaw(0.95), ears(-0.45))], [215, mix(PL, N(-0.4, -0.35, -0.2, -0.38), jaw(1.0))], [240, mix(PL, body(-0.16, -0.04, 0.1, -0.16, -0.04, 0.08), N(0.4, 0.3, 0.1, 0.15), ik('hL', 0.16, 0, 0.45), ik('hR', 0.14, 0, 0.45))],
      [252, LEAP], [262, mix(LEAP, N(0.2, 0.1, 0, 0.1))], [300, mix(PL, ik('fL', 0.3, 0.1, 0.3))], [310, PIN], [355, mix(PIN, N(0.7, 0.45, 0.2, 0.4, 0.3), { neck2: [0, 0.2, 0] })],
      [372, mix(PL, body(-0.18, -0.02, 0.1, -0.08, 0, 0.06), ik('hL', 0.18, 0, 0.5), ik('hR', 0.16, 0, 0.5))], [385, LEAP], [420, TUCK], [452, mix(body(0.02, 0, 0.2, 0, 0, 0.05), N(0.3, 0.2, 0.05, 0.15), ik('fL', 0.4, 0.15, -0.4), ik('fR', 0.42, 0.12, -0.4), ik('hL', -0.05, 0.25, -0.6), ik('hR', -0.08, 0.22, -0.6), jaw(0.8))], [460, SLAM], [478, mix(SLAM, body(0.06, 0, 0, 0.08))],
      [500, mix(BRACE, N(-0.1, -0.1, -0.05, -0.1), jaw(0.2))], [560, mix(CHARGE, jaw(0.5))], [655, CHARGE], [668, FIRE], [770, FIRE], [790, mix(PL, N(0.1, 0.05, 0, 0), jaw(0.2))], [805, ROAR], [830, ROAR], [839, mix(PL, N(-0.15, -0.1, -0.05, -0.1))]], ease3);
    const sh = (env(t, 668, 770, 4) * 0.014 + env(t, 805, 832, 4) * 0.02) * Math.sin(t * 2.9); P.rot('neck3', sh, sh, 0); P.rot('head', sh, 0, 0);
  }
  return A;
}
