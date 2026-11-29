// Ambiente de reflexão (PMREM) gerado proceduralmente: céu noturno com painéis neon/luzes de rua
// para reflexos convincentes na pintura sem depender de HDRIs externos.
import * as THREE from 'three';

export function buildEnvMap(renderer, mode = 'night') {
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(mode === 'night' ? 0x070a18 : mode === 'studio' ? 0x2a2f38 : 0x5f8fd0) }, mid: { value: new THREE.Color(mode === 'night' ? 0x281a48 : mode === 'studio' ? 0x15181d : 0xd9b38c) }, bot: { value: new THREE.Color(mode === 'night' ? 0x050608 : 0x1a1c20) } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vp; void main(){ float h = normalize(vp).y; vec3 c = h>0.0 ? mix(mid, top, pow(h,0.6)) : mix(mid, bot, pow(-h,0.4)); gl_FragColor = vec4(c,1.0); }',
  }));
  scene.add(sky);
  const add = (color, intensity, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, y * 0.3, 0); scene.add(m);
  };
  if (mode === 'studio') {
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
  } else {
    add(0xfff3dd, 6, 8, 8, 20, 30, 10);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}
