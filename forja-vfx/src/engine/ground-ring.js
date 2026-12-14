// Anel luminoso no chão, usado por Aura e Raios.

import * as THREE from 'three';
import { SNOISE3, OUTPUT } from './glsl.js';

const geometry = new THREE.PlaneGeometry(2, 2); // compartilhada; nunca é descartada por camada

export class GroundRing {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color() },
        uCore: { value: new THREE.Color() },
        uIntensity: { value: 1 },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uSeed: { value: 0 },
        uCrackle: { value: 1 },
      },
      vertexShader: /* glsl */`
        varying vec2 vP;
        void main(){ vP = position.xy * 1.35; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */`
        ${SNOISE3}
        uniform vec3 uColor; uniform vec3 uCore; uniform float uIntensity; uniform float uOpacity;
        uniform float uTime; uniform float uSeed; uniform float uCrackle;
        varying vec2 vP;
        void main(){
          float r = length(vP);
          float ang = atan(vP.y, vP.x);
          float n = snoise(vec3(cos(ang)*2.5, sin(ang)*2.5, uTime*1.7 + uSeed));
          float n2 = snoise(vec3(cos(ang)*9.0, sin(ang)*9.0, uTime*4.0 + uSeed*3.0));
          float w = 0.045 + 0.03 * (n*0.5+0.5);
          float band = exp(-pow((r - 1.0 - n*0.025)/w, 2.0));
          float halo = exp(-pow((r - 1.0)/0.22, 2.0)) * 0.35;
          float floorGlow = (1.0 - smoothstep(0.0, 1.05, r)) * 0.16;
          float crackle = mix(1.0, 0.55 + 0.9 * smoothstep(-0.2, 0.7, n2), uCrackle);
          float a = (band * crackle + halo + floorGlow) * (1.0 - smoothstep(1.25, 1.35, r));
          vec3 col = mix(uColor, uCore, band * 0.7);
          gl_FragColor = vec4(col * uIntensity, a * uOpacity);
          ${OUTPUT}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.012;
    this.mesh.renderOrder = 1;
  }

  set(radius, color, core, intensity, opacity, time, seed) {
    this.mesh.scale.setScalar(radius);
    const u = this.material.uniforms;
    u.uColor.value.set(color);
    u.uCore.value.set(core);
    u.uIntensity.value = intensity;
    u.uOpacity.value = opacity;
    u.uTime.value = time;
    u.uSeed.value = (seed % 1000) * 0.137;
  }

  dispose() { this.material.dispose(); }
}
