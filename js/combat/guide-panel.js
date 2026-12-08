// Painel "Teste das animações — Guia V5.1" do visualizador de personagens: botões agrupados por seção dos
// guias (locomoção, defesa e reações, dash, golpes físicos, especiais, transformação e despertar, golpe
// fatal), linha do tempo com fases P/A/R, eventos e marcos, controle tick a tick, velocidade, repetição,
// "tocar todos" por seção, volumes de contato (hitboxes) e deslocamento do corpo.
import * as THREE from 'three';
import { GuideAnims, GUIDE_CHARS, formName, eventMarks } from './guide.js';
import { FxTrack } from './fx.js';
import { animCues } from './fx-cues.js';

const CSS = `
#gt{position:absolute;right:12px;top:12px;width:330px;max-height:calc(100% - 24px);display:flex;flex-direction:column;background:rgba(10,14,28,.84);border:1px solid #1f2b4d;border-radius:10px;backdrop-filter:blur(6px);font:12px/1.3 system-ui,Segoe UI,Roboto,sans-serif;color:#dfe8ff;z-index:3}
#gt .gh{display:flex;align-items:center;gap:8px;padding:9px 11px 6px;border-bottom:1px solid #1f2b4d}
#gt .gh b{font-size:12.5px;letter-spacing:.05em;color:var(--acc,#7fe7ff)}
#gt .gh span{flex:1;color:#8a9bc4;font-size:11px}
#gt .gh button{padding:2px 8px}
#gt .gb{overflow:auto;padding:8px 11px 10px}
#gt.min .gb{display:none}
#gt .now{background:#0c1224;border:1px solid #233158;border-radius:8px;padding:7px 8px;margin-bottom:6px}
#gt .now .t{font-weight:600;font-size:13px}
#gt .now .s{color:#8a9bc4;font-size:11px;margin-top:2px}
#gt .now .ev{color:#b9c6e8;font-size:11px;margin-top:3px}
#gt canvas.tl{width:100%;height:58px;display:block;margin:6px 0 4px;cursor:pointer;touch-action:none}
#gt .ctl{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-bottom:4px}
#gt .ctl button{padding:4px 7px;min-width:30px}
#gt .ctl .sp{margin-left:auto;display:flex;gap:2px}
#gt .ctl .sp button{min-width:0;padding:4px 5px;font-size:11px}
#gt .opt{display:flex;flex-wrap:wrap;gap:2px 10px;color:#b9c6e8;font-size:11.5px;margin:2px 0 6px}
#gt .opt label{margin:0;gap:4px}
#gt details{border-top:1px solid #1c2747;padding:5px 0}
#gt summary{cursor:pointer;display:flex;align-items:center;gap:6px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#8a9bc4;list-style:none}
#gt summary::-webkit-details-marker{display:none}
#gt summary::before{content:'▸';color:#55638a}
#gt details[open] summary::before{content:'▾'}
#gt summary .n{flex:1}
#gt summary button{font-size:10.5px;padding:2px 6px;text-transform:none;letter-spacing:0}
#gt .grid{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:5px}
#gt .grid button{text-align:left;padding:5px 6px;line-height:1.2;font-size:11.5px}
#gt .grid button small{display:block;color:#7f8fb6;font-size:10px;margin-top:1px}
#gt .grid button.on{background:#0f3a52;border-color:var(--acc,#3fd8ff)}
#gt .grid button.on small{color:#cfe6ff}
#gt .hint{color:#8a9bc4;padding:6px 0}
#gtTog{display:none;position:absolute;right:12px;top:12px;z-index:3}
@media(max-width:640px){
  #gtTog{display:block}
  #gt{left:8px;right:8px;top:auto;bottom:8px;width:auto;max-height:52%}
  #gt.closed{display:none}
  #gt .grid button{padding:8px 7px}
  #gt .ctl button{padding:7px 9px}
}`;

const PH_COL = ['#3d7bff', '#ff3b55', '#55607e'];
const EV_COL = { sweep: '#ff5a6e', area: '#ffb03a', body: '#3fd8ff', land: '#ffb03a', react: '#ffe14d', beam: '#ff8fb0', grab: '#c98bff', wave: '#f2dc8c' };

