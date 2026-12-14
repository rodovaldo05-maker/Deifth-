// Substitui o fx-spirit.js do jogo. O original monta um segundo corpo de tigre (createCharacter) para
// a manifestação de Baihu no golpe fatal do Tigre Branco; o Forja não traz os corpos do jogo, então a
// manifestação não aparece. As demais pistas do fatal (constelação, cortes, corte em X) continuam:
// fx-cues.js já trata a ausência do espírito (spiritWarm/spiritTiger devolvem null).
export function spiritWarm(fx) { if (fx && fx._spirit === undefined) fx._spirit = null; return null; }
export function spiritTiger() { return null; }
