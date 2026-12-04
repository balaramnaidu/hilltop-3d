// Hilltop District — 3D model of the preferred master plan.
// Building footprints, trees and the ground drawing come from the plan PDF
// (src/plan-data.js, assets/img/tex-*.webp). Heights are illustrative.
// Units: 1 = 100 ft. North is -z, east is +x.
import * as THREE from 'three';
import { PLAN } from './plan-data.js';
import { createStreet } from './street.js';
import { createFamily } from './family.js';
import { createInterchange } from './interchange.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PAPER = new THREE.Color('#eee8dc');
const FT = 250 / 72 / 100;                 // plan points -> world units
const C0 = { x: 800, y: 560 };             // plan point used as world origin
const wx = (px) => (px - C0.x) * FT;
const wz = (py) => (py - C0.y) * FT;
// extent of the aerial on the plan sheet (points)
const SHEET = { x0: 0, x1: 1583.8, y0: 65.28, y1: 1099.13 };

// Main Street, north (Garbani Road) to south (the creek), centred between the shopfronts (plan points)
const MAIN_ST = [[787, 404], [797, 440], [803, 472], [805, 500], [803, 540], [798, 575], [792, 600], [781, 620], [770, 641], [763, 663], [764, 688]];

const USES = {
  housing: { color: '#ecd9a2', floor: 0.115 },
  retail:  { color: '#e8b3a4', floor: 0.15 },
  office:  { color: '#a8cdcb', floor: 0.13 },
  hotel:   { color: '#d6a5c8', floor: 0.115 },
  civic:   { color: '#96648f', floor: 0.14 },
  parking: { color: '#d9d5cb', floor: 0.105 },
};
const ORDER = ['parking', 'housing', 'retail', 'civic', 'office', 'hotel'];
// night: window colour, share of windows lit, and how bright the shopfront floor is
const WINDOWS = {
  housing: { c: '#ffc477', lit: 0.5,  shop: 0 },
  retail:  { c: '#ffcf8c', lit: 0.6,  shop: 1 },
  office:  { c: '#dbe6ff', lit: 0.62, shop: 0.2 },
  hotel:   { c: '#ffc27e', lit: 0.66, shop: 0.7 },
  civic:   { c: '#ffe0a8', lit: 0.7,  shop: 0.6 },
  parking: { c: '#8ea6c8', lit: 0.3,  shop: 0 },
};

