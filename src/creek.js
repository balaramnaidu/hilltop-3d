// Creek study: an illustrative 3D diorama of the creek corridor.
// One channel, two characters: an active water creek with stepped pools, falls and a
// footbridge, and a dry creek (bioswale) of river rock and native planting that fills
// when it rains. Units are arbitrary; nothing here is to scale.
import * as THREE from 'three';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const X0 = -4.6, X1 = 4.6, Z0 = -2.9, Z1 = 2.9, BASE = -0.7;
const WEIRS = [-1.45, 1.55];
const LEVELS = [0.36, 0.25, 0.14];             // pool surfaces, west to east
const BANK = 0.58;

const cz = (x) => 0.55 * Math.sin(x * 0.62 + 0.4) + 0.16 * Math.sin(x * 1.7);
const halfW = (x) => 0.6 + 0.1 * Math.sin(x * 1.1 + 1);
const poolOf = (x) => (x < WEIRS[0] ? 0 : x < WEIRS[1] ? 1 : 2);
function level(x) {
  // pool level with a short smooth step at each weir
  let l = LEVELS[0];
  l += (LEVELS[1] - LEVELS[0]) * smoothstep(WEIRS[0] - 0.08, WEIRS[0] + 0.08, x);
  l += (LEVELS[2] - LEVELS[1]) * smoothstep(WEIRS[1] - 0.08, WEIRS[1] + 0.08, x);
  return l;
}
const bed = (x) => level(x) - 0.2;
const noise = (x, z) => Math.sin(x * 3.1 + z * 1.7) * Math.sin(z * 2.3 - x * 0.9) + 0.5 * Math.sin(x * 7.3 - z * 5.1);
function channel(x, z) { const d = Math.abs(z - cz(x)); return smoothstep(halfW(x) + 0.42, halfW(x) - 0.04, d); }
function height(x, z) {
  const t = channel(x, z);
  const bank = BANK + 0.018 * noise(x, z) + 0.05 * smoothstep(2.2, 2.9, Math.abs(z - cz(x)));
  const b = bed(x) + 0.012 * noise(x * 2.4, z * 2.4);
  return bank * (1 - t) + b * t;
}
const pathD = (x) => halfW(x) + 0.95;        // walkway centre, north bank (-z)

