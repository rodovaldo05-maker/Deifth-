// OVERDRIVE — Cenários naturais (deserto, floresta): terreno por campo de distância até a pista,
// vegetação/rochas instanciadas, horizonte (mesetas/montanhas), céu diurno/entardecer e temas de iluminação.
import * as THREE from 'three';
import * as TX from './textures.js';
import { rng, smoothstep, clamp } from '../physics/math.js';

// ---------- temas (iluminação, névoa, céu) ----------
export const THEMES = {
  city: {
    fog: [0x0d0b1c, 0.0016], hemi: [0x7a86c8, 0x1a1422, 0.75], sun: [0xa9bcff, 0.9], sunDir: [-0.4, 0.8, -0.6],
    exposure: 1.0, env: 'night', headlights: true,
  },
  desert: {
    fog: [0xc98a63, 0.00085], hemi: [0xffc49a, 0x6b3a22, 0.9], sun: [0xffb27a, 2.6], sunDir: [0.55, 0.22, -0.8],
    exposure: 0.95, env: 'sunset', headlights: false,
    sky: { top: 0x1f1d4a, mid: 0xb5487a, hor: 0xff9a52, sun: 0xffd2a0, sunSize: 0.9995, haze: 0.55, clouds: 0.25 },
  },
  tri: {
    fog: [0xbcd0e0, 0.0006], hemi: [0xd4e4f5, 0x4a4630, 0.75], sun: [0xfff2dc, 2.4], sunDir: [0.4, 0.6, -0.7],
    exposure: 0.92, env: 'day', headlights: false,
    sky: { top: 0x2a6ac4, mid: 0x86b8e8, hor: 0xe4eef4, sun: 0xfff6e0, sunSize: 0.9997, haze: 0.4, clouds: 0.45 },
  },
  forest: {
    fog: [0xa9c2d6, 0.0007], hemi: [0xc4dcf5, 0x34421f, 0.7], sun: [0xfff0d4, 2.3], sunDir: [0.45, 0.55, -0.7],
    exposure: 0.92, env: 'day', headlights: false,
    sky: { top: 0x2c6cc0, mid: 0x7fb4e8, hor: 0xd8e8f2, sun: 0xfff6e0, sunSize: 0.9997, haze: 0.35, clouds: 0.55 },
  },
};

// ---------- ruído determinístico ----------
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }

// ---------- campo de distância até a pista (amostras reduzidas, busca por grade) ----------
export function makeTrackField(track) {
  const step = 2, xs = [], zs = [], ys = [], hw = [], idx = [];
  for (let i = 0; i < track.N; i += step) { xs.push(track.px[i]); zs.push(track.pz[i]); ys.push(track.py[i]); hw.push(track.hw[i]); idx.push(i); }
  const n = xs.length, cell = 60, grid = new Map();
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (let k = 0; k < n; k++) {
    minx = Math.min(minx, xs[k]); maxx = Math.max(maxx, xs[k]); minz = Math.min(minz, zs[k]); maxz = Math.max(maxz, zs[k]);
    const key = Math.floor(xs[k] / cell) * 9973 + Math.floor(zs[k] / cell);
    (grid.get(key) || grid.set(key, []).get(key)).push(k);
  }
  const out = { d: 0, y: 0, hw: 0, i: 0 };
  const nearest = (x, z) => {
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 40 && (best < 0 || (r - 1) * cell < Math.sqrt(bd)); r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const arr = grid.get((gx + a) * 9973 + (gz + b));
        if (!arr) continue;
        for (const k of arr) { const dd = (xs[k] - x) ** 2 + (zs[k] - z) ** 2; if (dd < bd) { bd = dd; best = k; } }
      }
    }
    if (best < 0) { out.d = 1e5; out.y = 0; out.hw = 7; out.i = 0; return out; }
    out.d = Math.sqrt(bd); out.y = ys[best]; out.hw = hw[best]; out.i = idx[best];
    return out;
  };
  return { nearest, bounds: { minx, maxx, minz, maxz }, center: [(minx + maxx) / 2, (minz + maxz) / 2] };
}

