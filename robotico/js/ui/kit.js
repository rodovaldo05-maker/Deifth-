// Kit de interface enviado pelo usuário (Interface_Robotica_Completa) e retratos dos chassis.
// Arquivos otimizados em assets/ui e assets/retratos (webp). Registro: js/core/registry.js (ref_kit_interface_v1).
// URLs absolutas: valores em variáveis CSS (--img) seriam resolvidos em relação ao arquivo .css
const abs = (p) => (typeof document !== 'undefined' ? new URL(p, document.baseURI).href : p);
export const UI = (n) => abs(`assets/ui/${n}.webp`);
// Sprites separados (ROBOTICO Parte 2): ícones em assets/icones/<categoria>/<nome>.webp — registro ref_sprites_v2
export const ICO = (n) => abs(`assets/icones/${n}.webp`);
export const PORTRAIT = (id) => abs(`assets/retratos/${id}.webp`);
export const PORTRAIT_IDS = ['vanguard', 'razor', 'bastion', 'ravager', 'specter', 'glacier', 'aerion', 'atlas', 'vindicator'];
// estados das barras (rótulos do kit): limiares aplicados pelo HUD
export function hpState(f) { return f <= 0 ? 'esgotado' : f <= 0.3 ? 'critico' : f <= 0.6 ? 'atencao' : 'normal'; }
export function enState(f) { return f <= 0 ? 'zerada' : f < 0.4 ? 'baixa' : f < 0.9 ? 'media' : 'cheia'; }
export function tpState(T, band) { if (band === 'critico') return 'critica'; if (band === 'alerta' || band === 'superaquecimento') return 'alta'; return T < 40 ? 'fria' : 'normal'; }
export function prState(p) { return p < 25 ? 'sobrecarga' : p < 60 ? 'elevada' : 'estavel'; }
// pré-carrega as imagens dos estados para a troca não piscar
export function preloadKit() {
  const n = ['atk_normal', 'atk_press', 'atk_bloq', 'joy_base', 'joy_manopla', 'btn_base', 'btn_interagir', 'btn_pulo', 'btn_dash', 'btn_defesa', 'btn_mira', 'btn_trocar',
    ...['normal', 'atencao', 'critico', 'esgotado'].map((s) => 'rot_hp_' + s), ...['cheia', 'media', 'baixa', 'zerada'].map((s) => 'rot_en_' + s),
    ...['fria', 'normal', 'alta', 'critica'].map((s) => 'rot_tp_' + s), ...['estavel', 'elevada', 'sobrecarga'].map((s) => 'rot_pr_' + s)];
  for (const k of n) { const i = new Image(); i.src = UI(k); }
}
