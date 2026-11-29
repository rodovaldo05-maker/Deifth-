// OVERDRIVE — Garagem/Oficina: desempenho (peças com prévia, comparação, instalação transacional),
// ajustes (suspensão/geometria/freios/diferencial/transmissão/pneus/aero com unidades e efeitos calculados),
// pintura, dinamômetro + testes medidos, presets. Concessionária.
import { CARS, CAR_BY_ID } from '../data/cars.js';
import { UPGRADES, DIFFS, TIRE_PRICES, COMPOUNDS, partPrice, tuneSchema, defaultTune, sanitizeTune, buildRuntime, buildWarnings, newBuildConfig, bayOf } from '../data/parts.js';
import { measureCached, dynoCurve, measureMode } from '../game/measure.js';
import { BRAND_DNA, VEHICLE_DNA } from '../data/dna.js';
import { $, $$, esc, money, toast, confirmModal, slider, lineChart } from './ui.js';
import { BRANDS, BRAND_BY_ID, symbolSvg } from '../data/brands.js';
import { RHO_AIR, ackermannAngles, criticalDamping } from '../physics/math.js';

const IDX_LABELS = { velocidade: 'Velocidade', aceleracao: 'Aceleração', explosao: 'Explosão', controle: 'Controle', drift: 'Drift', aderencia: 'Aderência', frenagem: 'Frenagem', resistencia: 'Resistência', agilidade: 'Agilidade', estabilidade: 'Estabilidade', nitro: 'Nitro' };
const clone = (o) => JSON.parse(JSON.stringify(o));
const clsKey = (c) => c.replace('+', 'p');

export class Garage {
  constructor(app) {
    this.app = app; this.tab = 'perf'; this.preview = null; this.undo = [];
    $$('#garage-tabs .tab').forEach((t) => t.addEventListener('click', () => { this.tab = t.dataset.tab; $$('#garage-tabs .tab').forEach((x) => x.classList.toggle('on', x === t)); this.app.audio.ui('focus'); this.render(); }));
  }
  get save() { return this.app.save; }
  get carId() { return this.save.selected; }
  get car() { return CAR_BY_ID[this.carId]; }
  get cfg() { return this.save.owned[this.carId]; }

  open() {
    this.preview = null;
    this.app.layoutShowroom('garage');
    this.refreshModel();
    this.render();
  }

  refreshModel(cfg = this.cfg) {
    const rt = buildRuntime(this.car, clone(cfg));
    this.app.showroom.setCar(this.car, rt, cfg.paint, cfg.upgrades.aero | 0, cfg.upgrades);
  }

  render() {
    this.renderCars();
    this.renderStats();
    const focus = { perf: 'wide', tune: 'wheel', paint: 'front', tests: 'side', presets: 'wide', dna: 'rear' }[this.tab];
    this.app.showroom.focus(focus);
    const P = $('#garage-panel');
    P.innerHTML = '';
    this[{ perf: 'renderPerf', tune: 'renderTune', paint: 'renderPaint', tests: 'renderTests', presets: 'renderPresets', dna: 'renderDNA' }[this.tab]](P);
  }

  renderCars() {
    const el = $('#garage-cars');
    el.innerHTML = Object.keys(this.save.owned).map((id) => { const c = CAR_BY_ID[id], b = BRAND_BY_ID[c.brand]; return `<button data-id="${id}" class="${id === this.carId ? 'on' : ''}">${b ? symbolSvg(b.id, 18, b.colors.primary, false) : ''}<span><b>${esc(c.maker)} ${esc(c.name)}</b>${esc(c.category)}</span></button>`; }).join('');
    $$('button', el).forEach((b) => b.addEventListener('click', () => { this.save.selected = b.dataset.id; this.app.persist(); this.preview = null; this.refreshModel(); this.render(); }));
  }

  // painel lateral: classe, especialização, componentes, índices (com prévia)
  renderStats() {
    const el = $('#garage-stats');
    const car = this.car;
    const cur = measureCached(car, this.cfg);
    const pv = this.preview ? measureCached(car, this.preview) : null;
    const r = (pv || cur).r, m = (pv || cur).m;
    const rt = m.rt;
    el.innerHTML = `
      ${brandHead(car)}
      <div class="carname">${esc(car.maker)} ${esc(car.name)}<small>${esc(car.origin)} · ${car.year} · ${esc(car.category)}</small></div>
      <div class="row" style="margin:8px 0"><span class="badge cls cls-${clsKey(r.cls)}">${r.cls}</span><b class="num">PI ${r.PI}</b>${pv ? `<span class="badge warn">PRÉVIA</span>` : ''}</div>
      <div class="spec-pill"><span class="p">${esc(r.primary)}</span><span>${esc(r.secondary)}</span></div>
      <div class="kv">
        <span>Motor</span><b>${esc(rt.engine.layout)}</b>
        <span>Potência</span><b class="num">${Math.round(rt.stats.peakPower / 735.5)} cv @ ${Math.round(rt.stats.peakPowerRpm)}</b>
        <span>Torque</span><b class="num">${Math.round(rt.stats.peakTorque)} N·m</b>
        <span>Massa</span><b class="num">${Math.round(rt.mass)} kg</b>
        <span>Peso/potência</span><b class="num">${(rt.mass / (rt.stats.peakPower / 735.5)).toFixed(2)} kg/cv</b>
        <span>Tração</span><b>${car.drive}</b>
        <span>Câmbio</span><b>${esc(car.gearbox.type)}</b>
        <span>Pneus</span><b>${esc(COMPOUNDS[this.cfg.upgrades.tires]?.name || '')}</b>
      </div>
      <div class="group-title">Índices (medidos)</div>
      ${Object.entries(r.idx).map(([k, v]) => {
        const base = cur.r.idx[k];
        return `<div class="stat"><span>${IDX_LABELS[k]}</span><div class="bar"><i style="width:${Math.min(base, v)}%"></i>${pv && v !== base ? `<i class="prev" style="width:${Math.abs(v - base)}%;margin-left:${Math.min(base, v)}%;margin-top:-7px;background:${v > base ? 'var(--green)' : 'var(--red)'}"></i>` : ''}</div><b class="num">${v}</b></div>`;
      }).join('')}
      <p class="muted" style="font-size:11px">Índices derivados de testes físicos padronizados (0–100, final, frenagem 100–0, skidpad). Classe recalculada a cada modificação.</p>`;
  }