// ---------- geometria utilitária ----------
function mergeGeos(geos) {
  const parts = geos.map((g) => { const c = g.userData.color; const ng = g.index ? g.toNonIndexed() : g; ng.userData.color = c; return ng; });
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    const c = g.userData.color || [1, 1, 1];
    for (let i = 0; i < g.attributes.position.count; i++) col.set(c, (o + i) * 3);
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return m;
}
const tint = (g, c) => { g.userData.color = c; return g; };

function jitterGeo(g, amt, seed) {
  const R = rng(seed), p = g.attributes.position, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let j = map.get(k); if (!j) { j = [(R() - 0.5) * amt, (R() - 0.5) * amt, (R() - 0.5) * amt]; map.set(k, j); }
    p.setXYZ(i, p.getX(i) + j[0], p.getY(i) + j[1], p.getZ(i) + j[2]);
  }
  g.computeVertexNormals();
  return g;
}

function grainTexture(base, var1, seed) {
  const S = 256, c = TX.canvas(S, S), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const R = rng(seed), id = g.getImageData(0, 0, S, S);
  for (let i = 0; i < id.data.length; i += 4) { const n = (R() - 0.5) * var1; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
  g.putImageData(id, 0, 0);
  return TX.tex(c, { repeat: [1, 1] });
}

// ---------- céu diurno / entardecer ----------
export function buildSky(theme) {
  const t = THEMES[theme].sky, sd = new THREE.Vector3(...THEMES[theme].sunDir).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(t.top) }, mid: { value: new THREE.Color(t.mid) }, hor: { value: new THREE.Color(t.hor) },
      sunC: { value: new THREE.Color(t.sun) }, sunDir: { value: sd }, sunSize: { value: t.sunSize }, haze: { value: t.haze }, clouds: { value: t.clouds },
    },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vp; uniform vec3 top, mid, hor, sunC, sunDir; uniform float sunSize, haze, clouds;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float y = vp.y;
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, y));
        c = mix(c, top, smoothstep(0.15, 0.75, y));
        float sd = max(dot(vp, sunDir), 0.0);
        c += sunC * (pow(sd, 8.0) * haze * 0.6 + pow(sd, 64.0) * 0.5);
        c = mix(c, sunC * 1.8, smoothstep(sunSize, sunSize + 0.0003, sd));
        if (y > 0.02 && clouds > 0.0) {
          vec2 uv = vp.xz / (y + 0.15) * 1.6;
          float cl = n(uv) * 0.55 + n(uv * 2.3) * 0.3 + n(uv * 5.1) * 0.15;
          cl = smoothstep(0.55, 0.85, cl) * clouds * smoothstep(0.02, 0.2, y);
          vec3 cc = mix(vec3(1.0), sunC, 0.35) * (0.75 + 0.35 * pow(sd, 4.0));
          c = mix(c, cc, cl);
        }
        c = mix(c, hor * 0.9, smoothstep(0.02, -0.1, y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 16), mat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  return sky;
}

