// Utilidades comuns às camadas do motor.

export function envelope(t, start, end, fadeIn, fadeOut) {
  if (t < start || t >= end) return 0;
  let k = 1;
  if (fadeIn > 0) k = Math.min(k, (t - start) / fadeIn);
  if (fadeOut > 0) k = Math.min(k, (end - t) / fadeOut);
  return Math.max(0, Math.min(1, k));
}

// Interface que toda camada implementa:
//   root: THREE.Object3D                — nó adicionado ao grupo do efeito
//   setLayer(layer)                     — aplica nova definição (params, intervalo, ponto de ligação)
//   reset()                             — volta ao estado de t = 0
//   step(dt, t)                         — passo fixo de simulação (só camadas com estado)
//   render(t, view)                     — atualiza uniforms/geometria para o instante t
//   liveCount                           — partículas vivas (estatística)
//   dispose()                           — libera geometria/material/textura próprios
export class BaseLayer {
  constructor(layer, ctx) {
    this.ctx = ctx;
    this.layer = layer;
    this.liveCount = 0;
    this.anchorPos = [0, 0, 0];
  }
  setLayer(layer) { this.layer = layer; }
  reset() {}
  step() {}
  // posição do ponto de ligação + deslocamento local da camada
  updateAnchor() {
    const L = this.layer;
    this.ctx.resolveAnchor(L.anchor, this.anchorPos);
    this.anchorPos[0] += L.offset[0];
    this.anchorPos[1] += L.offset[1];
    this.anchorPos[2] += L.offset[2];
    return this.anchorPos;
  }
}