// Lit windows, drawn in the shader from world position: bays along each wall, rows by floor.
// Far away the pattern averages out to a soft glow instead of shimmering.
const uNightShared = { value: 0 };
const uWalkS = { value: 0 };               // 0 aerial, 1 eye level (walk mode): adds daytime glass and floor lines
function injectWindows(s, u) {
  Object.assign(s.uniforms, { uNight: uNightShared, uWalk: uWalkS, uFloor: u.uFloor, uWin: u.uWin, uLit: u.uLit, uShop: u.uShop });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying float vHt;')
    .replace('#include <project_vertex>', 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal; vHt = transformed.y - aBase;\n#include <project_vertex>');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uNight; uniform float uWalk; uniform float uFloor; uniform vec3 uWin; uniform float uLit; uniform float uShop;
      varying vec3 vWP; varying vec3 vWN; varying float vHt;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uNight > 0.001 || uWalk > 0.001) {
        vec3 n = normalize(vWN);
        float side = 1.0 - smoothstep(0.3, 0.6, abs(n.y));
        vec2 tg = normalize(vec2(-n.z, n.x) + 1e-5);
        float s = dot(vWP.xz, tg) / 0.085;
        float f = vHt / uFloor;
        vec2 cell = vec2(floor(s), floor(f));
        vec2 q = fract(vec2(s, f));
        float wall = floor(dot(vWP.xz, normalize(n.xz + 1e-5)) * 3.0) + floor(atan(n.z, n.x) * 3.0) * 7.0;
        float r = h21(cell + vec2(wall * 1.7, wall * 0.31));
        float lit = step(1.0 - uLit, r);
        float win = smoothstep(0.1, 0.18, q.x) * smoothstep(0.9, 0.82, q.x) * smoothstep(0.16, 0.26, q.y) * smoothstep(0.84, 0.74, q.y);
        float far = smoothstep(0.3, 0.85, max(fwidth(s), fwidth(f)));
        float shop = uShop * (1.0 - step(1.0, f));
        float on = side * step(0.004, vHt);
        // daylight at eye level: glazing, tall shopfronts on the ground floor, a line at each floor
        float dayK = uWalk * (1.0 - uNight) * on * (1.0 - far);
        if (dayK > 0.001) {
          float sg = smoothstep(0.05, 0.1, q.x) * smoothstep(0.95, 0.9, q.x) * smoothstep(0.04, 0.1, q.y) * smoothstep(0.86, 0.78, q.y);
          float glass = clamp(win * (1.0 - shop) * 0.78 + sg * shop * 0.9, 0.0, 1.0);
          vec3 gc = vec3(0.28, 0.33, 0.38) + 0.07 * h21(cell + 3.3) + vec3(0.1, 0.09, 0.06) * smoothstep(0.5, 1.0, q.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, gc, glass * dayK);
          diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.045, q.y)) * 0.16 * dayK;
        }
        if (uNight > 0.001) {
          float pat = mix(win * lit * (0.7 + 0.6 * h21(cell + 9.1)), 0.42 * uLit, far);
          pat = max(pat, shop * mix(0.35 + 0.9 * win, 0.7, far));
          totalEmissiveRadiance += uWin * pat * on * uNight * 2.1;
        }
      }`);
}

// the building under the pointer glows clay; the phase being added glows gold
function injectSel(s) {
  Object.assign(s.uniforms, { uHover: uHoverS, uHi: uHiS });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aId;\nuniform float uHover;\nuniform float uHi;\nvarying float vSel;\nvarying float vNew;')
    .replace('#include <project_vertex>', 'vSel = 1.0 - step(0.5, abs(aId - uHover)); vNew = uHi > 0.5 ? 1.0 - step(0.5, abs(aPhase - uHi)) : 0.0;\n#include <project_vertex>');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vSel;\nvarying float vNew;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.85, 0.36, 0.14) * vSel * 0.62 + vec3(0.9, 0.68, 0.3) * vNew * 0.12;');
}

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

/* building sites: one per footprint, with an id, measured footprint area and an
   illustrative phase that follows the phasing strategy on the page (The path):
   1  creek corridor, first homes, compact core of food and daily needs around the Town Square
   2  main street fills in: remaining central retail, workplaces, civic, more housing
   3  hospitality, the freeway gateway east of Haun Road, the remaining blocks */
const SQ_PT = [862, 494];
const ACRE = (3.472 * 3.472) / 43560;      // plan point^2 -> acres
const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; };
const PREFIX = { housing: 'H', retail: 'R', office: 'O', hotel: 'K', civic: 'C', parking: 'P' };
export const SITES = [];
const siteOf = new Map();
{
  const d2 = (c, q) => Math.hypot(c[0] - q[0], c[1] - q[1]);
  for (const use of ORDER) {
    const list = (PLAN.polys[use] || []).map((p) => p);
    // number each use north to south, then west to east
    const sorted = [...list].sort((a, b) => (Math.round(a.c[1] / 40) - Math.round(b.c[1] / 40)) || (a.c[0] - b.c[0]));
    sorted.forEach((p, i) => {
      const site = { id: SITES.length, use, name: `${PREFIX[use]}-${String(i + 1).padStart(2, '0')}`, c: p.c,
        acres: (ringArea(p.o) - p.h.reduce((q, h) => q + ringArea(h), 0)) * ACRE, phase: 3 };
      SITES.push(site); siteOf.set(p, site);
    });
  }
  const of = (use) => SITES.filter((s) => s.use === use);
  of('housing').sort((a, b) => d2(a.c, SQ_PT) - d2(b.c, SQ_PT)).forEach((s, i, arr) => { s.phase = i < arr.length * 0.33 ? 1 : i < arr.length * 0.67 ? 2 : 3; });
  const retail = of('retail');
  retail.forEach((s) => { s.phase = s.c[0] > 940 ? 3 : 2; });
  retail.filter((s) => s.phase === 2).sort((a, b) => d2(a.c, SQ_PT) - d2(b.c, SQ_PT)).slice(0, 6).forEach((s) => { s.phase = 1; });
  of('office').forEach((s) => { s.phase = 2; });
  of('civic').forEach((s) => { s.phase = d2(s.c, SQ_PT) < 200 ? 2 : 3; });
  of('hotel').forEach((s) => { s.phase = 3; });
  const built = SITES.filter((s) => s.use !== 'parking');
  of('parking').forEach((s) => { let best = null, bd = 1e9; for (const o of built) { const d = d2(o.c, s.c); if (d < bd) { bd = d; best = o; } } s.phase = best ? best.phase : 3; });
}
export const PHASE_COUNT = [1, 2, 3].map((k) => SITES.filter((s) => s.phase === k && s.use !== 'parking').length);

// shared by every building material
const uPhaseS = { value: 3 }, uHoverS = { value: -1 }, uHiS = { value: 0 };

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

  const amb = new THREE.AmbientLight(0xfff8ee, 0.42); scene.add(amb);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe6dccb, 0.95); scene.add(hemi);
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
  // the two ground pictures are plain files (not inlined in the script), so the page shows sooner;
  // the ground stays hidden on the paper colour until both have arrived
  let groundLeft = 2, ground = null;
  const groundIn = () => { if (--groundLeft === 0 && ground) ground.visible = true; };
  const texToday = prep(loader.load('assets/img/tex-today.webp', groundIn, undefined, groundIn)), texPlan = prep(loader.load('assets/img/tex-plan.webp', groundIn, undefined, groundIn));
  const GW = (SHEET.x1 - SHEET.x0) * FT, GD = (SHEET.y1 - SHEET.y0) * FT;
  const gx = (wx(SHEET.x0) + wx(SHEET.x1)) / 2, gz = (wz(SHEET.y0) + wz(SHEET.y1)) / 2;
  const ggeo = new THREE.PlaneGeometry(GW, GD, mobile ? 120 : 200, mobile ? 80 : 130);
  ggeo.rotateX(-Math.PI / 2); ggeo.translate(gx, 0, gz);
  const gp = ggeo.getAttribute('position');
  for (let i = 0; i < gp.count; i++) gp.setY(i, H(gp.getX(i), gp.getZ(i)));
  ggeo.computeVertexNormals();
  const gU = { uPlan: { value: 1 }, tPlan: { value: texPlan }, uNight: { value: 0 } };
  const gmat = new THREE.MeshStandardMaterial({ map: texToday, roughness: 1, metalness: 0, transparent: true });
  gmat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, gU);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPlan;\nuniform float uNight;\nuniform sampler2D tPlan;')
      .replace('#include <map_fragment>', `
        vec4 texA = texture2D(map, vMapUv);
        vec4 texB = texture2D(tPlan, vMapUv);
        vec3 base = mix(texA.rgb, texB.rgb, uPlan);
        float lum = dot(base, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb *= mix(base, lum * vec3(0.42, 0.55, 1.0) * 0.62, uNight * 0.85);
        vec2 e = min(vMapUv, 1.0 - vMapUv);
        diffuseColor.a *= smoothstep(0.0, 0.16, e.x) * smoothstep(0.0, 0.2, e.y);`);
  };
  ground = new THREE.Mesh(ggeo, gmat);
  ground.receiveShadow = true; ground.renderOrder = -1; ground.visible = groundLeft === 0;
  scene.add(ground);

  /* buildings: every footprint in the plan, extruded */
  const R = rng(261022);
  const groups = {}, ROOFS = [];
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
      const site = siteOf.get(p);
      g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(pos.count).fill(site.id), 1));
      g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(pos.count).fill(site.phase), 1));
      geos.push(g.toNonIndexed());
      if (use !== 'parking') ROOFS.push({ o: p.o, top: base + height, phase: site.phase });
    }
    if (!geos.length) continue;
    // merge
    let n = 0; for (const g of geos) n += g.getAttribute('position').count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n), D = new Float32Array(n), I = new Float32Array(n), F = new Float32Array(n);
    let o = 0;
    for (const g of geos) {
      const c = g.getAttribute('position').count;
      P.set(g.getAttribute('position').array, o * 3); N.set(g.getAttribute('normal').array, o * 3);
      A.set(g.getAttribute('aRise').array, o); D.set(g.getAttribute('aDelay').array, o);
      I.set(g.getAttribute('aId').array, o); F.set(g.getAttribute('aPhase').array, o); o += c;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    merged.setAttribute('aRise', new THREE.BufferAttribute(A, 1));
    merged.setAttribute('aDelay', new THREE.BufferAttribute(D, 1));
    merged.setAttribute('aId', new THREE.BufferAttribute(I, 1));
    merged.setAttribute('aPhase', new THREE.BufferAttribute(F, 1));
    const u = { uBuild: { value: 1 } };
    // top vertices need their own base height: store it instead of guessing
    const baseAttr = new Float32Array(n);
    { let q = 0; for (const g of geos) { const pos = g.getAttribute('position'); let b = 1e9; for (let i = 0; i < pos.count; i++) b = Math.min(b, pos.getY(i)); for (let i = 0; i < pos.count; i++) baseAttr[q++] = b; } }
    merged.setAttribute('aBase', new THREE.BufferAttribute(baseAttr, 1));
    const inject2 = (s) => {
      s.uniforms.uBuild = u.uBuild; s.uniforms.uPhase = uPhaseS;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aRise;\nattribute float aDelay;\nattribute float aBase;\nattribute float aPhase;\nuniform float uBuild;\nuniform float uPhase;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float k = clamp(uBuild * 1.6 - aDelay * 0.6, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
          float kp = clamp((uPhase - aPhase + 0.85 - aDelay * 0.35) / 0.5, 0.0, 1.0); k = min(k, kp * kp * (3.0 - 2.0 * kp));
          if (aRise > 0.5) transformed.y = mix(aBase + 0.004, position.y, k);
          if (k <= 0.0) transformed = vec3(0.0, -60.0, 0.0);   // not built yet: keep the footprint out of sight`);
    };
    const mat = new THREE.MeshStandardMaterial({ color: USES[use].color, roughness: 0.9 });
    const W = WINDOWS[use];
    Object.assign(u, { uFloor: { value: USES[use].floor }, uWin: { value: new THREE.Color(W.c) }, uLit: { value: W.lit }, uShop: { value: W.shop } });
    mat.onBeforeCompile = (s) => { inject2(s); injectWindows(s, u); injectSel(s); };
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
  const CREEK_PTS = [[1025, 181], [998, 251], [975, 297], [940, 380], [907, 431], [871, 446], [861, 472], [866, 503], [851, 550], [861, 586], [827, 642], [784, 678], [732, 697], [711, 725], [681, 761], [650, 792], [626, 833], [611, 877], [603, 946]];
  const segDist = (x, y, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
  const treePhase = (x, y) => {
    for (let i = 0; i < CREEK_PTS.length - 1; i++) if (segDist(x, y, CREEK_PTS[i], CREEK_PTS[i + 1]) < 40) return 1;
    let best = 3, bd = 1e9; for (const st of SITES) { if (st.use === 'parking') continue; const d = Math.hypot(st.c[0] - x, st.c[1] - y); if (d < bd) { bd = d; best = st.phase; } }
    return best;
  };
  const T = PLAN.trees.map(([x, y]) => ({ x: wx(x), z: wz(y), s: 0.085 + TR() * 0.045, t: clamp01(Math.hypot(wx(x) - 1, wz(y)) / 18), p: treePhase(x, y) }));
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xb9c79a, roughness: 1, flatShading: true }), T.length);
  trees.castShadow = true; trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(trees);
  // trunks show at eye level, where the canopies lift off the ground
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.007, 1, 5).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1 }), T.length);
  trunks.castShadow = true; trunks.visible = false; scene.add(trunks);

  /* Town Square: plaza, stage, festoon lights, market stalls and a crowd */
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
  // a bigger crowd turns out for markets and festivals
  const crowdBase = mobile ? 90 : 150, crowdN = mobile ? 160 : 270, crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0085, 0.022, 2, 6), new THREE.MeshStandardMaterial({ roughness: 1 }), crowdN);
  const CR = rng(4242), crowdData = [], pal = [0xb5532b, 0x3f5d57, 0xe2c26a, 0xf4efe6, 0x6b7a54, 0x35363a, 0xc98aa5, 0x7c8fb0];
  for (let i = 0; i < crowdN; i++) {
    const near = CR() < 0.72, a = (CR() - 0.5) * (near ? 1.9 : 6.28), r = near ? 0.1 + Math.pow(CR(), 0.7) * 0.34 : 0.2 + CR() * 0.36;
    crowdData.push({ x: Math.sin(a) * r, z: near ? -0.26 + Math.cos(a) * r * 0.9 + 0.12 : 0.1 + Math.cos(a) * r, ph: CR() * 6.28, sp: 2 + CR() * 3 });
    crowd.setColorAt(i, new THREE.Color(pal[Math.floor(CR() * pal.length)]));
  }
  crowd.castShadow = true; square.add(crowd);
  function o3t(mesh, i, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }

  /* freeway traffic on the 215: little cars and trucks with a body, glass cabin and wheels */
  const CARS = mobile ? 26 : 48;
  const carGeo = (() => {
    const part = (g, x, y, z, shade) => { g.translate(x, y, z); const n = g.getAttribute('position').count, col = new Float32Array(n * 3).fill(shade); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
    const body = part(new THREE.BoxGeometry(0.086, 0.028, 0.2), 0, 0.024, 0, 1);
    const cabin = new THREE.BoxGeometry(0.074, 0.026, 0.1);
    { const p = cabin.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.78); } }
    part(cabin, 0, 0.051, -0.012, 0.16);
    const roof = part(new THREE.BoxGeometry(0.062, 0.004, 0.07), 0, 0.065, -0.014, 1);
    const wheels = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const w = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 8); w.rotateZ(Math.PI / 2); return part(w, sx * 0.041, 0.016, sz * 0.064, 0.06); });
    return mergeGeometries([body, cabin, roof, ...wheels].map((g) => g.toNonIndexed()));
  })();
  const cars = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }), CARS);
  const CAR_PAINT = [0xf2f2ef, 0xf2f2ef, 0x1d1e22, 0x1d1e22, 0xa9adb3, 0xa9adb3, 0x6d7178, 0x8e1f1f, 0x23406b, 0x4a5a4a, 0xc9b79a];
  const zA = wz(SHEET.y0) + 3, zB = wz(SHEET.y1) - 3, span = zB - zA;
  const carData = Array.from({ length: CARS }, (_, i) => {
    const r = rng(900 + i), truck = r() < 0.16;
    cars.setColorAt(i, new THREE.Color(truck ? 0xe9e6df : CAR_PAINT[Math.floor(r() * CAR_PAINT.length)]));
    const dir = i % 2 ? 1 : -1;
    // right-hand traffic, three lanes each way (lane centres 16, 28 and 40 ft from the median);
    // northbound keeps its outer lane clear for the family day story's car
    return { dir, off: r() * span, v: (truck ? 1.6 : 2.0) + r() * 1.1, lane: (dir > 0 ? [0.16, 0.28, 0.4] : [0.16, 0.28])[Math.floor(r() * (dir > 0 ? 3 : 2))], truck };
  });
  cars.castShadow = true;
  scene.add(cars);

  /* night: string lights, street lights, lit creek paths, headlights (additive glow sprites) */
  const glowU = { uNight: uNightShared, uScale: { value: 800 }, uTime: { value: 0 }, uWalk: uWalkS };
  // k: the uniform that fades a set of lights in (night for the everyday lights, an event for its own)
  const makeGlowMat = (k) => new THREE.ShaderMaterial({
    uniforms: { ...glowU, uNight: k }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute float aSize; attribute vec3 aColor; attribute float aTw;
      uniform float uNight; uniform float uScale; uniform float uTime; uniform float uWalk;
      varying vec3 vC; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float s = aSize * uScale / -mv.z * (1.0 - 0.45 * uWalk);
        gl_PointSize = clamp(s, 2.0, 120.0 - 60.0 * uWalk);
        float tw = 1.0 - aTw * (0.5 + 0.5 * sin(uTime * (1.3 + aTw * 2.0) + position.x * 37.0 + position.z * 23.0));
        vA = uNight * tw * clamp(s / 2.0, 0.3, 1.0);
        vC = aColor;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float halo = pow(1.0 - d, 2.6);
        float core = smoothstep(0.32, 0.0, d);
        vec3 c = vC * (halo * 1.1 + core * 1.5) * vA;
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
      }`,
  });
  const glowMat = makeGlowMat(uNightShared);
  function glowPoints(list, mat = glowMat) {
    const g = new THREE.BufferGeometry();
    const P3 = new Float32Array(list.length * 3), C3 = new Float32Array(list.length * 3), S = new Float32Array(list.length), Tw = new Float32Array(list.length);
    const c = new THREE.Color();
    list.forEach((p, i) => { P3.set([p.x, p.y, p.z], i * 3); c.set(p.c); C3.set([c.r, c.g, c.b], i * 3); S[i] = p.s; Tw[i] = p.tw || 0; });
    g.setAttribute('position', new THREE.BufferAttribute(P3, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(C3, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(S, 1));
    g.setAttribute('aTw', new THREE.BufferAttribute(Tw, 1));
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5;
    return pts;
  }
  // walk a polyline given in plan points; f(x, z, dirX, dirZ, distanceAlong)
  function walk(line, step, f) {
    const pts = line.map(([x, y]) => [wx(x), wz(y)]);
    let carry = 0, along = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let d = carry; d <= L; d += step) f(ax + dx * d, az + dz * d, dx, dz, along + d);
      carry = step - ((L - carry) % step); along += L;
    }
  }
  const lights = [];
  const at = (x, z, lift, c, s, tw) => lights.push({ x, y: H(x, z) + lift, z, c, s, tw });
  // street lights along the main roads (both sides), each with a soft pool of light under it
  const ROADS = [
    [[933, 252], [933, 850]],                                               // Haun Rd
    [[352, 253], [928, 253]],
    [[362, 769], [928, 769]],
    [[588, 567], [923, 567]],
    [[474, 686], [923, 686]],
    [[572, 457], [784, 408], [928, 365]],                                   // Garbani Rd
    [[559, 251], [572, 385], [588, 488], [583, 591], [562, 668], [545, 769]], // Sherman Rd
    MAIN_ST,                                                                // Main Street (centred between the shopfronts)
  ];
  const LAMPS = [];
  for (const r of ROADS) { const off = r === MAIN_ST ? 0.24 : 0.17; walk(r, 0.62, (x, z, dx, dz) => {
    for (const sd of [-1, 1]) { const ox = x - dz * off * sd, oz = z + dx * off * sd; at(ox, oz, 0.14, '#ffc985', 0.26); at(ox, oz, 0.03, '#b0702e', 0.8); LAMPS.push([ox, oz]); }
  }); }
  // Main Street and the paseo: festoon strings zig-zagging across the street
  const FESTOON = [MAIN_ST.slice(0, 6), [[686, 352], [686, 684]]];
  const FEST_ENDS = [];
  for (const r of FESTOON) {
    const ends = [];
    walk(r, 0.24, (x, z, dx, dz) => ends.push({ x, z, nx: -dz, nz: dx }));
    for (let i = 0; i < ends.length - 1; i++) {
      const main = r === FESTOON[0], a = ends[i], b = ends[i + 1], sa = i % 2 ? 1 : -1, w = main ? 0.27 : 0.13, top = main ? 0.16 : 0.13;
      const ax = a.x + a.nx * w * sa, az = a.z + a.nz * w * sa, bx = b.x - b.nx * w * sa, bz = b.z - b.nz * w * sa;
      for (let j = 0; j <= 9; j++) { const t = j / 9, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = top - Math.sin(t * Math.PI) * 0.035; at(x, z, y, '#ffd59c', 0.09, 0.35); FEST_ENDS.push({ x, z, y: H(x, z) + y }); }
      at(ax, az, 0.02, '#8a5a28', 0.7);
    }
  }
  // the creek: lit path bollards on one bank, a faint shimmer on the water
  const CREEK = [[1025, 181], [998, 251], [975, 297], [940, 380], [907, 431], [871, 446], [861, 472], [866, 503], [851, 550], [861, 586], [827, 642], [784, 678], [732, 697], [711, 725], [681, 761], [650, 792], [626, 833], [611, 877], [603, 946]];
  walk(CREEK, 0.3, (x, z, dx, dz, d) => {
    const sd = Math.sin(d * 0.9) > -0.2 ? 1 : -1, ox = x - dz * 0.1 * sd, oz = z + dx * 0.1 * sd;
    at(ox, oz, 0.03, '#ffe6b8', 0.11); at(ox, oz, 0.01, '#5a4222', 0.42);
  });
  walk(CREEK, 0.07, (x, z) => at(x, z, 0.015, '#5fb0e0', 0.1, 0.8));
  // the creek itself, as a ribbon of water laid on the ground (day and night)
  { const pos = [], idx = []; const half = 0.045;
    walk(CREEK, 0.08, (x, z, dx, dz) => { for (const sd of [-1, 1]) { const px = x - dz * half * sd, pz = z + dx * half * sd; pos.push(px, H(px, pz) + 0.014, pz); } });
    for (let i = 0; i < pos.length / 6 - 1; i++) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6aa7c4, roughness: 0.35, metalness: 0.1, emissive: 0x1d4f73, emissiveIntensity: 0, side: THREE.DoubleSide }));
    water.receiveShadow = true; scene.add(water); var waterMat = water.material; var waterMesh = water; }
  const glow = glowPoints(lights); scene.add(glow);

  /* Town Square at night: the festoon bulbs glow and warm the plaza */
  { const b = [], m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = 0; i < bulbsN; i++) { bulbs.getMatrixAt(i, m); p.setFromMatrixPosition(m); b.push({ x: p.x, y: p.y, z: p.z, c: '#ffd08a', s: 0.07, tw: 0.3 }); }
    square.add(glowPoints(b)); }
  const sqLight = new THREE.PointLight(0xffb066, 0, 3.2, 2); sqLight.position.set(0, 0.45, 0); square.add(sqLight);

  /* freeway headlights and tail lights */
  // per car: two headlights, two tail lights and a soft beam on the road ahead
  const CAR_L = [{ c: '#fff6e2', s: 0.085 }, { c: '#fff6e2', s: 0.085 }, { c: '#ff2a1a', s: 0.07 }, { c: '#ff2a1a', s: 0.07 }, { c: '#9a8058', s: 0.3 }];
  const carGlow = glowPoints(Array.from({ length: CARS * 5 }, (_, i) => ({ x: 0, y: 0, z: 0, ...CAR_L[i % 5] })));
  scene.add(carGlow);
  const carPos = carGlow.geometry.getAttribute('position');

  /* street level (walk mode) and events */
  const street = createStreet({ scene, square, H, wx, wz, rng, mobile, SITES, LAMPS, FEST_ENDS, ROOFS, T, MAIN_ST, glowPoints, makeGlowMat });

  /* a family day at Hilltop: a story told at street level (family.js), built the first time it plays */
  let fam = null, storyOn = false, storyExit = false, nightK = null, trafT = 0;
  // the proposed I-215 / Garbani Road interchange, CEQA review in progress (interchange.js): in the plan and in the story
  const ix = createInterchange({ scene, H, wx, wz, rng, mobile, FWY: wx(1318), edge: { x0: wx(SHEET.x0), x1: wx(SHEET.x1), z0: wz(SHEET.y0), z1: wz(SHEET.y1) } });
  const famCtx = { scene, H, wx, wz, rng, mobile, street, SQ, FWY: wx(1318), FZ: [zA, zB], ix };
  // plain earth beyond the edges of the aerial, so the horizon reads at street level
  const farGround = new THREE.Mesh(new THREE.CircleGeometry(140, 48), new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 1 }));
  farGround.rotation.x = -Math.PI / 2; farGround.position.set(0, -0.02, 0); farGround.renderOrder = -2; farGround.receiveShadow = true; farGround.visible = false;
  scene.add(farGround);

  /* sky and haze, only at eye level */
  const SKYC = { dayHor: new THREE.Color(0.93, 0.89, 0.81), nightHor: new THREE.Color(0.08, 0.1, 0.17) };
  const skyU = { uK: { value: 0 }, uNight: uNightShared };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, transparent: true, fog: false,
    vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uK; uniform float uNight; varying vec3 vD;
      float hh(vec3 p) { p = fract(p * vec3(443.8, 441.4, 437.2)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      void main() {
        float y = vD.y, t = smoothstep(-0.02, 0.5, y);
        vec3 day = mix(vec3(0.93, 0.89, 0.81), vec3(0.47, 0.64, 0.83), t);
        vec3 ngt = mix(vec3(0.08, 0.1, 0.17), vec3(0.012, 0.02, 0.055), t);
        vec3 c = mix(day, ngt, uNight);
        c += vec3(0.95, 0.45, 0.18) * (1.0 - smoothstep(-0.05, 0.35, y)) * sin(clamp(uNight, 0.0, 1.0) * 3.14159) * 0.55;
        vec3 sd = normalize(vec3(16.0, 20.0, -13.0));
        c += vec3(1.0, 0.86, 0.62) * pow(max(dot(vD, sd), 0.0), 18.0) * 0.32 * (1.0 - uNight);
        vec3 g = floor(vD * 280.0);
        c += vec3(0.85, 0.9, 1.0) * step(0.9972, hh(g)) * smoothstep(0.06, 0.35, y) * uNight * (0.6 + 0.4 * hh(g + 3.0));
        gl_FragColor = vec4(c, uK);
      }`,
  }));
  sky.renderOrder = -3; sky.frustumCulled = false; sky.visible = false; scene.add(sky);
  scene.fog = new THREE.Fog(SKYC.dayHor.clone(), 5000, 6000);

  /* labels (positions in plan points) */
  const LABELS = [
    { t: '215 Freeway', p: [1322, 470], g: 'roads', big: true },
    { t: 'Haun Rd', p: [933, 760], g: 'roads' },
    { t: 'Garbani Rd', p: [858, 378], g: 'proads' },
    { t: 'Garbani Rd · Proposed exit · CEQA review in progress', p: [1318, 214], g: 'proads' },
    { t: 'Sherman Rd', p: [590, 640], g: 'proads' },
    { t: 'Garbani Rd', p: [700, 262], g: 'today' },
    { t: 'Wickerd Rd', p: [700, 1008], g: 'today' },
    { t: 'Hillside park', p: [415, 610], g: 'nature' },
    { t: 'Potential future park', p: [616, 950], g: 'nature' },
    { t: 'Hotel', p: [1216, 395], g: 'places', y: 0.8 },
    { t: 'Offices', p: [1172, 300], g: 'places', y: 0.85 },
    { t: 'Retail', p: [893, 440], g: 'places', y: 0.4 },
    { t: 'Town Square', p: [862, 494], g: 'places', y: 0.48 },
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
    plan: 1, build: 1, trees: 1, phase: 3,
    lRoads: 0, lNature: 0, lPlaces: 0, shift: 0, rise: 0,
  };
  const cur = { ...goal };
  const extra = { az: 0, el: 0, spin: 0 };
  let zone = null, zoneMix = 0, lastTrees = -1, lastPhase = -1, split = null, nightGoal = 0, night = 0;
  let walkGoal = 0, walkP = 0, walkK = 0, lastWalkK = 0, baseFov = 28;
  const EV = { market: 0, festival: 0, holiday: 0 }, evGoal = { market: 0, festival: 0, holiday: 0 };
  const camO = new THREE.Vector3(), tgtO = new THREE.Vector3();
  const DAY = { amb: new THREE.Color(0xfff8ee), sky: new THREE.Color(0xffffff), gnd: new THREE.Color(0xe6dccb), sun: new THREE.Color(0xfff3e2) };
  const MOON = { amb: new THREE.Color(0x6a7cc0), sky: new THREE.Color(0x7088c8), gnd: new THREE.Color(0x2a2438), sun: new THREE.Color(0xb4c4f2) };
  const lerp = (a, b, t) => a + (b - a) * t;
  const o3 = new THREE.Object3D(), tmpC = new THREE.Color();

  function applyTrees() {
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      const k = Math.max(0.0005, Math.min(smooth(cur.trees * 1.5 - t.t * 0.5), smooth((cur.phase - t.p + 0.8 - t.t * 0.3) / 0.5)));
      const s = t.s * k;
      const lift = walkK * s * 0.9;
      o3.position.set(t.x, H(t.x, t.z) + s * 0.95 + lift, t.z); o3.scale.set(s, s * 1.15, s); o3.rotation.set(0, t.x * 3.1, 0);
      o3.updateMatrix(); trees.setMatrixAt(i, o3.matrix);
      if (walkK > 0.001) { o3.position.y = H(t.x, t.z); o3.scale.set(k, Math.max(0.001, lift + s * 0.1), k); o3.rotation.set(0, 0, 0); o3.updateMatrix(); trunks.setMatrixAt(i, o3.matrix); }
    }
    trees.instanceMatrix.needsUpdate = true;
    if (walkK > 0.001) trunks.instanceMatrix.needsUpdate = true;
  }

  let w = 0, h = 0;
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseFov = camera.fov = w / h < 0.8 ? 46 : w / h < 1.25 ? 36 : 28;
    camera.updateProjectionMatrix();
    glowU.uScale.value = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }

  const clock = new THREE.Clock();
  const v3 = new THREE.Vector3();
  const FWY = wx(1318);
  const aimD = new THREE.Vector3(), aimR = new THREE.Vector3();
  function frame() {
    const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime;
    const k = 1 - Math.pow(0.0018, dt);
    for (const key in goal) cur[key] += (goal[key] - cur[key]) * k;
    zoneMix += ((zone ? 1 : 0) - zoneMix) * k;
    night += (nightGoal - night) * (1 - Math.pow(0.14, dt));
    if (Math.abs(nightGoal - night) < 0.0005) night = nightGoal;
    if (nightK !== null) night = nightK;
    trafT += dt * (storyOn ? 0.45 : 1);       // traffic slows to a believable pace at street level
    const n = smooth(night);
    uNightShared.value = n; glowU.uTime.value = time;
    amb.intensity = lerp(0.42, 0.2, n); amb.color.lerpColors(DAY.amb, MOON.amb, n);
    hemi.intensity = lerp(0.95, 0.42, n); hemi.color.lerpColors(DAY.sky, MOON.sky, n); hemi.groundColor.lerpColors(DAY.gnd, MOON.gnd, n);
    fill.intensity = lerp(0.4, 0.08, n);
    sun.intensity = lerp(2.2, 0.75, n); sun.color.lerpColors(DAY.sun, MOON.sun, n);
    sqLight.intensity = n * 2.4;
    waterMat.emissiveIntensity = n * 0.9;
    glow.visible = carGlow.visible = n > 0.002;

    const az = cur.az + extra.az + extra.spin, el = Math.min(1.5, Math.max(0.12, cur.el + extra.el));
    camO.set(
      cur.tx + cur.dist * Math.sin(az) * Math.cos(el),
      cur.ty + cur.dist * Math.sin(el),
      cur.tz + cur.dist * Math.cos(az) * Math.cos(el));
    tgtO.set(cur.tx, cur.ty, cur.tz);

    // walk mode: glide from the orbit down to eye level on Main Street
    walkP = clamp01(walkP + (walkGoal ? 1 : -1) * dt / 2.6);
    walkK = walkP < 0.5 ? 4 * walkP ** 3 : 1 - (-2 * walkP + 2) ** 3 / 2;
    let fogK = 1;
    if (fam) fam.root.visible = storyOn && walkK > 0.002;
    if (walkK > 0) {
      if (walkGoal && walkP >= 1 && !storyOn) street.step(dt, performance.now());
      let fp;
      if (storyOn) {
        fp = fam.frame(dt, time); fogK = fp.fog;
        // on wide screens the caption card sits bottom left: aim a little left so the subject lands right of centre
        if (w / h > 1.1) { aimD.subVectors(fp.target, fp.pos); const d = aimD.length(); aimR.crossVectors(aimD, THREE.Object3D.DEFAULT_UP).normalize(); fp.target.addScaledVector(aimR, -d * 0.2); }
      } else fp = street.computePose();
      camera.position.lerpVectors(camO, fp.pos, walkK);
      // look at the street before arriving, so the descent reads as one move
      const lk = smooth(walkK * 1.25);
      camera.lookAt(tgtO.lerp(fp.target, lk));
    } else { camera.position.copy(camO); camera.lookAt(tgtO); }
    const sk = smooth((walkK - 0.45) / 0.55);
    uWalkS.value = sk;
    if (walkK !== lastWalkK || walkK > 0) {
      camera.fov = lerp(baseFov, w / h < 0.8 ? 70 : 58, walkK);
      camera.near = lerp(0.5, 0.006, smooth(walkK * 1.6)); camera.far = lerp(300, 140, walkK);
      camera.updateProjectionMatrix();
      glowU.uScale.value = h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      scene.fog.near = lerp(5000, 3.5 * fogK, sk); scene.fog.far = lerp(6000, 24 * fogK, sk);
      if (Math.abs(walkK - lastWalkK) > 0.004 || (walkK !== lastWalkK && (walkK === 0 || walkK === 1))) { lastTrees = -1; }
      lastWalkK = walkK;
    }
    scene.fog.color.lerpColors(SKYC.dayHor, SKYC.nightHor, n);
    sky.visible = sk > 0.002; skyU.uK.value = sk; sky.position.copy(camera.position);
    trunks.visible = walkK > 0.001;
    farGround.visible = sk > 0.01;
    if (storyExit && walkK === 0) { storyOn = false; storyExit = false; }
    camera.setViewOffset(w, h, -cur.shift * w * (1 - walkK), cur.rise * h * (1 - walkK), w, h);

    // events fade in and out
    for (const key in EV) { EV[key] += (evGoal[key] - EV[key]) * (1 - Math.pow(0.2, dt)); if (Math.abs(evGoal[key] - EV[key]) < 0.001) EV[key] = evGoal[key]; }
    street.update({ walkK, night: n, ev: EV, time, dt, phase: cur.phase });

    const phase0 = smooth(cur.phase / 0.55);            // today -> plan drawing, creek appears
    gU.uPlan.value = smooth(cur.plan) * phase0;
    uPhaseS.value = cur.phase;
    waterMesh.visible = phase0 > 0.4;
    // the interchange shows with the plan (not on the land as it is today), and in full in the story
    ix.root.visible = storyOn || smooth(cur.plan) * phase0 > 0.4;
    ix.fade.uFadeOff.value = storyOn ? smooth(walkK) : 0;
    for (const use in groups) {
      const g = groups[use];
      g.u.uBuild.value = cur.build;
      g.mesh.visible = cur.build > 0.02;
      const target = !zone || zone === 'open' || zone === use || (zone === 'square' && use === 'retail') ? baseColor[use] : WHITE;
      tmpC.copy(baseColor[use]).lerp(target, zoneMix);
      g.mesh.material.color.copy(tmpC);
    }
    if (Math.abs(cur.trees - lastTrees) > 0.0006 || Math.abs(cur.phase - lastPhase) > 0.0006) { applyTrees(); lastTrees = cur.trees; lastPhase = cur.phase; }

    const sqK = Math.min(smooth((cur.build - 0.55) / 0.4), smooth((cur.phase - 0.35) / 0.55));
    square.visible = sqK > 0.01; square.scale.setScalar(Math.max(0.001, sqK * 1.25));
    if (square.visible) {
      crowd.count = Math.max(EV.market, EV.festival) > 0.5 ? crowdN : storyOn ? 14 : crowdBase;   // a quiet morning in the story
      for (let i = 0; i < crowd.count; i++) { const c = crowdData[i]; o3.position.set(c.x, 0.03 + Math.abs(Math.sin(time * c.sp + c.ph)) * 0.008, c.z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); crowd.setMatrixAt(i, o3.matrix); }
      crowd.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < CARS; i++) {
      const c = carData[i], len = c.truck ? 2.1 : 1;
      const z = zA + ((c.off + trafT * c.v * c.dir + span * 400) % span);
      const x = FWY - c.dir * c.lane;
      const y0 = H(x, z) + 0.004;
      o3.position.set(x, y0, z); o3.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0); o3.scale.set(1, c.truck ? 1.5 : 1, len);
      o3.updateMatrix(); cars.setMatrixAt(i, o3.matrix);
      if (n > 0.002) {
        const y = y0 + 0.028, f = c.dir * 0.101 * len, k = i * 5;
        carPos.setXYZ(k, x - 0.028, y, z + f); carPos.setXYZ(k + 1, x + 0.028, y, z + f);
        carPos.setXYZ(k + 2, x - 0.03, y, z - f); carPos.setXYZ(k + 3, x + 0.03, y, z - f);
        carPos.setXYZ(k + 4, x, y0 + 0.004, z + f + c.dir * 0.17);
      }
    }
    if (n > 0.002) carPos.needsUpdate = true;
    cars.instanceMatrix.needsUpdate = true;

    if (split === null) renderer.render(scene, camera);
    else {
      const sx = Math.round(w * split), keep = { plan: gU.uPlan.value, sq: square.visible, tr: trees.visible, wa: waterMesh.visible, gl: glow.visible };
      renderer.setScissorTest(true);
      // left: the land as it is today
      const ixv = ix.root.visible;
      gU.uPlan.value = 0; square.visible = trees.visible = waterMesh.visible = glow.visible = ix.root.visible = false;
      for (const use in groups) groups[use].mesh.visible = false;
      renderer.setScissor(0, 0, sx, h); renderer.render(scene, camera);
      // right: the full build-out
      ix.root.visible = ixv;
      gU.uPlan.value = keep.plan; square.visible = keep.sq; trees.visible = keep.tr; waterMesh.visible = keep.wa; glow.visible = keep.gl;
      for (const use in groups) groups[use].mesh.visible = cur.build > 0.02;
      renderer.setScissor(sx, 0, w - sx, h); renderer.render(scene, camera);
      renderer.setScissorTest(false);
    }

    for (const l of LABELS) {
      const pl = smooth(cur.plan) * phase0;
      const op = (1 - walkK) * (l.g === 'roads' ? cur.lRoads : l.g === 'proads' ? cur.lRoads * pl : l.g === 'today' ? cur.lRoads * (1 - pl) : l.g === 'nature' ? cur.lNature : cur.lPlaces * smooth((cur.phase - 0.3) / 0.6));
      v3.copy(l.v).project(camera);
      const vis = op > 0.02 && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
      l.el.style.opacity = vis ? op.toFixed(3) : '0';
      if (vis) l.el.style.transform = `translate3d(${((v3.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v3.y * 0.5 + 0.5) * h).toFixed(1)}px,0)`;
    }
    return az;
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // the building under a screen point (only ones standing at the current phase)
  function pick(clientX, clientY) {
    if (cur.build < 0.9 || walkK > 0) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    if (split !== null && (clientX - r.left) / r.width < split) return null;   // nothing built on the "today" side
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(Object.values(groups).map((g) => g.mesh), false);
    for (const hit of hits) {
      const site = SITES[Math.round(hit.object.geometry.getAttribute('aId').getX(hit.face.a))];
      if (site && site.phase <= cur.phase + 0.05) return site;
    }
    return null;
  }

  resize();
  return { goal, cur, extra, frame, resize, pick, setZone(z) { zone = z; }, snap() { Object.assign(cur, goal); },
    setHover(id) { uHoverS.value = id == null ? -1 : id; }, setPhaseHi(p) { uHiS.value = p || 0; }, setSplit(v) { split = v == null ? null : clamp01(v); },
    setNight(v) { nightGoal = v ? 1 : 0; }, get night() { return night; },
    // walk mode
    walk: street.W, walkSides: street.sides, walkNearest: street.nearest,
    setWalk(on) { if (on && !walkGoal && walkP === 0) street.reset(); walkGoal = on ? 1 : 0; },
    // the family day story: the caller drives its clock (story.T) and its night and event
    story(on) {
      if (on) { if (!fam) fam = createFamily(famCtx); storyOn = true; storyExit = false; walkGoal = 1; }
      else if (storyOn) { storyExit = true; walkGoal = 0; nightK = null; }
      return fam;
    },
    setNightK(v) { nightK = v == null ? null : v; },
    get walkK() { return walkK; },
    // events: '', 'market', 'festival', 'holiday'
    setEvent(name) { for (const key in evGoal) evGoal[key] = key === name ? 1 : 0; } };
}