// ---------- cenário natural completo ----------
export function buildNature(track, root, opts = {}) {
  const theme = track.def.theme;
  const tri = theme === 'tri';
  const desert = theme === 'desert';
  // Tríplice: bioma pelo trecho de pista mais próximo (1 deserto, 2 gelo, 3 floresta)
  const bioAt = (x, z) => (tri ? track.biomeAt(field.nearest(x, z).i) : desert ? 1 : 3);
  const R = rng(desert ? 77 : 91);
  const field = makeTrackField(track);
  const runoff = track.runoff;
  const canyon = track.zones.find((z) => z.type === 'canyon');
  const inCanyon = (i) => !!canyon && (canyon.i0 <= canyon.i1 ? i >= canyon.i0 && i <= canyon.i1 : i >= canyon.i0 || i <= canyon.i1);
  const base = track.def.groundY ?? 0;
  const [cx, cz] = field.center;

  // altura do terreno: perto da pista acompanha o asfalto, longe vira duna/morro
  const height = (x, z) => {
    const n = field.nearest(x, z);
    const wallD = n.hw + runoff;
    const near = n.y - 0.4;
    let far;
    if (tri) {
      far = base + fbm(x * 0.005, z * 0.005) * 7 + fbm(x * 0.02 + 40, z * 0.02) * 1.6;
      far += Math.max(0, Math.hypot(x - cx, z - cz) - 1300) * 0.08;
    } else if (desert) {
      far = base + fbm(x * 0.006, z * 0.006) * 9 + fbm(x * 0.02 + 40, z * 0.02) * 2.2;
      far += Math.max(0, Math.hypot(x - cx, z - cz) - 900) * 0.03;
    } else {
      far = base + fbm(x * 0.004, z * 0.004) * 30 + fbm(x * 0.015, z * 0.015) * 6;
      far += Math.max(0, Math.hypot(x - cx, z - cz) - 650) * 0.12;
    }
    const t = smoothstep(wallD + 6, wallD + (desert ? 60 : 45), n.d);
    let h = near + (far - near) * t;
    if (desert && inCanyon(n.i)) {
      const wallT = smoothstep(wallD + 4, wallD + 16, n.d) * (1 - smoothstep(wallD + 70, wallD + 120, n.d));
      h = Math.max(h, near + wallT * (22 + fbm(x * 0.05, z * 0.05) * 6));
    }
    if (n.d < wallD + 4) h = Math.min(h, near);
    return h;
  };

  // ---------- malha de terreno ----------
  const b = field.bounds, margin = desert ? 650 : 520;
  const x0 = b.minx - margin, x1 = b.maxx + margin, z0 = b.minz - margin, z1 = b.maxz + margin;
  // nas bordas da malha o relevo converge para uma altura fixa, que continua no plano distante (sem degrau)
  const H_EDGE = base + (desert ? 3 : 30);
  const heightEdge = (x, z) => {
    const h = height(x, z);
    const e = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    const w = smoothstep(0, 220, e);
    return H_EDGE + (h - H_EDGE) * w;
  };
  const res = opts.quality >= 2 ? 9 : opts.quality >= 1 ? 13 : 18;
  const nx = Math.ceil((x1 - x0) / res) + 1, nz = Math.ceil((z1 - z0) / res) + 1;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  const hs = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * res, z = z0 + j * res, k = j * nx + i;
    const hh = heightEdge(x, z); hs[k] = hh;
    pos[k * 3] = x; pos[k * 3 + 1] = hh; pos[k * 3 + 2] = z;
    uv[k * 2] = x / 24; uv[k * 2 + 1] = z / 24;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b2 = a + 1, c = a + nx, d = c + 1;
    idx.push(a, c, b2, b2, c, d);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  tg.setIndex(idx); tg.computeVertexNormals();
  const nor = tg.attributes.normal.array;
  const sand = new THREE.Color(0xd09a62), sandDark = new THREE.Color(0xb57a48), rock = new THREE.Color(0x8c4a2c), rockDark = new THREE.Color(0x5e2e1c);
  const grass = new THREE.Color(0x4d7a2e), grassDark = new THREE.Color(0x2f5420), dirt = new THREE.Color(0x6e5a3c), stone = new THREE.Color(0x7a7d78);
  const tmp = new THREE.Color();
  for (let k = 0; k < nx * nz; k++) {
    const slope = 1 - nor[k * 3 + 1];
    const x = pos[k * 3], z = pos[k * 3 + 2];
    const nn = fbm(x * 0.03, z * 0.03) * 0.5 + 0.5;
    const bio = tri ? bioAt(x, z) : 0;
    if (bio === 2) {
      tmp.setRGB(0.9, 0.93, 0.97).lerp(new THREE.Color(0.72, 0.8, 0.9), nn * 0.6).lerp(stone, smoothstep(0.35, 0.7, slope) * 0.6);
    } else if (desert || bio === 1) {
      tmp.copy(sand).lerp(sandDark, nn * 0.7);
      tmp.lerp(rock, smoothstep(0.12, 0.35, slope)).lerp(rockDark, smoothstep(0.45, 0.8, slope) * 0.7);
    } else {
      tmp.copy(grass).lerp(grassDark, nn);
      tmp.lerp(dirt, smoothstep(0.25, 0.45, slope) * 0.8).lerp(stone, smoothstep(0.5, 0.8, slope));
    }
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grainTexture('#d8d8d8', 50, 5), roughness: 0.95, metalness: 0 });
  tmat.map.wrapS = tmat.map.wrapT = THREE.RepeatWrapping;
  const terrain = new THREE.Mesh(tg, tmat); terrain.receiveShadow = true; root.add(terrain);
  // plano distante até o horizonte: moldura de 4 faixas ao redor da malha (não cobre a área da pista)
  {
    const E = 6000, y = H_EDGE - 0.05;
    const fm = new THREE.MeshStandardMaterial({ color: desert ? 0xc28a55 : 0x3f6a2b, roughness: 1 });
    const strip = (ax, az, bx, bz) => {
      const g = new THREE.PlaneGeometry(bx - ax, bz - az); g.rotateX(-Math.PI / 2); g.translate((ax + bx) / 2, y, (az + bz) / 2);
      root.add(new THREE.Mesh(g, fm));
    };
    strip(x0 - E, z0 - E, x1 + E, z0 + 1); strip(x0 - E, z1 - 1, x1 + E, z1 + E);
    strip(x0 - E, z0, x0 + 1, z1); strip(x1 - 1, z0, x1 + E, z1);
  }
  const heightAt = (x, z) => {
    const fi = (x - x0) / res, fj = (z - z0) / res;
    const i = clamp(Math.floor(fi), 0, nx - 2), j = clamp(Math.floor(fj), 0, nz - 2), u = fi - i, v = fj - j;
    const a = hs[j * nx + i], b2 = hs[j * nx + i + 1], c = hs[(j + 1) * nx + i], d = hs[(j + 1) * nx + i + 1];
    return u + v < 1 ? a + (b2 - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b2 - d) * (1 - v);
  };

  // ---------- espalhamento ----------
  const scatter = (count, minOff, maxOff, bias = 1.6) => {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 8) {
      const i = Math.floor(R() * track.N), sd = R() < 0.5 ? -1 : 1;
      const off = track.hw[i] + runoff + minOff + Math.pow(R(), bias) * (maxOff - minOff);
      const p = track.pointAt(i * track.ds, sd * off);
      const x = p.x + (R() - 0.5) * 10, z = p.z + (R() - 0.5) * 10;
      const n = field.nearest(x, z);
      if (n.d < n.hw + runoff + minOff) continue;
      if (x < x0 + 20 || x > x1 - 20 || z < z0 + 20 || z > z1 - 20) continue;
      out.push([x, heightAt(x, z), z]);
    }
    return out;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const instanced = (geo, mat, pts, scaleFn, shadow = true) => {
    const im = new THREE.InstancedMesh(geo, mat, pts.length);
    pts.forEach((p, k) => {
      const [sx, sy, sz, sink] = scaleFn(k);
      q.setFromAxisAngle(Y, R() * Math.PI * 2);
      m4.compose(p3.set(p[0], p[1] - (sink || 0), p[2]), q, s3.set(sx, sy, sz));
      im.setMatrixAt(k, m4);
    });
    im.castShadow = shadow; im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    root.add(im);
    return im;
  };
  const vcMat = (rough = 0.85) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 });
  const dens = opts.quality >= 2 ? 1 : opts.quality >= 1 ? 0.55 : 0.25;

  // rochas (ambos)
  const rockGeo = jitterGeo(new THREE.IcosahedronGeometry(1, 1), 0.45, 3);
  tint(rockGeo, desert ? [0.62, 0.34, 0.22] : [0.48, 0.48, 0.45]);
  const rockPts = scatter(Math.round((desert ? 520 : 260) * dens), 2, desert ? 220 : 160, 2.2);
  instanced(mergeGeos([rockGeo]), vcMat(0.9), rockPts, () => { const s = 0.6 + Math.pow(R(), 3) * 5; return [s * (0.8 + R() * 0.6), s * (0.5 + R() * 0.5), s * (0.8 + R() * 0.6), s * 0.25]; });

  const keep = (want) => (pts) => (tri ? pts.filter((p) => { const bb = bioAt(p[0], p[2]); return want.includes(bb); }) : pts);
  const onlyDesert = keep([1]), onlyForest = keep([3]), onlyIce = keep([2]);
  if (tri) {
    // gelo: pinheiros nevados, blocos de gelo e montanhas brancas
    const trunkS = tint(new THREE.CylinderGeometry(0.18, 0.3, 3, 6).translate(0, 1.5, 0), [0.32, 0.24, 0.16]);
    const s1 = tint(new THREE.ConeGeometry(2.4, 4.0, 8).translate(0, 4.0, 0), [0.86, 0.9, 0.94]);
    const s2 = tint(new THREE.ConeGeometry(1.8, 3.4, 8).translate(0, 6.0, 0), [0.92, 0.95, 0.98]);
    instanced(mergeGeos([trunkS, s1, s2]), vcMat(0.8), onlyIce(scatter(Math.round(1800 * dens), 3, 190, 1.4)), () => { const s = 0.75 + R() * 0.7; return [s, s * (0.9 + R() * 0.4), s, 0.2]; });
    const ice = jitterGeo(new THREE.OctahedronGeometry(1, 0), 0.3, 31); tint(ice, [0.7, 0.86, 0.98]);
    instanced(mergeGeos([ice]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }), onlyIce(scatter(Math.round(300 * dens), 2, 120, 2)), () => { const s = 0.5 + R() * 2.2; return [s, s * (1 + R()), s, 0.2]; });
  }
  if (desert || tri) {
    // cactos
    const trunk = tint(new THREE.CylinderGeometry(0.32, 0.38, 4.2, 8).translate(0, 2.1, 0), [0.28, 0.46, 0.22]);
    const arm1 = tint(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 7).translate(0.75, 2.6, 0), [0.28, 0.46, 0.22]);
    const elb1 = tint(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 7).rotateZ(Math.PI / 2).translate(0.4, 1.9, 0), [0.28, 0.46, 0.22]);
    const arm2 = tint(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 7).translate(-0.7, 3.0, 0), [0.26, 0.43, 0.2]);
    const elb2 = tint(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 7).rotateZ(Math.PI / 2).translate(-0.38, 2.5, 0), [0.26, 0.43, 0.2]);
    instanced(mergeGeos([trunk, arm1, elb1, arm2, elb2]), vcMat(0.7), onlyDesert(scatter(Math.round(260 * dens), 4, 180)), () => { const s = 0.7 + R() * 0.7; return [s, s * (0.8 + R() * 0.5), s, 0]; });
    // arbustos secos
    const bush = jitterGeo(new THREE.IcosahedronGeometry(1, 0), 0.5, 9);
    tint(bush, [0.55, 0.45, 0.28]);
    instanced(mergeGeos([bush]), vcMat(1), onlyDesert(scatter(Math.round(700 * dens), 1, 140)), () => { const s = 0.35 + R() * 0.6; return [s * 1.3, s * 0.7, s * 1.3, 0.1]; }, false);
    // mesetas no horizonte
    const mesas = [];
    for (let k = 0; k < (tri ? 0 : 28); k++) {
      const a = k / 28 * Math.PI * 2 + R() * 0.15, rad = 1400 + R() * 900;
      const r = 80 + R() * 220, hgt = 60 + R() * 160;
      const g = jitterGeo(new THREE.CylinderGeometry(r * 0.85, r * 1.15, hgt, 9, 3), r * 0.12, 20 + k);
      g.translate(cx + Math.cos(a) * rad, H_EDGE + hgt / 2 - 10, cz + Math.sin(a) * rad);
      tint(g, [0.66 + R() * 0.1, 0.33, 0.2]);
      mesas.push(g);
    }
    if (mesas.length) root.add(new THREE.Mesh(mergeGeos(mesas), vcMat(1)));
  }
  if (!desert) {
    // pinheiros (tronco + 3 cones) e árvores de copa
    const trunkG = tint(new THREE.CylinderGeometry(0.18, 0.3, 3, 6).translate(0, 1.5, 0), [0.36, 0.24, 0.14]);
    const c1 = tint(new THREE.ConeGeometry(2.6, 4.2, 8).translate(0, 4.2, 0), [0.16, 0.34, 0.16]);
    const c2 = tint(new THREE.ConeGeometry(2.0, 3.6, 8).translate(0, 6.3, 0), [0.18, 0.38, 0.18]);
    const c3 = tint(new THREE.ConeGeometry(1.3, 3.0, 8).translate(0, 8.2, 0), [0.2, 0.42, 0.2]);
    const pine = mergeGeos([trunkG, c1, c2, c3]);
    const pinePts = onlyForest(scatter(Math.round(2400 * dens), 2.5, 190, 1.4));
    instanced(pine, vcMat(0.9), pinePts, () => { const s = 0.75 + R() * 0.75; return [s * (0.85 + R() * 0.3), s * (0.9 + R() * 0.5), s * (0.85 + R() * 0.3), 0.2]; });
    const leafy = [tint(new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6).translate(0, 1.3, 0), [0.4, 0.28, 0.16])];
    for (let k = 0; k < 5; k++) leafy.push(tint(jitterGeo(new THREE.IcosahedronGeometry(1.4 + R() * 0.6, 1), 0.4, 40 + k).translate((R() - 0.5) * 2, 3.4 + R() * 1.6, (R() - 0.5) * 2), [0.24 + R() * 0.08, 0.46 + R() * 0.1, 0.18]));
    instanced(mergeGeos(leafy), vcMat(0.85), onlyForest(scatter(Math.round(700 * dens), 3, 160)), () => { const s = 0.8 + R() * 0.6; return [s, s, s, 0.2]; });
    // montanhas no horizonte
    const mts = [];
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * Math.PI * 2 + R() * 0.2, rad = 1500 + R() * 900;
      const r = 300 + R() * 350, hgt = 220 + R() * 380;
      const g = jitterGeo(new THREE.ConeGeometry(r, hgt, 10, 4), r * 0.1, 60 + k);
      g.translate(cx + Math.cos(a) * rad, H_EDGE + hgt / 2 - 20, cz + Math.sin(a) * rad);
      tint(g, tri && k % 2 ? [0.86, 0.9, 0.95] : [0.24, 0.36 + R() * 0.06, 0.3]);
      mts.push(g);
    }
    root.add(new THREE.Mesh(mergeGeos(mts), vcMat(1)));
  }
  return { heightAt };
}