  // ---------- desempenho ----------
  renderPerf(P) {
    const car = this.car, cfg = this.cfg, pv = this.preview;
    const up = cfg.upgrades;
    let html = '';
    for (const [cat, U] of Object.entries(UPGRADES)) {
      if (cat === 'swap' && car.engine.electric) continue; // elétrico: sem troca de motor a combustão
      const inst = up[cat] | 0, pvl = pv ? pv.upgrades[cat] | 0 : inst;
      const ico = { swap: 'engine', engine: 'engine', turbo: 'turbo', transmission: 'gearbox', brakes: 'brakes', weight: 'weight', suspension: 'suspension', aero: 'aero', nitro: 'nitro' }[cat];
      html += `<div class="part"><h3><img class="pi" src="assets/icons/${ico}.png" alt=""><span class="pn">${esc(U.name)}</span><small class="muted">${esc(U.levels[inst].name)}</small></h3><div class="desc">${esc(U.desc)}</div><div class="lv">`;
      U.levels.forEach((L, i) => {
        const cls = i === inst ? 'inst' : i === pvl ? 'prev' : '';
        const price = partPrice(car, cat, i);
        const big = cat === 'swap' && L.size > bayOf(car.engine);
        html += `<button data-cat="${cat}" data-lv="${i}" class="${cls}" title="${esc((L.note || L.name) + (big ? ' — maior que o cofre: abre o capô e o motor fica aparente' : ''))}">${esc(L.name)}${big ? ' ⬆' : ''}<small>${i === inst ? 'instalado' : money(price)}${cat === 'swap' && L.cv ? ` · ${L.cv} cv${big ? ' · aparente' : ''}` : ''}</small></button>`;
      });
      html += '</div></div>';
    }
    // pneus e diferencial (seleção)
    html += `<div class="part"><h3><img class="pi" src="assets/icons/tires.png" alt=""><span class="pn">Pneus</span></h3><div class="desc">Composto define pico/queda da curva de força, janela térmica e desgaste.</div><div class="lv">`;
    for (const [id, c] of Object.entries(COMPOUNDS)) {
      const cls = id === up.tires ? 'inst' : pv && pv.upgrades.tires === id ? 'prev' : '';
      html += `<button data-tire="${id}" class="${cls}">${esc(c.name)}<small>${id === up.tires ? 'instalado' : money((TIRE_PRICES[id] || 0) * (car.price > 2e5 ? 3 : 1))}</small></button>`;
    }
    html += `</div><div class="lv">${[0, 1, 2, 3].map((w) => `<button data-tw="${w}" class="${w === (up.tireWidth | 0) ? 'inst' : pv && (pv.upgrades.tireWidth | 0) === w ? 'prev' : ''}">Largura +${w * 10} mm<small>${w === (up.tireWidth | 0) ? 'instalado' : money(w * 1500)}</small></button>`).join('')}</div></div>`;
    html += `<div class="part"><h3><img class="pi" src="assets/icons/diff.png" alt=""><span class="pn">Diferencial</span></h3><div class="desc">Aberto envia torque igual (roda leve patina); autoblocante transfere para a roda mais lenta; soldado trava o eixo.</div><div class="lv">`;
    for (const [id, d] of Object.entries(DIFFS)) {
      const cls = id === up.diff ? 'inst' : pv && pv.upgrades.diff === id ? 'prev' : '';
      html += `<button data-diff="${id}" class="${cls}">${esc(d.name)}<small>${id === up.diff ? 'instalado' : money(d.price)}</small></button>`;
    }
    html += `</div></div>`;
    if (pv) {
      const cost = this.previewCost();
      html += `<div class="preview-bar"><div class="row"><b>Prévia</b><span class="spacer"></span><span>Custo total: <b class="num">${money(cost)}</b></span></div>
        <div class="row"><button class="btn" id="pv-cancel">Cancelar</button><button class="btn" id="pv-test">Testar na pista</button><button class="btn primary" id="pv-install" ${cost > this.save.profile.credits ? 'disabled' : ''}>Instalar</button></div>
        ${cost > this.save.profile.credits ? '<div class="warnings"><div class="error">Saldo insuficiente. Corra para ganhar créditos ou ative o Sandbox nas configurações.</div></div>' : ''}</div>`;
    }
    P.innerHTML = html;
    const startPv = () => { if (!this.preview) this.preview = clone(cfg); return this.preview; };
    $$('[data-cat]', P).forEach((b) => b.addEventListener('click', () => { startPv().upgrades[b.dataset.cat] = +b.dataset.lv; this.onPreviewChanged(); }));
    $$('[data-tire]', P).forEach((b) => b.addEventListener('click', () => { startPv().upgrades.tires = b.dataset.tire; this.onPreviewChanged(); }));
    $$('[data-tw]', P).forEach((b) => b.addEventListener('click', () => { startPv().upgrades.tireWidth = +b.dataset.tw; this.onPreviewChanged(); }));
    $$('[data-diff]', P).forEach((b) => b.addEventListener('click', () => { startPv().upgrades.diff = b.dataset.diff; this.onPreviewChanged(); }));
    $('#pv-cancel', P)?.addEventListener('click', () => { this.preview = null; this.refreshModel(); this.render(); this.app.audio.ui('back'); });
    $('#pv-install', P)?.addEventListener('click', () => this.install());
    $('#pv-test', P)?.addEventListener('click', () => this.app.testDrive(this.car, this.preview, 'garage'));
  }

