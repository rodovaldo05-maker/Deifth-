// Manifestação de Baihu (golpe fatal do Tigre Branco, 240–540): tigre espiritual colossal atrás do atacante.
// Entidade só de apresentação — sem corpo físico, sem colisão, sem dano. Usa a malha da forma completa com
// um material espiritual (núcleo prata translúcido, borda ouro, faixas de pressão correndo) e toca o mesmo
// clipe 'fatal' do quadrúpede em sincronia: rugido em 262–330, avanço até 420 repetindo o corte em X em
// escala ampliada, dissolução a partir das bordas em 480–540. Criada uma vez por sistema de efeitos.
import * as THREE from 'three';
import { createCharacter } from '../characters/index.js';
import { GuideAnims } from './guide.js';

const VS = `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - wp.xyz); vP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = `
uniform float uA, uTime, uDis, uBright; uniform vec3 uEdge, uBody, uCore;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  float fr = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float n = fbm(vP.xz * 1.1 + vec2(vP.y * 0.6, -uTime * 0.5));
  float k = n * (1.25 - fr * 0.7);
  if (k < uDis) discard; // dissolve das bordas para dentro
  float burn = uDis > 0.001 ? smoothstep(uDis + 0.07, uDis, k) : 0.0;
  float band = smoothstep(0.62, 0.95, 0.5 + 0.5 * sin(vP.y * 4.5 + n * 6.0 - uTime * 2.4));
  vec3 col = uBody * 0.5 + uEdge * pow(fr, 2.0) * 1.6 + uCore * band * 0.35 + uEdge * burn * 2.0;
  float a = (0.07 + pow(fr, 1.7) * 0.85 + band * 0.12 + burn * 0.8) * uA;
  gl_FragColor = vec4(col * a * uBright, 1.0);
}`;

function build(fx) {
  const c = createCharacter('tigre_fera', { clips: false });
  const lib = new GuideAnims(c), r = lib.get('fatal');
  if (!r) return null;
  const P = fx.owner(c, 'tigre').pal;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uTime: { value: 0 }, uDis: { value: 0 }, uBright: { value: 1 }, uEdge: { value: P.edge.clone() }, uBody: { value: P.body.clone() }, uCore: { value: P.core.clone() } },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
  });
  c.root.traverse((o) => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; o.renderOrder = 7; o.castShadow = false; o.receiveShadow = false; } });
  const action = c.mixer.clipAction(r.clip); action.play(); action.paused = true;
  c.root.visible = false; fx.group.add(c.root);
  return { c, mat, action };
}
const sm = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** prepara a manifestação (cozinha o clipe fora do trecho visível) */
export function spiritWarm(fx) { if (fx && fx._spirit === undefined) { try { fx._spirit = build(fx); } catch (e) { fx._spirit = null; } } return fx?._spirit; }

/** mostra a manifestação de t0 a t1 (ticks da cena do fatal), atrás do atacante o, em escala ampliada */
export function spiritTiger(fx, o, { t0 = 240, t1 = 540, scale = 2.3, back = -2.9, reach = 2.6 } = {}) {
  const S = spiritWarm(fx); if (!S) return null;
  const base = o.root().setY(0), f = o.fwd().clone(), yaw = o.yaw(), root = S.c.root, U = S.mat.uniforms;
  root.visible = true; root.rotation.set(0, yaw, 0); root.scale.setScalar(scale * o.scale);
  const step = (u) => {
    const t = t0 + u * (t1 - t0);
    root.position.copy(base).addScaledVector(f, back + sm((t - 336) / 70) * reach);
    S.action.time = Math.min(t, 539) / 60; S.c.mixer.update(0);
    U.uA.value = sm((t - t0) / 34) * (1 - sm((t - 520) / 20) * 0.3); U.uDis.value = sm((t - 480) / 58) * 1.05;
    U.uTime.value = fx.time; U.uBright.value = fx.bright;
  };
  step(0);
  return fx.emitter(o, (t1 - t0) / 60, (dt, u) => step(u), () => { root.visible = false; }, () => { root.visible = false; });
}
