// Hilltop District — "A family day at Hilltop": a story told inside the master plan model.
// A family drives north on the 215, takes a concept Garbani Road interchange (a diamond
// with an oak and acorn theme, illustrative only: the City and Caltrans are still
// studying the design), drives into the district and parks on Main Street, walks to the
// town square, has lunch at a brewery, shops, walks the creek at sunset and stays for
// festival night. Everything runs off one story clock (seconds), so chapters can be
// skipped or replayed. Units follow scene.js: 1 = 100 ft, north is -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const sm = (a, b, v) => smooth((v - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- the story: chapters on one clock (seconds) ---------- */
export const STORY = [
  { t: 0, k: 'freeway', title: 'On <em>the 215</em>', text: 'Saturday morning. The family heads north on Interstate 215, toward the Garbani Road exit and Hilltop District.' },
  { t: 10, k: 'exit', concept: true, title: 'The Garbani Road <em>exit</em>', text: 'A concept of a future Garbani Road interchange: a diamond with an oak and acorn theme, like Menifee’s newer interchanges. The City and Caltrans are still studying the design.' },
  { t: 24, k: 'drive', title: 'Into <em>Hilltop</em>', text: 'Over the freeway and west on Garbani Road, past Haun Road and into the district’s tree-lined streets. They park right on Main Street.' },
  { t: 37, k: 'mainst', title: 'Main Street <em>morning</em>', text: 'Coffee in hand, a slow walk under the string lights. Shops and cafés at street level, homes above.' },
  { t: 52, k: 'square', title: 'The town <em>square</em>', text: 'The kids run ahead to the lawn and the splash pad, where neighbors’ kids are already playing.' },
  { t: 66, k: 'lunch', cut: true, title: 'Lunch at the <em>brewery</em>', text: 'A table on the patio: lunch, root beer for the kids and a local pour for the grown-ups.' },
  { t: 78, k: 'shop', title: 'An afternoon of <em>shopping</em>', text: 'Books, toys, gelato and a few bags to carry home, all along one walkable street.' },
  { t: 90, k: 'creek', cut: true, title: 'Along <em>the creek</em>', text: 'As the sun goes down, the creek path lights up: shaded walks and greens beside the water.' },
  { t: 106, k: 'festival', cut: true, title: 'Festival <em>night</em>', text: 'Lanterns over Main Street, music on the stage and fireworks over the square. A whole day out, and the car never moved.' },
];
export const STORY_END = 126;
const CUT_DRIVE = 29.5;
// moments the picture dips to black: inside the drive, and at chapters that open on a cut
export const CUTS = [CUT_DRIVE, 66, 90, 106];
STORY.forEach((c, i) => { c.end = i < STORY.length - 1 ? STORY[i + 1].t : STORY_END; });

/* monotone cubic through [[x, y], ...]: smooth, never overshoots (no backwards cars) */
function mono(keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/* a smooth path through world points, sampled by distance; extends straight past both ends */
function makePath(pts) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const L = curve.getLength(), N = Math.max(4, Math.ceil(L / 0.01)), lut = curve.getSpacedPoints(N);
  const h0 = lut[1].clone().sub(lut[0]).normalize(), h1 = lut[N].clone().sub(lut[N - 1]).normalize();
  function at(s, out = new THREE.Vector3()) {
    if (s <= 0) return out.copy(lut[0]).addScaledVector(h0, s);
    if (s >= L) return out.copy(lut[N]).addScaledVector(h1, s - L);
    const u = (s / L) * N, i = Math.min(N - 1, Math.floor(u));
    return out.lerpVectors(lut[i], lut[i + 1], u - i);
  }
  // unit heading in the ground plane, averaged over a short window so turns read smoothly
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  function head(s, win = 0.12, out = new THREE.Vector3()) {
    at(s - win, A); at(s + win, B);
    out.set(B.x - A.x, 0, B.z - A.z); const l = out.length();
    return l < 1e-6 ? out.set(h0.x, 0, h0.z).normalize() : out.multiplyScalar(1 / l);
  }
  return { L, at, head, lut };
}

