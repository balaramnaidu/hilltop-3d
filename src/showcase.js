// Building studies: textured 3D models (generated with Higgsfield) shown one at a time on a turntable.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function decode(b64) {
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

export function createShowcase(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cdb9, 2.0));
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.2);
  sun.position.set(3.5, 6, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
  sun.shadow.radius = 6; sun.shadow.bias = -0.0008;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const turntable = new THREE.Group(); scene.add(turntable);

  const models = {}; let current = null, pending = null;
  const loader = new GLTFLoader();
  function load(name) {
    if (models[name]) return Promise.resolve(models[name]);
    const src = (window.__HILLTOP_MODELS || {})[name];
    if (!src) return Promise.reject(new Error('missing model ' + name));
    return new Promise((res, rej) => loader.parse(decode(src), '', (g) => {
      const obj = g.scene;
      const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const k = 2.5 / Math.max(size.x, size.z);
      obj.position.set(-c.x * k, -box.min.y * k, -c.z * k); obj.scale.setScalar(k);
      obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material.map) m.material.map.anisotropy = 8; m.material.roughness = 0.95; m.material.metalness = 0; } });
      const holder = new THREE.Group(); holder.add(obj); holder.visible = false; holder.scale.setScalar(0.001);
      holder.userData.h = size.y * k;
      turntable.add(holder); models[name] = holder; res(holder);
    }, rej));
  }
  function show(name) {
    pending = name;
    return load(name).then((m) => { if (pending !== name) return; if (current && current !== m) current.userData.out = true; m.visible = true; m.userData.out = false; current = m; });
  }

  let w = 0, h = 0, spin = 0.6, vel = 0.25, dragging = false, px = 0;
  function resize() {
    const r = canvas.getBoundingClientRect(); w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  canvas.addEventListener('pointerdown', (e) => { dragging = true; px = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-dragging'); });
  canvas.addEventListener('pointermove', (e) => { if (!dragging) return; vel = (e.clientX - px) * 0.012 * 60 * 0.016 * 4; spin += (e.clientX - px) * 0.012; px = e.clientX; });
  const end = () => { dragging = false; canvas.classList.remove('is-dragging'); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    if (!dragging) { vel += (0.22 - vel) * 0.02; spin += vel * dt; }
    turntable.rotation.y = spin;
    for (const k in models) {
      const m = models[k], target = m.userData.out ? 0.001 : 1;
      const s = m.scale.x + (target - m.scale.x) * (1 - Math.pow(0.002, dt));
      m.scale.setScalar(s); if (m.userData.out && s < 0.01) m.visible = false;
    }
    const tall = w / h < 0.9, d = tall ? 9.5 : 7.4;
    camera.position.set(0, d * 0.52, d); camera.lookAt(0, 0.55, 0);
    renderer.render(scene, camera);
  }
  resize();
  return { show, frame, resize };
}
