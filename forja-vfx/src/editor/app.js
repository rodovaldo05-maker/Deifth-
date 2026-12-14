// Controlador do editor: liga estado, painéis, viewport e arquivos.

import { icon } from './icons.js';
import { EditorState } from './state.js';
import { PropertiesPanel } from './properties.js';
import { Timeline } from './timeline.js';
import { toast, confirmDialog } from './feedback.js';
import { LAYER_TYPES } from '../engine/layer-types.js';
import { Viewport } from '../engine/viewport.js';
import { bindAnimPicker, gameAnimInfo, gameAnimExists } from './anim-picker.js';
import { isGameAnim } from '../engine/game-anim-ids.js';
import { validateProject, serializeProject, fileNameFor, createProject } from '../io/project.js';
import { PRESETS, CATEGORIES } from '../../assets/presets/presets.js';
import { gameLibrary, findGamePreset, GAME_CHARS } from './game-presets.js';

const $ = id => document.getElementById(id);

export class EditorApp {
  constructor() {
    document.querySelectorAll('[data-icon]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)));
    this.state = new EditorState();
    this.category = 'todos';
    this.query = '';

    try {
      this.viewport = new Viewport($('viewport'), {
        onContextLost: () => toast('O contexto WebGL foi perdido (memória de vídeo ou aba em segundo plano). Tentando restaurar…', 'error', 6000),
        onContextRestored: () => { this.syncEngine(); toast('Viewport restaurado.', 'ok'); },
      });
    } catch (err) {
      $('fatal').hidden = false;
      $('fatalText').textContent = 'Este aparelho/navegador não ofereceu WebGL 2, necessário para o editor. Detalhe: ' + (err?.message || err);
      throw err;
    }
    this.player = this.viewport.player;
    // pede o serviço de downloads cedo (só existe na página do claude.ai)
    if (window.claude?.use) this.downloadsP = window.claude.use('downloads').catch(() => null);

    this.props = new PropertiesPanel($('props'), this.state);
    this.timeline = new Timeline(this.state, this.player, { onScrubStart: () => this.pause() });

    this.state.addEventListener('change', e => this.onStateChange(e.detail.kind));
    this.bindTopbar();
    this.bindLibrary();
    this.bindLayers();
    this.bindViewportTools();
    this.bindTransport();
    this.bindSettings();
    this.bindDrawers();
    this.bindKeys();

    this.viewport.frameCamera();
    this.loadPreset(PRESETS.find(p => p.id === 'raios'), { silent: true });
    this.play();
    this.startLoop();
  }

  // ---------- estado → motor ----------
  onStateChange(kind) {
    this.engineDirty = true; // aplicado uma vez por quadro
    if (kind !== 'params') { this.renderLayers(); }
    if (kind === 'load') {
      this.renderLibrary();
      const a = this.state.project.animation;
      if (isGameAnim(a) && !gameAnimExists(a)) {
        this.state.project.animation = a.replace(/:[^:]+$/, ':idle');
        toast(`A animação “${a}” não existe nesta versão; usando a de espera do mesmo personagem.`, 'error', 5000);
      }
    }
    $('projectName').value = this.state.project.name;
    $('dirtyDot').hidden = !this.state.dirty;
    const pj = this.state.project;
    $('vpEmpty').hidden = pj.layers.length > 0 || (isGameAnim(pj.animation) && pj.gameFx !== false);
    $('btnLoop').setAttribute('aria-pressed', String(this.state.project.loop));
    this.syncAnimPicker?.();
  }

  syncEngine() {
    this.engineDirty = false;
    this.player.setDefinition(this.state.project);
  }

  // ---------- reprodução ----------
  play() { this.player.play(); this.updateTransport(); }
  pause() { this.player.pause(); this.updateTransport(); }
  restart() { this.player.restart(); this.updateTransport(); }
  updateTransport() {
    $('btnPlay').classList.toggle('primary', !this.player.playing);
    $('btnPause').classList.toggle('primary', this.player.playing);
  }

  startLoop() {
    let last = performance.now();
    let hintTimer = 0;
    const tick = now => {
      requestAnimationFrame(tick);
      // passo limitado: depois de travadas ou troca de aba não dá "saltos"
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (document.hidden) return;
      if (this.engineDirty) this.syncEngine();
      const wasPlaying = this.player.playing;
      this.viewport.frame(dt);
      if (wasPlaying !== this.player.playing) this.updateTransport();
      this.timeline.update();
      hintTimer += dt;
      if (hintTimer > 0.25) { hintTimer = 0; this.renderStats(); }
    };
    requestAnimationFrame(tick);
    // pausa a simulação com a aba inativa (o rAF já para; isto evita retomar com tempo acumulado)
    document.addEventListener('visibilitychange', () => { last = performance.now(); });
    setTimeout(() => { $('vpHint').style.opacity = '0'; }, 7000);
  }

  renderStats() {
    const s = this.viewport.stats;
    const budget = this.viewport.settings.particleBudget || 2000;
    const over = s.particles > budget ? ' ⚠' : '';
    $('vpStats').innerHTML = `FPS <b>${s.fps}</b>  ·  quadro <b>${s.frameMs.toFixed(1)}</b> ms\nPartículas <b>${s.particles}</b>${over}  ·  Draw calls <b>${s.calls}</b>`;
  }

  // ---------- barra superior ----------
  bindTopbar() {
    $('projectName').addEventListener('change', e => this.state.setProjectField('name', e.target.value));
    $('btnNew').addEventListener('click', async () => {
      if (!(await this.confirmDiscard())) return;
      this.state.load(createProject());
      this.player.seek(0);
      this.renderLibrary();
      toast('Novo efeito vazio. Use “+ Camada” ou escolha um preset.');
    });
    $('btnSave').addEventListener('click', () => this.saveFile());
    $('btnOpen').addEventListener('click', async () => {
      if (!(await this.confirmDiscard())) return;
      $('fileInput').value = '';
      $('fileInput').click();
    });
    $('fileInput').addEventListener('change', e => this.openFile(e.target.files[0]));
    $('btnExport').addEventListener('click', () => toast('Exportação com runtime ainda não implementada (Etapa 4).'));
  }

  async confirmDiscard() {
    if (!this.state.dirty) return true;
    return confirmDialog({
      title: 'Descartar alterações?',
      text: 'O efeito atual tem alterações que não foram salvas em arquivo. Elas serão perdidas.',
      ok: 'Descartar', cancel: 'Voltar',
    });
  }

  async saveFile() {
    const p = this.state.project;
    // Dentro da página do claude.ai o download direto é bloqueado: usa o
    // serviço de downloads da plataforma (o usuário confirma o arquivo).
    if (window.claude?.use) {
      this.downloadsP ||= window.claude.use('downloads').catch(() => null);
      const dl = await this.downloadsP;
      if (!dl) { toast('Salvar não está disponível nesta visualização. Abra o arquivo standalone para salvar.', 'error', 6000); return; }
      try {
        await dl.save({ filename: fileNameFor(p), data: serializeProject(p) });
        this.state.dirty = false;
        $('dirtyDot').hidden = true;
        toast(`Arquivo “${fileNameFor(p)}” salvo.`, 'ok');
      } catch (err) {
        const msg = { declined: 'Salvamento cancelado.', rate_limited: 'Aguarde um instante e tente de novo.', host_unavailable: 'Este app não consegue salvar arquivos; abra a página no navegador.' }[err?.code];
        toast(msg || 'Não foi possível salvar: ' + (err?.message || err), err?.code === 'declined' ? '' : 'error', 6000);
      }
      return;
    }
    const blob = new Blob([serializeProject(p)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileNameFor(p);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.state.dirty = false;
    $('dirtyDot').hidden = true;
    toast(`Arquivo “${a.download}” gerado. Guarde-o como backup do efeito.`, 'ok');
  }

  async openFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('Arquivo grande demais (limite de 2 MB).', 'error'); return; }
    let text;
    try { text = await file.text(); } catch (e) { toast('Não foi possível ler o arquivo: ' + e.message, 'error'); return; }
    const res = validateProject(text);
    if (!res.ok) { toast('Não foi possível abrir: ' + res.errors.join(' '), 'error', 7000); return; }
    this.state.load(res.project);
    this.player.seek(0);
    this.play();
    this.renderLibrary();
    toast(`“${res.project.name}” aberto com ${res.project.layers.length} camada(s).`, 'ok');
    if (res.warnings.length) toast('Avisos: ' + res.warnings.slice(0, 4).join(' ') + (res.warnings.length > 4 ? ' …' : ''), '', 7000);
  }

  // ---------- biblioteca ----------
  bindLibrary() {
    const cats = $('libCategories');
    for (const [id, label] of [...CATEGORIES, ...GAME_CHARS]) {
      const b = document.createElement('button');
      b.className = 'chip'; b.role = 'tab'; b.dataset.cat = id; b.textContent = label;
      b.setAttribute('aria-selected', String(id === this.category));
      cats.appendChild(b);
    }
    cats.addEventListener('click', e => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      this.category = b.dataset.cat;
      cats.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-selected', String(c === b)));
      this.renderLibrary();
    });
    $('libSearch').addEventListener('input', e => { this.query = e.target.value; this.renderLibrary(); });
    $('libList').addEventListener('click', async e => {
      const b = e.target.closest('[data-preset]');
      if (!b || b.disabled) return;
      const preset = PRESETS.find(p => p.id === b.dataset.preset) || findGamePreset(b.dataset.preset);
      if (!(await this.confirmDiscard())) return;
      this.loadPreset(preset);
      this.closeDrawers();
    });
    this.renderLibrary();
  }