/**
 * host: { scene, fx, vfx (FxSystem), sfx (Sfx), controls, cam, getChar(id), currentForm() → id | 'todos', showForm(id), charId() }
 * Com vfx, o painel também avança os efeitos no tempo da linha do tempo (câmera lenta e tick a tick).
 * Retorna { update(dt), refresh(), stop(), active(), capture(key, tick) }.
 */
export function mountGuidePanel(host) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'gt';
  root.innerHTML = `<div class="gh"><b>TESTE DAS ANIMAÇÕES</b><span id="gtSub">Guia V5.1</span><button id="gtMin" title="Recolher">–</button></div>
  <div class="gb"><div class="now" id="gtNow"><div class="t">Escolha uma animação abaixo</div><div class="s">Cada botão toca a animação descrita no guia, com o tempo em ticks de 60 Hz.</div></div>
  <canvas class="tl" id="gtTL"></canvas>
  <div class="ctl"><button id="gtRe" title="Do início">⟲</button><button id="gtPrev" title="Tick anterior">◀</button><button id="gtPlay" title="Tocar / pausar">▶</button><button id="gtNext" title="Próximo tick">▶|</button><button id="gtLoop" title="Repetir">🔁</button>
  <div class="sp" id="gtSp"></div></div>
  <div class="opt"><label><input type="checkbox" id="gtHit" checked> Hitboxes</label><label><input type="checkbox" id="gtRoot" checked> Deslocamento</label><label><input type="checkbox" id="gtCam" checked> Câmera acompanha</label><label><input type="checkbox" id="gtFx" checked> Efeitos</label><label><input type="checkbox" id="gtSnd" checked> Som</label><label title="Mostra o impacto no tick ativo, como se houvesse um alvo"><input type="checkbox" id="gtSim" checked> Contato simulado</label></div>
  <div id="gtGroups"></div></div>`;
  document.body.appendChild(root);
  const tog = document.createElement('button'); tog.id = 'gtTog'; tog.textContent = '🎬 Testes'; document.body.appendChild(tog);
  /** no celular o painel ocupa a metade de baixo: desloca a vista para o personagem ficar visível acima dele */
  const fitView = () => {
    const on = innerWidth <= 640 && !root.classList.contains('closed') && !root.classList.contains('min') && root.style.display !== 'none';
    if (on) host.cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.24, innerWidth, innerHeight); else host.cam.clearViewOffset();
  };
  tog.onclick = () => { root.classList.toggle('closed'); fitView(); };
  if (innerWidth <= 640) root.classList.add('closed');
  addEventListener('resize', fitView);
  const $ = (id) => document.getElementById(id);
  $('gtMin').onclick = () => { root.classList.toggle('min'); $('gtMin').textContent = root.classList.contains('min') ? '+' : '–'; fitView(); };

  // ---------------------------------------------------------------- estado
  const S = { item: null, steps: [], total: 0, g: 0, playing: false, loop: false, speed: 1, queue: null, gapT: 0, si: -1, act: null, c: null, base: new THREE.Vector3(), lastOff: new THREE.Vector3(), switching: false, form: null };
  const SPEEDS = [0.1, 0.25, 0.5, 1];
  for (const v of SPEEDS) { const b = document.createElement('button'); b.textContent = v + '×'; b.onclick = () => { S.speed = v; drawSpeed(); }; $('gtSp').appendChild(b); }
  const drawSpeed = () => [...$('gtSp').children].forEach((b, i) => b.classList.toggle('on', SPEEDS[i] === S.speed));
  drawSpeed();

  const libs = new Map();
  const lib = (id) => { if (!libs.has(id)) libs.set(id, new GuideAnims(host.getChar(id))); return libs.get(id); };
  const formId = (ch, f) => (ch === 'cavalo' ? f : ch + '_' + f);
  // efeitos e som sincronizados ao tick da animação
  const owners = new Map();
  const ownerOf = (c) => { if (!owners.has(c)) owners.set(c, host.vfx.owner(c, c.char)); return owners.get(c); };
  function makeTrack(s, c) {
    if (!host.vfx) return null;
    const L = lib(s.id), item = s.anim === S.item.anim ? S.item : null;
    const cues = $('gtFx').checked ? animCues(L.ch, L.form, s.anim, item, { preview: $('gtSim').checked, ticks: s.r.anim.ticks }) : [];
    const tr = new FxTrack(host.vfx, ownerOf(c), cues, { land: s.r.rm.land, sound: (n, o, op) => { if ($('gtSnd').checked) host.sfx?.play(n, op); } });
    if (s.from) tr.advance(s.from - 0.01, { fire: false });
    return tr;
  }

  // ---------------------------------------------------------------- volumes de contato
  const hb = new THREE.Group(); hb.renderOrder = 10; host.scene.add(hb);
  const sphG = new THREE.SphereGeometry(1, 16, 12), cylG = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).rotateX(Math.PI / 2), ringG = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), planeG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mats = {};
  const mat = (col, op = 0.32) => (mats[col + op] ||= new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
  const pool = []; let used = 0;
  const take = (geo, m) => { let o = pool[used]; if (!o) { o = new THREE.Mesh(geo, m); pool.push(o); hb.add(o); } o.geometry = geo; o.material = m; o.visible = true; o.scale.set(1, 1, 1); o.quaternion.identity(); used++; return o; };
  const boneCache = new WeakMap();
  const bone = (c, n) => { let m = boneCache.get(c); if (!m) { m = new Map(); boneCache.set(c, m); } if (!m.has(n)) m.set(n, c.root.getObjectByName(n) || null); return m.get(n); };
  const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
  function drawHitboxes(c, m, t, rm) {
    used = 0;
    if (m && $('gtHit').checked) {
      c.root.updateMatrixWorld(true);
      c.root.getWorldQuaternion(_q); _f.set(0, 0, 1).applyQuaternion(_q);
      const ground = c.root.getWorldPosition(new THREE.Vector3()); ground.y = 0.01;
      const sph = (bx, col, op) => { for (const b of bx || []) { const o = bone(c, b.bone); if (!o) continue; _v.fromArray(b.off); o.localToWorld(_v); const s = take(sphG, mat(col, op)); s.position.copy(_v); s.scale.setScalar(b.r); } };
      for (const e of m.events || []) {
        const col = EV_COL[e.type] || '#ff5a6e';
        if (e.type === 'sweep' || e.type === 'body' || e.type === 'grab') { if (t >= e.from && t < e.to) sph(e.boxes, col, 0.35); else if (t >= e.from - 6 && t < e.from) sph(e.boxes, col, 0.1); }
        else if (e.type === 'area') {
          const t0 = e.tick, t1 = e.until ?? e.tick + 8;
          if (t >= t0 - 4 && t < t1) {
            const k = t < t0 ? 0.12 : 0.4;
            if (e.ring && e.r0 != null) { for (const R of [e.r0, Math.max(Math.abs(e.x0), Math.abs(e.x1))]) if (R > 0.05) { const r = take(ringG, mat(col, k)); r.position.copy(ground); r.scale.setScalar(R); } }
            else if (e.ring) { const r = take(ringG, mat(col, k)); r.position.copy(ground); r.scale.setScalar(Math.max(Math.abs(e.x0), Math.abs(e.x1)) * Math.min(1, (t - t0 + 1) / Math.max(1, t1 - t0))); }
            else { const p = take(planeG, mat(col, k)); p.position.copy(ground).addScaledVector(_f, (e.x0 + e.x1) / 2); p.quaternion.copy(_q); p.scale.set(1.2, 1, Math.abs(e.x1 - e.x0)); }
          }
        } else if (e.type === 'land') {
          const L = rm?.land;
          if (L != null && t >= L && t < L + 8) { const r = take(ringG, mat(col, 0.5)); r.position.copy(ground); r.scale.setScalar(Math.max(Math.abs(e.x0), Math.abs(e.x1))); }
          else if (t >= e.from && t < e.to) { const r = take(ringG, mat(col, 0.12)); r.position.copy(ground); r.scale.setScalar(Math.max(Math.abs(e.x0), Math.abs(e.x1))); }
        } else if (e.type === 'react') {
          if (t >= e.from && t < e.to) { const r = take(ringG, mat(col, 0.3)); r.position.copy(ground); r.scale.setScalar(e.range); }
          const tr = e.from + 4, k0 = tr + e.kick.delay;
          if (t >= k0 && t < k0 + e.kick.dur) sph(e.kick.boxes, '#ff5a6e', 0.4);
        } else if (e.type === 'wave') { // frente de onda: faixa que avança até len, com abertura 2·half
          if (t >= e.from && t < e.to) {
            const d = e.len * (t - e.from + 1) / (e.to - e.from), h = 1.0 + d * Math.tan(e.half * Math.PI / 180);
            const p = take(planeG, mat(col, 0.14)); p.quaternion.copy(_q); p.rotateX(Math.PI / 2); p.scale.set(Math.min(2.4, 0.6 + d * 0.3), 1, h); p.position.copy(ground).addScaledVector(_f, d); p.position.y = h / 2;
          }
        } else if (e.type === 'beam') {
          if (t >= e.from - 6 && t < e.to) {
            const o = bone(c, e.bone); if (!o) continue;
            _v.fromArray(e.off); o.localToWorld(_v);
            const pulse = (e.pulses || []).some((p) => t >= p && t < p + 2);
            const cy = take(cylG, mat(col, t < e.from ? 0.08 : pulse ? 0.55 : 0.28));
            cy.quaternion.copy(_q); cy.scale.set(e.w / 2, e.w / 2, e.len); cy.position.copy(_v).addScaledVector(_f, e.len / 2);
          }
        }
      }
    }
    for (let i = used; i < pool.length; i++) pool[i].visible = false;
  }

  // ---------------------------------------------------------------- reprodução
  function curChar() { const f = host.currentForm(); return f === 'todos' ? null : host.getChar(f); }
  function planItem(item) {
    const c = curChar(); if (!c) return null;
    const steps = (item.seq || [{ form: c.form, anim: item.anim }]).map((s) => ({ id: formId(c.char, s.form), anim: s.anim, from: s.from || 0 }));
    let g = 0;
    for (const s of steps) { const r = lib(s.id).get(s.anim, s.anim === item.anim ? item : undefined); s.r = r; s.start = g; s.len = r.anim.ticks - s.from; g += s.len; }
    return { steps, total: g };
  }
  function play(item, { queue = null } = {}) {
    const plan = planItem(item); if (!plan) return;
    S.item = item; S.steps = plan.steps; S.total = plan.total; S.g = 0; S.si = -1; S.playing = true; S.queue = queue; S.gapT = 0;
    S.loop = S.loop && !queue;
    S.base.set(0, 0, 0); S.lastOff.set(0, 0, 0);
    enterStep(0);
    S.form = host.currentForm();
    renderNow(); markButtons();
  }
  function enterStep(i) {
    const s = S.steps[i]; S.si = i;
    if (host.currentForm() !== s.id) {
      const from = S.c;
      S.switching = true; host.showForm(s.id); S.switching = false; S.form = s.id;
      const to = host.getChar(s.id);
      if (from && from !== to) { if (!host.vfx) host.fx?.burst?.(to.root.position); to.root.scale.setScalar(0.85); to.popIn = 0; }
    }
    const c = host.getChar(s.id); S.c = c;
    c.mixer.stopAllAction();
    const a = c.mixer.clipAction(s.r.clip); a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.play(); a.paused = true;
    c.cur = a; c.then = null; S.act = a;
    if (s.anim === 'T_out' && !host.vfx) host.fx?.charge?.(c.root.position, s.r.anim.ticks / 60);
    S.track = makeTrack(s, c); S.prevLt = s.from - 0.01;
  }
  function stepAt(g) { let i = S.steps.length - 1; while (i > 0 && g < S.steps[i].start) i--; return i; }
  /** aplica o tick global g: escolhe o passo, posiciona o clipe e o deslocamento */
  function apply() {
    const i = stepAt(Math.min(S.g, S.total - 1e-6)); if (i !== S.si) enterStep(i);
    const s = S.steps[i], lt = Math.min(s.r.anim.ticks, s.from + S.g - s.start);
    S.act.time = Math.min(lt, s.r.anim.ticks - 1e-4) / 60;
    const c = S.c, rm = s.r.rm;
    const k = Math.max(0, Math.min(rm.x.length - 1, Math.floor(lt))), u = lt - k, k2 = Math.min(rm.x.length - 1, k + 1);
    const on = $('gtRoot').checked;
    const x = on ? rm.x[k] + (rm.x[k2] - rm.x[k]) * u : 0, y = on ? rm.y[k] + (rm.y[k2] - rm.y[k]) * u : 0;
    const yaw = c.root.rotation.y;
    const off = new THREE.Vector3(Math.sin(yaw) * x, y, Math.cos(yaw) * x);
    c.root.position.set(S.base.x + off.x, off.y, S.base.z + off.z);
    if ($('gtCam').checked && host.controls) { const d = new THREE.Vector3(off.x - S.lastOff.x, 0, off.z - S.lastOff.z); host.controls.target.add(d); host.cam.position.add(d); }
    S.lastOff.copy(off);
    c.mixer.update(0); // aplica a pose deste tick antes de medir os volumes de contato
    c.root.updateMatrixWorld(true);
    if (S.track) { // dispara efeitos/sons dos ticks atravessados; voltar no tempo limpa as emissões
      if (lt < S.prevLt) { S.track.reset(); S.prevLt = -1; }
      S.track.advance(lt, { fire: S.playing || lt - S.prevLt <= 8 }); S.prevLt = lt;
    }
    drawHitboxes(c, S.steps.length === 1 ? S.item.move : null, lt, rm);
    return lt;
  }
  function finish() {
    if (S.queue && S.queue.length) { const nx = S.queue.shift(); S.gapT = 0.35; S.pending = nx; S.playing = false; return; }
    if (S.loop || (S.item.loop && !S.queue)) { S.g = 0; if (S.steps.length > 1 || S.steps[0].id !== host.currentForm()) S.si = -1; resetRoot(); return; }
    S.g = S.total; S.playing = false;
  }
  function resetRoot() { if (!S.c) return; const d = S.lastOff.clone().negate(); if ($('gtCam').checked && host.controls) { host.controls.target.add(new THREE.Vector3(d.x, 0, d.z)); host.cam.position.add(new THREE.Vector3(d.x, 0, d.z)); } S.lastOff.set(0, 0, 0); }
  function stop() {
    if (!S.item) return;
    resetRoot();
    if (S.c) { S.c.root.position.set(0, 0, 0); S.c.mixer.stopAllAction(); S.c.cur = null; if (host.vfx) host.vfx.clear(ownerOf(S.c)); }
    S.track = null;
    S.item = null; S.playing = false; S.queue = null; S.pending = null; S.c = null; S.act = null;
    used = 0; for (const o of pool) o.visible = false;
    renderNow(); markButtons(); drawTL();
  }
  function update(dt) {
    step(dt);
    if (host.vfx) { // efeitos andam no tempo da linha do tempo: param no pause, desaceleram em câmera lenta
      const adv = S.item ? Math.max(0, Math.min(0.1, (S.g - (S.fxG ?? S.g)) / 60)) : dt;
      S.fxG = S.g; host.vfx.update(adv);
    }
  }
  function step(dt) {
    if (S.pending) { S.gapT -= dt; if (S.gapT <= 0) { const nx = S.pending; S.pending = null; play(nx, { queue: S.queue }); } return; }
    if (!S.item) return;
    if (S.playing) { S.g += dt * 60 * S.speed; if (S.g >= S.total) finish(); }
    if (!S.item) return;
    const lt = apply();
    drawTL(lt);
    $('gtPlay').textContent = S.playing ? '❚❚' : '▶';
  }

  // ---------------------------------------------------------------- linha do tempo
  const tl = $('gtTL');
  function drawTL(lt) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = tl.clientWidth || 300, h = 58;
    if (tl.width !== Math.round(w * dpr)) { tl.width = Math.round(w * dpr); tl.height = Math.round(h * dpr); }
    const g = tl.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.fillStyle = '#0c1224'; g.fillRect(0, 0, w, h);
    if (!S.item) { g.fillStyle = '#55638a'; g.font = '11px system-ui'; g.fillText('linha do tempo (ticks de 60 Hz)', 8, 32); return; }
    const T = S.total, X = (t) => 4 + (t / T) * (w - 8);
    const m = S.steps.length === 1 ? S.item.move : null, ph = S.steps.length === 1 ? S.item.ph : null;
    // faixas de fase / passos
    if (ph) { let a = 0; ph.forEach((d, i) => { g.fillStyle = PH_COL[i]; g.fillRect(X(a), 6, X(a + d) - X(a), 14); g.fillStyle = '#fff'; g.font = '10px system-ui'; if (X(a + d) - X(a) > 22) g.fillText(['P', 'A', 'R'][i] + ' ' + d, X(a) + 3, 17); a += d; }); }
    else S.steps.forEach((s, i) => { g.fillStyle = i % 2 ? '#2a3d78' : '#1c4a6a'; g.fillRect(X(s.start), 6, X(s.start + s.len) - X(s.start), 14); g.fillStyle = '#dfe8ff'; g.font = '10px system-ui'; const lb = `${formName(lib(s.id).ch, lib(s.id).form)} · ${s.anim}${s.from ? ' (desde ' + s.from + ')' : ''}`; if (X(s.start + s.len) - X(s.start) > 40) g.fillText(lb, X(s.start) + 3, 17); });
    // eventos do golpe
    if (m) eventMarks(m).forEach((e, i) => { const y = 24 + (i % 3) * 7; g.fillStyle = EV_COL[e.kind] || '#ff5a6e'; g.fillRect(X(e.from), y, Math.max(2, X(e.to) - X(e.from)), 5); (e.pulses || []).forEach((p) => { g.fillStyle = '#fff'; g.fillRect(X(p), y - 1, 2, 7); }); });
    // marcos do fatal
    const beats = S.item.beats; if (beats) { const ls = S.steps[S.steps.length - 1], base = ls.start - ls.from; beats.forEach(([bt]) => { if (base + bt < 0) return; g.fillStyle = '#ffe14d'; g.fillRect(X(base + bt), 22, 1.5, 22); }); }
    // cursor
    const gg = Math.min(S.g, T);
    g.fillStyle = '#fff'; g.fillRect(X(gg) - 1, 3, 2, 44);
    g.fillStyle = '#b9c6e8'; g.font = '11px system-ui';
    const ph2 = ph ? (lt < ph[0] ? 'preparação' : lt < ph[0] + ph[1] ? 'ativo' : 'recuperação') : '';
    const s = S.steps[Math.max(0, S.si)];
    g.fillText(`tick ${Math.floor(lt ?? gg)} / ${S.steps.length === 1 ? s.r.anim.ticks : T}${S.steps.length > 1 ? `  ·  ${s.anim} (global ${Math.floor(gg)})` : ''}${ph2 ? '  ·  ' + ph2 : ''}`, 6, 55);
  }
  const scrub = (e) => { if (!S.item) return; const r = tl.getBoundingClientRect(); const u = Math.min(1, Math.max(0, (e.clientX - r.left - 4) / (r.width - 8))); S.g = u * S.total; S.playing = false; if (S.pending) S.pending = null; };
  let drag = false;
  tl.addEventListener('pointerdown', (e) => { drag = true; tl.setPointerCapture(e.pointerId); scrub(e); });
  tl.addEventListener('pointermove', (e) => drag && scrub(e));
  tl.addEventListener('pointerup', () => { drag = false; });

  // ---------------------------------------------------------------- controles
  const stepTick = (d) => { if (!S.item) return; S.playing = false; S.g = Math.max(0, Math.min(S.total, Math.round(S.g) + d)); };
  $('gtPrev').onclick = () => stepTick(-1);
  $('gtNext').onclick = () => stepTick(1);
  $('gtRe').onclick = () => { if (S.item) { S.g = 0; S.si = -1; S.playing = true; resetRoot(); } };
  $('gtPlay').onclick = () => { if (!S.item) return; if (!S.playing && S.g >= S.total) { S.g = 0; S.si = -1; resetRoot(); } S.playing = !S.playing; };
  $('gtLoop').onclick = () => { S.loop = !S.loop; $('gtLoop').classList.toggle('on', S.loop); };

  // ---------------------------------------------------------------- botões do catálogo
  let btns = new Map();
  function refresh() {
    const f = host.currentForm();
    if (S.item && f !== S.form && !S.switching) stop();
    const box = $('gtGroups'); box.innerHTML = ''; btns = new Map();
    const accent = '#' + (host.accent?.() ?? 0x3fd8ff).toString(16).padStart(6, '0'); root.style.setProperty('--acc', accent);
    const ch = host.char?.() ?? (f === 'todos' ? null : host.getChar(f)?.char);
    const off = !!ch && !GUIDE_CHARS[ch]; // modelos sem guia de combate (só visualização no laboratório)
    root.style.display = tog.style.display = off ? 'none' : ''; fitView();
    if (off) return;
    if (f === 'todos') { $('gtSub').textContent = 'Guia V5.1'; box.innerHTML = '<div class="hint">Escolha uma forma (Humano, Híbrido ou Completa) para testar as animações do guia.</div>'; return; }
    const L = lib(f);
    $('gtSub').textContent = `${GUIDE_CHARS[L.ch].nome} · ${formName(L.ch, L.form)}`;
    for (const gr of L.groups) {
      const d = document.createElement('details'); if (gr.id === 'phys' || gr.id === 'spec') d.open = true;
      const sm = document.createElement('summary'); sm.innerHTML = `<span class="n">${gr.title} · ${gr.items.length}</span>`;
      const all = document.createElement('button'); all.textContent = '▶ todos'; all.title = 'Tocar todos desta seção em sequência';
      all.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const q = gr.items.filter((i) => !i.seq); if (!q.length) return; S.loop = false; $('gtLoop').classList.remove('on'); const first = q.shift(); play(first, { queue: q }); };
      if (gr.id !== 'fatal' && gr.id !== 'trans') sm.appendChild(all);
      d.appendChild(sm);
      const grid = document.createElement('div'); grid.className = 'grid';
      for (const item of gr.items) {
        const b = document.createElement('button');
        const sub = item.sub || `${item.ticks} ticks${item.loop ? ' · ciclo' : ''}`;
        b.innerHTML = `${item.label}<small>${sub}</small>`;
        b.onclick = () => play(item);
        grid.appendChild(b); btns.set(item, b);
      }
      d.appendChild(grid); box.appendChild(d);
    }
    markButtons(); renderNow(); drawTL();
  }
  function markButtons() { for (const [it, b] of btns) b.classList.toggle('on', it === S.item); }
  function renderNow() {
    const n = $('gtNow');
    if (!S.item) { n.innerHTML = '<div class="t">Escolha uma animação abaixo</div><div class="s">Cada botão toca a animação descrita no guia, com o tempo em ticks de 60 Hz. Arraste a linha do tempo para ver quadro a quadro.</div>'; return; }
    const it = S.item, m = it.move;
    let s = it.sub || '';
    if (m) s = `${m.id ? m.id + ' · ' : ''}${m.cmd || ''}${m.cmd ? ' · ' : ''}P/A/R ${m.ph.join('/')} = ${m.total} ticks · ${m.dmg} D`;
    else if (it.ph) s = `${it.sub ? '' : ''}início/deslocamento/freada ${it.ph.join('/')} ticks`;
    else if (!it.seq) s = `${it.ticks} ticks${it.loop ? ' (ciclo)' : ''}`;
    const evs = m ? eventMarks(m).map((e) => `${e.label} ${e.from}${e.to - e.from > 1 ? '–' + e.to : ''}${e.pulses ? ' (pulsos ' + e.pulses.join('/') + ')' : ''}`).join(' · ') : '';
    const beats = it.beats ? it.beats.map(([t, l]) => `${t}: ${l}`).join(' · ') : '';
    n.innerHTML = `<div class="t">${it.label}</div><div class="s">${s}</div>${evs ? `<div class="ev">Eventos: ${evs}</div>` : ''}${m?.note ? `<div class="ev">${m.note}</div>` : ''}${beats ? `<div class="ev">${beats}</div>` : ''}`;
  }

  /** captura (modo ?az): posiciona o item no tick global g sem tocar */
  function capture(key, g) {
    const f = host.currentForm(); if (f === 'todos' && !S.item) return false;
    const item = S.item?.key === key ? S.item : f !== 'todos' && lib(f).items.get(key); if (!item) return false;
    if (S.item !== item || g < S.g) { play(item); S.fxG = 0; }
    const target = Math.min(g, S.total);
    S.playing = false;
    if (host.vfx) { while (S.g < target - 1e-6) { S.g = Math.min(target, Math.floor(S.g) + 1); apply(); host.vfx.update(Math.max(0, (S.g - S.fxG) / 60)); S.fxG = S.g; } } // simula os efeitos tick a tick até o quadro pedido
    S.g = target; apply(); return true;
  }
  refresh();
  return { update, refresh, stop, active: () => !!S.item, capture, state: S };
}
