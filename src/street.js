// Hilltop District — street level and events for the master plan model.
//  * Walk mode: an eye-level stroll down Main Street, Garbani Road to the creek, with
//    paving, street lamps, café umbrellas and people on the sidewalks.
//  * Events: market day (stalls fill the street), festival night (lanterns, stage
//    lights, fireworks over the square) and holiday lights (rooflines, trees and a
//    tree on the square). Everything here is illustrative.
// Units follow scene.js: 1 = 100 ft, north is -z.
import * as THREE from 'three';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

export function createStreet(ctx) {
  const { scene, square, H, wx, wz, rng, mobile, SITES, LAMPS, FEST_ENDS, ROOFS, T, MAIN_ST, glowPoints, makeGlowMat } = ctx;
  const o3 = new THREE.Object3D();

  /* ---------- the walking line ---------- */
  const curve = new THREE.CatmullRomCurve3(MAIN_ST.map(([x, y]) => new THREE.Vector3(wx(x), 0, wz(y))), false, 'centripetal');
  const LEN = curve.getLength();
  const NS = Math.ceil(LEN / 0.02);
  const LUT = curve.getSpacedPoints(NS);
  // point at distance d along the line, with its unit heading
  function at(d) {
    const u = clamp01(d / LEN) * NS, i = Math.min(NS - 1, Math.floor(u)), f = u - i;
    const a = LUT[i], b = LUT[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: a.x + dx * f, z: a.z + dz * f, dx: dx / l, dz: dz / l };
  }
  // right of the heading is (-dz, dx)
  const side = (p, off) => [p.x - p.dz * off, p.z + p.dx * off];

  const street = new THREE.Group(); scene.add(street);

  /* paving: asphalt between the curbs, stone pavers on the sidewalks */
  function canvasTex(draw, size = 256) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const TR = rng(515);
  const pavers = canvasTex((g, n) => {
    g.fillStyle = '#b6aa96'; g.fillRect(0, 0, n, n);
    const rows = 8, h = n / rows;
    for (let r = 0; r < rows; r++) {
      const w = n / 4, sh = r % 2 ? w / 2 : 0;
      for (let k = -1; k < 5; k++) { const v = 206 + TR() * 22; g.fillStyle = `rgb(${v + 10},${v + 2},${v - 14})`; g.fillRect(k * w + sh + 1.5, r * h + 1.5, w - 3, h - 3); }
    }
  });
  const asphalt = canvasTex((g, n) => {
    g.fillStyle = '#6f6a62'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) { const v = 90 + TR() * 50; g.fillStyle = `rgba(${v},${v - 3},${v - 8},.35)`; g.fillRect(TR() * n, TR() * n, 1.5, 1.5); }
  });
  function ribbon(o0, o1, lift, mat, uLen) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NS; i += 2) {
      const p = at((i / NS) * LEN);
      for (const [k, o] of [[0, o0], [1, o1]]) { const [x, z] = side(p, o); pos.push(x, H(x, z) + lift, z); uv.push(k * Math.abs(o1 - o0) / uLen, (i / NS) * LEN / uLen); }
    }
    for (let i = 0; i < pos.length / 6 - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; street.add(m);
    return m;
  }
  const pave = new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const road = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  ribbon(-0.19, 0.19, 0.006, road, 0.25);
  ribbon(-0.5, -0.19, 0.009, pave, 0.08);
  ribbon(0.19, 0.5, 0.009, pave, 0.08);
  // curbs
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.9 });
  for (const o of [-0.19, 0.19]) ribbon(o - 0.004 * Math.sign(o), o + 0.004 * Math.sign(o), 0.0095, curbMat, 1);
  // a soft centre line
  { const m = new THREE.MeshStandardMaterial({ color: 0xb9a777, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
    ribbon(-0.0026, -0.0012, 0.0065, m, 1); ribbon(0.0012, 0.0026, 0.0065, m, 1); }

  /* street lamps (every street that has night lights) */
  const bronze = new THREE.MeshStandardMaterial({ color: 0x3b362e, roughness: 0.6, metalness: 0.3 });
  const postG = new THREE.CylinderGeometry(0.0018, 0.0028, 0.14, 6); postG.translate(0, 0.07, 0);
  const headG = new THREE.CylinderGeometry(0.007, 0.0045, 0.016, 6); headG.translate(0, 0.142, 0);
  const posts = new THREE.InstancedMesh(postG, bronze, LAMPS.length), heads = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0xf3e3bf, emissive: 0xffc985, emissiveIntensity: 0, roughness: 0.4 }), LAMPS.length);
  LAMPS.forEach(([x, z], i) => { o3.position.set(x, H(x, z), z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); posts.setMatrixAt(i, o3.matrix); heads.setMatrixAt(i, o3.matrix); });
  posts.castShadow = true; street.add(posts, heads);

  /* who is either side: the nearest building on the left and on the right */
  const SW = SITES.filter((s) => s.use !== 'parking').map((st) => ({ st, x: wx(st.c[0]), z: wz(st.c[1]) }));
  function sides(d) {
    const p = at(d); let L = null, R = null, dl = 1e9, dr = 1e9;
    for (const o of SW) {
      const rx = o.x - p.x, rz = o.z - p.z, along = rx * p.dx + rz * p.dz, lat = -rx * p.dz + rz * p.dx;
      if (Math.abs(along) > 1.1 || Math.abs(lat) > 2.0 || Math.abs(lat) < 0.2) continue;
      const dd = Math.hypot(along * 1.5, lat);
      if (lat > 0) { if (dd < dr) { dr = dd; R = o.st; } } else if (dd < dl) { dl = dd; L = o.st; }
    }
    return { L, R };
  }

  /* café umbrellas in front of the shops */
  const cafes = [];
  for (let d = 0.35; d < LEN - 0.3; d += 0.27) {
    const s = sides(d);
    for (const [sd, st] of [[-1, s.L], [1, s.R]]) if (st && st.use === 'retail' && TR() < 0.8) cafes.push({ d: d + (TR() - 0.5) * 0.08, off: sd * (0.41 + TR() * 0.04), c: [0xf1e9d8, 0xb5532b, 0x6f8b78, 0xe2c26a][Math.floor(TR() * 4)] });
  }
  const canopyG = new THREE.ConeGeometry(0.042, 0.016, 10); canopyG.translate(0, 0.062, 0);
  const poleG = new THREE.CylinderGeometry(0.0011, 0.0011, 0.062, 4); poleG.translate(0, 0.031, 0);
  const tableG = new THREE.CylinderGeometry(0.013, 0.013, 0.002, 12); tableG.translate(0, 0.026, 0);
  const canopies = new THREE.InstancedMesh(canopyG, new THREE.MeshStandardMaterial({ roughness: 0.9 }), cafes.length);
  const cpoles = new THREE.InstancedMesh(poleG, bronze, cafes.length), tables = new THREE.InstancedMesh(tableG, new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.7 }), cafes.length);
  cafes.forEach((c, i) => { const p = at(c.d); const [x, z] = side(p, c.off); o3.position.set(x, H(x, z) + 0.009, z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix();
    canopies.setMatrixAt(i, o3.matrix); cpoles.setMatrixAt(i, o3.matrix); tables.setMatrixAt(i, o3.matrix); canopies.setColorAt(i, new THREE.Color(c.c)); });
  canopies.castShadow = true; street.add(canopies, cpoles, tables);

  /* people on the sidewalks (more of them for markets and festivals, walking the street too) */
  const PMAX = mobile ? 130 : 260, PBASE = Math.round(PMAX * 0.5);
  const bodyG = new THREE.CapsuleGeometry(0.0078, 0.026, 2, 8), headSG = new THREE.SphereGeometry(0.0062, 10, 8);
  const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ roughness: 0.95 }), PMAX);
  const headsP = new THREE.InstancedMesh(headSG, new THREE.MeshStandardMaterial({ roughness: 0.8 }), PMAX);
  const PR = rng(808), people = [];
  const coats = [0xb5532b, 0x3f5d57, 0xe2c26a, 0xf4efe6, 0x6b7a54, 0x35363a, 0xc98aa5, 0x7c8fb0, 0x8a6a4f, 0xdad2c0];
  const skins = [0xf1c7a5, 0xd9a47e, 0xb67e57, 0x8d5a3b, 0x5f3b26, 0xe8b996];
  for (let i = 0; i < PMAX; i++) {
    const inStreet = i >= PBASE && PR() < 0.55;
    const sd = PR() < 0.5 ? -1 : 1;
    people.push({ d: PR() * LEN, off: inStreet ? sd * (0.02 + PR() * 0.06) : sd * (0.26 + PR() * 0.17), dir: PR() < 0.5 ? -1 : 1, v: 0.018 + PR() * 0.016, ph: PR() * 6.28, still: PR() < 0.18 });
    bodies.setColorAt(i, new THREE.Color(coats[Math.floor(PR() * coats.length)]));
    headsP.setColorAt(i, new THREE.Color(skins[Math.floor(PR() * skins.length)]));
  }
  bodies.castShadow = true; street.add(bodies, headsP);

  street.visible = false;

  /* ---------- market day: stalls fill the north half of Main Street ---------- */
  const market = new THREE.Group(); scene.add(market);
  const stalls = [];
  for (let d = 0.5; d < Math.min(LEN * 0.55, 5.6); d += 0.15) for (const sd of [-1, 1]) if (TR() < 0.9) stalls.push({ d: d + (TR() - 0.5) * 0.03, off: sd * (0.12 + TR() * 0.015), c: [0xf6f1e6, 0xb5532b, 0x6f8b78, 0xe2c26a, 0xd98a62, 0x7c8fb0][Math.floor(TR() * 6)] });
  const tentG = new THREE.ConeGeometry(0.068, 0.03, 4); tentG.rotateY(Math.PI / 4); tentG.translate(0, 0.088, 0);
  const counterG = new THREE.BoxGeometry(0.085, 0.03, 0.05); counterG.translate(0, 0.015, 0);
  const legG = new THREE.CylinderGeometry(0.0012, 0.0012, 0.075, 4); legG.translate(0, 0.0375, 0);
  const tents = new THREE.InstancedMesh(tentG, new THREE.MeshStandardMaterial({ roughness: 0.9 }), stalls.length);
  const counters = new THREE.InstancedMesh(counterG, new THREE.MeshStandardMaterial({ color: 0x9c7a55, roughness: 0.9 }), stalls.length);
  const legs = new THREE.InstancedMesh(legG, bronze, stalls.length * 4);
  // produce on the counters
  const goodsG = new THREE.BoxGeometry(0.07, 0.006, 0.036); goodsG.translate(0, 0.033, 0);
  const goods = new THREE.InstancedMesh(goodsG, new THREE.MeshStandardMaterial({ roughness: 1 }), stalls.length);
  const goodsC = [0xd9573b, 0xe9b93f, 0x7aa05a, 0xc97b4a, 0x9b5d8f];
  tents.castShadow = counters.castShadow = true;
  market.add(tents, counters, legs, goods);
  market.visible = false;
  function placeStalls(k) {
    stalls.forEach((s, i) => {
      const p = at(s.d); const [x, z] = side(p, s.off), y = H(x, z) + 0.009, rot = Math.atan2(p.dx, p.dz);
      const kk = smooth((k - (i % 9) * 0.04) / 0.6);
      o3.position.set(x, y, z); o3.rotation.set(0, rot, 0); o3.scale.set(1, Math.max(0.001, kk), 1); o3.updateMatrix();
      tents.setMatrixAt(i, o3.matrix); counters.setMatrixAt(i, o3.matrix); goods.setMatrixAt(i, o3.matrix);
      if (k === 0 || i === 0) { tents.setColorAt(i, new THREE.Color(s.c)); goods.setColorAt(i, new THREE.Color(goodsC[i % goodsC.length])); }
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], j) => {
        const lx = x + Math.cos(rot) * a * 0.04 + Math.sin(rot) * b * 0.024, lz = z - Math.sin(rot) * a * 0.04 + Math.cos(rot) * b * 0.024;
        o3.position.set(lx, y, lz); o3.rotation.set(0, 0, 0); o3.scale.set(1, Math.max(0.001, kk), 1); o3.updateMatrix(); legs.setMatrixAt(i * 4 + j, o3.matrix);
      });
    });
    for (const m of [tents, counters, legs, goods]) m.instanceMatrix.needsUpdate = true;
  }
  stalls.forEach((s, i) => { tents.setColorAt(i, new THREE.Color(s.c)); goods.setColorAt(i, new THREE.Color(goodsC[i % goodsC.length])); });
  placeStalls(0);

  /* ---------- festival night ---------- */
  const uFest = { value: 0 }, uHoli = { value: 0 };
  const FEST = ['#ff6b5a', '#ffc94a', '#5ad1c8', '#c78bff', '#ff8fc3', '#9be15d', '#ffa14a'];
  const lanterns = glowPoints(FEST_ENDS.map((p, i) => ({ x: p.x, y: p.y - 0.004, z: p.z, c: FEST[i % FEST.length], s: 0.12, tw: 0.15 })), makeGlowMat(uFest));
  scene.add(lanterns);
  // stage lights sweeping the sky above the square
  const beamMats = [], beams = new THREE.Group();
  beams.position.set(0, 0.27, -0.42); square.add(beams);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(0.13, 1.1, 20, 1, true); g.rotateX(Math.PI); g.translate(0, 0.55, 0);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const b = new THREE.Mesh(g, m); b.position.x = (i - 1.5) * 0.11; beams.add(b); beamMats.push(m);
  }
  beams.visible = false;
  // fireworks over the square
  const FB = mobile ? 5 : 8, FP = 72, SQ = square.position;
  const fwList = [];
  for (let b = 0; b < FB; b++) for (let p = 0; p <= FP; p++) fwList.push({ x: SQ.x, y: -50, z: SQ.z, c: '#000000', s: p === 0 ? 0.08 : 0.1, tw: 0.25 });
  const fireworks = glowPoints(fwList, makeGlowMat(uFest)); scene.add(fireworks);
  const fwPos = fireworks.geometry.getAttribute('position'), fwCol = fireworks.geometry.getAttribute('aColor');
  const FR = rng(1977);
  const dirs = Array.from({ length: FP }, () => { const u = FR() * 2 - 1, a = FR() * Math.PI * 2, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a), 0.85 + FR() * 0.3]; });
  const bursts = Array.from({ length: FB }, (_, b) => ({ off: b * (4.2 / FB) + FR() * 0.5, per: 3.9 + FR() * 1.2, cyc: -1, x: 0, y: 0, z: 0, r: 1, col: new THREE.Color(), col2: new THREE.Color() }));
  const tmpC = new THREE.Color();
  function fireworksFrame(time) {
    for (let b = 0; b < FB; b++) {
      const B = bursts[b], tt = time + B.off, cyc = Math.floor(tt / B.per), t = tt - cyc * B.per;
      if (cyc !== B.cyc) {
        B.cyc = cyc; const r = rng(cyc * 31 + b * 7);
        B.x = SQ.x + (r() - 0.5) * 2.6; B.z = SQ.z + (r() - 0.5) * 2.6; B.y = H(B.x, B.z) + 1.6 + r() * 1.1; B.r = 0.55 + r() * 0.45;
        B.col.set(FEST[Math.floor(r() * FEST.length)]); B.col2.set(r() < 0.5 ? '#fff3d6' : FEST[Math.floor(r() * FEST.length)]);
      }
      const base = b * (FP + 1);
      const rise = 0.85, boom = 2.6;
      if (t < rise) {
        const k = t / rise, y0 = H(B.x, B.z);
        fwPos.setXYZ(base, B.x, y0 + (B.y - y0) * (1 - (1 - k) * (1 - k)), B.z);
        tmpC.set('#ffd9a0').multiplyScalar(0.9); fwCol.setXYZ(base, tmpC.r, tmpC.g, tmpC.b);
        for (let p = 1; p <= FP; p++) fwCol.setXYZ(base + p, 0, 0, 0);
      } else if (t < rise + boom) {
        const k = t - rise, out = (1 - Math.exp(-k * 2.6)) / 2.6 * 2.4, fall = 0.09 * k * k, fade = Math.pow(1 - k / boom, 1.6);
        fwCol.setXYZ(base, 0, 0, 0);
        for (let p = 1; p <= FP; p++) {
          const [dx, dy, dz, sp] = dirs[p - 1], R = B.r * sp * out;
          fwPos.setXYZ(base + p, B.x + dx * R, B.y + dy * R - fall, B.z + dz * R);
          const flick = 0.75 + 0.25 * Math.sin(time * 40 + p * 7.1);
          tmpC.copy(p % 3 ? B.col : B.col2).multiplyScalar(fade * flick * (k < 0.12 ? 1.6 : 1)); fwCol.setXYZ(base + p, tmpC.r, tmpC.g, tmpC.b);
        }
      } else for (let p = 0; p <= FP; p++) fwCol.setXYZ(base + p, 0, 0, 0);
    }
    fwPos.needsUpdate = true; fwCol.needsUpdate = true;
  }

  /* ---------- holiday lights ---------- */
  const HR = rng(1225);
  const roofSets = [1, 2, 3].map((ph) => {
    const list = [];
    for (const r of ROOFS) if (r.phase === ph) {
      const ring = r.o.map(([x, y]) => [wx(x), wz(y)]);
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], L = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d < L; d += 0.085) { const t = d / L; list.push({ x: ax + (bx - ax) * t, y: r.top + 0.005, z: az + (bz - az) * t, c: HR() < 0.82 ? '#ffe6bd' : '#ffc061', s: 0.055, tw: 0.3 }); }
      }
    }
    const pts = glowPoints(list, makeGlowMat(uHoli)); scene.add(pts); return pts;
  });
  // lights in the trees
  const TL = [], TLC = ['#ffe6bd', '#ffe6bd', '#ffe6bd', '#ff4d4d', '#5fd17a', '#ffc061'];
  for (const t of T) for (let j = 0; j < 4; j++) { const a = HR() * Math.PI * 2, u = HR() * 1.4 - 0.5; TL.push({ t, a, u, c: TLC[Math.floor(HR() * TLC.length)] }); }
  const treeLights = glowPoints(TL.map((l) => ({ x: 0, y: -50, z: 0, c: l.c, s: 0.05, tw: 0.45 })), makeGlowMat(uHoli)); scene.add(treeLights);
  const tlPos = treeLights.geometry.getAttribute('position');
  let tlLift = -1;
  function placeTreeLights(lift) {
    TL.forEach((l, i) => { const t = l.t, s = t.s, cy = H(t.x, t.z) + s * 0.95 + lift * s * 0.9, rr = s * Math.sqrt(Math.max(0.05, 1 - l.u * l.u * 0.6)) * 1.02;
      tlPos.setXYZ(i, t.x + Math.cos(l.a) * rr, cy + l.u * s * 1.1, t.z + Math.sin(l.a) * rr); });
    tlPos.needsUpdate = true;
  }
  // a tree on the town square, wrapped in lights
  const xmas = new THREE.Group(); xmas.position.set(0, 0, 0.12); square.add(xmas);
  { const m = new THREE.MeshStandardMaterial({ color: 0x2c4a35, roughness: 0.9, flatShading: true });
    [[0.13, 0.2, 0.06], [0.105, 0.17, 0.17], [0.075, 0.14, 0.27]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), m); c.position.y = y + h / 2 - 0.04; c.castShadow = true; xmas.add(c); });
    const lights = [];
    for (let i = 0; i < 90; i++) { const t = i / 90, y = 0.03 + t * 0.36, r = (1 - t) * 0.125 + 0.008, a = t * Math.PI * 2 * 6; lights.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, c: i % 5 === 0 ? '#ff4d4d' : i % 7 === 0 ? '#5fd17a' : '#ffe2a8', s: 0.05, tw: 0.4 }); }
    lights.push({ x: 0, y: 0.43, z: 0, c: '#ffd36b', s: 0.3, tw: 0.1 });
    xmas.add(glowPoints(lights, makeGlowMat(uHoli))); }
  xmas.visible = false;

  /* ---------- walking ---------- */
  const W = { d: 0, auto: true, speed: 0.12, input: 0, yaw: 0, pitch: -0.02, lastLook: -1e9, ended: false, LEN };
  function reset() { W.d = 0; W.auto = true; W.ended = false; W.yaw = 0; W.pitch = -0.02; W.input = 0; }
  const pose = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  let bobT = 0;
  function step(dt, now) {
    const v = (W.auto ? W.speed : 0) + W.input * 0.26;
    const d0 = W.d;
    W.d = Math.min(LEN, Math.max(0, W.d + v * dt));
    if (W.auto && W.d >= LEN - 1e-4) { W.auto = false; W.ended = true; }
    const moving = Math.abs(W.d - d0) > 1e-6;
    if (moving) bobT += Math.abs(W.d - d0) / 0.028;
    if (now - W.lastLook > 2600) { W.yaw *= Math.pow(0.35, dt); W.pitch += (-0.02 - W.pitch) * (1 - Math.pow(0.35, dt)); }
  }
  function computePose() {
    const p = at(W.d), q = at(Math.min(LEN, W.d + 0.8));
    let hx = q.x - p.x, hz = q.z - p.z; const l = Math.hypot(hx, hz);
    if (l < 1e-3) { hx = p.dx; hz = p.dz; } else { hx /= l; hz /= l; }
    const a = Math.atan2(hx, hz) + W.yaw, cp = Math.cos(W.pitch);
    const y = H(p.x, p.z) + 0.058 + Math.sin(bobT * Math.PI) * 0.0007;
    pose.pos.set(p.x, y, p.z);
    pose.target.set(p.x + Math.sin(a) * cp, y + Math.sin(W.pitch), p.z + Math.cos(a) * cp);
    return pose;
  }

  /* ---------- per frame ---------- */
  let lastMarket = -1;
  function update(st) {
    const { walkK, night, ev, time, dt, phase } = st;
    street.visible = walkK > 0.01;
    heads.material.emissiveIntensity = night * 1.4;
    const busy = Math.max(ev.market, ev.festival) > 0.5;
    if (street.visible) {
      const n = busy ? PMAX : PBASE;
      bodies.count = headsP.count = n;
      for (let i = 0; i < n; i++) {
        const P = people[i];
        if (!P.still) { P.d += P.v * P.dir * dt; if (P.d > LEN) P.d -= LEN; if (P.d < 0) P.d += LEN; }
        const p = at(P.d), [x, z] = side(p, P.off), y = H(x, z) + 0.009, bob = P.still ? 0 : Math.abs(Math.sin(time * 7 + P.ph)) * 0.0012;
        o3.position.set(x, y + 0.0208 + bob, z); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); o3.updateMatrix(); bodies.setMatrixAt(i, o3.matrix);
        o3.position.y = y + 0.0482 + bob; o3.updateMatrix(); headsP.setMatrixAt(i, o3.matrix);
      }
      bodies.instanceMatrix.needsUpdate = headsP.instanceMatrix.needsUpdate = true;
    }
    // market
    const mk = smooth(ev.market);
    market.visible = mk > 0.002;
    if (Math.abs(mk - lastMarket) > 0.002) { placeStalls(mk); lastMarket = mk; }
    // festival
    uFest.value = ev.festival * night;
    lanterns.visible = fireworks.visible = beams.visible = uFest.value > 0.002;
    if (fireworks.visible) {
      fireworksFrame(time);
      beams.children.forEach((b, i) => { b.rotation.z = Math.sin(time * 0.7 + i * 1.3) * 0.5; b.rotation.x = Math.cos(time * 0.5 + i) * 0.25; });
      beamMats.forEach((m, i) => { m.opacity = 0.11 * uFest.value; m.color.setHSL((time * 0.05 + i * 0.25) % 1, 0.8, 0.6); });
    }
    // holiday
    uHoli.value = ev.holiday * night;
    const hk = uHoli.value > 0.002;
    roofSets.forEach((s, i) => { s.visible = hk && phase >= i + 1 - 0.05; });
    treeLights.visible = hk && phase > 2.9;
    if (treeLights.visible && Math.abs(walkK - tlLift) > 0.01) { placeTreeLights(walkK); tlLift = walkK; }
    const xk = smooth(ev.holiday);
    xmas.visible = xk > 0.01; xmas.scale.set(1, Math.max(0.001, xk), 1);
  }

  // distance along Main Street closest to a plan point
  function nearest(px, py) {
    const x = wx(px), z = wz(py); let best = 0, bd = 1e9;
    for (let i = 0; i <= NS; i++) { const d = Math.hypot(LUT[i].x - x, LUT[i].z - z); if (d < bd) { bd = d; best = (i / NS) * LEN; } }
    return best;
  }

  // clear the café tables from a stretch of the street (the family day story sets its own patio there)
  function hideCafes(d0, d1) {
    cafes.forEach((c, i) => { if (c.d < d0 || c.d > d1) return; o3.position.set(0, -50, 0); o3.scale.set(0.001, 0.001, 0.001); o3.updateMatrix(); for (const m of [canopies, cpoles, tables]) { m.setMatrixAt(i, o3.matrix); m.instanceMatrix.needsUpdate = true; } });
  }

  return { W, LEN, at, sides, nearest, reset, step, computePose, update, hideCafes };
}