function waterNormals() {
  const n = 128, data = new Uint8Array(n * n * 4), h = new Float32Array(n * n), r = rng(7);
  const waves = Array.from({ length: 18 }, () => ({ kx: Math.round((r() - 0.5) * 12), ky: Math.round((r() - 0.5) * 12), p: r() * 6.28, a: 0.3 + r() }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0; for (const w of waves) v += w.a * Math.sin(((w.kx * x + w.ky * y) / n) * 6.283 + w.p);
    h[y * n + x] = v;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x - 1 + n) % n)];
    const dy = h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x];
    const v = new THREE.Vector3(-dx * 0.35, -dy * 0.35, 1).normalize(), i = (y * n + x) * 4;
    data[i] = (v.x * 0.5 + 0.5) * 255; data[i + 1] = (v.y * 0.5 + 0.5) * 255; data[i + 2] = (v.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, n); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  return tex;
}
function foamTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'), r = rng(3);
  g.clearRect(0, 0, 64, 128);
  for (let i = 0; i < 90; i++) {
    const x = r() * 64, w = 1 + r() * 3, a = 0.25 + r() * 0.6;
    g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, r() * 128, w, 18 + r() * 60);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCreek(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

  // golden-hour light
  scene.add(new THREE.HemisphereLight(0xb9cbe0, 0x5a4632, 1.25));
  const sun = new THREE.DirectionalLight(0xffc48a, 3.2);
  sun.position.set(-7, 4.2, 4.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 30 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fb4d8, 0.5); fill.position.set(6, 3, -5); scene.add(fill);

  const world = new THREE.Group(); scene.add(world);
  const R = rng(11);
  const col = new THREE.Color(), tmp = new THREE.Color();

  /* ---- ground slab ---- */
  const SX = 184, SZ = 116;
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, SX, SZ); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const GRASS = [new THREE.Color('#7b8a48'), new THREE.Color('#99994f'), new THREE.Color('#b5a160')];
  const EARTH = new THREE.Color('#8f7556'), ROCK = new THREE.Color('#c4b69e'), PATH = new THREE.Color('#d8c9ab');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), t = channel(x, z), d = Math.abs(z - cz(x));
    let y = height(x, z);
    const n = noise(x * 1.8, z * 1.8) * 0.5 + 0.5;
    col.copy(GRASS[0]).lerp(GRASS[1], n).lerp(GRASS[2], smoothstep(0.75, 1, noise(x * 0.7 + 3, z * 0.9)) * 0.7);
    col.lerp(EARTH, smoothstep(0.15, 0.55, t) * (1 - smoothstep(0.75, 0.95, t)));
    tmp.copy(ROCK).offsetHSL(0, 0, (noise(x * 9, z * 9)) * 0.04);
    col.lerp(tmp, smoothstep(0.7, 0.95, t));
    const pd = Math.abs((cz(x) - z) - pathD(x));
    if (z < cz(x) && pd < 0.22) { const k = smoothstep(0.22, 0.17, pd); col.lerp(PATH, k); y = y * (1 - k) + (BANK + 0.01) * k; }
    pos.setY(i, y);
    colors.set([col.r, col.g, col.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true; ground.castShadow = true; world.add(ground);

  // cut-away sides: soil layers under the surface
  const skirtMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const LAYERS = [new THREE.Color('#6d5843'), new THREE.Color('#8d7456'), new THREE.Color('#a48a66'), new THREE.Color('#7c6449')];
  function skirt(points) {
    const v = [], c = [], idx = [];
    points.forEach(([x, z], i) => {
      const top = height(x, z);
      const ys = [top, top - 0.06, BASE * 0.35, BASE * 0.7, BASE];
      ys.forEach((y, j) => { v.push(x, y, z); const k = j === 0 ? new THREE.Color('#5d6b3a') : LAYERS[Math.min(j - 1, 3)]; c.push(k.r, k.g, k.b); });
      if (i) for (let j = 0; j < 4; j++) { const a = (i - 1) * 5 + j, b = i * 5 + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, skirtMat); m.material.side = THREE.DoubleSide; m.receiveShadow = true; world.add(m);
  }
  const edge = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  skirt(edge(SX, (t) => [X0 + t * (X1 - X0), Z1]));
  skirt(edge(SX, (t) => [X1 - t * (X1 - X0), Z0]));
  skirt(edge(SZ, (t) => [X0, Z0 + t * (Z1 - Z0)]));
  skirt(edge(SZ, (t) => [X1, Z1 - t * (Z1 - Z0)]));
  const base = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 0.5, 0.08, Z1 - Z0 + 0.5), new THREE.MeshStandardMaterial({ color: 0x2a2b25, roughness: 0.8 }));
  base.position.y = BASE - 0.04; base.receiveShadow = true; world.add(base);

  /* ---- rocks ---- */
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) { const k = 0.82 + R() * 0.32; rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k, rp.getZ(i) * k); }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const rocks = [];
  const addRock = (x, z, r, flat, tint) => rocks.push({ x, z, r, flat, tint });
  for (let i = 0; i < 150; i++) {                     // boulders along both banks
    const x = X0 + 0.15 + R() * (X1 - X0 - 0.3), side = R() < 0.5 ? -1 : 1;
    addRock(x, cz(x) + side * (halfW(x) + (R() - 0.35) * 0.35), 0.08 + R() * 0.16, 0.65, 0);
  }
  WEIRS.forEach((wx) => {                               // stone weirs that make the falls
    for (let z = cz(wx) - halfW(wx) - 0.2; z <= cz(wx) + halfW(wx) + 0.2; z += 0.17) addRock(wx + (R() - 0.5) * 0.06, z, 0.12 + R() * 0.05, 0.85, 0);
  });
  for (let i = 0; i < 1100; i++) {                     // river-rock bed
    const x = X0 + 0.1 + R() * (X1 - X0 - 0.2), z = cz(x) + (R() - 0.5) * 2 * (halfW(x) + 0.05);
    if (channel(x, z) < 0.7) continue;
    addRock(x, z, 0.03 + R() * 0.045, 0.5, 1);
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  const SAND = [new THREE.Color('#c9a679'), new THREE.Color('#b99468'), new THREE.Color('#d8bc92')];
  const PEB = [new THREE.Color('#bdb5a6'), new THREE.Color('#9d968a'), new THREE.Color('#d4cab8'), new THREE.Color('#a8957a')];
  rocks.forEach((r, i) => {
    e.set(R() * 3, R() * 3, R() * 3); q.setFromEuler(e);
    s.set(r.r * (0.9 + R() * 0.5), r.r * r.flat, r.r * (0.9 + R() * 0.4));
    p.set(r.x, height(r.x, r.z) + r.r * r.flat * 0.35, r.z);
    rockMesh.setMatrixAt(i, m4.compose(p, q, s));
    rockMesh.setColorAt(i, (r.tint ? PEB : SAND)[Math.floor(R() * (r.tint ? 4 : 3))]);
  });
  rockMesh.castShadow = true; rockMesh.receiveShadow = true; world.add(rockMesh);

  /* ---- planting ---- */
  function scatter(n, geo, mat, place) {
    const items = [];
    for (let i = 0; i < n * 4 && items.length < n; i++) { const it = place(); if (it) items.push(it); }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((it, i) => { mesh.setMatrixAt(i, m4.compose(it.p, it.q || q.identity(), it.s)); if (it.c) mesh.setColorAt(i, it.c); });
    mesh.castShadow = true; mesh.receiveShadow = true; world.add(mesh); return mesh;
  }
  const onBank = (dMin, dMax) => {
    const x = X0 + 0.2 + R() * (X1 - X0 - 0.4), side = R() < 0.5 ? -1 : 1, d = dMin + R() * (dMax - dMin);
    const z = cz(x) + side * (halfW(x) + d);
    if (z < Z0 + 0.15 || z > Z1 - 0.15) return null;
    if (z < cz(x) && Math.abs((cz(x) - z) - pathD(x)) < 0.3) return null;   // keep the walk clear
    return { x, z, y: height(x, z) };
  };
  const LAV = [new THREE.Color('#8f6cc0'), new THREE.Color('#a985d6'), new THREE.Color('#7a5aa8')];
  scatter(240, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), () => {
    const b = onBank(0.05, 0.8); if (!b) return null; const r = 0.032 + R() * 0.03;
    return { p: new THREE.Vector3(b.x, b.y + r * 0.9, b.z), s: new THREE.Vector3(r, r * 1.7, r), c: LAV[Math.floor(R() * 3)] };
  });
  const FLOW = [new THREE.Color('#d8466f'), new THREE.Color('#e8833a'), new THREE.Color('#f0c24a')];
  scatter(110, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), () => {
    const b = onBank(0.1, 1.3); if (!b) return null; const r = 0.022 + R() * 0.022;
    return { p: new THREE.Vector3(b.x, b.y + r * 0.8, b.z), s: new THREE.Vector3(r, r, r), c: FLOW[Math.floor(R() * 3)] };
  });
  const GRS = [new THREE.Color('#d0b57c'), new THREE.Color('#b9a46a'), new THREE.Color('#c8c08a')];
  scatter(170, new THREE.ConeGeometry(1, 1, 6, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), () => {
    const b = onBank(-0.05, 1.6); if (!b) return null; const r = 0.03 + R() * 0.03, h = 0.1 + R() * 0.12;
    e.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3);
    return { p: new THREE.Vector3(b.x, b.y + h / 2 - 0.01, b.z), q: new THREE.Quaternion().setFromEuler(e), s: new THREE.Vector3(r, h, r), c: GRS[Math.floor(R() * 3)] };
  });
  // agave rosettes
  const agaveGeo = new THREE.ConeGeometry(0.022, 0.2, 4); agaveGeo.translate(0, 0.1, 0);
  const agaves = [];
  for (let i = 0; i < 26; i++) { const b = onBank(0.15, 1.2); if (b) for (let k = 0; k < 9; k++) agaves.push({ b, a: (k / 9) * 6.28 + R() * 0.3, t: 0.5 + R() * 0.55 }); }
  const agaveMesh = new THREE.InstancedMesh(agaveGeo, new THREE.MeshStandardMaterial({ color: 0x7fa596, roughness: 0.6, flatShading: true }), agaves.length);
  agaves.forEach((a, i) => { e.set(Math.sin(a.a) * a.t, 0, -Math.cos(a.a) * a.t, 'XZY'); agaveMesh.setMatrixAt(i, m4.compose(p.set(a.b.x, a.b.y, a.b.z), q.setFromEuler(e), s.set(1, 1, 1))); });
  agaveMesh.castShadow = true; world.add(agaveMesh);

  // trees: sycamore/oak greens and a few crepe myrtles in bloom
  const trees = [];
  for (let i = 0; i < 60 && trees.length < 17; i++) {
    const b = onBank(1.35, 2.4); if (!b || trees.some((t) => Math.hypot(t.x - b.x, t.z - b.z) < 0.9)) continue;
    trees.push({ ...b, h: 0.5 + R() * 0.3, pink: R() < 0.14 });
  }
  const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.055, 1, 6), new THREE.MeshStandardMaterial({ color: 0x6b5139, roughness: 0.9 }), trees.length);
  const blobs = [];
  trees.forEach((t, i) => {
    trunkMesh.setMatrixAt(i, m4.compose(p.set(t.x, t.y + t.h / 2, t.z), q.identity(), s.set(1, t.h, 1)));
    for (let k = 0; k < 5; k++) blobs.push({ t, dx: (R() - 0.5) * 0.3, dy: R() * 0.2, dz: (R() - 0.5) * 0.3, r: 0.13 + R() * 0.09 });
  });
  trunkMesh.castShadow = true; world.add(trunkMesh);
  const LEAF = [new THREE.Color('#6f8a3c'), new THREE.Color('#87a046'), new THREE.Color('#a9ae52')], PINK = [new THREE.Color('#c9577f'), new THREE.Color('#d9799a')];
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), blobs.length);
  blobs.forEach((b, i) => {
    canopy.setMatrixAt(i, m4.compose(p.set(b.t.x + b.dx, b.t.y + b.t.h + b.dy, b.t.z + b.dz), q.identity(), s.set(b.r, b.r * 0.85, b.r)));
    canopy.setColorAt(i, (b.t.pink ? PINK : LEAF)[Math.floor(R() * (b.t.pink ? 2 : 3))]);
  });
  canopy.castShadow = true; canopy.receiveShadow = true; world.add(canopy);

  // lamp posts along the walk
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2b2a26, roughness: 0.5, metalness: 0.4 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb45c, emissiveIntensity: 2.4 });
  for (let x = X0 + 0.6; x < X1 - 0.3; x += 1.15) {
    const z = cz(x) - pathD(x) - 0.27, y = height(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6), lampMat); post.position.set(x, y + 0.21, z); post.castShadow = true; world.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), glowMat); bulb.position.set(x, y + 0.44, z); world.add(bulb);
  }

  /* ---- footbridge over the middle pool ---- */
  const BX = 0.25, bc = cz(BX), span = halfW(BX) + 0.55, rise = 0.26;
  const bridge = new THREE.Group(); world.add(bridge);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f2b27, roughness: 0.45, metalness: 0.6 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 0.9 });
  const arc = (t) => new THREE.Vector3(BX, BANK + 0.03 + rise * Math.sin(Math.PI * t), bc - span + 2 * span * t);
  const N = 22;
  for (let i = 0; i < N; i++) {
    const a = arc(i / N), b = arc((i + 1) / N), mid = a.clone().add(b).multiplyScalar(0.5);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, a.distanceTo(b) + 0.004), deckMat);
    plank.position.copy(mid); plank.lookAt(b); plank.castShadow = true; plank.receiveShadow = true; bridge.add(plank);
  }
  [-0.16, 0.16].forEach((off) => {
    const pts = Array.from({ length: 24 }, (_, i) => arc(i / 23).add(new THREE.Vector3(off, 0.16, 0)));
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.009, 6), steel); rail.castShadow = true; bridge.add(rail);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => arc(i / 23).add(new THREE.Vector3(off, -0.03, 0)))), 48, 0.016, 6), steel); bridge.add(arch);
    for (let i = 1; i < 20; i++) { const a = arc(i / 20); const bal = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.16, 0.008), steel); bal.position.set(BX + off, a.y + 0.08, a.z); bridge.add(bal); }
    [0, 1].forEach((t) => {
      const a = arc(t), pier = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.11), stone);
      pier.position.set(BX + off * 1.15, a.y + 0.12, a.z + (t ? 0.05 : -0.05)); pier.castShadow = true; bridge.add(pier);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), glowMat); lamp.position.set(pier.position.x, a.y + 0.3, pier.position.z); bridge.add(lamp);
    });
  });

  /* ---- water: three stepped pools, falls at each weir ---- */
  const nrm = waterNormals();
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f6c74, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.8, normalMap: nrm, normalScale: new THREE.Vector2(0.35, 0.35) });
  const pools = [];
  const bounds = [[X0, WEIRS[0]], [WEIRS[0], WEIRS[1]], [WEIRS[1], X1]];
  bounds.forEach(([a, b], i) => {
    const g = new THREE.PlaneGeometry(b - a, Z1 - Z0 - 0.02); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, waterMat); m.position.set((a + b) / 2, LEVELS[i], 0); m.receiveShadow = true; world.add(m);
    pools.push({ mesh: m, top: LEVELS[i], low: bed((a + b) / 2) - 0.07 });
  });
  // water faces where the channel meets the cut-away ends
  const endFaces = [X0, X1].map((x, k) => {
    const w = halfW(x) * 2 + 0.6, h = LEVELS[k ? 2 : 0] - bed(x) + 0.02;
    const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY(k ? Math.PI / 2 : -Math.PI / 2);
    const m = new THREE.Mesh(g, waterMat); m.position.set(x + (k ? -0.004 : 0.004), bed(x) - 0.01, cz(x)); world.add(m);
    return { mesh: m, h };
  });
  const foam = foamTexture();
  const fallMat = new THREE.MeshBasicMaterial({ map: foam, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, color: 0xe9f3f2 });
  const falls = WEIRS.map((wx, i) => {
    const h = LEVELS[i] - LEVELS[i + 1] + 0.05, w = halfW(wx) * 1.5;
    const g = new THREE.PlaneGeometry(w, h); g.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(g, fallMat); m.position.set(wx + 0.11, LEVELS[i + 1] + h / 2 - 0.02, cz(wx)); world.add(m);
    const splash = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    splash.rotation.x = -Math.PI / 2; splash.scale.set(0.16, w * 0.45, 1); splash.position.set(wx + 0.22, LEVELS[i + 1] + 0.004, cz(wx)); world.add(splash);
    return { m, splash };
  });

  /* ---- state ---- */
  const CLEAR = new THREE.Color(0x2f6c74), STORM = new THREE.Color(0x587480);
  const st = { fill: 1, goal: 1, storm: 0, stormUntil: 0 };
  let mode = 'water';
  function setMode(m) {
    mode = m; st.stormUntil = 0;
    st.goal = m === 'water' ? 1 : 0;
  }
  function storm() {
    if (mode !== 'dry') return;
    st.goal = 0.75; st.stormUntil = performance.now() + 5200;
  }

  /* ---- camera + interaction ---- */
  let w = 0, h = 0, az = 0.75, el = 0.62, vaz = 0, dragging = false, px = 0, py = 0, lastDrag = 0;
  function resize() {
    const r = canvas.getBoundingClientRect(); w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  canvas.addEventListener('pointerdown', (ev) => { dragging = true; px = ev.clientX; py = ev.clientY; canvas.setPointerCapture(ev.pointerId); canvas.classList.add('is-dragging'); });
  canvas.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    vaz = -(ev.clientX - px) * 0.006; az += vaz; el = Math.max(0.25, Math.min(1.2, el + (ev.clientY - py) * 0.004));
    px = ev.clientX; py = ev.clientY; lastDrag = performance.now();
  });
  const end = () => { dragging = false; canvas.classList.remove('is-dragging'); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  const clock = new THREE.Clock();
  let t = 0;
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()); t += dt;
    const now = performance.now();
    if (st.stormUntil && now > st.stormUntil) { st.stormUntil = 0; st.goal = 0; }
    const k = 1 - Math.pow(0.12, dt);
    st.fill += (st.goal - st.fill) * k * 0.9;
    st.storm += ((mode === 'dry' ? 1 : 0) - st.storm) * k;
    pools.forEach((pl) => {
      const y = pl.low + (pl.top - pl.low) * st.fill;
      pl.mesh.position.y = y; pl.mesh.visible = st.fill > 0.03;
    });
    endFaces.forEach((f) => { f.mesh.scale.y = Math.max(0.001, st.fill); f.mesh.visible = st.fill > 0.03; });
    waterMat.color.copy(CLEAR).lerp(STORM, st.storm);
    waterMat.opacity = 0.8 + 0.12 * st.storm;
    const fallsOn = clamp01((st.fill - 0.55) / 0.4);
    falls.forEach((f) => { f.m.material.opacity = 0.85 * fallsOn; f.m.visible = fallsOn > 0.01; f.splash.material.opacity = 0.5 * fallsOn; f.splash.visible = f.m.visible; });
    foam.offset.y = -t * 0.9;
    nrm.offset.set(t * 0.035, t * 0.012);

    if (!dragging) { vaz *= Math.pow(0.04, dt); az += vaz; if (now - lastDrag > 3000) az += dt * 0.05; }
    const tall = w / h < 1, dist = tall ? 23 : 19;
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(0, tall ? 0.1 : -0.1, 0);
    renderer.render(scene, camera);
  }
  resize();
  return { frame, resize, setMode, storm, get mode() { return mode; } };
}