// texturas de faixa de escape (areia / grama)
export function runoffTexture(theme) {
  const S = 256, c = TX.canvas(S, S), g = c.getContext('2d');
  if (theme === 'snow') {
    g.fillStyle = '#e8eef4'; g.fillRect(0, 0, S, S);
    const R0 = rng(21), id0 = g.getImageData(0, 0, S, S);
    for (let i = 0; i < id0.data.length; i += 4) { const n = (R0() - 0.5) * 18; id0.data[i] += n; id0.data[i + 1] += n; id0.data[i + 2] += n * 0.6; }
    g.putImageData(id0, 0, 0);
    return TX.tex(c, { repeat: [1, 1] });
  }
  g.fillStyle = theme === 'desert' ? '#c99561' : '#4b7a2c'; g.fillRect(0, 0, S, S);
  const R = rng(13), id = g.getImageData(0, 0, S, S);
  for (let i = 0; i < id.data.length; i += 4) { const n = (R() - 0.5) * 40; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n * (theme === 'desert' ? 0.8 : 0.5); }
  g.putImageData(id, 0, 0);
  if (theme !== 'desert') for (let k = 0; k < 900; k++) { g.strokeStyle = `rgba(${40 + R() * 40},${90 + R() * 60},${30 + R() * 20},.7)`; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - 4 - R() * 6); g.stroke(); }
  else for (let k = 0; k < 40; k++) { g.strokeStyle = 'rgba(150,100,60,.25)'; g.lineWidth = 2; const y = R() * S; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * .3, y + 8, S * .6, y - 8, S, y); g.stroke(); }
  return TX.tex(c, { repeat: [1, 1] });
}
