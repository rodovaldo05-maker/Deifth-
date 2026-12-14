// Arena inicial (guia 12): chão plano, paredes, coluna, rampa, escada, plataforma, destroços, objetos móveis,
// piso liso, água com cachoeira, elevador cinemático, terminal e estação de manutenção. Visual provisório
// inspirado no fundo da tela de batalha aprovada (ruínas, arcos gigantes, cachoeira) — aguardando arte da arena.
import * as THREE from 'three';
import * as G from './geo.js';
import { terrainTexture, glowMaterial } from './materials.js';
import { V3, Q, rng, clamp, lerp, smooth } from '../core/math.js';
import { buildZones, occupied, GATES, GATE_HALF, PLATEAU_R, FALL_ANGLES } from './zones.js';
import { rockForm } from './terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SUN_DIR = new V3(-0.45, 0.78, 0.42).normalize();

// ---------- materiais ----------
function triplanar(tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: o.roughness ?? 0.92, metalness: o.metalness ?? 0, color: o.color ?? 0xffffff });
  const moss = new THREE.Color(o.moss ?? 0x4c6a2a);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTri = { value: o.scale ?? 0.22 }; sh.uniforms.uMoss = { value: moss }; sh.uniforms.uMossAmt = { value: o.mossAmt ?? 0.55 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN; uniform float uTri; uniform vec3 uMoss; uniform float uMossAmt;')
      .replace('#include <map_fragment>', `
        vec3 bw = pow(abs(normalize(vTN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec4 tX = texture2D(map, vTP.zy * uTri), tY = texture2D(map, vTP.xz * uTri), tZ = texture2D(map, vTP.xy * uTri);
        vec4 tex = tX * bw.x + tY * bw.y + tZ * bw.z;
        float n = texture2D(map, vTP.xz * uTri * 0.17).g;
        float mossK = smoothstep(0.55, 0.95, normalize(vTN).y) * smoothstep(0.35, 0.65, n) * uMossAmt;
        mossK += smoothstep(1.2, 0.0, vTP.y) * 0.25 * uMossAmt * (1.0 - bw.y);
        diffuseColor.rgb *= mix(tex.rgb, uMoss * (0.7 + tex.g * 0.6), clamp(mossK, 0.0, 1.0));
        float tpH = dot(tex.rgb, vec3(0.3, 0.59, 0.11));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 dH = vec2(dFdx(tpH), dFdy(tpH)) * uBumpK;
          vec3 sX = normalize(dFdx(-vViewPosition)), sY = normalize(dFdy(-vViewPosition));
          vec3 R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2)); }`);
    sh.uniforms.uBumpK = { value: o.bump ?? 1.2 };
    sh.fragmentShader = sh.fragmentShader.replace('uniform float uMossAmt;', 'uniform float uMossAmt; uniform float uBumpK;');
  };
  m.customProgramCacheKey = () => 'tri' + (o.scale ?? 0.22) + (o.mossAmt ?? 0.55) + '_' + (o.bump ?? 1.2);
  return m;
}
function bannerTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 384; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#9e0f16'); gr.addColorStop(1, '#5a070b');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 384);
  g.fillStyle = '#2a0306'; g.fillRect(0, 0, 128, 14); g.fillRect(0, 0, 8, 384); g.fillRect(120, 0, 8, 384);
  // emblema: asas/V estilizado
  g.fillStyle = '#f1e7e0'; g.beginPath();
  g.moveTo(64, 70); g.lineTo(100, 120); g.lineTo(78, 118); g.lineTo(64, 170); g.lineTo(50, 118); g.lineTo(28, 120); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(64, 180); g.lineTo(96, 150); g.lineTo(84, 200); g.lineTo(64, 230); g.lineTo(44, 200); g.lineTo(32, 150); g.closePath(); g.fill();
  g.fillStyle = '#9e0f16'; g.beginPath(); g.moveTo(64, 190); g.lineTo(74, 205); g.lineTo(64, 218); g.lineTo(54, 205); g.closePath(); g.fill();
  // borda em V
  g.fillStyle = '#5a070b'; g.beginPath(); g.moveTo(0, 384); g.lineTo(64, 340); g.lineTo(128, 384); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function streakTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = 'rgba(180,215,235,0.55)'; g.fillRect(0, 0, 128, 256);
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 220; i++) { const x = r() * 128, w = 1 + r() * 3, y = r() * 256, h = 20 + r() * 120; g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5})`; g.fillRect(x, y, w, h); g.fillRect(x, y - 256, w, h); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function screenTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = '#04121a'; g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#2cf0ff'; g.lineWidth = 2; g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#2cf0ff'; g.font = 'bold 22px sans-serif'; g.fillText('ELEVADOR', 20, 40);
  g.font = '16px sans-serif'; g.fillText('PLATAFORMA 03', 20, 66); g.fillText('ACIONAR ▲▼', 20, 92);
  for (let i = 0; i < 8; i++) { g.fillStyle = i < 5 ? '#2cf0ff' : '#0c4a55'; g.fillRect(20 + i * 26, 116, 20, 24); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- céu ----------
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, -0.1);
        vec3 zen = vec3(0.12,0.36,0.78), hor = vec3(0.70,0.84,0.95), gnd = vec3(0.45,0.52,0.55);
        vec3 col = mix(hor, zen, pow(clamp(y,0.0,1.0), 0.55));
        if (d.y < 0.0) col = mix(hor, gnd, clamp(-d.y*4.0,0.0,1.0));
        float sd = max(dot(d, normalize(uSun)), 0.0);
        col += vec3(1.0,0.85,0.6) * pow(sd, 8.0) * 0.35 + vec3(1.0,0.95,0.85) * pow(sd, 900.0) * 6.0;
        if (d.y > 0.02) {
          vec2 uv = d.xz / (d.y + 0.15) * 1.6 + vec2(uTime*0.004, uTime*0.002);
          float c = smoothstep(0.48, 0.78, fbm(uv));
          float shade = fbm(uv*1.7+3.0);
          vec3 cc = mix(vec3(0.78,0.80,0.86), vec3(1.0), shade) + vec3(1.0,0.9,0.75)*pow(sd,4.0)*0.3;
          col = mix(col, cc, c * smoothstep(0.02, 0.25, d.y) * 0.9);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

// ---------- grama com vento ----------
function makeGrass(count, area, avoid) {
  const blade = new THREE.BufferGeometry();
  const P = [], N = [], H = [];
  const segs = 4, w = 0.07, h = 0.6;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, ww = w * (1 - t * 0.92), y = h * t, z = t * t * 0.12;
    P.push(-ww, y, z, ww, y, z); N.push(0, 0.3, 1, 0, 0.3, 1); H.push(t, t);
  }
  const idx = []; for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  blade.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
  blade.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  const uni = { uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uni.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aH; uniform float uTime; varying float vH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        float sway = sin(uTime*1.7 + wp.x*0.35 + wp.z*0.22) * 0.6 + sin(uTime*3.1 + wp.x*1.3) * 0.25;
        transformed.x += sway * aH * aH * 0.22; transformed.z += cos(uTime*1.3 + wp.z*0.4) * aH * aH * 0.12; vH = aH;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(vec3(0.16,0.24,0.06), vec3(0.55,0.68,0.22), vH);');
  };
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const r = rng(91), m = new THREE.Matrix4(), q = new Q(), s = new V3(), p = new V3(), col = new THREE.Color();
  let n = 0, tries = 0;
  while (n < count && tries < count * 6) {
    tries++;
    const x = (r() - 0.5) * area, z = (r() - 0.5) * area;
    if (avoid(x, z)) continue;
    // aglomerados
    const cl = Math.sin(x * 0.21) * Math.cos(z * 0.17) + Math.sin(x * 0.05 + z * 0.07);
    if (cl < -0.6 && r() < 0.7) continue;
    p.set(x, 0, z); q.setFromAxisAngle(new V3(0, 1, 0), r() * Math.PI * 2);
    const sc = 0.6 + r() * 0.9; s.set(sc, sc * (0.7 + r() * 0.8), sc);
    m.compose(p, q, s); mesh.setMatrixAt(n, m);
    col.setHSL(0.2 + r() * 0.08, 0.5, 0.55 + r() * 0.3); mesh.setColorAt(n, col);
    n++;
  }
  mesh.count = n; mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.frustumCulled = false;
  return { mesh, uni };
}

// ---------- construção ----------
export function buildArena(renderer, o = {}) {
  const scene = new THREE.Scene();
  const world = o.world;
  const r = rng(7);
  // famílias de superfície com leitura distinta (ref_mapa_invokar_v1): plataforma metálica, rocha
  // basáltica, ruína em arenito, grama
  const stoneTex = terrainTexture('stone'), rockTex = terrainTexture('rock'), grassTex = terrainTexture('grass');
  const blockTex = terrainTexture('block'), metalTex = terrainTexture('metal');
  const M = {
    stone: triplanar(stoneTex, { scale: 0.22, mossAmt: 0.45, bump: 1.4 }),
    block: triplanar(blockTex, { scale: 0.3, mossAmt: 0.55, bump: 1.6 }),
    rock: triplanar(rockTex, { scale: 0.06, mossAmt: 0.35, bump: 2.2 }),
    plaza: triplanar(metalTex, { scale: 0.16, mossAmt: 0.0, roughness: 0.55, metalness: 0.55, bump: 1.8 }),
    grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x5c6068, roughness: 0.35, metalness: 0.85 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.8 }),
    wet: new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.08, metalness: 0.9 }),
    hazard: new THREE.MeshStandardMaterial({ color: 0xe0a020, roughness: 0.5, metalness: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.8 }),
    cyan: new THREE.MeshStandardMaterial({ color: 0x041218, emissive: 0x2cf0ff, emissiveIntensity: 2.4 }),
    orange: new THREE.MeshStandardMaterial({ color: 0x180800, emissive: 0xff7a1a, emissiveIntensity: 2.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0x180000, emissive: 0xff2010, emissiveIntensity: 2.6 }),
  };
  grassTex.repeat.set(60, 60);
  // céu, luzes e neblina
  const sky = makeSky(); scene.add(sky);
  scene.fog = new THREE.Fog(0xb4cde0, 90, 500);
  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x4d5a2c, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 200 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);
  // mapa de ambiente para reflexos (céu)
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(makeSky());
  const gplane = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshBasicMaterial({ color: 0x55603e })); gplane.rotation.x = -Math.PI / 2; gplane.position.y = -2; envScene.add(gplane);
  scene.environment = pm.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.65;

  const statics = {}; // material -> [geo]
  const addS = (mat, geo) => { (statics[mat] ||= []).push(geo); };
  const box = (cx, cy, cz, hx, hy, hz, mat = 'block', phys = 'stone', ry = 0, rx = 0, rz = 0, opts = {}) => {
    const g = G.place(G.box(hx * 2, hy * 2, hz * 2), [cx, cy, cz], [rx, ry, rz]);
    if (mat) addS(mat, g);
    if (phys && world) { const q = new Q().setFromEuler(new THREE.Euler(rx, ry, rz)); return world.addBox(new V3(cx, cy, cz), new V3(hx, hy, hz), { quat: q, material: phys, ...opts }); }
    return null;
  };

  // ---- chão: grama, praça de pedra e bacia do lago ----
  // chão do platô central (mapa do Titã: a arena é o nível mais alto; em volta, falésias e as zonas)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(PLATEAU_R, 96), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  if (world) {
    // chão físico em faixas recortadas no círculo do platô, com abertura para o lago (x -14..14, z -62..-48)
    const edges = [];
    for (let z = -PLATEAU_R; z < -64; z += 4) edges.push(z);
    edges.push(-64, -62, -48);
    for (let z = -44; z <= PLATEAU_R; z += 4) edges.push(z);
    for (let i = 0; i < edges.length - 1; i++) {
      const z0 = edges[i], z1 = edges[i + 1], near = Math.min(Math.abs(z0), Math.abs(z1)) * (z0 < 0 && z1 > 0 ? 0 : 1);
      const hw = Math.sqrt(Math.max(0, PLATEAU_R * PLATEAU_R - near * near)), cz = (z0 + z1) / 2, hz = (z1 - z0) / 2;
      if (z0 >= -62 && z1 <= -48) {
        const w = (hw - 14) / 2; world.addBox(new V3(-14 - w, -1, cz), new V3(w, 1, hz), { material: 'grass' }); world.addBox(new V3(14 + w, -1, cz), new V3(w, 1, hz), { material: 'grass' });
      } else world.addBox(new V3(0, -1, cz), new V3(hw, 1, hz), { material: 'grass' });
    }
    world.addBox(new V3(0, -1.6, -55), new V3(14, 0.4, 7), { material: 'stone' });           // fundo do lago (y = -1.2)
    world.addCyl(new V3(0, -0.09, -2), 46, 0.2, { material: 'stone' });                       // praça (topo 0,01)
  }
  // praça: disco irregular com lajes
  {
    const g = new THREE.CircleGeometry(46, 96, 0, Math.PI * 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); const a = Math.atan2(y, x); const rr = Math.hypot(x, y); if (rr > 40) { const k = 1 + Math.sin(a * 7) * 0.03 + Math.sin(a * 23) * 0.015; pos.setXY(i, x * k, y * k); } }
    g.rotateX(-Math.PI / 2); g.translate(0, 0.02, -2);
    M.plaza.polygonOffset = true; M.plaza.polygonOffsetFactor = -2; M.plaza.polygonOffsetUnits = -4;
    const m = new THREE.Mesh(g, M.plaza); m.receiveShadow = true; scene.add(m);
    // bordas de pedra e anéis gravados
    // anéis de borda em aço escuro com linha de energia vermelha no centro e raios (plataforma do mapa)
    const trim = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.45, metalness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const line = new THREE.MeshStandardMaterial({ color: 0x1a0000, emissive: 0xff2a14, emissiveIntensity: 2.2, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
    const flat = (geo, mat, y) => { const t = new THREE.Mesh(geo, mat); t.rotation.x = -Math.PI / 2; t.position.set(0, y, -2); t.receiveShadow = true; scene.add(t); return t; };
    for (const R of [12, 24, 45.5]) { flat(new THREE.RingGeometry(R - 0.6, R + 0.2, 128), trim, 0.021); flat(new THREE.RingGeometry(R - 0.26, R - 0.14, 128), line, 0.023); }
    const lines = [], trims = [];
    const spoke = (w, r0, r1, a) => { const g = new THREE.PlaneGeometry(w, r1 - r0); g.translate(0, (r0 + r1) / 2, 0); g.rotateZ(a); return g; };
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + Math.PI / 12, r0 = i % 3 === 0 ? 4 : 12.4;
      lines.push(spoke(0.12, r0, 23.6, a)); trims.push(spoke(0.5, r0, 23.6, a));
    }
    flat(G.merge(lines), line, 0.023); flat(G.merge(trims), trim, 0.021);
    // emblema central luminoso
    const em = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.5, 6), M.red); em.rotation.x = -Math.PI / 2; em.position.set(0, 0.03, -2); scene.add(em);
  }
  // bacia do lago (paredes de pedra) e água
  {
    box(0, -0.6, -48.4, 14.6, 0.62, 0.4, 'block', null);
    box(-14.3, -0.6, -55, 0.4, 0.62, 7, 'block', null);
    box(14.3, -0.6, -55, 0.4, 0.62, 7, 'block', null);
    // degraus de saída do lago (sul)
    for (let i = 0; i < 3; i++) box(-6 + 0, -1.2 + (i + 1) * 0.3 - 0.15 - 0.15, -49.2 - i * 0.6 + 0.0, 3, 0.15 + (i + 1) * 0.15, 0.3, 'block', 'stone');
  }
  // água: ondulação procedural na normal (escala por material: o lago do vale usa ondas mais largas)
  const waterU = { uTime: { value: 0 } };
  const makeWater = (color, opacity, scale = 1) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.1, transparent: opacity < 1, opacity, envMapIntensity: 1.3 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = waterU.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(transformed,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 q = vWP.xz * ${scale.toFixed(3)}; float t = uTime;
          vec3 wn = vec3(sin(q.x*1.7+t*1.9)*0.06 + sin(q.y*2.3-t*1.4)*0.05 + sin((q.x+q.y)*4.1+t*3.0)*0.03, 1.0, cos(q.y*1.9+t*1.6)*0.06 + cos((q.x-q.y)*3.7-t*2.2)*0.03);
          normal = normalize((viewMatrix * vec4(normalize(wn), 0.0)).xyz);`);
    };
    m.customProgramCacheKey = () => 'water' + scale.toFixed(3);
    return m;
  };
  const waterMat = makeWater(0x2f7f94, 0.78);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(28, 14, 1, 1), waterMat); water.rotation.x = -Math.PI / 2; water.position.set(0, -0.25, -55); scene.add(water);
  if (world) world.addWater(new V3(0, -0.8, -55), new V3(14, 0.6, 7), -0.25);
  // cachoeira
  const streak = streakTexture();
  const fallMat = new THREE.MeshBasicMaterial({ map: streak, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(9, 24, 1, 8), fallMat); fall.position.set(0, 11.7, -63.2); scene.add(fall);
  const fall2 = new THREE.Mesh(new THREE.PlaneGeometry(6, 24, 1, 8), fallMat.clone()); fall2.material.opacity = 0.5; fall2.position.set(0.6, 11.7, -62.6); scene.add(fall2);

  // ---- falésias e montanhas: rochas em estratos (terrain.js), sem frestas ----
  {
    const rockGeo = []; const rr = rng(33); const TAU = Math.PI * 2;
    // agulhas na borda do platô (abertura ao norte para a cachoeira); descem até o vale
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * TAU + rr() * 0.05;
      const R = 86 + rr() * 12;
      const x = Math.sin(a) * R, z = Math.cos(a) * R;
      if (Math.abs(a - Math.PI) < 0.09) continue;
      if (GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) < 0.3) || occupied(x, z, 12)) continue;
      if (FALL_ANGLES.some((f) => Math.abs(Math.atan2(Math.sin(a - f), Math.cos(a - f))) < 0.1)) continue;
      const H = 14 + rr() * 22;
      rockGeo.push(rockForm({ x, z, y0: -1, R: 5.4 + rr() * 2, H, top: 0.42 + rr() * 0.25, bands: 3 + Math.floor(rr() * 3), segs: 13, peak: rr() < 0.25 ? 0.08 + rr() * 0.1 : 0, rough: 0.22, ridge: 0.2,
        lean: [(rr() - 0.5) * 3, (rr() - 0.5) * 3], squash: 0.7 + rr() * 0.4, rot: a, skirt: 45, seed: 100 + i }));
    }
    // falésia da cachoeira
    rockGeo.push(rockForm({ x: 0, z: -72, y0: -1, R: 9, H: 25, top: 0.82, bands: 4, segs: 18, squash: 0.95, skirt: 4, seed: 41 }),
      rockForm({ x: -11, z: -69, y0: -1, R: 7, H: 30, top: 0.5, bands: 4, segs: 16, peak: 0.15, skirt: 4, seed: 42 }),
      rockForm({ x: 11, z: -69, y0: -1, R: 7, H: 31, top: 0.5, bands: 5, segs: 16, peak: 0.12, skirt: 4, seed: 43 }));
    // agulhas no vale, entre as ilhas (névoa e água na base)
    for (let i = 0, n = 0; i < 40 && n < 16; i++) {
      const a = rr() * TAU, R = 130 + rr() * 190, x = Math.sin(a) * R, z = Math.cos(a) * R, rad = 5 + rr() * 6;
      const H = 34 + rr() * 50, lean = [(rr() - 0.5) * 8, (rr() - 0.5) * 8], sq = 0.7 + rr() * 0.4, pk = 0.12 + rr() * 0.25;
      if (occupied(x, z, rad + 14) || Math.hypot(x, z) < PLATEAU_R + 26) continue;
      rockGeo.push(rockForm({ x, z, y0: -46, R: rad, H, top: 0.3 + rr() * 0.2, bands: 4 + Math.floor(rr() * 3), segs: 14, peak: pk, lean, squash: sq, rot: a, skirt: 4, seed: 200 + i })); n++;
    }
    // cordilheira distante em duas camadas: maciços em mesa (perto) e agulhas altas (fundo, na névoa)
    // (ficam além das ilhas, que chegam a r≈300)
    const farGeo = [];
    for (let i = 0; i < 18; i++) {
      const a = (i + rr() * 0.6) / 18 * TAU, R = 330 + rr() * 45;
      farGeo.push(rockForm({ smooth: true, x: Math.sin(a) * R, z: Math.cos(a) * R, y0: -46, R: 32 + rr() * 22, H: 60 + rr() * 60, top: 0.48 + rr() * 0.22, bands: 4 + Math.floor(rr() * 3),
        segs: 22, squash: 0.45 + rr() * 0.35, rot: a + Math.PI / 2, rough: 0.2, ridge: 0.22, skirt: 6, seed: 300 + i }));
    }
    for (let i = 0; i < 22; i++) {
      const a = (i + 0.5 + rr() * 0.5) / 22 * TAU, R = 440 + rr() * 50;
      farGeo.push(rockForm({ smooth: true, x: Math.sin(a) * R, z: Math.cos(a) * R, y0: -46, R: 34 + rr() * 22, H: 140 + rr() * 120, top: 0.22 + rr() * 0.14, peak: 0.12 + rr() * 0.2,
        bands: 5 + Math.floor(rr() * 3), segs: 18, lean: [(rr() - 0.5) * 40, (rr() - 0.5) * 40], squash: 0.6 + rr() * 0.4, rot: rr() * 3, ridge: 0.24, skirt: 6, seed: 400 + i }));
    }
    const m = new THREE.Mesh(G.merge(rockGeo), M.rock); m.receiveShadow = true; m.castShadow = false; scene.add(m);
    const far = new THREE.Mesh(mergeGeometries(farGeo, false), M.rock); far.castShadow = false; scene.add(far);
    if (world) {
      // barreira física nas bordas (não sai da arena)
      // barreira em arcos entre os portões (aberturas de 2×GATE_HALF para as rampas)
      const R = 80, ga = GATES.map((g) => g.a).sort((p, q) => p - q), d = (GATE_HALF + 0.4) / R;
      for (let i = 0; i < ga.length; i++) {
        const a0 = ga[i] + d, a1 = (i + 1 < ga.length ? ga[i + 1] : ga[0] + Math.PI * 2) - d, n = Math.ceil((a1 - a0) * R / 18);
        for (let k = 0; k < n; k++) {
          const s0 = a0 + (a1 - a0) * k / n, s1 = a0 + (a1 - a0) * (k + 1) / n, am = (s0 + s1) / 2, hl = Math.sin((s1 - s0) / 2) * R + 0.4;
          world.addBox(new V3(Math.sin(am) * R, 10, Math.cos(am) * R), new V3(hl, 12, 2), { quat: new Q().setFromAxisAngle(new V3(0, 1, 0), am), material: 'stone' });
        }
      }
    }
  }

  // ---- ruínas no perímetro: muros, pilares, arcos ----
  const wallSeg = (cx, cz, len, height, ry, broken = 0.3, phys = true) => {
    const bh = 0.9, bw = 1.6, rows = Math.max(1, Math.round(height / bh));
    const cosr = Math.cos(ry), sinr = Math.sin(ry);
    let maxH = 0;
    for (let row = 0; row < rows; row++) {
      const n = Math.ceil(len / bw); const off = row % 2 ? bw / 2 : 0;
      for (let k = 0; k < n; k++) {
        const u = -len / 2 + off + k * bw + bw / 2; if (u > len / 2) continue;
        const top = row / rows;
        const edge = Math.min(Math.abs(u + len / 2), Math.abs(len / 2 - u)) / len;
        if (top > 0.4 && r() < broken * top * (1.2 - edge)) continue;
        const w = bw * (0.94 - r() * 0.06), h = bh * (0.92 + r() * 0.08), d = 1.1 + r() * 0.15;
        const x = cx + cosr * u, z = cz - sinr * u, y = row * bh + h / 2;
        addS('block', G.place(G.box(w, h, d), [x, y, z], [r() * 0.03, ry + (r() - 0.5) * 0.05, r() * 0.03]));
        maxH = Math.max(maxH, y + h / 2);
      }
    }
    if (phys && world) world.addBox(new V3(cx, maxH / 2, cz), new V3(len / 2, maxH / 2, 0.6), { quat: new Q().setFromAxisAngle(new V3(0, 1, 0), ry), material: 'stone' });
  };
  const pillar = (x, z, h, rad = 1.1, broken = false) => {
    addS('block', G.place(G.cyl(rad * 1.25, rad * 1.35, 0.6, 12), [x, 0.3, z]));
    const segs = Math.round(h / 1.4);
    for (let i = 0; i < segs; i++) { const hh = 1.4; addS('block', G.place(G.cyl(rad, rad * 1.02, hh - 0.04, 12), [x, 0.6 + i * hh + hh / 2, z], [0, r() * 2, (r() - 0.5) * 0.02])); }
    if (!broken) addS('block', G.place(G.box(rad * 2.6, 0.5, rad * 2.6), [x, 0.6 + segs * 1.4 + 0.25, z]));
    if (world) world.addCyl(new V3(x, (0.6 + segs * 1.4) / 2, z), rad * 1.05, 0.6 + segs * 1.4 + (broken ? 0 : 0.5), { material: 'stone' });
    return 0.6 + segs * 1.4 + (broken ? 0 : 0.5);
  };
  const arch = (cx, cz, span, h, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const top = pillar(cx - c * span / 2, cz + s * span / 2, h, 1.0);
    pillar(cx + c * span / 2, cz - s * span / 2, h, 1.0);
    // arco segmentado (aduelas)
    const R = span / 2, n = 11;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n, am = (a0 + a1) / 2;
      const u = Math.cos(am) * R, y = top + Math.sin(am) * R * 0.75;
      const g = G.place(G.box(R * Math.PI / n * 1.0, 0.85, 1.6), [0, 0, 0], [0, 0, am - Math.PI / 2]);
      addS('block', G.place(g, [cx + c * u, y, cz - s * u], [0, ry, 0]));
    }
  };
  // anel de ruínas r≈60 com aberturas
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    if (Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI) > Math.PI - 0.32) continue; // abertura norte (cachoeira)
    if (i === 7 || i === 12) { const h = 4 + r() * 6; r(); for (let k = Math.round(h / 1.4) * 2; k > 0; k--) r(); continue; }   // passagens para o Núcleo (NE) e o Resfriamento (NW); consome os sorteios do pilar para manter o resto do cenário igual
    const R = 60, x = Math.sin(a) * R, z = Math.cos(a) * R - 2;
    const kind = i % 5;
    if (kind === 0) arch(x, z, 7, 6 + r() * 2, a + Math.PI / 2);
    else if (kind === 2) { pillar(x, z, 4 + r() * 6, 1.1, r() < 0.5); }
    else wallSeg(x, z, 14 + r() * 6, 2.5 + r() * 5.5, a + Math.PI / 2, 0.5);
  }
  // colunas internas da praça (cobertura, linha de visão)
  const innerCols = [[-28, -22], [28, -22], [-34, 6], [34, 6], [-18, -38], [18, -38]];
  for (const [x, z] of innerCols) pillar(x, z, 5 + r() * 5, 1.2, r() < 0.4);
  // arcos gigantes no fundo (silhueta da referência)
  {
    const ringMat = M.rock;
    const g = [];
    const addRing = (x, y, z, R, th, ry, rz, arc) => g.push(G.place(G.clean(new THREE.TorusGeometry(R, th, 8, 48, arc)), [x, y, z], [0, ry, rz]));
    addRing(-40, -6, -190, 70, 4, 0.35, 0.2, Math.PI * 1.15);
    addRing(50, -10, -210, 60, 3.5, -0.5, -0.15, Math.PI * 1.1);
    addRing(10, 5, -260, 45, 3, 0.1, 0.5, Math.PI * 1.3);
    const m = new THREE.Mesh(G.merge(g), ringMat); scene.add(m);
    // torre ao longe
    const t = [G.place(G.cyl(5, 7, 60, 8), [95, 30, -175]), G.place(G.cyl(3, 4, 18, 8), [95, 68, -175]), G.place(G.cone(4.5, 12, 8), [95, 83, -175])];
    scene.add(new THREE.Mesh(G.merge(t), ringMat));
  }

  // ---- área de testes (física contextual) ----
  const features = {};
  // parede
  wallSeg(-22, 27, 9, 4.5, 0, 0.05);
  // coluna
  pillar(-14, 15, 7, 1.15, false);
  // plataforma com rampa e escada
  box(-38, 1.25, 24, 4, 1.25, 6, 'stone', 'stone');
  {
    const th = Math.atan2(2.5, 8);
    const c = box(-30, 1.25 - 0.22 / Math.cos(th), 21, 4.2 / Math.cos(th) * 1.0, 0.22, 2.2, 'stone', 'stone', 0, 0, -th);
    features.ramp = c;
  }
  for (let i = 0; i < 8; i++) { const top = 2.5 - (i + 1) * 0.3125; box(-38, top / 2, 30.3 + i * 0.6, 2, top / 2, 0.3, 'stone', 'stone'); }
  // corrimão / pilares da plataforma
  for (const [x, z] of [[-41.6, 18.4], [-41.6, 29.6], [-34.4, 29.6]]) addS('darkMetal', G.place(G.cyl(0.08, 0.08, 1.1, 8), [x, 3.05, z]));
  // destroços estáticos
  for (let i = 0; i < 9; i++) {
    const x = -12 + (r() - 0.5) * 5, z = 41 + (r() - 0.5) * 4, s = 0.5 + r() * 0.9;
    box(x, s * 0.4, z, s, s * 0.45, s * 0.8, 'block', 'debris', r() * 3, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }
  // piso liso (placa metálica molhada)
  {
    const g = G.place(G.box(7, 0.06, 6), [8, 0.03, 17]); addS('wet', g);
    for (const s of [-1, 1]) addS('hazard', G.place(G.box(7, 0.065, 0.25), [8, 0.032, 17 + s * 2.9]));
    if (world) world.addBox(new V3(8, 0.0, 17), new V3(3.5, 0.06, 3), { material: 'ice' });
  }
  // borda elevada para o elevador
  box(18, 2.25, 39.5, 3, 2.25, 3.2, 'stone', 'stone');
  // estação de manutenção (estrutura)
  const station = new THREE.Group(); station.position.set(26, 0, 22); scene.add(station);
  {
    const base = new THREE.Mesh(G.box(5, 0.2, 5), M.darkMetal); base.position.y = 0.1; base.receiveShadow = true; station.add(base);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(G.box(0.4, 4.2, 0.4), M.metal); post.position.set(s * 2.2, 2.1, -2.2); post.castShadow = true; station.add(post);
      const arm = new THREE.Group(); arm.position.set(s * 2.2, 3.6, -2.2); station.add(arm);
      const a1 = new THREE.Mesh(G.box(0.22, 0.22, 1.8), M.hazard); a1.position.z = 0.9; arm.add(a1);
      const a2 = new THREE.Mesh(G.cyl(0.07, 0.04, 0.9, 8), M.metal); a2.position.set(0, -0.45, 1.8); arm.add(a2);
      const tip = new THREE.Mesh(G.sphere(0.06), M.orange); tip.position.set(0, -0.92, 1.8); arm.add(tip);
      station.userData['arm' + s] = arm;
    }
    const top = new THREE.Mesh(G.box(4.8, 0.3, 0.5), M.metal); top.position.set(0, 4.3, -2.2); station.add(top);
    const lamp = new THREE.Mesh(G.box(4.2, 0.08, 0.2), M.cyan); lamp.position.set(0, 4.12, -2.05); station.add(lamp);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(G.box(0.6, 0.06, 0.6), M.cyan); st.position.set(s * 1.2, 0.22, 0.4); station.add(st); }
    if (world) world.addBox(new V3(26, 0.1, 22), new V3(2.5, 0.1, 2.5), { material: 'metal' });
    if (world) for (const s of [-1, 1]) world.addBox(new V3(26 + s * 2.2, 2.1, 19.8), new V3(0.2, 2.1, 0.2), { material: 'metal' });
  }
  // terminal
  const terminal = new THREE.Group(); terminal.position.set(13.5, 0, 31); terminal.rotation.y = -Math.PI / 2; scene.add(terminal);
  {
    const body = new THREE.Mesh(G.box(0.9, 1.25, 0.6), M.darkMetal); body.position.y = 0.62; body.castShadow = true; terminal.add(body);
    const head = new THREE.Mesh(G.box(1.1, 0.75, 0.25), M.metal); head.position.set(0, 1.45, 0.05); head.rotation.x = -0.35; terminal.add(head);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: false })); scr.position.set(0, 1.47, 0.19); scr.rotation.x = -0.35; terminal.add(scr);
    const btn = new THREE.Mesh(G.cyl(0.07, 0.07, 0.05, 12), M.red); btn.rotation.x = Math.PI / 2 - 0.35; btn.position.set(0.32, 1.1, 0.3); terminal.add(btn);
    if (world) world.addBox(new V3(13.5, 0.75, 31), new V3(0.35, 0.75, 0.5), { material: 'metal' });
  }
  // painel dos drones de treino: liga/desliga os drones sentinela (pedido do usuário; o estado fica salvo)
  const dronePanel = new THREE.Group(); dronePanel.position.set(5, 0, 33.5); dronePanel.rotation.y = -Math.PI / 2; scene.add(dronePanel);
  const dpCanvas = document.createElement('canvas'); dpCanvas.width = 256; dpCanvas.height = 160;
  const dpTex = new THREE.CanvasTexture(dpCanvas); dpTex.colorSpace = THREE.SRGBColorSpace;
  const dpLamp = new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff2a14, emissiveIntensity: 2.4 });
  {
    const base = new THREE.Mesh(G.box(1.3, 0.12, 0.9), M.hazard); base.position.y = 0.06; base.receiveShadow = true; dronePanel.add(base);
    const body = new THREE.Mesh(G.box(0.9, 1.25, 0.6), M.darkMetal); body.position.y = 0.68; body.castShadow = true; dronePanel.add(body);
    const head = new THREE.Mesh(G.box(1.25, 0.85, 0.25), M.metal); head.position.set(0, 1.5, 0.05); head.rotation.x = -0.35; head.castShadow = true; dronePanel.add(head);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.66), new THREE.MeshBasicMaterial({ map: dpTex, toneMapped: false })); scr.position.set(0, 1.52, 0.19); scr.rotation.x = -0.35; dronePanel.add(scr);
    const btn = new THREE.Mesh(G.cyl(0.08, 0.08, 0.05, 12), dpLamp); btn.rotation.x = Math.PI / 2 - 0.35; btn.position.set(0.36, 1.12, 0.3); dronePanel.add(btn);
    const mast = new THREE.Mesh(G.cyl(0.04, 0.04, 0.7, 6), M.darkMetal); mast.position.set(-0.5, 2.25, -0.05); dronePanel.add(mast);
    const lamp = new THREE.Mesh(G.cyl(0.13, 0.13, 0.2, 12), dpLamp); lamp.position.set(-0.5, 2.68, -0.05); dronePanel.add(lamp);
    if (world) world.addBox(new V3(5, 0.85, 33.5), new V3(0.35, 0.85, 0.62), { material: 'metal' });
  }
  const drawDronePanel = (on, enabled) => {
    const c = dpCanvas.getContext('2d'), W = dpCanvas.width, H = dpCanvas.height;
    c.fillStyle = '#061016'; c.fillRect(0, 0, W, H);
    c.strokeStyle = on ? '#2aff6a' : '#ff3a24'; c.lineWidth = 6; c.strokeRect(5, 5, W - 10, H - 10);
    c.fillStyle = '#9fe8ff'; c.font = 'bold 21px sans-serif'; c.textAlign = 'center'; c.fillText('DRONES SENTINELA', W / 2, 42);
    // ícone: drone simples (corpo + rotores)
    c.strokeStyle = '#9fe8ff'; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, 78, 9, 0, Math.PI * 2); c.stroke();
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2 + s * 9, 78); c.lineTo(W / 2 + s * 30, 70); c.stroke(); c.beginPath(); c.ellipse(W / 2 + s * 34, 68, 14, 4, 0, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = on ? '#2aff6a' : '#ff3a24'; c.font = 'bold 30px sans-serif'; c.fillText(on ? 'ATIVADOS' : 'DESATIVADOS', W / 2, 128);
    if (!enabled) { c.fillStyle = 'rgba(6,16,22,.75)'; c.fillRect(0, 0, W, H); c.fillStyle = '#7a8a94'; c.font = 'bold 22px sans-serif'; c.fillText('SÓ NO TREINAMENTO', W / 2, 88); }
    dpTex.needsUpdate = true;
    dpLamp.emissive.setHex(!enabled ? 0x303840 : on ? 0x2aff6a : 0xff2a14);
  };
  const dpState = { enabled: false, on: false };
  const setDronePanel = (enabled, on) => { dpState.enabled = !!enabled; dpState.on = !!on; drawDronePanel(dpState.on, dpState.enabled); };
  setDronePanel(false, false);
  // elevador cinemático (objeto móvel)
  const elevMesh = new THREE.Mesh(G.merge([G.box(4.4, 0.5, 4.4), G.place(G.box(4.5, 0.08, 0.3), [0, 0.27, 2.1]), G.place(G.box(4.5, 0.08, 0.3), [0, 0.27, -2.1])]), M.metal);
  elevMesh.castShadow = true; elevMesh.receiveShadow = true; scene.add(elevMesh);
  const elevStripe = new THREE.Mesh(G.box(4.42, 0.12, 4.42), M.hazard); elevStripe.position.y = -0.18; elevMesh.add(elevStripe);
  const elev = { y: 0.25, target: 0.25, x: 18, z: 33.9, wait: 0, moving: false, col: world ? world.addBox(new V3(18, 0.25, 33.9), new V3(2.2, 0.25, 2.2), { kinematic: true, material: 'metal' }) : null };
  // guias do elevador
  for (const s of [-1, 1]) addS('darkMetal', G.place(G.box(0.25, 5, 0.25), [18 + s * 2.45, 2.5, 33.9 + 1.8]));

  // bandeiras vermelhas (tecido animado)
  const banners = [];
  {
    const tex = bannerTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.85 });
    const bu = { uTime: { value: 0 } };
    mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = bu.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = (0.5 - uv.y); k = max(k + 0.5, 0.0);\ntransformed.z += sin(uTime*2.1 + position.y*1.3 + position.x*2.0) * 0.18 * k*k + sin(uTime*3.7 + position.y*3.0)*0.04*k;'); };
    const spots = [[-9, -44.6, 0], [9, -44.6, 0], [-30, 30, 0.6], [-46, -22, 1.2], [46, -22, -1.2]];
    for (const [x, z, ry] of spots) {
      const pole = new THREE.Mesh(G.cyl(0.12, 0.14, 9, 8), M.darkMetal); pole.position.set(x, 4.5, z); pole.castShadow = true; scene.add(pole);
      const bar = new THREE.Mesh(G.cyl(0.06, 0.06, 2.2, 6), M.metal); bar.rotation.z = Math.PI / 2; bar.rotation.y = ry; bar.position.set(x, 8.6, z); scene.add(bar);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 5.4, 6, 14), mat); b.position.set(x, 5.85, z); b.rotation.y = ry; b.castShadow = true; scene.add(b);
      if (world) world.addCyl(new V3(x, 4.5, z), 0.2, 9, { material: 'metal', climbable: false });
    }
    banners.push(bu);
  }

  // zonas do mapa do Titã (portões, rampas, ponte, cânion, ruínas, manutenção, núcleo, resfriamento)
  const zones = buildZones({ scene, world, M, addS, streak, waterMat, makeWater });

  // mescla estáticos por material
  for (const [k, list] of Object.entries(statics)) {
    const m = new THREE.Mesh(G.merge(list), M[k]); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  }

  // grama
  const avoid = (x, z) => Math.hypot(x, z + 2) < 46.5 || (Math.abs(x) < 15 && z < -47 && z > -63) || Math.hypot(x, z) > 78
    || (x < -33 && x > -43 && z > 17 && z < 36) || (Math.abs(x - 26) < 3 && Math.abs(z - 22) < 3) || (Math.abs(x - 18) < 3.5 && z > 30 && z < 43);
  const gq = o.grassMul ?? 1;
  const grass = gq > 0 ? makeGrass(Math.round(24000 * gq), 160, avoid) : null;
  if (grass) scene.add(grass.mesh);

  // ---- objetos móveis (corpos dinâmicos) ----
  const props = [];
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.75 });
  const crateGeo = G.merge([G.box(1, 1, 1), ...[-1, 1].flatMap((s) => [G.place(G.box(1.04, 0.12, 0.12), [0, s * 0.44, 0.47]), G.place(G.box(1.04, 0.12, 0.12), [0, s * 0.44, -0.47]), G.place(G.box(0.12, 0.12, 1.04), [s * 0.47, s * 0.44, 0])])]);
  const blockGeo = G.bevelBox(1.6, 1.6, 1.6, 0.08);
  const addProp = (geo, mat, pos, half, mass, hp, material) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
    if (!world) { mesh.position.copy(pos); return null; }
    const b = world.addBody({ pos, half, mass, hp, material, mesh, onBreak: (bb) => { mesh.visible = false; if (o.onBreak) o.onBreak(bb); } });
    props.push(b); return b;
  };
  for (let i = 0; i < 6; i++) addProp(crateGeo, crateMat, new V3(-5 + (i % 3) * 1.15, 0.5 + Math.floor(i / 3) * 1.02, 23 + (i % 2) * 0.1), new V3(0.5, 0.5, 0.5), 90, 140, 'wood');
  addProp(blockGeo, M.block, new V3(-6, 0.8, 33), new V3(0.8, 0.8, 0.8), 1400, Infinity, 'stone');
  for (let i = 0; i < 4; i++) addProp(G.merge([G.cyl(0.4, 0.4, 1.1, 14), G.place(G.torus(0.41, 0.03, 14, 4), [0, 0.3, 0], [Math.PI / 2, 0, 0]), G.place(G.torus(0.41, 0.03, 14, 4), [0, -0.3, 0], [Math.PI / 2, 0, 0])]), i % 2 ? M.hazard : M.darkMetal, new V3(4 + i * 1.1, 0.55, 40), new V3(0.4, 0.55, 0.4), 120, 200, 'metal');
  // destroços soltos (apoios frágeis)
  for (let i = 0; i < 5; i++) addProp(G.bevelBox(0.7, 0.4, 0.5, 0.05), M.block, new V3(-10 + i * 0.8, 1.4 + i * 0.3, 40.5), new V3(0.35, 0.2, 0.25), 60, 80, 'debris');

  // ---- interativos ----
  const interactables = [];
  interactables.push({
    id: 'terminal', kind: 'terminal', label: 'ELEVADOR', pos: new V3(12.6, 0, 31), radius: 0.3, handPoint: new V3(13.15, 1.15, 31.25), frames: 52,
    available: () => !elev.moving,
    activate: () => { elev.target = elev.target < 1 ? 4.25 : 0.25; elev.moving = true; if (o.onEvent) o.onEvent({ type: 'elevator', pos: new V3(elev.x, elev.y, elev.z) }); },
  });
  interactables.push({
    id: 'drones', kind: 'terminal', get label() { return dpState.on ? 'DESATIVAR DRONES' : 'ATIVAR DRONES'; },
    pos: new V3(4.1, 0, 33.5), radius: 0.3, handPoint: new V3(4.65, 1.15, 33.86), frames: 52,
    available: () => dpState.enabled,
    activate: () => { if (o.onEvent) o.onEvent({ type: 'dronePanel', pos: new V3(5, 1.2, 33.5) }); },
  });
  interactables.push({
    id: 'estacao', kind: 'station', label: 'MANUTENÇÃO', pos: new V3(26, 0, 22), radius: 1.6, handPoint: new V3(26, 1.4, 20.2), frames: 46,
    available: (a) => !a.combatT || a.combatT <= 0,
    activate: (a, ctx) => { if (ctx && ctx.openMaintenance) ctx.openMaintenance(a); },
  });

  // ---- atualização animada ----
  let t = 0;
  const update = (dt, ctx = {}) => {
    t += dt;
    sky.material.uniforms.uTime.value = t;
    waterU.uTime.value = t;
    for (const b of banners) b.uTime.value = t;
    zones.update(dt, t);
    if (grass) grass.uni.uTime.value = t;
    streak.offset.y = (streak.offset.y + dt * 1.7) % 1;
    if (fall2.material.map) fall2.material.map.offset.y = streak.offset.y;
    // estação: braços ociosos/ativos
    const work = station.userData.working ? 1 : 0;
    for (const s of [-1, 1]) { const a = station.userData['arm' + s]; a.rotation.y = s * (0.3 + Math.sin(t * (0.6 + work * 4) + s) * (0.15 + work * 0.35)); a.rotation.x = 0.25 + Math.sin(t * (0.8 + work * 5)) * (0.05 + work * 0.2); }
  };
  // passo de física do elevador (tick fixo)
  const fixedUpdate = (dt) => {
    if (!elev.col) return;
    const prev = elev.y;
    if (elev.moving) {
      if (elev.wait > 0) elev.wait -= dt;
      else {
        const d = elev.target - elev.y; const v = Math.sign(d) * Math.min(Math.abs(d), 1.6 * dt);
        elev.y += v;
        if (Math.abs(elev.target - elev.y) < 1e-3) { elev.y = elev.target; elev.moving = false; if (o.onEvent) o.onEvent({ type: 'elevatorStop', pos: new V3(elev.x, elev.y, elev.z) }); }
      }
    }
    elev.col.vel.set(0, (elev.y - prev) / dt, 0);
    elev.col.center.set(elev.x, elev.y, elev.z); elev.col.update();
    elevMesh.position.set(elev.x, elev.y, elev.z);
  };
  fixedUpdate(1 / 60);
  // sombra segue o foco (seletiva)
  const followShadow = (p) => {
    const snap = 2; const x = Math.round(p.x / snap) * snap, z = Math.round(p.z / snap) * snap;
    sun.target.position.set(x, 0, z); sun.position.set(x + SUN_DIR.x * 90, SUN_DIR.y * 90, z + SUN_DIR.z * 90);
  };
  followShadow(new V3());
  const setShadowSize = (n) => { sun.shadow.mapSize.set(n, n); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } };

  return {
    scene, world, interactables, props, setDronePanel, zones, M, dronePanel: dpState, update, fixedUpdate, followShadow, setShadowSize, sun, station, grass,
    spawn: new V3(0, 0.02, 30), spawnYaw: Math.PI, bossSpawn: new V3(0, 0.02, -14),
    dummySpots: [new V3(-6, 0.02, 8), new V3(0, 0.02, 4), new V3(6, 0.02, 8)],
    droneSpots: [new V3(-14, 4, -6), new V3(14, 4.5, -10), new V3(0, 5, -20)],
    pool: { center: new V3(0, -0.25, -55) }, waterfall: new V3(0, 0, -62.5),
  };
}