  onPreviewChanged() {
    const pv = this.preview;
    sanitizeTune(this.car, pv);
    // ajustes que dependem de kit: valores fora da nova faixa são trazidos para dentro
    this.app.audio.ui('focus');
    const P = $('#garage-panel');
    P.style.opacity = 0.6;
    setTimeout(() => { // medição física assíncrona (não bloqueia a interface no clique)
      // toda peça com efeito visual remonta o modelo na prévia (motor aparente, rodas, freios, carbono…)
      const vis = JSON.stringify(pv.upgrades); if (this._lastVis !== vis) { this._lastVis = vis; this.refreshModel(pv); }
      this.render(); P.style.opacity = 1;
    }, 16);
  }

  previewCost() {
    const car = this.car, cfg = this.cfg, pv = this.preview;
    if (!pv) return 0;
    let cost = 0;
    for (const cat of Object.keys(UPGRADES)) if ((pv.upgrades[cat] | 0) !== (cfg.upgrades[cat] | 0)) cost += partPrice(car, cat, pv.upgrades[cat] | 0);
    if (pv.upgrades.tires !== cfg.upgrades.tires) cost += (TIRE_PRICES[pv.upgrades.tires] || 0) * (car.price > 2e5 ? 3 : 1);
    if ((pv.upgrades.tireWidth | 0) !== (cfg.upgrades.tireWidth | 0)) cost += (pv.upgrades.tireWidth | 0) * 1500;
    if (pv.upgrades.diff !== cfg.upgrades.diff) cost += DIFFS[pv.upgrades.diff].price;
    if (this.save.settings.sandbox) cost = 0;
    return cost;
  }

  // instalação transacional: valida, calcula, aplica, salva; reverte integralmente em erro
  install() {
    const cost = this.previewCost();
    const s = this.save;
    if (cost > s.profile.credits) { toast('Saldo insuficiente', 'err'); this.app.audio.ui('error'); return; }
    const backupCfg = clone(this.cfg), backupCredits = s.profile.credits;
    try {
      const next = clone(this.preview);
      sanitizeTune(this.car, next);
      const rt = buildRuntime(this.car, clone(next)); // valida
      if (!isFinite(rt.mass) || rt.wheels.some((w) => !(w.travel > 0))) throw new Error('Configuração inválida');
      s.owned[this.carId] = next;
      s.profile.credits -= cost;
      if (!this.app.persist()) throw new Error('Falha ao salvar');
      this.preview = null;
      this.refreshModel();
      this.render();
      this.app.updateWallet();
      toast(`Instalado${cost ? ' · ' + money(cost) : ''}`, 'ok'); this.app.audio.ui('install');
    } catch (e) {
      s.owned[this.carId] = backupCfg; s.profile.credits = backupCredits;
      this.app.persist();
      toast('Instalação revertida: ' + e.message, 'err'); this.app.audio.ui('error');
    }
  }

  // ---------- ajustes ----------
  renderTune(P) {
    const car = this.car, cfg = this.cfg;
    const work = this.tuneWork || (this.tuneWork = clone(cfg.tune));
    const schema = tuneSchema(car, cfg);
    const groups = {};
    for (const p of schema) (groups[p.group] = groups[p.group] || []).push(p);
    P.innerHTML = `<div class="row"><button class="btn" id="t-undo" ${this.undo.length ? '' : 'disabled'}>Desfazer</button><button class="btn" id="t-reset">Restaurar padrão</button><button class="btn" id="t-test">Testar</button><button class="btn primary" id="t-apply">Aplicar</button></div>
      <div class="warnings" id="t-warn"></div><div id="t-derived" class="card" style="margin-top:8px"></div><div id="t-sliders"></div>`;
    const S = $('#t-sliders', P);
    const kit = cfg.upgrades.suspension | 0;
    for (const [g, ps] of Object.entries(groups)) {
      const h = document.createElement('div'); h.className = 'group-title'; h.textContent = g; S.appendChild(h);
      for (const p of ps) S.appendChild(slider(p, work[p.key], (v) => { work[p.key] = v; this.updateDerived(); }));
    }
    if (kit < 2) { const n = document.createElement('p'); n.className = 'muted'; n.style.fontSize = '12px'; n.textContent = 'Instale um kit Coilover/Drift/Rally/Pneumática em Desempenho para liberar molas, amortecedores e geometria completos.'; S.prepend(n); }
    this.updateDerived();
    $('#t-apply', P).addEventListener('click', () => {
      this.undo.push(clone(cfg.tune));
      cfg.tune = clone(work); sanitizeTune(car, cfg); this.app.persist();
      this.tuneWork = null; this.render(); toast('Ajustes aplicados', 'ok'); this.app.audio.ui('ok');
    });
    $('#t-undo', P).addEventListener('click', () => { if (!this.undo.length) return; cfg.tune = this.undo.pop(); this.app.persist(); this.tuneWork = null; this.render(); });
    $('#t-reset', P).addEventListener('click', () => { this.tuneWork = defaultTune(car, cfg); this.render(); });
    $('#t-test', P).addEventListener('click', () => { const c = clone(cfg); c.tune = clone(work); this.app.testDrive(car, c, 'garage'); });
  }

