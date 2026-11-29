// OVERDRIVE — Vitrine 3D dos menus (menu, garagem, concessionária).
// Estúdio escuro sem luz de teto: piso espelhado com reflexo suave do carro (Reflector + desfoque),
// plataforma embutida com anel de LED, parede de painéis com frisos na cor da fabricante,
// halo sempre atrás do carro (acompanha a câmera), luz principal + contraluzes coloridas que
// seguem a órbita, sombra de contato e poeira em suspensão. Câmera orbitável e enquadramento
// calculado pelo tamanho do carro e pelo espaço livre entre os painéis da interface.
import * as THREE from 'three';
import { Reflector } from '../vendor/three/addons/objects/Reflector.js';
import { buildCarModel } from './carModel.js';
import { BRAND_BY_ID } from '../data/brands.js';
import * as TX from './textures.js';

const BG = new THREE.Color(0x05070b);
const FOV = 30;

// ---------- shaders ----------
const FLOOR_VERT = `
  uniform mat4 textureMatrix;
  varying vec4 vUv; varying vec3 vW;
  void main(){
    vUv = textureMatrix * vec4(position, 1.0);
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FLOOR_FRAG = `
  uniform sampler2D tDiffuse; uniform vec3 color; uniform vec3 base; uniform vec3 accent; uniform vec3 bg;
  uniform float strength; uniform float texel; uniform float time; uniform float turn;
  varying vec4 vUv; varying vec3 vW;
  void main(){
    float r = length(vW.xz);
    vec3 c = base;
    // placas do piso (juntas finas) fora da plataforma
    vec2 g = abs(fract(vW.xz / 2.4) - 0.5);
    float seam = smoothstep(0.492, 0.498, max(g.x, g.y));
    c += vec3(0.010, 0.012, 0.016) * seam * step(3.45, r);
    // plataforma embutida: anéis usinados concêntricos, um pouco mais escura
    float inP = 1.0 - smoothstep(3.30, 3.34, r);
    float rings = 0.5 + 0.5 * sin(r * 90.0 + turn);
    c = mix(c, base * 0.72 + vec3(0.006) * rings, inP);
    // reflexo (desfoque em cruz de 9 amostras), mais forte perto do carro
    vec4 p = vUv;
    vec3 refl = vec3(0.0);
    if (strength > 0.001) {
      vec2 uv = p.xy / p.w; float t = texel * 2.5;
      refl = texture2D(tDiffuse, uv).rgb * 0.2;
      refl += (texture2D(tDiffuse, uv + vec2(t, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(t, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, t)).rgb + texture2D(tDiffuse, uv - vec2(0.0, t)).rgb) * 0.12;
      refl += (texture2D(tDiffuse, uv + vec2(t, t) * 1.8).rgb + texture2D(tDiffuse, uv - vec2(t, t) * 1.8).rgb + texture2D(tDiffuse, uv + vec2(t, -t) * 1.8).rgb + texture2D(tDiffuse, uv - vec2(t, -t) * 1.8).rgb) * 0.08;
    }
    float k = strength * (0.55 + 0.45 * (1.0 - smoothstep(2.0, 9.0, r)));
    c += refl * color * k;
    // anel de LED da plataforma e reflexo dele
    float ring = exp(-pow((r - 3.36) / 0.018, 2.0));
    float halo = exp(-pow((r - 3.36) / 0.35, 2.0)) * 0.10;
    c += accent * (ring * 1.6 + halo);
    // brilho da sanca de LED na base da parede refletido no piso
    c += accent * 0.05 * smoothstep(9.0, 15.5, r);
    // névoa até a cor de fundo
    c = mix(c, bg, smoothstep(10.0, 15.8, r));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const WALL_VERT = `
  varying vec3 vW;
  void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WALL_FRAG = `
  uniform vec3 accent; uniform vec3 bg; uniform vec2 camDir; uniform float time;
  varying vec3 vW;
  void main(){
    float a = atan(vW.z, vW.x);
    float y = vW.y;
    vec2 d = normalize(vW.xz);
    // painéis: gradiente vertical azul-marinho → preto
    vec3 c = mix(vec3(0.020, 0.030, 0.050), bg * 0.6, smoothstep(0.5, 7.5, y));
    // frisos verticais de LED nas juntas dos painéis (18 painéis)
    float seg = a / 6.2831853 * 18.0;
    float fseam = abs(fract(seg) - 0.5);
    float led = smoothstep(0.484, 0.497, fseam) * smoothstep(0.4, 0.9, y) * (1.0 - smoothstep(3.6, 4.4, y));
    // painel horizontal recuado (faixa média mais clara)
    float band = smoothstep(1.7, 1.75, y) * (1.0 - smoothstep(2.65, 2.7, y));
    c += vec3(0.010, 0.014, 0.022) * band;
    float bandLine = exp(-pow((y - 1.72) / 0.012, 2.0)) + exp(-pow((y - 2.68) / 0.012, 2.0));
    // sanca de LED no rodapé
    float cove = exp(-pow((y - 0.18) / 0.05, 2.0));
    // halo atrás do carro: oposto à câmera, sempre recortando a silhueta
    float back = max(dot(d, camDir), 0.0);
    float glow = pow(back, 6.0) * exp(-pow((y - 1.1) / 1.8, 2.0));
    vec3 deep = mix(vec3(0.04, 0.07, 0.14), accent, 0.35);
    c += deep * glow * 0.2;
    c += accent * (led * 0.7 + cove * 1.1 + bandLine * 0.08) * (0.35 + 0.65 * back);
    // névoa de profundidade: frisos longe do halo ficam discretos
    c = mix(c, bg, 0.25 * (1.0 - back));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function blobTexture() {
  const c = TX.canvas(256, 256), g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,0.92)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dotTexture() {
  const c = TX.canvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// cor de destaque a partir da cor primária da fabricante (clareada/saturada para LED)
export function accentFor(brandId) {
  const hex = BRAND_BY_ID[brandId]?.colors?.primary || '#00D9FF';
  const c = new THREE.Color(hex), h = {};
  c.getHSL(h);
  if (h.s < 0.25) return new THREE.Color(0x8fd8ff); // marcas prata/cinza → branco-azulado
  return new THREE.Color().setHSL(h.h, Math.max(0.75, h.s), THREE.MathUtils.clamp(h.l, 0.48, 0.58));
}

export class Showroom {
  constructor(renderer, envTex, settings = {}) {
    this.renderer = renderer; this.settings = settings;
    this.scene = new THREE.Scene();
    this.scene.background = BG.clone();
    this.scene.environment = envTex;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
    this.yaw = 0.7; this.pitch = 0.12; this.dist = 9; this.target = new THREE.Vector3(0, 0.55, 0);
    this.goal = { yaw: 0.7, pitch: 0.12, dist: 9, tx: 0, ty: 0.55, tz: 0, fit: 0.5 };
    this.auto = true; this.offsetX = 0; this.fit = 0.5; this.time = 0;
    this.accent = new THREE.Color(0x00d9ff); this.accentGoal = this.accent.clone();
    this.build();
    this.setQuality(settings.quality);
    this.bindDrag(renderer.domElement);
  }

  build() {
    const s = this.scene;
    // ---- piso: material próprio (placas + plataforma + LED + névoa) com ou sem reflexo ----
    this.floorUniforms = {
      color: { value: new THREE.Color(0xffffff) }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() },
      base: { value: new THREE.Color(0x0b0e14) }, accent: { value: this.accent }, bg: { value: BG },
      strength: { value: 0.42 }, texel: { value: 1 / 512 }, time: { value: 0 }, turn: { value: 0 },
    };
    this.floorGeo = new THREE.CircleGeometry(16, 96);
    // ---- sombra da luz principal (só escurece) + sombra de contato ----
    const sh = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.ShadowMaterial({ opacity: 0.55 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004; sh.receiveShadow = true; s.add(sh);
    this.shadowPlane = sh;
    this.turntable = new THREE.Group(); s.add(this.turntable);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.006; this.blob.renderOrder = 1; this.turntable.add(this.blob);
    // ---- parede de painéis (cilindro de 18 faces) ----
    this.wallUniforms = { accent: { value: this.accent }, bg: { value: BG }, camDir: { value: new THREE.Vector2(0, -1) }, time: { value: 0 } };
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(15.8, 15.8, 9, 18, 1, true), new THREE.ShaderMaterial({ uniforms: this.wallUniforms, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, side: THREE.BackSide }));
    wall.position.y = 4.5; s.add(wall);
    // teto escuro (sem luminárias)
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(16, 18), new THREE.MeshBasicMaterial({ color: 0x030406 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 9; s.add(ceil);
    // ---- poeira em suspensão (pega a luz) ----
    const N = 220, pos = new Float32Array(N * 3); this.dustSeed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 8;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 4.5; pos[i * 3 + 2] = Math.sin(a) * r; this.dustSeed[i] = Math.random();
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: dotTexture(), size: 0.045, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbfd8ff }));
    s.add(this.dust);
    // ---- luzes (posicionadas em relação à câmera em update) ----
    this.hemi = new THREE.HemisphereLight(0x8ea6d6, 0x08090c, 0.32); s.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xfff3e6, 2.3);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
    s.add(key, key.target);
    this.fill = new THREE.DirectionalLight(0xbcd2ff, 0.45); s.add(this.fill, this.fill.target);
    this.rimA = new THREE.DirectionalLight(this.accent.clone(), 2.6); s.add(this.rimA, this.rimA.target);
    this.rimB = new THREE.DirectionalLight(0xdfe9ff, 1.8); s.add(this.rimB, this.rimB.target);
    // luz baixa e fraca vinda do anel de LED (contorno das saias e rodas)
    this.ringLight = new THREE.PointLight(this.accent.clone(), 6, 7, 2); this.ringLight.position.set(0, 0.25, 0); s.add(this.ringLight);
  }

  // reflexo real só em qualidade média ou acima (custa uma renderização extra a meia resolução)
  setQuality(q) {
    const hi = !['mínimo', 'muito baixo', 'baixo'].includes(q);
    if (this.floor && this.reflective === hi) return;
    if (this.floor) { this.scene.remove(this.floor); this.floor.getRenderTarget?.().dispose(); this.floor.material.dispose(); }
    this.reflective = hi;
    if (hi) {
      const big = q === 'alto' || q === 'ultra';
      const w = big ? 1024 : 640, h = big ? 576 : 360;
      this.floor = new Reflector(this.floorGeo, {
        textureWidth: w, textureHeight: h, clipBias: 0.002, multisample: 0,
        shader: { name: 'ShowroomFloor', uniforms: this.floorUniforms, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG },
      });
      this.floor.material.uniforms.texel.value = 1 / w;
      // o Reflector clona os uniforms: aponta cor de destaque para o mesmo objeto
      this.floor.material.uniforms.accent.value = this.accent;
      this.floorMat = this.floor.material;
    } else {
      const u = THREE.UniformsUtils.clone(this.floorUniforms);
      u.strength.value = 0; u.tDiffuse.value = new THREE.DataTexture(new Uint8Array(4), 1, 1); u.tDiffuse.value.needsUpdate = true;
      u.accent.value = this.accent;
      this.floorMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG });
      this.floor = new THREE.Mesh(this.floorGeo, this.floorMat);
    }
    this.floor.rotation.x = -Math.PI / 2;
    this.scene.add(this.floor);
    this.dust.visible = hi;
  }

  setCar(car, rt, paint, aeroLevel, upgrades) {
    if (this.model) { this.turntable.remove(this.model.root); disposeTree(this.model.root); }
    this.model = buildCarModel(car, rt, paint, { aeroLevel, upgrades });
    this.model.root.position.y = rt.cgHeight;
    this.model.setLights(true, 0); // faróis acesos, sem o halo de estrada
    this.model.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.turntable.add(this.model.root);
    this.carLen = car.dims.length; this.carW = car.dims.width;
    // centro real da carroceria (a origem do modelo fica no CG, não no meio do comprimento)
    const box = new THREE.Box3().setFromObject(this.model.root);
    this.cz = THREE.MathUtils.clamp((box.min.z + box.max.z) / 2, -1, 1);
    this.blob.position.z = this.cz;
    if (this.auto) this.goal.tz = this.cz;
    // sombra de contato do tamanho do carro (centrada entre os eixos)
    this.blob.scale.set(car.dims.width * 1.35, car.dims.length * 1.18, 1);
    this.accentGoal = accentFor(car.brand);
    return this.model;
  }

  // enquadramento por tela: fit = fração da largura da tela ocupada pelo carro; offsetX desloca o centro
  layout(fit, offsetX = 0, offsetY = 0) { this.fit = fit; this.offsetX = offsetX; this.offsetY = offsetY; this.goal.fit = fit; }

  focus(kind) {
    const L = this.carLen || 4.4;
    const presets = {
      wide: { yaw: 0.7, pitch: 0.12, dist: 0, tx: 0, ty: 0.55, tz: this.cz || 0 },
      wheel: { yaw: 0.95, pitch: 0.08, dist: 3.6, tx: 0.6, ty: 0.4, tz: L * 0.3 },
      side: { yaw: Math.PI / 2, pitch: 0.05, dist: 6.4 + L * 0.45, tx: 0, ty: 0.55, tz: 0 },
      rear: { yaw: Math.PI - 0.6, pitch: 0.14, dist: 6.4 + L * 0.45, tx: 0, ty: 0.6, tz: 0 },
      front: { yaw: 0.35, pitch: 0.1, dist: 5.2 + L * 0.45, tx: 0, ty: 0.55, tz: 0.5 },
    };
    const p = presets[kind] || presets.wide;
    Object.assign(this.goal, p);
    this.auto = kind === 'wide';
  }

  fitDist(aspect) {
    const L = this.carLen || 4.4, W = this.carW || 1.9;
    const span = L * 0.86 + W * 0.55; // largura aparente em 3/4
    const halfW = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect;
    return THREE.MathUtils.clamp(span / 2 / (halfW * (this.fit || 0.5)), 5, 22);
  }

  bindDrag(el) {
    let down = false, lx = 0, ly = 0, id = null;
    el.addEventListener('pointerdown', (e) => { if (!this.active) return; down = true; id = e.pointerId; lx = e.clientX; ly = e.clientY; this.auto = false; });
    window.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== id) return;
      this.goal.yaw -= (e.clientX - lx) * 0.006; this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + (e.clientY - ly) * 0.004, 0.02, 0.9);
      lx = e.clientX; ly = e.clientY;
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerId === id) down = false; });
    el.addEventListener('wheel', (e) => {
      if (!this.active) return;
      if (!this.goal.dist) this.goal.dist = this.dist;
      this.goal.dist = THREE.MathUtils.clamp(this.goal.dist + e.deltaY * 0.005, 3, 20);
    }, { passive: true });
  }

  update(dt, aspect) {
    this.time += dt;
    if (this.auto) this.goal.yaw += dt * 0.1;
    const k = 1 - Math.exp(-dt * 4);
    const gd = this.goal.dist || this.fitDist(aspect);
    this.yaw += (this.goal.yaw - this.yaw) * k; this.pitch += (this.goal.pitch - this.pitch) * k; this.dist += (gd - this.dist) * k;
    this.target.x += (this.goal.tx - this.target.x) * k; this.target.y += (this.goal.ty - this.target.y) * k; this.target.z += (this.goal.tz - this.target.z) * k;
    const c = this.camera;
    c.aspect = aspect;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), cp = Math.cos(this.pitch);
    c.position.set(this.target.x + sy * cp * this.dist, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + cy * cp * this.dist);
    c.lookAt(this.target);
    // (setViewOffset redefine o aspecto como fullWidth/fullHeight: usa a proporção real da tela)
    if (this.offsetX || this.offsetY) c.setViewOffset(aspect * 1000, 1000, -this.offsetX * aspect * 1000, (this.offsetY || 0) * 1000, aspect * 1000, 1000); else c.clearViewOffset();
    c.updateProjectionMatrix();

    // cor de destaque da fabricante (transição suave)
    this.accent.lerp(this.accentGoal, 1 - Math.exp(-dt * 3));
    this.rimA.color.copy(this.accent); this.ringLight.color.copy(this.accent);
    // halo da parede sempre atrás do carro
    this.wallUniforms.camDir.value.set(-sy, -cy);
    this.wallUniforms.time.value = this.time;
    this.floorMat.uniforms.time.value = this.time;
    // luzes acompanham a órbita: principal à frente-esquerda e alta, contraluzes atrás
    const at = (light, ang, h, r = 10) => { light.position.set(Math.sin(this.yaw + ang) * r, h, Math.cos(this.yaw + ang) * r); light.target.position.set(0, 0.4, 0); };
    at(this.key, 0.75, 8.5); at(this.fill, -1.1, 3.5); at(this.rimA, Math.PI - 0.95, 2.6); at(this.rimB, Math.PI + 1.0, 3.4);
    this.scene.environmentRotation.y = -this.yaw; // reflexos da lataria estáveis em relação à câmera
    // poeira subindo devagar
    const p = this.dust.geometry.attributes.position;
    if (this.dust.visible) {
      for (let i = 0; i < p.count; i++) {
        let y = p.array[i * 3 + 1] + dt * (0.05 + this.dustSeed[i] * 0.08);
        if (y > 4.5) y = 0;
        p.array[i * 3 + 1] = y;
        p.array[i * 3] += Math.sin(this.time * 0.3 + this.dustSeed[i] * 40) * dt * 0.03;
      }
      p.needsUpdate = true;
    }
    if (this.model) this.model.update(null, dt, 0);
  }
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.isMesh || o.isSprite) {
      o.geometry?.dispose();
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (!m) continue; for (const k of ['map', 'emissiveMap']) if (m[k] && m[k].isCanvasTexture) m[k].dispose(); m.dispose(); }
    }
  });
}