  renderLibrary() {
    const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(this.query.trim());
    const list = $('libList');
    list.innerHTML = '';
    const words = q.split(/\s+/).filter(Boolean);
    const match = p => { const t = norm(p.name + ' ' + (p.tag || '') + ' ' + p.description); return words.every(w => t.includes(w)); };
    const isGameCat = GAME_CHARS.some(([c]) => c === this.category);
    // efeitos do Forja primeiro; depois os golpes do jogo, em seções por personagem, forma e tipo
    const sections = [];
    if (!isGameCat) sections.push({ title: null, items: PRESETS.filter(p => (this.category === 'todos' || p.category === this.category) && match(p)) });
    if (this.category === 'todos' || isGameCat) {
      for (const s of gameLibrary()) {
        if (isGameCat && s.char !== this.category) continue;
        const items = s.items.filter(match);
        if (items.length) sections.push({ title: s.title, items });
      }
    }
    let count = 0;
    for (const sec of sections) {
      if (!sec.items.length) continue;
      if (sec.title) {
        const h = document.createElement('li');
        h.className = 'lib-head';
        h.textContent = sec.title;
        list.appendChild(h);
      }
      for (const p of sec.items) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.className = 'lib-item' + (p.id === this.state.presetId ? ' active' : '');
        b.dataset.preset = p.id;
        b.disabled = !p.available;
        b.title = p.available ? p.description : `${p.description} — ainda não implementado (Etapa ${p.stage}).`;
        const tag = p.available ? (p.tag ? `<span class="tag key">${p.tag}</span>` : '') : `<span class="tag">Etapa ${p.stage}</span>`;
        b.innerHTML = icon(p.icon) + '<span></span>' + tag;
        b.querySelector('span').textContent = p.name;
        li.appendChild(b);
        list.appendChild(li);
        count++;
      }
    }
    if (!count) list.innerHTML = '<li class="lib-empty">Nenhum efeito encontrado.</li>';
  }

  loadPreset(preset, { silent = false } = {}) {
    this.state.load(preset.build(), { presetId: preset.id });
    const view = preset.view || 'frente';
    if (view !== this.viewport.view) this.viewport.frameCamera(view);
    this.syncEngine();
    this.player.seek(0);
    this.play();
    this.renderLibrary();
    if (!silent) toast(preset.game ? `Golpe “${preset.name}” carregado: animação e efeitos do jogo. Camadas do Forja podem ser somadas por cima.` : `Preset “${preset.name}” carregado como cópia editável.`);
  }

  // ---------- camadas ----------
  bindLayers() {
    const menu = $('addLayerMenu'), btn = $('btnAddLayer');
    for (const [type, def] of Object.entries(LAYER_TYPES)) {
      const b = document.createElement('button');
      b.dataset.type = type;
      b.innerHTML = icon(def.icon) + `<span>${def.label}</span>`;
      menu.appendChild(b);
    }
    const setMenu = open => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', e => { e.stopPropagation(); setMenu(menu.hidden); });
    menu.addEventListener('click', e => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      setMenu(false);
      const l = this.state.addLayer(b.dataset.type);
      if (!l) toast('Limite de 32 camadas atingido.', 'error');
      else if (!this.player.playing) this.play();
    });
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) setMenu(false); });

    $('layerList').addEventListener('click', e => {
      const item = e.target.closest('[data-id]');
      if (!item) return;
      const id = item.dataset.id;
      const action = e.target.closest('[data-act]')?.dataset.act;
      const layer = this.state.project.layers.find(l => l.id === id);
      if (action === 'vis') this.state.setLayerField(id, 'visible', layer.visible === false);
      else if (action === 'del') {
        confirmDialog({ title: 'Excluir camada?', text: `A camada “${layer.name}” será removida do efeito.`, ok: 'Excluir' })
          .then(ok => { if (ok) this.state.removeLayer(id); });
      } else this.state.select(this.state.selectedId === id ? null : id);
    });
    this.renderLayers();
  }

  renderLayers() {
    const list = $('layerList');
    list.innerHTML = '';
    const layers = this.state.project.layers;
    if (!layers.length) { list.innerHTML = '<li class="layers-empty">Nenhuma camada.</li>'; return; }
    for (const l of layers) {
      const li = document.createElement('li');
      li.className = 'layer-item' + (l.id === this.state.selectedId ? ' selected' : '') + (l.visible === false ? ' hidden-layer' : '');
      li.dataset.id = l.id;
      li.innerHTML = `<button class="layer-main" aria-pressed="${l.id === this.state.selectedId}">${icon(LAYER_TYPES[l.type].icon)}<span></span></button>`
        + `<button class="mini" data-act="vis" aria-label="${l.visible === false ? 'Mostrar' : 'Ocultar'} camada">${icon(l.visible === false ? 'eyeOff' : 'eye')}</button>`
        + `<button class="mini" data-act="del" aria-label="Excluir camada">${icon('trash')}</button>`;
      li.querySelector('.layer-main span').textContent = l.name;
      list.appendChild(li);
    }
  }

  // ---------- viewport ----------
  bindViewportTools() {
    const vp = this.viewport;
    const toggle = (id, key) => $(id).addEventListener('click', () => { vp.set(key, !vp.settings[key]); this.syncToggles(); });
    toggle('vpMannequin', 'mannequin');
    toggle('vpMarkers', 'markers');
    toggle('vpGrid', 'grid');
    $('vpBackground').addEventListener('click', () => { vp.set('background', vp.settings.background === 'dark' ? 'light' : 'dark'); this.syncToggles(); });
    $('vpFrame').addEventListener('click', () => vp.frameCamera());
    this.syncToggles();
  }

  syncToggles() {
    const s = this.viewport.settings;
    $('vpMannequin').setAttribute('aria-pressed', String(s.mannequin));
    $('vpMarkers').setAttribute('aria-pressed', String(s.markers));
    $('vpGrid').setAttribute('aria-pressed', String(s.grid));
    $('vpBackground').setAttribute('aria-pressed', String(s.background === 'light'));
    if (!$('settingsPop').hidden) this.renderSettings();
  }

  // Troca a animação. Golpes do jogo tocam uma vez e depois seguram a pose final;
  // se o efeito for mais curto que o golpe, a duração é estendida para caber nele.
  chooseAnimation(id) {
    const s = this.state;
    s.setProjectField('animation', id);
    const info = gameAnimInfo(id);
    if (info && !info.loop && s.project.duration < info.duration - 1e-6) {
      const d = Math.min(60, Math.ceil(info.duration * 20) / 20);
      s.setProjectField('duration', d);
      toast(`Duração estendida para ${String(d).replace('.', ',')} s para caber o golpe “${info.label}”.`);
    }
  }

  bindTransport() {
    $('btnPlay').addEventListener('click', () => this.play());
    $('btnPause').addEventListener('click', () => this.pause());
    $('btnRestart').addEventListener('click', () => this.restart());
    $('btnLoop').addEventListener('click', () => this.state.setProjectField('loop', !this.state.project.loop));
    this.syncAnimPicker = bindAnimPicker($('animSet'), $('animSelect'), {
      get: () => this.state.project.animation || 'parado',
      choose: id => this.chooseAnimation(id),
    });
    this.syncAnimPicker();
    $('btnTracks').addEventListener('click', e => {
      const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', String(on));
      $('tlBody').classList.toggle('collapsed', !on);
      this.timeline.update(true);
    });
    if (matchMedia('(max-height: 520px)').matches) $('btnTracks').click();
  }

  // ---------- configurações ----------
  bindSettings() {
    const pop = $('settingsPop'), btn = $('btnSettings');
    const coarse = matchMedia('(pointer: coarse)').matches;
    // celulares começam leves: sem bloom e resolução 1x
    if (coarse) { this.viewport.settings.bloom = false; this.viewport.set('maxPixelRatio', 1); }
    this.viewport.settings.particleBudget = coarse ? 500 : 2000;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const open = pop.hidden;
      pop.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) this.renderSettings();
    });
    document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
    pop.addEventListener('click', e => {
      const b = e.target.closest('[data-set]');
      if (!b) return;
      const [key, raw] = b.dataset.set.split(':');
      const val = raw === 'true' ? true : raw === 'false' ? false : isNaN(Number(raw)) ? raw : Number(raw);
      if (key === 'particleBudget') this.viewport.settings.particleBudget = val;
      else this.viewport.set(key, val);
      this.syncToggles();
      this.renderSettings();
    });
  }

  renderSettings() {
    const s = this.viewport.settings;
    const seg = (title, key, opts) => `<h3>${title}</h3><div class="seg">${opts.map(([v, t]) => `<button data-set="${key}:${v}" aria-pressed="${String(s[key]) === String(v)}">${t}</button>`).join('')}</div>`;
    $('settingsPop').innerHTML =
      seg('Fundo', 'background', [['dark', 'Escuro'], ['light', 'Claro']]) +
      seg('Manequim', 'mannequin', [[true, 'Visível'], [false, 'Oculto']]) +
      seg('Pontos de emissão', 'markers', [[true, 'Mostrar'], [false, 'Ocultar']]) +
      seg('Grade do piso', 'grid', [[true, 'Mostrar'], [false, 'Ocultar']]) +
      seg('Brilho (bloom)', 'bloom', [[true, 'Ligado'], [false, 'Desligado']]) +
      seg('Resolução máxima', 'maxPixelRatio', [[1, '1×'], [1.5, '1,5×'], [2, '2×']]) +
      seg('Orçamento de partículas', 'particleBudget', [[500, 'Baixo 500'], [2000, 'Médio 2000'], [5000, 'Alto 5000']]) +
      '<p style="color:var(--faint);font-size:11.5px;line-height:1.4;margin:10px 0 0">O orçamento só avisa (⚠ no contador) quando o efeito passa do limite; perfis gráficos completos chegam na Etapa 5.</p>';
  }

  // ---------- gavetas (telas estreitas / Android) ----------
  bindDrawers() {
    const app = $('app'), scrim = $('scrim');
    const set = side => {
      app.classList.toggle('left-open', side === 'left');
      app.classList.toggle('right-open', side === 'right');
      scrim.hidden = !side;
    };
    this.closeDrawers = () => set(null);
    $('btnLeftDrawer').addEventListener('click', () => set(app.classList.contains('left-open') ? null : 'left'));
    $('btnRightDrawer').addEventListener('click', () => set(app.classList.contains('right-open') ? null : 'right'));
    scrim.addEventListener('click', () => set(null));
  }

  bindKeys() {
    document.addEventListener('keydown', e => {
      if (e.target.closest('input, select, textarea') || !$('modal').hidden) return;
      if (e.code === 'Space') { e.preventDefault(); this.player.playing ? this.pause() : this.play(); }
      else if (e.key === 'Home') { this.player.seek(0); this.timeline.update(true); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveFile(); }
      else if (e.key === 'Escape') { this.closeDrawers(); this.state.select(null); }
    });
  }
}
