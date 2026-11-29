// Ambiente de reflexão (PMREM) gerado proceduralmente: céu noturno com painéis neon/luzes de rua
// para reflexos convincentes na pintura sem depender de HDRIs externos.
import * as THREE from 'three';

export function buildEnvMap(renderer, mode = 'night') {
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color({ night: 0x070a18, studio: 0x2a2f38, sunset: 0x2a2352, day: 0x3f82d4 }[mode] ?? 0x5f8fd0) },
      mid: { value: new THREE.Color({ night: 0x281a48, studio: 0x15181d, sunset: 0xff9256, day: 0xd4e6f2 }[mode] ?? 0xd9b38c) },
      bot: { value: new THREE.Color({ night: 0x050608, studio: 0x1a1c20, sunset: 0x6a3a22, day: 0x3d4a32 }[mode] ?? 0x1a1c20) },
    },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vp; void main(){ float h = normalize(vp).y; vec3 c = h>0.0 ? mix(mid, top, pow(h,0.6)) : mix(mid, bot, pow(-h,0.4)); gl_FragColor = vec4(c,1.0); }',
  }));
  scene.add(sky);
  const add = (color, intensity, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, y * 0.3, 0); scene.add(m);
  };
  if (mode === 'showroom') {
    // estúdio escuro: tiras longas nas laterais (linhas de reflexo na lataria), teto apagado
    sky.material.uniforms.top.value.set(0x05070b); sky.material.uniforms.mid.value.set(0x0d121b); sky.material.uniforms.bot.value.set(0x07090d);
    const strip = (c, i, w, h, x, y, z, rx = 0) => { add(c, i, w, h, x, y, z); const m = scene.children[scene.children.length - 1]; if (rx) m.rotation.x = rx; };
    strip(0xffffff, 2.4, 36, 1.4, 0, 7, -24);
    strip(0xffffff, 2.4, 36, 1.4, 0, 7, 24);
    strip(0xeaf2ff, 1.6, 1.4, 30, 26, 6, 0);
    strip(0xfff1e2, 1.3, 1.4, 30, -26, 6, 0);
    strip(0x9fb8ff, 0.35, 40, 10, 0, 26, 0, Math.PI / 2); // teto bem fraco: só um gradiente no capô/teto
    strip(0x39d8ff, 0.8, 60, 0.5, 0, 0.6, 30);
    strip(0x39d8ff, 0.8, 60, 0.5, 0, 0.6, -30);
  } else if (mode === 'studio') {
    add(0xffffff, 3.2, 30, 3, 0, 22, 0); // softbox superior
    scene.children[scene.children.length - 1].rotation.x = Math.PI / 2;
    add(0xffffff, 1.8, 14, 6, 0, 6, -28);
    add(0xdfeaff, 1.4, 8, 14, 28, 6, 4);
    add(0xffe9d6, 1.2, 8, 14, -28, 6, 4);
    add(0x39d8ff, 1.0, 20, 0.6, 0, 1.5, 30);
    add(0xa56cff, 0.9, 20, 0.6, 0, 1.5, -30);
  } else if (mode === 'night') {
    // faixas de luz de rua e letreiros neon
    const cols = [0x39d8ff, 0xff3db8, 0xa56cff, 0xffb547, 0x48e39b, 0xff4659];
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, r = 32 + (i % 3) * 5;
      add(cols[i % cols.length], 1.6 + (i % 4) * 0.5, 2 + (i % 5), 0.6 + (i % 3) * 1.2, Math.cos(a) * r, 2 + (i % 7) * 3, Math.sin(a) * r);
    }
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(0xffd8a0, 4, 1.2, 0.3, Math.cos(a) * 20, 14, Math.sin(a) * 20); }
    add(0x9db8ff, 1.2, 60, 2, 0, 30, 0); scene.children[scene.children.length - 1].rotation.x = Math.PI / 2;
  } else if (mode === 'sunset') {
    add(0xffc48a, 9, 9, 6, 30, 7, -40); // sol baixo
    add(0xff7a4a, 1.2, 80, 6, 0, 3, 45);
  } else if (mode === 'day') {
    add(0xfff6e0, 10, 8, 8, 25, 32, -30);
    add(0xffffff, 0.8, 60, 2, 0, 35, 0);
  } else {
    add(0xfff3dd, 6, 8, 8, 20, 30, 10);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}