  updateDerived() {
    const car = this.car;
    const c = clone(this.cfg); c.tune = clone(this.tuneWork || c.tune);
    const rt = buildRuntime(car, c);
    const warn = buildWarnings(car, c);
    $('#t-warn').innerHTML = warn.map((w) => `<div class="${w.level}">${esc(w.text)}</div>`).join('');
    const wf = rt.wheels[0], wr = rt.wheels[2];
    const q200 = 0.5 * RHO_AIR * (200 / 3.6) ** 2;
    const DF = q200 * rt.aero.ClAf, DR = q200 * rt.aero.ClAr, D = q200 * rt.aero.CdA;
    const [ai, ao] = ackermannAngles(rt.steer.maxAngle, rt.wheelbase, rt.trackF);
    const ack = rt.steer.ackermann;
    const sagF = (wf.cStatic) * 1000, sagR = wr.cStatic * 1000;
    const mcF = rt.mass * car.weightFront / 2, mcR = rt.mass * (1 - car.weightFront) / 2;
    $('#t-derived').innerHTML = `<div class="kv">
      <span>Rigidez na roda D/T</span><b class="num">${(wf.k / 1000).toFixed(1)} / ${(wr.k / 1000).toFixed(1)} N/mm</b>
      <span>Mola (relação ${wf.motionRatio}/${wr.motionRatio})</span><b class="num">${(wf.k / wf.motionRatio ** 2 / 1000).toFixed(1)} / ${(wr.k / wr.motionRatio ** 2 / 1000).toFixed(1)} N/mm</b>
      <span>Amortec. compressão D/T</span><b class="num">${Math.round(wf.cBump)} / ${Math.round(wr.cBump)} N·s/m</b>
      <span>Amortec. retorno D/T</span><b class="num">${Math.round(wf.cReb)} / ${Math.round(wr.cReb)} N·s/m</b>
      <span>c crítico D/T</span><b class="num">${Math.round(criticalDamping(wf.k, mcF))} / ${Math.round(criticalDamping(wr.k, mcR))} N·s/m</b>
      <span>Afundamento estático D/T</span><b class="num">${sagF.toFixed(0)} / ${sagR.toFixed(0)} mm</b>
      <span>Curso total D/T</span><b class="num">${(wf.travel * 1000).toFixed(0)} / ${(wr.travel * 1000).toFixed(0)} mm</b>
      <span>Rodas no esterço máx. (int/ext)</span><b class="num">${((rt.steer.maxAngle + (ai - rt.steer.maxAngle) * ack) * 57.3).toFixed(1)}° / ${((rt.steer.maxAngle + (ao - rt.steer.maxAngle) * ack) * 57.3).toFixed(1)}°</b>
      <span>Carga aero a 200 km/h D/T</span><b class="num">${Math.round(DF)} / ${Math.round(DR)} N</b>
      <span>Balanço aero (dianteiro)</span><b class="num">${DF + DR > 1 ? (DF / (DF + DR) * 100).toFixed(0) + '%' : '—'}</b>
      <span>CdA · arrasto a 200 km/h</span><b class="num">${rt.aero.CdA.toFixed(3)} m² · ${Math.round(D)} N</b>
      <span>Massa · CG</span><b class="num">${Math.round(rt.mass)} kg · ${(rt.cgHeight * 1000).toFixed(0)} mm</b></div>
      <p class="muted" style="font-size:11px;margin:6px 0 0">Aerodinâmica é aproximação por coeficientes calibrados (não é CFD). Suspensão: raycast por roda; transferência de carga emerge do corpo rígido.</p>`;
  }

