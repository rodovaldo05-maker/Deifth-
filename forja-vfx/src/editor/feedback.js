// Avisos (toasts) e diálogo de confirmação, sem depender de window.confirm.

export function toast(message, kind = '', ms = 3600) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function confirmDialog({ title, text, ok = 'Confirmar', cancel = 'Cancelar' }) {
  return new Promise(resolve => {
    const wrap = document.getElementById('modal');
    wrap.innerHTML = '';
    const m = document.createElement('div');
    m.className = 'modal';
    m.setAttribute('role', 'alertdialog');
    m.innerHTML = `<h3></h3><p></p><div class="actions"><button class="btn" data-r="0"></button><button class="btn primary" data-r="1"></button></div>`;
    m.querySelector('h3').textContent = title;
    m.querySelector('p').textContent = text;
    m.querySelector('[data-r="0"]').textContent = cancel;
    m.querySelector('[data-r="1"]').textContent = ok;
    wrap.appendChild(m);
    wrap.hidden = false;
    const done = v => { wrap.hidden = true; wrap.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', onKey, true);
    m.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); });
    wrap.addEventListener('click', e => { if (e.target === wrap) done(false); }, { once: true });
    m.querySelector('.primary').focus();
  });
}
