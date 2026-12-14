// Teste de ponta a ponta no navegador (Playwright + Chromium).
// Rodar: npm run test:browser   (sobe o servidor local na porta 8091)
// Verifica: presets, determinismo do scrub, propriedade alterando a imagem,
// salvar/abrir, arquivo inválido, camadas, memória ao trocar entre todos os efeitos e layout de celular.
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const fsx = require('fs');
const server = spawn(process.execPath, [path.join(__dirname, '../tools/serve.mjs')], { env: { ...process.env, PORT: '8091' }, stdio: 'ignore' });
process.on('exit', () => server.kill());
const OUT = fsx.mkdtempSync(path.join(os.tmpdir(), 'forja-e2e-')) + '/';
const { chromium, devices } = require('playwright');
const dir = OUT;
const res = {};
(async () => {
  await new Promise(r => setTimeout(r, 600));
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.goto('http://localhost:8091/');
  await p.waitForTimeout(1500);
  const shots = {};
  for (const id of ['raios','aura','particulas']) {
    await p.click(`[data-preset="${id}"]`);
    await p.evaluate(() => { forja.pause(); forja.player.seek(2.0); });
    await p.waitForTimeout(400);
    await p.screenshot({ path: dir + 'e2e-' + id + '.png' });
  }
  // determinismo do scrub
  res.determinism = await p.evaluate(() => {
    const P = forja.player; P.pause();
    const snap = () => [...P.instances.values()].filter(e => e.type === 'particles').map(e => Array.from(e.inst.sim.pos.slice(0, e.inst.sim.count * 3)).map(v => v.toFixed(5)).join(',')).join('|');
    P.seek(3.0); const a = snap();
    P.seek(0.5); P.seek(4.2); P.seek(3.0); const b = snap();
    return { equal: a === b, length: a.length };
  });
  // propriedade -> resultado visível (mesmo instante, cor diferente)
  const vp = await p.$('#viewport');
  const before = await vp.screenshot();
  await p.evaluate(() => { const l = forja.state.project.layers[0]; forja.state.select(l.id); });
  await p.waitForTimeout(200);
  const color = await p.$('#props input[type=color]');
  await color.evaluate(el => { el.value = '#ff2a2a'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(300);
  const after = await vp.screenshot();
  res.propertyChangesImage = !before.equals(after);
  res.projectColorAfter = await p.evaluate(() => forja.state.project.layers[0].params.color);
  await p.screenshot({ path: dir + 'e2e-color.png' });
  // salvar -> abrir
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btnSave')]);
  const saved = dir + 'saved.forja.json';
  await dl.saveAs(saved);
  res.savedName = dl.suggestedFilename();
  await p.click('[data-preset="raios"]');
  await p.waitForTimeout(300);
  await p.setInputFiles('#fileInput', saved);
  await p.waitForTimeout(600);
  res.reopened = await p.evaluate(() => ({ name: forja.state.project.name, layers: forja.state.project.layers.length, color: forja.state.project.layers[0].params.color, playing: forja.player.playing }));
  // arquivo inválido
  fsx.writeFileSync(dir + 'bad.json', '{"foo": 1');
  await p.setInputFiles('#fileInput', dir + 'bad.json');
  await p.waitForTimeout(300);
  res.badFileToast = await p.evaluate(() => [...document.querySelectorAll('.toast.error')].map(t => t.textContent).pop());
  // camadas: adicionar, ocultar, excluir
  await p.click('#btnAddLayer'); await p.click('#addLayerMenu [data-type="lightning"]');
  const n1 = await p.evaluate(() => forja.state.project.layers.length);
  await p.click('#layerList .layer-item.selected [data-act="vis"]');
  const hidden = await p.evaluate(() => forja.state.selected.visible);
  await p.click('#layerList .layer-item.selected [data-act="del"]'); await p.click('.modal .primary');
  const n2 = await p.evaluate(() => forja.state.project.layers.length);
  res.layers = { afterAdd: n1, hiddenVisibleFlag: hidden, afterDelete: n2 };
  // animação do manequim: a mão se move, o rastro é determinístico no scrub e o seletor muda o projeto
  await p.evaluate(() => { forja.state.dirty = false; });
  await p.click('[data-preset="giro"]'); await p.waitForTimeout(300);
  res.animation = await p.evaluate(() => {
    const P = forja.player; P.pause();
    const hand = t => { P.seek(t); P.render(); return forja.viewport.mannequin.anchorWorld('maoD', [0, 0, 0]).map(v => v.toFixed(4)).join(','); };
    const trail = () => [...P.instances.values()].filter(e => e.type === 'trail').map(e => Array.from(e.inst.ribbon.position.slice(0, e.inst.ribbon.points * 6)).map(v => v.toFixed(4)).join(',')).join('|');
    const h1 = hand(0.1), h2 = hand(0.6);
    P.seek(1.3); P.render(); const a = trail();
    P.seek(0.2); P.seek(1.9); P.seek(1.3); P.render(); const b = trail();
    return { anim: forja.state.project.animation, handMoves: h1 !== h2, trailDeterministic: a === b && a.length > 100 };
  });
  await p.selectOption('#animSelect', 'soco'); await p.waitForTimeout(200);
  res.animation.selected = await p.evaluate(() => forja.state.project.animation);
  // animações do jogo aplicadas ao manequim: conjunto → golpe, mão se move, scrub determinístico
  await p.selectOption('#animSet', 'cavalo:humano'); await p.waitForTimeout(150);
  res.gameAnim = { idleAfterSet: await p.evaluate(() => forja.state.project.animation) };
  await p.selectOption('#animSelect', 'jogo:cavalo:humano:A1'); await p.waitForTimeout(200);
  Object.assign(res.gameAnim, await p.evaluate(() => {
    const P = forja.player; P.pause();
    const hand = t => { P.seek(t); P.render(); return forja.viewport.mannequin.anchorWorld('maoE', [0, 0, 0]).map(v => v.toFixed(4)).join(','); };
    const h0 = hand(0), hHit = hand(0.2), again = (hand(0.35), hand(0.2));
    // efeitos da habilidade: aparecem no contato, repetem igual no scrub e somem ao desligar
    const fx = () => forja.viewport.gameFx.fx, fxSnap = () => fx().add.n + ':' + Array.from(fx().add.P.slice(0, fx().add.n * 3)).map(v => v.toFixed(4)).join(',');
    P.invalidate(); P.seek(0.3); const f1 = fxSnap(); P.seek(0.05); P.seek(0.3); const f2 = fxSnap();
    forja.state.setProjectField('gameFx', false); forja.syncEngine(); P.seek(0.3); const offN = fx().add.n + fx().meshes.filter(m => m.busy).length;
    forja.state.setProjectField('gameFx', true); forja.syncEngine(); P.seek(0.3);
    return { fxParticles: fx().add.n, fxDeterministic: f1 === f2, fxOff: offN,
      anim: forja.state.project.animation, duration: forja.state.project.duration, handMoves: h0 !== hHit, deterministic: hHit === again,
      marks: document.querySelectorAll('#tlRuler .tl-ev').length, optgroups: document.querySelectorAll('#animSelect optgroup').length };
  }));
  // golpes como efeitos separados na biblioteca
  await p.evaluate(() => { forja.state.dirty = false; });
  await p.click('[data-cat="tigre"]'); await p.waitForTimeout(100);
  res.gameAnim.libTigre = await p.$$eval('#libList .lib-item', l => l.length);
  await p.click('[data-preset="jogo-tigre-humano-S1"]'); await p.waitForTimeout(300);
  Object.assign(res.gameAnim, await p.evaluate(() => { const P = forja.player; P.pause(); let peak = 0; for (let k = 1; k <= 10; k++) { P.seek(P.duration * k / 10); peak = Math.max(peak, forja.viewport.gameFx.liveCount); }
    return { presetAnim: forja.state.project.animation, presetLayers: forja.state.project.layers.length, presetFx: peak }; }));
  await p.click('[data-cat="todos"]'); await p.waitForTimeout(100);
  await p.selectOption('#animSet', 'forja'); await p.waitForTimeout(150);
  res.gameAnim.backToOwn = await p.evaluate(() => forja.state.project.animation);
  // memória ao trocar efeitos
  await p.evaluate(() => { forja.state.dirty = false; });
  const memA = await p.evaluate(async () => { const { PRESETS } = await import('/assets/presets/presets.js'); const av = PRESETS.filter(x => x.available); for (let i = 0; i < 70; i++) { forja.loadPreset(av[i % av.length], { silent: true }); await new Promise(r => requestAnimationFrame(r)); await new Promise(r => requestAnimationFrame(r)); } await new Promise(r => setTimeout(r, 300)); return forja.viewport.memoryInfo(); });
  const memB = await p.evaluate(async () => { const { PRESETS } = await import('/assets/presets/presets.js'); const av = PRESETS.filter(x => x.available); for (let i = 0; i < 70; i++) { forja.loadPreset(av[i % av.length], { silent: true }); await new Promise(r => requestAnimationFrame(r)); await new Promise(r => requestAnimationFrame(r)); } await new Promise(r => setTimeout(r, 300)); return forja.viewport.memoryInfo(); });
  res.memory = { afterWarmup: memA, after70MoreSwitches: memB };
  res.drawCalls = await p.evaluate(() => forja.viewport.stats.calls);
  // fundo claro
  await p.click('#vpBackground'); await p.waitForTimeout(300);
  await p.screenshot({ path: dir + 'e2e-light.png' });
  await p.click('#vpBackground');
  // sem layers (novo)
  await p.click('#btnNew'); await p.waitForTimeout(300);
  res.newEmpty = await p.evaluate(() => ({ layers: forja.state.project.layers.length, emptyHint: !document.getElementById('vpEmpty').hidden }));
  res.errors = errs;
  // celular deitado
  const m = await b.newContext({ ...devices['Pixel 7 landscape'] });
  const mp = await m.newPage();
  const merrs = [];
  mp.on('pageerror', e => merrs.push(e.message));
  await mp.goto('http://localhost:8091/'); await mp.waitForTimeout(1500);
  await mp.screenshot({ path: dir + 'm-main.png' });
  await mp.tap('#btnLeftDrawer'); await mp.waitForTimeout(400);
  await mp.screenshot({ path: dir + 'm-left.png' });
  await mp.tap('[data-preset="aura"]'); await mp.waitForTimeout(600);
  await mp.tap('#btnRightDrawer'); await mp.waitForTimeout(400);
  await mp.screenshot({ path: dir + 'm-right.png' });
  res.mobile = { errors: merrs, settings: await mp.evaluate(() => forja.viewport.settings) };
  console.log(JSON.stringify(res, null, 1));
  await b.close();
  const fails = [];
  if (!res.determinism.equal) fails.push('scrub não determinístico');
  if (!res.propertyChangesImage) fails.push('alterar propriedade não mudou a imagem');
  if (res.reopened.color !== '#ff2a2a') fails.push('salvar/abrir perdeu dados');
  if (!res.badFileToast) fails.push('arquivo inválido sem mensagem');
  if (res.layers.afterAdd !== 3 || res.layers.afterDelete !== 2 || res.layers.hiddenVisibleFlag !== false) fails.push('camadas');
  if (res.memory.after70MoreSwitches.geometries > res.memory.afterWarmup.geometries || res.memory.after70MoreSwitches.textures > res.memory.afterWarmup.textures || res.memory.after70MoreSwitches.programs > res.memory.afterWarmup.programs) fails.push('memória cresceu ao trocar efeitos');
  if (res.animation.anim !== 'girar' || !res.animation.handMoves || !res.animation.trailDeterministic || res.animation.selected !== 'soco') fails.push('animação do manequim');
  const g = res.gameAnim;
  if (g.idleAfterSet !== 'jogo:cavalo:humano:idle' || g.anim !== 'jogo:cavalo:humano:A1' || !g.handMoves || !g.deterministic || g.marks < 1 || g.optgroups < 5 || g.duration < 1 || g.backToOwn !== 'parado' || !(g.fxParticles > 0) || !g.fxDeterministic || g.fxOff !== 0 || g.libTigre < 40 || g.presetAnim !== 'jogo:tigre:humano:S1' || g.presetLayers !== 0 || !(g.presetFx > 0)) fails.push('animações do jogo');
  if (res.errors.length || res.mobile.errors.length) fails.push('erros no console');
  console.log(fails.length ? 'FALHOU: ' + fails.join('; ') : 'OK — capturas em ' + OUT);
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
