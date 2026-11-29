// Hilltop District — 3D model of the preferred master plan.
// Building footprints, trees and the ground drawing come from the plan PDF
// (src/plan-data.js, src/tex.js). Heights are illustrative.
// Units: 1 = 100 ft. North is -z, east is +x.
import * as THREE from 'three';
import { PLAN } from './plan-data.js';
import { TODAY, PLANTEX } from './tex.js';

const PAPER = new THREE.Color('#eee8dc');
const FT = 250 / 72 / 100;                 // plan points -> world units
const C0 = { x: 800, y: 560 };             // plan point used as world origin
const wx = (px) => (px - C0.x) * FT;
const wz = (py) => (py - C0.y) * FT;
// extent of the aerial on the plan sheet (points)
const SHEET = { x0: 0, x1: 1583.8, y0: 65.28, y1: 1099.13 };

const USES = {
  housing: { color: '#ecd9a2', floor: 0.115 },
  retail:  { color: '#e8b3a4', floor: 0.15 },
  office:  { color: '#a8cdcb', floor: 0.13 },
  hotel:   { color: '#d6a5c8', floor: 0.115 },
  civic:   { color: '#96648f', floor: 0.14 },
  parking: { color: '#d9d5cb', floor: 0.105 },
};
const ORDER = ['parking', 'housing', 'retail', 'civic', 'office', 'hotel'];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The site is close to flat; the ground climbs to the hill on the western edge.
function H(x, z) {
  const hx = wx(215), hz = wz(545);
  let h = 1.55 * Math.exp(-(((x - hx) ** 2) / 34 + ((z - hz) ** 2) / 60));
  h += 0.7 * Math.exp(-(((x - wx(120)) ** 2) / 20 + ((z - wz(330)) ** 2) / 26));
  h *= 1 + 0.07 * Math.sin(x * 1.3 + z * 0.8) + 0.05 * Math.sin(z * 1.9 - x * 0.7);
  return h;
}

