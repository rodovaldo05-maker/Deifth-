// Viewport 3D: renderizador, câmera orbital, piso, iluminação neutra,
// manequim, pós-processamento opcional (bloom) e medições de desempenho.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Mannequin } from './mannequin.js';
import { EffectPlayer } from './effect-player.js';
import { sampleAnimation } from './animations.js';
import { GameFx } from './game-fx.js';

import { sampleGameAnimation } from './game-anims.js';
import { isGameAnim } from './game-anim-ids.js';

const FORJA_BLOOM = [0.85, 0.55, 0.62], GAME_BLOOM = [0.32, 0.35, 0.88]; // força, raio, limiar

const BACKGROUNDS = {
  dark: { bg: 0x0d1117, fog: 0x0d1117, floor: 0x121821, grid1: 0x1f6f80, grid2: 0x1c2a36 },
  light: { bg: 0xc9d0d8, fog: 0xc9d0d8, floor: 0xb7bfc8, grid1: 0x5f8a96, grid2: 0x9aa6b2 },
};

export class Viewport {
  constructor(container, { onContextLost, onContextRestored } = {}) {
    this.container = container;
    this.settings = { background: 'dark', mannequin: true, grid: true, markers: false, bloom: true, maxPixelRatio: 1.5 };
    this.listeners = { onContextLost, onContextRestored };

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL 2 não disponível');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.renderer.domElement.setAttribute('aria-label', 'Viewport 3D do efeito');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 40;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.screenSpacePanning = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.frameCamera();

    this.buildStage();

    this.mannequin = new Mannequin();
    this.scene.add(this.mannequin.root);

    const tmp = [0, 0, 0], pose = {}, gamePose = {};
    this.player = new EffectPlayer({
      resolveAnchor: (name, out) => {
        if (!name || name === 'mundo') { out[0] = out[1] = out[2] = 0; return out; }
        return this.mannequin.anchorWorld(name, out || tmp);
      },
      pixelScale: () => this.pixelScale,
      poseAt: t => {
        const def = this.player.definition, id = def?.animation || 'parado', dur = def?.duration || 5;
        if (isGameAnim(id)) this.mannequin.applyGamePose(sampleGameAnimation(id, t, dur, gamePose));
        else this.mannequin.applyPose(sampleAnimation(id, t, dur, pose));
      },
      onReset: def => this.gameFx.reset(def?.seed ?? 1),
      onStep: (t, def) => this.gameFx.step(t, def),
    });
    this.gameFx = new GameFx(this.scene, this.camera, this.mannequin);
    this.scene.add(this.player.group);

    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), ...FORJA_BLOOM);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.stats = { fps: 0, frameMs: 0, calls: 0, triangles: 0, particles: 0 };
    this.fpsFrames = 0; this.fpsTime = 0;
    this.pixelScale = 600;

    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.contextLost = true; this.listeners.onContextLost?.(); });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.listeners.onContextRestored?.(); });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.applySettings();
  }

  buildStage() {
    this.hemi = new THREE.HemisphereLight(0xdde6f0, 0x2a2f38, 1.6);
    this.key = new THREE.DirectionalLight(0xffffff, 1.4);
    this.key.position.set(-3, 6, 4);
    this.rim = new THREE.DirectionalLight(0x9fc4e8, 0.7);
    this.rim.position.set(4, 3, -5);
    this.scene.add(this.hemi, this.key, this.rim);

    this.floorMat = new THREE.MeshLambertMaterial({ color: 0x121821 });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.name = 'piso';
    this.scene.add(this.floor);
    this.grid = null;
    this.scene.fog = new THREE.Fog(0x0d1117, 12, 38);
  }

  rebuildGrid(c1, c2) {
    if (this.grid) { this.scene.remove(this.grid); this.grid.geometry.dispose(); this.grid.material.dispose(); }
    this.grid = new THREE.GridHelper(40, 80, c1, c2);
    this.grid.position.y = 0.002;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.55;
    this.grid.material.depthWrite = false;
    this.scene.add(this.grid);
  }

  applySettings() {
    const s = this.settings, pal = BACKGROUNDS[s.background] || BACKGROUNDS.dark;
    this.scene.background = new THREE.Color(pal.bg);
    this.scene.fog.color.set(pal.fog);
    this.floorMat.color.set(pal.floor);
    this.rebuildGrid(pal.grid1, pal.grid2);
    this.grid.visible = s.grid;
    this.mannequin.root.visible = s.mannequin;
    this.mannequin.setMarkersVisible(s.markers);
    this.resize();
  }

  set(key, value) {
    this.settings[key] = value;
    this.applySettings();
  }

  // view: 'frente' (padrão) ou 'lado' (3/4, para golpes e rajadas para a frente)
  frameCamera(view = this.view || 'frente') {
    this.view = view;
    // telas baixas (celular deitado) aproximam um pouco a câmera
    const k = this.container && this.container.clientHeight < 420 ? 0.78 : 1;
    if (view === 'lado') {
      this.camera.position.set(5.2 * k, 1.1 + 0.8 * k, 3.4 * k);
      this.controls.target.set(0, 1.05, 1.1);
    } else {
      this.camera.position.set(1.6 * k, 1.1 + 0.65 * k, 5.4 * k);
      this.controls.target.set(0, 1.05, 0);
    }
    this.controls.update();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    const pr = Math.min(window.devicePixelRatio || 1, this.settings.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const bufferH = h * pr;
    this.pixelScale = bufferH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  // Um quadro: avança o tempo do efeito (dt real limitado), renderiza e mede.
  frame(dt) {
    if (this.contextLost) return;
    const start = performance.now();
    this.controls.update();
    this.player.advance(dt);
    const { particles } = this.player.render();
    this.renderer.info.reset();
    // com efeitos do jogo na tela, o bloom usa os valores do jogo (bem mais fraco e com limiar alto);
    // com o do Forja as chamas somadas estouram a imagem inteira
    const B = this.gameFx.active ? GAME_BLOOM : FORJA_BLOOM;
    this.bloom.strength = B[0]; this.bloom.radius = B[1]; this.bloom.threshold = B[2];
    if (this.settings.bloom) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    const info = this.renderer.info.render;
    this.stats.calls = info.calls;
    this.stats.triangles = info.triangles;
    this.stats.particles = particles + this.gameFx.liveCount;
    this.stats.frameMs = performance.now() - start;
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.stats.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0; this.fpsTime = 0;
    }
  }

  memoryInfo() {
    const m = this.renderer.info.memory;
    return { geometries: m.geometries, textures: m.textures, programs: this.renderer.info.programs?.length ?? 0 };
  }
}
