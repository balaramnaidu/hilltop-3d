// Hilltop District — the I-215 / Garbani Road interchange the City of Menifee and Caltrans
// propose (a proposed exit; CEQA environmental review in progress). Laid out from the City's study plan: a diamond
// with a roundabout at each ramp terminal, Garbani Road over the freeway, and Antelope
// Road realigned east of the freeway to meet Garbani at a third roundabout. The oak and
// acorn details (bridge piers, parapet, roundabout sculptures) are illustrative accents.
// Shown in the master plan (faded at the edges of the aerial, like the ground) and in the
// family day story. Units follow scene.js: 1 = 100 ft, north is -z, east is +x.
import * as THREE from 'three';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// From the study plan, relative to where Garbani crosses the 215 (x east, z south, 1 = 100 ft)
export const IX = {
  rab: 3.3,        // ramp roundabouts, either side of the freeway
  ant: 8.8,        // Antelope Road roundabout, east
  R: 0.52,         // roundabout outer radius (about 105 ft across)
  // a diamond ramp, from where it leaves the freeway to the roundabout (x out from the freeway, z out from Garbani)
  ramp: [[0.62, 14], [0.85, 10.5], [1.2, 7.5], [1.75, 5.0], [2.45, 2.6], [3.0, 1.15], [3.2, 0.5]],
  // realigned Antelope Road, north of Garbani then south of it (existing Antelope runs beside the freeway)
  antN: [[1.25, -24], [1.25, -16], [1.4, -13.8], [1.95, -11.6], [3.1, -9.5], [5.0, -7.3], [7.2, -5.0], [8.45, -2.9], [8.75, -1.4], [8.8, -0.52]],
  antS: [[8.8, 0.52], [8.95, 2.0], [9.1, 4.4], [8.85, 7.2], [7.7, 9.9], [5.9, 12.2], [4.3, 15], [3.2, 17.6], [2.2, 21], [1.45, 25], [1.3, 29]],
};

/* small shared builders: canvases, road textures, ribbons, earth slopes, boxes */
export function makeKit(root, H) {
  const MC = new Map();
  const mat = (c, o = {}) => { const key = c + JSON.stringify(o); if (!MC.has(key)) MC.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })); return MC.get(key); };
  function canvasTex(draw, w = 256, h = 256, repeat = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapT = THREE.RepeatWrapping; t.wrapS = THREE.ClampToEdgeWrapping; }
    return t;
  }
  let seed = 2150; const TR = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // asphalt with painted lines; marks: { o: offset from centre, w: width, c: colour, dash: share of the tile painted }
  function roadTex(half, marks, base = '#67635c') {
    return canvasTex((g, W, Hh) => {
      g.fillStyle = base; g.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 2400; i++) { const v = 84 + TR() * 52; g.fillStyle = `rgba(${v},${v - 3},${v - 8},.32)`; g.fillRect(TR() * W, TR() * Hh, 1.6, 1.6); }
      for (const m of marks) {
        const x = ((m.o + half) / (2 * half)) * W, w = Math.max(1.6, (m.w / (2 * half)) * W);
        g.fillStyle = m.c;
        if (m.band) g.fillRect(((m.o + half) / (2 * half)) * W, 0, (m.band / (2 * half)) * W, Hh);
        else g.fillRect(x - w / 2, 0, w, Hh * (m.dash || 1));
      }
    }, 512, 128);
  }
  const roadMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  // a flat strip along a line of world points (y from the line), u across, v along
  function ribbon(line, o0, o1, material, vLen = 1, lift = 0.003) {
    const pos = [], uv = [], idx = []; let along = 0;
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i) along += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
      for (const [k, o] of [[0, o0], [1, o1]]) { pos.push(line[i].x - dz * o, line[i].y + lift, line[i].z + dx * o); uv.push(k, along / vLen); }
    }
    for (let i = 0; i < line.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; root.add(m);
    return m;
  }
  // an earth slope from a raised road edge down to the ground; skip(i) leaves a gap (the bridge)
  function skirt(line, oEdge, material, skip = () => false) {
    const pos = [], idx = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const tx = line[i].x - dz * oEdge, tz = line[i].z + dx * oEdge, ty = line[i].y;
      const hgt = ty - H(tx, tz), sd = Math.sign(oEdge), run = skip(i) || hgt < 0.004 ? 0 : hgt * 1.7;
      const bx = tx - dz * run * sd, bz = tz + dx * run * sd;
      pos.push(tx, ty, tz, bx, run ? H(bx, bz) - 0.01 : ty, bz);
    }
    for (let i = 0; i < line.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; root.add(m); return m;
  }
  const box = (w, h, d, c, x, y, z, parent = root, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'number' ? mat(c, o) : c); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  return { mat, canvasTex, roadTex, roadMat, ribbon, skirt, box };
}

