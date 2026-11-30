// OVERDRIVE — Rally Chaos: armamento ARCADE fictício (parâmetros de videogame, não especificações reais).
// Valores da ficha: dano, cadência (disparos/s), alcance (m), capacidade, recarga (s), massa (kg).
// Tipos: 'hitscan' (rajada instantânea com dispersão), 'proj' (projétil com velocidade), 'emp' (pulso sem dano),
// 'mine' (mina de energia deixada para trás). Calor sobe ao disparar e cai em repouso; acima do limite, bloqueio
// até esfriar. Dano por segundo limitado (nenhuma eliminação instantânea: 1000 de vida).
export const WEAPONS = {
  mg: { id: 'mg', name: 'Metralhadora', slot: 'light', kind: 'hitscan', dmg: 8, rate: 8, range: 100, cap: 80, reload: 2, kg: 35, spread: 0.035, heat: 0.022, icon: '⋯' },
  cannon: { id: 'cannon', name: 'Canhão automático', slot: 'heavy', kind: 'proj', dmg: 45, rate: 1.5, range: 140, cap: 12, reload: 3, kg: 85, speed: 160, heat: 0.1, icon: '●' },
  shotgun: { id: 'shotgun', name: 'Escopeta', slot: 'light', kind: 'hitscan', dmg: 70, pellets: 7, rate: 1, range: 35, cap: 6, reload: 2.5, kg: 50, spread: 0.12, heat: 0.12, icon: '⁘' },
  rockets: { id: 'rockets', name: 'Foguetes fictícios', slot: 'heavy', kind: 'proj', dmg: 100, rate: 0.5, range: 160, cap: 4, reload: 4, kg: 100, speed: 95, homing: 0.9, heat: 0.18, icon: '➤' },
  turret: { id: 'turret', name: 'Torreta', slot: 'light', kind: 'hitscan', dmg: 10, rate: 5, range: 90, cap: 50, reload: 3, kg: 75, spread: 0.03, heat: 0.03, turret: true, icon: '◎' },
  plasma: { id: 'plasma', name: 'Plasma', slot: 'heavy', kind: 'proj', dmg: 65, rate: 1, range: 110, cap: 8, reload: 3, kg: 80, speed: 120, heat: 0.15, icon: '✶' },
  emp: { id: 'emp', name: 'Pulso EMP', slot: 'util', kind: 'emp', dmg: 0, rate: 1, range: 30, cap: 1, reload: 18, kg: 30, dur: 2, cut: 0.2, heat: 0, icon: 'ϟ' },
  mine: { id: 'mine', name: 'Mina de energia', slot: 'util', kind: 'mine', dmg: 60, rate: 1.5, range: 3.5, cap: 3, reload: 12, kg: 40, life: 15, heat: 0, icon: '⊗' },
};
export const PRIMARY = ['mg', 'turret', 'shotgun', 'cannon', 'plasma', 'rockets'];
export const SECONDARY = ['emp', 'mine', 'mg', 'turret', 'shotgun'];
// montagem: dois leves, ou um pesado + um utilitário (ou leve)
export function validLoadout(a, b) {
  const A = WEAPONS[a], B = WEAPONS[b]; if (!A || !B || a === b) return false;
  if (A.slot === 'heavy' && B.slot === 'heavy') return false;
  return true;
}
export const MAX_DPS = 90; // teto de dano por segundo aplicado por um atacante a um alvo (evita derretimento instantâneo)

export class WeaponState {
  constructor(id) { this.def = WEAPONS[id]; this.ammo = this.def.cap; this.cool = 0; this.reloadT = 0; this.heat = 0; this.locked = false; }
  get ready() { return this.cool <= 0 && this.reloadT <= 0 && this.ammo > 0 && !this.locked; }
  update(dt) {
    this.cool -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.ammo = this.def.cap; this.reloadT = 0; } }
    if (this.def.kind === 'mine' || this.def.kind === 'emp') { // utilitários: recarga contínua por unidade
      if (this.ammo < this.def.cap) { this.regen = (this.regen || 0) + dt; if (this.regen >= this.def.reload) { this.regen = 0; this.ammo++; } }
    }
    this.heat = Math.max(0, this.heat - dt * 0.35);
    if (this.locked && this.heat < 0.4) this.locked = false;
  }
  reload() { if (this.def.kind === 'mine' || this.def.kind === 'emp') return; if (this.ammo < this.def.cap && this.reloadT <= 0) this.reloadT = this.def.reload; }
  fire() {
    if (!this.ready) return false;
    this.ammo--; this.cool = 1 / this.def.rate; this.heat += this.def.heat;
    if (this.heat >= 1) { this.heat = 1; this.locked = true; }
    if (this.ammo <= 0 && this.def.kind !== 'mine' && this.def.kind !== 'emp') this.reloadT = this.def.reload;
    return true;
  }
  refill() { this.ammo = this.def.cap; this.reloadT = 0; }
}
