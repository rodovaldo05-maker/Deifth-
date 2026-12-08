// Ponto de entrada do editor Forja VFX Studio.
import { EditorApp } from './editor/app.js';
import { toast } from './editor/feedback.js';

window.addEventListener('error', e => toast('Erro inesperado: ' + (e.message || e.error), 'error', 6000));
window.addEventListener('unhandledrejection', e => toast('Erro inesperado: ' + (e.reason?.message || e.reason), 'error', 6000));

try {
  // exposto para depuração e para os testes automatizados de navegador
  window.forja = new EditorApp();
} catch (err) {
  console.error(err);
  const fatal = document.getElementById('fatal');
  if (fatal.hidden) {
    fatal.hidden = false;
    document.getElementById('fatalText').textContent = String(err?.message || err);
  }
}