// lane markings
export const LANES4 = [{ o: -0.36, band: 0.06, c: '#bdb6a8' }, { o: 0.3, band: 0.06, c: '#bdb6a8' }, { o: -0.006, w: 0.005, c: '#e6c250' }, { o: 0.006, w: 0.005, c: '#e6c250' },
  { o: -0.12, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: 0.12, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: -0.24, w: 0.007, c: '#f1efe8' }, { o: 0.24, w: 0.007, c: '#f1efe8' }];
export const LANES_ART = [{ o: -0.006, w: 0.005, c: '#e6c250' }, { o: 0.006, w: 0.005, c: '#e6c250' }, { o: -0.13, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: 0.13, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: -0.3, band: 0.04, c: '#bdb6a8' }, { o: 0.26, band: 0.04, c: '#bdb6a8' }];

export function createInterchange({ scene, H, wz, rng, mobile, FWY, edge }) {
  const root = new THREE.Group(); root.name = 'garbani-interchange'; scene.add(root);
  const { mat, canvasTex, roadTex, roadMat, ribbon, skirt, box } = makeKit(root, H);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const o3 = new THREE.Object3D();

  const zG = wz(253);                         // Garbani Road crosses the 215 here
  const HB = 0.22, PL = 0.85, SL = 1.85;
  const eG = (x) => HB * smooth(1 - (Math.abs(x - FWY) - PL) / SL);   // Garbani rises onto the overcrossing between the roundabouts
  const gY = (x, z) => H(x, z) + eG(x) + 0.004;
  const RAB = { W: { x: FWY - IX.rab, z: zG }, E: { x: FWY + IX.rab, z: zG }, A: { x: FWY + IX.ant, z: zG } };
  const R = IX.R, RC = 0.42;                  // outer radius, circulating lane radius
  const slope = new THREE.MeshStandardMaterial({ color: 0x9fa576, roughness: 1, side: THREE.DoubleSide });
  const stone = mat(0xcbb99a, { roughness: 0.9 }), concrete = mat(0xb9b0a0, { roughness: 0.92 });

  /* Garbani Road: four lanes, roundabout to roundabout, rising over the freeway */
  const gMat = roadMat(roadTex(0.36, LANES4));
  const gLine = (x0, x1) => { const l = []; const n = Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.08)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; l.push(V(x, gY(x, zG), zG)); } return l; };
  const bridgeLine = gLine(RAB.E.x - R + 0.02, RAB.W.x + R - 0.02);
  ribbon(bridgeLine, -0.36, 0.36, gMat, 0.5, 0.003);
  { const onBridge = (i) => Math.abs(bridgeLine[i].x - FWY) < 0.78; skirt(bridgeLine, 0.36, slope, onBridge); skirt(bridgeLine, -0.36, slope, onBridge); }
  ribbon(gLine(RAB.W.x - R + 0.02, FWY - 4.7), -0.36, 0.36, gMat, 0.5, 0.003);        // west, on toward the district
  ribbon(gLine(RAB.A.x - R + 0.02, RAB.E.x + R - 0.02), -0.36, 0.36, gMat, 0.5, 0.003); // between the ramps and Antelope
  ribbon(gLine(FWY + 14, RAB.A.x + R - 0.02), -0.36, 0.36, gMat, 0.5, 0.003);          // east of Antelope

  /* four diamond ramps: off and on for each direction; sx east/west of the freeway, sz south/north of Garbani */
  const ramps = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const c = new THREE.CatmullRomCurve3(IX.ramp.map(([x, z]) => V(FWY + sx * x, 0, zG + sz * z)), false, 'centripetal');
    const N = 120, pts = c.getSpacedPoints(N).map((p) => { p.y = H(p.x, p.z) + 0.004; return p; });
    ramps.push({ sx, sz, pts });
  }
  { const rm = roadMat(roadTex(0.11, [{ o: -0.09, w: 0.006, c: '#f1efe8' }, { o: 0.09, w: 0.006, c: '#f1efe8' }]));
    for (const r of ramps) ribbon(r.pts, -0.11, 0.11, rm, 0.5, 0.004); }

  /* realigned Antelope Road, meeting Garbani at a third roundabout */
  const aMat = roadMat(roadTex(0.3, LANES_ART));
  const antLines = [IX.antN, IX.antS].map((pts) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(FWY + x, 0, zG + z)), false, 'centripetal');
    const l = c.getSpacedPoints(Math.ceil(c.getLength() / 0.1)).map((p) => { p.y = H(p.x, p.z) + 0.004; return p; });
    ribbon(l, -0.3, 0.3, aMat, 0.5, 0.004); return l;
  });

  /* the roundabouts: a circulating lane, a truck apron, a planted island and an oak or acorn at the centre */
  const asph = new THREE.MeshStandardMaterial({ color: 0x67635c, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const apron = new THREE.MeshStandardMaterial({ color: 0xc4ae8f, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  function ring(cx, cz, r0, r1, m, lift, seg = 56) {
    const pos = [], idx = [];
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; for (const r of [r0, r1]) { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; pos.push(x, H(x, z) + lift, z); } }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; root.add(me); return me;
  }
  // acorns: a bronze nut under a textured cap
  const capTex = canvasTex((g, W, Hh) => { g.fillStyle = '#6a4d2c'; g.fillRect(0, 0, W, Hh); g.strokeStyle = 'rgba(30,18,8,.55)'; g.lineWidth = 3;
    for (let i = -Hh; i < W + Hh; i += 18) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + Hh, Hh); g.stroke(); g.beginPath(); g.moveTo(i + Hh, 0); g.lineTo(i, Hh); g.stroke(); } }, 128, 128);
  capTex.wrapS = THREE.RepeatWrapping; capTex.repeat.set(3, 1);
  const nutG = new THREE.LatheGeometry([[0, 0], [0.1, 0.025], [0.27, 0.13], [0.37, 0.3], [0.4, 0.48], [0.39, 0.66], [0.36, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const capG = new THREE.LatheGeometry([[0.4, 0.62], [0.47, 0.7], [0.46, 0.82], [0.32, 0.94], [0.1, 1.0], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const stemG = new THREE.CylinderGeometry(0.035, 0.05, 0.14, 6).translate(0, 1.06, 0);
  const nutM = new THREE.MeshStandardMaterial({ color: 0xb88d4a, roughness: 0.32, metalness: 0.55 }), capM = new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.95 });
  function acorn(size, x, y, z, parent = root) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(size);
    for (const [geo, m] of [[nutG, nutM], [capG, capM], [stemG, capM]]) { const me = new THREE.Mesh(geo, m); me.castShadow = true; g.add(me); }
    parent.add(g); return g;
  }
  // a coast live oak: broad, low, dark canopy
  const canG = new THREE.IcosahedronGeometry(1, 1), trunkG = new THREE.CylinderGeometry(0.006, 0.01, 1, 5).translate(0, 0.5, 0);
  const canM = new THREE.MeshStandardMaterial({ color: 0x66733f, roughness: 1, flatShading: true }), barkM = mat(0x5d4b3b);
  function oak(x, z, s) {
    const y = H(x, z);
    const t = new THREE.Mesh(trunkG, barkM); t.position.set(x, y, z); t.scale.set(1.6, s * 0.75, 1.6); t.castShadow = true; root.add(t);
    for (const [dx, dy, dz, k] of [[0, 0.95, 0, 1], [0.45, 0.8, 0.2, 0.7], [-0.4, 0.82, -0.25, 0.72]]) {
      const c = new THREE.Mesh(canG, canM); c.position.set(x + dx * s, y + dy * s, z + dz * s); c.scale.set(s * 1.25 * k, s * 0.62 * k, s * 1.15 * k); c.castShadow = true; root.add(c);
    }
  }
  const grass = mat(0x7d8c4e, { roughness: 1 }), curb = mat(0xd9d2c3, { roughness: 0.9 });
  const legs = { W: [], E: [], A: [] };
  for (const key of ['W', 'E', 'A']) {
    const { x, z } = RAB[key], y = H(x, z);
    ring(x, z, 0.33, R, asph, 0.005);
    ring(x, z, 0.27, 0.33, apron, 0.006);
    ring(x, z, R - 0.018, R - 0.008, paint, 0.006);
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.275, 0.05, 40), [curb, grass, curb]); isl.position.set(x, y + 0.002, z); isl.receiveShadow = true; root.add(isl);
    if (key === 'A') oak(x, z, 0.13);
    else { box(0.1, 0.035, 0.1, stone, x, y + 0.045, z); acorn(0.15, x, y + 0.062, z); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; box(0.03, 0.03, 0.03, 0x6c7a40, x + Math.cos(a) * 0.19, y + 0.04, z + Math.sin(a) * 0.19); } }
    legs[key].push([1, 0], [-1, 0]);
  }
  // splitter islands on the two-way approaches (Garbani and Antelope); the ramps are one-way
  for (const l of antLines) { const p = l === antLines[0] ? l[l.length - 1] : l[0], c = RAB.A, d = Math.hypot(p.x - c.x, p.z - c.z); legs.A.push([(p.x - c.x) / d, (p.z - c.z) / d]); }
  const splitM = mat(0xd6cdbb, { roughness: 0.9 });
  for (const key in legs) for (const [dx, dz] of legs[key]) {
    const { x, z } = RAB[key], len = 0.3, px = x + dx * (R + len / 2 + 0.02), pz = z + dz * (R + len / 2 + 0.02);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, len), splitM); m.position.set(px, (Math.abs(dz) < 0.5 ? gY(px, pz) - 0.004 : H(px, pz)) + 0.008, pz); m.rotation.y = Math.atan2(dx, dz); m.receiveShadow = true; root.add(m);
  }

  /* the overcrossing: deck, abutments, oak-tree piers, acorn pylons and an oak-leaf parapet */
  const yB = H(FWY, zG) + HB;
  box(1.58, 0.045, 0.76, concrete, FWY, yB - 0.021, zG);
  for (const s of [-1, 1]) box(0.05, HB, 0.78, stone, FWY + s * 0.78, H(FWY + s * 0.78, zG) + HB / 2, zG);
  { const tG = new THREE.CylinderGeometry(0.02, 0.032, 1, 8).translate(0, 0.5, 0);
    const limbG = new THREE.CylinderGeometry(0.008, 0.016, 1, 6).translate(0, 0.5, 0);
    for (const dz of [-0.25, 0, 0.25]) for (const dx of [-0.62, 0, 0.62]) {
      const x = FWY + dx, z = zG + dz, y0 = H(x, z), th = HB - 0.1;
      const t = new THREE.Mesh(tG, concrete); t.position.set(x, y0, z); t.scale.set(1, th, 1); t.castShadow = true; root.add(t);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, l = new THREE.Mesh(limbG, concrete); l.position.set(x, y0 + th - 0.01, z); l.rotation.order = 'YXZ'; l.rotation.set(0.8, a, 0); l.scale.set(1, 0.1, 1); l.castShadow = true; root.add(l); }
    } }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = FWY + sx * 0.8, z = zG + sz * 0.39; box(0.06, 0.12, 0.06, stone, x, yB + 0.06, z); acorn(0.075, x, yB + 0.12, z); }
  const parTex = canvasTex((g, W, Hh) => {
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#d8c7a6'); gr.addColorStop(1, '#bfa983'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.fillStyle = '#9c7f58'; g.fillRect(0, 0, W, 5); g.fillRect(0, Hh - 5, W, 5);
    for (let k = 0; k < 6; k++) {
      const cx = (k + 0.5) * (W / 6), cy = Hh / 2;
      g.save(); g.translate(cx - 26, cy); g.rotate(-0.5); g.fillStyle = '#8a6c46';
      for (let j = 0; j < 4; j++) { const t = j / 3; g.beginPath(); g.arc(-18 + t * 34, -7 + (j % 2) * 2, 8 - t * 2, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(-18 + t * 34, 7 - (j % 2) * 2, 8 - t * 2, 0, Math.PI * 2); g.fill(); }
      g.fillRect(-28, -1.5, 56, 3); g.restore();
      g.save(); g.translate(cx + 22, cy + 2); g.fillStyle = '#7d6040'; g.beginPath(); g.ellipse(0, 4, 8, 11, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5e4630'; g.beginPath(); g.ellipse(0, -6, 10.5, 6.5, 0, Math.PI, 0); g.fill(); g.fillRect(-1.5, -16, 3, 6); g.restore();
    }
  }, 512, 64);
  parTex.wrapS = THREE.RepeatWrapping; parTex.repeat.set(3, 1);
  const parM = new THREE.MeshStandardMaterial({ map: parTex, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 0.014), [stone, stone, stone, stone, parM, parM]);
    p.position.set(FWY, yB + 0.02, zG + s * 0.367); p.castShadow = true; root.add(p);
  }

  /* a gateway on the way into the district: a stone wall with the name and a big acorn */
  const nameTex = canvasTex((g, W, Hh) => {
    g.fillStyle = '#cdb994'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#5b4630'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 64px Georgia, "Times New Roman", serif'; g.fillText('HILLTOP DISTRICT', W / 2, Hh * 0.46);
    g.font = '28px Georgia, serif'; g.fillText('M E N I F E E', W / 2, Hh * 0.8);
  }, 1024, 160, false);
  const GATE = { x: FWY - 5.2, z: zG - 0.72 };
  { const { x, z } = GATE, y = H(x, z);
    box(0.78, 0.09, 0.06, stone, x, y + 0.045, z);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.078), new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.9 })); face.position.set(x, y + 0.046, z + 0.031); root.add(face);
    box(0.12, 0.05, 0.12, stone, x + 0.5, y + 0.025, z); acorn(0.22, x + 0.5, y + 0.05, z); }

  /* a project status board beside the northbound off-ramp: proposed, CEQA review in progress */
  { const tex = canvasTex((g, W, Hh) => {
      g.fillStyle = '#f4efe3'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#b5532b'; g.fillRect(0, 0, W, 54);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 34px "Hanken Grotesk", Arial, sans-serif'; g.fillText('PROPOSED INTERCHANGE', W / 2, 29);
      g.fillStyle = '#1b1c19'; g.font = '600 46px "Hanken Grotesk", Arial, sans-serif'; g.fillText('I-215 / Garbani Road', W / 2, 104);
      g.font = '500 30px "Hanken Grotesk", Arial, sans-serif'; g.fillStyle = '#56574f'; g.fillText('CEQA environmental review in progress', W / 2, 156);
      g.font = '500 22px "Hanken Grotesk", Arial, sans-serif'; g.fillText('City of Menifee · Caltrans · design not final', W / 2, 200);
    }, 640, 230, false);
    const x = RAB.E.x + 0.95, z = zG + 1.35, y = H(x, z), post = mat(0x5e5a52, { metalness: 0.4, roughness: 0.5 });
    for (const s of [-1, 1]) box(0.018, 0.26, 0.018, post, x + Math.cos(0.55) * s * 0.3, y + 0.13, z - Math.sin(0.55) * s * 0.3, root);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.27, 0.012), [post, post, post, post, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), post]);
    b.position.set(x, y + 0.26, z); b.rotation.y = 0.55; b.castShadow = true; root.add(b); }

  /* coast live oaks around the interchange */
  { const n = mobile ? 60 : 110, Rn = rng(1997), list = [];
    const near = (pts, x, z, d) => { for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i].x - x, pts[i].z - z) < d) return true; return false; };
    for (let tries = 0; list.length < n && tries < 6000; tries++) {
      const x = FWY - 3.6 + Rn() * 14, z = zG + (Rn() - 0.5) * 20;
      if (Math.abs(x - FWY) < 0.9) continue;
      if (Math.abs(z - zG) < 0.62 + eG(x) * 1.8) continue;
      let bad = false;
      for (const k in RAB) if (Math.hypot(x - RAB[k].x, z - RAB[k].z) < R + 0.3) bad = true;
      if (bad || ramps.some((r) => near(r.pts, x, z, 0.26)) || antLines.some((l) => near(l, x, z, 0.42))) continue;
      list.push({ x, z, s: 0.07 + Rn() * 0.07, r: Rn() });
    }
    const can = new THREE.InstancedMesh(canG, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), list.length);
    const trk = new THREE.InstancedMesh(trunkG, barkM, list.length);
    const cc = new THREE.Color();
    list.forEach((t, i) => {
      const y = H(t.x, t.z);
      o3.position.set(t.x, y + t.s * 0.95, t.z); o3.scale.set(t.s * 1.35, t.s * 0.7, t.s * 1.25); o3.rotation.set(0, t.r * 6, 0); o3.updateMatrix(); can.setMatrixAt(i, o3.matrix);
      can.setColorAt(i, cc.set(t.r < 0.5 ? 0x66733f : 0x76824a));
      o3.position.set(t.x, y, t.z); o3.scale.set(1, t.s * 0.7, 1); o3.rotation.set(0, 0, 0); o3.updateMatrix(); trk.setMatrixAt(i, o3.matrix);
    });
    can.castShadow = trk.castShadow = true; root.add(can, trk); }

  /* in the master plan the interchange fades out with the aerial at its edges (a dither, so
     nothing needs sorting); in the story it is drawn in full */
  const fade = { uFadeOff: { value: 0 }, uEdge: { value: new THREE.Vector4(edge.x0, edge.z0, edge.x1 - edge.x0, edge.z1 - edge.z0) } };
  const done = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (done.has(m)) continue; done.add(m);
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, fade);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vIxW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 fw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n fw = instanceMatrix * fw;\n#endif\n vIxW = (modelMatrix * fw).xz; }');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vIxW;\nuniform float uFadeOff;\nuniform vec4 uEdge;')
          .replace('void main() {', `void main() {
  { vec2 uv = (vIxW - uEdge.xy) / uEdge.zw; vec2 e = min(uv, 1.0 - uv);
    float a = smoothstep(0.0, 0.16, e.x) * smoothstep(0.0, 0.2, e.y);
    a = max(smoothstep(0.12, 0.6, a), uFadeOff);
    float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (a < 0.999 && a <= d) discard; }`);
      };
      m.customProgramCacheKey = () => 'ixfade';
    }
  });

  return { root, zG, HB, yB, eG, gY, RAB, R, RC, ramps, antLines, fade, acorn, GATE };
}