export function createScene(canvas, labelLayer) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 300);

  scene.add(new THREE.AmbientLight(0xfff8ee, 0.42));
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6dccb, 0.95));
  const fill = new THREE.DirectionalLight(0xf3ecdf, 0.4);
  fill.position.set(-10, 6, 12); scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.2);
  sun.position.set(16, 20, -13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 90 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.5;
  scene.add(sun);

  /* ground: the real aerial, cross-fading to the plan drawing */
  const loader = new THREE.TextureLoader();
  const prep = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const texToday = prep(loader.load(TODAY)), texPlan = prep(loader.load(PLANTEX));
  const GW = (SHEET.x1 - SHEET.x0) * FT, GD = (SHEET.y1 - SHEET.y0) * FT;
  const gx = (wx(SHEET.x0) + wx(SHEET.x1)) / 2, gz = (wz(SHEET.y0) + wz(SHEET.y1)) / 2;
  const ggeo = new THREE.PlaneGeometry(GW, GD, mobile ? 120 : 200, mobile ? 80 : 130);
  ggeo.rotateX(-Math.PI / 2); ggeo.translate(gx, 0, gz);
  const gp = ggeo.getAttribute('position');
  for (let i = 0; i < gp.count; i++) gp.setY(i, H(gp.getX(i), gp.getZ(i)));
  ggeo.computeVertexNormals();
  const gU = { uPlan: { value: 1 }, tPlan: { value: texPlan } };
  const gmat = new THREE.MeshStandardMaterial({ map: texToday, roughness: 1, metalness: 0, transparent: true });
  gmat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, gU);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPlan;\nuniform sampler2D tPlan;')
      .replace('#include <map_fragment>', `
        vec4 texA = texture2D(map, vMapUv);
        vec4 texB = texture2D(tPlan, vMapUv);
        diffuseColor.rgb *= mix(texA.rgb, texB.rgb, uPlan);
        vec2 e = min(vMapUv, 1.0 - vMapUv);
        diffuseColor.a *= smoothstep(0.0, 0.16, e.x) * smoothstep(0.0, 0.2, e.y);`);
  };
  const ground = new THREE.Mesh(ggeo, gmat);
  ground.receiveShadow = true; ground.renderOrder = -1;
  scene.add(ground);

  /* buildings: every footprint in the plan, extruded */
  const R = rng(261022);
  const groups = {};
  const baseColor = {}, WHITE = new THREE.Color('#f4f0e7');
  for (const use of ORDER) {
    const list = PLAN.polys[use] || [];
    const geos = [];
    for (const p of list) {
      const shape = new THREE.Shape(p.o.map(([x, y]) => new THREE.Vector2(wx(x), -wz(y))));
      for (const h of p.h) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(wx(x), -wz(y)))));
      const height = p.f * USES[use].floor * (0.96 + R() * 0.08);
      const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);                              // shape (x, -z) -> world (x, y up, z)
      let base = 1e9;
      for (const [x, y] of p.o) base = Math.min(base, H(wx(x), wz(y)));
      g.translate(0, base, 0);
      // keep the base where it is while the mesh scales in y
      const pos = g.getAttribute('position');
      const rise = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) { rise[i] = pos.getY(i) - base > 0.001 ? 1 : 0; }
      g.setAttribute('aRise', new THREE.BufferAttribute(rise, 1));
      g.setAttribute('aDelay', new THREE.BufferAttribute(new Float32Array(pos.count).fill(clamp01(Math.hypot(wx(p.c[0]) - 1, wz(p.c[1])) / 18)), 1));
      geos.push(g.toNonIndexed());
    }
    if (!geos.length) continue;
    // merge
    let n = 0; for (const g of geos) n += g.getAttribute('position').count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n), D = new Float32Array(n);
    let o = 0;
    for (const g of geos) {
      const c = g.getAttribute('position').count;
      P.set(g.getAttribute('position').array, o * 3); N.set(g.getAttribute('normal').array, o * 3);
      A.set(g.getAttribute('aRise').array, o); D.set(g.getAttribute('aDelay').array, o); o += c;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    merged.setAttribute('aRise', new THREE.BufferAttribute(A, 1));
    merged.setAttribute('aDelay', new THREE.BufferAttribute(D, 1));
    const u = { uBuild: { value: 1 } };
    // top vertices need their own base height: store it instead of guessing
    const baseAttr = new Float32Array(n);
    { let q = 0; for (const g of geos) { const pos = g.getAttribute('position'); let b = 1e9; for (let i = 0; i < pos.count; i++) b = Math.min(b, pos.getY(i)); for (let i = 0; i < pos.count; i++) baseAttr[q++] = b; } }
    merged.setAttribute('aBase', new THREE.BufferAttribute(baseAttr, 1));
    const inject2 = (s) => {
      s.uniforms.uBuild = u.uBuild;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aRise;\nattribute float aDelay;\nattribute float aBase;\nuniform float uBuild;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float k = clamp(uBuild * 1.6 - aDelay * 0.6, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
          if (aRise > 0.5) transformed.y = mix(aBase + 0.004, position.y, k);
          if (k <= 0.0) transformed = vec3(0.0, -60.0, 0.0);   // not built yet: keep the footprint out of sight`);
    };
    const mat = new THREE.MeshStandardMaterial({ color: USES[use].color, roughness: 0.9 });
    mat.onBeforeCompile = inject2;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = inject2;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    groups[use] = { mesh, u };
    baseColor[use] = new THREE.Color(USES[use].color);
  }

  /* trees, at the positions drawn on the plan */
  const TR = rng(77);
  const T = PLAN.trees.map(([x, y]) => ({ x: wx(x), z: wz(y), s: 0.085 + TR() * 0.045, t: clamp01(Math.hypot(wx(x) - 1, wz(y)) / 18) }));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xb9c79a, roughness: 1, flatShading: true }), T.length);
  trees.castShadow = true; trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(trees);

  /* town square: plaza, stage, festoon lights, market stalls and a crowd */
  const SQ = { x: wx(862), z: wz(494) };
  const square = new THREE.Group(); square.position.set(SQ.x, H(SQ.x, SQ.z), SQ.z); scene.add(square);
  const sqMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
  const addBox = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sqMat(c)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; square.add(m); return m; };
  { const plaza = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), sqMat(0xead9bf)); plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.012; plaza.receiveShadow = true; square.add(plaza);
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), sqMat(0xc3d08f)); lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, 0.016, 0.1); lawn.receiveShadow = true; square.add(lawn); }
  addBox(0.44, 0.045, 0.24, 0, 0.022, -0.42, 0xd9c7a8);                 // stage deck
  addBox(0.44, 0.2, 0.02, 0, 0.145, -0.53, 0xf2ece0);                   // back wall
  addBox(0.52, 0.025, 0.32, 0, 0.27, -0.42, 0xb5532b);                  // canopy
  for (const [px, pz] of [[-0.23, -0.3], [0.23, -0.3], [-0.23, -0.53], [0.23, -0.53]]) addBox(0.018, 0.25, 0.018, px, 0.145, pz, 0x6b5a48);
  const stallColors = [0xd98a62, 0x7fa39c, 0xe2c26a, 0xc98aa5, 0x8fae7a, 0xd98a62];
  stallColors.forEach((c, i) => { const a = 0.55 + i * 0.42, r = 0.5; addBox(0.085, 0.05, 0.085, Math.sin(a) * r * (i % 2 ? 1 : -1), 0.04, Math.cos(a) * r * 0.75 + 0.08, 0xf2ece0); addBox(0.105, 0.018, 0.105, Math.sin(a) * r * (i % 2 ? 1 : -1), 0.078, Math.cos(a) * r * 0.75 + 0.08, c); });
  addBox(0.012, 0.36, 0.012, 0, 0.18, 0.12, 0x6b5a48);                   // light mast
  const bulbsN = 72, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd28a }), bulbsN);
  { let bi = 0; for (let s = 0; s < 6; s++) { const a = (s / 6) * Math.PI * 2 + 0.3; for (let j = 1; j <= 12; j++) { const t = j / 12, sag = Math.sin(t * Math.PI) * 0.05;
      o3t(bulbs, bi++, Math.sin(a) * 0.58 * t, 0.36 - 0.16 * t - sag, 0.12 + Math.cos(a) * 0.58 * t); } } }
  square.add(bulbs);
  const crowdN = mobile ? 90 : 150, crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0085, 0.022, 2, 6), new THREE.MeshStandardMaterial({ roughness: 1 }), crowdN);
  const CR = rng(4242), crowdData = [], pal = [0xb5532b, 0x3f5d57, 0xe2c26a, 0xf4efe6, 0x6b7a54, 0x35363a, 0xc98aa5, 0x7c8fb0];
  for (let i = 0; i < crowdN; i++) {
    const near = CR() < 0.72, a = (CR() - 0.5) * (near ? 1.9 : 6.28), r = near ? 0.1 + Math.pow(CR(), 0.7) * 0.34 : 0.2 + CR() * 0.36;
    crowdData.push({ x: Math.sin(a) * r, z: near ? -0.26 + Math.cos(a) * r * 0.9 + 0.12 : 0.1 + Math.cos(a) * r, ph: CR() * 6.28, sp: 2 + CR() * 3 });
    crowd.setColorAt(i, new THREE.Color(pal[Math.floor(CR() * pal.length)]));
  }
  crowd.castShadow = true; square.add(crowd);
  function o3t(mesh, i, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }

  /* freeway traffic on the 215 */
  const CARS = mobile ? 20 : 34;
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.055, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x8d8778, roughness: 1 }), CARS);
  const zA = wz(SHEET.y0) + 3, zB = wz(SHEET.y1) - 3, span = zB - zA;
  const carData = Array.from({ length: CARS }, (_, i) => { const r = rng(900 + i); return { dir: i % 2 ? 1 : -1, off: r() * span, v: 2.0 + r() * 1.1, lane: (r() < 0.5 ? 0.07 : -0.07) }; });
  scene.add(cars);

  /* labels (positions in plan points) */
  const LABELS = [
    { t: '215 Freeway', p: [1322, 470], g: 'roads', big: true },
    { t: 'Haun Rd', p: [933, 760], g: 'roads' },
    { t: 'Garbani Rd', p: [858, 378], g: 'proads' },
    { t: 'Sherman Rd', p: [590, 640], g: 'proads' },
    { t: 'Garbani Rd', p: [700, 262], g: 'today' },
    { t: 'Wickerd Rd', p: [700, 1008], g: 'today' },
    { t: 'Hillside park', p: [415, 610], g: 'nature' },
    { t: 'Potential future park', p: [616, 950], g: 'nature' },
    { t: 'Hotel', p: [1216, 395], g: 'places', y: 0.8 },
    { t: 'Offices', p: [1172, 300], g: 'places', y: 0.85 },
    { t: 'Retail', p: [893, 440], g: 'places', y: 0.4 },
    { t: 'Town square', p: [862, 494], g: 'places', y: 0.48 },
    { t: 'Civic', p: [800, 640], g: 'places', y: 0.5 },
    { t: 'Housing', p: [640, 505], g: 'places', y: 0.7 },
    { t: 'Housing', p: [516, 500], g: 'places', y: 0.7 },
  ].map((l) => {
    const el = document.createElement('span');
    el.className = 'label3d' + (l.big ? ' label3d--big' : '');
    el.innerHTML = `<i></i>${l.t}`;
    labelLayer.appendChild(el);
    const x = wx(l.p[0]), z = wz(l.p[1]);
    return { ...l, el, v: new THREE.Vector3(x, H(x, z) + (l.y || 0.06), z) };
  });

  /* state */
  const goal = {
    az: 2.3, el: 0.42, dist: 54, tx: 0, ty: 0.2, tz: 0,
    plan: 1, build: 1, trees: 1,
    lRoads: 0, lNature: 0, lPlaces: 0, shift: 0, rise: 0,
  };
  const cur = { ...goal };
  const extra = { az: 0, el: 0, spin: 0 };
  let zone = null, zoneMix = 0, lastTrees = -1;
  const o3 = new THREE.Object3D(), tmpC = new THREE.Color();

  function applyTrees() {
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      const k = Math.max(0.0005, smooth(cur.trees * 1.5 - t.t * 0.5));
      const s = t.s * k;
      o3.position.set(t.x, H(t.x, t.z) + s * 0.95, t.z); o3.scale.set(s, s * 1.15, s); o3.rotation.set(0, t.x * 3.1, 0);
      o3.updateMatrix(); trees.setMatrixAt(i, o3.matrix);
    }
    trees.instanceMatrix.needsUpdate = true;
  }

  let w = 0, h = 0;
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : w / h < 1.25 ? 36 : 28;
    camera.updateProjectionMatrix();
  }

  const clock = new THREE.Clock();
  const v3 = new THREE.Vector3();
  const FWY = wx(1318);
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime;
    const k = 1 - Math.pow(0.0018, dt);
    for (const key in goal) cur[key] += (goal[key] - cur[key]) * k;
    zoneMix += ((zone ? 1 : 0) - zoneMix) * k;

    const az = cur.az + extra.az + extra.spin, el = Math.min(1.5, Math.max(0.12, cur.el + extra.el));
    camera.position.set(
      cur.tx + cur.dist * Math.sin(az) * Math.cos(el),
      cur.ty + cur.dist * Math.sin(el),
      cur.tz + cur.dist * Math.cos(az) * Math.cos(el));
    camera.lookAt(cur.tx, cur.ty, cur.tz);
    camera.setViewOffset(w, h, -cur.shift * w, cur.rise * h, w, h);

    gU.uPlan.value = smooth(cur.plan);
    for (const use in groups) {
      const g = groups[use];
      g.u.uBuild.value = cur.build;
      g.mesh.visible = cur.build > 0.02;
      const target = !zone || zone === 'open' || zone === use || (zone === 'square' && use === 'retail') ? baseColor[use] : WHITE;
      tmpC.copy(baseColor[use]).lerp(target, zoneMix);
      g.mesh.material.color.copy(tmpC);
    }
    if (Math.abs(cur.trees - lastTrees) > 0.0006) { applyTrees(); lastTrees = cur.trees; }

    const sqK = smooth((cur.build - 0.55) / 0.4);
    square.visible = sqK > 0.01; square.scale.setScalar(Math.max(0.001, sqK * 1.25));
    if (square.visible) {
      for (let i = 0; i < crowdN; i++) { const c = crowdData[i]; o3.position.set(c.x, 0.03 + Math.abs(Math.sin(time * c.sp + c.ph)) * 0.008, c.z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); crowd.setMatrixAt(i, o3.matrix); }
      crowd.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < CARS; i++) {
      const c = carData[i];
      const z = zA + ((c.off + time * c.v * c.dir + span * 40) % span);
      const x = FWY + c.dir * 0.2 + c.lane;
      o3.position.set(x, H(x, z) + 0.05, z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1);
      o3.updateMatrix(); cars.setMatrixAt(i, o3.matrix);
    }
    cars.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);

    for (const l of LABELS) {
      const pl = smooth(cur.plan);
      const op = l.g === 'roads' ? cur.lRoads : l.g === 'proads' ? cur.lRoads * pl : l.g === 'today' ? cur.lRoads * (1 - pl) : l.g === 'nature' ? cur.lNature : cur.lPlaces;
      v3.copy(l.v).project(camera);
      const vis = op > 0.02 && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      l.el.style.opacity = vis ? op.toFixed(3) : '0';
      if (vis) l.el.style.transform = `translate3d(${((v3.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v3.y * 0.5 + 0.5) * h).toFixed(1)}px,0)`;
    }
    return az;
  }

  resize();
  return { goal, cur, extra, frame, resize, setZone(z) { zone = z; }, snap() { Object.assign(cur, goal); } };
}