export function createFamily(ctx) {
  const { scene, H, wx, wz, rng, mobile, street, SQ, FWY, FZ } = ctx;
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const P = (px, py) => new THREE.Vector3(wx(px), 0, wz(py));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const o3 = new THREE.Object3D();
  const yawOf = (hx, hz) => Math.atan2(hx, hz);
  const MC = new Map();
  const mat = (c, o = {}) => { const key = c + JSON.stringify(o); if (!MC.has(key)) MC.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })); return MC.get(key); };

  function canvasTex(draw, w = 256, h = 256, repeat = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapT = THREE.RepeatWrapping; t.wrapS = THREE.ClampToEdgeWrapping; }
    return t;
  }
  const TR = rng(2150);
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

  /* ================= the freeway and a concept Garbani Road interchange ================= */
  const zG = wz(253);                        // Garbani Road crosses the 215 here
  const HB = 0.25, TX = 1.6, PL = TX + 0.3, SL = 2.6;
  const eG = (x) => HB * smooth(1 - (Math.abs(x - FWY) - PL) / SL);   // Garbani rises onto the overcrossing
  const gY = (x, z) => H(x, z) + eG(x) + 0.004;

  // the 215: three lanes each way, painted lines, a median barrier (story only; the aerial keeps the photo)
  { const line = []; for (let z = FZ[0]; z <= FZ[1] + 0.01; z += 0.5) line.push(V(FWY, H(FWY, z) + 0.002, z));
    const W = '#f1efe8', Y = '#e6c250';
    const marks = [{ o: -0.09, band: 0.18, c: '#8f8a80' }];
    for (const s of [-1, 1]) marks.push({ o: s * 0.1, w: 0.008, c: Y }, { o: s * 0.22, w: 0.007, c: W, dash: 0.25 }, { o: s * 0.34, w: 0.007, c: W, dash: 0.25 }, { o: s * 0.46, w: 0.008, c: W });
    ribbon(line, -0.56, 0.56, roadMat(roadTex(0.56, marks)), 0.4, 0.002);
    box(0.022, 0.03, FZ[1] - FZ[0], 0xc9c3b6, FWY, H(FWY, 0) + 0.017, (FZ[0] + FZ[1]) / 2); }

  // Garbani Road: four lanes and sidewalks, rising over the freeway on an embankment
  const garbLine = []; for (let x = FWY + 7; x >= FWY - 4.6 - 1e-6; x -= 0.08) garbLine.push(V(x, gY(x, zG), zG));
  const lanes4 = [{ o: -0.36, band: 0.06, c: '#bdb6a8' }, { o: 0.3, band: 0.06, c: '#bdb6a8' }, { o: -0.006, w: 0.005, c: '#e6c250' }, { o: 0.006, w: 0.005, c: '#e6c250' },
    { o: -0.12, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: 0.12, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: -0.24, w: 0.007, c: '#f1efe8' }, { o: 0.24, w: 0.007, c: '#f1efe8' }];
  ribbon(garbLine, -0.36, 0.36, roadMat(roadTex(0.36, lanes4)), 0.5, 0.003);
  const slope = new THREE.MeshStandardMaterial({ color: 0x9fa576, roughness: 1, side: THREE.DoubleSide });
  const onBridge = (i) => Math.abs(garbLine[i].x - FWY) < 0.78;
  skirt(garbLine, 0.36, slope, onBridge); skirt(garbLine, -0.36, slope, onBridge);

  // four ramps (a diamond): off and on for each direction; sx east/west of the freeway, sz south/north of Garbani
  const RAMP = [[0.4, 8.6], [0.45, 7.2], [0.6, 5.9], [0.86, 4.5], [1.18, 3.0], [1.45, 1.75], [1.58, 0.95], [1.6, 0.42]];
  const ramps = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const c = new THREE.CatmullRomCurve3(RAMP.map(([x, z]) => V(FWY + sx * x, 0, zG + sz * z)), false, 'centripetal');
    const N = 90, pts = c.getSpacedPoints(N).map((p, i) => { const t = i / N; p.y = H(p.x, p.z) + HB * smooth(t * 1.02) + 0.004; return p; });
    ramps.push({ sx, sz, pts });
  }
  { const marks = [{ o: -0.09, w: 0.006, c: '#f1efe8' }, { o: 0.09, w: 0.006, c: '#f1efe8' }];
    const rm = roadMat(roadTex(0.11, marks));
    for (const r of ramps) { const line = r.pts.slice(10); ribbon(line, -0.11, 0.11, rm, 0.5, 0.004); skirt(line, 0.11, slope); skirt(line, -0.11, slope); } }

  // the overcrossing: deck, abutments, oak-tree piers, acorn pylons and an oak-leaf parapet
  const stone = mat(0xcbb99a, { roughness: 0.9 }), concrete = mat(0xb9b0a0, { roughness: 0.92 });
  const yB = H(FWY, zG) + HB;
  box(1.58, 0.045, 0.76, concrete, FWY, yB - 0.021, zG);
  for (const s of [-1, 1]) box(0.05, HB, 0.78, stone, FWY + s * 0.78, H(FWY + s * 0.78, zG) + HB / 2, zG);
  { const trunkG = new THREE.CylinderGeometry(0.02, 0.032, 1, 8).translate(0, 0.5, 0);
    const limbG = new THREE.CylinderGeometry(0.008, 0.016, 1, 6).translate(0, 0.5, 0);
    for (const dz of [-0.25, 0, 0.25]) for (const dx of [-0.62, 0, 0.62]) {
      const x = FWY + dx, z = zG + dz, y0 = H(x, z), th = HB - 0.11;
      const t = new THREE.Mesh(trunkG, concrete); t.position.set(x, y0, z); t.scale.set(1, th, 1); t.castShadow = true; root.add(t);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, l = new THREE.Mesh(limbG, concrete); l.position.set(x, y0 + th - 0.01, z); l.rotation.order = 'YXZ'; l.rotation.set(0.8, a, 0); l.scale.set(1, 0.11, 1); l.castShadow = true; root.add(l); }
    } }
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
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = FWY + sx * 0.8, z = zG + sz * 0.39; box(0.06, 0.12, 0.06, stone, x, yB + 0.06, z); acorn(0.075, x, yB + 0.12, z); }
  // parapet panels: oak leaves and acorns in relief
  const parTex = canvasTex((g, W, Hh) => {
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#d8c7a6'); gr.addColorStop(1, '#bfa983'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.fillStyle = '#9c7f58'; g.fillRect(0, 0, W, 5); g.fillRect(0, Hh - 5, W, 5);
    for (let k = 0; k < 6; k++) {
      const cx = (k + 0.5) * (W / 6), cy = Hh / 2;
      // an oak leaf: lobes either side of a midrib
      g.save(); g.translate(cx - 26, cy); g.rotate(-0.5); g.fillStyle = '#8a6c46';
      for (let j = 0; j < 4; j++) { const t = j / 3; g.beginPath(); g.arc(-18 + t * 34, -7 + (j % 2) * 2, 8 - t * 2, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(-18 + t * 34, 7 - (j % 2) * 2, 8 - t * 2, 0, Math.PI * 2); g.fill(); }
      g.fillRect(-28, -1.5, 56, 3); g.restore();
      // an acorn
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
  // a gateway on the way into the district: a stone wall with the name and a big acorn
  const nameTex = canvasTex((g, W, Hh) => {
    g.fillStyle = '#cdb994'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#5b4630'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 64px Georgia, "Times New Roman", serif'; g.fillText('HILLTOP DISTRICT', W / 2, Hh * 0.46);
    g.font = '28px Georgia, serif'; g.fillText('M E N I F E E', W / 2, Hh * 0.8);
  }, 1024, 160, false);
  { const x = FWY - 5.2, z = zG - 0.72, y = H(x, z);
    box(0.78, 0.09, 0.06, stone, x, y + 0.045, z);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.078), new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.9 })); face.position.set(x, y + 0.046, z + 0.031); root.add(face);
    box(0.12, 0.05, 0.12, stone, x + 0.5, y + 0.025, z); acorn(0.22, x + 0.5, y + 0.05, z); }
  // a guide sign over the northbound lanes before the exit
  { const signTex = canvasTex((g, W, Hh) => {
      g.fillStyle = '#0f6b3c'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#f4f4ee'; g.lineWidth = 6; g.strokeRect(9, 9, W - 18, Hh - 18);
      g.fillStyle = '#f4f4ee'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 70px "Hanken Grotesk", Arial, sans-serif'; g.fillText('Garbani Rd', W / 2, Hh * 0.33);
      g.font = '500 40px "Hanken Grotesk", Arial, sans-serif'; g.fillText('Hilltop District', W / 2, Hh * 0.6);
      g.font = '700 30px "Hanken Grotesk", Arial, sans-serif'; g.fillText('EXIT   1/4 MILE', W / 2, Hh * 0.84);
    }, 512, 192, false);
    const z = zG + 13, y = H(FWY, z);
    box(0.02, 0.28, 0.02, 0x8d8f91, FWY + 0.08, y + 0.14, z, root, { metalness: 0.6, roughness: 0.4 });
    box(0.02, 0.28, 0.02, 0x8d8f91, FWY + 0.62, y + 0.14, z, root, { metalness: 0.6, roughness: 0.4 });
    box(0.58, 0.016, 0.016, 0x8d8f91, FWY + 0.35, y + 0.255, z, root, { metalness: 0.6, roughness: 0.4 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })); s.position.set(FWY + 0.38, y + 0.255, z + 0.011); root.add(s); }
  // coast live oaks in the interchange: broad, low, dark canopies
  { const n = mobile ? 50 : 90, R = rng(1997), list = [];
    const rampD = (x, z) => { let d = 1e9; for (const r of ramps) for (let i = 0; i < r.pts.length; i += 3) { const p = r.pts[i], dd = Math.hypot(p.x - x, p.z - z) - (p.y - H(p.x, p.z)) * 1.7; if (dd < d) d = dd; } return d; };
    for (let tries = 0; list.length < n && tries < 4000; tries++) {
      const x = FWY + (R() - 0.5) * 9.5, z = zG + (R() - 0.5) * 17;
      if (Math.abs(x - FWY) < 0.85) continue;
      if (Math.abs(z - zG) < 0.5 + eG(x) * 1.8 && Math.abs(x - FWY) < 7.2) continue;
      if (rampD(x, z) < 0.2) continue;
      if (Math.abs(x - (FWY - 5.2)) < 0.7 && Math.abs(z - (zG - 0.72)) < 0.3) continue;
      list.push({ x, z, s: 0.07 + R() * 0.07, r: R() });
    }
    const can = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), list.length);
    const trk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.01, 1, 5).translate(0, 0.5, 0), mat(0x5d4b3b), list.length);
    const cc = new THREE.Color();
    list.forEach((t, i) => {
      const y = H(t.x, t.z);
      o3.position.set(t.x, y + t.s * 0.95, t.z); o3.scale.set(t.s * 1.35, t.s * 0.7, t.s * 1.25); o3.rotation.set(0, t.r * 6, 0); o3.updateMatrix(); can.setMatrixAt(i, o3.matrix);
      can.setColorAt(i, cc.set(t.r < 0.5 ? 0x66733f : 0x76824a));
      o3.position.set(t.x, y, t.z); o3.scale.set(1, t.s * 0.7, 1); o3.rotation.set(0, 0, 0); o3.updateMatrix(); trk.setMatrixAt(i, o3.matrix);
    });
    can.castShadow = trk.castShadow = true; root.add(can, trk); }

  /* ================= roads into the district ================= */
  const DIST = [[1186, 253], [1140, 258], [1100, 276], [1063, 297], [1030, 318], [1000, 337], [965, 352], [930, 364], [880, 378], [830, 393], [800, 402], [788, 407]];
  const distCurve = new THREE.CatmullRomCurve3(DIST.map(([x, y]) => { const p = P(x, y); p.y = H(p.x, p.z) + 0.004; return p; }), false, 'centripetal');
  const distLine = distCurve.getSpacedPoints(Math.ceil(distCurve.getLength() / 0.1));
  ribbon(distLine, -0.3, 0.3, roadMat(roadTex(0.3, [{ o: -0.006, w: 0.005, c: '#e6c250' }, { o: 0.006, w: 0.005, c: '#e6c250' }, { o: -0.13, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: 0.13, w: 0.006, c: '#f1efe8', dash: 0.3 }, { o: -0.3, band: 0.04, c: '#bdb6a8' }, { o: 0.26, band: 0.04, c: '#bdb6a8' }])), 0.5, 0.004);

  /* the drive: north on the 215, off at Garbani, over the bridge, west into the district, park on Main Street */
  const offR = (p, h, o) => V(p.x - h.z * o, p.y, p.z + h.x * o);       // o to the right of heading h
  const drivePts = [];
  for (let z = zG + 20; z > zG + 8.7; z -= 0.8) drivePts.push(V(FWY + 0.4, H(FWY + 0.4, z) + 0.004, z));
  const offRamp = ramps[0].pts;
  for (let i = 0; i < offRamp.length; i += 4) drivePts.push(offRamp[i].clone());
  drivePts.push(offRamp[offRamp.length - 1].clone());
  for (const [dx, dz] of [[1.57, 0.2], [1.46, 0.03], [1.3, -0.055]]) drivePts.push(V(FWY + dx, gY(FWY + dx, zG), zG + dz));
  for (let x = FWY + 1.05; x > FWY - 4.6; x -= 0.35) drivePts.push(V(x, gY(x, zG), zG - 0.065));
  { const h = new THREE.Vector3();
    for (let i = 2; i < distLine.length - 4; i += 3) { h.subVectors(distLine[i + 1], distLine[i - 1]).setY(0).normalize(); drivePts.push(offR(distLine[i], h, 0.065)); } }
  const sw = (d, off) => { const p = street.at(d); return V(p.x - p.dz * off, 0, p.z + p.dx * off); };
  const dPark = street.nearest(797, 441);
  for (const d of [0.3, 0.55, 0.8, 1.05, dPark - 0.12, dPark]) { const p = sw(d, 0.125); p.y = H(p.x, p.z) + 0.006; drivePts.push(p); }
  const drive = makePath(drivePts);
  const near = (path, q) => { let best = 0, bd = 1e9; for (let i = 0; i < path.lut.length; i++) { const d = path.lut[i].distanceTo(q); if (d < bd) { bd = d; best = i; } } return (best / (path.lut.length - 1)) * path.L; };
  const sGore = near(drive, offRamp[8]), sTerm = near(drive, offRamp[offRamp.length - 1]);
  const sWest = near(drive, V(FWY - 1.4, gY(FWY - 1.4, zG), zG - 0.065)), sDist = near(drive, distLine[30]), sMain = near(drive, sw(0.55, 0.125));
  // the district drive is shortened by one cut (CUTS): from the bridge to just before Haun Road
  const sJump = near(drive, P(962, 354));
  const carS1 = mono([[0, 0], [10, sGore - 0.3], [15.5, sGore + 4.6], [18.8, sTerm - 0.05], [19.8, sTerm + 0.02], [21.6, sTerm + 1.0], [24, sWest], [29.5, Math.min(sDist, sWest + 5.4)]]);
  const carS2 = mono([[29.5, sJump], [32.8, sMain], [35.4, drive.L], [200, drive.L + 1e-4]]);
  const carS = (T) => (T < CUT_DRIVE ? carS1(T) : carS2(T));

  /* the family's SUV */
  const famCar = (() => {
    const part = (g, x, y, z, shade) => { g.translate(x, y, z); const n = g.getAttribute('position').count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3)); return g; };
    const body = part(new THREE.BoxGeometry(0.094, 0.036, 0.215), 0, 0.034, 0, 1);
    const cab = new THREE.BoxGeometry(0.086, 0.034, 0.15); { const p = cab.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.92); if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) * 0.7); } }
    part(cab, 0, 0.069, -0.018, 0.13);
    const roof = part(new THREE.BoxGeometry(0.08, 0.005, 0.125), 0, 0.087, -0.024, 1);
    const rails = [-1, 1].map((s) => part(new THREE.BoxGeometry(0.004, 0.004, 0.11), s * 0.034, 0.091, -0.024, 0.2));
    const lamps = [-1, 1].map((s) => part(new THREE.BoxGeometry(0.02, 0.008, 0.004), s * 0.032, 0.04, 0.108, 3));
    const wheels = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => { const w = new THREE.CylinderGeometry(0.019, 0.019, 0.014, 10); w.rotateZ(Math.PI / 2); return part(w, sx * 0.045, 0.019, sz * 0.07, 0.05); });
    const m = new THREE.Mesh(mergeGeometries([body, cab, roof, ...rails, ...lamps, ...wheels].map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0x2a7f86, vertexColors: true, roughness: 0.35, metalness: 0.45 }));
    m.castShadow = true; root.add(m); return m;
  })();

  /* ================= people ================= */
  const PG = {
    leg: new THREE.CylinderGeometry(0.052, 0.04, 0.47, 6).translate(0, -0.235, 0),
    arm: new THREE.CylinderGeometry(0.036, 0.03, 0.36, 6).translate(0, -0.18, 0),
    torso: new THREE.CapsuleGeometry(0.115, 0.16, 3, 10),
    skirt: new THREE.CylinderGeometry(0.11, 0.2, 0.26, 12),
    head: new THREE.SphereGeometry(0.088, 14, 10),
    hair: new THREE.SphereGeometry(0.095, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    bag: new THREE.BoxGeometry(0.13, 0.15, 0.05).translate(0, -0.1, 0),
  };
  function person({ h, top, bottom, skin, hair, skirt = false, kid = false }) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const mk = (geo, c, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); parent.add(m); return m; };
    const legs = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.058, 0.47, 0); body.add(p); mk(PG.leg, bottom, 0, 0, 0, p); return p; });
    mk(PG.torso, top, 0, 0.665, 0);
    if (skirt) mk(PG.skirt, bottom, 0, 0.48, 0);
    const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.15, 0.82, 0); p.rotation.z = s * 0.08; body.add(p); mk(PG.arm, top, 0, 0, 0, p); return p; });
    const hs = kid ? 1.25 : 1;
    const head = mk(PG.head, skin, 0, 0.93 + (hs - 1) * 0.05, 0); head.scale.setScalar(hs);
    const hr = mk(PG.hair, hair, 0, 0.94 + (hs - 1) * 0.05, -0.008); hr.scale.setScalar(hs); hr.rotation.x = -0.45;
    const bags = arms.map((a, i) => { const b = new THREE.Mesh(PG.bag, mat([0xc9a46a, 0xf2ede2, 0xb5532b][i + 1])); b.position.y = -0.36; b.visible = false; a.add(b); return b; });
    g.scale.setScalar(h); root.add(g);
    return { g, body, legs, arms, bags, h, kid, ph: Math.random() * 6 };
  }
  // pose: walk (0 still .. 1 walking), run, sit, shoulders (riding on someone's shoulders), wave
  function pose(f, dt, { move = 0, run = 0, sit = 0, ride = 0, wave = 0 } = {}) {
    f.ph += dt * (move ? (run ? 13 : 8.4) : 0);
    const amp = move * (run ? 0.85 : 0.5), s = Math.sin(f.ph);
    f.legs[0].rotation.x = s * amp - sit * 1.45 - ride * 0.9; f.legs[1].rotation.x = -s * amp - sit * 1.45 - ride * 0.9;
    f.legs[0].rotation.z = -ride * 0.5; f.legs[1].rotation.z = ride * 0.5;
    f.arms[0].rotation.x = -s * amp * 0.8 - sit * 0.6; f.arms[1].rotation.x = s * amp * 0.8 - sit * 0.6;
    if (wave) { f.arms[1].rotation.x = -2.6 + Math.sin(f.ph * 0.5 + performance.now() / 160) * 0.25; }
    f.body.position.y = -sit * 0.2 + Math.abs(Math.cos(f.ph)) * move * (run ? 0.06 : 0.025);
    f.body.rotation.x = run * move * 0.18;
  }
  const FAM = [
    person({ h: 0.06, top: 0x2f4b6e, bottom: 0xc6b18a, skin: 0xc68a62, hair: 0x2b1d14 }),               // dad
    person({ h: 0.055, top: 0xb5532b, bottom: 0xeadcc2, skin: 0xd9a47e, hair: 0x3a2417, skirt: true }),  // mom
    person({ h: 0.037, top: 0xe2b93f, bottom: 0x7fa39c, skin: 0xd29a72, hair: 0x4a2c18, skirt: true, kid: true }),
    person({ h: 0.033, top: 0x3f8f8a, bottom: 0x2f3b55, skin: 0xd29a72, hair: 0x2b1d14, kid: true }),
  ];
  const place = (f, x, y, z, yaw) => { f.g.position.set(x, y, z); f.g.rotation.y = yaw; };

  /* the walks */
  const dCross = street.nearest(805, 497);
  const walkA = makePath([...[dPark, dPark + 0.4, dPark + 0.8, dPark + 1.2, dPark + 1.6, (dPark + dCross) / 2, dCross - 0.25, dCross - 0.08].map((d) => sw(d, 0.31)),
    sw(dCross + 0.02, 0), sw(dCross + 0.1, -0.34), P(822, 501), P(833, 501), P(842, 500.5), P(850, 499.5)].map((p) => { p.y = H(p.x, p.z); return p; }));
  const walkAs = mono([[37, 0], [52, walkA.L - 1.0], [57.6, walkA.L], [200, walkA.L + 1e-4]]);
  const dBrew = street.nearest(804, 527);
  const dShop0 = dBrew + 0.14;
  const walkB = makePath([sw(dBrew + 0.05, -0.36), sw(dBrew + 0.14, -0.3), ...[0.32, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].map((k) => sw(dShop0 + k, -0.33))].map((p) => { p.y = H(p.x, p.z); return p; }));
  const walkBs = mono([[78.4, 0], [90, walkB.L], [200, walkB.L + 1e-4]]);
  // along the creek, on its south bank
  const CRK = [[784, 678], [760, 686.8], [732, 697], [711, 725], [681, 761], [650, 792], [626, 833]];
  const creekPts = [];
  { const L0 = street.LEN; for (const k of [0.75, 0.45, 0.15]) creekPts.push(sw(L0 - k, -0.3));
    const c = CRK.map(([x, y]) => P(x, y));
    for (let i = 1; i < c.length - 1; i++) { const dx = c[i + 1].x - c[i - 1].x, dz = c[i + 1].z - c[i - 1].z, l = Math.hypot(dx, dz); creekPts.push(V(c[i].x + (dz / l) * 0.17, 0, c[i].z - (dx / l) * 0.17)); } }
  creekPts.forEach((p) => { p.y = H(p.x, p.z); });
  const walkC = makePath(creekPts);
  const walkCs = mono([[90, 0], [105.2, Math.min(walkC.L - 0.2, 3.7)], [200, Math.min(walkC.L - 0.19, 3.71)]]);

  // other kids playing in the square: loops on the lawn, a few at the splash pad, a ball
  const LAWN = V(SQ.x, 0, SQ.z + 0.125), PAD = V(SQ.x - 0.2, 0, SQ.z + 0.2);
  const ySq = H(SQ.x, SQ.z) + 0.016;
  const KR = rng(5150), kidCols = [0xe2b93f, 0xc98aa5, 0x7c8fb0, 0xd9573b, 0x6f8b78, 0xf4efe6, 0x9b5d8f, 0x3f8f8a, 0xe9a23b, 0x7aa05a];
  const skins = [0xf1c7a5, 0xd9a47e, 0xb67e57, 0x8d5a3b, 0x5f3b26, 0xe8b996];
  const KIDS = Array.from({ length: mobile ? 8 : 12 }, (_, i) => {
    const f = person({ h: 0.03 + KR() * 0.009, top: kidCols[i % kidCols.length], bottom: [0x2f3b55, 0x7fa39c, 0xc6b18a, 0x35363a][i % 4], skin: skins[Math.floor(KR() * skins.length)], hair: [0x2b1d14, 0x4a2c18, 0x8a5a2b, 0x1b1410][i % 4], skirt: KR() < 0.4, kid: true });
    const pad = i < 3;
    return { f, pad, c: pad ? PAD : LAWN, rx: pad ? 0.05 + KR() * 0.04 : 0.12 + KR() * 0.22, rz: pad ? 0.04 + KR() * 0.04 : 0.1 + KR() * 0.18, w: (KR() < 0.5 ? -1 : 1) * (0.7 + KR() * 0.8), a: KR() * 6.28 };
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), mat(0xe3462f, { roughness: 0.5 })); root.add(ball);
  // splash pad: a pale disc with jets that pulse
  { const d = new THREE.Mesh(new THREE.CircleGeometry(0.11, 32), mat(0xc9dbe0, { roughness: 0.4 })); d.rotation.x = -Math.PI / 2; d.position.set(PAD.x, ySq + 0.001, PAD.z); root.add(d); }
  const jetM = new THREE.MeshStandardMaterial({ color: 0xe4f3fb, transparent: true, opacity: 0.4, roughness: 0.2, emissive: 0x6aa7c4, emissiveIntensity: 0.15, depthWrite: false });
  const JETS = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 0.07; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0035, 1, 6).translate(0, 0.5, 0), jetM); m.position.set(PAD.x + Math.cos(a) * r, ySq, PAD.z + Math.sin(a) * r); root.add(m); return m; });

  /* the brewery patio on Main Street, lunch for four */
  const brew = { p: sw(dBrew, -0.36), h: street.at(dBrew) };
  street.hideCafes(dBrew - 0.3, dBrew + 0.3);
  const along = (p, k, o) => V(p.x + brew.h.dx * k - brew.h.dz * o, 0, p.z + brew.h.dz * k + brew.h.dx * o);
  { const y0 = H(brew.p.x, brew.p.z);
    // patio pavers between the sidewalk and the shopfront
    const tables = [-0.17, 0, 0.17];
    for (const k of tables) {
      const c = along(brew.p, k, 0); const y = H(c.x, c.z) + 0.01;
      const top = box(0.034, 0.003, k ? 0.04 : 0.075, 0x7a5636, c.x, y + 0.026, c.z); top.rotation.y = yawOf(brew.h.dx, brew.h.dz);
      box(0.004, 0.026, 0.004, 0x2f2b26, c.x, y + 0.013, c.z);
      const um = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.02, 10), mat(k ? 0xf1e9d8 : 0x3f5d57)); um.position.set(c.x, y + 0.085, c.z); um.castShadow = true; root.add(um);
      box(0.0025, 0.075, 0.0025, 0x2f2b26, c.x, y + 0.045, c.z);
      // glasses and plates
      for (let j = 0; j < (k ? 2 : 4); j++) { const q = along(c, (j - 1.5) * 0.016, (j % 2 ? 1 : -1) * 0.008); const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.002, 0.007, 8), mat(j % 2 ? 0xd9a13a : 0x8a4a2a, { roughness: 0.3 })); gl.position.set(q.x, y + 0.031, q.z); root.add(gl);
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.001, 12), mat(0xf4f1ea)); pl.position.set(q.x + 0.004, y + 0.028, q.z); root.add(pl); }
    }
    // strangers at the other tables
    const R = rng(77);
    for (const k of [-0.17, 0.17]) for (const s of [-1, 1]) {
      const f = person({ h: 0.054 + R() * 0.006, top: [0x6b7a54, 0xc98aa5, 0x7c8fb0, 0xdad2c0][Math.floor(R() * 4)], bottom: 0x35363a, skin: skins[Math.floor(R() * skins.length)], hair: 0x2b1d14 });
      const c = along(brew.p, k + s * 0.028, 0); place(f, c.x, H(c.x, c.z) + 0.01, c.z, yawOf(-brew.h.dx * s, -brew.h.dz * s)); pose(f, 0, { sit: 1 }); f.static = true;
    }
    // the sign on the shopfront
    const tex = canvasTex((g, W, Hh) => { g.fillStyle = '#1f3a33'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#d4b46a'; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, Hh - 20);
      g.fillStyle = '#f1e2bd'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 62px Georgia, serif'; g.fillText('BREWERY & KITCHEN', W / 2, Hh * 0.54); }, 1024, 140, false);
    const fp = sw(dBrew, -0.452), sg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.041), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0x332211, emissiveIntensity: 0.4 }));
    // face the street: the normal points from the shopfront back toward the centre line (+off)
    sg.position.set(fp.x, H(fp.x, fp.z) + 0.1, fp.z); sg.rotation.y = Math.atan2(-brew.h.dz, brew.h.dx);
    root.add(sg); }
  const SEATS = [[-0.02, -0.03], [0.02, -0.03], [-0.047, 0], [0.047, 0]];   // [along, across] for dad, mom, kids

  /* blade signs over the sidewalks of Main Street */
  { const SIGNS = [[425, 1, 'BAKERY', '#7a2f1f'], [470, 1, 'BOOKS', '#1f3a33'], [492, 1, 'TOYS', '#2a4f7a'], [518, 1, 'FLOWERS', '#6b3f5e'], [545, 1, 'BOUTIQUE', '#33302b'],
      [442, -1, 'COFFEE', '#3b2a20'], [466, -1, 'GELATO', '#2f6b66'], [488, -1, 'MARKET', '#5a6b2a'], [548, -1, 'OUTFITTERS', '#33302b']];
    const bracket = mat(0x2b2723, { metalness: 0.5, roughness: 0.5 });
    for (const [py, side, text, bg] of SIGNS) {
      const d = street.nearest(800, py), p = street.at(d), off = side * 0.47, c = sw(d, off), y = H(c.x, c.z) + 0.088;
      const tex = canvasTex((g, W, Hh) => { g.fillStyle = bg; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#d4b46a'; g.lineWidth = 5; g.strokeRect(8, 8, W - 16, Hh - 16);
        g.fillStyle = '#f4ead2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${text.length > 7 ? 40 : 50}px Georgia, serif`; g.fillText(text, W / 2, Hh * 0.55); }, 256, 160, false);
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
      for (const s of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.04), m); pl.position.set(c.x + p.dx * s * 0.0012, y, c.z + p.dz * s * 0.0012); pl.rotation.y = Math.atan2(p.dx * s, p.dz * s); root.add(pl); }
      const fx = sw(d, side * 0.51); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.045), bracket);
      arm.position.set((c.x + fx.x) / 2, y + 0.024, (c.z + fx.z) / 2); arm.rotation.y = Math.atan2(-p.dz * side, p.dx * side); root.add(arm);
    } }

  /* ================= camera ================= */
  const cam = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fog: 1 };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Hd = new THREE.Vector3(), C1 = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fog: 1 }, C0 = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fog: 1 };
  function chase(s, out, back = 0.62, up = 0.19, ahead = 1.15, side = 0) {
    drive.at(s, A); drive.head(s, 0.3, Hd);
    out.pos.copy(A).addScaledVector(Hd, -back); out.pos.x += -Hd.z * side; out.pos.z += Hd.x * side; out.pos.y = Math.max(out.pos.y, A.y) + up;
    out.target.copy(A).addScaledVector(Hd, ahead); out.target.y = A.y + 0.03;
    out.fog = 1; return out;
  }
  function follow(path, s, out, back = 0.42, up = 0.082, ahead = 0.7) {
    path.at(s - back, out.pos); out.pos.y = H(out.pos.x, out.pos.z) + up;
    path.at(s + ahead, out.target); out.target.y = H(out.target.x, out.target.z) + 0.045;
    out.fog = 1; return out;
  }
  const UP = (v, y) => { v.y += y; return v; };
  const SQV = { pos: UP(P(847.5, 504.5), ySq + 0.15), target: V(SQ.x + 0.05, ySq + 0.02, SQ.z + 0.12) };
  // camera for a chapter at story time T
  function shot(i, T, out) {
    const ch = STORY[i];
    switch (ch.k) {
      case 'freeway': { const k = sm(0, 7, T); return chase(carS(T), out, 0.62 + (1 - k) * 0.5, 0.19 + (1 - k) * 0.35, 1.15, (1 - k) * 0.45); }
      case 'exit': {
        chase(carS(T), out);
        const w = sm(10.8, 14, T) * (1 - sm(19.6, 23, T));
        if (w > 0) {
          drive.at(carS(T), A);
          B.set(FWY + 2.9 - sm(12, 19, T) * 0.5, yB + 1.0 + sm(12, 19, T) * 0.15, zG + 2.7 - sm(12, 19, T) * 0.9);
          out.pos.lerp(B, w);
          A.lerp(V(FWY + 0.35, yB * 0.6, zG), 0.3); out.target.lerp(A, w);
        }
        return out;
      }
      case 'drive': { const k = sm(34.5, 37, T); return chase(carS(T), out, 0.62 - k * 0.1, 0.19 - k * 0.06); }
      case 'mainst': return follow(walkA, walkAs(T), out);
      case 'square': {
        follow(walkA, walkAs(T), out);
        const w = sm(55.5, 60, T);
        if (w > 0) { const a = (T - 60) * 0.018; B.copy(SQV.pos).sub(LAWN); B.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -Math.max(0, a)); B.add(LAWN); out.pos.lerp(B, w); out.target.lerp(SQV.target, w); }
        return out;
      }
      case 'lunch': {
        // from the street side, facing the parents, with the shopfront and its sign behind them
        const u = sm(66, 78, T);
        const p = along(brew.p, -0.1 + u * 0.1, 0.3 - u * 0.07); out.pos.set(p.x, H(p.x, p.z) + 0.08 - u * 0.012, p.z);
        const t = along(brew.p, 0.01, -0.03); out.target.set(t.x, H(t.x, t.z) + 0.05, t.z); out.fog = 1; return out;
      }
      case 'shop': return follow(walkB, walkBs(T), out, 0.4, 0.07);
      case 'creek': return follow(walkC, walkCs(T), out, 0.4, 0.075, 0.8);
      case 'festival': {
        const u = sm(115, 124.5, T), d = sm(106, 115, T);
        out.pos.set(SQ.x - 0.03, ySq + 0.12 + d * 0.03, SQ.z + 1.1 - d * 0.12);
        out.target.set(SQ.x, ySq + 0.32 + d * 0.1, SQ.z - 0.6);
        B.set(SQ.x + 3.4, ySq + 3.1, SQ.z + 6.4); out.pos.lerp(B, u);
        out.target.lerp(V(SQ.x - 0.3, ySq + 0.55, SQ.z - 0.4), u);
        out.fog = 1 + u * 3.5; return out;
      }
    }
    return out;
  }
  const chapterAt = (T) => { let i = 0; for (let j = 0; j < STORY.length; j++) if (T >= STORY[j].t) i = j; return i; };

  /* ================= per frame ================= */
  const st = { T: 0 };
  let lastT = -1;
  function frame(dt, time) {
    const T = st.T, i = chapterAt(T), ch = STORY[i];
    // camera: blend in from the end of the previous chapter, unless this one opens on a cut
    shot(i, T, cam);
    const bl = 2.4;
    if (i > 0 && !ch.cut && T - ch.t < bl) { shot(i - 1, ch.t - 1e-3, C0); const k = smooth((T - ch.t) / bl); cam.pos.lerpVectors(C0.pos, cam.pos, k); cam.target.lerpVectors(C0.target, cam.target, k); cam.fog = lerp(C0.fog, cam.fog, k); }

    // the car
    const s = carS(T); drive.at(s, A); drive.head(s, 0.12, Hd);
    famCar.position.copy(A); famCar.rotation.set(0, yawOf(Hd.x, Hd.z), 0);
    const moving = Math.abs(T - lastT) > 1e-4 ? 1 : 0; lastT = T;

    // the family
    const showFam = T >= 37.1;
    FAM.forEach((f) => { f.g.visible = showFam; f.bags.forEach((b) => { b.visible = !f.kid && T >= 78 && T < 106; }); });
    if (showFam) {
      let path = null, sL = 0, v = 0;
      if (T < 66) { path = walkA; sL = walkAs(T); v = walkAs(T + 0.05) - sL; }
      else if (T >= 78 && T < 90) { path = walkB; sL = walkBs(T); v = walkBs(T + 0.05) - sL; }
      else if (T >= 90 && T < 106) { path = walkC; sL = walkCs(T); v = walkCs(T + 0.05) - sL; }
      const walking = v > 0.0015 ? 1 : 0;
      if (path) {
        path.at(sL, A); path.head(sL, 0.1, Hd);
        const rx = -Hd.z, rz = Hd.x;
        const F = [[0.03, -0.012], [-0.026, -0.004], [0.006, 0.052], [-0.05, 0.04]];
        FAM.forEach((f, k) => {
          let [o, a] = F[k];
          let x = A.x + rx * o + Hd.x * a, z = A.z + rz * o + Hd.z * a, yaw = yawOf(Hd.x, Hd.z), run = 0, mv = walking;
          // the kids run off to play once the family reaches the square
          if (f.kid && ch.k === 'square') {
            const kk = sm(57, 59.5, T), K = KIDS[k - 2];
            const ang = K.a + time * K.w, kx = K.c.x + Math.cos(ang) * K.rx, kz = K.c.z + Math.sin(ang) * K.rz;
            const tx = -Math.sin(ang) * K.rx * K.w, tz = Math.cos(ang) * K.rz * K.w;
            if (kk > 0) { x = lerp(x, kx, kk); z = lerp(z, kz, kk); yaw = kk < 1 ? yawOf(kx - x + 1e-6, kz - z) : yawOf(tx, tz); run = 1; mv = 1; }
          }
          if (!f.kid && ch.k === 'square' && T > 57.6) { yaw = yawOf(LAWN.x - x, LAWN.z - z); mv = 0; }
          const lift = Math.abs(x - SQ.x) < 0.75 && Math.abs(z - SQ.z) < 0.75 ? 0.016 : 0.01;
          place(f, x, H(x, z) + lift, z, yaw);
          // step out of the car
          const pop = sm(37.1 + k * 0.25, 37.7 + k * 0.25, T); f.g.scale.setScalar(f.h * Math.max(0.001, pop));
          pose(f, dt, { move: mv, run });
        });
      } else if (ch.k === 'lunch') {
        FAM.forEach((f, k) => {
          const [a, o] = SEATS[k], q = along(brew.p, a, o);
          const yaw = k < 2 ? Math.atan2(-brew.h.dz, brew.h.dx) : yawOf(-brew.h.dx * Math.sign(a), -brew.h.dz * Math.sign(a));
          place(f, q.x, H(q.x, q.z) + 0.01, q.z, yaw); f.g.scale.setScalar(f.h);
          pose(f, dt, { sit: 1, wave: k === 3 && T > 71 && T < 73.5 ? 1 : 0 });
        });
      } else if (ch.k === 'festival') {
        const spots = [[0.03, 0.43], [-0.035, 0.44], [-0.065, 0.42], [0.03, 0.43]];
        FAM.forEach((f, k) => {
          const [ox, oz] = spots[k];
          const ride = k === 3 ? 1 : 0;
          place(f, SQ.x + ox, ySq + (ride ? FAM[0].h * 0.86 : 0), SQ.z + oz + (ride ? 0.004 : 0), Math.PI);
          f.g.scale.setScalar(f.h);
          pose(f, dt, { ride, wave: k === 2 ? 1 : 0 });
        });
      }
    }
    // kids in the square, a ball, the splash pad
    const sqOn = (T > 50 && T < 70) || T >= 106;
    KIDS.forEach((K) => {
      K.f.g.visible = sqOn;
      if (!sqOn) return;
      const ang = K.a + time * K.w, x = K.c.x + Math.cos(ang) * K.rx, z = K.c.z + Math.sin(ang) * K.rz;
      const night = T >= 106;
      if (night) { // at the festival they stand with the crowd near the lawn's south edge
        const a = K.a, px = SQ.x + Math.cos(a) * 0.3, pz = SQ.z + 0.3 + Math.sin(a) * 0.08;
        place(K.f, px, ySq, pz, Math.PI); pose(K.f, dt, { move: 0 }); return;
      }
      place(K.f, x, ySq, z, yawOf(-Math.sin(ang) * K.rx * K.w, Math.cos(ang) * K.rz * K.w));
      pose(K.f, dt, { move: 1, run: 1 });
      if (K.pad) K.f.body.position.y += Math.abs(Math.sin(time * 6 + K.a)) * 0.08;
    });
    ball.visible = sqOn && T < 106;
    if (ball.visible) {
      const a = KIDS[4].f.g.position, b = KIDS[5].f.g.position, per = 1.4, u = (time % per) / per, fwd = Math.floor(time / per) % 2 === 0;
      const p0 = fwd ? a : b, p1 = fwd ? b : a;
      ball.position.set(lerp(p0.x, p1.x, u), ySq + 0.005 + Math.sin(u * Math.PI) * 0.06, lerp(p0.z, p1.z, u));
    }
    JETS.forEach((j, k) => { j.visible = sqOn && T < 106; j.scale.y = 0.012 + (0.5 + 0.5 * Math.sin(time * 3 + k * 0.8)) * 0.022; });
    return cam;
  }

  return { root, st, frame, chapterAt,
    night(T) { return T < 93 ? 0 : T < 106 ? sm(93, 104.5, T) : 1; },
    event(T) { return T >= 106 ? 'festival' : ''; },
  };
}
