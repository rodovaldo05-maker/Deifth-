// Ícones vetoriais embutidos (SVG) — sem dependência de arquivos externos.
const S = (body, vb = '0 0 64 64') => `<svg viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICON = {
  camera: S('<rect x="6" y="18" width="36" height="28" rx="5"/><path d="M42 27l14-8v26l-14-8z" fill="currentColor" stroke="none"/>'),
  settings: S('<circle cx="32" cy="32" r="9"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.6 13.6l5.7 5.7M44.7 44.7l5.7 5.7M13.6 50.4l5.7-5.7M44.7 19.3l5.7-5.7"/><circle cx="32" cy="32" r="18"/>'),
  backpack: S('<path d="M18 24c0-8 6-14 14-14s14 6 14 14v28c0 3-2 5-5 5H23c-3 0-5-2-5-5z"/><path d="M24 34h16v10H24zM26 10c0-3 3-5 6-5s6 2 6 5"/>'),
  pause: S('<rect x="16" y="12" width="10" height="40" rx="2" fill="currentColor" stroke="none"/><rect x="38" y="12" width="10" height="40" rx="2" fill="currentColor" stroke="none"/>'),
  heart: S('<path d="M4 34h12l5-12 8 24 7-18 4 6h20"/>'),
  bolt: S('<path d="M36 4L12 36h16l-4 24 26-34H34z" fill="currentColor" stroke="none"/>'),
  thermo: S('<path d="M26 38V12a6 6 0 0 1 12 0v26a11 11 0 1 1-12 0z"/><circle cx="32" cy="47" r="5" fill="currentColor" stroke="none"/><path d="M32 22v20"/>'),
  gauge: S('<path d="M10 44a22 22 0 1 1 44 0"/><path d="M32 44l12-14"/><circle cx="32" cy="44" r="3" fill="currentColor"/>'),
  jump: S('<circle cx="38" cy="10" r="5" fill="currentColor" stroke="none"/><path d="M34 18l-8 14 10 6-4 16M26 32l-12-4M36 22l12 6M46 46l6-6 6 6M46 56l6-6 6 6"/>'),
  dash: S('<circle cx="44" cy="12" r="5" fill="currentColor" stroke="none"/><path d="M40 20l-10 12 10 8-6 16M30 32H18M42 24l12 4M4 28h10M2 38h12M6 48h10"/>'),
  fist: S('<path d="M18 28h28v18a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8z" fill="currentColor" fill-opacity=".25"/><path d="M18 28V18a4 4 0 0 1 8 0v8M26 26V14a4 4 0 0 1 8 0v12M34 26V15a4 4 0 0 1 8 0v11M42 27v-8a4 4 0 0 1 8 0v15c0 11-6 20-16 20h-6c-6 0-10-4-10-10V28M30 40h10"/>'),
  sword: S('<path d="M52 6L24 34l6 6L58 12z" fill="currentColor" fill-opacity=".25"/><path d="M52 6l6 6-28 28-6-6zM18 34l12 12M14 50l8-8M10 54l4-4"/>'),
  rifle: S('<path d="M4 30h36l4-4h16v8H46l-4 4H30l-4 12h-8l3-12H4z" fill="currentColor" fill-opacity=".25"/><path d="M4 30h36l4-4h16v8H46l-4 4H30l-4 12h-8l3-12H4zM22 26v-4h12v4"/>'),
  cannon: S('<path d="M6 24h34l8-6h10v20H48l-8-6H30l-6 16h-8l4-16H6z" fill="currentColor" fill-opacity=".25"/><path d="M6 24h34l8-6h10v20H48l-8-6H30l-6 16h-8l4-16H6zM14 24v8M22 24v8"/>'),
  hand: S('<path d="M20 34V16a4 4 0 0 1 8 0v14M28 28V10a4 4 0 0 1 8 0v18M36 28V14a4 4 0 0 1 8 0v20M44 30v-6a4 4 0 0 1 8 0v12c0 12-8 20-18 20h-4c-8 0-12-6-16-12l-6-10a4 4 0 0 1 7-4l5 6"/>'),
  shield: S('<path d="M32 6l20 8v16c0 14-9 24-20 28C21 54 12 44 12 30V14z" fill="currentColor" fill-opacity=".2"/><path d="M32 6l20 8v16c0 14-9 24-20 28C21 54 12 44 12 30V14zM32 6v52"/>'),
  aim: S('<circle cx="32" cy="32" r="18"/><circle cx="32" cy="32" r="3" fill="currentColor"/><path d="M32 4v12M32 48v12M4 32h12M48 32h12"/>'),
  lock: S('<path d="M8 20V8h12M44 8h12v12M56 44v12H44M20 56H8V44"/><circle cx="32" cy="32" r="8"/>'),
  swap: S('<path d="M48 22A18 18 0 0 0 16 26M16 42a18 18 0 0 0 32-4"/><path d="M48 10v12H36M16 54V42h12"/>'),
  gear: S('<circle cx="32" cy="32" r="8"/><path d="M28 6h8l2 8 6 3 7-4 6 6-4 7 3 6 8 2v8l-8 2-3 6 4 7-6 6-7-4-6 3-2 8h-8l-2-8-6-3-7 4-6-6 4-7-3-6-8-2v-8l8-2 3-6-4-7 6-6 7 4 6-3z"/>'),
  skull: S('<path d="M14 30c0-11 8-20 18-20s18 9 18 20c0 6-3 10-6 12v8H20v-8c-3-2-6-6-6-12z"/><circle cx="25" cy="31" r="4" fill="currentColor"/><circle cx="39" cy="31" r="4" fill="currentColor"/><path d="M28 50v6M36 50v6"/>'),
  warn: S('<path d="M32 6l28 50H4z"/><path d="M32 24v14"/><circle cx="32" cy="46" r="2.5" fill="currentColor"/>'),
  wrench: S('<path d="M40 8a14 14 0 0 0-14 18L8 44l12 12 18-18A14 14 0 0 0 56 24l-8 8-8-2-2-8 8-8c-2-4-6-6-14-6z"/>'),
  close: S('<path d="M14 14l36 36M50 14L14 50"/>'),
  back: S('<path d="M40 12L20 32l20 20"/>'),
};
// ícone de ataque conforme a arma equipada (o botão de ataque usa a arma atual)
export const weaponIcon = (kind) => (kind === 'unarmed' ? ICON.fist : kind === 'melee' ? ICON.sword : kind === 'cannon' ? ICON.cannon : ICON.rifle);
// emblema do núcleo pela forma
export function coreIcon(shape, color = 'currentColor') {
  const c = color;
  const body = {
    circle: `<circle cx="32" cy="32" r="16" fill="${c}" fill-opacity=".35"/><circle cx="32" cy="32" r="16"/><circle cx="32" cy="32" r="7" fill="${c}"/><path d="M32 6v6M32 52v6M6 32h6M52 32h6"/>`,
    hex: `<path d="M32 8l20 12v24L32 56 12 44V20z" fill="${c}" fill-opacity=".3"/><path d="M32 8l20 12v24L32 56 12 44V20zM32 20v24M22 26l20 12M42 26L22 38"/>`,
    diamond: `<path d="M32 4l20 28-20 28-20-28z" fill="${c}" fill-opacity=".3"/><path d="M32 4l20 28-20 28-20-28zM36 18l-8 14h8l-6 14"/>`,
    cube: `<path d="M32 8l20 10v24L32 56 12 42V18z" fill="${c}" fill-opacity=".3"/><path d="M32 8l20 10v24L32 56 12 42V18zM12 18l20 10 20-10M32 28v28"/>`,
    pyramid: `<path d="M32 6l24 46H8z" fill="${c}" fill-opacity=".3"/><path d="M32 6l24 46H8zM32 6v46M20 30a14 8 0 0 0 24 0"/>`,
  }[shape] || '';
  return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="${c}" stroke-width="3.5" stroke-linejoin="round">${body}</svg>`;
}
