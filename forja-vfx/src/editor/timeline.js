import { isGameAnim } from '../engine/game-anim-ids.js';
import { gameAnimInfo } from '../engine/game-anims.js';
// Linha do tempo compacta: régua com marcações, cursor arrastável (scrub)
// e uma trilha por camada mostrando o intervalo ativo (início → fim).

import { fmt } from './properties.js';

export class Timeline {
  constructor(state, player, { onScrubStart } = {}) {
    this.state = state;
    this.player = player;
    this.ruler = document.getElementById('tlRuler');
    this.cursor = document.getElementById('tlCursor');
    this.tracks = document.getElementById('tlTracks');
    this.timeNow = document.getElementById('timeNow');
    this.durInput = document.getElementById('timeDuration');
    this.onScrubStart = onScrubStart;
    this.lastTime = -1;

    state.addEventListener('change', e => {
      if (e.detail.kind !== 'params') this.render();
    });

    // scrub com mouse ou toque
    let dragging = false;
    const seekFromEvent = ev => {
      const r = this.ruler.getBoundingClientRect();
      const u = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      this.player.seek(u * this.player.duration);
      this.update(true);
    };
    this.ruler.addEventListener('pointerdown', ev => {
      dragging = true;
      this.ruler.setPointerCapture(ev.pointerId);
      this.onScrubStart?.();
      seekFromEvent(ev);
    });
    this.ruler.addEventListener('pointermove', ev => { if (dragging) seekFromEvent(ev); });
    const end = () => { dragging = false; };
    this.ruler.addEventListener('pointerup', end);
    this.ruler.addEventListener('pointercancel', end);

    this.durInput.addEventListener('change', () => {
      const v = Number(String(this.durInput.value).replace(',', '.'));
      if (Number.isFinite(v)) state.setProjectField('duration', v);
      this.durInput.value = state.project.duration;
    });

    this.tracks.addEventListener('click', ev => {
      const row = ev.target.closest('[data-id]');
      if (row) state.select(row.dataset.id);
    });
    this.render();
  }

  render() {
    const p = this.state.project, d = p.duration;
    this.durInput.value = d;
    // marcações: principais a cada 1 s (ou mais espaçadas em efeitos longos)
    this.ruler.querySelectorAll('.tl-tick').forEach(t => t.remove());
    const major = d <= 6 ? 1 : d <= 15 ? 2 : d <= 30 ? 5 : 10;
    const minor = major / (major === 1 ? 4 : 2);
    for (let t = 0; t <= d + 1e-6; t += minor) {
      const isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      const tick = document.createElement('div');
      tick.className = 'tl-tick' + (isMajor ? ' major' : '');
      tick.style.left = (t / d) * 100 + '%';
      if (isMajor) { const s = document.createElement('span'); s.textContent = `${Math.round(t)} s`; tick.appendChild(s); }
      this.ruler.insertBefore(tick, this.cursor);
    }
    // golpe do jogo: instantes de contato marcados na régua
    this.ruler.querySelectorAll('.tl-ev').forEach(e => e.remove());
    for (const ev of (isGameAnim(p.animation) ? gameAnimInfo(p.animation)?.events || [] : [])) {
      if (ev.type === 'react' || ev.from >= d) continue;
      const m = document.createElement('div');
      m.className = 'tl-ev';
      m.title = `Contato do golpe: ${ev.from.toFixed(2)}–${ev.to.toFixed(2)} s`;
      m.style.left = (ev.from / d) * 100 + '%';
      m.style.width = (Math.min(ev.to, d) - ev.from) / d * 100 + '%';
      this.ruler.insertBefore(m, this.cursor);
    }
    this.tracks.innerHTML = '';
    for (const l of p.layers) {
      const row = document.createElement('div');
      row.className = 'tl-track' + (l.id === this.state.selectedId ? ' selected' : '') + (l.visible === false ? ' hidden-layer' : '');
      row.dataset.id = l.id;
      row.innerHTML = '<div class="tl-label"></div><div class="tl-lane"><div class="tl-bar"></div></div>';
      row.querySelector('.tl-label').textContent = l.name;
      const bar = row.querySelector('.tl-bar');
      bar.style.left = (l.start / d) * 100 + '%';
      bar.style.width = ((l.end - l.start) / d) * 100 + '%';
      bar.title = `${fmt(l.start)} s → ${fmt(l.end)} s`;
      this.tracks.appendChild(row);
    }
    this.update(true);
  }

  update(force = false) {
    const t = this.player.time;
    if (!force && Math.abs(t - this.lastTime) < 1e-4) return;
    this.lastTime = t;
    this.cursor.style.left = (t / this.player.duration) * 100 + '%';
    this.timeNow.textContent = fmt(t) + ' s';
    const trackH = this.tracks.offsetParent ? this.tracks.offsetHeight : 0;
    this.cursor.style.setProperty('--track-h', trackH + 'px');
  }
}