  // ---------- pintura ----------
  renderPaint(P) {
    const cfg = this.cfg, p = cfg.paint;
    const sw = ['#d9dde2', '#f2f4f6', '#111318', '#1d3f7a', '#1b3fb8', '#c51f2a', '#f2b705', '#ff6533', '#48e39b', '#0f5c3a', '#6d2bd9', '#00a6c7', '#8a8f96', '#3a1d10', '#ff3db8'];
    P.innerHTML = `
      <div class="group-title">Cor da carroceria</div>
      <div class="swatches" id="sw">${sw.map((c) => `<button data-c="${c}" style="background:${c}" class="${c === p.color ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input type="color" id="pc" value="${p.color}"><span class="muted">Personalizada (RGB/HSV)</span></div>
      <div class="opt"><label>Acabamento</label><div class="seg" id="fin">${[['solid', 'Sólida'], ['metallic', 'Metálica'], ['pearl', 'Perolizada'], ['matte', 'Fosca'], ['satin', 'Acetinada'], ['chrome', 'Cromada'], ['chameleon', 'Camaleão'], ['carbon', 'Carbono']].map(([k, n]) => `<button data-f="${k}" class="${p.finish === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      ${this.car.model.ornament ? `<label class="toggle"><span>Ornamento do capô (Kirin)</span><input type="checkbox" id="orn" ${p.ornament !== false ? 'checked' : ''}></label>` : ''}
      <div class="opt"><label>Faixas / pintura</label><div class="seg" id="str">${[...(this.car.model.livery ? [['livery', 'Original ' + this.car.maker]] : []), ['none', 'Nenhuma'], ['racing', 'Corrida'], ['turbo', 'Turbo'], ['ss', 'SS']].map(([k, n]) => `<button data-s="${k}" class="${p.stripe === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="row" style="margin-top:6px"><input type="color" id="stc" value="${p.stripeColor}"><span class="muted">Cor das faixas</span></div></div>
      <div class="opt"><label>Número de corrida</label><input type="number" id="num" min="0" max="999" value="${p.number || 0}"></div>
      <div class="opt"><label>Rodas</label><div class="row"><input type="color" id="rc" value="${p.rim}"><span class="muted">Cor das rodas</span><input type="color" id="cc" value="${p.caliper}"><span class="muted">Pinças</span></div>
        <div class="seg" id="rst" style="margin-top:6px">${[['', 'Original'], ['five', '5 raios'], ['yspoke', 'Y'], ['ten', '10 raios'], ['twelve', 'Fina'], ['six', 'Robusta'], ['slot', 'Fendas'], ['turbine', 'Turbina'], ['swirl', 'Redemoinho'], ['blade', 'Lâminas'], ['claw', 'Garra'], ['disc', 'Disco']].map(([k, n]) => `<button data-r="${k}" class="${(p.rimStyle || '') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="seg" id="rin" style="margin-top:6px">${[0, 1, 2].map((k) => `<button data-i="${k}" class="${(p.rimInch | 0) === k ? 'on' : ''}">Aro ${k ? '+' + k + '"' : 'original'}</button>`).join('')}</div>
        <span class="muted" style="font-size:12px">Aro maior = pneu de perfil mais baixo (estético).</span></div>
      <div class="opt"><label>Neon inferior</label><div class="seg" id="ug">${[['none', 'Desligado'], ['#00d9ff', 'Ciano'], ['#a878ff', 'Violeta'], ['#ff3db8', 'Rosa'], ['#48e39b', 'Verde']].map(([k, n]) => `<button data-u="${k}" class="${p.underglow === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="opt"><label>Película dos vidros</label><input type="range" id="tint" min="0" max="1" step="0.05" value="${p.tint ?? 0.55}" style="width:100%"></div>
      <p class="muted" style="font-size:12px">Pintura é estética: não altera física. Editor de envelopamento com camadas/importação de imagens: pendente (ver README).</p>`;
    const apply = () => { this.app.persist(); clearTimeout(this._pt); this._pt = setTimeout(() => this.refreshModel(), 120); };
    $$('#sw button', P).forEach((b) => b.addEventListener('click', () => { p.color = b.dataset.c; $('#pc', P).value = p.color; $$('#sw button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $('#pc', P).addEventListener('input', (e) => { p.color = e.target.value; apply(); });
    $('#orn', P)?.addEventListener('change', (e) => { p.ornament = e.target.checked; apply(); });
    $$('#fin button', P).forEach((b) => b.addEventListener('click', () => { p.finish = b.dataset.f; $$('#fin button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $$('#str button', P).forEach((b) => b.addEventListener('click', () => { p.stripe = b.dataset.s; $$('#str button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $$('#ug button', P).forEach((b) => b.addEventListener('click', () => { p.underglow = b.dataset.u; $$('#ug button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $('#stc', P).addEventListener('input', (e) => { p.stripeColor = e.target.value; apply(); });
    $('#rc', P).addEventListener('input', (e) => { p.rim = e.target.value; apply(); });
    $('#cc', P).addEventListener('input', (e) => { p.caliper = e.target.value; apply(); });
    $$('#rst button', P).forEach((b) => b.addEventListener('click', () => { p.rimStyle = b.dataset.r || undefined; $$('#rst button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $$('#rin button', P).forEach((b) => b.addEventListener('click', () => { p.rimInch = +b.dataset.i; $$('#rin button', P).forEach((x) => x.classList.toggle('on', x === b)); apply(); }));
    $('#num', P).addEventListener('change', (e) => { p.number = Math.max(0, Math.min(999, e.target.value | 0)); apply(); });
    $('#tint', P).addEventListener('input', (e) => { p.tint = +e.target.value; apply(); });
  }

  // ---------- dinamômetro / testes ----------
  renderTests(P) {
    const car = this.car, cfg = this.cfg;
    const rt = buildRuntime(car, clone(cfg));
    const rt0 = buildRuntime(car, newBuildConfig(car));
    const cur = measureCached(car, cfg).m, orig = measureCached(car, newBuildConfig(car)).m;
    P.innerHTML = `<div class="group-title">Dinamômetro (curva do motor)</div><canvas class="chart" id="dyno"></canvas>
      <div class="group-title">Testes medidos (mundo plano, 25 °C, pneus na temperatura ideal)</div>
      <table class="tbl"><tr><th>Teste</th><th class="r">Original</th><th class="r">Atual</th></tr>
      ${[['0–100 km/h', 't0_100', 's'], ['0–200 km/h', 't0_200', 's'], ['100–200 km/h', 't100_200', 's'], ['402 m', 'quarter', 's'], ['Velocidade final', 'top', 'km/h'], ['Frenagem 100–0', 'brake100', 'm'], ['Aceleração lateral', 'latG', 'g']].map(([n, k, u]) => {
        const f = (m) => { const v = k === 'quarter' ? m.quarter?.t : m[k]; return v == null ? '—' : v.toFixed(k === 'top' ? 0 : 2) + ' ' + u; };
        return `<tr><td>${n}</td><td class="r">${f(orig)}</td><td class="r">${f(cur)}</td></tr>`;
      }).join('')}</table>
      <p class="muted" style="font-size:11px">Valores obtidos rodando a própria simulação (120 Hz) — não são números de tabela.</p>`;
    const a = dynoCurve(rt), b = dynoCurve(rt0);
    requestAnimationFrame(() => lineChart($('#dyno', P), [
      { pts: b.map((p) => [p.rpm, p.torque]), color: 'rgba(0,217,255,.35)', dash: [5, 4], label: 'Torque orig.' },
      { pts: b.map((p) => [p.rpm, p.power / 735.5]), color: 'rgba(255,101,51,.35)', dash: [5, 4], axis: 'r' },
      { pts: a.map((p) => [p.rpm, p.torque]), color: '#00D9FF', label: 'Torque N·m' },
      { pts: a.map((p) => [p.rpm, p.power / 735.5]), color: '#FF6533', label: 'Potência cv', axis: 'r' },
      { pts: a.map((p) => [p.rpm, p.wheelPower / 735.5]), color: '#FFB547', label: 'Rodas cv', axis: 'r', dash: [2, 3] },
    ], { units: { l: 'N·m', r: 'cv' } }));
  }

  // ---------- presets ----------
  // aba DNA: identidade da fabricante, tecnologia, equipamentos do modelo, modo e medição antes/depois
  renderDNA(P) {
    const car = this.car, cfg = this.cfg, rt = buildRuntime(car, clone(cfg));
    P.innerHTML = dnaHTML(car, rt, true);
    const box = P.querySelector('.dna-measure');
    if (!box || rt.mode.unavailable) return;
    box.innerHTML = '<p class="muted">Medindo com o modo desligado e ligado…</p>';
    setTimeout(() => {
      const rows = [];
      for (const v0 of [60, 150]) {
        const r = measureMode(car, cfg, v0);
        if (!r) continue;
        const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)} %`;
        rows.push(`<span>Aceleração ${v0}→ (3 s)</span><b>${pct(r.acc)}</b>`);
        if (Math.abs(r.cl) > 0.005) rows.push(`<span>Apoio a ${v0} km/h</span><b>${pct(r.cl)}</b>`);
        if (Math.abs(r.cd) > 0.005) rows.push(`<span>Arrasto a ${v0} km/h</span><b>${pct(r.cd)}</b>`);
      }
      box.innerHTML = `<h4>Medido pela física (antes → depois)</h4><div class="kv">${rows.join('')}</div><p class="muted" style="font-size:11px">Ganho ≈ 0 quando o carro já está no limite de aderência: o modo não cria tração.</p>`;
    }, 30);
  }

  renderPresets(P) {
    const car = this.car, cfg = this.cfg, s = this.save;
    const mine = (s.presets[car.id] = s.presets[car.id] || []);
    const builtins = ['Rua', 'Drift', 'Circuito', 'Arrancada', 'Velocidade final', 'Rally'];
    P.innerHTML = `<div class="group-title">Presets de ajuste</div><p class="muted" style="font-size:12px">Ajustes são aplicados dentro das faixas permitidas pelas peças instaladas.</p>
      <div class="lv part" style="display:flex;flex-wrap:wrap;gap:6px">${builtins.map((b) => `<button class="btn" data-b="${b}">${b}</button>`).join('')}</div>
      <div class="group-title">Meus presets</div>
      <div id="mine">${mine.length ? mine.map((m, i) => `<div class="row part"><b>${esc(m.name)}</b><span class="spacer"></span><button class="btn" data-l="${i}">Carregar</button><button class="btn danger" data-d="${i}">×</button></div>`).join('') : '<p class="muted">Nenhum preset salvo.</p>'}</div>
      <div class="row"><input type="text" id="pname" placeholder="Nome do preset" maxlength="24"><button class="btn primary" id="psave">Salvar atual</button></div>
      <div class="row" style="margin-top:12px"><button class="btn danger" id="porig">Restaurar original (ajustes e pintura)</button></div>`;
    $$('[data-b]', P).forEach((b) => b.addEventListener('click', () => { cfg.tune = builtinPreset(car, cfg, b.dataset.b); sanitizeTune(car, cfg); this.app.persist(); this.tuneWork = null; toast(`Preset ${b.dataset.b} aplicado`, 'ok'); this.render(); }));
    $$('[data-l]', P).forEach((b) => b.addEventListener('click', () => { const m = mine[+b.dataset.l]; cfg.tune = clone(m.tune); cfg.paint = { ...cfg.paint, ...clone(m.paint) }; sanitizeTune(car, cfg); this.app.persist(); this.tuneWork = null; this.refreshModel(); toast('Preset carregado', 'ok'); this.render(); }));
    $$('[data-d]', P).forEach((b) => b.addEventListener('click', async () => { if (await confirmModal('Excluir preset', 'Excluir este preset?', 'Excluir', true)) { mine.splice(+b.dataset.d, 1); this.app.persist(); this.render(); } }));
    $('#psave', P).addEventListener('click', () => { const n = $('#pname', P).value.trim() || `Preset ${mine.length + 1}`; mine.push({ name: n, tune: clone(cfg.tune), paint: clone(cfg.paint) }); this.app.persist(); toast('Preset salvo', 'ok'); this.render(); });
    $('#porig', P).addEventListener('click', async () => {
      if (!(await confirmModal('Restaurar original', 'Ajustes e pintura voltam ao padrão de fábrica. Peças instaladas são mantidas.', 'Restaurar'))) return;
      const base = newBuildConfig(car); cfg.tune = defaultTune(car, cfg); cfg.paint = base.paint; this.app.persist(); this.tuneWork = null; this.refreshModel(); this.render();
    });
  }
}

// cabeçalho da fabricante: símbolo + nome na cor da marca
// bloco de DNA (concessionária: resumo; garagem: completo)
export function dnaHTML(car, rt, full = false) {
  const d = BRAND_DNA[car.brand], vd = VEHICLE_DNA[car.id] || {}, m = rt.mode, b = BRAND_BY_ID[car.brand];
  if (!d) return '';
  const st = m.unavailable ? `<span class="badge warn">Indisponível: ${esc(m.unavailable)}</span>` : '<span class="badge ok">Disponível</span>';
  const mode = `<div class="dna-mode" style="--bc:${b?.colors.primary || '#00d9ff'}"><img src="assets/icons/${m.icon || 'engine'}.png" alt=""><div><b>${esc(m.name)}</b>${m.variant ? `<small>${esc(m.variant)}</small>` : ''}<p>${esc(m.desc || '')}</p><small>${m.duration} s ativo · ${m.recovery} s de recarga · tecla M / botão MODO</small> ${st}</div></div>`;
  const pros = `<ul class="dna-pros">${d.strengths.map((x) => `<li>+ ${esc(x)}</li>`).join('')}<li class="neg">− ${esc(d.weakness)}</li></ul>`;
  if (!full) return `<div class="dna"><h4>DNA · ${esc(d.tech)}</h4><p class="muted">${esc(d.philosophy)}</p>${mode}${pros}</div>`;
  return `<div class="dna full"><h3>${symbolSvg(car.brand, 28, b?.colors.primary)} ${esc(b?.displayName || '')} · ${esc(d.tech)}</h3>
    <p>${esc(d.philosophy)}</p>${mode}
    <div class="kv"><span>Divisão esportiva</span><b>${esc(d.division)}</b><span>Família de motores</span><b>${esc(d.engines)}</b><span>Motor deste modelo</span><b>${esc(car.engine.layout)}</b>
    <span>Passiva de fábrica</span><b>${esc(d.passive)}</b><span>Tecnologia adaptativa</span><b>${esc(d.adaptive)}</b><span>Nitro</span><b>${esc(d.nitro.style)}</b><span>Assinatura sonora</span><b>${esc(d.audio)}</b>
    ${vd.armor ? `<span>Storm Armor</span><b>${esc(vd.armor)} (já incluída na massa)</b>` : ''}</div>
    <h4>Equipamentos do modelo</h4><div class="chips">${(vd.equipment || []).map((x) => `<span class="badge">${esc(x.replace(/_/g, ' '))}</span>`).join(' ')}</div>
    ${pros}<div class="dna-measure"></div>
    <p class="muted" style="font-size:11px">Propostas de design do guia; valores iniciais de balanceamento. O modo atua em parâmetros físicos (pressão, mapa de torque, diferencial, aerodinâmica) e não aumenta o atrito dos pneus.</p></div>`;
}

function brandHead(car) {
  const b = BRAND_BY_ID[car.brand];
  if (!b) return '';
  return `<div class="brand-head" style="--bc:${b.colors.primary}">${symbolSvg(b.id, 26, b.colors.primary)}<span>${esc(b.displayName)}</span><small>${esc(b.segment)}</small></div>`;
}

export function builtinPreset(car, cfg, name) {
  const t = defaultTune(car, cfg);
  const sc = tuneSchema(car, cfg); const R = Object.fromEntries(sc.map((p) => [p.key, p]));
  const set = (k, f) => { if (R[k]) t[k] = R[k].min + (R[k].max - R[k].min) * f; };
  if (name === 'Drift') {
    set('ackermann', 0); set('steerMax', 1); set('camberF', 0.45); set('camberR', 0.75); set('toeF', 0.4); set('toeR', 0.35);
    set('diffLock', 0.95); set('diffPreload', 0.6); set('pressR', 0.75); set('pressF', 0.4); set('arbR', 0.7); set('arbF', 0.3); set('brakeBias', 0.4); set('caster', 1);
  } else if (name === 'Circuito') {
    set('rideF', 0.35); set('rideR', 0.4); set('freqF', 0.55); set('freqR', 0.55); set('camberF', 0.4); set('camberR', 0.55); set('arbF', 0.45); set('arbR', 0.4); set('bump', 0.55); set('reb', 0.55); set('wingAngle', 0.6);
  } else if (name === 'Arrancada') {
    set('rideR', 0.7); set('freqR', 0.2); set('reb', 0.2); set('pressR', 0.15); set('diffLock', 0.9); set('finalDrive', 0.85); set('camberR', 0.85); set('wingAngle', 0);
  } else if (name === 'Velocidade final') {
    set('rideF', 0.3); set('rideR', 0.3); set('finalDrive', 0.12); set('wingAngle', 0.05); set('camberF', 0.75); set('camberR', 0.8); set('toeR', 0.4);
  } else if (name === 'Rally') {
    set('rideF', 1); set('rideR', 1); set('freqF', 0.15); set('freqR', 0.15); set('bump', 0.3); set('reb', 0.45); set('pressF', 0.35); set('pressR', 0.35);
  }
  return t;
}

// ---------- concessionária ----------
export class Dealer {
  constructor(app) {
    this.app = app; this.sel = CARS[0].id; this.brand = 'all';
    $('#btn-brands').addEventListener('click', () => this.showBrands());
  }
  // painel com as 18 fabricantes: símbolo oficial, segmento, personalidade, cores e modelos (jogáveis ou só propostos)
  showBrands() {
    const m = $('#modal'), body = $('#modal-body');
    body.classList.add('brands-modal');
    body.innerHTML = `<div class="row"><h2 style="margin:0">Fabricantes</h2><span class="spacer"></span><button class="btn" id="br-close">Fechar</button></div>
      <p class="muted" style="font-size:12px;margin:4px 0 10px">${BRANDS.length} fabricantes fictícias. Marcas sem carros no catálogo mostram apenas os modelos propostos no guia (ainda não jogáveis).</p>
      <div class="brand-grid">${BRANDS.map((b) => {
        const cars = CARS.filter((c) => c.brand === b.id);
        return `<button class="brand-card ${cars.length ? '' : 'soon'}" data-b="${b.id}" style="--bc:${b.colors.primary}" ${cars.length ? '' : 'aria-disabled="true"'}>
          ${symbolSvg(b.id, 64, b.colors.primary)}
          <b>${esc(b.displayName)}</b><small>${esc(b.segment)}</small><em>${esc(b.personality)}</em>${BRAND_DNA[b.id] ? `<span class="bc-tech">${esc(BRAND_DNA[b.id].tech)} · ${esc(BRAND_DNA[b.id].division)}</span>` : ''}
          <span class="bc-sw"><i style="background:${b.colors.primary}"></i><i style="background:${b.colors.secondary}"></i></span>
          <span class="bc-models">${cars.length ? cars.map((c) => esc(c.name)).join(' · ') + ` <span class="badge ok">${cars.length} no jogo</span>` : `<span class="badge warn">sem modelos ainda</span> ${esc((b.proposed || []).join(' · '))}`}</span>
        </button>`;
      }).join('')}</div>`;
    m.classList.remove('hidden');
    const close = () => { m.classList.add('hidden'); body.classList.remove('brands-modal'); $('#btn-brands').focus(); };
    $('#br-close').addEventListener('click', close);
    m.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    $$('.brand-card:not(.soon)', body).forEach((c) => c.addEventListener('click', () => { this.brand = c.dataset.b; const first = CARS.find((x) => x.brand === this.brand); if (first) this.sel = first.id; close(); this.render(true); }));
    setTimeout(() => $('#br-close').focus(), 30);
  }
  open() { this.render(true); }
  render(model) {
    const app = this.app, s = app.save;
    const car = CAR_BY_ID[this.sel], owned = !!s.owned[car.id];
    const cfg = newBuildConfig(car);
    const { m, r } = measureCached(car, cfg);
    if (model) app.showroom.setCar(car, buildRuntime(car, clone(cfg)), cfg.paint, 0), app.showroom.focus('wide');
    // filtros por fabricante (só marcas com carros no catálogo)
    const brands = BRANDS.filter((b) => CARS.some((c) => c.brand === b.id));
    $('#brand-filters').innerHTML = `<button class="chip ${this.brand === 'all' ? 'on' : ''}" data-b="all" role="tab" aria-selected="${this.brand === 'all'}">Todas</button>` +
      brands.map((b) => `<button class="chip brand-chip ${this.brand === b.id ? 'on' : ''}" data-b="${b.id}" role="tab" aria-selected="${this.brand === b.id}" style="--bc:${b.colors.primary}">${symbolSvg(b.id, 18, b.colors.primary, false)}<span>${esc(b.displayName)}</span></button>`).join('');
    $$('#brand-filters [data-b]').forEach((x) => x.addEventListener('click', () => {
      this.brand = x.dataset.b; app.audio.ui('focus');
      const first = CARS.find((c) => this.brand === 'all' || c.brand === this.brand); if (first && this.brand !== 'all' && CAR_BY_ID[this.sel].brand !== this.brand) this.sel = first.id;
      this.render(true);
    }));
    const list = CARS.filter((c) => this.brand === 'all' || c.brand === this.brand);
    $('#dealer-list').innerHTML = list.map((c) => { const b = BRAND_BY_ID[c.brand]; return `<button data-id="${c.id}" class="${c.id === this.sel ? 'on' : ''} ${s.owned[c.id] ? '' : 'locked'}">${b ? symbolSvg(b.id, 18, b.colors.primary, false) : ''}<span><b>${esc(c.maker)} ${esc(c.name)}</b>${s.owned[c.id] ? 'Na garagem' : money(c.price)}</span></button>`; }).join('');
    $$('#dealer-list button').forEach((b) => b.addEventListener('click', () => { this.sel = b.dataset.id; this.render(true); app.audio.ui('focus'); }));
    $('#dealer-info').innerHTML = `${brandHead(car)}<div class="carname">${esc(car.maker)} ${esc(car.name)}<small>${esc(car.origin)} · ${car.year} · ${esc(car.category)}</small></div>
      <p>${esc(car.blurb)}</p>
      <div class="row"><span class="badge cls cls-${clsKey(r.cls)}">${r.cls}</span><b>PI ${r.PI}</b>${car.rarity ? `<span class="badge legend">${esc(car.rarity)}</span>` : ''}${car.generation ? `<span class="badge">${esc(car.generation)}</span>` : ''}</div>
      <div class="spec-pill"><span class="p">${esc(r.primary)}</span><span>${esc(r.secondary)}</span></div>
      <div class="kv"><span>Projeto</span><b>${esc(car.project)}</b><span>Motor</span><b>${esc(car.engine.layout)}</b><span>Potência</span><b>${Math.round(m.stats.peakPower / 735.5)} cv</b><span>Massa</span><b>${car.mass} kg</b><span>Tração</span><b>${car.drive}</b>
      <span>Entre-eixos</span><b>${car.dims.wheelbase.toFixed(3)} m</b><span>Bitola D/T</span><b>${car.dims.trackF.toFixed(2)} / ${car.dims.trackR.toFixed(2)} m</b><span>Distribuição</span><b>${Math.round(car.weightFront * 100)}/${Math.round(100 - car.weightFront * 100)}</b>
      <span>Cd · A</span><b>${car.aero.Cd} · ${car.aero.A} m²</b><span>0–100 (medido)</span><b>${m.t0_100?.toFixed(2)} s</b><span>Final (medida)</span><b>${Math.round(m.top)} km/h</b></div>
      ${dnaHTML(car, buildRuntime(car, clone(cfg)))}`;
    $('#dealer-actions').innerHTML = `<h2>${owned ? 'Na sua garagem' : money(car.price)}</h2>
      ${Object.entries(r.idx).map(([k, v]) => `<div class="stat"><span>${IDX_LABELS[k]}</span><div class="bar"><i style="width:${v}%"></i></div><b class="num">${v}</b></div>`).join('')}
      <button class="btn wide" id="d-test">Test drive</button>
      ${owned ? `<button class="btn primary wide" id="d-go">Ir para garagem</button>` : `<button class="btn primary wide" id="d-buy" ${(car.price > s.profile.credits && !s.settings.sandbox) ? 'disabled' : ''}>Comprar</button>${car.price > s.profile.credits && !s.settings.sandbox ? `<p class="muted">Faltam ${money(car.price - s.profile.credits)}.</p>` : ''}`}`;
    $('#d-test')?.addEventListener('click', () => app.testDrive(car, cfg, 'dealer'));
    $('#d-go')?.addEventListener('click', () => { s.selected = car.id; app.persist(); app.go('garage'); });
    $('#d-buy')?.addEventListener('click', async () => {
      const price = s.settings.sandbox ? 0 : car.price;
      if (!(await confirmModal('Confirmar compra', `Comprar <b>${esc(car.maker)} ${esc(car.name)}</b> por <b>${money(price)}</b>?`, 'Comprar'))) return;
      if (price > s.profile.credits) { toast('Saldo insuficiente', 'err'); return; }
      s.profile.credits -= price; s.owned[car.id] = newBuildConfig(car); s.selected = car.id;
      app.persist(); app.updateWallet(); app.audio.ui('record'); toast('Carro adicionado à garagem!', 'ok'); this.render(false);
    });
  }
}
