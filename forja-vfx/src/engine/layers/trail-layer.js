// Rastro: guarda as posições do ponto de ligação a cada passo fixo da
// simulação e desenha uma faixa voltada para a câmera da ponta (agora) até
// a cauda (o passado). Com estado, mas reconstruído do zero no scrub.

import * as THREE from 'three';
import { BaseLayer, envelope } from './common.js';
import { RibbonGeometry, RIBBON_VERT } from '../ribbon.js';
import { SIM_STEP } from '../particle-sim.js';
import { OUTPUT } from '../glsl.js';

const MAX_POINTS = Math.ceil(2 / SIM_STEP) + 4;

const FRAG = /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uIntensity; uniform float uOpacity; uniform float uBlade;
varying float vSide; varying float vAlpha;
void main(){
  float d = abs(vSide);
  float soft = pow(1.0 - d, 1.8);
  float core = 1.0 - smoothstep(0.15, 0.45, d);
  float a = mix(soft * 0.8, max(soft * 0.45, core), uBlade);
  vec3 col = mix(uColor2, uColor, vAlpha);
  col = mix(col, vec3(1.0), core * uBlade * 0.55 * vAlpha);
  gl_FragColor = vec4(col * uIntensity, a * vAlpha * uOpacity);
  ${OUTPUT}
}`;

export class TrailLayer extends BaseLayer {
  constructor(layer, ctx) {
    super(layer, ctx);
    this.root = new THREE.Group();
    this.root.name = 'trail:' + layer.id;
    this.ribbon = new RibbonGeometry(MAX_POINTS + 1);
    this.material = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT, fragmentShader: FRAG,
      uniforms: {
        uWidthScale: { value: 1 }, uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() },
        uIntensity: { value: 1 }, uOpacity: { value: 1 }, uBlade: { value: 0 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.ribbon.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.root.add(this.mesh);
    // anel circular: tempo e posição de cada amostra
    this.hist = new Float32Array(MAX_POINTS * 4);
    this.pts = new Float32Array((MAX_POINTS + 1) * 3);
    this.w = new Float32Array(MAX_POINTS + 1);
    this.a = new Float32Array(MAX_POINTS + 1);
    this.reset();
  }

  reset() { this.head = 0; this.count = 0; }

  step(dt, t) {
    const pos = this.updateAnchor(), k = this.head * 4;
    this.hist[k] = t; this.hist[k + 1] = pos[0]; this.hist[k + 2] = pos[1]; this.hist[k + 3] = pos[2];
    this.head = (this.head + 1) % MAX_POINTS;
    this.count = Math.min(MAX_POINTS, this.count + 1);
  }

  render(t) {
    const L = this.layer, p = L.params;
    const env = envelope(t, L.start, L.end, p.fadeIn, p.fadeOut);
    this.root.visible = env > 0.001;
    if (!this.root.visible) return;
    const u = this.material.uniforms;
    u.uColor.value.set(p.color); u.uColor2.value.set(p.color2);
    u.uIntensity.value = p.intensity; u.uOpacity.value = p.opacity * env;
    u.uBlade.value = p.style === 'blade' ? 1 : 0;

    // ponta = posição atual; depois as amostras mais novas até o limite do comprimento
    const cur = this.updateAnchor();
    let n = 0;
    const push = (x, y, z, age) => {
      const k = Math.max(0, 1 - age / p.length);
      this.pts[n * 3] = x; this.pts[n * 3 + 1] = y; this.pts[n * 3 + 2] = z;
      this.w[n] = p.width * (1 - p.taper + p.taper * k);
      this.a[n] = k;
      n++;
    };
    push(cur[0], cur[1], cur[2], 0);
    for (let i = 0; i < this.count; i++) {
      const k = ((this.head - 1 - i + MAX_POINTS) % MAX_POINTS) * 4;
      const ts = this.hist[k], age = t - ts;
      if (age < 0) continue; // amostra adiante do tempo de exibição
      if (age > p.length || ts < L.start) break;
      const x = this.hist[k + 1], y = this.hist[k + 2], z = this.hist[k + 3];
      // ignora amostras coladas na anterior (parado): evita tangente nula
      const px = this.pts[(n - 1) * 3], py = this.pts[(n - 1) * 3 + 1], pz = this.pts[(n - 1) * 3 + 2];
      if ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2 < 1e-8) continue;
      push(x, y, z, age);
    }
    this.ribbon.begin();
    if (n >= 2) this.ribbon.addStrip(this.pts.subarray(0, n * 3), this.w, this.a);
    this.ribbon.end();
    this.liveCount = 0;
  }

  dispose() {
    this.ribbon.dispose();
    this.material.dispose();
  }
}
